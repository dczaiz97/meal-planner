# Engine API (src/constants.js, seed.js, util.js, units.js, engine.js, tests.js)

Concat order: constants, seed, util, units, engine, tests. Globals: `CONSTANTS, SEED, UTIL, UNITS, ENGINE, TESTS`. No DOM. All functions pure (inputs never mutated).
Dates are ISO strings `YYYY-MM-DD`. Piece/count unit is the empty string `''`.

## CONSTANTS
`SCHEMA_VERSION` (1), `STORAGE_KEY` ('mealplanner.v1'), `AISLES` [{id,name}] store-walk order (produce, bakery, meat, seafood, dairy, frozen, grains, canned, baking, spices, condiments, beverages, other), `MEAL_TYPES` ['breakfast','lunch','dinner'], `FAMILIES`, `DEFAULT_SETTINGS`, `UNITS`, `UNIT_ALIASES`, `UNCOUNTED_UNITS`.

## SEED
`SEED.ingredients` (array, ~125 Canonical), `SEED.recipes` (array, 10 Recipes, ids `r-bolognese, r-stirfry, r-chili, r-greek-salad, r-pancakes, r-salmon, r-curry, r-tacos, r-omelette, r-risotto`), `SEED.catalogMap()` -> {id: Canonical} (fresh copy), `SEED.recipeMap()` -> {id: Recipe} (fresh copy, updatedAt=now).

