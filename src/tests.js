/* ===== TESTS ===== */
const TESTS = (function () {
  var tests = [];
  function test(name, fn) { tests.push({ name: name, fn: fn }); }
  function ok(c, msg) { if (!c) throw new Error(msg || 'assertion failed'); }
  function eq(a, b, msg) {
    if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg ? msg + ': ' : '') + 'expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a));
  }
  function near(a, b, msg, tol) {
    if (typeof a !== 'number' || Math.abs(a - b) > (tol || 1e-3)) throw new Error((msg ? msg + ': ' : '') + 'expected ~' + b + ' got ' + a);
  }

  // ---- helpers ----
  var D0 = '2026-12-07'; // Monday
  function R(id, servings, ings, name) {
    return { id: id, name: name || id, description: '', servings: servings, tags: [], steps: [], updatedAt: 0,
      ingredients: ings.map(function (i) { return { ingredientId: i[0], qty: i[1], unit: i[2] }; }) };
  }
  function mk(recipes, plan, extra) {
    var s = ENGINE.defaultState({ empty: true });
    recipes.forEach(function (r) { s.recipes[r.id] = r; });
    Object.keys(plan || {}).forEach(function (d) {
      s.plan[d] = { breakfast: [], lunch: [], dinner: [] };
      plan[d].forEach(function (e) { s.plan[d][e[0]].push({ id: 'e' + Math.random(), recipeId: e[1], servings: e[2] }); });
    });
    if (extra) extra(s);
    return s;
  }
  function build(s, a, b) { return ENGINE.buildGroceryList(s, a || D0, b || UTIL.addDays(D0, 6)); }
  function find(lines, id, unit) {
    return lines.filter(function (l) { return l.ingredientId === id && (unit === undefined || l.unit === unit); })[0];
  }

  // ---- UTIL ----
  test('parseQty: fractions, unicode, decimals', function () {
    eq(UTIL.parseQty('1 1/2'), 1.5); eq(UTIL.parseQty('½'), 0.5); eq(UTIL.parseQty('0.5'), 0.5);
    near(UTIL.parseQty('1/3'), 0.33333); eq(UTIL.parseQty('1½'), 1.5); eq(UTIL.parseQty('2 ¾'), 2.75);
    eq(UTIL.parseQty(' 3 '), 3); eq(UTIL.parseQty('.5'), 0.5); eq(UTIL.parseQty('1,5'), 1.5); eq(UTIL.parseQty(2), 2);
    near(UTIL.parseQty('⅓'), 0.33333); eq(UTIL.parseQty('0'), 0);
  });
  test('parseQty: invalid input returns null', function () {
    eq(UTIL.parseQty(''), null); eq(UTIL.parseQty('abc'), null); eq(UTIL.parseQty('1/0'), null);
    eq(UTIL.parseQty('-1'), null); eq(UTIL.parseQty(null), null); eq(UTIL.parseQty('1 2'), null); eq(UTIL.parseQty('1-2'), null);
    eq(UTIL.parseQty(NaN), null);
  });
  test('formatQty: nice fractions', function () {
    eq(UTIL.formatQty(1.5), '1 1/2'); eq(UTIL.formatQty(0.3333), '1/3'); eq(UTIL.formatQty(2), '2');
    eq(UTIL.formatQty(0.125), '1/8'); eq(UTIL.formatQty(0.6667), '2/3'); eq(UTIL.formatQty(1.999), '2');
    eq(UTIL.formatQty(2.75), '2 3/4'); eq(UTIL.formatQty(0.1), '0.1'); eq(UTIL.formatQty(null), '');
    eq(UTIL.formatQty(1.5, { unicode: true }), '1 ½');
  });
  test('formatQty/parseQty round trip', function () {
    [0.25, 0.5, 1.75, 3.333333, 12, 0.125].forEach(function (n) { near(UTIL.parseQty(UTIL.formatQty(n)), n, 'rt ' + n, 0.01); });
  });
  test('dates: addDays, weekStart, range', function () {
    eq(UTIL.addDays('2026-12-30', 3), '2027-01-02'); eq(UTIL.addDays('2026-03-08', 1), '2026-03-09');
    eq(UTIL.weekStart('2026-12-10', 'mon'), '2026-12-07'); eq(UTIL.weekStart('2026-12-10', 'sun'), '2026-12-06');
    eq(UTIL.weekStart('2026-12-13', 'mon'), '2026-12-07'); eq(UTIL.weekStart('2026-12-13', 'sun'), '2026-12-13');
    eq(UTIL.range('2026-12-30', '2027-01-01'), ['2026-12-30', '2026-12-31', '2027-01-01']);
    eq(UTIL.range('2026-12-05', '2026-12-01'), []); eq(UTIL.parseISO('2026-02-30'), null); eq(UTIL.isValidISO('nope'), false);
    eq(UTIL.diffDays('2026-12-01', '2026-12-08'), 7);
  });
  test('esc and normalizeName', function () {
    eq(UTIL.esc('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
    eq(UTIL.esc(null), ''); eq(UTIL.normalizeName('  Jalapeño,  PEPPER! '), 'jalapeno pepper');
    ok(UTIL.uid('x') !== UTIL.uid('x'), 'uid unique');
  });
  test('resolveIngredient via aliases/plurals', function () {
    var cat = SEED.catalogMap();
    eq(UTIL.resolveIngredient(cat, 'Yellow Onions'), 'onion'); eq(UTIL.resolveIngredient(cat, 'courgette'), 'zucchini');
    eq(UTIL.resolveIngredient(cat, 'Tomatoes'), 'tomato'); eq(UTIL.resolveIngredient(cat, 'Coriander'), 'cilantro');
    eq(UTIL.resolveIngredient(cat, 'unobtainium'), null); eq(UTIL.resolveIngredient(cat, ''), null);
  });

  // ---- UNITS ----
  test('unit alias and plural normalization', function () {
    eq(UNITS.normalize('Tablespoons'), 'tbsp'); eq(UNITS.normalize('Cups'), 'cup'); eq(UNITS.normalize('pc'), '');
    eq(UNITS.normalize(null), ''); eq(UNITS.normalize('cloves'), 'clove'); eq(UNITS.normalize('lbs.'), 'lb');
    eq(UNITS.normalize('pinches'), 'pinch'); eq(UNITS.normalize('bunches'), 'bunch'); eq(UNITS.normalize('Grams'), 'g');
    eq(UNITS.info('pinch').uncounted, true); eq(UNITS.info('g').family, 'mass'); eq(UNITS.info('clove').family, 'count');
  });
  test('unit conversions both ways', function () {
    near(UNITS.convert(1, 'kg', 'g'), 1000); near(UNITS.convert(500, 'g', 'kg'), 0.5); near(UNITS.convert(1, 'lb', 'oz'), 16, 'lb->oz', 0.01);
    near(UNITS.convert(1, 'cup', 'ml'), 236.588); near(UNITS.convert(3, 'tsp', 'tbsp'), 1, 'tsp->tbsp', 0.001);
    near(UNITS.convert(1, 'l', 'cup'), 4.2267, 'l->cup', 0.001);
    eq(UNITS.convert(1, 'g', 'ml'), null); eq(UNITS.convert(1, 'clove', 'slice'), null); eq(UNITS.convert(1, 'pinch', 'g'), null);
  });
  test('display normalization: metric', function () {
    eq(UNITS.normalizeDisplay(1500, 'mass', 'g', 'metric'), { qty: 1.5, unit: 'kg' });
    eq(UNITS.normalizeDisplay(1000, 'mass', 'g', 'metric'), { qty: 1, unit: 'kg' });
    eq(UNITS.normalizeDisplay(253, 'mass', 'g', 'metric'), { qty: 255, unit: 'g' });
    eq(UNITS.normalizeDisplay(99.2, 'mass', 'g', 'metric'), { qty: 100, unit: 'g' });
    eq(UNITS.normalizeDisplay(998, 'mass', 'g', 'metric'), { qty: 1, unit: 'kg' });
    eq(UNITS.normalizeDisplay(29.574, 'volume', 'ml', 'metric'), { qty: 30, unit: 'ml' });
    eq(UNITS.normalizeDisplay(2500, 'volume', 'ml', 'metric'), { qty: 2.5, unit: 'l' });
    eq(UNITS.normalizeDisplay(2.1, 'count', '', 'metric'), { qty: 3, unit: '' });
    eq(UNITS.normalizeDisplay(2, 'count', 'clove', 'metric'), { qty: 2, unit: 'clove' });
  });
  test('display normalization: imperial', function () {
    eq(UNITS.normalizeDisplay(907.184, 'mass', 'g', 'imperial'), { qty: 2, unit: 'lb' });
    eq(UNITS.normalizeDisplay(1000, 'mass', 'g', 'imperial'), { qty: 2.25, unit: 'lb' });
    eq(UNITS.normalizeDisplay(100, 'mass', 'g', 'imperial'), { qty: 4, unit: 'oz' });
    eq(UNITS.normalizeDisplay(236.588, 'volume', 'ml', 'imperial'), { qty: 1, unit: 'cup' });
    eq(UNITS.normalizeDisplay(7.3935, 'volume', 'ml', 'imperial'), { qty: 1.5, unit: 'tsp' });
    eq(UNITS.normalizeDisplay(29.574, 'volume', 'ml', 'imperial'), { qty: 2, unit: 'tbsp' });
  });
  test('formatAmount pluralization', function () {
    eq(UNITS.formatAmount(1.5, 'cup'), '1 1/2 cups'); eq(UNITS.formatAmount(3, 'clove'), '3 cloves');
    eq(UNITS.formatAmount(1, 'clove'), '1 clove'); eq(UNITS.formatAmount(2, ''), '2'); eq(UNITS.formatAmount(500, 'g'), '500 g');
    eq(UNITS.formatAmount(2, 'bunch'), '2 bunches'); eq(UNITS.formatAmount(null, 'g'), '');
  });

  // ---- ENGINE ----
  test('scaleRecipe scales and keeps null qty', function () {
    var r = R('r', 4, [['flour', 200, 'g'], ['salt', null, 'to taste']]);
    var s = ENGINE.scaleRecipe(r, 6);
    eq(s.servings, 6); near(s.ingredients[0].qty, 300); eq(s.ingredients[1].qty, null); eq(r.ingredients[0].qty, 200, 'original untouched');
    near(ENGINE.scaleRecipe(r, 1.5).ingredients[0].qty, 75);
    near(ENGINE.scaleRecipe(r, 0).ingredients[0].qty, 200, 'invalid servings falls back');
  });
  test('merge same ingredient across recipes, with sources', function () {
    var s = mk([R('a', 2, [['onion', 1, '']], 'A'), R('b', 2, [['onion', 2, '']], 'B'), R('c', 2, [['onion', 1, '']], 'C')],
      { '2026-12-07': [['dinner', 'a', 2]], '2026-12-08': [['lunch', 'b', 2]], '2026-12-09': [['dinner', 'c', 2]] });
    var l = build(s); eq(l.length, 1); eq(l[0].qty, 4); eq(l[0].unit, ''); eq(l[0].sources.length, 3);
    eq(l[0].sources.map(function (x) { return x.recipeName; }), ['A', 'B', 'C']);
    eq(l[0].sources[1].date, '2026-12-08'); eq(l[0].sources[1].meal, 'lunch'); eq(l[0].key, 'onion|piece'); eq(l[0].state, 'buy');
  });
  test('merge within family across units (kg+g, cup+tbsp)', function () {
    var s = mk([R('a', 1, [['flour', 500, 'g'], ['sugar', 1, 'cup']]), R('b', 1, [['flour', 1, 'kg'], ['sugar', 2, 'tbsp']])],
      { '2026-12-07': [['dinner', 'a', 1], ['lunch', 'b', 1]] });
    var l = build(s);
    eq(find(l, 'flour').qty, 1.5); eq(find(l, 'flour').unit, 'kg');
    eq(find(l, 'sugar').unit, 'ml'); eq(find(l, 'sugar').qty, 270);
  });
  test('scaling by servings (double, fractional)', function () {
    var s = mk([R('a', 4, [['flour', 200, 'g'], ['onion', 1, '']])], { '2026-12-07': [['dinner', 'a', 8]], '2026-12-08': [['dinner', 'a', 1.5]] });
    var l = build(s);
    eq(find(l, 'flour').qty, 475); eq(find(l, 'onion').qty, 3);
    var s2 = mk([R('a', 4, [['flour', 200, 'g']])], { '2026-12-07': [['dinner', 'a', 1.5]] });
    eq(build(s2)[0].qty, 75);
  });
  test('duplicate ingredient rows within one recipe merge', function () {
    var s = mk([R('a', 1, [['onion', 1, ''], ['onion', 1, '']])], { '2026-12-07': [['dinner', 'a', 1]] });
    var l = build(s); eq(l.length, 1); eq(l[0].qty, 2);
  });
  test('cross-family merge with catalog conversion (piece->g)', function () {
    var s = mk([R('a', 1, [['onion', 2, '']]), R('b', 1, [['onion', 200, 'g']])], { '2026-12-07': [['dinner', 'a', 1], ['lunch', 'b', 1]] });
    var l = build(s); eq(l.length, 1); eq(l[0].qty, 500); eq(l[0].unit, 'g'); eq(l[0].sources.length, 2); eq(l[0].key, 'onion|g');
  });
  test('cross-family merge via cupToGrams (flour cups + g)', function () {
    var s = mk([R('a', 1, [['flour', 1, 'cup']]), R('b', 1, [['flour', 100, 'g']])], { '2026-12-07': [['dinner', 'a', 1], ['lunch', 'b', 1]] });
    var l = build(s); eq(l.length, 1); eq(l[0].qty, 225); eq(l[0].unit, 'g');
  });
  test('cross-family without conversion stays separate', function () {
    var s = mk([R('a', 1, [['mystery', 2, '']]), R('b', 1, [['mystery', 200, 'g']])], { '2026-12-07': [['dinner', 'a', 1], ['lunch', 'b', 1]] }, function (st) {
      st.ingredients.mystery = { id: 'mystery', name: 'Mystery', aliases: [], aisle: 'other', family: 'mass' };
    });
    var l = build(s); eq(l.length, 2); eq(find(l, 'mystery', 'g').qty, 200); eq(find(l, 'mystery', '').qty, 2);
  });
  test('different count labels stay separate (clove vs piece)', function () {
    var s = mk([R('a', 1, [['garlic', 3, 'cloves'], ['garlic', 1, 'clove']]), R('b', 1, [['garlic', 1, '']])], { '2026-12-07': [['dinner', 'a', 1], ['lunch', 'b', 1]] });
    var l = build(s); eq(l.length, 2); eq(find(l, 'garlic', 'clove').qty, 4); eq(find(l, 'garlic', '').qty, 1);
  });
  test('uncounted items listed once with sources', function () {
    var s = mk([R('a', 1, [['salt', null, 'to taste']], 'A'), R('b', 1, [['salt', 1, 'pinch']], 'B')], { '2026-12-07': [['dinner', 'a', 1], ['lunch', 'b', 1]] });
    var l = build(s); eq(l.length, 1); eq(l[0].uncounted, true); eq(l[0].qty, null); eq(l[0].text, ''); eq(l[0].sources.length, 2);
  });
  test('uncounted merges into counted line for same ingredient', function () {
    var s = mk([R('a', 1, [['salt', null, 'to taste']]), R('b', 1, [['salt', 2, 'tsp']])], { '2026-12-07': [['dinner', 'a', 1], ['lunch', 'b', 1]] });
    var l = build(s); eq(l.length, 1); eq(l[0].uncounted, false); eq(l[0].sources.length, 2);
  });
  test('counts are always ceil', function () {
    var s = mk([R('a', 4, [['onion', 1, '']])], { '2026-12-07': [['dinner', 'a', 1]] });
    eq(build(s)[0].qty, 1);
    var s2 = mk([R('a', 4, [['onion', 2.2, '']])], { '2026-12-07': [['dinner', 'a', 4]] });
    eq(build(s2)[0].qty, 3);
  });
  test('pantry have-flag excludes line (state have)', function () {
    var s = mk([R('a', 1, [['flour', 800, 'g']])], { '2026-12-07': [['dinner', 'a', 1]] }, function (st) { st.pantry.flour = { have: true }; });
    var l = build(s); eq(l[0].state, 'have'); eq(l[0].haveReason, 'pantry'); eq(ENGINE.counts(l).buy, 0);
  });
  test('pantry partial quantity subtracts (500 g vs 800 g -> 300 g)', function () {
    var s = mk([R('a', 1, [['flour', 800, 'g']])], { '2026-12-07': [['dinner', 'a', 1]] }, function (st) { st.pantry.flour = { have: true, qty: 500, unit: 'g' }; });
    var l = build(s); eq(l[0].qty, 300); eq(l[0].unit, 'g'); eq(l[0].partial, true); eq(l[0].state, 'buy'); eq(l[0].neededText, '800 g');
    s.pantry.flour = { have: true, qty: 0.5, unit: 'kg' }; eq(build(s)[0].qty, 300, 'kg pantry');
  });
  test('pantry >= need fully covers; compatible conversions; incompatible ignored', function () {
    var s = mk([R('a', 1, [['flour', 800, 'g'], ['onion', 5, '']])], { '2026-12-07': [['dinner', 'a', 1]] }, function (st) {
      st.pantry.flour = { have: true, qty: 1, unit: 'kg' };
      st.pantry.onion = { have: true, qty: 2, unit: '' };
    });
    var l = build(s);
    eq(find(l, 'flour').state, 'have'); eq(find(l, 'onion').qty, 3); eq(find(l, 'onion').state, 'buy');
    s.pantry.onion = { have: true, qty: 2, unit: 'cup' }; eq(find(build(s), 'onion').qty, 5, 'cups of onion not convertible -> ignored');
    s.pantry.onion = { have: false, qty: 2, unit: '' }; eq(find(build(s), 'onion').qty, 5, 'have:false ignored');
  });
  test('pantry quantity applies across cross-family conversion', function () {
    var s = mk([R('a', 1, [['onion', 500, 'g']])], { '2026-12-07': [['dinner', 'a', 1]] }, function (st) { st.pantry.onion = { have: true, qty: 2, unit: '' }; });
    eq(build(s)[0].qty, 200);
  });
  test('per-list have / bought flags', function () {
    var s = mk([R('a', 1, [['flour', 800, 'g'], ['onion', 2, '']])], { '2026-12-07': [['dinner', 'a', 1]] }, function (st) {
      st.grocery['2026-12-07'] = { have: { 'flour|g': true }, bought: { 'onion|piece': true }, manual: [] };
    });
    var l = build(s);
    eq(find(l, 'flour').state, 'have'); eq(find(l, 'flour').haveReason, 'list'); eq(find(l, 'onion').state, 'bought');
    eq(ENGINE.counts(l), { buy: 0, bought: 1, have: 1, total: 2 });
    var l2 = build(s, '2026-12-14', '2026-12-20'); eq(l2.length, 0);
  });
  test('flags use week of range start for weekStart=sun', function () {
    var s = mk([R('a', 1, [['flour', 800, 'g']])], { '2026-12-08': [['dinner', 'a', 1]] }, function (st) {
      st.settings.weekStart = 'sun'; st.grocery['2026-12-06'] = { have: { 'flour|g': true }, bought: {}, manual: [] };
    });
    eq(build(s, '2026-12-06', '2026-12-12')[0].state, 'have');
  });
  test('line keys are stable across unit systems', function () {
    var s = mk([R('a', 1, [['flour', 800, 'g']])], { '2026-12-07': [['dinner', 'a', 1]] });
    var k1 = build(s)[0].key; s.settings.unitSystem = 'imperial'; var l2 = build(s);
    eq(l2[0].key, k1); eq(l2[0].unit, 'lb'); eq(l2[0].qty, 1.75 + 0.25);
  });
  test('aisle override and default aisle', function () {
    var s = mk([R('a', 1, [['flour', 100, 'g'], ['onion', 1, '']])], { '2026-12-07': [['dinner', 'a', 1]] }, function (st) { st.aisleOverrides.flour = 'bakery'; });
    var l = build(s); eq(find(l, 'flour').aisle, 'bakery'); eq(find(l, 'onion').aisle, 'produce');
    eq(l.map(function (x) { return x.ingredientId; }), ['onion', 'flour'], 'produce before bakery');
    s.aisleOverrides.flour = 'nonexistent'; eq(find(build(s), 'flour').aisle, 'other');
  });
  test('empty range / no plan / out of range', function () {
    var s = mk([R('a', 1, [['flour', 100, 'g']])], { '2026-12-07': [['dinner', 'a', 1]] });
    eq(build(s, '2030-01-01', '2030-01-07'), []); eq(ENGINE.buildGroceryList(ENGINE.defaultState(), D0, '2026-12-13'), []);
    eq(build(s, '2026-12-07', '2026-12-07').length, 1, 'inclusive start'); eq(build(s, '2026-12-01', '2026-12-06').length, 0);
    eq(build(s, '2026-12-13', '2026-12-07'), [], 'reversed range');
    eq(ENGINE.groupByAisle([]), []); eq(ENGINE.toText([]), '');
  });
  test('deleted recipe and unknown ingredient are tolerated', function () {
    var s = mk([R('a', 1, [['ghost-ingredient', 2, 'cup']])], { '2026-12-07': [['dinner', 'a', 1], ['lunch', 'gone', 1]] });
    var l = build(s); eq(l.length, 1); eq(l[0].name, 'ghost-ingredient'); eq(l[0].aisle, 'other');
  });
  test('manual items appear in their aisle with flags', function () {
    var s = mk([], {}, function (st) {
      st.grocery['2026-12-07'] = { have: {}, bought: { 'manual:m2': true }, manual: [
        { id: 'm1', name: 'Paper towels', qty: '2', unit: 'pack', aisle: 'other' },
        { id: 'm2', name: 'Bananas', qty: '1 1/2', unit: 'kg', aisle: 'produce' },
        { id: 'm3', name: 'Surprise', aisle: 'bogus' }] };
    });
    var l = build(s); eq(l.length, 3); eq(l[0].name, 'Bananas'); eq(l[0].text, '1 1/2 kg'); eq(l[0].state, 'bought');
    eq(l[1].text, '2 packs'); eq(l[2].aisle, 'other'); eq(l[2].uncounted, true); eq(l[0].manual, true); eq(l[0].key, 'manual:m2');
  });
  test('grouping and sorting by aisle then name', function () {
    var s = mk([R('a', 1, [['zucchini', 1, ''], ['apple', 1, ''], ['chicken-breast', 300, 'g'], ['milk', 1, 'l'], ['salt', null, 'to taste']])], { '2026-12-07': [['dinner', 'a', 1]] });
    var g = ENGINE.groupByAisle(build(s));
    eq(g.map(function (x) { return x.aisle; }), ['produce', 'meat', 'dairy', 'spices']);
    eq(g[0].lines.map(function (x) { return x.ingredientId; }), ['apple', 'zucchini']); eq(g[0].name, 'Produce');
  });
  test('toText and toCSV export', function () {
    var s = mk([R('a', 1, [['flour', 800, 'g'], ['onion', 2, ''], ['salt', null, 'to taste'], ['sugar', 100, 'g']])], { '2026-12-07': [['dinner', 'a', 1]] }, function (st) {
      st.grocery['2026-12-07'] = { have: { 'sugar|g': true }, bought: { 'onion|piece': true }, manual: [{ id: 'q', name: '=cmd, "x"', qty: '1', unit: '', aisle: 'other' }] };
    });
    var l = build(s), t = ENGINE.toText(l, { title: 'Groceries' });
    ok(t.indexOf('Groceries\n\nPRODUCE\n[x] 2 Onion') >= 0, 'text: ' + t); ok(t.indexOf('[ ] 800 g All-purpose flour') >= 0);
    ok(t.indexOf('Salt (as needed)') >= 0); ok(t.indexOf('Sugar') < 0, 'have lines hidden');
    ok(ENGINE.toText(l, { includeHave: true }).indexOf('(have) 100 g Sugar') >= 0);
    var csv = ENGINE.toCSV(l).split('\n');
    eq(csv[0], 'Aisle,Item,Quantity,Unit,Status'); ok(csv.indexOf('Produce,Onion,2,,bought') >= 0, csv.join('|'));
    ok(ENGINE.toCSV(l).indexOf('"\'=cmd, ""x"""') >= 0, 'csv escaping/injection guard');
  });
  test('editing a recipe changes the derived list', function () {
    var s = mk([R('a', 1, [['flour', 100, 'g']])], { '2026-12-07': [['dinner', 'a', 1]] });
    eq(build(s)[0].qty, 100); s.recipes.a.ingredients[0].qty = 250; eq(build(s)[0].qty, 250);
    delete s.recipes.a; eq(build(s), []);
  });

  // ---- migration / import ----
  test('migrate: legacy state without schemaVersion', function () {
    var m = ENGINE.migrate({ recipes: { x: R('x', 1, []) } });
    eq(m.schemaVersion, 1); ok(m.recipes.x, 'kept recipe'); eq(m.settings.unitSystem, 'metric'); ok(Object.keys(m.ingredients).length >= 100, 'catalog restored');
    eq(m.plan, {}); eq(m.aisleOverrides, {});
  });
  test('migrate: garbage and partial settings', function () {
    eq(ENGINE.migrate(null).schemaVersion, 1); eq(ENGINE.migrate('x').settings.weekStart, 'mon');
    var m = ENGINE.migrate({ schemaVersion: 1, settings: { weekStart: 'sun', unitSystem: 'bogus', theme: 'dark' }, plan: { '2026-12-07': { dinner: [] } } });
    eq(m.settings.weekStart, 'sun'); eq(m.settings.unitSystem, 'metric'); eq(m.settings.theme, 'dark'); eq(m.plan['2026-12-07'].lunch, []);
    var src = { schemaVersion: 1, recipes: {} }; ENGINE.migrate(src); ok(!('settings' in src), 'input not mutated');
  });
  test('defaultState is valid and round-trips import', function () {
    var d = ENGINE.defaultState(); var v = ENGINE.validateImport(JSON.parse(JSON.stringify(d)));
    ok(v.ok, v.errors.join('; ')); eq(Object.keys(v.state.recipes).length, SEED.recipes.length);
    eq(Object.keys(ENGINE.defaultState({ empty: true }).recipes).length, 0);
  });
  test('validateImport rejects bad data', function () {
    eq(ENGINE.validateImport(null).ok, false); eq(ENGINE.validateImport([]).ok, false); eq(ENGINE.validateImport({ hello: 1 }).ok, false);
    eq(ENGINE.validateImport({ schemaVersion: 99, recipes: {} }).ok, false);
    eq(ENGINE.validateImport({ recipes: { a: { name: 'A', servings: 0, ingredients: [] } } }).ok, false);
    eq(ENGINE.validateImport({ recipes: { a: { name: 'A', servings: 2, ingredients: [{ ingredientId: 'x', qty: 'lots', unit: 'g' }] } } }).ok, false);
    eq(ENGINE.validateImport({ recipes: { a: { name: 'A', servings: 2, ingredients: 'nope' } } }).ok, false);
    eq(ENGINE.validateImport({ recipes: {}, plan: { 'bad-date': {} } }).ok, false);
    eq(ENGINE.validateImport({ recipes: {}, settings: 5 }).ok, false);
    eq(ENGINE.validateImport({ recipes: 'x' }).ok, false);
    var r = ENGINE.validateImport({ schemaVersion: 99, recipes: {} }); ok(r.errors.length > 0 && r.state === null);
  });
  test('validateImport warns and drops dangling plan entries', function () {
    var v = ENGINE.validateImport({ schemaVersion: 1, recipes: { a: { name: 'A', servings: 2, ingredients: [] } },
      plan: { '2026-12-07': { dinner: [{ id: '1', recipeId: 'a', servings: 2 }, { id: '2', recipeId: 'zzz', servings: 2 }] } } });
    ok(v.ok, 'ok'); eq(v.state.plan['2026-12-07'].dinner.length, 1); ok(v.warnings.length >= 1);
  });

  // QA regressions
  test('validateImport rejects wrong-typed tags/servings (would crash views)', function () {
    eq(ENGINE.validateImport({ recipes: { a: { name: 'A', servings: 2, tags: 'x', ingredients: [] } } }).ok, false);
    eq(ENGINE.validateImport({ recipes: { a: { name: 'A', servings: '4', ingredients: [] } } }).ok, false);
    eq(ENGINE.validateImport({ recipes: {}, plan: { '2026-12-07': { dinner: [null] } } }).ok, false);
  });
  test('zero-quantity ingredient never becomes a grocery line', function () {
    var s = mk([R('z', 2, [['flour', 0, 'g'], ['onion', 2, '']])], { '2026-12-07': [['dinner', 'z', 2]] });
    var l = build(s); eq(l.length, 1); eq(l[0].ingredientId, 'onion');
  });

  // ---- seed ----
  test('seed catalog and recipes are consistent', function () {
    ok(SEED.ingredients.length >= 100, 'at least 100 ingredients, got ' + SEED.ingredients.length);
    ok(SEED.recipes.length >= 10, 'at least 10 recipes');
    var ids = {}, aisles = CONSTANTS.AISLES.map(function (a) { return a.id; });
    SEED.ingredients.forEach(function (i) {
      ok(!ids[i.id], 'duplicate id ' + i.id); ids[i.id] = 1;
      ok(aisles.indexOf(i.aisle) >= 0, 'bad aisle on ' + i.id); ok(CONSTANTS.FAMILIES.indexOf(i.family) >= 0, 'bad family ' + i.id);
    });
    var rids = {};
    SEED.recipes.forEach(function (r) {
      ok(!rids[r.id], 'dup recipe ' + r.id); rids[r.id] = 1; ok(r.servings > 0 && r.steps.length && r.ingredients.length, 'recipe shape ' + r.id);
      r.ingredients.forEach(function (ri) { ok(ids[ri.ingredientId], r.id + ' uses unknown ingredient ' + ri.ingredientId); });
    });
  });
  test('seed: 3 recipes sharing onion/garlic merge with correct totals (M4 scenario)', function () {
    var s = ENGINE.defaultState();
    s.plan['2026-12-07'] = { breakfast: [], lunch: [], dinner: [
      { id: '1', recipeId: 'r-bolognese', servings: 4 }, { id: '2', recipeId: 'r-curry', servings: 4 }, { id: '3', recipeId: 'r-chili', servings: 6 }] };
    var l = ENGINE.buildGroceryList(s, D0, '2026-12-13');
    var onion = find(l, 'onion'), garlic = find(l, 'garlic');
    eq(onion.qty, 4); eq(onion.sources.length, 3); eq(garlic.qty, 10); eq(garlic.unit, 'clove'); eq(garlic.sources.length, 3);
    eq(find(l, 'canned-tomatoes').qty, 2); eq(find(l, 'canned-tomatoes').unit, 'kg');
    var salt = find(l, 'salt'); ok(salt && salt.uncounted && salt.sources.length === 3, 'salt uncounted x3');
  });

  // ---- bought quantity tracking / week re-keying / csv decimals ----
  function boughtState(servings, flag) {
    return mk([R('rb', 4, [['onion', 4, '']])], { '2026-12-07': [['dinner', 'rb', servings]] }, function (s) {
      s.grocery[D0] = { have: {}, bought: { 'onion|piece': flag }, manual: [] };
    });
  }
  test('bought {qty}: equal and shrink stay bought, no note', function () {
    var l = find(build(boughtState(4, { qty: 4 })), 'onion');
    eq(l.state, 'bought'); eq(l.note, null); eq(l.baseQty, 4);
    l = find(build(boughtState(2, { qty: 4 })), 'onion');
    eq(l.state, 'bought'); eq(l.note, null); eq(l.qty, 2);
  });
  test('bought {qty}: grown total goes back to buy with "Need N more (bought M)"', function () {
    var l = find(build(boughtState(6, { qty: 4 })), 'onion');
    eq(l.state, 'buy'); eq(l.qty, 6); eq(l.note, 'Need 2 more (bought 4)');
    var c = ENGINE.counts(build(boughtState(6, { qty: 4 }))); eq(c.buy, 1); eq(c.bought, 0);
  });
  test('bought: legacy `true` stays bought even when the total grows', function () {
    var l = find(build(boughtState(8, true)), 'onion');
    eq(l.state, 'bought'); eq(l.note, null);
  });
  test('bought: mass lines compare in base units across display units', function () {
    var s = mk([R('rm', 1, [['flour', 500, 'g']])], { '2026-12-07': [['dinner', 'rm', 3]] }, function (st) {
      st.grocery[D0] = { have: {}, bought: { 'flour|g': { qty: 1000 } }, manual: [] };
    });
    var l = find(build(s), 'flour');
    eq(l.state, 'buy'); eq(l.unit, 'kg'); eq(l.note, 'Need 500 g more (bought 1 kg)');
  });
  test('bought flags: migrate normalises values, validateImport rejects non-object bought', function () {
    var s = ENGINE.defaultState({ empty: true });
    s.grocery[D0] = { have: {}, bought: { a: true, b: { qty: 3 }, c: { qty: 'x' }, d: false, e: { qty: -1 } }, manual: [] };
    var m = ENGINE.migrate(s).grocery[D0].bought;
    eq(m, { a: true, b: { qty: 3 }, c: true, e: true });
    s.grocery[D0].bought = [1];
    ok(!ENGINE.validateImport(s).ok, 'array bought rejected');
  });
  test('rekeyGrocery: mon -> sun and back keeps flags on the viewed week; merges collisions', function () {
    var g = { '2026-12-07': { have: { a: true }, bought: { b: true }, manual: [{ id: 'm1', name: 'Milk', aisle: 'dairy' }] } };
    var sun = ENGINE.rekeyGrocery(g, 'sun');
    eq(Object.keys(sun), ['2026-12-06']); eq(sun['2026-12-06'].have, { a: true }); eq(sun['2026-12-06'].manual.length, 1);
    eq(ENGINE.rekeyGrocery(sun, 'mon'), g);
    var col = ENGINE.rekeyGrocery({
      '2026-12-07': { have: { a: true }, bought: { b: true, c: { qty: 2 } }, manual: [{ id: 'm1', name: 'Milk' }] },
      '2026-12-06': { have: { z: true }, bought: { c: true }, manual: [{ id: 'm1', name: 'Milk' }, { id: 'm2', name: 'Egg' }] }
    }, 'sun');
    var k = col['2026-12-06'];
    eq(Object.keys(col).length, 1); eq(Object.keys(k.have).sort(), ['a', 'z']); eq(k.bought.b, true); eq(k.bought.c, { qty: 2 });
    eq(k.manual.map(function (m) { return m.id; }), ['m1', 'm2']);
  });
  test('grocery list still shows flags/manual items after weekStart change (rekeyed)', function () {
    var s = boughtState(4, { qty: 4 });
    s.grocery[D0].manual.push({ id: 'm1', name: 'Milk', aisle: 'dairy' });
    s.grocery = ENGINE.rekeyGrocery(s.grocery, 'sun'); s.settings.weekStart = 'sun';
    var l = ENGINE.buildGroceryList(s, '2026-12-06', '2026-12-12');
    eq(find(l, 'onion').state, 'bought'); ok(l.some(function (x) { return x.manual && x.name === 'Milk'; }), 'manual kept');
  });
  test('toCSV exports quantities as decimals (no 1/2 date bait)', function () {
    var lines = [{ key: 'k', name: 'Butter', aisle: 'dairy', qty: 0.5, unit: 'kg', state: 'buy' }, { key: 'k2', name: 'Oil', aisle: 'condiments', qty: 1.5, unit: 'cup', state: 'buy' }, { key: 'k3', name: 'Rice', aisle: 'grains', qty: 0.333333, unit: 'kg', state: 'buy' }];
    var csv = ENGINE.toCSV(lines);
    ok(csv.indexOf('Dairy & Eggs,Butter,0.5,kg,buy') >= 0, csv); ok(csv.indexOf(',Oil,1.5,cup,buy') >= 0, csv);
    ok(csv.indexOf('0.333,kg') >= 0 && csv.indexOf('/') < 0, csv);
  });

  // ---- confirm purchase (pure pantry merge) ----
  function mp(existing, qty, fam, label, cat, sys) { return ENGINE.mergePantryPurchase(existing, { qty: qty, family: fam, label: label }, cat, sys); }
  test('mergePantry: no existing entry creates a normal qty+unit entry', function () {
    var r = mp(undefined, 800, 'mass', 'g'); eq(r.status, 'created'); eq(r.entry, { have: true, qty: 800, unit: 'g' }); eq(r.added.text, '800 g');
    r = mp(undefined, 1500, 'mass', 'g'); eq(r.entry, { have: true, qty: 1.5, unit: 'kg' });
    r = mp(undefined, 250, 'volume', 'ml', null, 'imperial'); eq(r.entry, { have: true, qty: 1.25, unit: 'cup' }, 'list amount (rounded up), imperial unit');
    r = mp(undefined, 354.882, 'volume', 'ml'); eq(r.entry, { have: true, qty: 355, unit: 'ml' }, 'tidy number the list showed');
  });
  test('mergePantry: adds to existing qty in the same unit', function () {
    var r = mp({ have: true, qty: 300, unit: 'g' }, 500, 'mass', 'g'); eq(r.status, 'added'); eq(r.entry, { have: true, qty: 800, unit: 'g' });
  });
  test('mergePantry: different compatible unit converts into the existing unit (g vs kg, ml vs cup)', function () {
    eq(mp({ have: true, qty: 1, unit: 'kg' }, 500, 'mass', 'g').entry, { have: true, qty: 1.5, unit: 'kg' });
    near(mp({ have: true, qty: 2, unit: 'lb' }, 500, 'mass', 'g').entry.qty, 2 + 500 / 453.592, 'lb');
    var r = mp({ have: true, qty: 1, unit: 'cup' }, 240, 'volume', 'ml'); eq(r.status, 'added'); near(r.entry.qty, 1 + 240 / 236.588, 'cups'); eq(r.entry.unit, 'cup');
    near(mp({ have: true, qty: 500, unit: 'ml' }, 240, 'volume', 'ml').entry.qty, 740, 'ml');
  });
  test('mergePantry: incompatible family keeps the existing entry and explains why', function () {
    var ex = { have: true, qty: 500, unit: 'g' };
    var r = mp(ex, 3, 'count', ''); eq(r.status, 'incompatible'); eq(r.entry, ex); ok(r.reason && r.reason.indexOf('g') >= 0, r.reason);
    eq(mp(ex, 200, 'volume', 'ml').status, 'incompatible');
    eq(mp({ have: true, qty: 2, unit: 'clove' }, 3, 'count', '').status, 'incompatible', 'different count labels');
  });
  test('mergePantry: catalog conversions apply like the list does (cup flour -> g)', function () {
    var cat = { conversions: { cupToGrams: 120 } };
    var r = mp({ have: true, qty: 500, unit: 'g' }, 236.588, 'volume', 'ml', cat); eq(r.status, 'added'); near(r.entry.qty, 500 + 240 / 236.588 * 120, 'g');
  });
  test('mergePantry: uncounted -> {have:true} only when there is no entry; never erases a quantity', function () {
    eq(mp(undefined, null, null, '').entry, { have: true }); eq(mp(undefined, null, null, '').status, 'uncounted');
    var ex = { have: true, qty: 5, unit: 'g' }; var r = mp(ex, null, null, ''); eq(r.status, 'hasqty'); eq(r.entry, ex);
    eq(mp({ have: true }, null, null, '').status, 'kept');
  });
  test('mergePantry: count pieces are bought whole (rounded up) and added', function () {
    eq(mp({ have: true, qty: 2, unit: '' }, 1.2, 'count', '').entry, { have: true, qty: 4, unit: '' });
    eq(mp(undefined, 2.1, 'count', '').entry, { have: true, qty: 3, unit: '' });
    eq(mp(undefined, 6, 'count', 'clove').entry, { have: true, qty: 6, unit: 'clove' });
  });
  test('purchaseFromLine reads family/label from the key and uses baseQty', function () {
    eq(ENGINE.purchaseFromLine({ key: 'flour|g', baseQty: 800 }), { qty: 800, family: 'mass', label: 'g' });
    eq(ENGINE.purchaseFromLine({ key: 'milk|ml', baseQty: 5 }).family, 'volume');
    eq(ENGINE.purchaseFromLine({ key: 'onion|piece', baseQty: 2 }), { qty: 2, family: 'count', label: '' });
    eq(ENGINE.purchaseFromLine({ key: 'garlic|clove', baseQty: 3 }), { qty: 3, family: 'count', label: 'clove' });
    eq(ENGINE.purchaseFromLine({ key: 'salt|uncounted', baseQty: null }).qty, null);
  });
  test('confirm purchase end to end: pantry covers this week, and a smaller need next week', function () {
    var W2 = '2026-12-14';
    var s = mk([R('rm', 1, [['flour', 800, 'g']]), R('rm2', 1, [['flour', 500, 'g']])],
      { '2026-12-08': [['dinner', 'rm', 1]], '2026-12-15': [['dinner', 'rm2', 1]] },
      function (st) { st.grocery[D0] = { have: { 'flour|g': true }, bought: { 'flour|g': true }, manual: [] }; });
    var l = find(build(s), 'flour'); eq(l.haveReason, 'list'); eq(l.baseQty, 800);
    var m = ENGINE.mergePantryPurchase(s.pantry.flour, ENGINE.purchaseFromLine(l), s.ingredients.flour, 'metric');
    s.pantry.flour = m.entry; delete s.grocery[D0].have['flour|g']; delete s.grocery[D0].bought['flour|g'];
    l = find(build(s), 'flour'); eq(l.state, 'have'); eq(l.haveReason, 'pantry', 'Confirm button disappears');
    var n = find(build(s, W2, UTIL.addDays(W2, 6)), 'flour'); eq(n.state, 'have'); eq(n.haveReason, 'pantry'); eq(s.pantry.flour.qty, 800);
  });
  test('confirm purchase on a partly pantry-covered line adds only the remainder (no double count)', function () {
    var s = mk([R('rm', 1, [['flour', 800, 'g']])], { '2026-12-08': [['dinner', 'rm', 1]] }, function (st) {
      st.pantry.flour = { have: true, qty: 300, unit: 'g' }; st.grocery[D0] = { have: { 'flour|g': true }, bought: {}, manual: [] };
    });
    var l = find(build(s), 'flour'); eq(l.haveReason, 'list'); eq(l.baseQty, 500);
    s.pantry.flour = ENGINE.mergePantryPurchase(s.pantry.flour, ENGINE.purchaseFromLine(l), s.ingredients.flour).entry;
    eq(s.pantry.flour.qty, 800);
  });

  // ---- mark as cooked ----
  // one planned dinner of recipe 'rc' on D1 with the given servings; pantry set by `pan`
  var D1 = '2026-12-08';
  function cookState(ings, base, servings, pan) {
    return mk([R('rc', base, ings, 'Cook me')], { '2026-12-08': [['dinner', 'rc', servings]] }, function (st) { Object.keys(pan || {}).forEach(function (k) { st.pantry[k] = pan[k]; }); });
  }
  function ent(s) { return s.plan[D1].dinner[0]; }
  function cook(s) { var r = ENGINE.applyCook(s, ent(s), '2026-12-08T18:00:00.000Z'); ok(r.ok, 'applyCook ok'); return r; }
  function dq(r, id) { return r.cooked.deducted.filter(function (d) { return d.ingredientId === id; })[0]; }

  test('cook: servings 8 vs base 4 doubles the deduction', function () {
    var s = cookState([['flour', 200, 'g']], 4, 8, { flour: { have: true, qty: 1000, unit: 'g' } });
    var r = cook(s); eq(r.pantry.flour, { have: true, qty: 600, unit: 'g' }); eq(dq(r, 'flour'), { ingredientId: 'flour', qty: 400, unit: 'g' });
    eq(r.summary.deducted, 1); eq(s.pantry.flour.qty, 1000, 'input state untouched');
  });
  test('cook: fractional servings scale (1.5 of 4 -> 37.5 g rounds up to 38 g)', function () {
    var s = cookState([['flour', 100, 'g']], 4, 1.5, { flour: { have: true, qty: 500, unit: 'g' } });
    eq(cook(s).pantry.flour.qty, 462);
    var s2 = cookState([['flour', 200, 'g']], 4, 2.5, { flour: { have: true, qty: 500, unit: 'g' } });
    eq(cook(s2).pantry.flour.qty, 375);
  });
  test('cook: converts g/kg both ways and keeps the pantry unit', function () {
    var a = cook(cookState([['flour', 500, 'g']], 1, 1, { flour: { have: true, qty: 2, unit: 'kg' } }));
    eq(a.pantry.flour, { have: true, qty: 1.5, unit: 'kg' }); eq(dq(a, 'flour').unit, 'kg');
    var b = cook(cookState([['flour', 0.5, 'kg']], 1, 1, { flour: { have: true, qty: 800, unit: 'g' } }));
    eq(b.pantry.flour, { have: true, qty: 300, unit: 'g' });
    var c = cook(cookState([['flour', 8, 'oz']], 1, 1, { flour: { have: true, qty: 1, unit: 'lb' } }));
    eq(c.pantry.flour.unit, 'lb'); near(c.pantry.flour.qty, 1 - 8 / 16, 'lb', 0.01);
  });
  test('cook: ml/tsp/cup convert, and the deduction is rounded (no 354.88 ml artefacts)', function () {
    var a = cook(cookState([['olive-oil', 1.5, 'cup']], 1, 1, { 'olive-oil': { have: true, qty: 1000, unit: 'ml' } }));
    eq(a.pantry['olive-oil'].qty, 645, '354.88 ml rounds up to 355');
    var b = cook(cookState([['olive-oil', 0.5, 'cup']], 1, 1, { 'olive-oil': { have: true, qty: 500, unit: 'ml' } })); eq(b.pantry['olive-oil'].qty, 380);
    var c = cook(cookState([['olive-oil', 3, 'tsp']], 1, 1, { 'olive-oil': { have: true, qty: 2, unit: 'tbsp' } }));
    eq(c.pantry['olive-oil'].unit, 'tbsp'); near(c.pantry['olive-oil'].qty, 1, 'tbsp', 0.02);
  });
  test('cook: cross-family conversion through the catalog (cups -> g, g -> pieces, pieces -> g)', function () {
    var a = cook(cookState([['flour', 2, 'cup']], 1, 1, { flour: { have: true, qty: 1000, unit: 'g' } })); eq(a.pantry.flour.qty, 750);
    var b = cook(cookState([['onion', 300, 'g']], 1, 1, { onion: { have: true, qty: 5, unit: '' } })); eq(b.pantry.onion.qty, 3);
    var c = cook(cookState([['onion', 2, '']], 1, 1, { onion: { have: true, qty: 1, unit: 'kg' } })); near(c.pantry.onion.qty, 0.7, 'kg');
  });
  test('cook: never below zero; a depleted entry is removed and only the amount actually taken is recorded', function () {
    var s = cookState([['flour', 250, 'g']], 1, 1, { flour: { have: true, qty: 100, unit: 'g' } });
    var r = cook(s); ok(!('flour' in r.pantry), 'removed'); eq(dq(r, 'flour').qty, 100, 'clamped amount'); eq(r.summary.deducted, 1);
    var s2 = cookState([['flour', 100, 'g'], ['flour', 150, 'g']], 1, 1, { flour: { have: true, qty: 180, unit: 'g' } });
    var r2 = cook(s2); ok(!('flour' in r2.pantry)); eq(r2.cooked.deducted.length, 1, 'one record per ingredient'); eq(dq(r2, 'flour').qty, 180);
  });
  test('cook: "always in stock" pantry entries are untouched and counted separately', function () {
    var s = cookState([['salt', 1, 'tsp'], ['flour', 100, 'g']], 1, 1, { salt: { have: true }, flour: { have: true, qty: 300, unit: 'g' } });
    var r = cook(s); eq(r.pantry.salt, { have: true }); eq(r.summary.alwaysInStock, 1); eq(r.summary.skipped, 0); eq(r.summary.deducted, 1);
  });
  test('cook: not in pantry, uncounted and incompatible lines are skipped with reasons', function () {
    var s = cookState([['flour', 100, 'g'], ['sugar', 50, 'g'], ['salt', null, 'to taste'], ['garlic', 3, 'clove'], ['milk', 1, 'cup']], 1, 1, {
      flour: { have: true, qty: 300, unit: 'g' }, salt: { have: true, qty: 500, unit: 'g' }, garlic: { have: true, qty: 500, unit: 'g' }, milk: { have: true, qty: 2, unit: '' } });
    var r = cook(s);
    eq(r.summary.deducted, 1); eq(r.summary.skipped, 4);
    eq(r.summary.reasons, { 'not-in-pantry': 1, uncounted: 1, incompatible: 2 });
    eq(r.pantry.garlic, s.pantry.garlic); eq(r.pantry.milk, s.pantry.milk); eq(r.pantry.salt, s.pantry.salt);
    var s2 = cookState([['salt', 1, 'pinch']], 1, 1, { salt: { have: true, qty: 500, unit: 'g' } }); eq(cook(s2).summary.reasons, { uncounted: 1 });
  });
  test('cook: empty pantry quantity (0) is skipped; missing recipe is refused', function () {
    var s = cookState([['flour', 100, 'g']], 1, 1, { flour: { have: true, qty: 0, unit: 'g' } });
    var r = cook(s); eq(r.summary.reasons, { empty: 1 }); eq(r.pantry.flour.qty, 0);
    var s2 = cookState([['flour', 100, 'g']], 1, 1, {}); delete s2.recipes.rc;
    eq(ENGINE.applyCook(s2, ent(s2)).ok, false); eq(ENGINE.applyCook(s2, ent(s2)).reason, 'missing-recipe');
  });
  test('uncook: restores exactly what was taken, including a depleted entry that was removed', function () {
    var s = cookState([['flour', 250, 'g'], ['olive-oil', 1.5, 'cup'], ['onion', 300, 'g']], 1, 1, {
      flour: { have: true, qty: 100, unit: 'g' }, 'olive-oil': { have: true, qty: 1, unit: 'l' }, onion: { have: true, qty: 5, unit: '' } });
    var r = cook(s); ok(!('flour' in r.pantry));
    var cooked = JSON.parse(JSON.stringify(r.cooked)); // as persisted
    var after = JSON.parse(JSON.stringify(s)); after.pantry = r.pantry; ent(after).cooked = cooked;
    var u = ENGINE.restoreCook(after, ent(after)); ok(u.ok); eq(u.unrestored, []);
    eq(u.pantry.flour, { have: true, qty: 100, unit: 'g' }, 'recreated'); eq(u.pantry.onion, s.pantry.onion);
    near(u.pantry['olive-oil'].qty, 1, 'l restored in the existing unit', 1e-9);
  });
  test('uncook: converts into the entry\'s current unit; leaves always-in-stock and incompatible entries alone', function () {
    var s = cookState([['flour', 200, 'g']], 1, 1, { flour: { have: true, qty: 1000, unit: 'g' } });
    var r = cook(s); var st = JSON.parse(JSON.stringify(s)); ent(st).cooked = r.cooked;
    st.pantry.flour = { have: true, qty: 1, unit: 'kg' };            // user edited the unit meanwhile (0.8 kg was left -> now 1 kg)
    var u = ENGINE.restoreCook(st, ent(st)); eq(u.pantry.flour, { have: true, qty: 1.2, unit: 'kg' });
    st.pantry.flour = { have: true }; var u2 = ENGINE.restoreCook(st, ent(st)); eq(u2.pantry.flour, { have: true }); eq(u2.unrestored[0].reason, 'always-in-stock');
    st.pantry.flour = { have: true, qty: 2, unit: 'clove' }; eq(ENGINE.restoreCook(st, ent(st)).unrestored[0].reason, 'incompatible');
    eq(ENGINE.restoreCook(s, ent(s)).ok, false, 'not cooked');
  });
  test('grocery list excludes cooked entries (no double counting) and cookedCount reports them', function () {
    var s = mk([R('ra', 2, [['flour', 200, 'g']]), R('rb', 1, [['flour', 100, 'g'], ['sugar', 50, 'g']])],
      { '2026-12-08': [['dinner', 'ra', 2], ['lunch', 'rb', 1]] });
    eq(find(build(s), 'flour').qty, 300); eq(ENGINE.cookedCount(s, D0, UTIL.addDays(D0, 6)), 0);
    s.plan['2026-12-08'].dinner[0].cooked = { at: '2026-12-08T18:00:00.000Z', deducted: [], skipped: [] };
    var l = build(s); eq(find(l, 'flour').qty, 100); eq(find(l, 'flour').sources.length, 1); ok(find(l, 'sugar'));
    eq(ENGINE.cookedCount(s, D0, UTIL.addDays(D0, 6)), 1); eq(ENGINE.cookedCount(s, '2026-12-14', '2026-12-20'), 0);
    s.plan['2026-12-08'].lunch[0].cooked = { at: '2026-12-08T18:00:00.000Z', deducted: [], skipped: [] };
    eq(build(s).length, 0, 'everything cooked -> nothing to buy');
  });
  test('copying a plan entry never copies the cooked state', function () {
    var e = { id: 'e1', recipeId: 'rc', servings: 3, cooked: { at: '2026-12-08T18:00:00.000Z', deducted: [], skipped: [] } };
    var c = ENGINE.copyEntry(e, 'e2'); eq(c, { id: 'e2', recipeId: 'rc', servings: 3 }); ok(e.cooked, 'source keeps its state');
  });
  test('migrate/validateImport: cooked is optional, sanitised, and survives an export/import round trip', function () {
    var base = { schemaVersion: 1, recipes: { a: { name: 'A', servings: 2, ingredients: [] } },
      plan: { '2026-12-08': { dinner: [{ id: 'e1', recipeId: 'a', servings: 2 }] } } };
    var v = ENGINE.validateImport(base); ok(v.ok); ok(!('cooked' in v.state.plan['2026-12-08'].dinner[0]), 'old data stays valid');
    var good = { at: '2026-12-08T18:00:00.000Z', deducted: [{ ingredientId: 'flour', qty: 400, unit: 'g' }], skipped: [{ ingredientId: 'salt', reason: 'uncounted' }] };
    var withC = JSON.parse(JSON.stringify(base)); withC.plan['2026-12-08'].dinner[0].cooked = good;
    var v2 = ENGINE.validateImport(withC); ok(v2.ok); eq(v2.state.plan['2026-12-08'].dinner[0].cooked, good);
    var rt = ENGINE.validateImport(JSON.parse(JSON.stringify(v2.state))); eq(rt.state.plan['2026-12-08'].dinner[0].cooked, good, 'round trip');
    var junk = JSON.parse(JSON.stringify(base)); junk.plan['2026-12-08'].dinner[0].cooked = { at: '2026-12-08T18:00:00.000Z',
      deducted: [{ ingredientId: 'flour', qty: 'lots', unit: 'g' }, { ingredientId: 'rice', qty: 5, unit: 'g' }, null, { qty: 1, unit: 'g' }, { ingredientId: 'oil', qty: -2, unit: 'ml' }],
      skipped: [{ ingredientId: 'x', reason: 'weird' }, { ingredientId: 'salt', reason: 'not-in-pantry' }] };
    var v3 = ENGINE.validateImport(junk); ok(v3.ok); eq(v3.state.plan['2026-12-08'].dinner[0].cooked.deducted, [{ ingredientId: 'rice', qty: 5, unit: 'g' }]);
    eq(v3.state.plan['2026-12-08'].dinner[0].cooked.skipped, [{ ingredientId: 'salt', reason: 'not-in-pantry' }]);
    [true, 'yes', 5, [], { at: 'not a date' }, { deducted: [] }].forEach(function (bad) {
      var w = JSON.parse(JSON.stringify(base)); w.plan['2026-12-08'].dinner[0].cooked = bad;
      var x = ENGINE.validateImport(w); ok(x.ok, 'still importable'); ok(!('cooked' in x.state.plan['2026-12-08'].dinner[0]), 'dropped: ' + JSON.stringify(bad)); ok(x.warnings.length > 0);
    });
    ok(ENGINE.migrate(withC).plan['2026-12-08'].dinner[0].cooked.at, 'migrate keeps it (undo uses migrate)');
  });


  // ---- pantry coverage ----
  function cov(ings, pantry, servings, rServ) {
    var s = mk([R('a', rServ || 4, ings)], {}, function (st) { Object.keys(pantry || {}).forEach(function (k) { st.pantry[k] = pantry[k]; }); });
    return ENGINE.pantryCoverage(s, s.recipes.a, servings);
  }
  function stat(c, id) { return c.items.filter(function (i) { return i.ingredientId === id; })[0]; }
  test('pantryCoverage: fully covered (g vs kg, ml)', function () {
    var c = cov([['flour', 800, 'g'], ['olive-oil', 2, 'tbsp']], { flour: { have: true, qty: 1, unit: 'kg' }, 'olive-oil': { have: true, qty: 100, unit: 'ml' } });
    eq(c.items.length, 2); eq(stat(c, 'flour').status, 'have'); eq(stat(c, 'olive-oil').status, 'have');
    eq(c.counts, { total: 2, have: 2, partial: 0, always: 0, missing: 0, unknown: 0, inPantry: 2 }); eq(c.summary, '2 of 2 in pantry');
    eq(stat(c, 'flour').needText, '800 g'); eq(stat(c, 'flour').haveText, '1 kg'); ok(stat(c, 'flour').shortText === undefined);
  });
  test('pantryCoverage: partial reports the short amount', function () {
    var c = cov([['flour', 800, 'g']], { flour: { have: true, qty: 500, unit: 'g' } });
    var f = stat(c, 'flour'); eq(f.status, 'partial'); eq(f.needText, '800 g'); eq(f.haveText, '500 g'); eq(f.shortText, '300 g'); eq(f.needQty, 800); eq(f.needUnit, 'g');
    eq(c.counts.partial, 1); eq(c.counts.inPantry, 0); eq(c.summary, '0 of 1 in pantry · 1 partly');
    var c2 = cov([['flour', 1.5, 'kg']], { flour: { have: true, qty: 1200, unit: 'g' } }); eq(stat(c2, 'flour').shortText, '300 g'); eq(stat(c2, 'flour').needText, '1 1/2 kg');
  });
  test('pantryCoverage: unit conversion within family and via catalog (cup, piece)', function () {
    var c = cov([['milk', 1, 'cup'], ['flour', 1, 'cup'], ['onion', 2, ''], ['rice', 500, 'g']],
      { milk: { have: true, qty: 500, unit: 'ml' }, flour: { have: true, qty: 100, unit: 'g' }, onion: { have: true, qty: 400, unit: 'g' }, rice: { have: true, qty: 2, unit: 'cup' } }, 4);
    eq(stat(c, 'milk').status, 'have', 'ml vs cup');
    eq(stat(c, 'flour').status, 'partial'); eq(stat(c, 'flour').needText, '240 ml'); eq(stat(c, 'flour').shortText, '48 ml', '1 cup = 125 g, pantry 100 g: short 0.2 cup, shown in the recipe unit family like the grocery list');
    eq(stat(c, 'onion').status, 'have', '2 pieces = 300 g <= 400 g');
    eq(stat(c, 'rice').status, 'partial', '2 cups rice = 370 g < 500 g'); eq(stat(c, 'rice').shortText, '130 g');
    var c2 = cov([['onion', 500, 'g']], { onion: { have: true, qty: 2, unit: '' } }); eq(stat(c2, 'onion').shortText, '200 g');
    var c3 = cov([['flour', 453.592, 'g']], { flour: { have: true, qty: 1, unit: 'lb' } }); eq(stat(c3, 'flour').status, 'have', 'lb');
  });
  test('pantryCoverage: always in stock, missing, have:false', function () {
    var c = cov([['salt', 5, 'g'], ['sugar', 200, 'g'], ['flour', 100, 'g']], { salt: { have: true }, flour: { have: false, qty: 500, unit: 'g' } });
    eq(stat(c, 'salt').status, 'always'); eq(stat(c, 'salt').haveText, 'always in stock');
    eq(stat(c, 'sugar').status, 'missing'); eq(stat(c, 'sugar').shortText, '200 g');
    eq(stat(c, 'flour').status, 'missing', 'have:false ignored');
    eq(c.counts, { total: 3, have: 0, partial: 0, always: 1, missing: 2, unknown: 0, inPantry: 1 });
    eq(c.summary, '1 of 3 in pantry · 2 not in pantry');
    eq(stat(cov([['flour', 100, 'g']], { flour: { have: true, qty: 0, unit: 'g' } }), 'flour').status, 'missing', 'zero stock');
  });
  test('pantryCoverage: uncounted, incompatible and quantity-less lines are unknown or in-pantry', function () {
    var c = cov([['salt', null, 'to taste'], ['pepper', 1, 'pinch'], ['olive-oil', 100, 'ml'], ['garlic', null, '']], {});
    eq(c.items.length, 4); eq(stat(c, 'salt').status, 'unknown'); eq(stat(c, 'salt').needText, 'to taste'); eq(stat(c, 'pepper').needText, '1 pinch');
    eq(stat(c, 'olive-oil').status, 'missing'); eq(stat(c, 'garlic').needText, 'as needed'); eq(c.counts.unknown, 3);
    var c2 = cov([['salt', null, 'to taste'], ['pepper', 1, 'pinch'], ['garlic', null, '']], { salt: { have: true, qty: 300, unit: 'g' }, pepper: { have: true }, garlic: { have: true, qty: 2, unit: 'clove' } });
    eq(stat(c2, 'salt').status, 'have'); eq(stat(c2, 'pepper').status, 'always'); eq(stat(c2, 'garlic').status, 'have');
    var c3 = cov([['olive-oil', 100, 'ml']], { 'olive-oil': { have: true, qty: 200, unit: 'g' } });
    eq(stat(c3, 'olive-oil').status, 'unknown', 'no volume<->mass conversion for oil'); ok(/cannot be compared/.test(stat(c3, 'olive-oil').note));
    eq(stat(cov([['salt', 5, 'g']], { salt: { have: true, qty: 1, unit: 'pinch' } }), 'salt').status, 'unknown', 'uncounted pantry unit');
  });
  test('pantryCoverage: fractional servings scale like the grocery list', function () {
    var ings = [['flour', 800, 'g']], p = { flour: { have: true, qty: 250, unit: 'g' } };
    var one = cov(ings, p, 1); eq(stat(one, 'flour').needText, '200 g'); eq(stat(one, 'flour').status, 'have');
    var onehalf = cov(ings, p, 1.5); eq(stat(onehalf, 'flour').needText, '300 g'); eq(stat(onehalf, 'flour').shortText, '50 g');
    var half = cov([['egg', 3, '']], { egg: { have: true, qty: 1, unit: '' } }, 0.5); eq(stat(half, 'egg').needText, '1', '0.75 eggs round up to 1'); eq(stat(half, 'egg').status, 'have');
    eq(stat(cov(ings, p, undefined), 'flour').needText, '800 g', 'default = recipe servings');
    eq(stat(cov(ings, p, 0), 'flour').needText, '800 g', 'invalid servings fall back');
  });
  test('pantryCoverage: changing servings flips the status', function () {
    var ings = [['flour', 400, 'g']], p = { flour: { have: true, qty: 500, unit: 'g' } };
    eq(stat(cov(ings, p, 2, 2), 'flour').status, 'have');
    var four = cov(ings, p, 4, 2); eq(stat(four, 'flour').status, 'partial'); eq(stat(four, 'flour').shortText, '300 g');
    var eight = cov(ings, p, 8, 2); eq(stat(eight, 'flour').shortText, '1.1 kg'); eq(stat(eight, 'flour').needText, '1.6 kg');
    eq(stat(cov(ings, p, 1, 2), 'flour').status, 'have', 'fewer servings');
  });
  test('pantryCoverage: empty pantry, no ingredients, duplicate lines, purity', function () {
    var c = cov([['flour', 800, 'g'], ['onion', 2, '']], {});
    eq(c.counts, { total: 2, have: 0, partial: 0, always: 0, missing: 2, unknown: 0, inPantry: 0 }); eq(c.summary, '0 of 2 in pantry · 2 not in pantry');
    var z = cov([], { flour: { have: true } }); eq(z.items, []); eq(z.counts.total, 0); eq(z.summary, 'No ingredients to check');
    var none = ENGINE.pantryCoverage(ENGINE.defaultState({ empty: true }), null); eq(none.counts.total, 0);
    var d = cov([['flour', 200, 'g'], ['flour', 1, 'cup'], ['flour', 0, 'g']], { flour: { have: true, qty: 300, unit: 'g' } });
    eq(d.items.length, 1, 'duplicate lines merge, zero line skipped'); eq(stat(d, 'flour').needText, '325 g'); eq(stat(d, 'flour').shortText, '25 g');
    var s = mk([R('a', 4, [['flour', 800, 'g']])], {}, function (st) { st.pantry.flour = { have: true, qty: 500, unit: 'g' }; });
    var before = JSON.stringify(s); ENGINE.pantryCoverage(s, s.recipes.a, 2); eq(JSON.stringify(s), before, 'inputs untouched');
    var imp = mk([R('a', 1, [['flour', 1, 'lb']])], {}, function (st) { st.settings.unitSystem = 'imperial'; st.pantry.flour = { have: true, qty: 200, unit: 'g' }; });
    eq(ENGINE.pantryCoverage(imp, imp.recipes.a).items[0].needText, '1 lb', 'respects the unit system');
  });

  function run() {
    var results = tests.map(function (t) {
      try { t.fn(); return { name: t.name, pass: true, error: null }; }
      catch (e) { return { name: t.name, pass: false, error: String(e && e.message || e) }; }
    });
    if (typeof console !== 'undefined') {
      var failed = results.filter(function (r) { return !r.pass; }).length;
      console.log('[tests] ' + (results.length - failed) + '/' + results.length + ' passed');
    }
    return results;
  }
  return { run: run, count: function () { return tests.length; } };
})();
