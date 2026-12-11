# CORE API (store.js, ui-common.js, boot.js)

Globals `STORE` and `UI` (plus `CONSTANTS, UTIL, UNITS, ENGINE, SEED` from API.md). All JS shares one script scope, ES5-style, no modules.
Your view file is a single file `src/ui-<name>.js` that only calls `UI.register(...)` (and may define private helpers inside an IIFE; do NOT leak globals with common names).
Stub files currently exist for all views; replace the stub wholesale. `ui-recipes.js` registers TWO routes: `recipes` and `recipe`.

## Writing a view
```js
UI.register('pantry', {
  title: 'Pantry',                 // string or fn(params); sets document.title
  rerenderWhileFocused: false,     // optional, see "Re-rendering"
  render: function (root, params) {          // root = #view (persistent element). MUST set root.innerHTML fully.
    var s = STORE.get();                      // state (READ-ONLY: never mutate; use STORE.* mutators)
    root.innerHTML = '<div class="view-header"><h1>Pantry</h1></div>' + ...;   // esc() every user string
    UI.on(root, 'click',  { remove: function (el, ev) { STORE.setPantry(el.dataset.id, null); } });
    UI.on(root, 'change', { qty: function (el) { ... } });
  },
  unmount: function () {}          // optional: called when leaving the route
});
```
Routes -> view name + params (`params = {route, parts, id, sub}`):
`#planner`, `#recipes`, `#grocery`, `#pantry`, `#settings`, `#tests` -> same-named view; `#recipe/new` -> view `recipe`, id `'new'`; `#recipe/<id>` -> `recipe`, id; `#recipe/<id>/edit` -> `recipe`, id, sub `'edit'`. Empty hash = planner. Unknown = "Page not found".
Nav highlighting: `recipe` counts as `recipes`.

### Re-rendering
`root.innerHTML` is rebuilt on EVERY store change (microtask-coalesced), on route change, and when you call `UI.render({force:true})`. So: keep UI-only state (search text, filters, open panels, edit-form draft) in a variable in your file's closure, not the DOM; reset it in `unmount` or when `params` change as appropriate.
- Scroll position and focus (matched by `id`, else `data-focus-key`, else `name`, else `data-action`; caret kept) are restored after each re-render.
- If the user is typing in a text input/textarea of the view when a store change occurs, the re-render is DEFERRED until blur (250 ms later), unless your view sets `rerenderWhileFocused:true`. Your own UI-state changes (e.g. search box `input`) must call `UI.render({force:true})` yourself; give the search input an `id` so focus + caret survive.
- Forms with a draft (recipe editor): do not re-render on every keystroke. Keep a draft object in the closure and build HTML from it; commit with `STORE.upsertRecipe` on Save. Store notifications from elsewhere will re-render the form from the draft, so write input values back into the draft on `input`/`change`.

### Events: `UI.on(root, type, {action: fn})`
Delegation via `data-action="name"` attributes. `fn(el, ev)` where `el` is the element carrying data-action (`this` is also `el`); read params from `el.dataset`. Works for any bubbling event type (`click`, `change`, `input`, `submit`, `keydown`, `dragstart`, `dragover`, `drop`, `dragend`, ...); for focus events use `focusin`/`focusout`. Walks up from the target to the first ancestor with a data-action that has a handler in your map.
- Calling `UI.on` again for the same `(root, type)` REPLACES the previous handler map, so call it from `render()` every time (no duplicate listeners) and always pass the complete map for that type. All `#view` handlers are removed automatically on route change.
- `preventDefault` is automatic for `submit`, for clicks on `<a>`/submit buttons, and whenever your handler returns `false`. For `dragover`/`drop` call `ev.preventDefault()` yourself.
- For listeners on `document`/`window`/other roots (e.g. closing a menu on outside click) use plain `addEventListener` and remove it in `unmount`.

