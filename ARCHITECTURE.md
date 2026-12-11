# Architecture

One static page built from `src/` files concatenated into a single `<script>` (shared global scope, no modules, ES5-style). Dependency direction: **UI -> STORE -> ENGINE/UNITS/UTIL/SEED/CONSTANTS**. The engine never touches the DOM.

## Module map (build order)

| File | Global | Role |
|---|---|---|
| `constants.js` | `CONSTANTS` | Schema version, storage key, aisles (store-walk order), meal types, default settings, unit table and aliases |
| `seed.js` | `SEED` | ~125 canonical ingredients, 10 sample recipes; `catalogMap()` / `recipeMap()` return fresh copies |
| `util.js` | `UTIL` | ids, ISO date math, `parseQty`/`formatQty`, `esc`, name normalization, `resolveIngredient` |
| `units.js` | `UNITS` | Unit normalization, conversion to base unit, display normalization, formatting |
| `engine.js` | `ENGINE` | `defaultState`, `migrate`, `validateImport`, `scaleRecipe`, `buildGroceryList`, grouping, text/CSV output |
| `store.js` | `STORE` | State holder, load/save/migrate, mutators, undo, import/export |
| `tests.js` | `TESTS` | Self-tests (`TESTS.run()`), shown at `#tests` |
| `ui-common.js` | `UI` | Router, view registry, render loop, dialogs, toasts, banners, theme, shared week state |
| `ui-recipes/planner/grocery/pantry/settings.js` | (none) | Views; each only calls `UI.register` inside an IIFE |
| `boot.js` | | `UI.init()`, first-run welcome toast |

`shell.html` supplies the static chrome (header/nav, `#view`, `#banner`, `#toast`, `<dialog>`); `style.css` is inlined into it. Function-level docs: [API.md](API.md) (engine) and [src/CORE-API.md](src/CORE-API.md) (store/UI); styling: [src/CSS-CONVENTIONS.md](src/CSS-CONVENTIONS.md).

## Data model

One JSON object under localStorage key `mealplanner.v1`:

```
{ schemaVersion, settings, ingredients{id:Canonical}, recipes{id:Recipe},
  plan{date:{breakfast,lunch,dinner:Entry[]}}, pantry{ingredientId:{have,qty?,unit?}},
  grocery{weekStart:{have{key:true}, bought{key:true|{qty}}, manual[]}}, aisleOverrides{id:aisleId} }
```

Full field lists are in API.md. The grocery list itself is **never stored**: only user overrides (have, bought, manual items, aisle overrides) persist, so edits to recipes or the plan update the list automatically. Plan dates are ISO `YYYY-MM-DD`; a meal slot may hold several entries.

## Grocery aggregation (`ENGINE.buildGroceryList`)

1. Collect plan entries in range; scale each recipe ingredient by `entry.servings / recipe.servings`.
2. Convert to base units: mass to g, volume to ml, count to pieces (count keeps its label: `clove` and `''` never merge).
3. Merge by ingredient and family; record per-recipe sources.
4. Cross-family merge only when the catalog has `pieceToGrams` or `cupToGrams`; otherwise separate lines (no guessed totals).
5. Uncounted entries (null qty, pinch, to taste) form one line with no total, attached to a counted line of the same ingredient if one exists.
6. Pantry: `{have:true}` without qty, or a quantity that covers the need, gives state `have`; a smaller quantity is subtracted and the line is flagged `partial`. Pantry wins over per-list flags.

**Confirm purchase.** `STORE.confirmPurchase` turns "Marked as have" lines (haveReason `list`) into pantry stock in one undo-able mutation: `ENGINE.mergePantryPurchase` adds `line.baseQty` (to-buy amount after pantry subtraction) to the pantry entry (unit-converted within the family; counts rounded up) and the list-level `have`/`bought` flags are removed so nothing is counted twice. The line then shows as "In pantry" because the pantry covers the need, and later weeks subtract from the same stock. A quantity-less `{have:true}` pantry entry means "always in stock" and hides the item from all lists, so it is only written for uncounted lines with no existing entry. Pantry quantities only deplete through **Mark as cooked** (below) or manual edits. Manual items cannot be confirmed (no ingredient).
7. Display normalization picks a unit for the chosen unit system and rounds **up**; counts use ceil.
8. Group by `aisleOverrides[id] ?? catalog.aisle`, in aisle order, then by name. Manual items are appended into their aisles (even when the range has no meals).

