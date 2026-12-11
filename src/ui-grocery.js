/* ===== UI: grocery ===== */
(function () {
  var esc = UTIL.esc;
  var custom = null;            // null = shared visible week, else {start, end}
  var openSrc = {};             // line.key -> true (expanded sources)
  var haveOpen = false;         // "Already have" section open
  var lastKey = '';             // list key; reset open state when list changes
  var live = null;
  var refocus = false;
  var refocusHave = false;      // after a confirm the clicked button is gone: move focus to the section summary
  var announce = '';            // one-off aria-live message (replaces the count text for the next render)

  function liveEl() {
    if (!live) {
      live = document.createElement('div');
      live.className = 'sr-only'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
      document.body.appendChild(live);
    }
    return live;
  }

  function getRange() {
    var s = STORE.get();
    var start, end;
    if (custom) { start = custom.start; end = custom.end; }
    else { start = UI.state.weekStart; end = UTIL.addDays(start, 6); }
    var valid = UTIL.isValidISO(start) && UTIL.isValidISO(end) && end >= start;
    var key = UTIL.isValidISO(start) ? ENGINE.listKeyFor(s, start) : start;
    return { start: start, end: end, valid: valid, key: key };
  }

  function rangeLabel(r) {
    if (!custom) return UI.fmt.weekRange(r.start);
    return r.valid ? UI.fmt.date(r.start, 'monthDay') + ' \u2013 ' + UI.fmt.date(r.end, 'monthDay') : 'Invalid range';
  }

  // Manual items have no ingredient, so they cannot go to the pantry.
  function canConfirm(l) { return l.haveReason === 'list' && !l.manual && !!l.ingredientId; }

  // Toast text for a confirmPurchase result.
  function confirmMessage(res) {
    var n = res.confirmed.length, msg;
    if (n === 1) {
      var c = res.confirmed[0];
      msg = c.status === 'uncounted' || c.status === 'kept'
        ? c.name + ' added to your pantry as always in stock (no amount).'
        : 'Added ' + c.added + ' ' + c.name + ' to your pantry (now ' + c.total + ').';
    } else msg = 'Added ' + n + ' items to your pantry.';
    if (res.skipped.length) msg += ' Skipped ' + res.skipped.length + ': ' + res.skipped.map(function (x) { return x.name; }).join(', ') + '.';
    return msg;
  }

  function lineQty(l) { return l.uncounted ? 'as needed' : (l.text || ''); }

  function sourcesHTML(l) {
    if (!l.sources || !l.sources.length) return '<div class="sources"><span class="muted">' + (l.manual ? 'Added manually.' : 'No sources.') + '</span></div>';
    return '<div class="sources"><strong>Where from</strong><ul>' + l.sources.map(function (x) {
      var amt = x.text || (x.qty == null ? 'as needed' : UNITS.formatAmount(x.qty, x.unit));
      return '<li>' + esc(x.recipeName) + ' &middot; ' + esc(UI.fmt.date(x.date, 'short')) + ' ' + esc(UI.mealLabel(x.meal)) + ' &middot; ' + esc(amt) + '</li>';
    }).join('') + '</ul></div>';
  }

  function lineHTML(l, mode) {
    var cls = 'line' + (l.state === 'bought' ? ' is-bought' : '') + (l.uncounted ? ' is-uncounted' : '');
    var k = esc(l.key);
    var h = '<li class="' + cls + '">';
    if (mode === 'have') {
      h += '<span class="line-check"><span class="qty">' + esc(l.neededText || lineQty(l)) + '</span><span class="name">' + esc(l.name) + '</span></span>';
      h += '<span class="badge">' + (l.haveReason === 'pantry' ? 'In pantry' : 'Marked as have') + '</span>';
      h += '<div class="line-actions no-print">';
      if (l.haveReason === 'list') {
        if (canConfirm(l)) h += '<button type="button" class="btn btn-sm btn-primary" data-action="confirm" data-key="' + k + '" aria-label="Confirm purchase of ' + esc(l.name) + ' and add it to your pantry">Confirm purchase</button>';
        h += '<button type="button" class="btn btn-sm btn-secondary" data-action="unhave" data-key="' + k + '" aria-label="Move ' + esc(l.name) + ' back to the list">Back to list</button>';
      }
      else h += '<a class="btn btn-sm btn-ghost" href="#pantry">Edit in pantry</a>';
      h += '</div>';
      return h + '</li>';
    }
    h += '<label class="line-check"><input type="checkbox" data-action="bought" data-key="' + k + '"' + (l.state === 'bought' ? ' checked' : '') + '>' +
      '<span class="qty">' + esc(lineQty(l)) + '</span><span class="name">' + esc(l.name) + '</span></label>';
    if (l.note) h += '<span class="badge small badge-note" title="You ticked this earlier; the planned total has grown">' + esc(l.note) + '</span>';
    if (l.partial) h += '<span class="badge small" title="Pantry covers part of the amount">need ' + esc(l.neededText) + ', pantry covers some</span>';
    h += '<div class="line-actions no-print">';
    if (!l.manual) {
      h += '<select class="btn-sm" data-action="aisle" data-ing="' + esc(l.ingredientId) + '" aria-label="Aisle for ' + esc(l.name) + '">' + UI.aisleOptionsHTML(l.aisle) + '</select>';
    }
    h += '<button type="button" class="btn btn-sm btn-ghost" data-action="srcs" data-key="' + k + '" aria-expanded="' + (openSrc[l.key] ? 'true' : 'false') + '">' + (openSrc[l.key] ? 'Hide sources' : 'Sources') + '</button>';
    if (l.state === 'buy') h += '<button type="button" class="btn btn-sm btn-secondary" data-action="have" data-key="' + k + '" aria-label="I have ' + esc(l.name) + '">I have this</button>';
    if (l.manual) h += '<button type="button" class="btn btn-icon is-danger" data-action="rmmanual" data-id="' + esc(l.manualId) + '" aria-label="Remove ' + esc(l.name) + '">' + UI.icon('trash') + '</button>';
    h += '</div>';
    if (openSrc[l.key]) h += sourcesHTML(l);
    return h + '</li>';
  }

  function render(root) {
    var s = STORE.get();
    var r = getRange();
    if (r.key !== lastKey) { openSrc = {}; lastKey = r.key; }
    var lines = r.valid ? ENGINE.buildGroceryList(s, r.start, r.end, { listKey: r.key }) : [];
    var c = ENGINE.counts(lines);
    var active = lines.filter(function (l) { return l.state !== 'have'; });
    var haveLines = lines.filter(function (l) { return l.state === 'have'; });
    var groups = ENGINE.groupByAisle(active);

    var h = '<div class="view-header"><h1>Grocery list</h1><div class="actions no-print">' +
      '<button type="button" class="btn btn-secondary" data-action="print">' + UI.icon('print') + ' Print</button>' +
      '<button type="button" class="btn btn-secondary" data-action="copy">' + UI.icon('copy') + ' Copy as text</button>' +
      '<button type="button" class="btn btn-secondary" data-action="csv">' + UI.icon('download') + ' CSV</button>' +
      '<button type="button" class="btn btn-secondary" data-action="json">' + UI.icon('download') + ' JSON</button>' +
      '</div></div>';

    h += '<div class="toolbar no-print">';
    h += '<div class="field"><label for="g-mode">Range</label><select id="g-mode" data-action="mode">' +
      '<option value="week"' + (custom ? '' : ' selected') + '>Visible week</option><option value="custom"' + (custom ? ' selected' : '') + '>Custom dates</option></select></div>';
    if (custom) {
      h += '<div class="field"><label for="g-start">From</label><input type="date" id="g-start" data-action="start" value="' + esc(custom.start) + '"></div>' +
        '<div class="field"><label for="g-end">To</label><input type="date" id="g-end" data-action="end" value="' + esc(custom.end) + '"></div>';
      if (!r.valid) h += '<p class="error" role="alert">Choose valid dates; the end must not be before the start.</p>';
    } else {
      h += '<div class="week-nav"><button type="button" class="btn btn-icon" data-action="prev" aria-label="Previous week">' + UI.icon('chevronLeft') + '</button>' +
        '<span class="week-label">' + esc(rangeLabel(r)) + '</span>' +
        '<button type="button" class="btn btn-icon" data-action="next" aria-label="Next week">' + UI.icon('chevronRight') + '</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="today">This week</button></div>';
    }
    h += '</div>';
    h += '<p class="print-range muted">' + esc(rangeLabel(r)) + '</p>';

    var countText = c.buy + (c.buy === 1 ? ' item' : ' items') + ' to buy';
    h += '<div class="grocery-summary"><span class="grocery-count" aria-live="polite">' + esc(countText) + '</span>' +
      (c.bought ? '<span class="muted">' + c.bought + ' bought</span>' : '') +
      (c.have ? '<span class="muted">' + c.have + ' already have</span>' : '') +
      (c.bought ? '<button type="button" class="btn btn-sm btn-secondary no-print" data-action="clearbought">Clear bought</button>' : '') + '</div>';

    var cookedN = r.valid ? ENGINE.cookedCount(s, r.start, r.end) : 0;
    if (cookedN) {
      h += '<p class="cooked-note">' + cookedN + (cookedN === 1 ? ' cooked meal' : ' cooked meals') + ' not included (marked as cooked, so already taken out of your pantry).</p>';
    }

    // manual add form
    h += '<form class="card no-print" data-action="addmanual" style="margin-bottom:1rem"><h2 class="card-title" style="font-size:1rem">Add an item</h2>' +
      '<div class="field-row" style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:flex-end">' +
      '<div class="field"><label for="m-name">Name</label><input id="m-name" name="name" type="text" required maxlength="80" autocomplete="off"></div>' +
      '<div class="field"><label for="m-qty">Quantity</label><input id="m-qty" name="qty" type="text" inputmode="decimal" placeholder="optional" size="8" autocomplete="off"></div>' +
      '<div class="field"><label for="m-unit">Unit</label><select id="m-unit" name="unit">' + UI.optionsHTML(UNITS.UNIT_OPTIONS, '') + '</select></div>' +
      '<div class="field"><label for="m-aisle">Aisle</label><select id="m-aisle" name="aisle">' + UI.aisleOptionsHTML('other') + '</select></div>' +
      '<button type="submit" class="btn btn-primary">' + UI.icon('plus') + ' Add</button></div></form>';

    if (!lines.length) {
      h += '<div class="empty-state"><div class="empty-icon">' + UI.icon('calendar', { size: 32 }) + '</div><h2>Nothing to buy yet</h2>' +
        '<p>' + (r.valid ? (cookedN ? 'Every meal planned in this range is already cooked.' : 'No meals are planned for this range.') : 'Pick a valid date range.') + ' Plan some meals and the shopping list builds itself.</p>' +
        '<a class="btn btn-primary" href="#planner">Go to the planner</a></div>';
    } else {
      if (!groups.length) h += '<p class="muted">Everything on this list is already covered.</p>';
      groups.forEach(function (g) {
        var n = g.lines.filter(function (l) { return l.state === 'buy'; }).length;
        h += '<section class="aisle" aria-label="' + esc(g.name) + '"><h3 class="aisle-title">' + esc(g.name) + '<span class="count">' + n + ' to buy</span></h3><ul class="line-list">' +
          g.lines.map(function (l) { return lineHTML(l, 'buy'); }).join('') + '</ul></section>';
      });
      if (haveLines.length) {
        var confirmable = haveLines.filter(canConfirm);
        h += '<details class="have-section no-print" id="g-have"' + (haveOpen ? ' open' : '') + '><summary>Already have (' + haveLines.length + ')</summary>';
        if (confirmable.length) {
          h += '<div class="have-actions"><p class="muted small">Bought what you marked as have? Confirm it to add the amounts to your <a href="#pantry">pantry</a>.</p>' +
            '<button type="button" class="btn btn-sm btn-primary" data-action="confirmall" aria-label="Confirm purchase of all ' + confirmable.length + ' marked items and add them to your pantry">Confirm all (' + confirmable.length + ')</button></div>';
        }
        h += '<ul class="line-list">' +
          haveLines.map(function (l) { return lineHTML(l, 'have'); }).join('') + '</ul></details>';
      }
    }
    root.innerHTML = h;
    liveEl().textContent = announce || countText;
    announce = '';
    if (refocus) { refocus = false; var nf = document.getElementById('m-name'); if (nf) nf.focus(); }
    if (refocusHave) {
      refocusHave = false;
      var fe = root.querySelector('#g-have > summary') || root.querySelector('.grocery-count');
      if (fe) { if (fe.tagName !== 'SUMMARY') fe.setAttribute('tabindex', '-1'); fe.focus(); }
    }

    var det = root.querySelector('#g-have');
    if (det) det.addEventListener('toggle', function () { haveOpen = det.open; });

    var byKey = {}; lines.forEach(function (l) { byKey[l.key] = l; });
    var ws = r.key;
    function title() { return 'Grocery list ' + rangeLabel(r); }
    function fname(ext) { return 'grocery-' + r.start + (custom ? '_to_' + r.end : '') + '.' + ext; }

    function doConfirm(keys) {
      var msg = '';
      announce = 'Updating pantry';
      var res = STORE.confirmPurchase(ws, keys, { rangeStart: r.start, rangeEnd: r.end });
      if (!res.confirmed.length) {
        announce = '';
        msg = res.skipped.length ? res.skipped[0].name + ' was not added: ' + res.skipped[0].reason : 'Nothing to confirm.';
        UI.toast(msg, { type: 'error' });
        liveEl().textContent = msg;
        return;
      }
      msg = confirmMessage(res);
      announce = msg; refocusHave = true;
      UI.toastUndo(msg);
    }

    UI.on(root, 'click', {
      prev: function () { UI.shiftWeek(-1); },
      next: function () { UI.shiftWeek(1); },
      today: function () { UI.goToday(); },
      print: function () { window.print(); },
      copy: function () {
        UI.copyText(ENGINE.toText(lines, { title: title() })).then(function (ok) {
          UI.toast(ok ? 'List copied to clipboard' : 'Could not copy', { type: ok ? 'success' : 'error' });
        });
      },
      csv: function () { UI.download(fname('csv'), ENGINE.toCSV(lines), 'text/csv'); },
      json: function () { UI.download(fname('json'), JSON.stringify({ range: { start: r.start, end: r.end }, lines: lines }, null, 2), 'application/json'); },
      srcs: function (el) { var k = el.dataset.key; if (openSrc[k]) delete openSrc[k]; else openSrc[k] = true; UI.render({ force: true }); },
      have: function (el) { STORE.setGroceryFlag(ws, 'have', el.dataset.key, true); },
      unhave: function (el) { STORE.setGroceryFlag(ws, 'have', el.dataset.key, false); },
      confirm: function (el) { doConfirm([el.dataset.key]); },
      confirmall: function () {
        var keys = lines.filter(canConfirm).map(function (l) { return l.key; });
        if (!keys.length) return;
        var noAmt = lines.filter(function (l) { return canConfirm(l) && l.baseQty == null; }).length;
        var msg = keys.length + (keys.length === 1 ? ' item' : ' items') + ' will move from Already have into your pantry, with the amounts added to any quantities already there.' +
          (noAmt ? ' ' + noAmt + (noAmt === 1 ? ' has' : ' have') + ' no amount, so ' + (noAmt === 1 ? 'it' : 'they') + ' will be marked as always in stock.' : '') +
          ' You can undo this.';
        UI.confirm(msg, { title: 'Confirm ' + keys.length + (keys.length === 1 ? ' purchase' : ' purchases'), confirmLabel: 'Confirm all (' + keys.length + ')' }).then(function (ok) {
          if (ok) doConfirm(keys);
        });
      },
      rmmanual: function (el) { STORE.removeManualItem(ws, el.dataset.id); },
      clearbought: function () {
        UI.confirm('Un-mark all ' + c.bought + ' bought items?', { confirmLabel: 'Clear bought' }).then(function (ok) {
          if (!ok) return;
          lines.forEach(function (l) { if (l.state === 'bought') STORE.setGroceryFlag(ws, 'bought', l.key, false); });
        });
      }
    });
    UI.on(root, 'change', {
      bought: function (el) { var bl = byKey[el.dataset.key]; STORE.setGroceryFlag(ws, 'bought', el.dataset.key, el.checked, bl ? bl.baseQty : undefined); },
      aisle: function (el) { STORE.setAisleOverride(el.dataset.ing, el.value); },
      mode: function (el) {
        if (el.value === 'custom') { var st = UI.state.weekStart; custom = { start: st, end: UTIL.addDays(st, 6) }; }
        else custom = null;
        UI.render({ force: true });
      },
      start: function (el) { if (custom) { custom.start = el.value; UI.render({ force: true }); } },
      end: function (el) { if (custom) { custom.end = el.value; UI.render({ force: true }); } }
    });
    UI.on(root, 'submit', {
      addmanual: function (el) {
        var name = el.elements.name.value.trim();
        if (!name) { UI.toast('Enter an item name', { type: 'error' }); return; }
        var qtxt = el.elements.qty.value.trim(), q;
        if (qtxt) { q = UTIL.parseQty(qtxt); if (q === null) { UI.toast('Quantity is not a valid number', { type: 'error' }); return; } }
        var item = { name: name, aisle: el.elements.aisle.value };
        if (qtxt) { item.qty = q; item.unit = el.elements.unit.value; }
        STORE.addManualItem(ws, item);
        UI.toast('Added ' + name, { type: 'success' });
        refocus = true;
      }
    });
  }

  UI.register('grocery', {
    title: 'Grocery list',
    render: render,
    unmount: function () { custom = null; openSrc = {}; lastKey = ''; if (live && live.parentNode) live.parentNode.removeChild(live); live = null; }
  });
})();