## UTIL
- `uid(prefix?)` -> string
- `parseISO(s)` -> Date(UTC)|null; `formatISO(Date)`; `isValidISO(s)`; `todayISO()` (local date)
- `addDays(iso, n)` -> iso; `diffDays(a, b)` -> b-a days; `weekdayIndex(iso)` 0=Sun
- `weekStart(iso, 'mon'|'sun')` -> iso; `range(startIso, endIso)` -> iso[] inclusive ([] if reversed)
- `parseQty(str|number)` -> number>=0 | null (handles '1 1/2', '½', '1½', '0.5', '.5', '1/3', '1,5'; null on invalid/negative/'1/0'/'')
- `formatQty(n, {unicode?})` -> '1 1/2', '1/3', '2', '0.1'; '' for null
- `esc(v)` HTML-escape (& < > " '); `normalizeName(s)`; `slug(s)`; `singular(w)`; `clone(x)` (JSON deep copy)
- `resolveIngredient(catalogMap, freeText)` -> ingredientId|null (name/alias, plural tolerant)

## UNITS
- `normalize(u)` -> canonical unit ('g','kg','oz','lb','ml','l','tsp','tbsp','cup','fl oz','', 'pinch','dash','to taste','as needed', or custom count label e.g. 'clove')
- `info(u)` -> {unit, family:'mass'|'volume'|'count'|'special', toBase, uncounted, label}
- `toBase(qty, unit)` -> {qty, family, label}   (g / ml / count; label '' for pieces)
- `convert(qty, fromUnit, toUnit)` -> number | null (same family only)
- `normalizeDisplay(baseQty, family, label, 'metric'|'imperial')` -> {qty, unit} (rounds UP)
- `formatAmount(qty, unit, {unicode?})` -> '1 1/2 cups', '3 cloves', '2', '' (null qty)
- `pluralize(unit, qty)`, `isUncounted(unit)`, `UNIT_OPTIONS` [{value,label}] for editor <select> (value '' = count; 'pinch'/'to taste' = uncounted), `CUP_ML`

## ENGINE
- `defaultState({empty?})` -> State (seeded catalog + 10 recipes; `empty:true` = no recipes)
- `migrate(state)` -> new State (fills defaults, never mutates; non-object -> defaultState())
- `validateImport(obj)` -> `{ok, errors[], warnings[], state|null}`; state is migrated and has plan entries with missing recipes dropped
- `scaleRecipe(recipe, servings)` -> Recipe copy with scaled `ingredients[].qty` (null stays null), `servings`, `factor`
- `buildGroceryList(state, rangeStart, rangeEnd, {listKey?}={})` -> Line[] sorted by aisle order then name. Flags/manual items come from `state.grocery[listKey]`, default listKey = `weekStart(rangeStart, settings.weekStart)`. Manual items are included even if the range has no meals.
- `rekeyGrocery(grocery, newWeekStart)` -> new grocery object with keys re-aligned to the new week-start setting (key + 3 days, aligned, matching the UI mid-week anchor); colliding weeks merge (have/bought union, manual items by id). Used by `STORE.updateSettings` (undo-able).
- `listKeyFor(state, date)` -> weekStart key string (use it to write `state.grocery[key]`)
- `groupByAisle(lines)` -> [{aisle, name, lines[]}] store order, empty aisles omitted
- `counts(lines)` -> {buy, bought, have, total}
- `toText(lines, {title?, includeHave?=false})` -> string ("[ ] 2 kg Onion", "[x]" bought, "(have)" only with includeHave; uncounted get " (as needed)")
- `toCSV(lines)` -> string, header `Aisle,Item,Quantity,Unit,Status` (formula-injection guarded; quantities are decimals such as `0.5`, never fractions, so spreadsheets do not read them as dates; text export keeps fractions)
- `resolveAisle(state, ingredientId, catalogEntry)`, `convertBase(...)` (internal-ish)

### Line shape
```
{ key,            // 'ingredientId|g' | '|ml' | '|piece' | '|<countLabel>' | '|uncounted'; manual: 'manual:<id>'. Stable across unit systems/quantity -> use for have/bought flags
  ingredientId,   // null for manual
  name, aisle,    // aisle already resolved with aisleOverrides
  qty, unit,      // display qty to BUY (after pantry partial subtraction), normalized & rounded up; qty null if uncounted; unit '' = pieces
  text,           // formatted "1 1/2 kg" ('' if uncounted)
  neededQty, neededUnit, neededText, // full need before pantry subtraction
  partial,        // true if pantry quantity reduced it (but not to zero)
  uncounted, manual, manualId?,
  sources: [{recipeId, recipeName, date, meal, qty, unit, text}],  // qty/unit = scaled amount in recipe's original unit; sorted by date/meal
  baseQty,        // quantity left to buy in base units (g / ml / pieces / count label); null for uncounted and manual lines. Pass it to STORE.setGroceryFlag as the 5th argument when ticking
  note,           // null, or e.g. "Need 6 more (bought 7)" when a ticked line's total grew after the tick (state is then 'buy')
  state: 'buy'|'have'|'bought',
  haveReason: null|'pantry'|'list' }
```
Rules: pantry `{have:true}` w/o qty -> state 'have' ('pantry'); pantry qty fully covers -> 'have'; `grocery[k].have[key]` -> 'have' ('list'); `.bought[key]` -> 'bought'. A bought value is `true` (legacy; always stays bought) or `{qty}` (base-unit quantity recorded at tick time): if the current to-buy base quantity (counts compared after ceil) exceeds `qty` the line goes back to 'buy' with `note` "Need <extra> more (bought <qty>)" (extra/qty formatted in the display unit; they are always the same unit family because the key is per base unit). Equal or smaller totals stay bought. Pantry wins over list flags. Counts always ceil. Different count labels ('clove' vs '') never merge. Count/volume merge into mass only when catalog has `pieceToGrams` / `cupToGrams`, otherwise separate lines. Uncounted (null qty, pinch, to taste) = one line with no total, unless the ingredient also has a counted line (then sources are attached to it).

## State shape
```
{ schemaVersion:1,
  settings:{weekStart:'mon'|'sun', unitSystem:'metric'|'imperial', defaultServings, theme:'light'|'dark'|'auto'},
  ingredients:{[id]:{id,name,aliases[],aisle,family,conversions?:{pieceToGrams?,cupToGrams?}}},
  recipes:{[id]:{id,name,description,servings,prepMin?,cookMin?,tags[],steps[],ingredients:[{ingredientId,qty:number|null,unit,note?}],updatedAt}},
  plan:{[date]:{breakfast:Entry[],lunch:Entry[],dinner:Entry[]}},   // Entry {id, recipeId, servings, cooked?: {at, deducted:[{ingredientId,qty,unit}], skipped:[{ingredientId,reason}]}}
  pantry:{[ingredientId]:{have:true,qty?,unit?}},
  grocery:{[weekStartDate]:{have:{[lineKey]:true},bought:{[lineKey]:true | {qty:number}},manual:[{id,name,qty?(number|string),unit?,aisle}]}},
  aisleOverrides:{[ingredientId]:aisleId} }
```
Plan days may omit meal arrays (engine tolerates); `migrate` fills them.

## TESTS
`TESTS.run()` -> `[{name, pass, error}]` (also console.logs a summary). `TESTS.count()`. 87 tests, all passing (verified in browser; Node unavailable on this machine, `test-node.js` is optional: `node test-node.js`).

## Confirm purchase helpers (engine.js, pure)
- `ENGINE.purchaseFromLine(line)` -> `{qty, family, label}`: the base-unit amount a grocery line represents. Family/label come from the key suffix (`|g` mass, `|ml` volume, `|piece` count `''`, `|<label>` count label); `qty` is `line.baseQty` (the amount LEFT TO BUY after pantry subtraction, not `neededQty`, which would double count pantry stock that already covers part of the need). `qty: null` for uncounted lines.
- `ENGINE.mergePantryPurchase(existingPantryEntry, purchase, catalogEntry, system)` -> `{status, entry, added:{qty,unit,text}|null, reason}`. Statuses: `added` (existing qty + purchase, converted into the existing unit, same conversion rules incl. catalog `cupToGrams`/`pieceToGrams` as the list's pantry subtraction), `created` (no usable existing quantity: new `{have:true, qty, unit}` using the list's rounded-up display amount in a display unit for `system`), `uncounted` (`{have:true}`, ONLY when there is nothing to measure and no entry yet), `kept` (entry already `{have:true}` without qty), `incompatible` (existing unit family cannot be converted: nothing changes, `reason` explains), `hasqty` (uncounted purchase but the entry has a quantity: never erased). Count purchases are rounded up to whole pieces. Never mutates its inputs.
- Rationale: a pantry `{have:true}` without qty means "always in stock" and hides the item from every future list, so confirmation records quantities whenever the line has one.
- **Limitation:** pantry quantities only deplete through Mark as cooked (below) or manual edits; marking is manual and leftovers are not tracked.

## Mark as cooked helpers (engine.js, pure)
Entry field `cooked = {at: ISO string, deducted: [{ingredientId, qty, unit}], skipped: [{ingredientId, reason}]}` (optional; `deducted.qty` is what was actually taken, in the pantry entry's unit; `reason`: `not-in-pantry | uncounted | incompatible | empty | always-in-stock`).
- `ENGINE.cookDeductions(state, entry)` -> `{ok, reason, deducted[], skipped[], after:{id: pantryEntry|null}, summary:{deducted, skipped, alwaysInStock, reasons:{reason:n}}}`. `ok:false, reason:'missing-recipe'` when the recipe is gone. Scaling = `entry.servings / recipe.servings`. Only pantry entries with a quantity change; unit conversion as the grocery engine (family units + catalog `pieceToGrams`/`cupToGrams`); take rounded up (mass/volume 1 base unit, 5 above 100; counts whole) and clamped to the pantry amount; reaching 0 removes the entry (`after[id] === null`); `{have:true}` without qty ("always in stock") is never changed (reason `always-in-stock`, counted separately from `skipped`).
- `ENGINE.applyCook(state, entry, nowISO?)` -> `{ok, reason, pantry, cooked, summary}` (new pantry object; inputs untouched).
- `ENGINE.restoreCook(state, entry)` -> `{ok, reason, pantry, restored[ids], unrestored[{ingredientId, reason}]}`: adds the recorded amounts back, converted into the existing entry's unit or recreating a removed entry; entries now "always in stock" (`always-in-stock`) or unit-incompatible (`incompatible`) are left alone.
- `ENGINE.sanitizeCooked(c)` -> clean copy or `null` (needs an object with a valid `at`; malformed `deducted`/`skipped` items are dropped). `migrate` applies it to every plan entry; `validateImport` warns when it drops a value.
- `ENGINE.cookedCount(state, start, end)` -> number of cooked meals (recipe present) in the range. `ENGINE.copyEntry(entry, newId)` -> copy without `cooked`. `buildGroceryList` ignores cooked entries (their ingredients already left the pantry).

## Pantry coverage helper (engine.js, pure)
- `ENGINE.pantryCoverage(state, recipe, servings?)` -> `{items, counts, summary}`. Read-only visibility: which of ONE recipe's ingredients the pantry already holds, at `servings` (default and fallback for invalid values: the recipe's own servings). Inputs are never mutated.
  - Scaling and rounding follow the grocery engine: factor = `servings / recipe.servings` (`factorFor`), lines with qty <= 0 are skipped, several lines of one ingredient merge, amounts are shown rounded UP in the user's unit system (`settings.unitSystem`), non-mass amounts merge into mass only via catalog `pieceToGrams`/`cupToGrams`, and pantry units are compared with the same `convertBase` (same family, or cross-family through the catalog conversions) as `buildGroceryList` and `cookDeductions`. Pantry entries with `have:false` count as absent.
  - `items[]` (one per ingredient, recipe order): `{ingredientId, name, needQty, needUnit, needText, status, haveText?, shortText?, note?}`. `needQty/needUnit` are the first display amount (null/'' when uncounted); `needText` the whole need ("800 g", "2 kg + 3 cloves", "to taste"); `haveText` the pantry amount in the pantry's own unit ("500 g", "always in stock"); `shortText` the amount still missing (`partial`: need minus stock; `missing`: the whole need); `note` explains edge cases.
  - `status`: `have` (pantry covers the need, or an uncounted line whose ingredient is in the pantry with a quantity), `partial` (some stock; `shortText` set), `always` (pantry entry without quantity = always in stock; need is not checked), `missing` (not in the pantry, or zero/none usable stock), `unknown` (uncounted need and not in the pantry; or the pantry unit cannot be compared with the recipe unit, e.g. oil in g vs ml; or an uncounted pantry unit like "pinch").
  - `counts`: `{total, have, partial, always, missing, unknown, inPantry}` where `inPantry = have + always`. `summary`: "5 of 9 in pantry · 2 partly · 1 not in pantry · 1 can't check", or "No ingredients to check" for an empty recipe.
  - **Isolation:** coverage is per recipe on its own. Stock already needed by other planned meals is NOT subtracted (no cross-meal allocation); it answers "does my pantry cover this recipe?", not "does it cover my whole week?" (the Grocery list does the latter).
  - Test coverage: 8 tests in `tests.js` (full cover, partial + short amount, unit conversion incl. g/kg/lb, ml/cup, piece/cup via catalog, always in stock, missing/have:false/zero stock, uncounted/incompatible, fractional servings, servings flip, empty pantry, zero ingredients, duplicate lines, purity, imperial display).
