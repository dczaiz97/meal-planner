# Meal Planner: User Guide

Meal Planner runs in your web browser and works offline. Everything you enter is saved in this browser on this computer.

## First steps

Open `index.html`. The first time, sample recipes are loaded so you can try things out. Use the top bar (Planner, Recipes, Grocery, Pantry, Settings) to move around. The moon/sun button switches theme.

## Add a recipe

1. Go to **Recipes** and choose to add a new recipe.
2. Fill in the name, servings, times, tags and a short description.
3. Under **Ingredients**, type a quantity, pick a unit and type the ingredient name. Pick a match from the suggestions, or type a new name.
   - Quantities accept `2`, `0.5`, `1 1/2`, `½` and `1½`. Leave quantity empty for "as needed".
   - Use units like `g`, `kg`, `ml`, `tbsp`, `cup`, or leave the unit blank for whole items (2 onions). `pinch` and `to taste` are listed without a total.
   - Use the optional note for things like "finely chopped".
4. A name the app does not know is a **new ingredient**. When you save you are asked which aisle it belongs to, so it lands in the right grocery section.
5. Add steps; use the up/down buttons to reorder.
6. **Save recipe**.

On a recipe page you can scale the servings with the + and - buttons, **Duplicate** it, edit it, or **Delete** it. If the recipe is planned, you are warned and its planned meals are removed with it.

## Plan the week

- **Drag** a recipe from the Recipes panel onto a day/meal slot. Drag a planned meal to another slot to move it. On a touch screen, press and hold a meal, then drag.
- Or press **+ Add** in a slot, search, set servings and pick a recipe. This works everywhere, including with the keyboard.
- The **...** button on a planned meal lets you **mark it as cooked**, **change servings**, **move** it, or **remove** it. A slot can hold several recipes.
- Use the arrows and **Today** to change week. **Copy week...** copies the whole week to another week; the copy icon on a day copies that day.
- Changing servings scales the ingredient amounts on the grocery list.

Removing or copying shows a message with **Undo**.

## Mark a meal as cooked

Open the **...** menu on a planned meal and choose **Mark as cooked** (with the keyboard: focus the button, press Enter, then Enter on the first item). The app takes the ingredients out of your Pantry, scaled by the meal's servings compared with the recipe's servings (8 servings of a 4-serving recipe takes double). A message tells you what happened, for example "Deducted 4 ingredients from pantry; 1 skipped (1 not in pantry); 1 always in stock", and offers **Undo**.

- Only Pantry items that have a quantity go down. Units convert (g/kg/oz/lb, ml/tsp/tbsp/cup, and between families when the ingredient has a known conversion such as cups to grams). Amounts are rounded up slightly, like the grocery list, and never go below zero; an item that reaches zero is removed from the Pantry.
- Items marked "any amount" (always in stock) are never changed. Ingredients that are not in the Pantry, have no amount ("to taste", "pinch") or cannot be converted to the Pantry's unit are skipped and counted in the message.
- A cooked meal shows a check mark and the word **Cooked** on a muted card, and the week summary counts cooked meals.
- **Mark as not cooked** puts back exactly what was taken (an item that had been used up is recreated). You can also use Undo right after marking.
- Cooked meals are **not** on the Grocery list (their ingredients already came out of the Pantry); the list says how many cooked meals are left out.
- You cannot change the servings of a cooked meal: mark it as not cooked first. Moving a cooked meal keeps it cooked. Removing a cooked meal does not put anything back (the food was eaten). Copying a day or week does not copy the cooked state.

Limitations: you mark meals yourself, leftovers are not tracked, and Pantry quantities only go down through this feature or when you edit them.

## See what your Pantry already covers

While you plan, the app can show which ingredients of a recipe you already have in the Pantry. It needs at least one Pantry item (with an empty Pantry every badge would say "0 of N", so they stay hidden).

