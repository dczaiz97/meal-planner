/* ===== SEED ===== */
const SEED = (function () {
  // [id, name, aisle, family, aliases, conversions]
  var P = function (g) { return { pieceToGrams: g }; };
  var C = function (g) { return { cupToGrams: g }; };
  var rows = [
    // produce
    ['onion', 'Onion', 'produce', 'count', ['onions', 'yellow onion', 'brown onion'], P(150)],
    ['red-onion', 'Red onion', 'produce', 'count', ['red onions'], P(150)],
    ['garlic', 'Garlic', 'produce', 'count', ['garlic clove', 'garlic cloves', 'cloves garlic']],
    ['ginger', 'Ginger', 'produce', 'mass', ['fresh ginger', 'root ginger']],
    ['carrot', 'Carrot', 'produce', 'count', ['carrots'], P(60)],
    ['celery', 'Celery', 'produce', 'count', ['celery stalk', 'celery stalks']],
    ['potato', 'Potato', 'produce', 'mass', ['potatoes'], P(170)],
    ['sweet-potato', 'Sweet potato', 'produce', 'mass', ['sweet potatoes', 'yam'], P(200)],
    ['tomato', 'Tomato', 'produce', 'count', ['tomatoes', 'roma tomato', 'fresh tomato'], P(125)],
    ['bell-pepper', 'Bell pepper', 'produce', 'count', ['bell peppers', 'capsicum', 'red pepper', 'green pepper'], P(150)],
    ['cucumber', 'Cucumber', 'produce', 'count', ['cucumbers'], P(300)],
    ['zucchini', 'Zucchini', 'produce', 'count', ['zucchinis', 'courgette', 'courgettes'], P(200)],
    ['broccoli', 'Broccoli', 'produce', 'mass', ['broccoli florets']],
    ['cauliflower', 'Cauliflower', 'produce', 'mass', []],
    ['spinach', 'Spinach', 'produce', 'mass', ['baby spinach'], C(30)],
    ['lettuce', 'Lettuce', 'produce', 'count', ['romaine', 'iceberg lettuce', 'romaine lettuce']],
    ['kale', 'Kale', 'produce', 'mass', []],
    ['mushroom', 'Mushrooms', 'produce', 'mass', ['mushroom', 'button mushrooms', 'cremini mushrooms']],
    ['avocado', 'Avocado', 'produce', 'count', ['avocados'], P(170)],
    ['lemon', 'Lemon', 'produce', 'count', ['lemons'], P(60)],
    ['lime', 'Lime', 'produce', 'count', ['limes'], P(45)],
    ['apple', 'Apple', 'produce', 'count', ['apples'], P(180)],
    ['banana', 'Banana', 'produce', 'count', ['bananas'], P(120)],
    ['orange', 'Orange', 'produce', 'count', ['oranges'], P(150)],
    ['berries', 'Fresh berries', 'produce', 'mass', ['strawberries', 'blueberries', 'raspberries']],
    ['scallion', 'Scallion', 'produce', 'count', ['scallions', 'green onion', 'green onions', 'spring onion', 'spring onions']],
    ['cilantro', 'Cilantro', 'produce', 'count', ['coriander', 'fresh coriander', 'fresh cilantro']],
    ['parsley', 'Parsley', 'produce', 'count', ['fresh parsley']],
    ['basil', 'Basil', 'produce', 'count', ['fresh basil']],
    ['thyme', 'Fresh thyme', 'produce', 'count', ['thyme']],
    ['rosemary', 'Fresh rosemary', 'produce', 'count', ['rosemary']],
    ['chili-pepper', 'Chili pepper', 'produce', 'count', ['jalapeno', 'jalapeño', 'red chili', 'chilli']],
    ['green-beans', 'Green beans', 'produce', 'mass', ['string beans']],
    ['cabbage', 'Cabbage', 'produce', 'mass', []],
    ['eggplant', 'Eggplant', 'produce', 'count', ['aubergine'], P(300)],
    ['corn', 'Corn on the cob', 'produce', 'count', ['sweetcorn', 'corn cob']],
    // meat
    ['chicken-breast', 'Chicken breast', 'meat', 'mass', ['chicken breasts', 'boneless chicken breast'], P(200)],
    ['chicken-thigh', 'Chicken thighs', 'meat', 'mass', ['chicken thigh', 'boneless chicken thighs'], P(120)],
    ['ground-beef', 'Ground beef', 'meat', 'mass', ['minced beef', 'beef mince', 'mince']],
    ['beef-steak', 'Beef steak', 'meat', 'mass', ['steak', 'sirloin steak']],
    ['pork-chop', 'Pork chops', 'meat', 'mass', ['pork chop']],
    ['bacon', 'Bacon', 'meat', 'mass', ['bacon strips']],
    ['sausage', 'Sausages', 'meat', 'mass', ['sausage', 'italian sausage']],
    ['ground-turkey', 'Ground turkey', 'meat', 'mass', ['minced turkey']],
    // seafood
    ['salmon', 'Salmon fillet', 'seafood', 'mass', ['salmon', 'salmon fillets']],
    ['shrimp', 'Shrimp', 'seafood', 'mass', ['prawns', 'prawn']],
    ['white-fish', 'White fish fillet', 'seafood', 'mass', ['cod', 'haddock', 'tilapia']],
    // dairy
    ['milk', 'Milk', 'dairy', 'volume', ['whole milk', 'full-fat milk'], C(245)],
    ['butter', 'Butter', 'dairy', 'mass', ['unsalted butter'], C(227)],
    ['egg', 'Eggs', 'dairy', 'count', ['egg', 'large egg', 'large eggs'], P(50)],
    ['cheddar', 'Cheddar cheese', 'dairy', 'mass', ['cheddar', 'shredded cheddar', 'grated cheddar'], C(113)],
    ['parmesan', 'Parmesan', 'dairy', 'mass', ['parmigiano', 'grated parmesan', 'parmesan cheese'], C(100)],
    ['mozzarella', 'Mozzarella', 'dairy', 'mass', ['mozzarella cheese']],
    ['feta', 'Feta cheese', 'dairy', 'mass', ['feta']],
    ['yogurt', 'Yogurt', 'dairy', 'mass', ['plain yogurt', 'greek yogurt', 'yoghurt'], C(245)],
    ['sour-cream', 'Sour cream', 'dairy', 'mass', [], C(230)],
    ['cream', 'Heavy cream', 'dairy', 'volume', ['cream', 'double cream', 'whipping cream']],
    ['cream-cheese', 'Cream cheese', 'dairy', 'mass', []],
    // bakery
    ['bread', 'Bread', 'bakery', 'count', ['sliced bread', 'sandwich bread']],
    ['tortilla', 'Tortillas', 'bakery', 'count', ['tortilla', 'flour tortillas', 'wraps']],
    ['pita', 'Pita bread', 'bakery', 'count', ['pita', 'pitas']],
    ['burger-bun', 'Burger buns', 'bakery', 'count', ['burger bun', 'buns', 'hamburger buns']],
    ['bagel', 'Bagels', 'bakery', 'count', ['bagel']],
    // frozen
    ['frozen-peas', 'Frozen peas', 'frozen', 'mass', ['peas']],
    ['frozen-corn', 'Frozen corn', 'frozen', 'mass', ['frozen sweetcorn']],
    ['frozen-berries', 'Frozen berries', 'frozen', 'mass', ['frozen fruit']],
    // grains
    ['pasta', 'Pasta', 'grains', 'mass', ['spaghetti', 'penne', 'fusilli', 'macaroni']],
    ['rice', 'Rice', 'grains', 'mass', ['white rice', 'basmati rice', 'jasmine rice', 'arborio rice', 'long grain rice'], C(185)],
    ['quinoa', 'Quinoa', 'grains', 'mass', [], C(170)],
    ['oats', 'Rolled oats', 'grains', 'mass', ['oats', 'oatmeal', 'porridge oats'], C(90)],
    ['couscous', 'Couscous', 'grains', 'mass', [], C(180)],
    ['noodles', 'Noodles', 'grains', 'mass', ['egg noodles', 'rice noodles', 'ramen']],
    ['lentils', 'Lentils', 'grains', 'mass', ['red lentils', 'green lentils', 'brown lentils'], C(192)],
    // canned
    ['canned-tomatoes', 'Canned tomatoes', 'canned', 'mass', ['diced tomatoes', 'crushed tomatoes', 'tinned tomatoes', 'chopped tomatoes']],
    ['tomato-paste', 'Tomato paste', 'canned', 'volume', ['tomato puree', 'tomato purée']],
    ['chickpeas', 'Chickpeas', 'canned', 'mass', ['garbanzo beans', 'canned chickpeas']],
    ['black-beans', 'Black beans', 'canned', 'mass', ['canned black beans']],
    ['kidney-beans', 'Kidney beans', 'canned', 'mass', ['red kidney beans', 'canned kidney beans']],
    ['coconut-milk', 'Coconut milk', 'canned', 'volume', ['canned coconut milk']],
    ['chicken-stock', 'Chicken stock', 'canned', 'volume', ['chicken broth', 'chicken stock cube']],
    ['vegetable-stock', 'Vegetable stock', 'canned', 'volume', ['vegetable broth', 'veggie stock']],
    ['canned-tuna', 'Canned tuna', 'canned', 'mass', ['tuna', 'tinned tuna']],
    ['olives', 'Olives', 'canned', 'mass', ['black olives', 'green olives', 'kalamata olives']],
    // baking
    ['flour', 'All-purpose flour', 'baking', 'mass', ['flour', 'plain flour', 'ap flour'], C(125)],
    ['sugar', 'Sugar', 'baking', 'mass', ['white sugar', 'granulated sugar', 'caster sugar'], C(200)],
    ['brown-sugar', 'Brown sugar', 'baking', 'mass', [], C(213)],
    ['baking-powder', 'Baking powder', 'baking', 'mass', []],
    ['baking-soda', 'Baking soda', 'baking', 'mass', ['bicarbonate of soda', 'bicarb']],
    ['vanilla', 'Vanilla extract', 'baking', 'volume', ['vanilla', 'vanilla essence']],
    ['cocoa', 'Cocoa powder', 'baking', 'mass', ['cacao powder'], C(85)],
    ['breadcrumbs', 'Breadcrumbs', 'baking', 'mass', ['bread crumbs', 'panko'], C(108)],
    ['cornstarch', 'Cornstarch', 'baking', 'mass', ['corn starch', 'cornflour'], C(128)],
    ['honey', 'Honey', 'baking', 'mass', [], C(340)],
    ['maple-syrup', 'Maple syrup', 'baking', 'volume', []],
    // spices
    ['salt', 'Salt', 'spices', 'mass', ['sea salt', 'kosher salt', 'table salt']],
    ['black-pepper', 'Black pepper', 'spices', 'mass', ['pepper', 'ground black pepper']],
    ['paprika', 'Paprika', 'spices', 'mass', ['smoked paprika']],
    ['cumin', 'Cumin', 'spices', 'mass', ['ground cumin']],
    ['chili-flakes', 'Chili flakes', 'spices', 'mass', ['red pepper flakes', 'chilli flakes', 'crushed red pepper']],
    ['oregano', 'Dried oregano', 'spices', 'mass', ['oregano']],
    ['cinnamon', 'Cinnamon', 'spices', 'mass', ['ground cinnamon']],
    ['curry-powder', 'Curry powder', 'spices', 'mass', []],
    ['turmeric', 'Turmeric', 'spices', 'mass', ['ground turmeric']],
    ['garam-masala', 'Garam masala', 'spices', 'mass', []],
    ['bay-leaf', 'Bay leaves', 'spices', 'count', ['bay leaf']],
    ['cayenne', 'Cayenne pepper', 'spices', 'mass', ['cayenne']],
    // condiments
    ['olive-oil', 'Olive oil', 'condiments', 'volume', ['extra virgin olive oil', 'evoo']],
    ['vegetable-oil', 'Vegetable oil', 'condiments', 'volume', ['cooking oil', 'canola oil', 'sunflower oil']],
    ['soy-sauce', 'Soy sauce', 'condiments', 'volume', ['tamari']],
    ['vinegar', 'Vinegar', 'condiments', 'volume', ['white vinegar', 'white wine vinegar', 'balsamic vinegar', 'red wine vinegar']],
    ['mustard', 'Mustard', 'condiments', 'volume', ['dijon mustard', 'dijon']],
    ['mayonnaise', 'Mayonnaise', 'condiments', 'volume', ['mayo']],
    ['ketchup', 'Ketchup', 'condiments', 'volume', ['tomato ketchup']],
    ['hot-sauce', 'Hot sauce', 'condiments', 'volume', ['sriracha', 'tabasco']],
    ['peanut-butter', 'Peanut butter', 'condiments', 'mass', [], C(258)],
    ['tahini', 'Tahini', 'condiments', 'volume', []],
    ['sesame-oil', 'Sesame oil', 'condiments', 'volume', ['toasted sesame oil']],
    ['salsa', 'Salsa', 'condiments', 'volume', ['tomato salsa']],
    ['worcestershire', 'Worcestershire sauce', 'condiments', 'volume', ['worcester sauce']],
    // beverages
    ['coffee', 'Coffee', 'beverages', 'mass', ['ground coffee', 'coffee beans']],
    ['tea', 'Tea bags', 'beverages', 'count', ['tea', 'teabags']],
    ['orange-juice', 'Orange juice', 'beverages', 'volume', ['oj']],
    // other
    ['almonds', 'Almonds', 'other', 'mass', ['sliced almonds', 'almond']],
    ['walnuts', 'Walnuts', 'other', 'mass', ['walnut']],
    ['raisins', 'Raisins', 'other', 'mass', ['sultanas']],
    ['tofu', 'Tofu', 'other', 'mass', ['firm tofu']],
    ['sesame-seeds', 'Sesame seeds', 'other', 'mass', ['sesame']]
  ];

  var ingredients = rows.map(function (r) {
    var o = { id: r[0], name: r[1], aliases: r[4].slice(), aisle: r[2], family: r[3] };
    if (r[5]) o.conversions = JSON.parse(JSON.stringify(r[5]));
    return o;
  });

  // [ingredientId, qty|null, unit, note?]
  function R(id, name, description, servings, prepMin, cookMin, tags, steps, ings) {
    return {
      id: id, name: name, description: description, servings: servings,
      prepMin: prepMin, cookMin: cookMin, tags: tags, steps: steps, updatedAt: 0,
      ingredients: ings.map(function (i) {
        var o = { ingredientId: i[0], qty: i[1], unit: i[2] };
        if (i[3]) o.note = i[3];
        return o;
      })
    };
  }

  var recipes = [
    R('r-bolognese', 'Spaghetti Bolognese', 'Classic slow-simmered meat sauce over spaghetti.', 4, 15, 45, ['dinner', 'pasta', 'beef'],
      ['Soften chopped onion, carrot and celery in olive oil.', 'Brown the beef, add garlic, tomato paste, tomatoes and oregano.', 'Simmer 30 minutes; cook pasta and serve with parmesan.'],
      [['ground-beef', 500, 'g'], ['onion', 1, ''], ['garlic', 3, 'clove'], ['carrot', 1, ''], ['celery', 1, 'stalk'],
       ['canned-tomatoes', 800, 'g'], ['tomato-paste', 2, 'tbsp'], ['pasta', 400, 'g', 'spaghetti'], ['olive-oil', 2, 'tbsp'],
       ['oregano', 1, 'tsp'], ['parmesan', 50, 'g', 'grated'], ['salt', null, 'to taste']]),
    R('r-stirfry', 'Chicken Stir-Fry', 'Quick weeknight stir-fry with crisp vegetables.', 4, 15, 15, ['dinner', 'chicken', 'quick'],
      ['Slice chicken and toss with cornstarch and soy sauce.', 'Stir-fry chicken, then vegetables, garlic and ginger.', 'Finish with sesame oil; serve over rice.'],
      [['chicken-breast', 600, 'g'], ['bell-pepper', 2, ''], ['broccoli', 300, 'g'], ['onion', 1, ''], ['garlic', 2, 'clove'],
       ['ginger', 20, 'g'], ['soy-sauce', 3, 'tbsp'], ['vegetable-oil', 1, 'tbsp'], ['rice', 300, 'g'],
       ['sesame-oil', 1, 'tsp'], ['cornstarch', 1, 'tbsp']]),
    R('r-chili', 'Veggie Chili', 'Hearty three-bean chili that freezes well.', 6, 15, 40, ['dinner', 'vegetarian', 'batch'],
      ['Sweat onion, pepper and carrot in oil; add garlic and spices.', 'Add tomatoes and beans; simmer 30 minutes.', 'Season and top with cilantro.'],
      [['onion', 2, ''], ['garlic', 4, 'clove'], ['bell-pepper', 1, ''], ['carrot', 2, ''], ['canned-tomatoes', 800, 'g'],
       ['kidney-beans', 400, 'g'], ['black-beans', 400, 'g'], ['cumin', 2, 'tsp'], ['paprika', 1, 'tsp'],
       ['chili-flakes', null, 'pinch'], ['olive-oil', 1, 'tbsp'], ['salt', null, 'to taste'], ['cilantro', 0.5, 'bunch']]),
    R('r-greek-salad', 'Greek Salad', 'Crunchy salad with feta and oregano.', 2, 10, 0, ['lunch', 'vegetarian', 'quick'],
      ['Chop cucumber, tomatoes and red onion.', 'Toss with olives, olive oil, lemon juice and oregano.', 'Top with feta.'],
      [['cucumber', 1, ''], ['tomato', 3, ''], ['red-onion', 0.5, ''], ['feta', 150, 'g'], ['olives', 60, 'g'],
       ['olive-oil', 3, 'tbsp'], ['oregano', 1, 'tsp'], ['lemon', 1, ''], ['salt', null, 'to taste']]),
    R('r-pancakes', 'Fluffy Pancakes', 'Weekend breakfast pancakes.', 4, 10, 15, ['breakfast', 'vegetarian'],
      ['Whisk dry ingredients; whisk milk, egg and melted butter.', 'Combine gently and rest 5 minutes.', 'Cook on a buttered pan until golden.'],
      [['flour', 1.5, 'cup'], ['milk', 1.25, 'cup'], ['egg', 1, ''], ['baking-powder', 3, 'tsp'], ['butter', 3, 'tbsp'],
       ['sugar', 2, 'tbsp'], ['salt', 0.5, 'tsp'], ['maple-syrup', 4, 'tbsp', 'to serve']]),
    R('r-salmon', 'Salmon with Roasted Vegetables', 'Sheet-pan salmon, potatoes and zucchini.', 2, 15, 25, ['dinner', 'fish'],
      ['Roast potatoes and zucchini with oil and garlic for 15 minutes.', 'Add salmon and lemon; roast 12 minutes more.'],
      [['salmon', 300, 'g'], ['potato', 400, 'g'], ['zucchini', 1, ''], ['lemon', 1, ''], ['garlic', 2, 'clove'],
       ['olive-oil', 2, 'tbsp'], ['thyme', 2, 'sprig'], ['salt', null, 'to taste'], ['black-pepper', null, 'to taste']]),
    R('r-curry', 'Chicken Curry', 'Creamy coconut chicken curry with spinach.', 4, 15, 30, ['dinner', 'chicken'],
      ['Fry onion, garlic and ginger; stir in curry powder.', 'Add chicken, tomatoes and coconut milk; simmer 20 minutes.', 'Stir in spinach; serve with rice and cilantro.'],
      [['chicken-thigh', 700, 'g'], ['onion', 1, ''], ['garlic', 3, 'clove'], ['ginger', 15, 'g'], ['curry-powder', 2, 'tbsp'],
       ['coconut-milk', 400, 'ml'], ['canned-tomatoes', 400, 'g'], ['rice', 300, 'g'], ['spinach', 100, 'g'],
       ['cilantro', 0.5, 'bunch'], ['vegetable-oil', 1, 'tbsp'], ['salt', null, 'to taste']]),
    R('r-tacos', 'Beef Tacos', 'Seasoned beef tacos with fresh toppings.', 4, 15, 15, ['dinner', 'beef', 'quick'],
      ['Brown beef with garlic, cumin and paprika.', 'Warm tortillas; chop lettuce, tomato and onion.', 'Assemble with cheese, sour cream, salsa and lime.'],
      [['ground-beef', 400, 'g'], ['tortilla', 8, ''], ['onion', 1, ''], ['tomato', 2, ''], ['lettuce', 0.5, ''],
       ['cheddar', 100, 'g', 'grated'], ['sour-cream', 100, 'g'], ['cumin', 1, 'tsp'], ['paprika', 1, 'tsp'],
       ['lime', 1, ''], ['garlic', 2, 'clove'], ['salsa', 0.5, 'cup']]),
    R('r-omelette', 'Veggie Omelette', 'Fast protein-rich breakfast.', 2, 5, 10, ['breakfast', 'vegetarian', 'quick'],
      ['Saute pepper, onion and spinach in butter.', 'Pour in beaten eggs; add cheese and fold.'],
      [['egg', 4, ''], ['onion', 0.5, ''], ['bell-pepper', 1, ''], ['spinach', 50, 'g'], ['cheddar', 40, 'g'],
       ['butter', 1, 'tbsp'], ['salt', null, 'to taste'], ['black-pepper', null, 'to taste']]),
    R('r-risotto', 'Mushroom Risotto', 'Creamy risotto with parmesan.', 4, 10, 35, ['dinner', 'vegetarian'],
      ['Saute mushrooms; set aside.', 'Toast rice with onion and garlic; add hot stock a ladle at a time.', 'Stir in mushrooms, butter and parmesan.'],
      [['rice', 300, 'g', 'arborio'], ['mushroom', 300, 'g'], ['onion', 1, ''], ['garlic', 2, 'clove'], ['vegetable-stock', 1, 'l'],
       ['parmesan', 60, 'g'], ['butter', 30, 'g'], ['olive-oil', 1, 'tbsp'], ['salt', null, 'to taste'], ['black-pepper', null, 'to taste']])
  ];

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  return {
    ingredients: ingredients,
    recipes: recipes,
    catalogMap: function () {
      var m = {}; ingredients.forEach(function (i) { m[i.id] = clone(i); }); return m;
    },
    recipeMap: function () {
      var m = {}; recipes.forEach(function (r) { var c = clone(r); c.updatedAt = Date.now(); m[r.id] = c; }); return m;
    }
  };
})();