## UI
- `UI.register(name, view)`, `UI.navigate('recipes' | 'recipe/<id>/edit' | '#grocery', {replace?})`, `UI.currentRoute()` -> `{name, params}`, `UI.render({force?})`.
- `UI.esc(v)` = UTIL.esc. `UI.icon(name, {size?})` -> inline SVG string. Names: plus x trash edit copy dots search chevronLeft chevronRight chevronUp chevronDown check drag print download upload calendar clock users. Icon-only buttons must have `aria-label`: `'<button type="button" class="btn btn-icon" data-action="del" aria-label="Delete">' + UI.icon('trash') + '</button>'`.
- `UI.optionsHTML(items, selected)` items `[{value,label}]|string[]`; `UI.aisleOptionsHTML(selected)`; `UI.aisleName(id)`; `UI.mealLabel('dinner')` -> 'Dinner'; `UI.recipeList()` -> all recipes sorted by name; `UI.debounce(fn, ms)`.
- `UI.download(filename, text, mime)`; `UI.copyText(text)` -> Promise<boolean> (clipboard with fallback).
- `UI.fmt.date(iso, style)` styles: `'short'` "Mon 7", `'weekday'` "Mon", `'day'` "7", `'monthDay'` "7 Dec", `'medium'` (default) "Mon, 7 Dec", `'long'`; `UI.fmt.weekRange(weekStart)` -> "7 Dec – 13 Dec 2026". Locale-aware.
- Dialogs (single `<dialog id=dialog>`, queued, focus trapped by showModal, Esc/backdrop/X dismiss, focus restored on close):
  - `UI.dialog({title, bodyHTML, buttons:[{label, value, kind:'primary'|'secondary'|'danger', onClick(dlg, {close}), autofocus}], wide, onOpen(dlg, {close})})` -> Promise. Resolves with the pressed button's `value`, or `onClick`'s return value if not undefined; `null` when dismissed. `onClick` returning `false` keeps the dialog open (validation). Enter inside a text input or a closed select (or form submit) presses the first primary/danger button. Read form fields inside `onClick(dlg)` via `dlg.querySelector(...)`. `onOpen` is where to wire dynamic behaviour (use plain `dlg.addEventListener` or `UI.on(dlg, ...)`; dialog content is wiped on close). Use classes from CSS-CONVENTIONS (`.field`, `.picker-list`, ...) in bodyHTML. Do not put `.dialog-head/.dialog-body/.dialog-foot` in bodyHTML (added for you).
  - `UI.confirm(msg, {title, danger, confirmLabel, cancelLabel})` -> Promise<boolean>.
  - `UI.prompt(msg, {title, label, value, placeholder, okLabel, validate(str)->errorString|''})` -> Promise<string|null>.
- `UI.toast(msg, {type:'success'|'error', actionLabel, onAction, duration})`; `UI.toastUndo('Meal removed')` = toast with an Undo button calling `STORE.undo()`.
- `UI.banner(id, {text, type:'error', buttons:[{label,onClick}]})`, `UI.clearBanner(id)`. Storage-unavailable and corrupt-data banners are managed by core.
- `UI.applyTheme()` (called automatically). Theme toggle button is wired by core; Settings view should use `STORE.updateSettings({theme})` (core reacts).

### Shared week state (planner + grocery)
`UI.state.weekStart` = ISO date of the first day of the currently viewed week, already aligned to `settings.weekStart` (re-aligned automatically before each render and when the setting changes). Defaults to the current week. Both planner and grocery read it; navigating weeks in one is reflected in the other.
`UI.shiftWeek(n)` (n = +1/-1, re-renders), `UI.setWeek(iso)` (any date in the week), `UI.goToday()`, `UI.today()`, `UI.weekDays(weekStart)` -> 7 ISO dates.
Grocery list for the shown week: `ENGINE.buildGroceryList(state, ws, UTIL.addDays(ws, 6))` and flags keyed by `ws` (`STORE.setGroceryFlag(ws, ...)`). Custom ranges: pass `{listKey: ws}`.

### `#tests`
Core view: runs `TESTS.run()`, renders `.test-summary` (id `test-summary`) + `.test-list`.

## STORE
`STORE.get()` -> live state (see API.md "State shape"; READ ONLY). `STORE.subscribe(fn(state, info))` -> unsubscribe (core already re-renders the active view; views rarely need this). Every mutator below notifies subscribers synchronously, schedules a debounced (200 ms) save, and triggers a view re-render. Invalid input returns `null`/`false`/`0` and changes nothing.
Status fields: `STORE.storageOk` (false = in-memory mode), `STORE.corrupt`, `STORE.rawCorrupt`, `STORE.firstRun`. `STORE.flush()` saves now.

Settings: `updateSettings(patch)` (changing `weekStart` also re-keys `state.grocery` via `ENGINE.rekeyGrocery` and is undo-able) patch keys: `weekStart 'mon'|'sun'`, `unitSystem 'metric'|'imperial'`, `defaultServings >0`, `theme 'auto'|'light'|'dark'` (invalid values ignored).

