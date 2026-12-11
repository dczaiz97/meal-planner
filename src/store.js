/* ===== STORE ===== */
const STORE = (function () {
  'use strict';
  var KEY = CONSTANTS.STORAGE_KEY;
  var CORRUPT_KEY = KEY + '.corrupt';
  var state = null;
  var listeners = [];
  var saveTimer = null;
  var dirty = false;
  var snapshot = null; // JSON string of state before last destructive mutation

  var api = {
    storageOk: true,   // false => in-memory mode (storage unavailable or full)
    corrupt: false,    // true => stored data was unreadable; raw text in STORE.rawCorrupt; saving paused until reset/import
    rawCorrupt: null,
    firstRun: false,
    lastSnapshot: null // alias of undo availability (boolean-ish: non-null when undo() possible)
  };

  function storage() { try { return window.localStorage; } catch (e) { return null; } }

  // ---------- load / save ----------
  function load() {
    var ls = storage(), raw = null;
    if (ls) {
      try { raw = ls.getItem(KEY); } catch (e) { api.storageOk = false; }
    } else { api.storageOk = false; }
    if (raw == null) {
      api.firstRun = api.storageOk;
      state = ENGINE.defaultState();
      if (api.storageOk) { dirty = true; flush(); }
      return;
    }
    var parsed = null, bad = false;
    try { parsed = JSON.parse(raw); } catch (e) { bad = true; }
    if (!bad && (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed) ||
        (typeof parsed.schemaVersion === 'number' && parsed.schemaVersion > CONSTANTS.SCHEMA_VERSION))) bad = true;
    if (bad) {
      api.corrupt = true;
      api.rawCorrupt = raw;
      try { ls.setItem(CORRUPT_KEY, raw); } catch (e) { /* ignore */ }
      state = ENGINE.defaultState();
      return;
    }
    try {
      // stored data must pass the same structural checks as an import; otherwise views could crash on wrong-typed fields
      var vi = ENGINE.validateImport(parsed);
      if (!vi.ok) throw new Error('invalid stored data: ' + vi.errors.slice(0, 3).join(' '));
      state = vi.state;
    }
    catch (e) { api.corrupt = true; api.rawCorrupt = raw; try { ls.setItem(CORRUPT_KEY, raw); } catch (e2) {} state = ENGINE.defaultState(); }
  }

  function flush() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (!dirty) return true;
    if (api.corrupt) return false; // never overwrite unreadable data until user resolves
    var ls = storage(), ok = false;
    if (ls) {
      try { ls.setItem(KEY, JSON.stringify(state)); ok = true; } catch (e) { ok = false; }
    }
    dirty = false;
    if (ok !== api.storageOk) { api.storageOk = ok; notify({ type: 'storage' }); }
    return ok;
  }
  function scheduleSave() {
    dirty = true;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 200);
  }

  function notify(info) {
    listeners.slice().forEach(function (fn) {
      try { fn(state, info || { type: 'change' }); } catch (e) { if (window.console) console.error(e); }
    });
  }

  // Run a mutation on the live state, then notify + save. opts.snapshot => remember state for undo().
  function mutate(fn, opts) {
    if (opts && opts.snapshot) { snapshot = JSON.stringify(state); api.lastSnapshot = snapshot; }
    var r = fn(state);
    scheduleSave();
    notify({ type: 'change' });
    return r;
  }

  function replaceState(next, snap) {
    if (snap) { snapshot = JSON.stringify(state); api.lastSnapshot = snapshot; }
    state = next;
    scheduleSave();
    notify({ type: 'replace' });
  }

  // ---------- helpers ----------
  function dayOf(date) {
    var d = state.plan[date];
    if (!d) d = state.plan[date] = { breakfast: [], lunch: [], dinner: [] };
    CONSTANTS.MEAL_TYPES.forEach(function (m) { if (!Array.isArray(d[m])) d[m] = []; });
    return d;
  }
  function tidyDay(date) {
    var d = state.plan[date];
    if (d && CONSTANTS.MEAL_TYPES.every(function (m) { return !d[m] || !d[m].length; })) delete state.plan[date];
  }
  function findEntry(entryId) {
    var dates = Object.keys(state.plan);
    for (var i = 0; i < dates.length; i++) {
      for (var j = 0; j < CONSTANTS.MEAL_TYPES.length; j++) {
        var m = CONSTANTS.MEAL_TYPES[j], arr = state.plan[dates[i]][m] || [];
        for (var k = 0; k < arr.length; k++) if (arr[k].id === entryId) return { date: dates[i], meal: m, index: k, entry: arr[k] };
      }
    }
    return null;
  }
  function validMeal(m) { return CONSTANTS.MEAL_TYPES.indexOf(m) >= 0; }
  function posNum(n, fallback) { n = Number(n); return isFinite(n) && n > 0 ? n : fallback; }
  function groceryOf(weekStart) {
    var g = state.grocery[weekStart];
    if (!g) g = state.grocery[weekStart] = { have: {}, bought: {}, manual: [] };
    if (!g.have) g.have = {}; if (!g.bought) g.bought = {}; if (!Array.isArray(g.manual)) g.manual = [];
    return g;
  }

  // ---------- public API ----------
  api.get = function () { return state; };
  api.subscribe = function (fn) {
    listeners.push(fn);
    return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
  };
  api.flush = flush;

  api.undo = function () {
    if (!snapshot) return false;
    var prev = JSON.parse(snapshot);
    snapshot = null; api.lastSnapshot = null;
    state = ENGINE.migrate(prev);
    scheduleSave();
    notify({ type: 'replace' });
    return true;
  };
  api.canUndo = function () { return !!snapshot; };

  api.updateSettings = function (patch) {
    var pw = patch && patch.weekStart;
    var rekey = (pw === 'mon' || pw === 'sun') && pw !== state.settings.weekStart;
    return mutate(function (s) {
      var p = patch || {};
      if (p.weekStart === 'mon' || p.weekStart === 'sun') {
        // grocery flags/manual items are keyed by week start: move them to the new week-start-aligned keys (undo-able)
        if (p.weekStart !== s.settings.weekStart) s.grocery = ENGINE.rekeyGrocery(s.grocery, p.weekStart);
        s.settings.weekStart = p.weekStart;
      }
      if (p.unitSystem === 'metric' || p.unitSystem === 'imperial') s.settings.unitSystem = p.unitSystem;
      if (p.theme === 'light' || p.theme === 'dark' || p.theme === 'auto') s.settings.theme = p.theme;
      if (p.defaultServings !== undefined) s.settings.defaultServings = posNum(p.defaultServings, s.settings.defaultServings);
      return s.settings;
    }, rekey ? { snapshot: true } : undefined);
  };

  // ----- recipes -----
  api.getRecipe = function (id) { return state.recipes[id] || null; };
  api.upsertRecipe = function (recipe) {
    return mutate(function (s) {
      var r = UTIL.clone(recipe);
      if (!r.id) r.id = UTIL.uid('r');
      r.name = String(r.name || '').trim() || 'Untitled recipe';
      r.description = r.description || '';
      r.servings = posNum(r.servings, s.settings.defaultServings);
      r.tags = Array.isArray(r.tags) ? r.tags : [];
      r.steps = Array.isArray(r.steps) ? r.steps : [];
      r.ingredients = Array.isArray(r.ingredients) ? r.ingredients : [];
      r.updatedAt = Date.now();
      s.recipes[r.id] = r;
      return r.id;
    });
  };
  api.countPlannedMeals = function (recipeId) {
    var n = 0;
    Object.keys(state.plan).forEach(function (d) {
      CONSTANTS.MEAL_TYPES.forEach(function (m) {
        (state.plan[d][m] || []).forEach(function (e) { if (e.recipeId === recipeId) n++; });
      });
    });
    return n;
  };
  // Returns {deleted:bool, removedMeals:n}. If the recipe is planned and removePlanned is falsy, nothing is deleted.
  api.deleteRecipe = function (id, opts) {
    var planned = api.countPlannedMeals(id);
    if (!state.recipes[id]) return { deleted: false, removedMeals: 0 };
    if (planned && !(opts && opts.removePlanned)) return { deleted: false, removedMeals: 0, planned: planned };
    return mutate(function (s) {
      delete s.recipes[id];
      Object.keys(s.plan).forEach(function (d) {
        CONSTANTS.MEAL_TYPES.forEach(function (m) { s.plan[d][m] = (s.plan[d][m] || []).filter(function (e) { return e.recipeId !== id; }); });
        tidyDay(d);
      });
      return { deleted: true, removedMeals: planned };
    }, { snapshot: true });
  };
  api.duplicateRecipe = function (id) {
    var src = state.recipes[id];
    if (!src) return null;
    var copy = UTIL.clone(src);
    copy.id = UTIL.uid('r');
    copy.name = src.name + ' (copy)';
    return api.upsertRecipe(copy);
  };

  // ----- catalog -----
  // Adds a catalog ingredient (or returns the existing id if the name/alias already resolves). -> ingredientId
  api.addIngredient = function (spec) {
    var name = String(spec && spec.name || '').trim();
    if (!name) return null;
    var existing = UTIL.resolveIngredient(state.ingredients, name);
    if (existing) return existing;
    return mutate(function (s) {
      var base = UTIL.slug(name) || 'item', id = base, n = 2;
      while (s.ingredients[id]) id = base + '-' + (n++);
      var fam = (spec.family === 'mass' || spec.family === 'volume' || spec.family === 'count') ? spec.family : 'count';
      var aisle = CONSTANTS.AISLES.some(function (a) { return a.id === spec.aisle; }) ? spec.aisle : 'other';
      s.ingredients[id] = { id: id, name: name, aliases: Array.isArray(spec.aliases) ? spec.aliases : [], aisle: aisle, family: fam };
      return id;
    });
  };
  api.setAisleOverride = function (ingredientId, aisleId) {
    return mutate(function (s) {
      if (!aisleId) delete s.aisleOverrides[ingredientId];
      else if (CONSTANTS.AISLES.some(function (a) { return a.id === aisleId; })) s.aisleOverrides[ingredientId] = aisleId;
    });
  };
  api.ingredientName = function (id) { var i = state.ingredients[id]; return i ? i.name : id; };

  // ----- plan -----
  // -> entryId (or null if invalid)
  api.addMeal = function (date, meal, recipeId, servings) {
    if (!UTIL.isValidISO(date) || !validMeal(meal) || !state.recipes[recipeId]) return null;
    return mutate(function (s) {
      var id = UTIL.uid('e');
      var sv = posNum(servings, s.recipes[recipeId].servings || s.settings.defaultServings);
      dayOf(date)[meal].push({ id: id, recipeId: recipeId, servings: sv });
      return id;
    });
  };
  api.moveMeal = function (entryId, toDate, toMeal) {
    var f = findEntry(entryId);
    if (!f || !UTIL.isValidISO(toDate) || !validMeal(toMeal)) return false;
    if (f.date === toDate && f.meal === toMeal) return true;
    return mutate(function (s) {
      s.plan[f.date][f.meal].splice(f.index, 1);
      dayOf(toDate)[toMeal].push(f.entry);
      tidyDay(f.date);
      return true;
    });
  };
  api.removeMeal = function (entryId) {
    var f = findEntry(entryId);
    if (!f) return false;
    return mutate(function (s) { s.plan[f.date][f.meal].splice(f.index, 1); tidyDay(f.date); return true; }, { snapshot: true });
  };
  api.setMealServings = function (entryId, servings) {
    var f = findEntry(entryId), n = Number(servings);
    if (!f || !isFinite(n) || n <= 0) return false;
    if (f.entry.cooked) return false;   // the pantry deduction was based on the old servings: unmark first
    return mutate(function () { f.entry.servings = n; return true; });
  };
  // Mark a planned meal as cooked: deduct its scaled ingredients from the pantry (ENGINE.applyCook) and record entry.cooked,
  // as ONE undo-able mutation. -> {ok, reason?, summary:{deducted, skipped, alwaysInStock, reasons}, deducted[], skipped[]}
  // reason: 'not-found' | 'missing-recipe' | 'already-cooked'
  api.markCooked = function (entryId) {
    var f = findEntry(entryId);
    if (!f) return { ok: false, reason: 'not-found' };
    if (f.entry.cooked) return { ok: false, reason: 'already-cooked' };
    var r = ENGINE.applyCook(state, f.entry, new Date().toISOString());
    if (!r.ok) return { ok: false, reason: r.reason };
    mutate(function (s) { s.pantry = r.pantry; f.entry.cooked = r.cooked; }, { snapshot: true });
    return { ok: true, summary: r.summary, deducted: r.cooked.deducted, skipped: r.cooked.skipped };
  };
  // Undo marking: put the recorded amounts back into the pantry and clear entry.cooked (one undo-able mutation).
  // -> {ok, reason?, restored:[ingredientId], unrestored:[{ingredientId, reason}]}
  api.unmarkCooked = function (entryId) {
    var f = findEntry(entryId);
    if (!f) return { ok: false, reason: 'not-found' };
    if (!f.entry.cooked) return { ok: false, reason: 'not-cooked' };
    var r = ENGINE.restoreCook(state, f.entry);
    if (!r.ok) { mutate(function () { delete f.entry.cooked; }, { snapshot: true }); return { ok: true, restored: [], unrestored: [] }; }
    mutate(function (s) { s.pantry = r.pantry; delete f.entry.cooked; }, { snapshot: true });
    return { ok: true, restored: r.restored, unrestored: r.unrestored };
  };
  api.findMeal = function (entryId) { var f = findEntry(entryId); return f ? { date: f.date, meal: f.meal, entry: f.entry } : null; };
  function copyEntries(s, from, to, replace) {
    var src = s.plan[from], n = 0;
    if (!src) { if (replace && s.plan[to]) { CONSTANTS.MEAL_TYPES.forEach(function (m) { s.plan[to][m] = []; }); tidyDay(to); } return 0; }
    var dst = dayOf(to);
    CONSTANTS.MEAL_TYPES.forEach(function (m) {
      if (replace) dst[m] = [];
      (src[m] || []).forEach(function (e) {
        if (!s.recipes[e.recipeId]) return;
        dst[m].push(ENGINE.copyEntry(e, UTIL.uid('e'))); n++;   // copies are not cooked
      });
    });
    tidyDay(to);
    return n;
  }
  // Appends copies of from's meals to `to` (opts.replace:true clears target first). -> number of meals copied
  api.copyDay = function (from, to, opts) {
    if (!UTIL.isValidISO(from) || !UTIL.isValidISO(to) || from === to) return 0;
    return mutate(function (s) { return copyEntries(s, from, to, opts && opts.replace); }, { snapshot: true });
  };
  api.copyWeek = function (fromWeekStart, toWeekStart, opts) {
    if (!UTIL.isValidISO(fromWeekStart) || !UTIL.isValidISO(toWeekStart) || fromWeekStart === toWeekStart) return 0;
    return mutate(function (s) {
      var n = 0;
      for (var i = 0; i < 7; i++) n += copyEntries(s, UTIL.addDays(fromWeekStart, i), UTIL.addDays(toWeekStart, i), opts && opts.replace);
      return n;
    }, { snapshot: true });
  };

  // ----- pantry -----
  // data: {have:true, qty?, unit?} or null to remove
  api.setPantry = function (ingredientId, data) {
    return mutate(function (s) {
      if (!data) { delete s.pantry[ingredientId]; return; }
      var p = { have: true };
      if (data.qty != null && data.qty !== '' && isFinite(Number(data.qty)) && Number(data.qty) >= 0) { p.qty = Number(data.qty); p.unit = data.unit || ''; }
      s.pantry[ingredientId] = p;
    }, data ? undefined : { snapshot: true });
  };

  // ----- grocery flags / manual items -----
  // For 'bought', optional qty = base-unit quantity to buy at tick time (line.baseQty); stored as {qty}, else legacy true.
  api.setGroceryFlag = function (weekStart, kind, key, value, qty) {
    if (kind !== 'have' && kind !== 'bought') return false;
    return mutate(function (s) {
      var g = groceryOf(weekStart);
      if (value) g[kind][key] = (kind === 'bought' && typeof qty === 'number' && isFinite(qty) && qty >= 0) ? { qty: qty } : true;
      else delete g[kind][key];
      return true;
    });
  };
  // Confirm purchase: move "Marked as have" (haveReason 'list') lines into the pantry as ONE undo-able mutation.
  // For each eligible line: add its to-buy quantity (line.baseQty) to the pantry (ENGINE.mergePantryPurchase) and delete the
  // list-level have + bought flags so it is not counted twice. Lines that cannot be merged are skipped untouched (flag kept).
  // opts: {rangeStart, rangeEnd} when the list shows a custom range (default: the 7 days from weekStart).
  // -> {confirmed:[{key,name,status,added,total}], skipped:[{key,name,reason}]}. No snapshot/notify when nothing changed.
  api.confirmPurchase = function (weekStart, lineKeys, opts) {
    var res = { confirmed: [], skipped: [] };
    if (!UTIL.isValidISO(weekStart) || !Array.isArray(lineKeys) || !lineKeys.length) return res;
    var o = opts || {};
    var rs = UTIL.isValidISO(o.rangeStart) ? o.rangeStart : weekStart;
    var re = UTIL.isValidISO(o.rangeEnd) && o.rangeEnd >= rs ? o.rangeEnd : UTIL.addDays(rs, 6);
    var lines = ENGINE.buildGroceryList(state, rs, re, { listKey: weekStart });
    var byKey = {}; lines.forEach(function (l) { byKey[l.key] = l; });
    var system = state.settings.unitSystem;
    var next = {}, seen = {};   // next: ingredientId -> new pantry entry (applied sequentially so two lines of one ingredient stack)
    lineKeys.forEach(function (key) {
      if (seen[key]) return; seen[key] = true;
      var l = byKey[key];
      if (!l || l.manual || !l.ingredientId || l.haveReason !== 'list') {
        res.skipped.push({ key: key, name: l ? l.name : key, reason: l && l.manual ? 'Manual items have no ingredient to add to the pantry.' : 'This item is not marked as have.' });
        return;
      }
      var cur = next[l.ingredientId] || state.pantry[l.ingredientId];
      var m = ENGINE.mergePantryPurchase(cur, ENGINE.purchaseFromLine(l), state.ingredients[l.ingredientId], system);
      if (m.status === 'incompatible' || m.status === 'hasqty') { res.skipped.push({ key: key, name: l.name, reason: m.reason }); return; }
      next[l.ingredientId] = m.entry;
      res.confirmed.push({ key: key, name: l.name, status: m.status, added: m.added ? m.added.text : '',
        total: m.entry.qty != null ? UNITS.formatAmount(m.entry.qty, m.entry.unit) : '' });
    });
    if (!res.confirmed.length) return res;
    mutate(function (s) {
      Object.keys(next).forEach(function (id) { s.pantry[id] = next[id]; });
      var g = groceryOf(weekStart);
      res.confirmed.forEach(function (c) { delete g.have[c.key]; delete g.bought[c.key]; });
    }, { snapshot: true });
    return res;
  };
  // item: {name, qty?, unit?, aisle} -> id
  api.addManualItem = function (weekStart, item) {
    var name = String(item && item.name || '').trim();
    if (!name) return null;
    return mutate(function (s) {
      var id = UTIL.uid('m');
      var m = { id: id, name: name, aisle: CONSTANTS.AISLES.some(function (a) { return a.id === item.aisle; }) ? item.aisle : 'other' };
      if (item.qty != null && item.qty !== '') m.qty = item.qty;
      if (item.unit) m.unit = item.unit;
      groceryOf(weekStart).manual.push(m);
      return id;
    });
  };
  api.removeManualItem = function (weekStart, id) {
    return mutate(function (s) {
      var g = groceryOf(weekStart), n = g.manual.length;
      g.manual = g.manual.filter(function (m) { return m.id !== id; });
      return g.manual.length < n;
    }, { snapshot: true });
  };

  // ----- backup -----
  api.exportJSON = function () { return JSON.stringify(state, null, 2); };
  api.exportFilename = function () { return 'meal-planner-' + UTIL.todayISO() + '.json'; };
  // -> {ok, errors[], warnings[]}; on success replaces all data (undo-able)
  api.importJSON = function (text) {
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, errors: ['File is not valid JSON.'], warnings: [] }; }
    var v = ENGINE.validateImport(obj);
    if (!v.ok) return { ok: false, errors: v.errors, warnings: v.warnings };
    api.corrupt = false; api.rawCorrupt = null;
    replaceState(v.state, true);
    return { ok: true, errors: [], warnings: v.warnings };
  };
  // Replace everything with the seeded default state (undo-able). opts.empty => no sample recipes.
  api.resetAll = function (opts) {
    api.corrupt = false; api.rawCorrupt = null;
    var ls = storage(); try { if (ls) ls.removeItem(CORRUPT_KEY); } catch (e) {}
    replaceState(ENGINE.defaultState(opts), true);
  };

  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });

  load();
  return api;
})();
