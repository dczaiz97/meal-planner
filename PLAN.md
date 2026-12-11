# Meal Planner — Implementation Plan

Deliverable: one self-contained `index.html` (HTML + CSS + vanilla JS), works from `file://`, offline, no build step, no dependencies. Data lives in `localStorage` with JSON export/import.

---

## 1. Architecture

Single file, one `<script>`, organized into clearly marked sections. Strict one-way dependency: **UI → Store → Engine/Data**. The engine never touches the DOM.

| # | Section | Responsibility |
|---|---------|----------------|
| 1 | `CONSTANTS` | Aisles, unit tables, meal types, schema version |
| 2 | `SEED` | Canonical ingredient catalog (~100) and ~10 sample recipes |
| 3 | `UTIL` | id generation, date helpers (ISO `YYYY-MM-DD`, week math), fraction parser, number formatting, escaping |
| 4 | `UNITS` | Unit families, conversion to base unit, display-unit normalization |
| 5 | `ENGINE` | Pure functions: scale, aggregate, merge, subtract pantry, group by aisle |
| 6 | `STORE` | App state, load/save/migrate, mutation functions, change notification |
| 7 | `UI` | Render functions per view, event delegation, drag and drop, dialogs |
| 8 | `TESTS` | Self-test runner, only executed at `index.html#tests` |
| 9 | `BOOT` | Load state, first-run seeding, initial render, hash routing |

**Rendering approach:** state → `render()` functions that rebuild the active view's HTML via template strings (all user text escaped). Events use delegation on the view root with `data-action` attributes. No virtual DOM; views are small enough to re-render whole.

**Routing:** hash-based (`#planner`, `#recipes`, `#recipe/<id>`, `#grocery`, `#pantry`, `#settings`, `#tests`).

---

## 2. Data model

All state is one JSON object under key `mealplanner.v1`.

```
State {
  schemaVersion: 1,
  settings: { weekStart: 'mon'|'sun', unitSystem: 'metric'|'imperial',
              defaultServings: number, theme: 'light'|'dark'|'auto' },
  ingredients: { [id]: Canonical },        // catalog
  recipes:     { [id]: Recipe },
  plan:        { [date]: { breakfast: Entry[], lunch: Entry[], dinner: Entry[] } },
  pantry:      { [ingredientId]: { have: true, qty?: number, unit?: string } },
  grocery:     { [weekStartDate]: { have: {[key]: true}, bought: {[key]: true},
                                    manual: ManualItem[] } },
  aisleOverrides: { [ingredientId]: aisleId }
}

Canonical  { id, name, aliases: string[], aisle, family: 'mass'|'volume'|'count',
             conversions?: { pieceToGrams?: n, cupToGrams?: n } }
Recipe     { id, name, description, servings, prepMin?, cookMin?, tags: string[],
             steps: string[], ingredients: RecipeIngredient[], updatedAt }
RecipeIngredient { ingredientId, qty: number|null, unit: string, note? }
Entry      { id, recipeId, servings }
ManualItem { id, name, qty?, unit?, aisle }
```

Design decisions:

- **The grocery list is derived, never stored.** Only user overrides (have / bought / manual items / aisle overrides) persist. Editing a recipe or the plan automatically updates the list.
- **Grocery flags are keyed by `ingredientId|unit`** (the merged line identity), scoped per week.
- **Deleting a recipe** that is scheduled: warn with count of planned meals; on confirm, remove those entries too.
- **Schema versioning:** `schemaVersion` plus a `migrate(state)` function chain, even though v1 is the only version.
- **Persistence:** save is debounced (~200 ms) after each mutation. Wrapped in try/catch. If storage is unavailable or full, show a persistent banner and keep running in memory.

---

## 3. Aggregation engine (the risky part)

Pure function: `buildGroceryList(state, rangeStart, rangeEnd) → Line[]`

**Units**

