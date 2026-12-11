# QA Report - Meal Planner

Tested build: `index.html` rebuilt from `src/` with `build.ps1` (final: 242 KB), served from `http://localhost:8110` (temporary HttpListener, stopped afterwards) and driven in the built-in browser (Chromium). Self-tests at `#tests`: 55/55 pass (47 after QA + 8 added with the post-QA fixes).

Method: real clicks/keys where practical (recipe creation, scheduling, grocery tick), otherwise DOM/JS-driven interaction through the real UI handlers (synthetic input/drag/pointer events). Hand calculations were compared to engine output.

## Test matrix

| Milestone / criterion | Result |
|---|---|
| M0 loads, nav, theme toggle (auto/light/dark cycle), hash routing, all 12 route variants incl. unknown/missing recipe | PASS |
| M0 reload preserves state (13 recipes survived reload) | PASS |
| M0 storage unavailable (SecurityError on `localStorage`) -> banner + app fully usable in memory | PASS |
| M0 storage full (`setItem` throws Quota) -> banner, in-memory continues | PASS |
| M0 corrupt storage: bad JSON / `[]` / `null` / number / string / empty / future schema -> banner with Download raw / Import / Start fresh; raw data not overwritten; Start fresh works | PASS |
| M0 corrupt storage: structurally wrong but parseable data (wrong-typed fields) | FIXED (bug 2) |
| M1 `#tests` runner all green | PASS (55/55) |
| M2 create recipe (keyboard-only), fractions `1 1/2`, `1/2` unicode, edit, delete, duplicate, search (incl. regex chars), AND tag filter | PASS |
| M2 alias resolution (`onions` -> Onion), new-ingredient flow prompts for aisle, cancel aborts save | PASS |
| M2 scaler (3, 1.5, 7; invalid input ignored) | PASS |
| M2 validation (letters, `1/0`, negative qty, servings 0/-1/1e3, empty name) | PASS |
| M2 imperial display in recipe detail | N/A BY DESIGN: Settings label says "Unit system for the grocery list"; recipe detail always shows authored units. Grocery imperial display verified (below) |
| M3 schedule by keyboard (+ Add -> dialog -> fractional servings 1.5), by drag (synthetic DnD), move via dialog, move via drag, remove + Undo, copy day, copy week (append/undo, same-week rejected), week nav across year/leap boundaries | PASS |
| M3 touch long-press drag (synthetic pointer events) | PASS logically; real device NOT VERIFIED |
| M3 delete recipe that is scheduled -> confirm names count, removes meals, Undo restores both | PASS |
| M3 data survives reload | PASS |
| M3 browser back/forward from dirty editor | FIXED (bug 1) |
| M4 3 recipes sharing onion/garlic merge with correct totals + sources | PASS (hand-checked, see below) |
| M4 "I have this" drops item and count; restore works; bought via keyboard Space keeps focus; manual items; custom range; reversed/empty range message; editing a recipe updates list | PASS |
| M5 pantry 500 g vs need 800 g -> 300 g; kg vs g, cup vs g, covered -> Already have, incompatible unit ignored | PASS |
| M5 pantry add via alias, edit qty by typing | PASS |
| M5 print stylesheet (grocery + planner), light | PASS |
| M5 print stylesheet in dark theme | FIXED (bug 4) |
| M5 copy-as-text, CSV, JSON export content | PASS |
| M6 export -> Reset -> import restores byte-identical state (settings, plan, pantry, grocery flags, manual items, aisle overrides) and theme | PASS |
| M6 hostile/malformed import: not JSON, array, `{}`, future schema, bad recipe, `__proto__` keys (no prototype pollution, app stable, undo restores) | PASS |
| M6 unit-system switch, week-start switch | week-start switch FIXED (bug 3) |
| M6 dark-mode audit, every view + dialogs/toasts/menus/placeholders, computed contrast >= 4.5:1 | FIXED (bug 5) then PASS |
| M6 375 px: no horizontal overflow on any of 10 routes; layouts reviewed by screenshot (planner, grocery, editor) | PASS |
| M6 console errors on every route, light + dark | PASS (0 errors/warnings) |
| M6 keyboard-only main flow (add recipe -> schedule -> grocery -> mark bought) | PASS (see note on dialog Enter) |
| XSS: `<img src=x onerror=alert(1)>` as recipe name/desc/tag/step/note, `<svg onload=..>"'&amp;` as ingredient, manual item; checked in planner, drawer, picker, chip menu, servings/move dialogs, delete confirm, toasts, grocery, pantry, copy text, CSV, JSON | PASS (inert everywhere, no alerts, no injected elements) |

