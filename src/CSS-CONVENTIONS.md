# CSS conventions (src/style.css)

Shell (fixed in shell.html): `#view` (main, render target), `#banner` (role=alert; empty = hidden), `#toast` (aria-live), `<dialog id="dialog">`, `#theme-toggle`, nav links `a[data-route=planner|recipes|grocery|settings|pantry]` (set `aria-current="page"` on active).
Theme: `<html data-theme="light|dark">` overrides; absent = system.

Layout helpers: `.view-header` (h1 + `.actions`), `.toolbar` (+ `.grow`), `.row`, `.stack`, `.grid-2`, `.spacer`, `.muted`, `.small`, `.right`, `.nowrap`, `.sr-only`, `.no-print`, `[hidden]`.

Buttons: `.btn` + `.btn-primary | .btn-secondary | .btn-danger | .btn-ghost`, `.btn-sm`, `.btn-icon` (+ `.is-danger`), `.btn-link`, `.btn-group`.
Forms: `.field` (label + control + `.hint` + `.error`), `.field-row`, `.check` (label wrapping checkbox), `fieldset/legend`, `.search-input`, `.radio-group`. Inputs/selects/textarea are styled by element. Invalid: `aria-invalid="true"` or `.is-invalid`.
Recipe editor: `.ing-row` (grid: qty, unit, name `.autocomplete`, remove btn; optional `.note`), `.step-row` (`.step-num`, textarea, buttons), `.autocomplete` + `ul.autocomplete-list > li[aria-selected]`.

Cards: `.card`, `.card-title`, `.card-meta`, `.card-actions`; `.recipe-grid > .recipe-card` (`.card-desc`), `.tags > .tag`, `.chip` (`button.chip.is-active` / `aria-pressed=true` for filters), `.badge`, `.empty-state` (`.empty-icon`, h2/h3, p, button).
Recipe detail: `.recipe-detail` (2 cols), `ul.ingredients > li > .qty`, `ol.steps`, `.scaler`.

Dialog: content of `#dialog` = `.dialog-head` (h2#dialog-title + close `.btn-icon`) + `.dialog-body` + `.dialog-foot`; add class `dialog-wide` to dialog for wide. `.picker-list > li > button.btn`.
Banner: `.banner` (+ `.is-error`) containing `.banner-text` + button. Toast: `.toast` (+ `.is-error|.is-success`, optional inner `button` for Undo) appended to `#toast`.

Planner: `.planner-layout` (drawer + main), `.week-nav` (`.week-label`), `.recipe-drawer` (`details` or div; `.drawer-search`, `ul.drawer-list > li > .drawer-item[draggable]` with `.name`, `.meta`).
Grid `.week-grid` (desktop: col 1 = row heads, cols 2-8 = days; row 1 = day heads, rows 2-4 = meals). DOM:
- `.corner` (empty div), 3 x `.row-head` (meal name), 7 x `.col-head` (`.is-today`, inner `.date`) -- these are hidden on mobile.
- per day: `<div class="day-group">` containing `<div class="day-label">` (hidden on desktop, shown on mobile) + 3 `.slot`s. `.day-group` is `display:contents` on desktop, so give explicit inline placement: `style="grid-column:C;grid-row:R"` on `.corner`, `.col-head`, `.row-head`, `.slot` (C = 1..8, R = 1..4). Mobile switches to display:block and ignores the placement.
- `.slot[data-meal="breakfast|lunch|dinner"][data-date]`; states `.drop-target` (or `.drag-over`); inside: `.meal-chip` (+ `.dragging`; children `button.chip-name`, `.chip-servings`, `button.btn-icon.chip-menu`), `button.slot-add` (text "+ Add").
- `.menu-pop` (absolute popup inside chip; chip is position:relative) with plain buttons (`.is-danger`).
- `.meal-chip.is-ghost` for touch-drag ghost.
Day-label on mobile: `.day-label` (+ `.is-today`), meal name shown via `.slot::before` from `data-meal`.

Grocery: `.grocery-summary` (`.grocery-count`), `.aisle > h3.aisle-title (.count) + ul.line-list > li.line`. Line: `label.line-check > input[type=checkbox] + span.qty + span.name`, `.line-actions`, `.sources` (collapsible details/ul), `.is-bought` (strike-through), `.is-uncounted`. "Already have": `details.have-section`. Generic `details > summary` styled.
Pantry: `.pantry-add`, `ul.pantry-list > li.pantry-item (.name, number input, select)`.
Settings: `.settings-form`, `.settings-section` (h2 + fields), `.danger-zone`.
Tests: `.test-summary (.is-pass|.is-fail)`, `ul.test-list > li.test-pass|.test-fail` (+ `.test-detail`); the check/cross glyph is added by CSS.

Print: hides header/nav/toolbars/buttons/`.line-actions`/`.recipe-drawer`/`.no-print`; grocery shows one column with square checkboxes; `.sources` hidden. Put `.no-print` on anything else interactive.

Pantry coverage: `.pantry-badge` (+ `.pb-ready|.pb-some|.pb-none`, first span = glyph), `.pstat` (+ `.pstat-have|always|partial|missing|unknown`), `.pcheck` (`.pcheck-summary`, `.pcheck-group > h3.pcheck-h + ul.pcheck-list > li` with `.pcheck-name`, `.pcheck-detail`), picker `.pk-item > .pk-row (.pk-pick, .pk-toggle) + .pk-panel`, recipe detail `.pantry-toggle`, `.pantry-summary`, `.pstat-line`, `.pantry-legend`. Text uses `--text`/`--text-muted` (colour only tints glyphs/borders); all hidden in print.