- Base units: **mass → g**, **volume → ml**, **count → piece**.
- Table of unit → `{family, toBase}`: g 1, kg 1000, oz 28.3495, lb 453.592, ml 1, l 1000, tsp 4.929, tbsp 14.787, cup 236.588, piece 1 (aliases: "", "pc", "clove", "slice", "can", "pinch" map to count-like or special).
- Unit aliases and plural normalization (`tablespoons` → `tbsp`).
- `pinch`, `to taste`, or null quantity → **uncounted** flag (listed once with no total).

**Algorithm**

1. Collect every `Entry` whose date is in range.
2. For each entry: `factor = entry.servings / recipe.servings`; for each recipe ingredient with qty: `scaledQty = qty * factor`.
3. Convert `(scaledQty, unit)` to base units. Produce a bucket key `ingredientId + family`.
4. Sum within the bucket; record **sources** `[{recipeName, date, meal, qty+unit}]` for the expandable "where from".
5. **Cross-family handling:** if the same ingredient appears in two families (e.g. "2 onions" count and "200 g onion" mass) and the catalog defines a conversion (`pieceToGrams`), convert count to mass and merge. Otherwise keep as two separate lines. Never produce a guessed total.
6. **Pantry subtraction:** if pantry has a quantity for that ingredient in a compatible family, `toBuy = max(0, need - have)`. If pantry is flagged `have` with no quantity, the line is excluded and shown in "Already have". A per-list "have it" flag does the same.
7. **Display normalization:** choose the display unit from the base amount and unit system setting (e.g. mass ≥ 1000 g → kg; volume ≥ 15 ml → tbsp/cup in imperial or ml/l in metric). Pick the largest unit where the value ≥ 1, round to practical precision (g to nearest 5 above 100 g; kg to 0.1; tsp/tbsp/cup to nearest 1/4).
8. **Rounding:** count items always `ceil`. Other quantities round up on display so the list never under-buys.
9. Group lines by `aisleOverrides[id] ?? catalog.aisle`, sort aisles in store-walk order, items alphabetically.
10. Append manual items into their aisles.

**Line shape:** `{ key, ingredientId, name, qty, unit, uncounted, aisle, sources[], state: 'buy'|'have'|'bought' }`

---

## 4. UI design

**Shell:** top nav (Planner · Recipes · Grocery · Pantry · Settings), theme via CSS variables with `prefers-color-scheme` + manual toggle. Mobile: nav becomes bottom tab bar.

**Planner**
- 7-column × 3-row grid (CSS grid), week header with prev / next / today.
- Left drawer: searchable recipe list (collapsible on mobile).
- Drag recipe card → slot (HTML5 DnD on desktop). Drag a planned meal between slots. Drop zones highlight.
- **Non-drag path:** "+" in each slot opens a recipe picker dialog; planned meal chip has a menu: change servings, move, remove. Keyboard operable.
- **Touch:** long-press-to-drag via Pointer Events fallback (the HTML5 DnD API is unreliable on mobile); the "+" button is the guaranteed path.
- Copy day / copy week to another week.

**Recipes:** card grid + search + tag filter. Editor form with dynamic ingredient rows (autocomplete from catalog, unit select, quantity accepting `1 1/2`, `½`, `0.5`) and reorderable steps. Detail view with servings scaler.

**Grocery:** range defaults to visible week. Aisle sections, each line: checkbox (bought), quantity + unit, name, "I have this" toggle, expandable sources. Collapsed "Already have" section. Counter "N items to buy". Add manual item. Print (`@media print`), copy as text, export CSV/JSON.

**Pantry:** list of always-have items with optional quantity, add from catalog, restore.

**Settings:** week start, unit system, default servings, theme, export/import/reset backup.

**Accessibility:** semantic elements, `aria-live` for list changes, focus management in dialogs (`<dialog>`), visible focus ring, contrast checked in both themes.

---

