/* ===== UTIL ===== */
const UTIL = (function () {
  var DAY_MS = 86400000;

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // ---- dates (ISO 'YYYY-MM-DD', computed in UTC so DST never matters) ----
  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s == null ? '' : s));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = Date.UTC(y, mo - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function formatISO(dt) {
    return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
  }
  function isValidISO(s) { return parseISO(s) !== null; }
  function todayISO() {
    var n = new Date();
    return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate());
  }
  function addDays(iso, n) {
    var dt = parseISO(iso);
    if (!dt) return null;
    return formatISO(new Date(dt.getTime() + n * DAY_MS));
  }
  function diffDays(a, b) { // b - a
    var da = parseISO(a), db = parseISO(b);
    if (!da || !db) return NaN;
    return Math.round((db.getTime() - da.getTime()) / DAY_MS);
  }
  function weekStart(iso, start) {
    var dt = parseISO(iso);
    if (!dt) return null;
    var dow = dt.getUTCDay(); // 0 = Sunday
    var off = start === 'sun' ? dow : (dow + 6) % 7;
    return addDays(iso, -off);
  }
  function range(startIso, endIso) {
    var out = [];
    if (!parseISO(startIso) || !parseISO(endIso)) return out;
    var n = diffDays(startIso, endIso);
    for (var i = 0; i <= n; i++) out.push(addDays(startIso, i));
    return out;
  }
  function weekdayIndex(iso) { var d = parseISO(iso); return d ? d.getUTCDay() : null; }

  // ---- quantities ----
  var UNI_FRAC = {
    '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4',
    '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6',
    '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅐': '1/7', '⅑': '1/9', '⅒': '1/10'
  };
  var UNI_RE = /[½⅓⅔¼¾⅕-⅞⅐-⅒]/g;

  function parseQty(input) {
    if (typeof input === 'number') return isFinite(input) && input >= 0 ? input : null;
    if (input == null) return null;
    var s = String(input).trim();
    if (!s) return null;
    s = s.replace(UNI_RE, function (c) { return ' ' + UNI_FRAC[c]; }).replace(/\s+/g, ' ').trim();
    var m;
    if ((m = /^(\d+) (\d+)\/(\d+)$/.exec(s))) {
      if (+m[3] === 0) return null;
      return +m[1] + (+m[2]) / (+m[3]);
    }
    if ((m = /^(\d+)\/(\d+)$/.exec(s))) {
      if (+m[2] === 0) return null;
      return (+m[1]) / (+m[2]);
    }
    if (/^\d+(\.\d+)?$/.test(s) || /^\.\d+$/.test(s)) return parseFloat(s);
    if (/^\d+,\d{1,2}$/.test(s)) return parseFloat(s.replace(',', '.'));
    return null;
  }

  var DENOMS = [2, 3, 4, 6, 8];
  var UNI_OUT = { '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };

  function formatQty(n, opts) {
    if (n == null || typeof n !== 'number' || !isFinite(n)) return '';
    if (n <= 0) return '0';
    var whole = Math.floor(n + 1e-9);
    var frac = n - whole;
    if (frac < 0) frac = 0;
    var fs = '';
    if (frac >= 0.98) { whole += 1; }
    else if (frac >= 0.02) {
      for (var i = 0; i < DENOMS.length; i++) {
        var d = DENOMS[i], k = Math.round(frac * d);
        if (k > 0 && k < d && Math.abs(frac - k / d) < 0.02) { fs = k + '/' + d; break; }
      }
      if (!fs) {
        var dec = (Math.round(n * 100) / 100).toString();
        return dec;
      }
    }
    if (opts && opts.unicode && UNI_OUT[fs]) fs = UNI_OUT[fs];
    if (fs && whole) return whole + ' ' + fs;
    if (fs) return fs;
    if (!whole) return String(Math.round(n * 100) / 100 || n);
    return String(whole);
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function normalizeName(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    if (t.normalize) t = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return t.replace(/[^a-z0-9\s-]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function slug(s) { return normalizeName(s).replace(/\s+/g, '-'); }

  function singular(w) {
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
    if (/(ch|sh|x|ss|o)es$/.test(w)) return w.slice(0, -2);
    if (/ss$/.test(w)) return w;
    if (/s$/.test(w)) return w.slice(0, -1);
    return w;
  }

  // Resolve a free-text name to a catalog id via name/alias (plural tolerant). Returns id or null.
  function resolveIngredient(catalog, name) {
    var n = normalizeName(name);
    if (!n || !catalog) return null;
    var sn = singular(n), ids = Object.keys(catalog), i, j;
    for (i = 0; i < ids.length; i++) { // exact first
      var c = catalog[ids[i]];
      var names = [c.name].concat(c.aliases || []);
      for (j = 0; j < names.length; j++) if (normalizeName(names[j]) === n) return c.id;
    }
    for (i = 0; i < ids.length; i++) {
      var c2 = catalog[ids[i]];
      var names2 = [c2.name].concat(c2.aliases || []);
      for (j = 0; j < names2.length; j++) if (singular(normalizeName(names2[j])) === sn) return c2.id;
    }
    return null;
  }

  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }

  return {
    uid: uid, parseISO: parseISO, formatISO: formatISO, isValidISO: isValidISO, todayISO: todayISO,
    addDays: addDays, diffDays: diffDays, weekStart: weekStart, range: range, weekdayIndex: weekdayIndex,
    parseQty: parseQty, formatQty: formatQty, esc: esc, normalizeName: normalizeName, slug: slug,
    singular: singular, resolveIngredient: resolveIngredient, clone: clone
  };
})();