## Grocery math: hand calculation vs engine

1. Bolognese x6 (factor 1.5), Chili x3 (0.5), Tacos x2 (0.5): onion 1.5+1+0.5 = 3; garlic 4.5+2+1 = 7.5 -> 8 cloves; canned tomatoes 1200+400 = 1.6 kg; ground beef 750+200 = 950 g; olive oil 3 tbsp + 0.5 tbsp = 51.75 ml -> 52 ml; cumin 1.5 tsp -> 8 ml; paprika 1 tsp -> 5 ml; cilantro 0.25 bunch -> 1; salt "to taste" -> one uncounted line with 2 sources. All matched. Imperial: onion 650 g -> 1 1/2 lb, beef 2 1/4 lb, tomatoes 3 3/4 lb, cumin 1 1/2 tsp, oil 3 1/2 tbsp. All matched.
2. Mixed units and cross-family merge: 3 onions (450 g via pieceToGrams 150) + 200 g = 650 g; flour 1 lb + 2 cups (125 g/cup) = 703.6 g -> 705 g; pantry 500 g -> buy 205 g (need 705 g, flagged partial). Matched.
3. Fractional servings and tiny scale: Kbd Soup (serves 2) planned at 1.5 -> factor 0.75: 1.5 kg onion -> 1.125 -> 1.2 kg; 1/2 cup quinoa 118.3 ml -> 88.7 -> 89 ml; 2 cloves -> 1.5 -> 2. Planned at 0.25 servings of an 800 g/4 serving recipe -> 50 g. Pantry 500 g/0.5 kg/2 cups vs 800 g -> 300/300/550 g; pantry 900 g -> "have". Matched.
4. Edge: 42 meals in a week -> 57 lines in 3 ms; empty range -> 0 lines; two-week custom range sums both weeks (onion 1+2 = 3).

## Bugs found and fixed

1. **Browser Back/Forward from a dirty recipe editor silently discarded the draft.** Cause: unsaved-changes guard only covered link clicks and `beforeunload`; the router's `hashchange` handler ran first and unmounted the view (clearing the draft). Fix: `UI.leaveGuard` hook in `ui-common.js` `route()` (restores the URL, ignores that one hashchange) plus `hashGuard` in `ui-recipes.js` that shows the existing "Discard changes?" dialog. Verified Keep editing and Discard.
2. **Wrong-typed data in localStorage crashed views** ("Something went wrong" on Planner/Recipes/Detail), e.g. `tags` as a string or a `null` plan entry. Cause: load used lenient `migrate()` only. Fix: `store.js` load now runs `ENGINE.validateImport` and treats failure as corrupt (banner, raw copy kept, nothing overwritten); `validateImport` also now checks `tags` is an array. Verified with hostile and shape-broken data; valid saved data still loads.
3. **Changing "Week starts on" shifted the shown week one week back each toggle** (Sun->Mon: Dec 6 re-aligned to Mon Nov 30). Cause: `alignWeek()` re-aligned the old first day. Fix: when the setting changes, anchor on mid-week. Verified 9 toggle sequences stay on the same week.
4. **Dark theme leaked into print**: the print `:root` variable block had lower specificity than `:root[data-theme="dark"]`, so printing in dark mode gave invisible white checkmarks on white, faint grey hints, dark inputs. Fix: print variable block uses the same-specificity selectors (wins by order) and today/badge highlights are neutralised in print. Verified computed styles under print rules in dark and light.
5. **Contrast failures**: dark theme `.btn-danger` white on #f2796f (2.71:1, Delete / Reset / Erase buttons); light theme active nav item 4.27:1. Fix: `--danger-contrast` variable (dark text in dark theme), active nav uses `--primary-hover`. Now 7.03 / 5.51.
6. **Recipe card showed raw float for fractional servings** (`0.6666666666666666 servings`). Fix: `UTIL.formatQty` (now "2/3 servings").
7. **Zero-quantity ingredient produced a "0 g" grocery line.** Fix: engine skips lines with qty <= 0. Regression tests added for 2 and 7-adjacent cases (47 tests).

## Fixed after QA