## 5. Milestones and acceptance criteria

**M0 — Skeleton & storage** (small)
- Single file loads from `file://` with nav, theme, routing, empty views.
- State loads/saves/migrates; storage failure shows banner.
- ✅ Reload preserves state; blocking localStorage doesn't crash the app.

**M1 — Units, catalog & engine + self-tests** (core)
- UNITS, UTIL (fraction parser), SEED catalog, full ENGINE, `#tests` runner.
- Test cases: unit conversions both ways; merge across recipes; scaling by servings; cross-family with and without conversion; uncounted items; ceil on counts; pantry full/partial subtraction; aisle override; empty range.
- ✅ All self-tests pass at `#tests`; no UI needed yet.

**M2 — Recipes**
- Library, search, tag filter, editor with autocomplete and new-ingredient flow (prompts for aisle), duplicate, delete, detail view with scaler, 10 seed recipes with overlapping ingredients.
- ✅ Create, edit and delete a recipe; fractions parse; scaler is correct; ingredient aliases resolve to one catalog entry.

**M3 — Planner**
- Grid, week navigation, drag and drop (desktop), "+" picker (all devices), servings override, multi-recipe slots, move/remove, copy day/week, delete-recipe warning.
- ✅ Schedule and move meals by mouse, by keyboard and on a touch device/emulation; data survives reload.

**M4 — Grocery list**
- Wire engine to UI: aisle grouping, sources, have/bought toggles, "Already have" section, manual items, range selection, empty state.
- ✅ Plan 3 recipes sharing onions/garlic → merged lines with correct totals and sources; marking "have" drops the item and updates the count; editing a recipe updates the list.

**M5 — Pantry & output**
- Pantry page with partial quantities, print stylesheet, copy-as-text, CSV/JSON export.
- ✅ Pantry 500 g flour vs need 800 g → shows 300 g; print preview is clean one-column; clipboard text is readable.

**M6 — Settings, backup & polish**
- Full JSON export/import with validation, reset, unit system switch, week start, dark mode audit, empty states, responsive pass, accessibility pass, console-error check.
- ✅ Export → reset → import restores everything; app usable at 375 px wide; keyboard-only run-through of the main flow succeeds.

---

## 6. Testing strategy

- **Automated:** the `#tests` runner (engine, units, fraction parser, migration, import validation). Runs in-browser, shows pass/fail list, exit state also logged to console.
- **Manual script per milestone** (written in the milestone's acceptance criteria above), executed by loading the file in the browser and driving it.
- **Edge-case checklist:** the nine cases in the spec (mixed units, fractions, recipe edited/deleted after scheduling, no-quantity items, fractional servings, empty/21+ meal weeks, unavailable storage, corrupt storage → offer reset).

---

## 7. Risks and mitigations

| Risk | Mitigation |
|------|-----------|
| Wrong merged totals erode trust | Conservative merge rules, never guess conversions, tests first (M1) |
| Touch drag-and-drop unreliable | "+" picker is the primary mobile path; Pointer Events drag as enhancement |
| `file://` storage differs per browser/profile | Prominent export/import, noted in Settings and first-run hint |
| File grows large and hard to edit | Strict section markers; engine and units kept pure and separate |
| XSS from user text in template strings | Single `esc()` helper used on every interpolated value; no `innerHTML` with raw input |
| Ingredient naming chaos | Catalog + aliases + autocomplete; unknown names force an explicit aisle choice |

---

## 8. Out of scope (future ideas)

Accounts and cloud sync, nutrition tracking, recipe import from URLs, price comparison, online ordering, shared household lists, recipe photos, shopping-list sharing via link.

---

## 9. Decisions still open (defaults in bold)

1. Default unit system: **metric**.
2. Week starts on: **Monday**.
3. Recipe photos: **not in v1** (would bloat localStorage).
4. Seed catalog language/locale: **English, generic supermarket aisles**.