**Deviation from PLAN.md:** PLAN keyed have/bought flags by `ingredientId|unit` (the displayed unit). The code keys by **base unit**: `ingredientId|g`, `|ml`, `|piece`, `|<countLabel>` or `|uncounted` (manual: `manual:<id>`). Flags therefore survive quantity changes and metric/imperial switches that would change the displayed unit.

**Bought quantity.** A bought flag may record the base-unit quantity at tick time (`{qty}`). If planning more meals raises the to-buy quantity, the engine returns the line to state `buy` with a `note` ("Need N more (bought M)"); legacy `true` flags never expire. **Week-start change.** `STORE.updateSettings({weekStart})` re-keys `state.grocery` with `ENGINE.rekeyGrocery` (undo-able snapshot) so flags and manual items follow the week.

## Mark as cooked

A plan entry may carry `cooked: {at: ISO, deducted: [{ingredientId, qty, unit}], skipped: [{ingredientId, reason}]}` (additive: older data has no field; `migrate`/`validateImport` keep it only when well-formed via `ENGINE.sanitizeCooked`, otherwise drop it with a warning). `deducted.qty` is the amount actually taken (after clamping), in the pantry entry's unit at the time, so unmarking restores exactly. `skipped.reason` is one of `not-in-pantry`, `uncounted`, `incompatible`, `empty`, `always-in-stock`.