1. **"Week starts on" orphaned grocery data.** `ENGINE.rekeyGrocery` re-keys `state.grocery` when the setting changes (`STORE.updateSettings`, undo-able; Settings shows an Undo toast). Keys use the same mid-week anchor as the planner (key + 3 days, aligned), so ticks and manual items stay on the week the user is looking at; collisions merge (have/bought unions, manual items de-duplicated by id). Verified in the browser (Mon -> Sun: flags and "Milk" stayed, undo restored byte-identical grocery data).
2. **Bought tick ignored later growth.** `bought[key]` now stores `true` (legacy, still honoured) or `{qty}` (base-unit quantity at tick time). If the to-buy quantity later exceeds it the line returns to state `buy` with `note` "Need N more (bought M)" (shown as a badge in the grocery UI). Shrink/equal stay bought. `migrate` normalises odd values; `validateImport` rejects non-object `bought`/`have`. Verified in the browser (7 cloves ticked, plan grows to 13 -> "Need 6 cloves more (bought 7 cloves)", box unticked).
3. **Touch targets.** Icon buttons, chip menu, copy-day, slot-add, tag chips, nav tabs and checkbox labels are >= 32 px on desktop and >= 44 px under `@media (pointer: coarse)`. Measured at the 375 px emulation (coarse): 44x44 for chip menu, copy-day, slot-add, line checkbox rows, small buttons, filter chips. Desktop measured 32x32 / 36 px nav.
4. **CSV quantities** are decimals (`0.5`, `1.5`; max 3 places), never `1/2`. Text export unchanged.
5. **Enter in the New ingredient dialog** now submits from selects as well as inputs (dialog `keydown` handler; an open native dropdown still handles Enter itself). Verified with real key presses: Enter on the aisle select showed the validation error, then picking an aisle and Enter saved.
6. **Desktop meal chips** wrap at word boundaries (`overflow-wrap: break-word`, no hyphenation), clamp to 3 lines and carry the full name as a tooltip; on desktop the menu button moved beside the servings line so names get the full chip width.

Self-tests: 55/55 (47 + 8 new: bought equal/shrink, grow, legacy `true`, unit-converted mass, flag normalisation/validation, rekey + merge, list after week-start change, CSV decimals).

## Remaining known issues (accepted)

- `clove` and plain-count lines of the same ingredient never merge (by spec): "8 cloves Garlic" and "1 Garlic" are separate.
- Recipe detail intentionally shows authored units and ignores the unit-system setting.
- Bought comparison is per base unit; a ticked line whose total grows only after a pantry change is handled the same way (compared on the quantity left to buy).
- Autocomplete dropdown from the previous ingredient row can remain visible behind the "New ingredient" dialog when fields were set programmatically; not reproduced with real typing.
## Not verified / limitations

