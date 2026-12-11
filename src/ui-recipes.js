/* ===== UI: recipes (library, detail, editor) ===== */
(function () {
  var esc = UI.esc;

  // ------------------------------------------------------------------ shared autocomplete helper
  // UI.autocomplete(input, {getItems(query) -> [{label, sub?, value?, isNew?}], onPick(item), minChars?})
  // Accessible combobox: role=combobox on the input, listbox of options, arrow keys / Enter / Escape.
  // The input must sit inside a `.autocomplete` wrapper (position:relative). Attach after every render.
  if (!UI.autocomplete) {
    UI.autocomplete = function (input, opts) {
      var wrap = input.parentNode;
      var list = document.createElement('ul');
      list.className = 'autocomplete-list';
      list.id = (input.id || 'ac') + '-list';
      list.setAttribute('role', 'listbox');
      list.setAttribute('aria-label', 'Suggestions');
      list.hidden = true;
      wrap.appendChild(list);
      input.setAttribute('role', 'combobox');
      input.setAttribute('aria-autocomplete', 'list');
      input.setAttribute('aria-expanded', 'false');
      input.setAttribute('aria-controls', list.id);
      input.setAttribute('autocomplete', 'off');
      var items = [], sel = -1;

      function close() {
        list.hidden = true; items = []; sel = -1;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
      }
      function paint() {
        Array.prototype.forEach.call(list.children, function (li, k) {
          li.setAttribute('aria-selected', k === sel ? 'true' : 'false');
        });
        if (sel >= 0) input.setAttribute('aria-activedescendant', list.id + '-o' + sel);
        else input.removeAttribute('aria-activedescendant');
        if (sel >= 0 && list.children[sel] && list.children[sel].scrollIntoView) list.children[sel].scrollIntoView({ block: 'nearest' });
      }
      function open() {
        var q = input.value;
        items = (opts.getItems(q) || []);
        if (!items.length) { close(); return; }
        list.innerHTML = items.map(function (it, k) {
          return '<li role="option" id="' + list.id + '-o' + k + '" data-k="' + k + '" aria-selected="false">' + esc(it.label) +
            (it.sub ? ' <span class="muted small">' + esc(it.sub) + '</span>' : '') + '</li>';
        }).join('');
        list.hidden = false; sel = -1;
        input.setAttribute('aria-expanded', 'true');
        paint();
      }
      function pick(k) {
        var it = items[k];
        close();
        if (it) opts.onPick(it);
      }
      input.addEventListener('input', function () { open(); });
      input.addEventListener('blur', function () { close(); });
      input.addEventListener('keydown', function (ev) {
        var isOpen = !list.hidden;
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          if (!isOpen) { open(); if (!items.length) return; }
          sel = (sel + 1) % items.length; paint();
        } else if (ev.key === 'ArrowUp') {
          if (!isOpen) return;
          ev.preventDefault();
          sel = sel <= 0 ? items.length - 1 : sel - 1; paint();
        } else if (ev.key === 'Enter') {
          if (isOpen && sel >= 0) { ev.preventDefault(); pick(sel); }
        } else if (ev.key === 'Escape') {
          if (isOpen) { ev.preventDefault(); ev.stopPropagation(); close(); }
        } else if (ev.key === 'Tab') {
          close();
        }
      });
      // mousedown (not click) so the input keeps focus and no blur closes the list first
      list.addEventListener('mousedown', function (ev) {
        var li = ev.target.closest ? ev.target.closest('li[data-k]') : null;
        if (!li) return;
        ev.preventDefault();
        pick(Number(li.getAttribute('data-k')));
      });
      return { close: close };
    };
  }

  // catalog search shared by the editor: [{label, sub, value(id), name}]
  function catalogMatches(q, excludeIds) {
    var cat = STORE.get().ingredients, n = UTIL.normalizeName(q || ''), out = [];
    if (!n) return out;
    Object.keys(cat).forEach(function (id) {
      if (excludeIds && excludeIds[id]) return;
      var c = cat[id], nm = UTIL.normalizeName(c.name), rank = null, via = '';
      if (nm.indexOf(n) === 0) rank = 0;
      else if (nm.indexOf(n) > 0) rank = 2;
      (c.aliases || []).forEach(function (a) {
        var an = UTIL.normalizeName(a);
        if (an.indexOf(n) >= 0 && (rank === null || rank > (an.indexOf(n) === 0 ? 1 : 3))) { rank = an.indexOf(n) === 0 ? 1 : 3; via = a; }
      });
      if (rank !== null) out.push({ rank: rank, label: c.name, sub: via ? '(' + via + ')' : UI.aisleName(c.aisle), value: id, name: c.name });
    });
    out.sort(function (a, b) { return a.rank - b.rank || a.label.localeCompare(b.label); });
    return out.slice(0, 8);
  }
  UI.catalogMatches = UI.catalogMatches || catalogMatches;

  // ------------------------------------------------------------------ helpers
  function fmtMin(m) {
    m = Math.round(m || 0);
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60), r = m % 60;
    return h + ' h' + (r ? ' ' + r + ' min' : '');
  }
  function totalMin(r) { return (Number(r.prepMin) || 0) + (Number(r.cookMin) || 0); }
  function ingName(id) { return STORE.ingredientName(id); }
  function amountText(qty, unit) {
    var t = UNITS.formatAmount(qty, unit);
    if (t) return t;
    var u = UNITS.normalize(unit);
    return u || '';
  }
  function allTags() {
    var set = {}, rs = UI.recipeList();
    rs.forEach(function (r) { (r.tags || []).forEach(function (t) { var k = t.toLowerCase(); if (!set[k]) set[k] = t; }); });
    return Object.keys(set).sort().map(function (k) { return set[k]; });
  }
  function parseTags(str) {
    var seen = {}, out = [];
    String(str || '').split(',').forEach(function (t) {
      t = t.trim(); if (!t) return;
      var k = t.toLowerCase(); if (seen[k]) return; seen[k] = 1; out.push(t);
    });
    return out;
  }

  // ------------------------------------------------------------------ LIBRARY
  var lib = { q: '', tags: [] };

  function libRender(root) {
    var all = UI.recipeList();
    var tags = allTags();
    // drop selected tags that no longer exist
    lib.tags = lib.tags.filter(function (t) { return tags.indexOf(t) >= 0; });
    var q = lib.q.trim().toLowerCase();
    var shown = all.filter(function (r) {
      if (lib.tags.length) {
        var rt = (r.tags || []).map(function (t) { return t.toLowerCase(); });
        for (var i = 0; i < lib.tags.length; i++) if (rt.indexOf(lib.tags[i].toLowerCase()) < 0) return false;
      }
      if (!q) return true;
      var hay = (r.name + ' ' + (r.description || '') + ' ' + (r.tags || []).join(' ') + ' ' +
        (r.ingredients || []).map(function (i) { return ingName(i.ingredientId); }).join(' ')).toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    });

    var html = '<div class="view-header"><h1>Recipes</h1><div class="actions">' +
      '<a class="btn btn-primary" href="#recipe/new">' + UI.icon('plus') + ' New recipe</a></div></div>';

    if (!all.length) {
      html += '<div class="empty-state"><span class="empty-icon" aria-hidden="true">🍲</span><h2>No recipes yet</h2>' +
        '<p>Add your first recipe to start planning meals and building grocery lists.</p>' +
        '<a class="btn btn-primary" href="#recipe/new">New recipe</a></div>';
      root.innerHTML = html;
      return;
    }

    html += '<div class="toolbar"><div class="grow"><label class="sr-only" for="recipe-search">Search recipes</label>' +
      '<input type="search" id="recipe-search" class="search-input" data-action="search" placeholder="Search recipes, ingredients or tags" value="' + esc(lib.q) + '"></div></div>';
    if (tags.length) {
      html += '<div class="row" role="group" aria-label="Filter by tag" style="flex-wrap:wrap;gap:.4rem;margin:.5rem 0 1rem">' +
        tags.map(function (t) {
          var on = lib.tags.indexOf(t) >= 0;
          return '<button type="button" class="chip' + (on ? ' is-active' : '') + '" aria-pressed="' + on + '" data-action="tag" data-tag="' + esc(t) + '">' + esc(t) + '</button>';
        }).join('') +
        (lib.tags.length || lib.q ? '<button type="button" class="btn btn-link btn-sm" data-action="clear">Clear filters</button>' : '') +
        '</div>';
    }
    html += '<p class="muted small" id="recipe-count" role="status" aria-live="polite">' + shown.length + ' of ' + all.length + ' recipe' + (all.length === 1 ? '' : 's') + '</p>';

    if (!shown.length) {
      html += '<div class="empty-state"><h3>No recipes match</h3><p>Try a different search or remove some tag filters.</p>' +
        '<button type="button" class="btn btn-secondary" data-action="clear">Clear filters</button></div>';
    } else {
      html += '<div class="recipe-grid">' + shown.map(function (r) {
        var tm = totalMin(r);
        return '<article class="card recipe-card" data-action="open" data-id="' + esc(r.id) + '">' +
          '<h2 class="card-title"><a href="#recipe/' + encodeURIComponent(r.id) + '">' + esc(r.name) + '</a></h2>' +
          '<div class="card-meta"><span>' + UI.icon('users', { size: 14 }) + ' ' + esc(UTIL.formatQty(r.servings)) + ' serving' + (Number(r.servings) === 1 ? '' : 's') + '</span>' +
          (tm ? '<span>' + UI.icon('clock', { size: 14 }) + ' ' + esc(fmtMin(tm)) + '</span>' : '') +
          '<span>' + (r.ingredients || []).length + ' ingredients</span></div>' +
          (r.description ? '<p class="card-desc">' + esc(r.description) + '</p>' : '') +
          ((r.tags || []).length ? '<div class="tags">' + r.tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
          '</article>';
      }).join('') + '</div>';
    }
    root.innerHTML = html;

    UI.on(root, 'input', { search: function (el) { lib.q = el.value; UI.render({ force: true }); } });
    UI.on(root, 'click', {
      tag: function (el) {
        var t = el.dataset.tag, i = lib.tags.indexOf(t);
        if (i >= 0) lib.tags.splice(i, 1); else lib.tags.push(t);
        UI.render({ force: true });
      },
      clear: function () { lib.q = ''; lib.tags = []; UI.render({ force: true }); },
      open: function (el, ev) {
        if (ev.target.closest && ev.target.closest('a')) return;
        UI.navigate('recipe/' + el.dataset.id);
      }
    });
  }

  // ------------------------------------------------------------------ DETAIL
  var scale = { id: null, servings: null };
  var showPantry = null;   // null = automatic (on when the pantry has items); true/false once the user toggles it

  function notFound(root, what) {
    root.innerHTML = '<div class="empty-state"><h2>' + what + ' not found</h2><p>It may have been deleted.</p><a class="btn btn-primary" href="#recipes">Back to recipes</a></div>';
  }

  function detailRender(root, id) {
    var r = STORE.getRecipe(id);
    if (!r) { notFound(root, 'Recipe'); return; }
    if (scale.id !== id) { scale.id = id; scale.servings = null; }
    var base = Number(r.servings) || 1;
    var target = scale.servings != null ? scale.servings : base;
    var sc = ENGINE.scaleRecipe(r, target);
    var scaled = Math.abs(target - base) > 1e-9;
    var tm = totalMin(r);
    var hasStock = UI.pantryHasStock();
    var pantryOn = showPantry === null ? hasStock : showPantry;
    var cov = pantryOn ? ENGINE.pantryCoverage(STORE.get(), r, target) : null, covBy = {};
    if (cov) cov.items.forEach(function (it) { covBy[it.ingredientId] = it; });

    var html = '<div class="view-header"><div><a class="btn btn-link btn-sm" href="#recipes">' + UI.icon('chevronLeft', { size: 16 }) + ' All recipes</a><h1>' + esc(r.name) + '</h1></div>' +
      '<div class="actions">' +
      '<a class="btn btn-secondary" href="#recipe/' + encodeURIComponent(id) + '/edit">' + UI.icon('edit') + ' Edit</a>' +
      '<button type="button" class="btn btn-secondary" data-action="dup">' + UI.icon('copy') + ' Duplicate</button>' +
      '<button type="button" class="btn btn-danger" data-action="del">' + UI.icon('trash') + ' Delete</button></div></div>';

    html += '<div class="card-meta" style="margin-bottom:.75rem">' +
      '<span>Serves ' + esc(UTIL.formatQty(base)) + '</span>' +
      (r.prepMin ? '<span>Prep ' + esc(fmtMin(r.prepMin)) + '</span>' : '') +
      (r.cookMin ? '<span>Cook ' + esc(fmtMin(r.cookMin)) + '</span>' : '') +
      (tm ? '<span>Total ' + esc(fmtMin(tm)) + '</span>' : '') + '</div>';
    if ((r.tags || []).length) html += '<div class="tags" style="margin-bottom:.75rem">' + r.tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div>';
    if (r.description) html += '<p>' + esc(r.description) + '</p>';

    html += '<div class="recipe-detail"><section class="card" aria-labelledby="ing-h"><h2 id="ing-h" class="card-title">Ingredients</h2>' +
      '<div class="scaler" role="group" aria-label="Scale servings">' +
      '<label for="scale-input">Servings</label>' +
      '<button type="button" class="btn btn-secondary btn-sm btn-icon" data-action="dec" aria-label="Fewer servings">−</button>' +
      '<input type="number" id="scale-input" data-action="scale" min="0.25" step="any" inputmode="decimal" value="' + esc(Math.round(target * 100) / 100) + '">' +
      '<button type="button" class="btn btn-secondary btn-sm btn-icon" data-action="inc" aria-label="More servings">+</button>' +
      (scaled ? '<button type="button" class="btn btn-link btn-sm" data-action="reset-scale">Reset to ' + esc(UTIL.formatQty(base)) + '</button>' : '') +
      '</div>' +
      '<p class="muted small" role="status" aria-live="polite">' + (scaled ? 'Scaled from ' + esc(UTIL.formatQty(base)) + ' to ' + esc(UTIL.formatQty(target)) + ' servings.' : '&nbsp;') + '</p>' +
      '<label class="check pantry-toggle no-print"><input type="checkbox" data-action="pantry-toggle"' + (pantryOn ? ' checked' : '') + '> Show pantry status</label>' +
      (cov ? '<p class="pantry-summary small no-print" role="status" aria-live="polite">Pantry at ' + esc(UTIL.formatQty(target)) + (target === 1 ? ' serving' : ' servings') + ': <strong>' + esc(cov.summary) + '</strong></p>' : '') +
      '<ul class="ingredients" aria-label="Ingredients for ' + esc(UTIL.formatQty(target)) + ' servings">' +
      sc.ingredients.map(function (i) {
        var it = cov && covBy[i.ingredientId];
        return '<li><span class="qty">' + esc(amountText(i.qty, i.unit)) + '</span><span class="name">' + esc(ingName(i.ingredientId)) +
          (i.note ? ' <span class="muted">(' + esc(i.note) + ')</span>' : '') +
          (it ? '<span class="pstat-line no-print">' + UI.coverageStatusHTML(it.status) + '<span class="muted small"> ' + esc(UI.coverageDetailText(it)) + '</span></span>' : '') + '</span></li>';
      }).join('') + '</ul>' +
      (cov ? '<div class="pantry-legend small muted no-print"><span class="sr-only">Legend: </span>' +
        ['have', 'partial', 'missing', 'always', 'unknown'].map(function (k) { return UI.coverageStatusHTML(k); }).join(' ') +
        '<p style="margin:.4rem 0 0">Checked against this recipe alone, at the servings shown. <a href="#pantry">Open Pantry</a></p></div>' : '') +
      '</section>';

    html += '<section aria-labelledby="steps-h"><h2 id="steps-h" class="card-title">Method</h2>' +
      ((r.steps || []).length ? '<ol class="steps">' + r.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' :
        '<p class="muted">No steps yet. <a href="#recipe/' + encodeURIComponent(id) + '/edit">Add some</a>.</p>') + '</section></div>';
    root.innerHTML = html;

    function setServ(v) {
      if (!(v > 0) || !isFinite(v)) return;
      scale.servings = v; UI.render({ force: true });
    }
    UI.on(root, 'input', { scale: function (el) { var v = UTIL.parseQty(el.value); if (v > 0) setServ(v); } });
    UI.on(root, 'change', { 'pantry-toggle': function (el) { showPantry = !!el.checked; UI.render({ force: true }); }, scale: function (el) { var v = UTIL.parseQty(el.value); if (!(v > 0)) { scale.servings = null; } UI.render({ force: true }); } });
    UI.on(root, 'click', {
      inc: function () { setServ(target % 1 === 0 ? target + 1 : Math.ceil(target)); },
      dec: function () { var n = target % 1 === 0 ? target - 1 : Math.floor(target); if (n >= 1) setServ(n); else setServ(Math.max(0.25, target / 2)); },
      'reset-scale': function () { scale.servings = null; UI.render({ force: true }); },
      dup: function () {
        var nid = STORE.duplicateRecipe(id);
        if (nid) { UI.navigate('recipe/' + nid); UI.toast('Recipe duplicated. You are viewing the copy.', { type: 'success' }); }
      },
      del: function () {
        var n = STORE.countPlannedMeals(id);
        var msg = 'Delete “' + r.name + '”?' + (n ? ' It is planned in ' + n + ' meal' + (n === 1 ? '' : 's') + '; those planned meals will be removed too.' : '');
        UI.confirm(msg, { title: 'Delete recipe', danger: true, confirmLabel: 'Delete' }).then(function (ok) {
          if (!ok) return;
          var res = STORE.deleteRecipe(id, { removePlanned: true });
          if (res && res.deleted) {
            UI.navigate('recipes');
            UI.toastUndo('Recipe deleted' + (res.removedMeals ? ' (' + res.removedMeals + ' planned meal' + (res.removedMeals === 1 ? '' : 's') + ' removed)' : ''));
          }
        });
      }
    });
  }

  // ------------------------------------------------------------------ EDITOR
  var ed = null;           // draft: {key, id, name, description, servings, prepMin, cookMin, tags, ings[], steps[], errors, dirty}
  var guardOn = false;

  function blankIng() { return { qty: '', unit: '', name: '', note: '' }; }
  function newDraft(id) {
    var s = STORE.get();
    if (id === 'new') {
      return { key: 'new', id: null, name: '', description: '', servings: String(s.settings.defaultServings || 4), prepMin: '', cookMin: '', tags: '',
        ings: [blankIng(), blankIng(), blankIng()], steps: [''], errors: null, dirty: false };
    }
    var r = STORE.getRecipe(id);
    if (!r) return null;
    return { key: id, id: id, name: r.name, description: r.description || '', servings: UTIL.formatQty(r.servings), prepMin: r.prepMin ? String(r.prepMin) : '', cookMin: r.cookMin ? String(r.cookMin) : '',
      tags: (r.tags || []).join(', '),
      ings: (r.ingredients || []).map(function (i) {
        return { qty: i.qty == null ? '' : UTIL.formatQty(i.qty), unit: i.unit || '', name: ingName(i.ingredientId), note: i.note || '' };
      }),
      steps: (r.steps || []).length ? r.steps.slice() : [''], errors: null, dirty: false };
  }

  function qtyErr(s) {
    s = String(s || '').trim();
    if (!s) return '';
    return UTIL.parseQty(s) == null ? 'Enter a number such as 2, 1 1/2, ½ or 0.5.' : '';
  }
  function nameResolved(name) {
    var n = String(name || '').trim();
    return n ? UTIL.resolveIngredient(STORE.get().ingredients, n) : null;
  }
  function newHint(row) {
    var n = String(row.name || '').trim();
    return n && !nameResolved(n) ? 'New ingredient – you will choose its aisle when you save.' : '';
  }

  function confirmDiscard() {
    return UI.confirm('You have unsaved changes. Discard them?', { title: 'Discard changes?', danger: true, confirmLabel: 'Discard', cancelLabel: 'Keep editing' });
  }
  function guardClick(ev) {
    if (!ed || !ed.dirty) return;
    var a = ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    if (location.hash === href) return;
    ev.preventDefault(); ev.stopPropagation();
    confirmDiscard().then(function (ok) { if (ok && ed) { ed.dirty = false; location.hash = href.slice(1); } });
  }
  // browser back/forward (or typed hash) away from a dirty editor: the router restores the URL and asks us
  function hashGuard(target) {
    if (!ed || !ed.dirty) return false;
    confirmDiscard().then(function (ok) { if (ok && ed) { ed.dirty = false; location.hash = String(target).replace(/^#/, ''); } });
    return true;
  }
  function beforeUnload(ev) { if (ed && ed.dirty) { ev.preventDefault(); ev.returnValue = ''; return ''; } }
  function guardOnOff(on) {
    if (on === guardOn) return;
    guardOn = on;
    if (on) { document.addEventListener('click', guardClick, true); window.addEventListener('beforeunload', beforeUnload); UI.leaveGuard = hashGuard; }
    else { document.removeEventListener('click', guardClick, true); window.removeEventListener('beforeunload', beforeUnload); if (UI.leaveGuard === hashGuard) UI.leaveGuard = null; }
  }

  function unitOptions(sel) {
    var opts = UNITS.UNIT_OPTIONS.slice();
    if (!opts.some(function (o) { return o.value === sel; })) opts.push({ value: sel, label: sel });
    return UI.optionsHTML(opts, sel);
  }

  function errHTML(id, msg) { return msg ? '<div class="error" id="' + id + '">' + esc(msg) + '</div>' : ''; }

  function editorRender(root) {
    var er = ed.errors || {};
    var rows = er.rows || {};
    var html = '<form class="recipe-editor" data-action="save" novalidate>' +
      '<div class="view-header"><h1>' + (ed.id ? 'Edit recipe' : 'New recipe') + '</h1><div class="actions">' +
      '<button type="button" class="btn btn-secondary" data-action="cancel">Cancel</button>' +
      '<button type="submit" class="btn btn-primary">Save recipe</button></div></div>';
    if (er.any) html += '<p class="error" role="alert">Please fix the highlighted fields before saving.</p>';

    html += '<div class="field"><label for="f-name">Name</label><input type="text" id="f-name" data-action="field" data-field="name" value="' + esc(ed.name) + '" required' +
      (er.name ? ' aria-invalid="true" aria-describedby="e-name"' : '') + '>' + errHTML('e-name', er.name) + '</div>';
    html += '<div class="field"><label for="f-description">Description <span class="muted">(optional)</span></label><textarea id="f-description" rows="2" data-action="field" data-field="description">' + esc(ed.description) + '</textarea></div>';
    html += '<div class="field-row">' +
      '<div class="field"><label for="f-servings">Servings</label><input type="text" inputmode="decimal" id="f-servings" data-action="field" data-field="servings" value="' + esc(ed.servings) + '"' +
      (er.servings ? ' aria-invalid="true" aria-describedby="e-servings"' : '') + '>' + errHTML('e-servings', er.servings) + '</div>' +
      '<div class="field"><label for="f-prepMin">Prep time (min)</label><input type="number" min="0" step="1" id="f-prepMin" data-action="field" data-field="prepMin" value="' + esc(ed.prepMin) + '"' +
      (er.prepMin ? ' aria-invalid="true" aria-describedby="e-prepMin"' : '') + '>' + errHTML('e-prepMin', er.prepMin) + '</div>' +
      '<div class="field"><label for="f-cookMin">Cook time (min)</label><input type="number" min="0" step="1" id="f-cookMin" data-action="field" data-field="cookMin" value="' + esc(ed.cookMin) + '"' +
      (er.cookMin ? ' aria-invalid="true" aria-describedby="e-cookMin"' : '') + '>' + errHTML('e-cookMin', er.cookMin) + '</div></div>';
    html += '<div class="field"><label for="f-tags">Tags</label><input type="text" id="f-tags" data-action="field" data-field="tags" value="' + esc(ed.tags) + '" aria-describedby="h-tags">' +
      '<span class="hint" id="h-tags">Separate tags with commas, e.g. vegetarian, quick</span></div>';

    // ingredients
    html += '<fieldset class="field"><legend>Ingredients</legend>' +
      '<p class="hint" id="h-ing">Quantity accepts 2, 1 1/2, ½ or 0.5. Start typing a name to pick from the catalog; an unknown name adds a new ingredient.</p>' +
      (er.ingredients ? '<div class="error" id="e-ings" role="alert">' + esc(er.ingredients) + '</div>' : '') +
      '<div id="ing-rows">' + ed.ings.map(function (row, i) {
        var re = rows[i] || {}, n = i + 1, hint = newHint(row);
        return '<div class="ing-row" data-row="' + i + '">' +
          '<input type="text" inputmode="decimal" id="ing-qty-' + i + '" data-action="ing-qty" data-i="' + i + '" aria-label="Quantity, ingredient ' + n + '" placeholder="Qty" value="' + esc(row.qty) + '"' +
          (re.qty ? ' aria-invalid="true" aria-describedby="ing-err-' + i + '"' : '') + '>' +
          '<select id="ing-unit-' + i + '" data-action="ing-unit" data-i="' + i + '" aria-label="Unit, ingredient ' + n + '">' + unitOptions(row.unit) + '</select>' +
          '<div class="autocomplete"><input type="text" class="ing-name" id="ing-name-' + i + '" data-action="ing-name" data-i="' + i + '" aria-label="Ingredient name ' + n + '" placeholder="Ingredient" value="' + esc(row.name) + '"' +
          (re.name ? ' aria-invalid="true" aria-describedby="ing-err-' + i + '"' : '') + '>' +
          '<div class="hint" data-hint="' + i + '"' + (hint ? '' : ' hidden') + '>' + esc(hint) + '</div></div>' +
          '<button type="button" class="btn btn-icon is-danger" data-action="ing-del" data-i="' + i + '" aria-label="Remove ingredient ' + n + '">' + UI.icon('trash') + '</button>' +
          '<input type="text" class="note" id="ing-note-' + i + '" data-action="ing-note" data-i="' + i + '" aria-label="Note, ingredient ' + n + ' (optional)" placeholder="Note (optional), e.g. finely chopped" value="' + esc(row.note) + '">' +
          ((re.qty || re.name) ? '<div class="error" id="ing-err-' + i + '" style="grid-column:1/-1">' + esc(re.qty || re.name) + '</div>' : '') +
          '</div>';
      }).join('') + '</div>' +
      '<div><button type="button" class="btn btn-secondary btn-sm" data-action="ing-add">' + UI.icon('plus') + ' Add ingredient</button></div></fieldset>';

    // steps
    html += '<fieldset class="field"><legend>Steps</legend><div id="step-rows">' + ed.steps.map(function (s, i) {
      var n = i + 1;
      return '<div class="step-row"><span class="step-num" aria-hidden="true">' + n + '.</span>' +
        '<textarea rows="2" id="step-' + i + '" data-action="step" data-i="' + i + '" aria-label="Step ' + n + '">' + esc(s) + '</textarea>' +
        '<div class="btn-group">' +
        '<button type="button" class="btn btn-icon" id="step-up-' + i + '" data-action="step-up" data-i="' + i + '" aria-label="Move step ' + n + ' up"' + (i === 0 ? ' disabled' : '') + '>' + UI.icon('chevronUp') + '</button>' +
        '<button type="button" class="btn btn-icon" id="step-down-' + i + '" data-action="step-down" data-i="' + i + '" aria-label="Move step ' + n + ' down"' + (i === ed.steps.length - 1 ? ' disabled' : '') + '>' + UI.icon('chevronDown') + '</button>' +
        '<button type="button" class="btn btn-icon is-danger" data-action="step-del" data-i="' + i + '" aria-label="Remove step ' + n + '">' + UI.icon('trash') + '</button></div></div>';
    }).join('') + '</div><div><button type="button" class="btn btn-secondary btn-sm" data-action="step-add">' + UI.icon('plus') + ' Add step</button></div></fieldset>';

    html += '<div class="row" style="gap:.5rem"><button type="submit" class="btn btn-primary">Save recipe</button>' +
      '<button type="button" class="btn btn-secondary" data-action="cancel">Cancel</button></div></form>';
    root.innerHTML = html;
    guardOnOff(true);

    // autocomplete on each ingredient name
    Array.prototype.forEach.call(root.querySelectorAll('input.ing-name'), function (inp) {
      var i = Number(inp.dataset.i);
      UI.autocomplete(inp, {
        getItems: function (q) {
          var items = catalogMatches(q);
          var t = String(q || '').trim();
          if (t && !nameResolved(t)) items.push({ label: 'Add “' + t + '” as a new ingredient', isNew: true, name: t });
          return items;
        },
        onPick: function (item) {
          var row = ed.ings[i]; if (!row) return;
          if (item.isNew) {
            row.name = item.name; ed.dirty = true;
            newIngredientDialog(item.name, row.unit).then(function (id) { if (id) { row.name = STORE.ingredientName(id); } UI.render({ force: true }); });
            return;
          }
          row.name = item.name; ed.dirty = true;
          inp.value = item.name; updateHint(i);
        }
      });
    });

    function updateHint(i) {
      var h = root.querySelector('[data-hint="' + i + '"]'); if (!h || !ed.ings[i]) return;
      var t = newHint(ed.ings[i]); h.textContent = t; h.hidden = !t;
    }
    function setInvalid(el, errId, msg, host) {
      var ex = document.getElementById(errId);
      if (msg) {
        el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', errId);
        if (!ex) { ex = document.createElement('div'); ex.className = 'error'; ex.id = errId; ex.style.gridColumn = '1/-1'; host.appendChild(ex); }
        ex.textContent = msg;
      } else {
        el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby');
        if (ex) ex.parentNode.removeChild(ex);
      }
    }
    function dirty() { ed.dirty = true; }
    function rerender() { UI.render({ force: true }); }
    function focusId(id) { var el = document.getElementById(id); if (el) el.focus(); }

    UI.on(root, 'input', {
      field: function (el) { ed[el.dataset.field] = el.value; dirty(); },
      'ing-qty': function (el) {
        var i = Number(el.dataset.i); ed.ings[i].qty = el.value; dirty();
        setInvalid(el, 'ing-err-' + i, qtyErr(el.value), el.closest('.ing-row'));
      },
      'ing-name': function (el) { var i = Number(el.dataset.i); ed.ings[i].name = el.value; dirty(); },
      'ing-note': function (el) { ed.ings[Number(el.dataset.i)].note = el.value; dirty(); },
      step: function (el) { ed.steps[Number(el.dataset.i)] = el.value; dirty(); }
    });
    UI.on(root, 'change', {
      'ing-unit': function (el) { ed.ings[Number(el.dataset.i)].unit = el.value; dirty(); },
      'ing-name': function (el) { updateHint(Number(el.dataset.i)); }
    });
    UI.on(root, 'keydown', {
      'ing-name': function (el, ev) { if (ev.key === 'Enter') return false; },
      'ing-qty': function (el, ev) { if (ev.key === 'Enter') return false; }
    });
    UI.on(root, 'submit', { save: function () { save(); } });
    UI.on(root, 'click', {
      cancel: function () {
        var go = function () { ed.dirty = false; UI.navigate(ed.id ? 'recipe/' + ed.id : 'recipes'); };
        if (ed.dirty) confirmDiscard().then(function (ok) { if (ok) go(); }); else go();
      },
      'ing-add': function () { ed.ings.push(blankIng()); dirty(); rerender(); focusId('ing-qty-' + (ed.ings.length - 1)); },
      'ing-del': function (el) {
        var i = Number(el.dataset.i); ed.ings.splice(i, 1); if (!ed.ings.length) ed.ings.push(blankIng());
        dirty(); ed.errors = null; rerender(); focusId('ing-qty-' + Math.min(i, ed.ings.length - 1));
      },
      'step-add': function () { ed.steps.push(''); dirty(); rerender(); focusId('step-' + (ed.steps.length - 1)); },
      'step-del': function (el) {
        var i = Number(el.dataset.i); ed.steps.splice(i, 1); if (!ed.steps.length) ed.steps.push('');
        dirty(); rerender(); focusId('step-' + Math.min(i, ed.steps.length - 1));
      },
      'step-up': function (el) { moveStep(Number(el.dataset.i), -1, 'step-up-'); },
      'step-down': function (el) { moveStep(Number(el.dataset.i), 1, 'step-down-'); }
    });
    function moveStep(i, d, prefix) {
      var j = i + d; if (j < 0 || j >= ed.steps.length) return;
      var t = ed.steps[i]; ed.steps[i] = ed.steps[j]; ed.steps[j] = t;
      dirty(); rerender();
      var b = document.getElementById(prefix + j);
      if (b && !b.disabled) b.focus(); else focusId((d < 0 ? 'step-down-' : 'step-up-') + j);
      var live = UI.toast; // brief spoken confirmation
      if (live) UI.toast('Step moved to position ' + (j + 1), { duration: 1200 });
    }
  }

  // New-ingredient dialog -> ingredientId | null
  function newIngredientDialog(name, unit) {
    var fam = UNITS.info(unit || '').family;
    if (fam !== 'mass' && fam !== 'volume') fam = 'count';
    return UI.dialog({
      title: 'New ingredient',
      bodyHTML: '<p><strong>“' + esc(name) + '”</strong> is not in the ingredient catalog yet. Choose where it is found in the shop so it lands in the right grocery aisle.</p>' +
        '<div class="field"><label for="ni-aisle">Aisle</label><select id="ni-aisle"><option value="">Choose an aisle…</option>' + UI.aisleOptionsHTML('') + '</select><div class="error" id="ni-err" hidden>Please choose an aisle.</div></div>' +
        '<div class="field"><label for="ni-family">Measured by</label><select id="ni-family">' +
        UI.optionsHTML([{ value: 'mass', label: 'Weight (g, kg, oz, lb)' }, { value: 'volume', label: 'Volume (ml, l, tsp, tbsp, cup)' }, { value: 'count', label: 'Count (pieces, cloves, cans)' }], fam) +
        '</select><span class="hint">Used to combine amounts on the grocery list.</span></div>',
      buttons: [
        { label: 'Cancel', value: null, kind: 'secondary' },
        { label: 'Add ingredient', kind: 'primary', onClick: function (dlg) {
          var a = dlg.querySelector('#ni-aisle').value, f = dlg.querySelector('#ni-family').value;
          if (!a) { var e = dlg.querySelector('#ni-err'); e.hidden = false; dlg.querySelector('#ni-aisle').setAttribute('aria-invalid', 'true'); dlg.querySelector('#ni-aisle').focus(); return false; }
          return STORE.addIngredient({ name: name, aisle: a, family: f });
        } }
      ]
    });
  }

  function validate() {
    var er = { rows: {} }, any = false;
    if (!ed.name.trim()) { er.name = 'Name is required.'; any = true; }
    var sv = UTIL.parseQty(ed.servings);
    if (!(sv > 0)) { er.servings = 'Servings must be greater than 0.'; any = true; }
    ['prepMin', 'cookMin'].forEach(function (k) {
      var v = String(ed[k]).trim();
      if (v !== '' && !(isFinite(Number(v)) && Number(v) >= 0)) { er[k] = 'Enter minutes as 0 or more.'; any = true; }
    });
    var used = 0;
    ed.ings.forEach(function (row, i) {
      var blank = !row.name.trim() && !String(row.qty).trim() && !row.note.trim();
      if (blank) return;
      var re = {};
      var qe = qtyErr(row.qty);
      if (qe) re.qty = qe;
      if (!row.name.trim()) re.name = 'Choose an ingredient.';
      if (re.qty || re.name) { er.rows[i] = re; any = true; } else used++;
    });
    if (!used && !any) { er.ingredients = 'Add at least one ingredient.'; any = true; }
    else if (!used) er.ingredients = 'Add at least one ingredient.';
    er.any = any;
    return er;
  }

  function save() {
    var er = validate();
    if (er.any) {
      ed.errors = er; UI.render({ force: true });
      var bad = document.querySelector('#view [aria-invalid="true"]') || document.querySelector('#view #e-ings');
      if (bad && bad.focus) bad.focus();
      return;
    }
    ed.errors = null;
    // resolve unknown names one by one via the new-ingredient flow
    var unknown = {}, order = [];
    ed.ings.forEach(function (row) {
      var n = row.name.trim(); if (!n) return;
      if (!nameResolved(n)) { var k = UTIL.normalizeName(n); if (!unknown[k]) { unknown[k] = { name: n, unit: row.unit }; order.push(k); } }
    });
    (function next(k) {
      if (k >= order.length) return commit();
      var u = unknown[order[k]];
      newIngredientDialog(u.name, u.unit).then(function (id) {
        if (!id || !ed) return;       // cancelled: abort save
        next(k + 1);
      });
    })(0);
  }

  function commit() {
    if (!ed) return;
    var cat = STORE.get().ingredients;
    var ings = [];
    ed.ings.forEach(function (row) {
      var n = row.name.trim(); if (!n) return;
      var id = UTIL.resolveIngredient(cat, n); if (!id) return;
      var q = String(row.qty).trim();
      var o = { ingredientId: id, qty: q === '' ? null : UTIL.parseQty(q), unit: row.unit || '' };
      if (row.note.trim()) o.note = row.note.trim();
      ings.push(o);
    });
    var rec = ed.id ? UTIL.clone(STORE.getRecipe(ed.id) || {}) : {};
    rec.name = ed.name.trim();
    rec.description = ed.description.trim();
    rec.servings = UTIL.parseQty(ed.servings);
    var p = String(ed.prepMin).trim(), c = String(ed.cookMin).trim();
    if (p !== '' && Number(p) > 0) rec.prepMin = Math.round(Number(p)); else delete rec.prepMin;
    if (c !== '' && Number(c) > 0) rec.cookMin = Math.round(Number(c)); else delete rec.cookMin;
    rec.tags = parseTags(ed.tags);
    rec.steps = ed.steps.map(function (s) { return s.trim(); }).filter(Boolean);
    rec.ingredients = ings;
    if (ed.id) rec.id = ed.id;
    var id = STORE.upsertRecipe(rec);
    if (!id) { UI.toast('Could not save the recipe.', { type: 'error' }); return; }
    ed.dirty = false; ed = null;
    scale.id = null;
    UI.navigate('recipe/' + id);
    UI.toast('Recipe saved', { type: 'success' });
  }

  function editorGate(root, id) {
    if (!ed || ed.key !== id) {
      ed = newDraft(id);
      if (!ed) { notFound(root, 'Recipe'); return; }
    }
    editorRender(root);
  }

  // ------------------------------------------------------------------ registration
  UI.register('recipes', {
    title: 'Recipes',
    render: function (root) { libRender(root); },
    unmount: function () { }
  });
  UI.register('recipe', {
    title: function (p) { return p.id === 'new' ? 'New recipe' : (p.sub === 'edit' ? 'Edit recipe' : 'Recipe'); },
    render: function (root, params) {
      if (params.id === 'new' || params.sub === 'edit') editorGate(root, params.id);
      else { if (ed) ed = null; guardOnOff(false); detailRender(root, params.id); }
    },
    unmount: function () { ed = null; guardOnOff(false); }
  });
})();