- `ENGINE.cookDeductions(state, entry)` (pure): factor = `entry.servings / recipe.servings` (same `factorFor` as the grocery list). Per recipe line: not in pantry -> skip; pantry entry without qty ("always in stock") -> untouched, reason `always-in-stock`; recipe line without amount/uncounted unit -> `uncounted`; otherwise convert to the pantry entry's base family with `convertBase` (catalog `pieceToGrams`/`cupToGrams`, same as the grocery pantry subtraction) or skip as `incompatible`. The take is rounded UP (mass/volume to 1 base unit, 5 above 100; counts to whole pieces, like grocery quantities, so no 354.88 ml) and clamped to what the pantry holds; an entry that reaches 0 is removed. Several lines of one ingredient accumulate into one `deducted` record.
- `ENGINE.applyCook` returns the new pantry plus the `cooked` record; `ENGINE.restoreCook` adds the recorded amounts back (into the existing entry's unit, or recreating a removed entry; an entry that is now "always in stock" or unit-incompatible is left alone and reported). `ENGINE.copyEntry` builds the copy used by copyDay/copyWeek and never carries `cooked`.
- `STORE.markCooked` / `STORE.unmarkCooked`: one snapshot + one mutation each (pantry and entry change together; `UI.toastUndo` undoes both). `STORE.setMealServings` refuses cooked entries. `moveMeal` moves the same object, so cooked state travels with it; `removeMeal` does not touch the pantry; snapshot-based undo (including `deleteRecipe` with planned meals) restores the cooked state because the snapshot is the whole state.
- Grocery: `collect` skips cooked entries (their ingredients already left the pantry, counting them again would double count); `ENGINE.cookedCount` feeds the "N cooked meals not included" note.
- UI (`ui-planner.js`): chip menu items **Mark as cooked** / **Mark as not cooked** (not offered for entries whose recipe is missing), cooked chips get a check + "Cooked" label and a muted surface (not colour-only; dark mode and print safe), disabled "Change servings" with a hint, toast text set with `textContent` (recipe names cannot inject HTML).
- Limitations: marking is manual; leftovers are not tracked; pantry quantities only deplete via this feature.

## Pantry coverage

`ENGINE.pantryCoverage(state, recipe, servings)` is a pure, read-only helper that answers "which ingredients of this recipe does the pantry already have?" while planning. It reuses the grocery rules rather than inventing new ones: scale by `servings / recipe.servings`, skip qty <= 0, merge duplicate lines, round amounts up in the user's unit system, convert units within a family and across families through catalog `pieceToGrams`/`cupToGrams` (`convertBase`), and treat a pantry entry without quantity as "always in stock". Status per ingredient: `have`, `partial` (with the short amount), `always`, `missing`, `unknown` (no measurable amount, or incompatible units). See API.md for the exact shape.

Design decisions: coverage is computed **per recipe in isolation** (stock claimed by other planned meals is not subtracted; the Grocery list remains the whole-week answer); nothing is stored (derived on every render, so there is no migration and no new state); the UI hides badges for an empty pantry; compute is cached per render via `UI.coverageCache()` so a library of hundreds of recipes stays fast (about 7 ms for 211 recipes). Presentation helpers live in `ui-common.js` (`UI.coverage*`), consumed by the planner picker/drawer/chip dialog (`ui-planner.js`) and the recipe detail page (`ui-recipes.js`). Cooked meals still show coverage against the current pantry with an explanatory note; the grocery engine is untouched.


## Rendering model

Views rebuild `#view.innerHTML` from state on every change. The store notifies synchronously; `UI` coalesces re-renders in a microtask. Focus (by id, `data-focus-key`, name or `data-action`), caret and scroll are restored after each render. Re-render is deferred while the user types in a text field (unless a view sets `rerenderWhileFocused`). UI-only state (filters, open panels, editor drafts) lives in view closures, not the DOM. Events use delegation: `UI.on(root, type, {action: fn})` matching `data-action` attributes, re-registered on each render. User text is always escaped with `esc`.

## Routing

Hash routes: `#planner` (default), `#recipes`, `#recipe/new`, `#recipe/<id>`, `#recipe/<id>/edit`, `#grocery`, `#pantry`, `#settings`, `#tests`; unknown shows "Page not found". Planner and Grocery share `UI.state.weekStart`.

## Persistence

Every mutator notifies, schedules a debounced (200 ms) save, and triggers re-render. Save is wrapped in try/catch: on failure `STORE.storageOk` is false, a banner is shown and the app continues in memory. Unreadable stored data sets `STORE.corrupt` and keeps the raw text (`STORE.rawCorrupt`); a banner offers raw download, import, or fresh start, and saving is suppressed until resolved. Imports go through `ENGINE.validateImport` (migrates, drops plan entries with missing recipes). Undo is single-level (snapshot before the last undo-able action).

## How to extend

**Add a view.** Create `src/ui-<name>.js` with an IIFE calling `UI.register('<name>', {title, render(root, params), unmount?})`. Add the filename to the JS order in `build.ps1` and `build.js` (before `boot.js`), add a nav link in `shell.html` with `data-route="<name>"`, and add styles. If the route needs sub-paths, see the router in `ui-common.js`.

**Add an aisle.** Add `{id, name}` to `CONSTANTS.AISLES` at its store-walk position. Catalog entries refer to it by id.

**Add a unit.** Add to `CONSTANTS.UNITS` (family and `toBase`) and any spellings to `UNIT_ALIASES`; update `UNITS.normalizeDisplay` if it should be chosen for display, and `UNITS.UNIT_OPTIONS` if it should appear in the editor. Add tests.

**Add a seed ingredient or recipe.** Append to `SEED.ingredients` (`id, name, aliases, aisle, family`, optional `conversions`) or `SEED.recipes` (ids must exist in the catalog). Existing users keep their stored catalog; seed changes only affect new or reset data.

**Change the schema.** Increase `CONSTANTS.SCHEMA_VERSION`, add `MIGRATIONS[oldVersion] = function (s) { ...; s.schemaVersion = n; return s; }` in `engine.js` (mutating its cloned argument and returning it), update `defaultState`/`migrate` defaults and `validateImport`, change `STORAGE_KEY` only if you want a clean break, and add migration tests. `migrate` never mutates its input; state with a newer version than the app is rejected on import.

**Add a test.** Add to `tests.js`; run at `#tests` (and `node test-node.js` if Node is available).