- Real touch device (long-press drag, on-screen keyboard, 375 px emulation only) and real mobile browsers.
- Real print dialog/preview: print styles were verified by applying the `@media print` rules to the screen and checking computed styles/screenshots, not by an actual print.
- Native HTML5 drag from a real mouse: verified with synthetic DragEvents only.
- `file://` usage (built-in browser lacks localStorage there; verified over http://localhost only).
- Only Chromium (built-in browser) tested; Firefox/Safari untested. Screen reader behaviour not tested (only roles/labels/focus order inspected).
- Real clipboard write (copy-as-text content verified through a stubbed `UI.copyText`; toast shown).
- Window-size changes are not reflected in the code review above beyond 375 px and 1200-1280 px.

## Files changed by QA

`src/ui-common.js` (leave guard, week alignment), `src/ui-recipes.js` (hash guard, card servings), `src/store.js` (validated load), `src/engine.js` (tags check, zero qty), `src/style.css` (danger contrast, nav contrast, print variables), `src/tests.js` (2 tests). `index.html` rebuilt; `build.ps1 -Check` passes.

## Feature: Confirm purchase (Already have -> Pantry)

Behaviour: per-line **Confirm purchase** and **Confirm all (N)** (dialog states the count) on "Marked as have" lines; one atomic `STORE.confirmPurchase` mutation, one-step Undo toast, aria-live announcement. Adds the line's to-buy quantity (`baseQty`, i.e. after pantry subtraction, so partly covered lines do not double count) to the pantry in the existing pantry unit (converted), counts rounded up; clears list `have`/`bought` flags. Quantity-less `{have:true}` only for uncounted lines with no pantry entry (it means "always in stock" and hides the item from all lists). Skipped with a clear toast and flag kept: incompatible pantry unit family, uncounted item whose pantry entry has a quantity; manual items get no button. Pantry quantities are not auto-depleted when cooking (documented limitation).

Verified (built-in browser, http://localhost:8130, real clicks for confirm/Undo/Confirm all):
- Self-tests 65/65 (55 + 10 new: merge same unit, g/kg, lb, ml/cup, catalog conversion, incompatible, uncounted, count pieces, no entry, purchaseFromLine, end-to-end same-week and next-week coverage, partial-pantry remainder).
- Single confirm: pantry entry created (355 ml flour), line became "In pantry", button gone, toast + live-region text. Partly covered line (pasta 400 g need, 150 g pantry): adds 250 g -> 400 g. Undo restored pantry and flag exactly.
- Confirm all (7 of 8 marked; dialog text mentioned the 1 amountless item): all flags cleared, pantry quantities correct, no Confirm buttons left. Next week's smaller/equal flour need was covered ("In pantry").
- Skip paths: pantry pasta in cups vs 400 g -> error toast, pantry and flag unchanged; amountless pepper with an existing pantry quantity -> error toast, unchanged.
- Pantry page shows the new entries as normal editable qty + unit rows; reload persisted the pantry; exported JSON passes `validateImport`/`migrate` unchanged. No console errors.
- 375 px emulation (coarse pointer): no horizontal overflow, Already have buttons all 44 px high.

Not verified / limitations: real touch device and screen reader (labels and live region inspected only); keyboard-only focus flow after confirm (focus lands on the next Confirm button via the existing focus restore); Undo after other un-snapshotted edits restores the state from before the confirmation (existing single-level undo design); pantry is shared across weeks, so two weeks needing the same stock are both shown as covered.

## Feature: Mark as cooked (planner -> Pantry deduction)

Behaviour: chip menu **Mark as cooked** / **Mark as not cooked** (not offered when the recipe is missing). One atomic, undo-able `STORE.markCooked` deducts each recipe ingredient scaled by `entry.servings / recipe.servings` from Pantry entries that have a quantity (unit families and catalog `pieceToGrams`/`cupToGrams` conversions as in the grocery engine; take rounded up like grocery amounts and clamped at 0; a depleted entry is removed). "Always in stock" entries are untouched; not-in-pantry, uncounted and incompatible lines are skipped and summarised in the Undo toast. `entry.cooked` records the amounts actually taken, so **Mark as not cooked** restores exactly (recreating removed entries). Cooked entries are excluded from the grocery list (note "N cooked meals not included"), their servings cannot be changed (UI hint + store), moving keeps the state, removing does not restore the pantry, copyDay/copyWeek do not copy it, the week summary counts cooked meals. Old data without the field stays valid; migrate/validateImport sanitise it.

Verified (built-in browser, http://localhost:8140, temporary HttpListener, stopped afterwards):
- Self-tests 79/79 (65 + 14 new: scaling 8 vs 4, fractional servings, g/kg/oz/lb, ml/tsp/cup and the 354.88 -> 355 ml rounding, cross-family via catalog both ways, clamp + removal + multi-line accumulation, always-in-stock, not-in-pantry/uncounted/incompatible, empty pantry qty and missing recipe, exact unmark restore incl. recreated entry and changed pantry unit, grocery exclusion, copy without cooked, migrate/validateImport with/without/garbage cooked and export round trip).
- Real keyboard flow: focus chip menu button, Enter (menu opens on "Mark as cooked"), Enter. Example: Stew x8 of a 4-serving recipe, pantry flour 1000 g / olive oil 1 l / onion 3 / rice 100 g / salt always: flour 600 g, oil 0.29 l (3 cups -> 710 ml), onion and rice depleted and removed, salt untouched, sugar skipped; toast "Deducted 4 ingredients from pantry; 1 skipped (1 not in pantry); 1 always in stock". Pantry page showed the new values. Grocery: 0 items to buy plus the "1 cooked meal not included" note. Mark as not cooked restored the pantry exactly; Undo (toast button, DOM click) after mark worked, and the Undo after unmarking was not exercised separately (same snapshot mechanism). Reload kept the cooked state and pantry. Change servings on a cooked meal: aria-disabled item, toast hint, `setMealServings` returns false.
- Via the store API in the page: move keeps cooked; copyDay and copyWeek copies are not cooked; remove does not touch the pantry and Undo restores the cooked chip; deleteRecipe(removePlanned) + Undo restores cooked state and pantry; export -> import round trip identical.
- Recipe name `Stew <img src=x onerror=...>`: inert in chip, menu label, toast and the servings hint (toasts use textContent; no injected elements, no handler ran).
- Dark mode: cooked chip text 163,172,166 on 38,43,47 (about 6.9:1), check + "Cooked" label (not colour-only). 375 px emulation (coarse pointer): no horizontal overflow, menu button 44x44, menu items 44 px (this feature raised the pre-existing 33 px chip-menu items), popup inside the viewport. 1280 px desktop layout reviewed by screenshot. No console errors on the six routes.

Not verified / limitations: print preview of a cooked chip (CSS only: double left rule + label, light colours); real touch device and screen reader (labels, `aria-disabled`, polite live toast region inspected only); the toast Undo button was triggered with DOM `click()` (a coordinate click missed it), not a verified real mouse click; store-level move/copy/remove/delete-recipe checks were driven through `STORE` calls rather than the chip dialogs; the "Every meal planned in this range is already cooked" empty-state text was not exercised in the browser. Marking cooked is manual, leftovers are not tracked, pantry quantities only deplete via this feature or manual edits, and single-level undo applies (an unrelated undo-able action between marking and Undo replaces the snapshot).

## Feature: Pantry coverage (visibility while planning)

Behaviour: `ENGINE.pantryCoverage(state, recipe, servings)` (pure; see API.md) classifies each ingredient as have / partial (with short amount) / always / missing / unknown using the grocery engine's scaling, rounding and unit conversions. UI: Planner "+ Add" picker (badge "Pantry 5/9 · 2 partial", expandable "Pantry check" at the live Servings value, debounced refresh, optional "Most pantry-ready first" order), recipe drawer badge, chip menu "Pantry check...", recipe detail statuses with a toggle, legend and link to `#pantry`. Derived data only: no storage or schema change. Badges are hidden while the pantry is empty.

Verified (built-in browser, http://localhost:8150, temporary HttpListener, stopped afterwards):
- Self-tests 87/87 (79 + 8 new engine tests: full cover, partial + short amount, g/kg/lb and ml/cup and piece/cup conversions, always in stock, missing/have:false/zero stock, uncounted/incompatible/uncounted pantry unit, fractional servings, servings flip, empty pantry, zero ingredients, duplicate lines, purity, imperial).
- Picker (real clicks and key presses): search + Tab to Servings + typing "8" updated the badge live (Bolognese 5/12 with 2 partial at 4 servings became 4/12 with 3 partial at 8) while the caret stayed in the Servings field; Tab/Enter on the Pantry check toggle expanded the panel with amounts ("need 1 kg - pantry has 300 g - short 700 g", "6 cloves vs 2 cloves", "Always in stock" for salt "to taste"); Order > Most pantry-ready first sorted by in-pantry share; picking still adds the meal with the typed servings. Empty pantry: no badges, no Order select, a hint line.
- Chip menu: "Pantry check..." second item (Mark as cooked stays first); dialog at planned servings (8 of a 4-serving recipe); cooked entry shows the "already deducted" note; Escape returns focus to the meal menu button.
- Recipe detail: statuses per row with the scaler (1 serving gave "125 g ground beef"), Show pantry status toggle off/on, legend, `#pantry` link.
- XSS: recipe `<img src=x onerror=alert(1)>`, ingredients `<svg onload=alert(1)>X` and `<img ...> thing`, unit `<b>bunch</b>`: inert in picker (badge, panel, live region), drawer, chip dialog and detail page (no injected elements, alert never called).
- Dark and light computed contrast >= 4.5:1 for badge, status labels, glyphs, details and help text (lowest 4.63:1, light green glyph on the panel surface). 375 px emulation (coarse pointer): no horizontal overflow in the picker dialog, toggle/pick/select 44 px high.
- Performance: 211 recipes (10 seed + 200 synthetic): coverage for all 211 about 7 ms, planner render with 211 drawer badges about 10 ms, picker open about 60 ms, sort switch about 40 ms; servings refresh debounced (180 ms).
- No console errors.

Not verified / limitations: real touch device and screen reader (labels, live region and `aria-expanded` inspected only); print preview (CSS hides badges, statuses and legend; checked by rule, not by printing); keyboard navigation inside an expanded panel is plain tab order; no chip indicator on meal chips (too cramped); coverage is per recipe in isolation, so two planned meals that need the same stock both show as covered (use the Grocery list for the week); units in the list follow the grocery rounding (for example "2 tbsp" shows as "30 ml" in metric); a meal marked cooked is shown against the current (already reduced) pantry.
