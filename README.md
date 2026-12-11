# Meal Planner

A single-file, offline meal planner and grocery list generator. Plan breakfast, lunch and dinner for the week from your own recipes, then get a grocery list that merges ingredients across recipes, groups them by supermarket aisle and shows where each amount comes from.

No server, no accounts, no dependencies. Open `index.html` and go.

## Features

- **Recipes**: library with search and tag filter; editor with ingredient autocomplete, quantities such as `1 1/2`, `½`, `0.5`; reorderable steps; duplicate, delete, servings scaler. 10 sample recipes included.
- **Weekly planner**: 7-day x 3-meal grid, drag and drop (mouse; touch long-press), a keyboard-friendly "+ Add" picker, per-meal servings, move, remove, copy day, copy week.
- **Grocery list**: derived automatically from the plan. Merges units (g/kg/oz/lb, ml/l/tsp/tbsp/cup), scales by servings, groups by aisle, "where from" per line, "I have this" and "bought" ticks, manual items, custom date range, aisle override.
- **Pantry**: items you always have (optionally with a quantity that is subtracted from the list).
- **Confirm purchase**: items marked "I have this" can be confirmed from the "Already have" section (one by one, or "Confirm all"); the amounts are added to your Pantry as quantities and the item leaves "Already have". Undo-able.
- **Mark as cooked**: a planned meal's menu has **Mark as cooked**; its ingredients (scaled by the planned servings) are deducted from your Pantry quantities, with an Undo toast. **Mark as not cooked** restores exactly what was taken. Cooked meals are left off the grocery list. Manual by design: nothing is deducted until you mark a meal.
- **Pantry coverage**: while planning, see which ingredients of a recipe your Pantry already holds. "Pantry 5/9" badges and an expandable "Pantry check" in the Planner's + Add picker (live with the servings you type, optional "most pantry-ready first" order), badges in the recipe panel, "Pantry check..." on a planned meal, and per-ingredient statuses on the recipe page. Read-only and per recipe (stock needed by other planned meals is not subtracted).
- **Output**: print stylesheet, copy as text, CSV (decimal quantities) and JSON export. Controls are 44 px on touch screens.
- **Settings**: week start, metric/imperial, default servings, light/dark/auto theme, full JSON backup/restore, reset.
- Undo for the last destructive action (toast "Undo"), accessible dialogs, responsive layout.

## Quick start

1. Open `index.html` in a modern browser (double-click, `file://` is fine).
2. Browse the sample recipes, add meals in the Planner, open Grocery.

Data is stored in the browser's `localStorage`. On `file://` pages each browser (and each browser profile) has its own separate storage, so data does not follow you between browsers. Use **Settings > Export all data** regularly as a backup. If storage is blocked or full, the app keeps working in memory and shows a banner.

## Project layout

```
index.html        Built output (the deliverable; generated from src/)
build.ps1         Build script (PowerShell 5.1)
build.js          Equivalent build script for Node (untested)
test-node.js      Headless test runner for Node (not run yet)
PLAN.md           Original design plan
API.md            Engine API (constants, seed, util, units, engine, tests)
BUILD.md          Build notes
ARCHITECTURE.md   How the code fits together
USER-GUIDE.md     End-user walkthrough
src/
  shell.html      HTML shell with /*__CSS__*/ and /*__JS__*/ placeholders
  style.css       All styles (see CSS-CONVENTIONS.md)
  constants.js seed.js util.js units.js engine.js    pure logic, no DOM
  store.js        State, persistence, mutators, undo
  tests.js        Self-test suite
  ui-common.js    Router, dialogs, toasts, banners, helpers
  ui-recipes.js ui-planner.js ui-grocery.js ui-pantry.js ui-settings.js
  boot.js         Starts the app
  CORE-API.md     Store/UI API for view authors
  CSS-CONVENTIONS.md
```

## Build

`index.html` is generated; edit files in `src/`, then rebuild:

```
powershell -ExecutionPolicy Bypass -File build.ps1          # build
powershell -ExecutionPolicy Bypass -File build.ps1 -Check   # sanity check
```

`build.js` does the same with `node build.js [--check]`, but it needs Node and has not been tested. See [BUILD.md](BUILD.md).

## Tests

- In the browser: open `index.html#tests` (also linked from Settings > About). Shows a pass/fail list.
- Headless: `node test-node.js` runs the engine tests under Node. It requires Node and has not been run.

## Tech and constraints

Vanilla HTML/CSS/JS (ES5-style, one shared global script scope, no modules, no framework, no network). Works from `file://` and offline. All user text is HTML-escaped via `UTIL.esc`.

## Limitations

- Data is per browser/profile; no sync between devices.
- Single-level undo.
- No recipe photos (would bloat localStorage).
- Ingredient conversions between families (for example "2 onions" and "200 g onion") only merge when the catalog defines a conversion; otherwise they stay as separate lines by design.
- Marking a meal as cooked is manual; leftovers are not tracked, and pantry quantities only go down through this feature (or by editing them).
- The grocery list only reflects the plan; ticks are stored per week (or per list range key).

## Out of scope (future ideas)

Accounts and cloud sync, nutrition tracking, recipe import from URLs, price comparison, online ordering, shared household lists, recipe photos, sharing a list via link.