Recipes:
- `getRecipe(id)` -> Recipe|null
- `upsertRecipe(recipe)` -> id. Generates id if missing, trims name, sets `updatedAt`. Pass a full Recipe (`{id?, name, description, servings, prepMin?, cookMin?, tags[], steps[], ingredients:[{ingredientId, qty:number|null, unit, note?}]}`). Resolve names to ids before calling (`UTIL.resolveIngredient`, `STORE.addIngredient`).
- `duplicateRecipe(id)` -> new id (name + " (copy)")
- `countPlannedMeals(recipeId)` -> number
- `deleteRecipe(id, {removePlanned})` -> `{deleted, removedMeals, planned?}`. If the recipe is planned and `removePlanned` is not true, nothing is deleted and `planned` = count: warn with `UI.confirm` and call again with `{removePlanned:true}`. Undo-able.

Catalog: `addIngredient({name, aisle, family:'mass'|'volume'|'count', aliases?})` -> ingredientId (returns the existing id if name/alias already resolves); `setAisleOverride(ingredientId, aisleId|null)`; `ingredientName(id)`.

Plan (dates are ISO, meal is `'breakfast'|'lunch'|'dinner'`; multiple entries per slot allowed):
- `addMeal(date, meal, recipeId, servings?)` -> entryId (servings default = recipe's servings)
- `moveMeal(entryId, toDate, toMeal)` -> bool; `removeMeal(entryId)` (undo-able); `setMealServings(entryId, n)`; `findMeal(entryId)` -> `{date, meal, entry}`|null
- `copyDay(fromDate, toDate, {replace?})` -> count copied (appends by default; undo-able); `copyWeek(fromWeekStart, toWeekStart, {replace?})` -> count (undo-able)
Read plan from state: `state.plan[date]?.[meal] || []` (days may be absent).

Cooked: `markCooked(entryId)` -> `{ok, reason?, summary:{deducted, skipped, alwaysInStock, reasons}, deducted[], skipped[]}` (reason `not-found` / `missing-recipe` / `already-cooked`); `unmarkCooked(entryId)` -> `{ok, reason?, restored[], unrestored[{ingredientId, reason}]}`. Each is ONE undo-able mutation (`UI.toastUndo(msg)`). `setMealServings` returns false for cooked entries. Entry shape gains optional `cooked` (see API.md). Copy day/week never copy it; `moveMeal` keeps it; `removeMeal` does not restore the pantry.

Pantry: `setPantry(ingredientId, {have:true, qty?, unit?} | null)` (null removes; unit must be a mass/volume/count unit matching the ingredient's lines).
Grocery: `setGroceryFlag(weekStart, 'have'|'bought', lineKey, bool, qty?)` (for 'bought', pass `line.baseQty` to record the quantity at tick time -> stored `{qty}`; omit for legacy `true`), `addManualItem(weekStart, {name, qty?, unit?, aisle})` -> id, `removeManualItem(weekStart, id)`. Manual lines come back from the engine with `line.manual`/`line.manualId`.
Backup: `exportJSON()` -> string; `exportFilename()`; `importJSON(text)` -> `{ok, errors[], warnings[]}` (replaces everything, undo-able, clears corrupt state); `resetAll({empty?})` replaces everything with defaults (undo-able; always confirm first with `UI.confirm(..., {danger:true})`).
Undo: `STORE.undo()` -> bool restores the state before the last undo-able action (single level); `STORE.canUndo()`. Pattern: `STORE.removeMeal(id); UI.toastUndo('Meal removed');`.

## Boot / build
`boot.js` runs `UI.init()` (theme, banners, router) and shows a first-run welcome toast. Build with `powershell -ExecutionPolicy Bypass -File build.ps1` (see BUILD.md). A file with a syntax error breaks the whole bundle: after building, open index.html and check the console.
Testing tip: file:// pages in the built-in browser may be rendered as data: URLs (no localStorage => app runs in in-memory mode with the storage banner). To test persistence serve index.html over http://localhost (e.g. a tiny PowerShell HttpListener).

## Confirm purchase
`STORE.confirmPurchase(weekStart, lineKeys[], {rangeStart?, rangeEnd?})` -> `{confirmed:[{key,name,status,added,total}], skipped:[{key,name,reason}]}`. One atomic, undo-able mutation (single `snapshot`; `STORE.undo()` / `UI.toastUndo`) for lines whose list state is `have` with `haveReason 'list'`: adds each line's to-buy quantity (`line.baseQty`) to the pantry via `ENGINE.mergePantryPurchase` (see API.md) and deletes the list-level `have` and `bought` flags for those keys. Lines are rebuilt inside the store from `ENGINE.buildGroceryList(state, rangeStart, rangeEnd, {listKey: weekStart})` (default range: 7 days from `weekStart`; pass the range for custom date ranges). Two lines of one ingredient stack sequentially. Skipped (flag kept, pantry untouched): manual items (no ingredient), lines not marked have, incompatible pantry unit family, uncounted item whose pantry entry already holds a quantity. If nothing is confirmed there is no snapshot and no notification.
Grocery view: each eligible "Already have" line shows **Confirm purchase** (`aria-label` names the item); the section shows **Confirm all (N)** behind a `UI.confirm` dialog that states the count. The result is announced in the view's polite live region and as an Undo toast. After confirming, the line normally reappears as "In pantry" (pantry now covers the need) and the button disappears.

## Mark as cooked (planner)
Chip menu (`ui-planner.js`): **Mark as cooked** (first item, so Enter right after opening the menu activates it) / **Mark as not cooked**; absent for entries whose recipe is missing. Cooked chips: `.is-cooked` class, check icon + visible "Cooked" label, muted surface. "Change servings..." is `aria-disabled` on cooked entries and shows a toast hint (STORE also refuses). Result text is shown with `UI.toastUndo` (textContent, XSS-safe) and the toast region is polite-live. Week summary appends "N cooked". Grocery view shows "N cooked meals not included" (`ENGINE.cookedCount`). Menu items are >= 32 px, 44 px on coarse pointers.
Known limitation: marking is manual; leftovers are not tracked; pantry quantities only deplete via this feature.

## Pantry coverage UI helpers (ui-common.js)
Presentation helpers shared by the planner and the recipe pages; all text is escaped, status is always text plus a glyph (colour is secondary).
- `UI.pantryStatus` -> `{have, always, partial, missing, unknown}` each `{glyph, label}` ("In pantry", "Always in stock", "Partly in pantry", "Not in pantry", "Can't check").
- `UI.pantryHasStock()` -> true when the pantry has at least one entry. Badges, the picker sort and the detail statuses are hidden/off for an empty pantry (they would all read "0/N").
- `UI.coverageCache()` -> `fn(recipe, servings)` memoising `ENGINE.pantryCoverage` for ONE render pass (create a new cache per render; 211 recipes cost about 7 ms).
- `UI.coverageBadgeHTML(cov, 'short'|'pantry')` -> `<span class="pantry-badge pb-ready|pb-some|pb-none">` ("7/9 in pantry" or "Pantry 7/9 · 2 partial") with an `.sr-only` full sentence.
- `UI.coverageDetailText(item)` -> "need 500 g · pantry has 300 g · short 200 g" (plain text). `UI.coverageStatusHTML(status)` -> `.pstat` glyph + label. `UI.coverageListHTML(cov)` -> grouped list (In pantry / Partly in pantry / Not in pantry / Can't check) with the "checked per recipe" help text.

### Where it appears
- **Planner "+ Add" picker** (`ui-planner.js`): each result shows a "Pantry 5/9 · 2 partial" badge and a "Pantry check" expander (`aria-expanded`, one open at a time) listing the ingredients at the current Servings field value. Typing in Servings re-renders the list after 180 ms (debounced; focus stays in the field, list scroll is kept) and announces the open recipe's summary in a polite live region. An **Order** select (shown only when the pantry has items) offers "Name (A to Z)" (default) and "Most pantry-ready first" (in-pantry share, then partial count, then name).
- **Recipe drawer**: small "N/M in pantry" badge per recipe at the recipe's own servings (hidden in print and when the pantry is empty).
- **Chip menu**: "Pantry check..." (second item, after Mark as cooked; not offered for a deleted recipe) opens a dialog at the planned servings, with a note for cooked meals (ingredients already deducted) and an "Open Pantry" button. No chip indicator was added (the chips are too cramped, especially at 375 px).
- **Recipe detail** (`ui-recipes.js`): "Show pantry status" checkbox (automatic: on when the pantry has items; remembered while you stay in the app session), per-row status for the scaled servings, a summary line, a legend and a link to `#pantry`.
