/* ===== UI: pantry ===== */
(function () {
  var esc = UI.esc;
  var st = { filter: '', add: '', msg: '' };

  function unitChoices(family, current) {
    var opts = UNITS.UNIT_OPTIONS.filter(function (o) {
      var f = UNITS.info(o.value).family;
      return f === family && !UNITS.isUncounted(o.value);
    });
    if (current != null && !opts.some(function (o) { return o.value === current; })) opts.push({ value: current, label: current || '(count)' });
    return opts;
  }

  function matches(q, have) {
    var cat = STORE.get().ingredients, n = UTIL.normalizeName(q || ''), out = [];
    if (!n) return out;
    Object.keys(cat).forEach(function (id) {
      if (have[id]) return;
      var c = cat[id], names = [c.name].concat(c.aliases || []), best = null, via = '';
      names.forEach(function (nm, k) {
        var x = UTIL.normalizeName(nm), p = x.indexOf(n);
        if (p < 0) return;
        var rank = (p === 0 ? 0 : 2) + (k ? 1 : 0);
        if (best === null || rank < best) { best = rank; via = k ? nm : ''; }
      });
      if (best !== null) out.push({ rank: best, label: c.name, sub: via ? '(' + via + ')' : UI.aisleName(c.aisle), value: id });
    });
    out.sort(function (a, b) { return a.rank - b.rank || a.label.localeCompare(b.label); });
    return out.slice(0, 8);
  }

  function addById(id) {
    var name = STORE.ingredientName(id);
    STORE.setPantry(id, { have: true });
    st.add = ''; st.msg = 'Added ' + name + ' to your pantry.';
    UI.render({ force: true });
    var inp = document.getElementById('pantry-add'); if (inp) inp.focus();
  }

  UI.register('pantry', {
    title: 'Pantry',
    render: function (root) {
      var s = STORE.get(), cat = s.ingredients;
      var ids = Object.keys(s.pantry).filter(function (id) { return cat[id]; });
      ids.sort(function (a, b) { return cat[a].name.localeCompare(cat[b].name); });
      var f = st.filter.trim().toLowerCase();
      var shown = f ? ids.filter(function (id) { return cat[id].name.toLowerCase().indexOf(f) >= 0; }) : ids;

      var html = '<div class="view-header"><h1>Pantry</h1></div>' +
        '<p class="muted">Staples you always keep at home. Items listed here are left off your grocery list. ' +
        'Items you confirm as purchased on the Grocery page are added here with their quantities. ' +
        'Add an optional quantity (for example 500 g flour) and only the amount you are short of will be listed; ' +
        'leave it blank and the item is treated as always in stock. ' +
        'Marking a planned meal as cooked on the Planner takes its ingredients out of the quantities listed here.</p>';

      html += '<form class="pantry-add" data-action="add-form" novalidate>' +
        '<div class="field grow" style="margin:0;flex:1 1 240px"><label for="pantry-add">Add an ingredient</label>' +
        '<div class="autocomplete"><input type="text" id="pantry-add" placeholder="Start typing, e.g. flour" value="' + esc(st.add) + '" data-action="add-input"' +
        ' aria-describedby="pantry-msg"></div></div>' +
        '<button type="submit" class="btn btn-primary" style="align-self:flex-end">' + UI.icon('plus') + ' Add to pantry</button></form>';
      html += '<p class="hint small" id="pantry-msg" role="status" aria-live="polite">' + esc(st.msg) + '</p>';

      if (ids.length > 5) {
        html += '<div class="toolbar"><div class="grow"><label class="sr-only" for="pantry-filter">Filter pantry items</label>' +
          '<input type="search" id="pantry-filter" class="search-input" placeholder="Filter pantry items" data-action="filter" value="' + esc(st.filter) + '"></div></div>';
      }

      if (!ids.length) {
        html += '<div class="empty-state"><h2>Your pantry is empty</h2><p>Add the staples you always have, like salt, oil or flour, so they do not clutter your grocery list.</p></div>';
      } else {
        html += '<p class="muted small" role="status" aria-live="polite">' + shown.length + (shown.length === ids.length ? '' : ' of ' + ids.length) + ' item' + (ids.length === 1 ? '' : 's') + '</p>';
        if (!shown.length) html += '<p class="muted">No pantry items match “' + esc(st.filter) + '”.</p>';
        else html += '<ul class="pantry-list" aria-label="Pantry items">' + shown.map(function (id) {
          var c = cat[id], p = s.pantry[id];
          var unitSel = p.qty != null ? (p.unit || '') : null;
          var opts = unitChoices(c.family, unitSel);
          var defUnit = p.qty != null ? p.unit || '' : (c.family === 'mass' ? 'g' : c.family === 'volume' ? 'ml' : '');
          return '<li class="pantry-item" data-id="' + esc(id) + '"><span class="name">' + esc(c.name) + ' <span class="muted small">' + esc(UI.aisleName(c.aisle)) + '</span></span>' +
            '<label class="sr-only" for="pq-' + esc(id) + '">Quantity of ' + esc(c.name) + ' (optional)</label>' +
            '<input type="text" inputmode="decimal" class="qty-input" id="pq-' + esc(id) + '" data-action="qty" data-id="' + esc(id) + '" placeholder="Any amount" value="' + (p.qty != null ? esc(UTIL.formatQty(p.qty)) : '') + '">' +
            '<label class="sr-only" for="pu-' + esc(id) + '">Unit for ' + esc(c.name) + '</label>' +
            '<select id="pu-' + esc(id) + '" data-action="unit" data-id="' + esc(id) + '">' + UI.optionsHTML(opts, defUnit) + '</select>' +
            '<button type="button" class="btn btn-icon is-danger" data-action="remove" data-id="' + esc(id) + '" aria-label="Remove ' + esc(c.name) + ' from pantry">' + UI.icon('trash') + '</button></li>';
        }).join('') + '</ul>';
      }
      root.innerHTML = html;

      var inp = root.querySelector('#pantry-add');
      UI.autocomplete(inp, {
        getItems: function (q) { return matches(q, STORE.get().pantry); },
        onPick: function (item) { addById(item.value); }
      });

      function saveQty(id) {
        var qEl = document.getElementById('pq-' + id), uEl = document.getElementById('pu-' + id);
        if (!qEl) return;
        var raw = qEl.value.trim();
        if (raw === '') { STORE.setPantry(id, { have: true }); return; }
        var q = UTIL.parseQty(raw);
        if (q == null) {
          UI.toast('Enter a quantity such as 500, 1 1/2 or 0.5.', { type: 'error' });
          UI.render({ force: true });
          return;
        }
        STORE.setPantry(id, { have: true, qty: q, unit: uEl ? uEl.value : '' });
      }

      UI.on(root, 'input', {
        'add-input': function (el) { st.add = el.value; st.msg = ''; },
        filter: function (el) { st.filter = el.value; UI.render({ force: true }); }
      });
      UI.on(root, 'change', {
        qty: function (el) { saveQty(el.dataset.id); },
        unit: function (el) {
          var q = document.getElementById('pq-' + el.dataset.id);
          if (q && q.value.trim() !== '') saveQty(el.dataset.id);
        }
      });
      UI.on(root, 'submit', {
        'add-form': function () {
          var t = st.add.trim();
          if (!t) { st.msg = 'Type an ingredient name first.'; UI.render({ force: true }); return; }
          var id = UTIL.resolveIngredient(STORE.get().ingredients, t);
          if (!id) { st.msg = '“' + t + '” is not in the ingredient catalog. Pick a suggestion, or add the ingredient by using it in a recipe.'; UI.render({ force: true }); return; }
          if (STORE.get().pantry[id]) { st.msg = STORE.ingredientName(id) + ' is already in your pantry.'; st.add = ''; UI.render({ force: true }); return; }
          addById(id);
        }
      });
      UI.on(root, 'keydown', {
        'add-input': function (el, ev) { /* Enter submits the form via native behaviour */ }
      });
      UI.on(root, 'click', {
        remove: function (el) {
          var id = el.dataset.id, name = STORE.ingredientName(id);
          STORE.setPantry(id, null);
          st.msg = 'Removed ' + name + ' from your pantry.';
          UI.toastUndo(name + ' removed from pantry');
        }
      });
    },
    unmount: function () { st.msg = ''; }
  });
})();
