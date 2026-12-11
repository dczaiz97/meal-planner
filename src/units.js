/* ===== UNITS ===== */
const UNITS = (function () {
  var TABLE = CONSTANTS.UNITS;
  var ALIASES = CONSTANTS.UNIT_ALIASES;
  var UNCOUNTED = CONSTANTS.UNCOUNTED_UNITS;
  var CUP_ML = TABLE.cup.toBase;
  var hasOwn = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  function clean(u) {
    if (u == null) return '';
    return String(u).toLowerCase().trim().replace(/\.$/, '').replace(/\s+/g, ' ');
  }
  function stripPlural(c) {
    if (/ies$/.test(c) && c.length > 4) return c.slice(0, -3) + 'y';
    if (/(ch|sh|x|ss)es$/.test(c)) return c.slice(0, -2);
    if (/ss$/.test(c)) return c;
    if (/s$/.test(c) && c.length > 2) return c.slice(0, -1);
    return c;
  }
  function known(c) { return hasOwn(TABLE, c) || UNCOUNTED.indexOf(c) >= 0; }

  // canonical unit string: 'g','kg','oz','lb','ml','l','tsp','tbsp','cup','fl oz', '' (piece),
  // 'pinch'/'dash'/'to taste'/'as needed' (uncounted) or a custom count label ('clove', 'bunch', ...)
  function normalize(u) {
    var c = clean(u);
    if (hasOwn(ALIASES, c)) return ALIASES[c];
    if (known(c)) return c;
    var s = stripPlural(c);
    if (hasOwn(ALIASES, s)) return ALIASES[s];
    if (known(s)) return s;
    return s;
  }

  // -> {unit, family: 'mass'|'volume'|'count'|'special', toBase, uncounted, label}
  function info(u) {
    var c = normalize(u);
    if (hasOwn(TABLE, c)) return { unit: c, family: TABLE[c].family, toBase: TABLE[c].toBase, uncounted: false, label: c };
    if (UNCOUNTED.indexOf(c) >= 0) return { unit: c, family: 'special', toBase: 1, uncounted: true, label: c };
    return { unit: c, family: 'count', toBase: 1, uncounted: false, label: c };
  }

  // qty in unit -> {qty, family, label}; label: 'g' | 'ml' | count label ('' = pieces)
  function toBase(qty, unit) {
    var i = info(unit);
    var label = i.family === 'mass' ? 'g' : i.family === 'volume' ? 'ml' : i.unit;
    return { qty: qty * i.toBase, family: i.family, label: label };
  }

  // convert within a family; null when families differ / uncounted / different count labels
  function convert(qty, fromUnit, toUnit) {
    var a = info(fromUnit), b = info(toUnit);
    if (a.family !== b.family || a.family === 'special') return null;
    if (a.family === 'count' && a.unit !== b.unit) return null;
    return qty * a.toBase / b.toBase;
  }

  function ceilTo(x, step) {
    var v = Math.ceil(x / step - 1e-6) * step;
    return Math.round(v * 1e6) / 1e6;
  }

  // Display normalization. Always rounds UP so the list never under-buys.
  // baseQty is in g / ml / count. Returns {qty, unit}.
  function normalizeDisplay(baseQty, family, label, system) {
    var imperial = system === 'imperial';
    var r;
    if (family === 'mass') {
      if (imperial) {
        var oz = baseQty / TABLE.oz.toBase;
        if (oz >= 1 - 1e-6) {
          r = ceilTo(oz, 0.5);
          if (r >= 16) return { qty: ceilTo(baseQty / TABLE.lb.toBase, 0.25), unit: 'lb' };
          return { qty: r, unit: 'oz' };
        }
      }
      r = baseQty > 100 ? ceilTo(baseQty, 5) : ceilTo(baseQty, 1);
      if (r >= 1000) return { qty: ceilTo(baseQty / 1000, 0.1), unit: 'kg' };
      return { qty: r, unit: 'g' };
    }
    if (family === 'volume') {
      if (imperial) {
        var cups = baseQty / CUP_ML;
        if (cups >= 0.25 - 1e-6) return { qty: ceilTo(cups, 0.25), unit: 'cup' };
        var tbsp = baseQty / TABLE.tbsp.toBase;
        if (tbsp >= 1 - 1e-6) return { qty: ceilTo(tbsp, 0.25), unit: 'tbsp' };
        return { qty: ceilTo(baseQty / TABLE.tsp.toBase, 0.25), unit: 'tsp' };
      }
      r = baseQty > 100 ? ceilTo(baseQty, 5) : ceilTo(baseQty, 1);
      if (r >= 1000) return { qty: ceilTo(baseQty / 1000, 0.1), unit: 'l' };
      return { qty: r, unit: 'ml' };
    }
    return { qty: ceilTo(baseQty, 1), unit: label || '' };
  }

  var ABBR = { g: 1, kg: 1, oz: 1, lb: 1, ml: 1, l: 1, tsp: 1, tbsp: 1, 'fl oz': 1 };
  function pluralize(unit, qty) {
    if (!unit || qty == null || qty <= 1 + 1e-9) return unit;
    if (hasOwn(ABBR, unit) || UNCOUNTED.indexOf(unit) >= 0) return unit;
    if (/(s|x|ch|sh)$/.test(unit)) return unit + 'es';
    if (/[^aeiou]y$/.test(unit)) return unit.slice(0, -1) + 'ies';
    return unit + 's';
  }

  // "1 1/2 cups", "3 cloves", "2" (pieces), "" (null qty)
  function formatAmount(qty, unit, opts) {
    if (qty == null || typeof qty !== 'number' || !isFinite(qty)) return '';
    var u = normalize(unit);
    var n = UTIL.formatQty(qty, opts);
    var us = pluralize(u, qty);
    return us ? n + ' ' + us : n;
  }

  var UNIT_OPTIONS = [
    { value: '', label: '(count)' },
    { value: 'g', label: 'g' }, { value: 'kg', label: 'kg' }, { value: 'oz', label: 'oz' }, { value: 'lb', label: 'lb' },
    { value: 'ml', label: 'ml' }, { value: 'l', label: 'l' },
    { value: 'tsp', label: 'tsp' }, { value: 'tbsp', label: 'tbsp' }, { value: 'cup', label: 'cup' },
    { value: 'clove', label: 'clove' }, { value: 'slice', label: 'slice' }, { value: 'can', label: 'can' },
    { value: 'bunch', label: 'bunch' }, { value: 'sprig', label: 'sprig' }, { value: 'stalk', label: 'stalk' },
    { value: 'pinch', label: 'pinch (uncounted)' }, { value: 'to taste', label: 'to taste (uncounted)' }
  ];

  return {
    normalize: normalize, info: info, toBase: toBase, convert: convert,
    normalizeDisplay: normalizeDisplay, formatAmount: formatAmount, pluralize: pluralize,
    isUncounted: function (u) { return info(u).uncounted; },
    UNIT_OPTIONS: UNIT_OPTIONS, CUP_ML: CUP_ML
  };
})();
