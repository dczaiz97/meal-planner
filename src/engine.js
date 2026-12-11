/* ===== ENGINE ===== */
const ENGINE = (function () {
  var C = CONSTANTS;
  var EPS = 1e-4;
  var AISLE_IDX = {};
  C.AISLES.forEach(function (a, i) { AISLE_IDX[a.id] = i; });
  var AISLE_NAME = {};
  C.AISLES.forEach(function (a) { AISLE_NAME[a.id] = a.name; });

  function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }

  // ---------- defaults / migration / validation ----------
  function defaultState(opts) {
    opts = opts || {};
    return {
      schemaVersion: C.SCHEMA_VERSION,
      settings: UTIL.clone(C.DEFAULT_SETTINGS),
      ingredients: SEED.catalogMap(),
      recipes: opts.empty ? {} : SEED.recipeMap(),
      plan: {},
      pantry: {},
      grocery: {},
      aisleOverrides: {}
    };
  }

  var MIGRATIONS = {
    // v0 (no schemaVersion) -> v1
    0: function (s) { s.schemaVersion = 1; return s; }
  };

  function migrate(state) {
    if (!isObj(state)) return defaultState();
    var s = UTIL.clone(state);
    var v = (typeof s.schemaVersion === 'number' && isFinite(s.schemaVersion)) ? Math.floor(s.schemaVersion) : 0;
    if (v < 0) v = 0;
    while (v < C.SCHEMA_VERSION) {
      var fn = MIGRATIONS[v];
      if (fn) s = fn(s);
      v++;
    }
    // newer-than-known versions are left as-is (validateImport rejects them)
    if (!(s.schemaVersion > C.SCHEMA_VERSION)) s.schemaVersion = C.SCHEMA_VERSION;
    var st = isObj(s.settings) ? s.settings : {};
    s.settings = {
      weekStart: st.weekStart === 'sun' ? 'sun' : 'mon',
      unitSystem: st.unitSystem === 'imperial' ? 'imperial' : 'metric',
      defaultServings: isNum(st.defaultServings) && st.defaultServings > 0 ? st.defaultServings : C.DEFAULT_SETTINGS.defaultServings,
      theme: (st.theme === 'light' || st.theme === 'dark') ? st.theme : 'auto'
    };
    if (!isObj(s.ingredients) || !Object.keys(s.ingredients).length) s.ingredients = SEED.catalogMap();
    ['recipes', 'plan', 'pantry', 'grocery', 'aisleOverrides'].forEach(function (k) { if (!isObj(s[k])) s[k] = {}; });
    Object.keys(s.plan).forEach(function (d) {
      if (!isObj(s.plan[d])) { s.plan[d] = {}; }
      C.MEAL_TYPES.forEach(function (m) {
        if (!Array.isArray(s.plan[d][m])) s.plan[d][m] = [];
        // optional `cooked` marker on entries: kept only when well-formed (older data has none)
        s.plan[d][m].forEach(function (e) {
          if (!isObj(e) || e.cooked === undefined) return;
          var c = sanitizeCooked(e.cooked);
          if (c) e.cooked = c; else delete e.cooked;
        });
      });
    });
    Object.keys(s.grocery).forEach(function (w) {
      var g = s.grocery[w];
      if (!isObj(g)) g = s.grocery[w] = {};
      if (!isObj(g.have)) g.have = {};
      if (!isObj(g.bought)) g.bought = {};
      if (!Array.isArray(g.manual)) g.manual = [];
      // bought[key] is true (legacy) or {qty} (base-unit quantity at tick time); anything else is normalised
      Object.keys(g.bought).forEach(function (k) {
        var v = g.bought[k];
        if (v === true) return;
        if (isObj(v) && isNum(v.qty) && v.qty >= 0) g.bought[k] = { qty: v.qty };
        else if (v) g.bought[k] = true;
        else delete g.bought[k];
      });
    });
    return s;
  }

  // -> {ok, errors[], warnings[], state|null}
  function validateImport(obj) {
    var errors = [], warnings = [];
    function bad() { return { ok: false, errors: errors, warnings: warnings, state: null }; }
    if (!isObj(obj)) { errors.push('File does not contain a JSON object.'); return bad(); }
    if (obj.schemaVersion !== undefined) {
      if (!isNum(obj.schemaVersion)) errors.push('schemaVersion must be a number.');
      else if (obj.schemaVersion > C.SCHEMA_VERSION) errors.push('Data is from a newer version of the app (schema ' + obj.schemaVersion + ').');
    }
    if (obj.settings !== undefined && !isObj(obj.settings)) errors.push('settings must be an object.');
    ['ingredients', 'recipes', 'plan', 'pantry', 'grocery', 'aisleOverrides'].forEach(function (k) {
      if (obj[k] !== undefined && !isObj(obj[k])) errors.push(k + ' must be an object.');
    });
    if (!obj.recipes && !obj.plan && !obj.ingredients) errors.push('No recipes, plan or ingredients found; this does not look like a Meal Planner backup.');
    if (errors.length) return bad();

    var ing = obj.ingredients || {};
    Object.keys(ing).forEach(function (id) {
      var c = ing[id];
      if (!isObj(c)) { errors.push('ingredients.' + id + ' must be an object.'); return; }
      if (typeof c.name !== 'string' || !c.name.trim()) errors.push('ingredients.' + id + ' needs a name.');
      if (c.aisle !== undefined && typeof c.aisle !== 'string') errors.push('ingredients.' + id + '.aisle must be a string.');
      if (c.family !== undefined && C.FAMILIES.indexOf(c.family) < 0) errors.push('ingredients.' + id + '.family is invalid.');
      if (c.aliases !== undefined && !Array.isArray(c.aliases)) errors.push('ingredients.' + id + '.aliases must be an array.');
    });
    var rec = obj.recipes || {};
    Object.keys(rec).forEach(function (id) {
      var r = rec[id], p = 'recipes.' + id;
      if (!isObj(r)) { errors.push(p + ' must be an object.'); return; }
      if (typeof r.name !== 'string' || !r.name.trim()) errors.push(p + ' needs a name.');
      if (!isNum(r.servings) || r.servings <= 0) errors.push(p + '.servings must be a positive number.');
      if (!Array.isArray(r.ingredients)) { errors.push(p + '.ingredients must be an array.'); return; }
      if (r.steps !== undefined && !Array.isArray(r.steps)) errors.push(p + '.steps must be an array.');
      if (r.tags !== undefined && !Array.isArray(r.tags)) errors.push(p + '.tags must be an array.');
      r.ingredients.forEach(function (ri, i) {
        if (!isObj(ri) || typeof ri.ingredientId !== 'string') { errors.push(p + '.ingredients[' + i + '] needs an ingredientId.'); return; }
        if (ri.qty !== null && ri.qty !== undefined && !(isNum(ri.qty) && ri.qty >= 0)) errors.push(p + '.ingredients[' + i + '].qty must be a number or null.');
        if (ri.unit !== undefined && ri.unit !== null && typeof ri.unit !== 'string') errors.push(p + '.ingredients[' + i + '].unit must be a string.');
        if (!ing[ri.ingredientId] && Object.keys(ing).length) warnings.push(p + ' uses unknown ingredient "' + ri.ingredientId + '".');
      });
    });
    var plan = obj.plan || {};
    Object.keys(plan).forEach(function (d) {
      if (!UTIL.isValidISO(d)) { errors.push('plan key "' + d + '" is not a valid date.'); return; }
      if (!isObj(plan[d])) { errors.push('plan.' + d + ' must be an object.'); return; }
      C.MEAL_TYPES.forEach(function (m) {
        var arr = plan[d][m];
        if (arr === undefined) return;
        if (!Array.isArray(arr)) { errors.push('plan.' + d + '.' + m + ' must be an array.'); return; }
        arr.forEach(function (e, i) {
          if (!isObj(e) || typeof e.recipeId !== 'string') errors.push('plan.' + d + '.' + m + '[' + i + '] needs a recipeId.');
          else if (!rec[e.recipeId]) warnings.push('plan.' + d + '.' + m + '[' + i + '] references missing recipe "' + e.recipeId + '".');
          if (isObj(e) && e.cooked !== undefined && !sanitizeCooked(e.cooked)) warnings.push('plan.' + d + '.' + m + '[' + i + '].cooked is not valid and was ignored.');
        });
      });
    });
    var pantry = obj.pantry || {};
    Object.keys(pantry).forEach(function (id) {
      if (!isObj(pantry[id])) errors.push('pantry.' + id + ' must be an object.');
    });
    var gro = obj.grocery || {};
    Object.keys(gro).forEach(function (w) {
      if (!isObj(gro[w])) errors.push('grocery.' + w + ' must be an object.');
      else {
        if (gro[w].manual !== undefined && !Array.isArray(gro[w].manual)) errors.push('grocery.' + w + '.manual must be an array.');
        if (gro[w].bought !== undefined && !isObj(gro[w].bought)) errors.push('grocery.' + w + '.bought must be an object.');
        if (gro[w].have !== undefined && !isObj(gro[w].have)) errors.push('grocery.' + w + '.have must be an object.');
      }
    });
    if (errors.length) return bad();

    var s = migrate(obj);
    // drop plan entries that point at missing recipes
    Object.keys(s.plan).forEach(function (d) {
      C.MEAL_TYPES.forEach(function (m) {
        s.plan[d][m] = s.plan[d][m].filter(function (e) { return !!s.recipes[e.recipeId]; });
      });
    });
    return { ok: true, errors: [], warnings: warnings, state: s };
  }

  // ---------- recipe scaling ----------
  function factorFor(servings, recipe) {
    var rs = Number(recipe.servings);
    var s = Number(servings);
    if (!(rs > 0)) return 1;
    if (!(s > 0)) s = rs;
    return s / rs;
  }
  function scaleRecipe(recipe, servings) {
    var f = factorFor(servings, recipe);
    var out = UTIL.clone(recipe);
    out.servings = (Number(servings) > 0) ? Number(servings) : recipe.servings;
    out.factor = f;
    out.ingredients = (recipe.ingredients || []).map(function (ri) {
      var o = UTIL.clone(ri);
      o.qty = (ri.qty == null || !isNum(ri.qty)) ? null : ri.qty * f;
      return o;
    });
    return out;
  }

  // ---------- conversions via catalog ----------
  function toGrams(cat, qty, fam, label) {
    var cv = (cat && cat.conversions) || {};
    if (fam === 'mass') return qty;
    if (fam === 'volume') return cv.cupToGrams > 0 ? qty / UNITS.CUP_ML * cv.cupToGrams : null;
    if (fam === 'count' && label === '') return cv.pieceToGrams > 0 ? qty * cv.pieceToGrams : null;
    return null;
  }
  function fromGrams(cat, g, fam, label) {
    var cv = (cat && cat.conversions) || {};
    if (fam === 'mass') return g;
    if (fam === 'volume') return cv.cupToGrams > 0 ? g / cv.cupToGrams * UNITS.CUP_ML : null;
    if (fam === 'count' && label === '') return cv.pieceToGrams > 0 ? g / cv.pieceToGrams : null;
    return null;
  }
  function convertBase(cat, qty, f, fl, t, tl) {
    if (f === t && (f !== 'count' || fl === tl)) return qty;
    var g = toGrams(cat, qty, f, fl);
    if (g == null) return null;
    return fromGrams(cat, g, t, tl);
  }

  // ---------- grocery list ----------
  function resolveAisle(state, id, cat) {
    var ov = state.aisleOverrides && state.aisleOverrides[id];
    var a = ov || (cat && cat.aisle) || 'other';
    return AISLE_IDX.hasOwnProperty(a) ? a : 'other';
  }
  function listKeyFor(state, date) {
    var ws = (state && state.settings && state.settings.weekStart) || 'mon';
    return UTIL.weekStart(date, ws);
  }
  function srcSort(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    var ma = C.MEAL_TYPES.indexOf(a.meal), mb = C.MEAL_TYPES.indexOf(b.meal);
    return ma - mb;
  }
  function baseKey(fam, label) { return fam === 'mass' ? 'g' : fam === 'volume' ? 'ml' : (label === '' ? 'piece' : label); }

  function collect(state, start, end) {
    var items = [];
    var plan = state.plan || {};
    var recipes = state.recipes || {};
    Object.keys(plan).filter(function (d) { return d >= start && d <= end && UTIL.isValidISO(d); }).sort().forEach(function (date) {
      var day = plan[date] || {};
      C.MEAL_TYPES.forEach(function (meal) {
        (day[meal] || []).forEach(function (e) {
          var recipe = e && recipes[e.recipeId];
          if (!recipe) return;
          if (e.cooked) return;   // cooked meals already came out of the pantry; counting them again would double count
          var f = factorFor(e.servings, recipe);
          (recipe.ingredients || []).forEach(function (ri) {
            if (!ri || !ri.ingredientId) return;
            var q = (ri.qty == null || !isNum(Number(ri.qty))) ? null : Number(ri.qty) * f;
          if (q !== null && q <= 0) return;   // "0 g" is not something to buy
            items.push({ ingredientId: ri.ingredientId, qty: q, unit: ri.unit, date: date, meal: meal, recipeId: e.recipeId, recipeName: recipe.name });
          });
        });
      });
    });
    return items;
  }

  function buildGroceryList(state, rangeStart, rangeEnd, opts) {
    opts = opts || {};
    state = state || {};
    var settings = state.settings || {};
    var system = settings.unitSystem === 'imperial' ? 'imperial' : 'metric';
    var catalog = state.ingredients || {};
    var listKey = opts.listKey || listKeyFor(state, rangeStart);
    var flags = (listKey && state.grocery && state.grocery[listKey]) || {};
    var haveFlags = flags.have || {}, boughtFlags = flags.bought || {};
    var pantry = state.pantry || {};

    // 1-4: collect + bucket per ingredient
    var items = collect(state, rangeStart, rangeEnd);
    var order = [], byIng = {};
    items.forEach(function (it) {
      var rec = byIng[it.ingredientId];
      if (!rec) { rec = byIng[it.ingredientId] = { buckets: {}, uncounted: [] }; order.push(it.ingredientId); }
      var inf = UNITS.info(it.unit);
      var src = { recipeId: it.recipeId, recipeName: it.recipeName, date: it.date, meal: it.meal };
      if (it.qty == null || inf.uncounted) {
        src.qty = it.qty; src.unit = inf.unit;
        src.text = (it.qty != null ? UNITS.formatAmount(it.qty, inf.unit) : (inf.uncounted ? inf.unit : 'as needed'));
        rec.uncounted.push(src);
        return;
      }
      src.qty = it.qty; src.unit = inf.unit; src.text = UNITS.formatAmount(it.qty, inf.unit);
      var b = UNITS.toBase(it.qty, it.unit);
      var bk = b.family === 'count' ? 'count:' + b.label : b.family;
      var bucket = rec.buckets[bk];
      if (!bucket) bucket = rec.buckets[bk] = { family: b.family, label: b.label, qty: 0, sources: [] };
      bucket.qty += b.qty;
      bucket.sources.push(src);
    });

    var lines = [];
    function mkLine(o) {
      var inflag = o.key;
      var st = 'buy', reason = null;
      if (o.pantryHave) { st = 'have'; reason = 'pantry'; }
      else if (haveFlags[inflag]) { st = 'have'; reason = 'list'; }
      else if (boughtFlags[inflag]) {
        st = 'bought';
        var bf = boughtFlags[inflag];
        if (isObj(bf) && isNum(bf.qty) && o.baseQty != null) {
          var cur = o.baseQty, was = bf.qty;
          if (o.baseFam === 'count') { cur = Math.ceil(cur - EPS); was = Math.ceil(was - EPS); }
          if (cur > was + EPS) {
            st = 'buy';
            var ex = UNITS.normalizeDisplay(cur - was, o.baseFam, o.baseLabel, system);
            var bt = UNITS.normalizeDisplay(was, o.baseFam, o.baseLabel, system);
            o.note = 'Need ' + UNITS.formatAmount(ex.qty, ex.unit) + ' more (bought ' + UNITS.formatAmount(bt.qty, bt.unit) + ')';
          }
        }
      }
      if (o.fullyCovered && st === 'buy') { st = 'have'; reason = 'pantry'; o.note = null; }
      o.state = st; o.haveReason = reason; if (!o.note) o.note = null;
      lines.push(o);
    }

    order.forEach(function (id) {
      var rec = byIng[id];
      var cat = catalog[id] || null;
      var name = cat ? cat.name : id;
      var aisle = resolveAisle(state, id, cat);
      var buckets = rec.buckets;

      // 5: cross-family merge only with catalog conversion; target is mass
      if (buckets.mass) {
        var cv = (cat && cat.conversions) || {};
        Object.keys(buckets).forEach(function (k) {
          if (k === 'mass') return;
          var bk = buckets[k];
          var g = toGrams(cat, bk.qty, bk.family, bk.label);
          if (g != null) {
            buckets.mass.qty += g;
            buckets.mass.sources = buckets.mass.sources.concat(bk.sources);
            delete buckets.mass.conv;
            delete buckets[k];
          }
        });
      }

      // pantry
      var p = pantry[id];
      var pantryHave = false, pRem = null;
      if (p && p.have !== false) {
        var pq = (p.qty == null || p.qty === '') ? null : Number(p.qty);
        if (pq == null || !isFinite(pq)) pantryHave = true;
        else {
          var pi = UNITS.info(p.unit);
          if (!pi.uncounted) { var pb = UNITS.toBase(pq, p.unit); pRem = { family: pb.family, label: pb.label, qty: pb.qty }; }
        }
      }

      var keys = Object.keys(buckets).sort(function (a, b) {
        var o = { mass: 0, volume: 1 };
        var oa = a in o ? o[a] : 2, ob = b in o ? o[b] : 2;
        return oa !== ob ? oa - ob : (a < b ? -1 : a > b ? 1 : 0);
      });
      var firstIdx = lines.length;
      keys.forEach(function (k) {
        var b = buckets[k];
        b.sources.sort(srcSort);
        var need = b.qty, used = 0;
        if (pRem && pRem.qty > 0) {
          var conv = convertBase(cat, pRem.qty, pRem.family, pRem.label, b.family, b.label);
          if (conv != null && conv > 0) {
            used = Math.min(need, conv);
            pRem.qty = pRem.qty * (conv - used) / conv;
          }
        }
        var remaining = need - used;
        var covered = used > 0 && remaining <= EPS;
        var full = UNITS.normalizeDisplay(need, b.family, b.label, system);
        var shown = covered || used <= 0 ? full : UNITS.normalizeDisplay(remaining, b.family, b.label, system);
        mkLine({
          key: id + '|' + baseKey(b.family, b.label),
          ingredientId: id, name: name,
          qty: shown.qty, unit: shown.unit, text: UNITS.formatAmount(shown.qty, shown.unit),
          neededQty: full.qty, neededUnit: full.unit, neededText: UNITS.formatAmount(full.qty, full.unit),
          partial: used > 0 && !covered,
          baseQty: covered || used <= 0 ? need : remaining, baseFam: b.family, baseLabel: b.label,
          uncounted: false, manual: false, aisle: aisle, sources: b.sources,
          pantryHave: pantryHave, fullyCovered: covered
        });
      });

      if (rec.uncounted.length) {
        rec.uncounted.sort(srcSort);
        if (lines.length > firstIdx) {
          lines[firstIdx].sources = lines[firstIdx].sources.concat(rec.uncounted).sort(srcSort);
        } else {
          mkLine({
            key: id + '|uncounted', ingredientId: id, name: name, qty: null, unit: '', text: '',
            neededQty: null, neededUnit: '', neededText: '', partial: false,
            uncounted: true, manual: false, aisle: aisle, sources: rec.uncounted,
            pantryHave: pantryHave, fullyCovered: false
          });
        }
      }
    });

    // 10: manual items
    var manual = (flags.manual || []);
    manual.forEach(function (m) {
      if (!m || !m.name) return;
      var q = typeof m.qty === 'string' ? UTIL.parseQty(m.qty) : (isNum(m.qty) ? m.qty : null);
      var unit = q == null ? '' : UNITS.normalize(m.unit);
      var aisle = AISLE_IDX.hasOwnProperty(m.aisle) ? m.aisle : 'other';
      mkLine({
        key: 'manual:' + m.id, ingredientId: null, name: String(m.name),
        qty: q, unit: unit, text: q == null ? '' : UNITS.formatAmount(q, unit),
        neededQty: q, neededUnit: unit, neededText: q == null ? '' : UNITS.formatAmount(q, unit),
        partial: false, uncounted: q == null, manual: true, aisle: aisle, sources: [],
        manualId: m.id, pantryHave: false, fullyCovered: false
      });
    });

    lines.forEach(function (l) { delete l.pantryHave; delete l.fullyCovered; delete l.baseFam; delete l.baseLabel; if (l.baseQty === undefined) l.baseQty = null; });
    return sortLines(lines);
  }

  function nameCmp(a, b) {
    var x = a.toLowerCase(), y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  }
  function sortLines(lines) {
    return lines.slice().sort(function (a, b) {
      var ia = AISLE_IDX.hasOwnProperty(a.aisle) ? AISLE_IDX[a.aisle] : 999;
      var ib = AISLE_IDX.hasOwnProperty(b.aisle) ? AISLE_IDX[b.aisle] : 999;
      if (ia !== ib) return ia - ib;
      return nameCmp(a.name, b.name) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
    });
  }

  // -> [{aisle, name, lines}] in store-walk order; empty aisles omitted
  function groupByAisle(lines) {
    var map = {}, out = [];
    sortLines(lines || []).forEach(function (l) {
      var a = AISLE_IDX.hasOwnProperty(l.aisle) ? l.aisle : 'other';
      if (!map[a]) { map[a] = { aisle: a, name: AISLE_NAME[a], lines: [] }; out.push(map[a]); }
      map[a].lines.push(l);
    });
    return out;
  }

  function counts(lines) {
    var c = { buy: 0, bought: 0, have: 0, total: 0 };
    (lines || []).forEach(function (l) { c[l.state] = (c[l.state] || 0) + 1; c.total++; });
    return c;
  }

  function toText(lines, opts) {
    opts = opts || {};
    var out = [];
    if (opts.title) out.push(opts.title, '');
    groupByAisle(lines).forEach(function (g) {
      var rows = g.lines.filter(function (l) { return opts.includeHave || l.state !== 'have'; });
      if (!rows.length) return;
      out.push(g.name.toUpperCase());
      rows.forEach(function (l) {
        var label = (l.text ? l.text + ' ' : '') + l.name + (l.uncounted && !l.manual ? ' (as needed)' : '');
        var box = l.state === 'bought' ? '[x] ' : l.state === 'have' ? '(have) ' : '[ ] ';
        out.push(box + label);
      });
      out.push('');
    });
    while (out.length && out[out.length - 1] === '') out.pop();
    return out.join('\n');
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  // decimals, not fractions: spreadsheets read '1/2' as a date
  function csvQty(q) { return String(Math.round(q * 1000) / 1000); }
  function toCSV(lines) {
    var rows = [['Aisle', 'Item', 'Quantity', 'Unit', 'Status']];
    groupByAisle(lines).forEach(function (g) {
      g.lines.forEach(function (l) {
        rows.push([g.name, l.name, l.qty == null ? '' : csvQty(l.qty), l.unit, l.state]);
      });
    });
    return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n');
  }

  // Re-key state.grocery for a new weekStart setting (pure; returns a new grocery object).
  // Each key is mapped with the same mid-week anchor the UI uses when the setting changes (key + 3 days, aligned),
  // so the flags stay on the week the user is looking at. Collisions merge: have/bought unions, manual items by id.
  function rekeyGrocery(grocery, newWeekStart) {
    var out = {};
    var keys = Object.keys(grocery || {}).sort();
    keys.forEach(function (k) {
      var g = grocery[k];
      var nk = UTIL.isValidISO(k) ? UTIL.weekStart(UTIL.addDays(k, 3), newWeekStart) : k;
      var src = UTIL.clone(isObj(g) ? g : {});
      var cur = out[nk];
      if (!cur) { out[nk] = src; return; }
      cur.have = Object.assign({}, src.have || {}, cur.have || {});
      var b = Object.assign({}, cur.bought || {});
      Object.keys(src.bought || {}).forEach(function (bk) { if (!(bk in b) || (b[bk] === true && isObj(src.bought[bk]))) b[bk] = src.bought[bk]; });
      cur.bought = b;
      var seen = {}, man = [];
      (cur.manual || []).concat(src.manual || []).forEach(function (m) { if (m && m.id !== undefined && seen[m.id]) return; if (m && m.id !== undefined) seen[m.id] = 1; man.push(m); });
      cur.manual = man;
    });
    return out;
  }

  // ---------- confirm purchase: grocery line -> pantry ----------
  // The base-unit quantity a grocery line represents, derived from its stable key suffix:
  // 'id|g' mass, 'id|ml' volume, 'id|piece' count '', 'id|uncounted' (no qty), 'id|<label>' count label.
  // qty is line.baseQty = the amount LEFT TO BUY after pantry subtraction (not neededQty, which would double count
  // a pantry quantity that already covers part of the need). null qty = uncounted / no quantity.
  function purchaseFromLine(line) {
    var key = String(line && line.key || ''), i = key.lastIndexOf('|');
    var suf = i < 0 ? '' : key.slice(i + 1);
    var q = line && isNum(line.baseQty) ? line.baseQty : null;
    if (suf === 'uncounted' || q === null) return { qty: null, family: null, label: '' };
    if (suf === 'g') return { qty: q, family: 'mass', label: 'g' };
    if (suf === 'ml') return { qty: q, family: 'volume', label: 'ml' };
    if (suf === 'piece') return { qty: q, family: 'count', label: '' };
    return { qty: q, family: 'count', label: suf };
  }

  // Pure. Merge a purchase into one pantry entry. existing = pantry[id] | undefined; purchase from purchaseFromLine;
  // cat = catalog entry (for cupToGrams / pieceToGrams conversions, same as the list's pantry subtraction);
  // system = 'metric'|'imperial' (display unit for NEW entries).
  // -> {status, entry, added, reason}
  //   'added'        entry = existing qty + purchase, kept in the existing unit (converted within the family)
  //   'created'      no usable existing quantity: new entry with the purchase in a display unit (exact, not rounded up)
  //   'uncounted'    nothing to measure and no entry yet: {have:true} (means "always in stock"; ONLY for this case)
  //   'kept'         existing {have:true} with no qty already means always in stock: entry unchanged
  //   'incompatible' existing quantity cannot be converted to the purchase's family: nothing changes (reason set)
  //   'hasqty'       uncounted purchase but the entry already has a quantity: nothing changes (never erase a quantity)
  // Counts are bought in whole pieces, so a count purchase is rounded up to an integer.
  function mergePantryPurchase(existing, purchase, cat, system) {
    var ex = isObj(existing) && existing.have !== false ? existing : null;
    var exQty = ex && ex.qty != null && ex.qty !== '' && isFinite(Number(ex.qty)) ? Number(ex.qty) : null;
    var exInfo = exQty !== null ? UNITS.info(ex.unit) : null;
    if (exInfo && exInfo.uncounted) { exQty = null; exInfo = null; }
    var r6 = function (x) { return Math.round(x * 1e6) / 1e6; };

    if (!purchase || purchase.qty == null || !(purchase.qty >= 0)) {
      if (exQty !== null) return { status: 'hasqty', entry: ex, added: null, reason: 'The pantry already holds an amount of this item; edit it on the Pantry page.' };
      if (ex) return { status: 'kept', entry: { have: true }, added: null, reason: null };
      return { status: 'uncounted', entry: { have: true }, added: null, reason: null };
    }
    var q = purchase.family === 'count' ? Math.ceil(purchase.qty - EPS) : purchase.qty;  // count: whole pieces
    if (q < 0) q = 0;
    var disp = UNITS.normalizeDisplay(q, purchase.family, purchase.label, system === 'imperial' ? 'imperial' : 'metric');
    var added = { qty: disp.qty, unit: disp.unit, text: UNITS.formatAmount(disp.qty, disp.unit) };
    // Record what the list told the user to buy (the rounded-up display amount), so pantry numbers stay tidy (355 ml, not 354.882)
    // and always cover the need. Counts are already whole pieces.
    if (purchase.family !== 'count') q = UNITS.toBase(disp.qty, disp.unit).qty;

    if (exQty === null) {
      var u = disp.unit, f = UNITS.info(u).toBase;
      return { status: 'created', entry: { have: true, qty: r6(q / f), unit: u }, added: added, reason: null };
    }
    var eb = UNITS.toBase(exQty, ex.unit);
    var conv = convertBase(cat, q, purchase.family, purchase.label, eb.family, eb.label);
    if (conv == null) {
      return { status: 'incompatible', entry: ex, added: added,
        reason: 'The pantry tracks this item in ' + (exInfo.unit || 'pieces') + ', which cannot be converted from ' + added.text + '. Change the pantry unit or amount, then try again.' };
    }
    return { status: 'added', entry: { have: true, qty: r6((eb.qty + conv) / exInfo.toBase), unit: exInfo.unit }, added: added, reason: null };
  }

  // ---------- mark as cooked: pantry deduction ----------
  // Entry field: entry.cooked = { at: ISO, deducted: [{ingredientId, qty, unit}], skipped: [{ingredientId, reason}] }.
  // deducted.qty is what was ACTUALLY taken (after clamping), expressed in the pantry entry's unit at that time, so restoreCook is exact.
  var COOK_REASONS = ['not-in-pantry', 'uncounted', 'incompatible', 'empty', 'always-in-stock'];

  function r6(x) { return Math.round(x * 1e6) / 1e6; }

  // Well-formed copy of an entry's `cooked` value, or null (not cooked / unusable).
  function sanitizeCooked(c) {
    if (!isObj(c) || typeof c.at !== 'string' || !isFinite(Date.parse(c.at))) return null;
    var out = { at: c.at, deducted: [], skipped: [] };
    (Array.isArray(c.deducted) ? c.deducted : []).forEach(function (d) {
      if (isObj(d) && typeof d.ingredientId === 'string' && d.ingredientId && isNum(d.qty) && d.qty >= 0 && typeof d.unit === 'string') {
        out.deducted.push({ ingredientId: d.ingredientId, qty: d.qty, unit: d.unit });
      }
    });
    (Array.isArray(c.skipped) ? c.skipped : []).forEach(function (k) {
      if (isObj(k) && typeof k.ingredientId === 'string' && k.ingredientId && COOK_REASONS.indexOf(k.reason) >= 0) {
        out.skipped.push({ ingredientId: k.ingredientId, reason: k.reason });
      }
    });
    return out;
  }

  // Deductions round UP like grocery quantities (mass/volume to 1 base unit, or 5 above 100; counts to whole pieces) so
  // pantry numbers stay tidy (355 ml, not 354.88); the caller never takes more than the pantry holds.
  function roundTake(x, fam) {
    if (fam === 'count') return Math.ceil(x - EPS);
    var step = x > 100 ? 5 : 1;
    return Math.ceil(x / step - 1e-6) * step;
  }

  // Pure. What would marking `entry` as cooked take from the pantry?
  // -> {ok, reason, deducted:[{ingredientId, qty, unit}], skipped:[{ingredientId, reason}],
  //     after:{ingredientId: pantryEntry|null (null = remove)}, summary:{deducted, skipped, alwaysInStock, reasons:{reason:n}}}
  // Each recipe line is scaled by entry.servings / recipe.servings (same factor as the grocery list). Only pantry entries WITH a
  // quantity change; units convert within the family and via catalog pieceToGrams/cupToGrams exactly like the grocery engine.
  // Never below zero (an entry that reaches 0 is removed). {have:true} without qty ("always in stock") is never touched.
  function cookDeductions(state, entry) {
    var out = { ok: false, reason: null, deducted: [], skipped: [], after: {}, summary: { deducted: 0, skipped: 0, alwaysInStock: 0, reasons: {} } };
    var recipe = entry && state && state.recipes && state.recipes[entry.recipeId];
    if (!recipe) { out.reason = 'missing-recipe'; return out; }
    out.ok = true;
    var f = factorFor(entry.servings, recipe);
    var pantry = state.pantry || {}, catalog = state.ingredients || {};
    var work = {}, order = [], seen = {};
    function skip(id, reason) {
      var k = id + '|' + reason;
      if (seen[k]) return;
      seen[k] = true;
      out.skipped.push({ ingredientId: id, reason: reason });
      if (reason === 'always-in-stock') out.summary.alwaysInStock++;
      else { out.summary.skipped++; out.summary.reasons[reason] = (out.summary.reasons[reason] || 0) + 1; }
    }
    (recipe.ingredients || []).forEach(function (ri) {
      if (!ri || !ri.ingredientId) return;
      var id = ri.ingredientId;
      var q = (ri.qty == null || !isNum(Number(ri.qty))) ? null : Number(ri.qty) * f;
      if (q !== null && q <= 0) return;
      var p = pantry[id];
      if (!isObj(p) || p.have === false) { skip(id, 'not-in-pantry'); return; }
      var pq = (p.qty == null || p.qty === '') ? null : Number(p.qty);
      if (pq === null || !isFinite(pq) || UNITS.info(p.unit).uncounted) { skip(id, 'always-in-stock'); return; }
      var inf = UNITS.info(ri.unit);
      if (q === null || inf.uncounted) { skip(id, 'uncounted'); return; }
      var w = work[id];
      if (!w) {
        var pi = UNITS.info(p.unit), pb = UNITS.toBase(pq, p.unit);
        w = work[id] = { unit: pi.unit, rawUnit: p.unit || '', toBase: pi.toBase, family: pb.family, label: pb.label, left: pb.qty, take: 0 };
        order.push(id);
      }
      var nb = UNITS.toBase(q, ri.unit);
      var conv = convertBase(catalog[id], nb.qty, nb.family, nb.label, w.family, w.label);
      if (conv == null) { skip(id, 'incompatible'); return; }
      if (w.left <= 1e-9) { skip(id, 'empty'); return; }
      var t = Math.min(roundTake(conv, w.family), w.left);
      w.left -= t; w.take += t;
    });
    order.forEach(function (id) {
      var w = work[id];
      if (w.take <= 0) return;
      out.deducted.push({ ingredientId: id, qty: r6(w.take / w.toBase), unit: w.unit });
      out.after[id] = w.left <= 1e-9 ? null : { have: true, qty: r6(w.left / w.toBase), unit: w.rawUnit };
    });
    out.summary.deducted = out.deducted.length;
    return out;
  }

  // Pure. Apply the deductions: -> {ok, reason, pantry (new object), cooked ({at, deducted, skipped}), summary}.
  function applyCook(state, entry, nowISO) {
    var d = cookDeductions(state, entry);
    if (!d.ok) return { ok: false, reason: d.reason };
    var pantry = UTIL.clone(state.pantry || {});
    Object.keys(d.after).forEach(function (id) { if (d.after[id] === null) delete pantry[id]; else pantry[id] = d.after[id]; });
    return { ok: true, reason: null, pantry: pantry, summary: d.summary,
      cooked: { at: nowISO || new Date().toISOString(), deducted: d.deducted, skipped: d.skipped } };
  }

  // Pure. Put exactly the recorded deductions back: -> {ok, reason, pantry (new object), restored:[ingredientId], unrestored:[{ingredientId, reason}]}.
  // Existing entry with a quantity: added in ITS unit (converted); missing/removed entry: recreated in the recorded unit.
  // An entry that is now "always in stock" (no qty) or cannot be converted is left alone and reported.
  function restoreCook(state, entry) {
    var c = entry && sanitizeCooked(entry.cooked);
    if (!c) return { ok: false, reason: 'not-cooked' };
    var pantry = UTIL.clone(state.pantry || {}), catalog = state.ingredients || {};
    var restored = [], unrestored = [];
    c.deducted.forEach(function (d) {
      var id = d.ingredientId, ex = pantry[id];
      if (!isObj(ex) || ex.have === false) { pantry[id] = { have: true, qty: r6(d.qty), unit: d.unit }; restored.push(id); return; }
      var exQty = (ex.qty == null || ex.qty === '') ? null : Number(ex.qty);
      var exInfo = UNITS.info(ex.unit);
      if (exQty === null || !isFinite(exQty) || exInfo.uncounted) { unrestored.push({ ingredientId: id, reason: 'always-in-stock' }); return; }
      var eb = UNITS.toBase(exQty, ex.unit), db = UNITS.toBase(d.qty, d.unit);
      var conv = convertBase(catalog[id], db.qty, db.family, db.label, eb.family, eb.label);
      if (conv == null) { unrestored.push({ ingredientId: id, reason: 'incompatible' }); return; }
      pantry[id] = { have: true, qty: r6((eb.qty + conv) / exInfo.toBase), unit: ex.unit || '' };
      restored.push(id);
    });
    return { ok: true, reason: null, pantry: pantry, restored: restored, unrestored: unrestored };
  }

  // A copy of a plan entry for copyDay/copyWeek: identity, recipe and servings only. The cooked state is never copied (the copy has not been cooked).
  function copyEntry(e, newId) { return { id: newId, recipeId: e.recipeId, servings: e.servings }; }

  // Number of cooked planned meals (recipe still present) between two dates inclusive; the grocery list leaves these out.
  function cookedCount(state, start, end) {
    var n = 0, plan = (state && state.plan) || {}, recipes = (state && state.recipes) || {};
    Object.keys(plan).forEach(function (d) {
      if (d < start || d > end || !UTIL.isValidISO(d)) return;
      C.MEAL_TYPES.forEach(function (m) {
        ((plan[d] && plan[d][m]) || []).forEach(function (e) { if (e && e.cooked && recipes[e.recipeId]) n++; });
      });
    });
    return n;
  }

  // ---------- pantry coverage (read-only visibility while planning) ----------
  // Pure. How much of ONE recipe, at `servings` (default: the recipe's own), does the pantry already hold?
  // Scaling and rounding follow the grocery engine (factor = servings / recipe.servings; amounts shown rounded UP in the
  // user's unit system; lines with qty <= 0 skipped; duplicate lines of one ingredient merge; non-mass buckets merge into
  // mass only through catalog pieceToGrams/cupToGrams; pantry units convert with the same convertBase).
  // The recipe is checked IN ISOLATION: stock that other planned meals will also use is NOT subtracted.
  // -> { items:[{ingredientId, name, needQty, needUnit, needText, status, haveText?, shortText?, note?}],
  //      counts:{total, have, partial, always, missing, unknown, inPantry}, summary }
  // status: 'have' (pantry covers it, or an uncounted line whose ingredient is in the pantry), 'partial' (some, shortText = still short),
  //         'always' (pantry entry without quantity = always in stock), 'missing' (not in pantry, or none of it usable),
  //         'unknown' (no measurable amount and not in pantry, or the pantry unit cannot be compared). inPantry = have + always.
  function pantryCoverage(state, recipe, servings) {
    var res = { items: [], counts: { total: 0, have: 0, partial: 0, always: 0, missing: 0, unknown: 0, inPantry: 0 }, summary: '' };
    state = state || {};
    var lines = (recipe && Array.isArray(recipe.ingredients)) ? recipe.ingredients : [];
    var system = (state.settings && state.settings.unitSystem === 'imperial') ? 'imperial' : 'metric';
    var catalog = state.ingredients || {}, pantry = state.pantry || {};
    var f = recipe ? factorFor(servings, recipe) : 1;
    var order = [], byIng = {};
    lines.forEach(function (ri) {
      if (!ri || !ri.ingredientId) return;
      var q = (ri.qty == null || !isNum(Number(ri.qty))) ? null : Number(ri.qty) * f;
      if (q !== null && q <= 0) return;
      var rec = byIng[ri.ingredientId];
      if (!rec) { rec = byIng[ri.ingredientId] = { buckets: {}, uncounted: null }; order.push(ri.ingredientId); }
      var inf = UNITS.info(ri.unit);
      if (q == null || inf.uncounted) {
        if (rec.uncounted === null) rec.uncounted = q != null ? UNITS.formatAmount(q, inf.unit) : (inf.uncounted ? inf.unit : 'as needed');
        return;
      }
      var b = UNITS.toBase(q, ri.unit);
      var bk = b.family === 'count' ? 'count:' + b.label : b.family;
      var bucket = rec.buckets[bk] || (rec.buckets[bk] = { family: b.family, label: b.label, qty: 0 });
      bucket.qty += b.qty;
    });

    order.forEach(function (id) {
      var rec = byIng[id], cat = catalog[id] || null, buckets = rec.buckets;
      if (buckets.mass) {
        Object.keys(buckets).forEach(function (k) {
          if (k === 'mass') return;
          var g = toGrams(cat, buckets[k].qty, buckets[k].family, buckets[k].label);
          if (g != null) { buckets.mass.qty += g; delete buckets[k]; }
        });
      }
      var keys = Object.keys(buckets).sort(function (a, b) {
        var o = { mass: 0, volume: 1 };
        var oa = a in o ? o[a] : 2, ob = b in o ? o[b] : 2;
        return oa !== ob ? oa - ob : (a < b ? -1 : a > b ? 1 : 0);
      });
      var fulls = keys.map(function (k) { return UNITS.normalizeDisplay(buckets[k].qty, buckets[k].family, buckets[k].label, system); });
      var fullTexts = fulls.map(function (x) { return UNITS.formatAmount(x.qty, x.unit); });
      var item = {
        ingredientId: id, name: cat ? cat.name : id,
        needQty: fulls.length ? fulls[0].qty : null, needUnit: fulls.length ? fulls[0].unit : '',
        needText: fulls.length ? fullTexts.join(' + ') : (rec.uncounted || 'as needed'), status: 'unknown'
      };
      var p = pantry[id];
      if (!isObj(p) || p.have === false) {
        if (keys.length) { item.status = 'missing'; item.shortText = item.needText; }
        else { item.status = 'unknown'; item.note = 'No measurable amount; not in pantry'; }
      } else {
        var pq = (p.qty == null || p.qty === '') ? null : Number(p.qty);
        var pi = (pq !== null && isFinite(pq)) ? UNITS.info(p.unit) : null;
        if (pq === null || !isFinite(pq)) { item.status = 'always'; item.haveText = 'always in stock'; }
        else if (pi.uncounted) { item.status = 'unknown'; item.note = 'Pantry amount (' + pi.unit + ') cannot be compared'; }
        else {
          item.haveText = UNITS.formatAmount(pq, pi.unit) || String(pq);
          if (!keys.length) { item.status = 'have'; item.note = 'In pantry; no amount to check'; }
          else {
            var pb = UNITS.toBase(pq, p.unit);
            var pRem = { family: pb.family, label: pb.label, qty: Math.max(0, pb.qty) };
            var anyUsed = false, allCovered = true, anyCompat = false, incompat = false, shorts = [];
            keys.forEach(function (k, i) {
              var b = buckets[k], need = b.qty, used = 0;
              var conv = convertBase(cat, pRem.qty, pRem.family, pRem.label, b.family, b.label);
              if (conv == null) { incompat = true; allCovered = false; shorts.push(fullTexts[i]); return; }
              anyCompat = true;
              if (conv > 0) { used = Math.min(need, conv); pRem.qty = pRem.qty * (conv - used) / conv; }
              var remaining = need - used;
              if (used > 0) anyUsed = true;
              if (used > 0 && remaining <= EPS) return;
              allCovered = false;
              var sh = used <= 0 ? fulls[i] : UNITS.normalizeDisplay(remaining, b.family, b.label, system);
              shorts.push(UNITS.formatAmount(sh.qty, sh.unit));
            });
            if (allCovered) item.status = 'have';
            else if (anyUsed) { item.status = 'partial'; item.shortText = shorts.join(' + '); if (incompat) item.note = 'Some amounts use units that cannot be compared'; }
            else if (anyCompat) { item.status = 'missing'; item.shortText = item.needText; if (pq <= 0) item.note = 'Pantry has none left'; }
            else { item.status = 'unknown'; item.note = 'Pantry unit (' + (pi.unit || 'pieces') + ') cannot be compared with this recipe\'s unit'; }
          }
        }
      }
      res.items.push(item);
      res.counts[item.status]++;
    });
    var c = res.counts;
    c.total = res.items.length; c.inPantry = c.have + c.always;
    if (!c.total) res.summary = 'No ingredients to check';
    else {
      var parts = [c.inPantry + ' of ' + c.total + ' in pantry'];
      if (c.partial) parts.push(c.partial + ' partly');
      if (c.missing) parts.push(c.missing + ' not in pantry');
      if (c.unknown) parts.push(c.unknown + ' can\'t check');
      res.summary = parts.join(' · ');
    }
    return res;
  }

  return {
    pantryCoverage: pantryCoverage,
    cookDeductions: cookDeductions, applyCook: applyCook, restoreCook: restoreCook, cookedCount: cookedCount,
    sanitizeCooked: sanitizeCooked, copyEntry: copyEntry, COOK_REASONS: COOK_REASONS,
    purchaseFromLine: purchaseFromLine, mergePantryPurchase: mergePantryPurchase,
    rekeyGrocery: rekeyGrocery,
    defaultState: defaultState, migrate: migrate, validateImport: validateImport,
    scaleRecipe: scaleRecipe, buildGroceryList: buildGroceryList, listKeyFor: listKeyFor,
    groupByAisle: groupByAisle, counts: counts, toText: toText, toCSV: toCSV,
    resolveAisle: resolveAisle, convertBase: convertBase
  };
})();
