/* ===== UI COMMON ===== */
const UI = (function () {
  'use strict';
  var esc = UTIL.esc;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var views = {};
  var cur = { name: null, params: {}, view: null };
  var viewRoot = null;
  var pendingRender = false, renderQueued = false;

  var api = { esc: esc, state: { weekStart: null } };

  // ---------------------------------------------------------------- icons
  var ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    dots: '<circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    chevronLeft: '<path d="M15 5l-7 7 7 7"/>',
    chevronRight: '<path d="M9 5l7 7-7 7"/>',
    chevronUp: '<path d="M5 15l7-7 7 7"/>',
    chevronDown: '<path d="M5 9l7 7 7-7"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    drag: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
    print: '<path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2"/><rect x="7" y="14" width="10" height="6"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5a3 3 0 0 1 0 6M18 14c2 .6 3 2.4 3 6"/>'
  };
  // UI.icon('trash') -> inline SVG string (16px, currentColor, aria-hidden). opts: {size}
  api.icon = function (name, opts) {
    var s = (opts && opts.size) || 16;
    return '<svg class="icon icon-' + name + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
  };

  // ---------------------------------------------------------------- small helpers
  api.debounce = function (fn, ms) {
    var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); };
  };
  // <option> list. items: [{value,label}] or strings. selected: value (or array of values).
  api.optionsHTML = function (items, selected) {
    var sel = Array.isArray(selected) ? selected.map(String) : [String(selected == null ? '' : selected)];
    return items.map(function (it) {
      var v = typeof it === 'object' ? it.value : it, l = typeof it === 'object' ? it.label : it;
      return '<option value="' + esc(v) + '"' + (sel.indexOf(String(v)) >= 0 ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('');
  };
  api.aisleOptionsHTML = function (selected) {
    return api.optionsHTML(CONSTANTS.AISLES.map(function (a) { return { value: a.id, label: a.name }; }), selected);
  };
  api.aisleName = function (id) {
    var a = CONSTANTS.AISLES.filter(function (x) { return x.id === id; })[0];
    return a ? a.name : id;
  };
  api.mealLabel = function (m) { return m ? m.charAt(0).toUpperCase() + m.slice(1) : ''; };
  // All recipes sorted by name (array of Recipe)
  api.recipeList = function () {
    var r = STORE.get().recipes;
    return Object.keys(r).map(function (k) { return r[k]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
  };
  // ---------------------------------------------------------------- pantry coverage presentation (planner + recipes)
  // Status is always conveyed as text plus a glyph, never by colour alone (colour is only a secondary cue in CSS).
  var PSTAT = {
    have: { glyph: '✓', label: 'In pantry' },
    always: { glyph: '✓', label: 'Always in stock' },
    partial: { glyph: '◐', label: 'Partly in pantry' },
    missing: { glyph: '✕', label: 'Not in pantry' },
    unknown: { glyph: '?', label: 'Can’t check' }
  };
  api.pantryStatus = PSTAT;
  // true when the pantry has at least one entry (coverage badges are hidden for an empty pantry: they would all say "0/N")
  api.pantryHasStock = function () {
    var p = STORE.get().pantry || {};
    return Object.keys(p).some(function (k) { return p[k] && p[k].have !== false; });
  };
  // Memoised ENGINE.pantryCoverage for ONE render pass: create a cache per render, call it per recipe/servings.
  api.coverageCache = function () {
    var s = STORE.get(), memo = {};
    return function (recipe, servings) {
      var k = recipe.id + '|' + (servings > 0 ? servings : '');
      return memo[k] || (memo[k] = ENGINE.pantryCoverage(s, recipe, servings));
    };
  };
  // Compact badge. variant 'short' -> "7/9 in pantry"; 'pantry' -> "Pantry 7/9" (+ " · 2 partial"). Screen readers get the full sentence.
  api.coverageBadgeHTML = function (cov, variant) {
    var c = cov.counts;
    if (!c.total) return '';
    var cls = c.inPantry === c.total ? 'pb-ready' : (c.inPantry || c.partial) ? 'pb-some' : 'pb-none';
    var glyph = cls === 'pb-ready' ? PSTAT.have.glyph : cls === 'pb-some' ? PSTAT.partial.glyph : PSTAT.missing.glyph;
    var vis = variant === 'pantry' ? 'Pantry ' + c.inPantry + '/' + c.total : c.inPantry + '/' + c.total + ' in pantry';
    var extra = variant === 'pantry' && c.partial ? ' · ' + c.partial + ' partial' : '';
    return '<span class="pantry-badge ' + cls + '"><span aria-hidden="true">' + glyph + '</span> <span>' + esc(vis + extra) + '</span>' +
      '<span class="sr-only">: ' + esc(cov.summary) + '</span></span>';
  };
  // "need 500 g · pantry has 300 g · short 200 g" (plain text; esc before inserting)
  api.coverageDetailText = function (it) {
    var parts = [it.needQty == null ? 'amount: ' + it.needText : 'need ' + it.needText];
    if (it.haveText) parts.push(it.status === 'always' ? it.haveText : 'pantry has ' + it.haveText);
    if (it.status === 'partial' && it.shortText) parts.push('short ' + it.shortText);
    if (it.note) parts.push(it.note);
    return parts.join(' · ');
  };
  api.coverageStatusHTML = function (status) {
    var d = PSTAT[status] || PSTAT.unknown;
    return '<span class="pstat pstat-' + status + '"><span aria-hidden="true">' + d.glyph + '</span> ' + esc(d.label) + '</span>';
  };
  // Grouped list for dialogs: In pantry / Partly / Not in pantry / Can't check. `cov` from ENGINE.pantryCoverage.
  api.coverageListHTML = function (cov) {
    if (!cov.counts.total) return '<p class="muted pcheck-empty">This recipe has no ingredients to check.</p>';
    var groups = [
      { title: 'In pantry', sts: ['have', 'always'], glyph: PSTAT.have.glyph },
      { title: 'Partly in pantry', sts: ['partial'], glyph: PSTAT.partial.glyph },
      { title: 'Not in pantry', sts: ['missing'], glyph: PSTAT.missing.glyph },
      { title: 'Can’t check', sts: ['unknown'], glyph: '?' }
    ];
    var h = '<div class="pcheck"><p class="pcheck-summary"><strong>' + esc(cov.summary) + '</strong></p>';
    groups.forEach(function (g) {
      var items = cov.items.filter(function (it) { return g.sts.indexOf(it.status) >= 0; });
      if (!items.length) return;
      h += '<section class="pcheck-group"><h3 class="pcheck-h"><span aria-hidden="true">' + g.glyph + '</span> ' + esc(g.title) + ' (' + items.length + ')</h3><ul class="pcheck-list">' +
        items.map(function (it) {
          return '<li><span class="pcheck-name">' + esc(it.name) + '</span> ' + api.coverageStatusHTML(it.status) +
            '<span class="pcheck-detail muted small">' + esc(api.coverageDetailText(it)) + '</span></li>';
        }).join('') + '</ul></section>';
    });
    return h + '<p class="muted small pcheck-help">Each recipe is checked on its own against your Pantry. Stock that other planned meals also need is not subtracted.</p></div>';
  };

  api.download = function (filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  };
  // -> Promise<boolean>
  api.copyText = function (text) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  };

  // ---------------------------------------------------------------- dates
  var fmtCache = {};
  function dtf(opts) {
    var k = JSON.stringify(opts);
    return fmtCache[k] || (fmtCache[k] = new Intl.DateTimeFormat(undefined, Object.assign({ timeZone: 'UTC' }, opts)));
  }
  api.fmt = {
    // style: 'short' "Mon 7", 'weekday' "Mon", 'day' "7", 'medium' "Mon, 7 Dec", 'long' "Monday, 7 December 2026", 'monthDay' "7 Dec"
    date: function (iso, style) {
      var d = UTIL.parseISO(iso); if (!d) return String(iso || '');
      switch (style || 'medium') {
        case 'weekday': return dtf({ weekday: 'short' }).format(d);
        case 'day': return String(d.getUTCDate());
        case 'short': return dtf({ weekday: 'short' }).format(d) + ' ' + d.getUTCDate();
        case 'monthDay': return dtf({ day: 'numeric', month: 'short' }).format(d);
        case 'long': return dtf({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
        default: return dtf({ weekday: 'short', day: 'numeric', month: 'short' }).format(d);
      }
    },
    // "7 Dec – 13 Dec 2026"
    weekRange: function (weekStart) {
      var end = UTIL.addDays(weekStart, 6), e = UTIL.parseISO(end);
      return api.fmt.date(weekStart, 'monthDay') + ' \u2013 ' + api.fmt.date(end, 'monthDay') + ' ' + e.getUTCFullYear();
    }
  };

  // ---------------------------------------------------------------- shared week state (planner + grocery)
  var lastWeekStartSetting = null;
  function alignWeek() {
    var ws = STORE.get().settings.weekStart;
    if (!api.state.weekStart) api.state.weekStart = UTIL.todayISO();
    // When the week-start setting changes, anchor on the middle of the shown week so the same week stays in view
    // (re-aligning the old first day directly would drift one week backwards on Sun -> Mon).
    var base = (lastWeekStartSetting && lastWeekStartSetting !== ws) ? UTIL.addDays(api.state.weekStart, 3) : api.state.weekStart;
    lastWeekStartSetting = ws;
    api.state.weekStart = UTIL.weekStart(base, ws);
  }
  api.today = function () { return UTIL.todayISO(); };
  api.weekDays = function (weekStart) { return UTIL.range(weekStart, UTIL.addDays(weekStart, 6)); };
  api.setWeek = function (iso) { api.state.weekStart = iso; alignWeek(); api.render({ force: true }); };
  api.shiftWeek = function (n) { api.state.weekStart = UTIL.addDays(api.state.weekStart, 7 * n); alignWeek(); api.render({ force: true }); };
  api.goToday = function () { api.state.weekStart = UTIL.todayISO(); alignWeek(); api.render({ force: true }); };

  // ---------------------------------------------------------------- event delegation
  var bound = new WeakMap();
  // UI.on(root, 'click', { actionName: function (el, ev) {...} })
  // Replaces any previous UI.on registration for the same (root, type), so it is safe to call on every render.
  api.on = function (root, type, map, opts) {
    var m = bound.get(root); if (!m) { m = {}; bound.set(root, m); }
    var capture = !!(opts && opts.capture);
    if (m[type]) root.removeEventListener(type, m[type].fn, m[type].capture);
    var fn = function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      var el = t.closest('[data-action]');
      while (el && root.contains(el)) {
        var a = el.getAttribute('data-action');
        if (Object.prototype.hasOwnProperty.call(map, a) && !el.disabled) {
          var r = map[a].call(el, el, ev);
          if (r === false || type === 'submit' || (type === 'click' && (el.tagName === 'A' || el.type === 'submit'))) ev.preventDefault();
          return;
        }
        el = el.parentElement ? el.parentElement.closest('[data-action]') : null;
      }
    };
    m[type] = { fn: fn, capture: capture };
    root.addEventListener(type, fn, capture);
  };
  api.off = function (root) {
    var m = bound.get(root); if (!m) return;
    Object.keys(m).forEach(function (t) { root.removeEventListener(t, m[t].fn, m[t].capture); });
    bound.delete(root);
  };

  // ---------------------------------------------------------------- toast
  api.toast = function (msg, opts) {
    opts = opts || {};
    var host = $('#toast'); if (!host) return null;
    var el = document.createElement('div');
    el.className = 'toast' + (opts.type === 'error' ? ' is-error' : opts.type === 'success' ? ' is-success' : '');
    var span = document.createElement('span'); span.textContent = msg; el.appendChild(span);
    var timer;
    function dismiss() { clearTimeout(timer); if (el.parentNode) el.parentNode.removeChild(el); }
    if (opts.actionLabel) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = opts.actionLabel;
      b.addEventListener('click', function () { dismiss(); if (opts.onAction) opts.onAction(); });
      el.appendChild(b);
    }
    host.appendChild(el);
    while (host.children.length > 3) host.removeChild(host.firstChild);
    timer = setTimeout(dismiss, opts.duration || (opts.actionLabel ? 7000 : 4000));
    return { dismiss: dismiss, el: el };
  };
  // Convenience: toast with Undo wired to STORE.undo()
  api.toastUndo = function (msg) {
    return api.toast(msg, { actionLabel: 'Undo', onAction: function () { STORE.undo(); } });
  };

  // ---------------------------------------------------------------- dialog
  var dlgChain = Promise.resolve();
  // UI.dialog({title, bodyHTML, buttons:[{label,value,kind:'primary|secondary|danger',onClick(dlg,{close}),autofocus}], wide, onOpen(dlg,{close})})
  // -> Promise resolving to the clicked button's value (or onClick's non-undefined return), null if dismissed (Esc/backdrop/X).
  // onClick returning false keeps the dialog open (e.g. validation failed). Enter in a text input triggers the primary button.
  api.dialog = function (o) {
    var p = dlgChain.then(function () { return openDialog(o || {}); });
    dlgChain = p.catch(function () {});
    return p;
  };
  function openDialog(o) {
    return new Promise(function (resolve) {
      var dlg = $('#dialog');
      var prevFocus = document.activeElement;
      var buttons = o.buttons || [{ label: 'Close', value: true, kind: 'secondary' }];
      var done = false;
      dlg.className = o.wide ? 'dialog-wide' : '';
      dlg.innerHTML =
        '<div class="dialog-head"><h2 id="dialog-title">' + esc(o.title || '') + '</h2>' +
        '<button type="button" class="btn btn-icon btn-ghost" data-dlg-close aria-label="Close">' + api.icon('x') + '</button></div>' +
        '<div class="dialog-body">' + (o.bodyHTML || '') + '</div>' +
        '<div class="dialog-foot">' + buttons.map(function (b, i) {
          return '<button type="button" class="btn btn-' + (b.kind || 'secondary') + '" data-dlg-btn="' + i + '">' + esc(b.label) + '</button>';
        }).join('') + '</div>';
      var primaryIdx = -1;
      buttons.forEach(function (b, i) { if (primaryIdx < 0 && (b.kind === 'primary' || b.kind === 'danger')) primaryIdx = i; });
      var ctl = { close: close };
      function close(v) {
        if (done) return; done = true;
        dlg.removeEventListener('click', onClick); dlg.removeEventListener('cancel', onCancel);
        dlg.removeEventListener('keydown', onKey); dlg.removeEventListener('submit', onSubmit);
        dlg.removeEventListener('mousedown', onDown);
        try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); }
        dlg.innerHTML = '';
        if (prevFocus && prevFocus.focus && document.contains(prevFocus)) { try { prevFocus.focus({ preventScroll: true }); } catch (e) {} }
        resolve(v === undefined ? null : v);
      }
      function press(i) {
        var b = buttons[i]; if (!b) return;
        var r;
        if (b.onClick) { r = b.onClick(dlg, ctl); if (r === false) return; }
        close(r !== undefined ? r : b.value);
      }
      var downOnBackdrop = false;
      function onDown(ev) { downOnBackdrop = ev.target === dlg; }
      function onClick(ev) {
        var t = ev.target;
        if (t === dlg && downOnBackdrop) { close(null); return; }
        if (!t.closest) return;
        if (t.closest('[data-dlg-close]')) { close(null); return; }
        var b = t.closest('[data-dlg-btn]');
        if (b) press(Number(b.getAttribute('data-dlg-btn')));
      }
      function onCancel(ev) { ev.preventDefault(); close(null); }
      function onSubmit(ev) { ev.preventDefault(); if (primaryIdx >= 0) press(primaryIdx); }
      function onKey(ev) {
        // Enter in a text-like input or a (closed) select submits the primary button; an open select list handles Enter itself
        var tg = ev.target;
        if (ev.key === 'Enter' && !ev.defaultPrevented && (tg.tagName === 'INPUT' || tg.tagName === 'SELECT') && !tg.closest('form') &&
            ['checkbox', 'radio', 'button', 'submit'].indexOf(tg.type) < 0 && primaryIdx >= 0) { ev.preventDefault(); press(primaryIdx); }
      }
      dlg.addEventListener('click', onClick); dlg.addEventListener('cancel', onCancel);
      dlg.addEventListener('keydown', onKey); dlg.addEventListener('submit', onSubmit);
      dlg.addEventListener('mousedown', onDown);
      if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
      if (o.onOpen) o.onOpen(dlg, ctl);
      var f = dlg.querySelector('[autofocus]') || dlg.querySelector('.dialog-body input:not([type=hidden]), .dialog-body select, .dialog-body textarea');
      if (!f) {
        var ai = -1; buttons.forEach(function (b, i) { if (b.autofocus && ai < 0) ai = i; });
        f = dlg.querySelector('[data-dlg-btn="' + (ai >= 0 ? ai : primaryIdx >= 0 ? primaryIdx : 0) + '"]');
      }
      if (f) { try { f.focus(); if (f.select && f.tagName === 'INPUT' && f.type === 'text') f.select(); } catch (e) {} }
    });
  }
  // -> Promise<boolean>
  api.confirm = function (msg, opts) {
    opts = opts || {};
    return api.dialog({
      title: opts.title || (opts.danger ? 'Are you sure?' : 'Confirm'),
      bodyHTML: '<p>' + esc(msg) + '</p>',
      buttons: [
        { label: opts.cancelLabel || 'Cancel', value: false, kind: 'secondary', autofocus: !!opts.danger },
        { label: opts.confirmLabel || (opts.danger ? 'Delete' : 'OK'), value: true, kind: opts.danger ? 'danger' : 'primary' }
      ]
    }).then(function (v) { return v === true; });
  };
  // -> Promise<string|null>   opts: {title, value, label, placeholder, okLabel, validate(str)->errorString|''}
  api.prompt = function (msg, opts) {
    opts = opts || {};
    return api.dialog({
      title: opts.title || msg,
      bodyHTML: '<div class="field"><label for="dlg-prompt-input">' + esc(opts.label || msg) + '</label>' +
        '<input id="dlg-prompt-input" type="text" value="' + esc(opts.value || '') + '" placeholder="' + esc(opts.placeholder || '') + '">' +
        '<div class="error" id="dlg-prompt-err" hidden></div></div>',
      buttons: [
        { label: 'Cancel', value: null, kind: 'secondary' },
        { label: opts.okLabel || 'OK', kind: 'primary', onClick: function (dlg) {
          var v = dlg.querySelector('#dlg-prompt-input').value;
          var err = opts.validate ? opts.validate(v) : '';
          if (err) { var e = dlg.querySelector('#dlg-prompt-err'); e.textContent = err; e.hidden = false; dlg.querySelector('#dlg-prompt-input').setAttribute('aria-invalid', 'true'); return false; }
          return v;
        } }
      ]
    });
  };

  // ---------------------------------------------------------------- banners
  var bannerHandlers = {};
  // UI.banner(id, {text, type:'error'|'info', buttons:[{label,onClick}]}) ; replaces banner with same id
  api.banner = function (id, o) {
    var host = $('#banner'); if (!host) return;
    api.clearBanner(id);
    var el = document.createElement('div');
    el.className = 'banner' + (o.type === 'error' ? ' is-error' : '');
    el.setAttribute('data-banner', id);
    var t = document.createElement('span'); t.className = 'banner-text'; t.textContent = o.text; el.appendChild(t);
    (o.buttons || []).forEach(function (b) {
      var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn btn-sm btn-secondary'; btn.textContent = b.label;
      btn.addEventListener('click', function () { b.onClick(); });
      el.appendChild(btn);
    });
    host.appendChild(el);
    bannerHandlers[id] = el;
  };
  api.clearBanner = function (id) {
    var el = bannerHandlers[id];
    if (el && el.parentNode) el.parentNode.removeChild(el);
    delete bannerHandlers[id];
  };
  function updateBanners() {
    var sig = (STORE.storageOk ? '1' : '0') + (STORE.corrupt ? '1' : '0');
    if (updateBanners.sig === sig) return;
    updateBanners.sig = sig;
    if (!STORE.storageOk && !STORE.corrupt) {
      api.banner('storage', { type: 'error', text: 'Browser storage is unavailable or full, so your changes will be lost when you close this page. Export a backup to keep your data.',
        buttons: [{ label: 'Export backup', onClick: function () { api.download(STORE.exportFilename(), STORE.exportJSON(), 'application/json'); } }] });
    } else api.clearBanner('storage');
    if (STORE.corrupt) {
      api.banner('corrupt', { type: 'error', text: 'Your saved data could not be read, so nothing you change is being saved. A copy of the unreadable data was kept.',
        buttons: [
          { label: 'Download raw data', onClick: function () { api.download('meal-planner-corrupt-raw.txt', STORE.rawCorrupt || '', 'text/plain'); } },
          { label: 'Import a backup', onClick: function () { api.navigate('settings'); } },
          { label: 'Start fresh', onClick: function () {
            api.confirm('Discard the unreadable data and start with fresh sample data?', { danger: true, confirmLabel: 'Start fresh' }).then(function (ok) { if (ok) STORE.resetAll(); });
          } }
        ] });
    } else api.clearBanner('corrupt');
  }

  // ---------------------------------------------------------------- theme
  var THEME_ICON = { auto: '\u25D0', light: '\u2600', dark: '\u263E' };
  function applyTheme() {
    var t = STORE.get().settings.theme, root = document.documentElement;
    if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
    var btn = $('#theme-toggle');
    if (btn) {
      var lbl = 'Theme: ' + t + ' (click to change)';
      btn.setAttribute('aria-label', lbl); btn.title = lbl;
      btn.innerHTML = '<span aria-hidden="true">' + THEME_ICON[t] + '</span>';
    }
  }
  api.applyTheme = applyTheme;
  function cycleTheme() {
    var order = ['auto', 'light', 'dark'], t = STORE.get().settings.theme;
    STORE.updateSettings({ theme: order[(order.indexOf(t) + 1) % 3] });
  }

  // ---------------------------------------------------------------- router
  // view = { render(root, params), title?: string|fn(params), rerenderWhileFocused?: bool, unmount?() }
  api.register = function (name, view) { views[name] = view; };
  function parseHash() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('/').map(function (p) { try { return decodeURIComponent(p); } catch (e) { return p; } });
    var name = parts[0] || 'planner';
    return { name: name, params: { route: name, parts: parts, id: parts[1] || null, sub: parts[2] || null } };
  }
  api.currentRoute = function () { return { name: cur.name, params: cur.params }; };
  // UI.navigate('recipes') / UI.navigate('recipe/abc/edit') / UI.navigate('#grocery')
  api.navigate = function (hash, opts) {
    var h = String(hash).replace(/^#/, '');
    if (location.hash === '#' + h) { api.route(); return; }
    if (opts && opts.replace) location.replace('#' + h); else location.hash = h;
  };
  var curHash = location.hash, ignoreNextRoute = false;
  api.leaveGuard = null;   // set by a view with unsaved state: fn(targetHash) -> true if it blocked (and will handle) the navigation
  api.route = function () {
    if (ignoreNextRoute) { ignoreNextRoute = false; return; }
    if (api.leaveGuard && location.hash !== curHash) {
      var target = location.hash;
      var blocked = false;
      try { blocked = api.leaveGuard(target); } catch (e) { console.error(e); }
      if (blocked) { ignoreNextRoute = true; location.replace(curHash || '#'); return; }
    }
    curHash = location.hash;
    var r = parseHash();
    if (cur.view && cur.view.unmount) { try { cur.view.unmount(); } catch (e) { console.error(e); } }
    api.off(viewRoot);
    cur = { name: r.name, params: r.params, view: views[r.name] || null };
    var navName = r.name === 'recipe' ? 'recipes' : r.name;
    Array.prototype.forEach.call(document.querySelectorAll('.nav a[data-route]'), function (a) {
      if (a.getAttribute('data-route') === navName) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var title = cur.view && cur.view.title;
    if (typeof title === 'function') { try { title = title(cur.params); } catch (e) { title = null; } }
    document.title = (title ? title + ' \u00B7 ' : '') + 'Meal Planner';
    api.render({ force: true, routeChange: true });
  };

  function isTyping() {
    var a = document.activeElement;
    if (!a || !viewRoot || !viewRoot.contains(a) || a === viewRoot) return false;
    if (a.tagName === 'TEXTAREA') return true;
    if (a.tagName === 'INPUT') return ['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'file', 'color'].indexOf(a.type) < 0;
    return a.isContentEditable === true;
  }
  function focusInfo() {
    var a = document.activeElement;
    if (!a || a === document.body || !viewRoot.contains(a) || a === viewRoot) return null;
    var sel = null;
    if (a.id) sel = '#' + (window.CSS && CSS.escape ? CSS.escape(a.id) : a.id);
    else if (a.getAttribute('data-focus-key')) sel = '[data-focus-key="' + a.getAttribute('data-focus-key').replace(/"/g, '\\"') + '"]';
    else if (a.getAttribute('name')) sel = a.tagName.toLowerCase() + '[name="' + a.getAttribute('name').replace(/"/g, '\\"') + '"]';
    else if (a.getAttribute('data-action')) sel = a.tagName.toLowerCase() + '[data-action="' + a.getAttribute('data-action') + '"]';
    if (!sel) return null;
    var all = viewRoot.querySelectorAll(sel);
    var idx = Array.prototype.indexOf.call(all, a);
    var info = { sel: sel, idx: idx < 0 ? 0 : idx };
    try { info.s = a.selectionStart; info.e = a.selectionEnd; } catch (e) {}
    return info;
  }
  function restoreFocus(info) {
    if (!info) return;
    var el = viewRoot.querySelectorAll(info.sel)[info.idx];
    if (!el) return;
    try { el.focus({ preventScroll: true }); if (info.s != null && el.setSelectionRange) el.setSelectionRange(info.s, info.e); } catch (e) {}
  }

  // UI.render({force}) : re-render current view. Without force, skipped (deferred until blur) while the user is typing in a
  // text field of the view, unless the view sets rerenderWhileFocused. Scroll position and focus are preserved.
  api.render = function (opts) {
    opts = opts || {};
    if (!cur.name) return;
    var v = cur.view;
    if (!opts.force && v && !v.rerenderWhileFocused && isTyping()) { pendingRender = true; return; }
    pendingRender = false;
    alignWeek();
    var sx = window.scrollX, sy = window.scrollY, fi = opts.routeChange ? null : focusInfo();
    try {
      if (!v) {
        viewRoot.innerHTML = '<div class="empty-state"><h2>Page not found</h2><p>There is no page called \u201C' + esc(cur.name) + '\u201D.</p><a class="btn btn-primary" href="#planner">Go to the planner</a></div>';
      } else v.render(viewRoot, cur.params);
    } catch (e) {
      console.error(e);
      viewRoot.innerHTML = '<div class="empty-state"><h2>Something went wrong</h2><p>' + esc(e && e.message || e) + '</p></div>';
    }
    if (opts.routeChange) { window.scrollTo(0, 0); try { viewRoot.focus({ preventScroll: true }); } catch (e) {} }
    else { window.scrollTo(sx, sy); restoreFocus(fi); }
  };
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    Promise.resolve().then(function () { renderQueued = false; api.render(); });
  }

  // ---------------------------------------------------------------- tests view
  api.register('tests', {
    title: 'Self-tests',
    render: function (root) {
      var res = TESTS.run(), failed = res.filter(function (r) { return !r.pass; });
      root.innerHTML =
        '<div class="view-header"><h1>Self-tests</h1><div class="actions"><button type="button" class="btn btn-secondary" data-action="rerun">Run again</button></div></div>' +
        '<p class="test-summary ' + (failed.length ? 'is-fail' : 'is-pass') + '" id="test-summary">' + (res.length - failed.length) + ' / ' + res.length + ' tests passed' + (failed.length ? ' \u2014 ' + failed.length + ' failed' : '') + '</p>' +
        '<ul class="test-list">' + res.map(function (r) {
          return '<li class="' + (r.pass ? 'test-pass' : 'test-fail') + '">' + esc(r.name) + (r.pass ? '' : '<div class="test-detail">' + esc(r.error) + '</div>') + '</li>';
        }).join('') + '</ul>';
      api.on(root, 'click', { rerun: function () { api.render({ force: true }); } });
    }
  });

  // ---------------------------------------------------------------- init (called by boot.js)
  api.init = function () {
    viewRoot = $('#view');
    applyTheme();
    updateBanners();
    var tb = $('#theme-toggle'); if (tb) tb.addEventListener('click', cycleTheme);
    STORE.subscribe(function (s, info) {
      updateBanners();
      if (info && info.type === 'storage') return;
      applyTheme();
      scheduleRender();
    });
    viewRoot.addEventListener('focusout', function () {
      if (!pendingRender) return;
      setTimeout(function () { if (pendingRender && !isTyping()) api.render(); }, 250);
    });
    window.addEventListener('hashchange', api.route);
    alignWeek();
    api.route();
  };

  return api;
})();
