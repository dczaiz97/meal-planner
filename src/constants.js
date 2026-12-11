/* ===== CONSTANTS ===== */
const CONSTANTS = {
  SCHEMA_VERSION: 1,
  STORAGE_KEY: 'mealplanner.v1',
  EPS: 1e-6,

  // Aisles in store-walk order.
  AISLES: [
    { id: 'produce',    name: 'Produce' },
    { id: 'bakery',     name: 'Bakery' },
    { id: 'meat',       name: 'Meat & Poultry' },
    { id: 'seafood',    name: 'Seafood' },
    { id: 'dairy',      name: 'Dairy & Eggs' },
    { id: 'frozen',     name: 'Frozen' },
    { id: 'grains',     name: 'Pasta, Rice & Grains' },
    { id: 'canned',     name: 'Canned & Jarred' },
    { id: 'baking',     name: 'Baking & Sweeteners' },
    { id: 'spices',     name: 'Spices & Herbs' },
    { id: 'condiments', name: 'Oils, Sauces & Condiments' },
    { id: 'beverages',  name: 'Beverages' },
    { id: 'other',      name: 'Other' }
  ],

  MEAL_TYPES: ['breakfast', 'lunch', 'dinner'],
  FAMILIES: ['mass', 'volume', 'count'],

  DEFAULT_SETTINGS: { weekStart: 'mon', unitSystem: 'metric', defaultServings: 4, theme: 'auto' },

  // Standard units -> family and factor to base (mass: g, volume: ml). Piece/count is '' (not listed).
  UNITS: {
    g:       { family: 'mass',   toBase: 1 },
    kg:      { family: 'mass',   toBase: 1000 },
    oz:      { family: 'mass',   toBase: 28.3495 },
    lb:      { family: 'mass',   toBase: 453.592 },
    ml:      { family: 'volume', toBase: 1 },
    l:       { family: 'volume', toBase: 1000 },
    tsp:     { family: 'volume', toBase: 4.929 },
    tbsp:    { family: 'volume', toBase: 14.787 },
    cup:     { family: 'volume', toBase: 236.588 },
    'fl oz': { family: 'volume', toBase: 29.5735 }
  },

  // Units that mean "no countable amount" (listed once, no total).
  UNCOUNTED_UNITS: ['pinch', 'dash', 'to taste', 'as needed'],

  // alias (lowercase) -> canonical unit. '' means plain piece/count.
  UNIT_ALIASES: {
    gram: 'g', grams: 'g', gr: 'g', gm: 'g', gms: 'g',
    kilogram: 'kg', kilograms: 'kg', kilo: 'kg', kilos: 'kg', kgs: 'kg',
    ounce: 'oz', ounces: 'oz', ozs: 'oz',
    pound: 'lb', pounds: 'lb', lbs: 'lb',
    milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml', mls: 'ml', cc: 'ml',
    liter: 'l', liters: 'l', litre: 'l', litres: 'l', ls: 'l',
    teaspoon: 'tsp', teaspoons: 'tsp', tsps: 'tsp',
    tablespoon: 'tbsp', tablespoons: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', tbl: 'tbsp', tblsp: 'tbsp',
    cups: 'cup', c: 'cup',
    floz: 'fl oz', 'fluid ounce': 'fl oz', 'fluid ounces': 'fl oz',
    pc: '', pcs: '', piece: '', pieces: '', each: '', ea: '', whole: '', unit: '', units: '', item: '', items: '',
    pinches: 'pinch', dashes: 'dash', 'to-taste': 'to taste', totaste: 'to taste', 'as-needed': 'as needed'
  }
};
