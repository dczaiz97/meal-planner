/* ===== UI: planner ===== */
(function () {
  var esc = UI.esc;
  var MEALS = CONSTANTS.MEAL_TYPES;

  // ---- UI-only state (survives re-renders) ----
  var drawerQ = '';
  var drawerOpen = null;       // null = default (open on desktop, closed on narrow screens)
  var openMenu = null;         // entry id whose chip menu is open
  var pendingFocus = null;     // selector to focus after the next render
  var drag = null;             // HTML5 drag payload {kind:'recipe'|'meal', id}
  var touch = null;            // long-press touch drag state
  var suppressClickUntil = 0;
  var docBound = false;
  var rootRef = null;

  function narrow() { return !!(window.matchMedia && window.matchMedia('(max-width: 960px)').matches); }
  function isOpen() { return drawerOpen === null ? !narrow() : drawerOpen; }
  function slotEntries(s, date, meal) { return (s.plan[date] && s.plan[date][meal]) || []; }
  function servLabel(n) { return UTIL.formatQty(n) + (n === 1 ? ' serving' : ' servings'); }
  function fk(k) { return '[data-focus-key="' + k + '"]'; }
  function addKey(date, meal) { return 'add-' + date + '-' + meal; }
  function focusLater(sel) { pendingFocus = sel; }
  function rerender() { UI.render({ force: true }); }

  // ---------------------------------------------------------------- render
  function chipHTML(s, e, date, meal) {
    var r = s.recipes[e.recipeId];
    var open = openMenu === e.id;
    var cooked = !!e.cooked;
    var h = '<div class="meal-chip' + (r ? '' : ' is-missing') + (cooked ? ' is-cooked' : '') + (open ? ' menu-open' : '') + '" draggable="true" data-action="chip" data-id="' + esc(e.id) + '">';
    h += '<div style="flex:1;min-width:0">';
    if (r) h += '<button type="button" class="chip-name" data-action="open-recipe" data-recipe="' + esc(r.id) + '" title="' + esc(r.name) + '"><span class="chip-text">' + esc(r.name) + '</span></button>';
    else h += '<span class="chip-name chip-missing" title="This recipe was deleted. Remove or move this entry.">Deleted recipe</span>';
    if (cooked) h += '<span class="chip-cooked">' + UI.icon('check', { size: 13 }) + 'Cooked</span>';
    h += '<span class="chip-servings">' + esc(servLabel(e.servings)) + '</span></div>';
    h += '<button type="button" class="btn btn-icon btn-ghost chip-menu" data-action="chip-menu" data-id="' + esc(e.id) + '" data-focus-key="menu-' + esc(e.id) + '"' +
      ' aria-haspopup="menu" aria-expanded="' + open + '" aria-label="Meal options for ' + esc(r ? r.name : 'deleted recipe') + (cooked ? ' (cooked)' : '') + '">' + UI.icon('dots') + '</button>';
    if (open) {
      h += '<div class="menu-pop" role="menu" data-action="menu" aria-label="Meal options">' +
        (cooked
          ? '<button type="button" role="menuitem" data-action="m-uncook" data-id="' + esc(e.id) + '">Mark as not cooked</button>'
          : (r ? '<button type="button" role="menuitem" data-action="m-cook" data-id="' + esc(e.id) + '">Mark as cooked</button>' : '')) +
        (r ? '<button type="button" role="menuitem" data-action="m-pantry" data-id="' + esc(e.id) + '">Pantry check…</button>' : '') +
        (cooked
          ? '<button type="button" role="menuitem" aria-disabled="true" data-action="m-servings" data-id="' + esc(e.id) + '">Change servings…<span class="menu-hint">Mark as not cooked first</span></button>'
          : '<button type="button" role="menuitem" data-action="m-servings" data-id="' + esc(e.id) + '">Change servings…</button>') +
        '<button type="button" role="menuitem" data-action="m-move" data-id="' + esc(e.id) + '">Move to…</button>' +
        '<button type="button" role="menuitem" class="is-danger" data-action="m-remove" data-id="' + esc(e.id) + '">Remove</button></div>';
    }
    return h + '</div>';
  }

  function drawerHTML(s) {
    var open = isOpen();
    var q = drawerQ.trim().toLowerCase();
    var list = UI.recipeList().filter(function (r) {
      return !q || r.name.toLowerCase().indexOf(q) >= 0 || (r.tags || []).some(function (t) { return String(t).toLowerCase().indexOf(q) >= 0; });
    });
    var h = '<aside class="recipe-drawer no-print" aria-label="Recipes">';
    h += '<button type="button" class="drawer-head" data-action="drawer-toggle" aria-expanded="' + open + '" aria-controls="drawer-body">' +
      '<span>Recipes</span> <span class="muted small">' + (open ? '▲' : '▼') + '</span></button>';
    h += '<div id="drawer-body"' + (open ? '' : ' hidden') + ' style="display:' + (open ? 'flex' : 'none') + ';flex-direction:column;min-height:0">';
    h += '<div class="drawer-search"><label class="sr-only" for="drawer-search">Search recipes</label>' +
      '<input id="drawer-search" class="search-input" type="search" data-action="drawer-q" placeholder="Search recipes" value="' + esc(drawerQ) + '" autocomplete="off"></div>';
    if (!UI.recipeList().length) {
      h += '<p class="muted small" style="padding:.75rem">No recipes yet. <a href="#recipe/new">Create one</a>.</p>';
    } else if (!list.length) {
      h += '<p class="muted small" style="padding:.75rem">No recipes match “' + esc(drawerQ) + '”.</p>';
    } else {
      h += '<p class="muted small" style="padding:.4rem .75rem 0;margin:0">Drag a recipe onto a day, or use + Add in a slot.</p>';
      var covOf = UI.coverageCache(), stock = UI.pantryHasStock();
      h += '<ul class="drawer-list">' + list.map(function (r) {
        return '<li><div class="drawer-item" draggable="true" data-action="drawer-item" data-id="' + esc(r.id) + '">' +
          '<span class="name">' + esc(r.name) + '</span><span class="meta">' + esc(servLabel(r.servings)) + '</span>' +
          (stock ? '<span class="meta pantry-line no-print">' + UI.coverageBadgeHTML(covOf(r, r.servings), 'short') + '</span>' : '') + '</div></li>';
      }).join('') + '</ul>';
    }
    return h + '</div></aside>';
  }

  function render(root, params) {
    rootRef = root;
    var s = STORE.get();
    var ws = UI.state.weekStart;
    var days = UI.weekDays(ws);
    var today = UI.today();
    var total = 0, missing = 0, daysUsed = 0, cookedN = 0;
    days.forEach(function (d) {
      var n = 0;
      MEALS.forEach(function (m) {
        slotEntries(s, d, m).forEach(function (e) { n++; if (!s.recipes[e.recipeId]) missing++; if (e.cooked) cookedN++; });
      });
      total += n; if (n) daysUsed++;
    });
    if (openMenu && !STORE.findMeal(openMenu)) openMenu = null;

    var h = '<div class="view-header"><h1>Planner</h1><div class="actions week-nav no-print">' +
      '<button type="button" class="btn btn-icon btn-secondary" data-action="week-prev" aria-label="Previous week">' + UI.icon('chevronLeft') + '</button>' +
      '<span class="week-label" aria-live="polite">' + esc(UI.fmt.weekRange(ws)) + '</span>' +
      '<button type="button" class="btn btn-icon btn-secondary" data-action="week-next" aria-label="Next week">' + UI.icon('chevronRight') + '</button>' +
      '<button type="button" class="btn btn-secondary" data-action="week-today">Today</button>' +
      '<button type="button" class="btn btn-secondary" data-action="copy-week">' + UI.icon('copy') + ' Copy week…</button>' +
      '</div></div>';

    h += '<p class="week-summary" id="week-summary" role="status">' +
      (total ? esc(total + (total === 1 ? ' meal' : ' meals') + ' planned this week across ' + daysUsed + (daysUsed === 1 ? ' day' : ' days') + (cookedN ? ' · ' + cookedN + ' cooked' : '')) : 'No meals planned this week') +
      (missing ? ' · <span class="chip-missing">' + esc(missing + (missing === 1 ? ' entry uses a deleted recipe' : ' entries use deleted recipes')) + '</span>' : '') + '</p>';
    if (!total) {
      h += '<div class="planner-hint no-print"><strong>Start planning.</strong> Press <kbd>+ Add</kbd> in any slot to pick a recipe, or drag one from the recipe list onto a day.' +
        (UI.recipeList().length ? '' : ' You have no recipes yet, <a href="#recipe/new">create one first</a>.') + '</div>';
    }

    h += '<div class="planner-layout">' + drawerHTML(s) + '<div class="planner-main">';
    h += '<div class="week-grid" role="group" aria-label="Meal plan for ' + esc(UI.fmt.weekRange(ws)) + '">';
    h += '<div class="corner" style="grid-column:1;grid-row:1"></div>';
    MEALS.forEach(function (m, mi) {
      h += '<div class="row-head" style="grid-column:1;grid-row:' + (mi + 2) + '">' + esc(UI.mealLabel(m)) + '</div>';
    });
    days.forEach(function (d, di) {
      h += '<div class="col-head' + (d === today ? ' is-today' : '') + '" style="grid-column:' + (di + 2) + ';grid-row:1">' +
        esc(UI.fmt.date(d, 'weekday')) + '<span class="date">' + esc(UI.fmt.date(d, 'monthDay')) + '</span>' +
        '<button type="button" class="btn btn-icon btn-ghost day-copy no-print" data-action="copy-day" data-date="' + d + '" aria-label="Copy ' + esc(UI.fmt.date(d, 'long')) + ' to another day" title="Copy day">' + UI.icon('copy', { size: 14 }) + '</button></div>';
    });
    days.forEach(function (d, di) {
      h += '<div class="day-group">';
      h += '<div class="day-label' + (d === today ? ' is-today' : '') + '"><span>' + esc(UI.fmt.date(d, 'medium')) + '</span>' +
        '<button type="button" class="btn btn-icon btn-ghost day-copy no-print" data-action="copy-day" data-date="' + d + '" aria-label="Copy ' + esc(UI.fmt.date(d, 'long')) + ' to another day" title="Copy day">' + UI.icon('copy', { size: 14 }) + '</button></div>';
      MEALS.forEach(function (m, mi) {
        var entries = slotEntries(s, d, m);
        h += '<div class="slot' + (d === today ? ' is-today' : '') + '" data-meal="' + m + '" data-date="' + d + '" role="group" aria-label="' +
          esc(UI.fmt.date(d, 'long') + ', ' + UI.mealLabel(m)) + '" data-action="slot" style="grid-column:' + (di + 2) + ';grid-row:' + (mi + 2) + '">';
        entries.forEach(function (e) { h += chipHTML(s, e, d, m); });
        h += '<button type="button" class="slot-add no-print" data-action="add" data-date="' + d + '" data-meal="' + m + '" data-focus-key="' + addKey(d, m) + '" aria-label="Add a recipe to ' +
          esc(UI.mealLabel(m) + ' on ' + UI.fmt.date(d, 'long')) + '">+ Add</button>';
        h += '</div>';
      });
      h += '</div>';
    });
    h += '</div></div></div>';
    root.innerHTML = h;
    bind(root);
    if (pendingFocus) {
      var sel = pendingFocus; pendingFocus = null;
      setTimeout(function () {
        var el = rootRef && rootRef.querySelector(sel);
        if (el) { try { el.focus(); } catch (e) {} }
      }, 0);
    }
  }

  // ---------------------------------------------------------------- actions
  function closeMenu(refocusId) {
    openMenu = null;
    if (refocusId) focusLater(fk('menu-' + refocusId));
    rerender();
  }

  function addToSlot(date, meal, recipeId, servings) {
    var r = STORE.getRecipe(recipeId);
    if (!r) return null;
    var id = STORE.addMeal(date, meal, recipeId, servings);
    if (id) UI.toast('Added ' + r.name + ' to ' + UI.mealLabel(meal).toLowerCase() + ' on ' + UI.fmt.date(date, 'medium'), { type: 'success' });
    return id;
  }

  function dropOn(date, meal, payload) {
    if (!payload || !date || !meal) return;
    if (payload.kind === 'recipe') {
      var id = addToSlot(date, meal, payload.id);
      if (id) focusLater(fk(addKey(date, meal)));
    } else if (payload.kind === 'meal') {
      var f = STORE.findMeal(payload.id);
      if (!f) return;
      if (f.date === date && f.meal === meal) return;
      if (STORE.moveMeal(payload.id, date, meal)) UI.toast('Moved to ' + UI.mealLabel(meal).toLowerCase() + ' on ' + UI.fmt.date(date, 'medium'));
    }
  }

  // "Pantry check" dialog for one planned entry (menu item "Pantry check…"): coverage at the PLANNED servings.
  function pantryCheckDialog(id) {
    var f = STORE.findMeal(id), r = f && STORE.getRecipe(f.entry.recipeId);
    if (!r) { UI.toast('This meal uses a deleted recipe, so there is nothing to check.', { type: 'error' }); return; }
    var cov = ENGINE.pantryCoverage(STORE.get(), r, f.entry.servings);
    var body = '<p class="pcheck-plan">Planned: <strong>' + esc(servLabel(f.entry.servings)) + '</strong> (the recipe serves ' + esc(UTIL.formatQty(r.servings)) + ')</p>' +
      (f.entry.cooked ? '<p class="cooked-note">This meal is marked as cooked: its ingredients were already deducted from your Pantry, so the list shows what is left now, not what this meal used.</p>' : '') +
      UI.coverageListHTML(cov);
    focusLater(fk('menu-' + id));
    UI.dialog({
      title: 'Pantry check · ' + r.name,
      bodyHTML: body,
      buttons: [{ label: 'Open Pantry', value: 'pantry', kind: 'secondary' }, { label: 'Close', value: null, kind: 'primary' }]
    }).then(function (v) {
      if (v === 'pantry') { UI.navigate('pantry'); return; }
      var back = rootRef && rootRef.querySelector(fk('menu-' + id)); if (back) { try { back.focus(); } catch (e) {} }   // the opening menu item is gone after its re-render
    });
  }

  function openPicker(date, meal) {
    var all = UI.recipeList();
    var stock = UI.pantryHasStock();
    var sortMode = 'name';        // 'name' (default order) | 'ready' (most pantry-ready first)
    var openId = null;            // recipe whose "Pantry check" panel is expanded
    var svNow = function () { return null; };
    function matches(r, q) { return !q || r.name.toLowerCase().indexOf(q) >= 0 || (r.tags || []).some(function (t) { return String(t).toLowerCase().indexOf(q) >= 0; }); }
    function listHTML(q) {
      q = (q || '').trim().toLowerCase();
      var l = all.filter(function (r) { return matches(r, q); });
      if (!all.length) return '<li class="muted">No recipes yet. Create one on the Recipes page first.</li>';
      if (!l.length) return '<li class="muted">No recipes match.</li>';
      var sv = svNow(), covOf = UI.coverageCache(), covs = {};
      l.forEach(function (r) { covs[r.id] = stock ? covOf(r, sv) : null; });
      if (stock && sortMode === 'ready') {
        var ratio = function (r) { var c = covs[r.id].counts; return c.total ? c.inPantry / c.total : 0; };
        l = l.slice().sort(function (a, b) {
          return (ratio(b) - ratio(a)) || (covs[b.id].counts.partial - covs[a.id].counts.partial) || a.name.localeCompare(b.name);
        });
      }
      return l.map(function (r) {
        var cv = covs[r.id], open = stock && openId === r.id, eid = esc(r.id);
        var h = '<li class="pk-item"><div class="pk-row"><button type="button" class="btn btn-secondary pk-pick" data-pick="' + eid + '"><strong>' + esc(r.name) + '</strong> <span class="muted small">' +
          esc(servLabel(r.servings)) + '</span>' + (cv ? ' ' + UI.coverageBadgeHTML(cv, 'pantry') : '') + '</button>';
        if (cv) {
          h += '<button type="button" class="btn btn-ghost btn-sm pk-toggle" data-pk-toggle="' + eid + '" aria-expanded="' + open + '" aria-controls="pk-panel-' + eid + '" aria-label="Pantry check for ' + esc(r.name) + '">' +
            'Pantry check ' + UI.icon(open ? 'chevronUp' : 'chevronDown', { size: 14 }) + '</button>';
        }
        h += '</div>';
        if (open) h += '<div class="pk-panel" id="pk-panel-' + eid + '" role="region" aria-label="Pantry check for ' + esc(r.name) + '">' +
          '<p class="muted small" style="margin:0 0 .4rem">At ' + esc(servLabel(sv > 0 ? sv : r.servings)) + '</p>' + UI.coverageListHTML(cv) + '</div>';
        return h + '</li>';
      }).join('');
    }
    focusLater(fk(addKey(date, meal)));
    return UI.dialog({
      title: 'Add to ' + UI.mealLabel(meal) + ' · ' + UI.fmt.date(date, 'medium'),
      bodyHTML: '<div class="field-row">' +
        '<div class="field grow"><label for="pk-q">Search recipes</label><input id="pk-q" type="search" class="search-input" autocomplete="off" placeholder="Name or tag"></div>' +
        '<div class="field"><label for="pk-serv">Servings</label><input id="pk-serv" type="text" inputmode="decimal" size="6" placeholder="Recipe default" aria-describedby="pk-err"></div>' +
        (stock ? '<div class="field"><label for="pk-sort">Order</label><select id="pk-sort"><option value="name">Name (A to Z)</option><option value="ready">Most pantry-ready first</option></select></div>' : '') + '</div>' +
        '<div class="error" id="pk-err" hidden></div>' +
        (stock ? '<p class="muted small pk-help">Badges compare each recipe with your Pantry at the servings above, one recipe at a time (stock needed by other planned meals is not subtracted).</p>'
               : '<p class="muted small pk-help">Add what you have to the Pantry page to see which ingredients of each recipe are already covered.</p>') +
        '<div class="sr-only" id="pk-live" role="status" aria-live="polite"></div>' +
        '<ul class="picker-list" id="pk-list">' + listHTML('') + '</ul>',
      buttons: [{ label: 'Cancel', value: null, kind: 'secondary' }],
      onOpen: function (dlg, ctl) {
        var q = dlg.querySelector('#pk-q'), list = dlg.querySelector('#pk-list'), sv = dlg.querySelector('#pk-serv'), err = dlg.querySelector('#pk-err');
        var sort = dlg.querySelector('#pk-sort'), live = dlg.querySelector('#pk-live');
        svNow = function () { var v = sv.value.trim() ? UTIL.parseQty(sv.value) : null; return v > 0 ? v : null; };
        // Re-render the list keeping scroll; the focused control (search, servings, sort, or the toggle) keeps focus
        function refresh(announce) {
          var top = list.scrollTop, had = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-pk-toggle');
          list.innerHTML = listHTML(q.value);
          list.scrollTop = top;
          if (had) { var t = list.querySelector('[data-pk-toggle="' + had.replace(/"/g, '') + '"]'); if (t) t.focus(); }
          if (announce && openId && stock) {
            var r = STORE.getRecipe(openId);
            if (r) live.textContent = r.name + ' at ' + servLabel(svNow() || r.servings) + ': ' + ENGINE.pantryCoverage(STORE.get(), r, svNow()).summary;
          }
        }
        var refreshSoon = UI.debounce(function () { refresh(true); }, 180);
        q.addEventListener('input', function () { refresh(false); });
        sv.addEventListener('input', function () {
          if (sv.getAttribute('aria-invalid')) { sv.removeAttribute('aria-invalid'); err.hidden = true; }
          refreshSoon();
        });
        if (sort) sort.addEventListener('change', function () { sortMode = sort.value; refresh(false); });
        q.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { var b = list.querySelector('[data-pick]'); if (b) { ev.preventDefault(); b.click(); } }
          else if (ev.key === 'ArrowDown') { var b2 = list.querySelector('[data-pick]'); if (b2) { ev.preventDefault(); b2.focus(); } }
        });
        sv.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); var b = list.querySelector('[data-pick]'); if (b) b.click(); } });
        list.addEventListener('click', function (ev) {
          var tg = ev.target.closest && ev.target.closest('[data-pk-toggle]');
          if (tg) {
            var rid = tg.getAttribute('data-pk-toggle');
            openId = openId === rid ? null : rid;
            refresh(true);
            var again = list.querySelector('[data-pk-toggle="' + rid.replace(/"/g, '') + '"]'); if (again) again.focus();
            var pan = list.querySelector('.pk-panel'); if (pan && pan.scrollIntoView) pan.scrollIntoView({ block: 'nearest' });
            return;
          }
          var b = ev.target.closest && ev.target.closest('[data-pick]');
          if (!b) return;
          var servings;
          if (sv.value.trim()) {
            servings = UTIL.parseQty(sv.value);
            if (!servings || servings <= 0) {
              err.textContent = 'Enter servings as a number greater than 0 (e.g. 2, 1.5 or 1 1/2), or leave blank for the recipe default.';
              err.hidden = false; sv.setAttribute('aria-invalid', 'true'); sv.focus(); return;
            }
          }
          ctl.close(true);
          focusLater(fk(addKey(date, meal)));
          addToSlot(date, meal, b.getAttribute('data-pick'), servings);
        });
      }
    });
  }

  var REASON_TEXT = { 'not-in-pantry': 'not in pantry', uncounted: 'no measurable amount', incompatible: 'unit cannot be converted', empty: 'pantry empty', 'always-in-stock': 'always in stock' };
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function reasonList(counts) {
    return Object.keys(counts).map(function (k) { return counts[k] + ' ' + (REASON_TEXT[k] || k); }).join(', ');
  }
  // Toast / live-region text for a markCooked result (plain text: shown with textContent, never as HTML)
  function cookMessage(name, res) {
    var s = res.summary;
    var m = 'Marked ' + name + ' as cooked. Deducted ' + plural(s.deducted, 'ingredient', 'ingredients') + ' from pantry';
    if (s.skipped) m += '; ' + s.skipped + ' skipped (' + reasonList(s.reasons) + ')';
    if (s.alwaysInStock) m += '; ' + s.alwaysInStock + ' always in stock';
    return m + '.';
  }
  function uncookMessage(name, res) {
    var m = 'Marked ' + name + ' as not cooked. Restored ' + plural(res.restored.length, 'ingredient', 'ingredients') + ' to pantry';
    if (res.unrestored.length) {
      var c = {}; res.unrestored.forEach(function (u) { c[u.reason] = (c[u.reason] || 0) + 1; });
      m += '; ' + res.unrestored.length + ' not restored (' + reasonList(c) + ')';
    }
    return m + '.';
  }
  function mealName(id) {
    var f = STORE.findMeal(id), r = f && STORE.getRecipe(f.entry.recipeId);
    return r ? r.name : 'meal';
  }
  function cookMeal(id) {
    var name = mealName(id);
    var res = STORE.markCooked(id);
    if (!res.ok) {
      UI.toast(res.reason === 'missing-recipe' ? 'This meal uses a deleted recipe, so it cannot be marked as cooked.' : 'Could not mark this meal as cooked.', { type: 'error' });
      return;
    }
    UI.toastUndo(cookMessage(name, res));
  }
  function uncookMeal(id) {
    var name = mealName(id);
    var res = STORE.unmarkCooked(id);
    if (!res.ok) { UI.toast('Could not mark this meal as not cooked.', { type: 'error' }); return; }
    UI.toastUndo(uncookMessage(name, res));
  }

  function changeServings(id) {
    var f = STORE.findMeal(id); if (!f) return;
    if (f.entry.cooked) {
      UI.toast('Mark ' + mealName(id) + ' as not cooked before changing its servings (the pantry deduction used the current servings).', { type: 'error' });
      return;
    }
    var r = STORE.getRecipe(f.entry.recipeId);
    focusLater(fk('menu-' + id));
    UI.dialog({
      title: 'Change servings',
      bodyHTML: '<div class="field"><label for="sv-input">Servings' + (r ? ' for ' + esc(r.name) : '') + '</label>' +
        '<input id="sv-input" type="text" inputmode="decimal" value="' + esc(UTIL.formatQty(f.entry.servings)) + '" aria-describedby="sv-err">' +
        '<div class="hint">Fractions are fine: 1/2, 1 1/2, 0.5</div><div class="error" id="sv-err" hidden></div></div>',
      buttons: [
        { label: 'Cancel', value: null, kind: 'secondary' },
        { label: 'Save', kind: 'primary', onClick: function (dlg) {
          var inp = dlg.querySelector('#sv-input'), n = UTIL.parseQty(inp.value);
          if (!n || n <= 0) {
            var e = dlg.querySelector('#sv-err'); e.textContent = 'Enter a number greater than 0.'; e.hidden = false;
            inp.setAttribute('aria-invalid', 'true'); return false;
          }
          STORE.setMealServings(id, n);
          return true;
        } }
      ]
    });
  }

  function moveDialog(id) {
    var f = STORE.findMeal(id); if (!f) return;
    focusLater(fk('menu-' + id));
    UI.dialog({
      title: 'Move meal',
      bodyHTML: '<div class="field-row"><div class="field"><label for="mv-date">Day</label><input id="mv-date" type="date" value="' + esc(f.date) + '"></div>' +
        '<div class="field"><label for="mv-meal">Meal</label><select id="mv-meal">' +
        UI.optionsHTML(MEALS.map(function (m) { return { value: m, label: UI.mealLabel(m) }; }), f.meal) + '</select></div></div>' +
        '<div class="error" id="mv-err" hidden></div>',
      buttons: [
        { label: 'Cancel', value: null, kind: 'secondary' },
        { label: 'Move', kind: 'primary', onClick: function (dlg) {
          var d = dlg.querySelector('#mv-date').value, m = dlg.querySelector('#mv-meal').value;
          if (!UTIL.isValidISO(d)) { var e = dlg.querySelector('#mv-err'); e.textContent = 'Choose a valid date.'; e.hidden = false; return false; }
          var ok = STORE.moveMeal(id, d, m);
          if (ok) { focusLater(fk(addKey(d, m))); UI.toast('Moved to ' + UI.mealLabel(m).toLowerCase() + ' on ' + UI.fmt.date(d, 'medium')); }
          return ok;
        } }
      ]
    });
  }

  function removeMeal(id) {
    var f = STORE.findMeal(id); if (!f) return;
    focusLater(fk(addKey(f.date, f.meal)));
    STORE.removeMeal(id);
    UI.toastUndo('Meal removed');
  }

  function dayCount(s, d) { var n = 0; MEALS.forEach(function (m) { n += slotEntries(s, d, m).length; }); return n; }

  function copyDayDialog(from) {
    var s = STORE.get();
    if (!dayCount(s, from)) { UI.toast('Nothing planned on ' + UI.fmt.date(from, 'medium') + ' to copy.'); return; }
    focusLater('[data-action="copy-day"][data-date="' + from + '"]');
    UI.dialog({
      title: 'Copy ' + UI.fmt.date(from, 'medium'),
      bodyHTML: '<div class="field"><label for="cd-date">Copy to day</label><input id="cd-date" type="date" value="' + esc(UTIL.addDays(from, 1)) + '"></div>' +
        '<label class="check"><input type="checkbox" id="cd-replace"> Replace meals already planned on that day</label>' +
        '<div class="error" id="cd-err" hidden></div>',
      buttons: [
        { label: 'Cancel', value: null, kind: 'secondary' },
        { label: 'Copy', kind: 'primary', onClick: function (dlg) {
          var to = dlg.querySelector('#cd-date').value, rep = dlg.querySelector('#cd-replace').checked;
          var err = dlg.querySelector('#cd-err');
          if (!UTIL.isValidISO(to)) { err.textContent = 'Choose a valid date.'; err.hidden = false; return false; }
          if (to === from) { err.textContent = 'Choose a different day.'; err.hidden = false; return false; }
          var n = STORE.copyDay(from, to, { replace: rep });
          UI.toast('Copied ' + n + (n === 1 ? ' meal' : ' meals') + ' to ' + UI.fmt.date(to, 'medium'), { actionLabel: 'Undo', onAction: function () { STORE.undo(); } });
          return true;
        } }
      ]
    });
  }

  function copyWeekDialog() {
    var s = STORE.get(), ws = UI.state.weekStart, wk = s.settings.weekStart;
    var total = 0; UI.weekDays(ws).forEach(function (d) { total += dayCount(s, d); });
    if (!total) { UI.toast('Nothing planned this week to copy.'); return; }
    focusLater('[data-action="copy-week"]');
    UI.dialog({
      title: 'Copy week ' + UI.fmt.weekRange(ws),
      bodyHTML: '<div class="field"><label for="cw-date">Copy to the week containing</label><input id="cw-date" type="date" value="' + esc(UTIL.addDays(ws, 7)) + '"></div>' +
        '<label class="check"><input type="checkbox" id="cw-replace"> Replace meals already planned in that week</label>' +
        '<div class="error" id="cw-err" hidden></div>',
      buttons: [
        { label: 'Cancel', value: null, kind: 'secondary' },
        { label: 'Copy week', kind: 'primary', onClick: function (dlg) {
          var d = dlg.querySelector('#cw-date').value, rep = dlg.querySelector('#cw-replace').checked, err = dlg.querySelector('#cw-err');
          if (!UTIL.isValidISO(d)) { err.textContent = 'Choose a valid date.'; err.hidden = false; return false; }
          var to = UTIL.weekStart(d, wk);
          if (to === ws) { err.textContent = 'Choose a date in a different week.'; err.hidden = false; return false; }
          var n = STORE.copyWeek(ws, to, { replace: rep });
          UI.toast('Copied ' + n + (n === 1 ? ' meal' : ' meals') + ' to week of ' + UI.fmt.date(to, 'monthDay'), { actionLabel: 'Undo', onAction: function () { STORE.undo(); } });
          return true;
        } }
      ]
    });
  }

  // ---------------------------------------------------------------- touch long-press drag
  function slotAt(x, y) {
    var el = document.elementFromPoint(x, y);
    return el && el.closest ? el.closest('.slot') : null;
  }
  function clearDropMarks() {
    if (!rootRef) return;
    var m = rootRef.querySelectorAll('.slot.drop-target'); for (var i = 0; i < m.length; i++) m[i].classList.remove('drop-target');
  }
  function endTouch() {
    if (!touch) return;
    clearTimeout(touch.timer);
    document.removeEventListener('pointermove', onTouchMove, true);
    document.removeEventListener('pointerup', onTouchUp, true);
    document.removeEventListener('pointercancel', onTouchCancel, true);
    document.removeEventListener('touchmove', blockScroll, true);
    document.removeEventListener('contextmenu', blockCtx, true);
    if (touch.ghost && touch.ghost.parentNode) touch.ghost.parentNode.removeChild(touch.ghost);
    if (touch.src) touch.src.classList.remove('dragging');
    clearDropMarks();
    touch = null;
  }
  function blockScroll(ev) { if (touch && touch.active && ev.cancelable) ev.preventDefault(); }
  function blockCtx(ev) { if (touch) ev.preventDefault(); }
  function activateTouch() {
    if (!touch) return;
    touch.active = true;
    var g = document.createElement('div');
    g.className = 'meal-chip is-ghost';
    g.textContent = touch.label;
    g.style.left = (touch.x + 8) + 'px'; g.style.top = (touch.y - 20) + 'px';
    document.body.appendChild(g);
    touch.ghost = g;
    touch.src.classList.add('dragging');
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) {} }
  }
  function onTouchMove(ev) {
    if (!touch || ev.pointerId !== touch.pid) return;
    if (!touch.active) {
      if (Math.abs(ev.clientX - touch.x) > 10 || Math.abs(ev.clientY - touch.y) > 10) endTouch();   // user is scrolling
      return;
    }
    if (ev.cancelable) ev.preventDefault();
    touch.ghost.style.left = (ev.clientX + 8) + 'px'; touch.ghost.style.top = (ev.clientY - 20) + 'px';
    var sl = slotAt(ev.clientX, ev.clientY);
    clearDropMarks();
    if (sl) sl.classList.add('drop-target');
    touch.target = sl;
  }
  function onTouchUp(ev) {
    if (!touch || ev.pointerId !== touch.pid) return;
    if (touch.active) {
      var sl = slotAt(ev.clientX, ev.clientY) || touch.target, payload = { kind: touch.kind, id: touch.id };
      suppressClickUntil = Date.now() + 500;
      endTouch();
      if (sl) dropOn(sl.getAttribute('data-date'), sl.getAttribute('data-meal'), payload);
    } else endTouch();
  }
  function onTouchCancel(ev) { if (touch && ev.pointerId === touch.pid) { if (touch.active) suppressClickUntil = Date.now() + 500; endTouch(); } }
  function startPress(el, ev, kind) {
    if (ev.pointerType === 'mouse' || ev.button > 0 || ev.isPrimary === false) return;
    if (ev.target.closest && ev.target.closest('.chip-menu, .menu-pop')) return;
    endTouch();
    var label = kind === 'recipe' ? (el.querySelector('.name') || el).textContent : (el.querySelector('.chip-name') || el).textContent;
    touch = { kind: kind, id: el.getAttribute('data-id'), src: el, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, active: false, label: label, ghost: null, target: null };
    touch.timer = setTimeout(activateTouch, 400);
    document.addEventListener('pointermove', onTouchMove, true);
    document.addEventListener('pointerup', onTouchUp, true);
    document.addEventListener('pointercancel', onTouchCancel, true);
    document.addEventListener('touchmove', blockScroll, { capture: true, passive: false });
    document.addEventListener('contextmenu', blockCtx, true);
  }

  // ---------------------------------------------------------------- events
  function readPayload(ev) {
    if (drag) return drag;
    try {
      var t = ev.dataTransfer && ev.dataTransfer.getData('text/plain');
      var m = /^(recipe|meal):(.+)$/.exec(t || '');
      if (m) return { kind: m[1], id: m[2] };
    } catch (e) {}
    return null;
  }
  function hasDragData(ev) {
    if (drag) return true;
    var t = ev.dataTransfer && ev.dataTransfer.types;
    return !!(t && Array.prototype.indexOf.call(t, 'text/plain') >= 0);
  }

  function bind(root) {
    UI.on(root, 'click', {
      'week-prev': function () { UI.shiftWeek(-1); },
      'week-next': function () { UI.shiftWeek(1); },
      'week-today': function () { UI.goToday(); },
      'copy-week': function () { copyWeekDialog(); },
      'copy-day': function (el) { copyDayDialog(el.dataset.date); },
      'add': function (el) { openMenu = null; openPicker(el.dataset.date, el.dataset.meal); },
      'open-recipe': function (el) { UI.navigate('recipe/' + el.dataset.recipe); },
      'drawer-toggle': function () { drawerOpen = !isOpen(); focusLater('[data-action="drawer-toggle"]'); rerender(); },
      'chip-menu': function (el) {
        var id = el.dataset.id;
        if (openMenu === id) { closeMenu(id); return; }
        openMenu = id; focusLater('.menu-pop [role=menuitem]'); rerender();
      },
      'm-cook': function (el) { var id = el.dataset.id; openMenu = null; focusLater(fk('menu-' + id)); cookMeal(id); rerender(); },
      'm-uncook': function (el) { var id = el.dataset.id; openMenu = null; focusLater(fk('menu-' + id)); uncookMeal(id); rerender(); },
      'm-pantry': function (el) { var id = el.dataset.id; openMenu = null; focusLater(fk('menu-' + id)); rerender(); pantryCheckDialog(id); },
      'm-servings': function (el) { var id = el.dataset.id; openMenu = null; focusLater(fk('menu-' + id)); rerender(); changeServings(id); },
      'm-move': function (el) { var id = el.dataset.id; openMenu = null; focusLater(fk('menu-' + id)); rerender(); moveDialog(id); },
      'm-remove': function (el) { openMenu = null; removeMeal(el.dataset.id); }
    });
    UI.on(root, 'input', {
      'drawer-q': function (el) { drawerQ = el.value; rerender(); }
    });
    UI.on(root, 'keydown', {
      'drawer-q': function (el, ev) { if (ev.key === 'Escape' && drawerQ) { drawerQ = ''; rerender(); ev.preventDefault(); } },
      'chip-menu': function (el, ev) {
        if (ev.key === 'Escape' && openMenu) { ev.preventDefault(); closeMenu(el.dataset.id); }
        else if (ev.key === 'ArrowDown' && openMenu !== el.dataset.id) { ev.preventDefault(); openMenu = el.dataset.id; focusLater('.menu-pop [role=menuitem]'); rerender(); }
      },
      'menu': function (el, ev) {
        var items = Array.prototype.slice.call(el.querySelectorAll('[role=menuitem]'));
        var i = items.indexOf(document.activeElement), id = openMenu;
        if (ev.key === 'Escape') { ev.preventDefault(); closeMenu(id); }
        else if (ev.key === 'Tab') { ev.preventDefault(); closeMenu(id); }
        else if (ev.key === 'ArrowDown') { ev.preventDefault(); items[(i + 1) % items.length].focus(); }
        else if (ev.key === 'ArrowUp') { ev.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        else if (ev.key === 'Home') { ev.preventDefault(); items[0].focus(); }
        else if (ev.key === 'End') { ev.preventDefault(); items[items.length - 1].focus(); }
      }
    });
    // HTML5 drag and drop (desktop)
    UI.on(root, 'dragstart', {
      'drawer-item': function (el, ev) { startDrag(el, ev, 'recipe'); },
      'chip': function (el, ev) { startDrag(el, ev, 'meal'); }
    });
    var over = function (el, ev) {
      if (!hasDragData(ev)) return;
      ev.preventDefault();
      try { ev.dataTransfer.dropEffect = (drag && drag.kind === 'meal') ? 'move' : 'copy'; } catch (e) {}
      el.classList.add('drop-target');
    };
    UI.on(root, 'dragenter', { slot: over });
    UI.on(root, 'dragover', { slot: over });
    UI.on(root, 'dragleave', {
      slot: function (el, ev) { if (!ev.relatedTarget || !el.contains(ev.relatedTarget)) el.classList.remove('drop-target'); }
    });
    UI.on(root, 'drop', {
      slot: function (el, ev) {
        ev.preventDefault();
        var p = readPayload(ev);
        clearDropMarks(); endDrag();
        if (p) dropOn(el.dataset.date, el.dataset.meal, p);
      }
    });
    UI.on(root, 'dragend', { 'drawer-item': function () { endDrag(); }, chip: function () { endDrag(); } });
    // touch long-press
    UI.on(root, 'pointerdown', {
      'drawer-item': function (el, ev) { startPress(el, ev, 'recipe'); },
      chip: function (el, ev) { startPress(el, ev, 'meal'); }
    });

    if (!docBound) {
      docBound = true;
      document.addEventListener('click', onDocClick, true);
    }
  }

  function startDrag(el, ev, kind) {
    if (touch && touch.active) { ev.preventDefault(); return; }
    drag = { kind: kind, id: el.getAttribute('data-id') };
    el.classList.add('dragging');
    try { ev.dataTransfer.setData('text/plain', kind + ':' + drag.id); ev.dataTransfer.effectAllowed = kind === 'meal' ? 'move' : 'copy'; } catch (e) {}
  }
  function endDrag() {
    drag = null;
    if (!rootRef) return;
    var d = rootRef.querySelectorAll('.dragging'); for (var i = 0; i < d.length; i++) d[i].classList.remove('dragging');
    clearDropMarks();
  }

  function onDocClick(ev) {
    if (Date.now() < suppressClickUntil) { ev.stopPropagation(); ev.preventDefault(); return; }
    if (!openMenu) return;
    var t = ev.target;
    if (t && t.closest && (t.closest('.menu-pop') || t.closest('.chip-menu'))) return;
    openMenu = null; rerender();
  }

  UI.register('planner', {
    title: 'Planner',
    render: render,
    unmount: function () {
      endTouch(); endDrag();
      document.removeEventListener('click', onDocClick, true);
      docBound = false; openMenu = null; pendingFocus = null; rootRef = null;
    }
  });
})();