- **When adding a meal (+ Add):** each recipe shows a badge such as **Pantry 5/9** (ingredients in the Pantry, including "always in stock" ones) and, if some are only partly covered, **2 partial**. Press **Pantry check** on a recipe to open its list: *In pantry*, *Partly in pantry*, *Not in pantry* and *Can't check*, each with amounts like "need 500 g - pantry has 300 g - short 200 g". The list uses the number in the **Servings** box, so type 8 and watch the statuses change. Use **Order > Most pantry-ready first** to put the recipes you can nearly cook from the Pantry on top.
- **Recipes panel in the Planner:** each recipe has a small "7/9 in pantry" badge (at the recipe's own servings).
- **On a planned meal:** the ... menu has **Pantry check...**, which shows the same list at the servings you planned. For a meal already marked as cooked, the dialog reminds you that its ingredients were already taken out of the Pantry.
- **On a recipe page:** the Ingredients card has **Show pantry status**, which marks every ingredient with a check, half-circle, cross or question mark plus words, for the servings you have scaled to, and a legend with a link to the Pantry.

How to read it: *In pantry* means the Pantry covers the amount (units convert, for example kg to g or cups to grams when the ingredient has a known conversion). *Always in stock* is a Pantry item without a quantity. *Can't check* means there is no amount to compare ("to taste") or the Pantry unit cannot be converted (oil in grams versus millilitres).

Important: each recipe is checked **on its own** against the Pantry. If two planned meals both need your 500 g of flour, each one will say it is covered. The Grocery list is what adds the whole week together. Nothing here changes your Pantry or the plan.


## Read the grocery list

Open **Grocery**. It shows the visible week by default; choose **Custom dates** for another range.

- Amounts for the same ingredient are **merged** across recipes (200 g plus 0.3 kg shows as 500 g) and rounded up so you never under-buy. Whole items are always rounded up.
- If the same ingredient appears in different kinds of units that cannot be safely converted (for example "2 onions" and "200 g onion"), you get two lines rather than a guess.
- **Sources** shows which recipes, days and meals each amount comes from.
- Tick a line when it is **bought**. If you later plan more meals so you need more, the line unticks itself and says "Need N more (bought M)". **Clear bought** unticks them all.
- **I have this** moves a line to the **Already have** section; use the button there to put it back.
- **Confirm purchase** (in Already have, on lines you marked with I have this): once you have really bought the item, press it to add the amount to your Pantry. The line then shows "In pantry". **Confirm all (N)** does it for every marked item after a confirmation question. A toast offers **Undo** (one step). See "Confirm a purchase" below.
- If your pantry covers only part of an item, the line shows the reduced amount to buy and a note.
- Change an item's **aisle** with its aisle selector; this is remembered.
- **Add an item** adds your own line (milk, batteries) to an aisle.
- The unit system (metric or imperial) comes from Settings.

## Pantry

Pantry holds things you keep at home. Items you confirm as purchased on the Grocery page also appear here with their quantities. Add an item by typing its name. Leave the quantity empty ("any amount") to treat it as always in stock, so it never appears on the list. Enter a quantity and unit and only the shortfall is listed. Remove an item with the trash button. Marking a planned meal as cooked deducts its ingredients from these quantities.

## Confirm a purchase

While shopping, press **I have this** on items you picked up. They go to the collapsed **Already have** section marked "Marked as have". Press **Confirm purchase** on a line (or **Confirm all (N)**) to move it into your Pantry:

- The amount is added to the pantry quantity (for example 800 g flour bought gives 800 g in the Pantry; if the Pantry already had 1 kg, units are converted and it becomes 1.8 kg). Whole items are counted in whole pieces.
- If your pantry covered part of the need, only the part you had to buy is added.
- The item then shows in Already have as "In pantry" and no longer has a Confirm button. Next week, if you need less than you have, it is covered and not listed to buy.
- Items without an amount (for example "pepper, to taste") are added to the Pantry as "any amount" (always in stock), which hides them from every future list; edit or remove them on the Pantry page.
- Not added (and left as "Marked as have", with a message): an item whose Pantry unit cannot be converted (say Pantry holds pasta in cups but the list wants grams), an amountless item whose Pantry entry already has a quantity, and items you added manually.
- **Undo** in the toast reverses the whole confirmation (one step).
- The Pantry does not shrink when you cook. Quantities are only changed by confirming purchases or by editing them on the Pantry page, so adjust them now and then.

## Print, copy, export

On the Grocery page: **Print** (a clean one-column page), **Copy as text** (paste into a notes or chat app), **CSV** (spreadsheets; quantities as decimals like 0.5) or **JSON**.

## Settings and backup

- Week starts on Monday or Sunday (your grocery ticks and manual items move with the week; Undo is offered); metric or imperial; default servings; theme.
- **Export all data (JSON)** downloads a backup of everything. Do this regularly, and before clearing browser data.
- **Import from a backup file** replaces everything after you confirm, then reports any warnings. You can undo straight after.
- **Reset to sample data** and **Erase everything** are under Reset, and ask for confirmation. Both can be undone straight after.

## Keyboard tips

- Tab to a slot's **+ Add** button and press Enter; in the picker, type to search, Enter to choose, Down arrow to move into the list.
- On a planned meal, the **...** menu opens with Enter or Down arrow; use Up/Down/Home/End to move and Esc to close.
- Esc closes dialogs. Enter in a dialog field (including a closed drop-down) confirms. Esc in the planner recipe search clears it.
- Skip link at the top jumps to the main content.

## Troubleshooting

- **My data is missing.** Data is stored per browser and per profile, and a `file://` copy is separate from other browsers. Open the app in the browser you used before, or restore a backup under Settings. Clearing browser data also erases it.
- **"Browser storage is unavailable or full" banner.** Changes are not being saved and will be lost when you close the page. Export a backup (button in the banner), then free storage, allow storage for the page, or use a normal (not private) window.
- **"Your saved data could not be read" banner.** The stored data is damaged. Nothing you change is saved. Choose **Download raw data** to keep a copy, **Import a backup** to restore, or **Start fresh** to reset to sample data.
- **A recipe shows as deleted in the planner.** The meal refers to a removed recipe; remove that meal.
- **Something looks wrong.** Reload the page. Open `index.html#tests` to run the built-in self-tests.
