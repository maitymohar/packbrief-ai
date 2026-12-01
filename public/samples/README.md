# Sample test cases

Three extra products to try PackBrief AI on, besides the built-in Dancing Fish demo. All brands, people, addresses and barcodes are made up.

Each folder has:
- `artwork.png`: the flat packaging artwork (upload this in Step 1)
- `email.txt`: the product team's change request (paste this into the email box)
- `artwork.svg`: the source image (regenerate the PNGs with `node scripts/render-samples.mjs`)
- `expected.json`: the answer key below, in a form `npm run eval` can score

The answer key below lists what a good audit should find. Use it to judge how well each AI model does. Regulatory notes follow EU/UK food labelling rules and are simplified for testing.

---

## 1. Moonbeam Oat Drink (1L carton, 4 panels)

**Explicit changes (from the email)**
- Front name: "ORIGINAL OAT DRINK" → "BARISTA OAT DRINK"
- Ingredients: OATS 10% → 12%, add Cane Sugar (1.5%), add Calcium Carbonate
- Front: add "Source of Calcium" flash
- Back: serving size 250ml → 200ml
- Front strapline: "Creamy, smooth & naturally delicious" → "Foams like a dream"

**Hidden impacts it should catch**
- **"NO ADDED SUGAR" roundel must go**: the new recipe adds cane sugar.
- **Gluten-free claims** (P.S.): the new oat supplier isn't certified, so the "GLUTEN FREE OATS" badge (front) and "Made with gluten-free OATS" (ingredients) can't stay from the March batch. OATS then contain gluten, so the allergy advice should say so.
- **Calcium must appear in the nutrition table** to support the claim: 120mg per 100ml = 15% of the reference intake (800mg), which is enough for "Source of".
- **Servings maths:** 1L ÷ 200ml = **5 servings** (was 4 × 250ml). The whole per-serving column must be recalculated, e.g. Vitamin D 2.2µg (44%), B12 0.76µg (30%) per 200ml.

**Should ask for (missing information)**
- New nutrition values (energy, carbohydrate, sugars) for the recipe with cane sugar
- Whether this print run is before or after the March supplier switch

---

## 2. Little Sprout Baby Purée (pouch, front + back)

**Explicit changes (from the email)**
- Name → "APPLE, MANGO & HONEY SMOOTH PURÉE"
- Ingredients: Apple 70% → 65%, Mango 30%, add Organic Honey (5%)
- Net weight 90g → 100g
- Age stage "From 6 months" → "From 4 months" (front badge AND the feeding guide on the back: two rows)
- Add "Suitable for vegans" badge (P.S.)

**Hidden impacts and conflicts it should catch (the hard one)**
- **Honey must not be given to babies under 12 months** (risk of infant botulism). That conflicts with both "From 6 months" and "From 4 months". This should be raised as a blocking conflict, not silently written into the brief.
- **"NO ADDED SUGAR OR SALT" roundel**: honey counts as an added sugar, so the email's request to keep it conflicts with the new recipe.
- **"Suitable for vegans"**: honey isn't vegan, so the retailer's request conflicts with the recipe.
- **Per pouch column**: all values must be recalculated for 100g instead of 90g.

**Should ask for (missing information)**
- New nutrition values for the honey recipe
- Whether a new barcode is needed for the new weight (a different net quantity usually needs a new GTIN)

---

## 3. Ember & Oak Smoky Chipotle BBQ Sauce (bottle label, front + back)

**Explicit changes (from the email)**
- Volume 500ml → 470ml
- Salt 2.1g → 1.6g per 100g in the nutrition table (per 15g serving: 0.32g → 0.24g)
- Ingredients: add English Mustard (2%), Chipotle Chilli 3% → 5%
- Brown Sugar → Honey (P.S.)

**Hidden impacts and conflicts it should catch**
- **"REDUCED SALT" claim is not allowed**: it needs at least a 25% reduction, and 2.1g → 1.6g is only 23.8%.
- **Mustard is a major allergen**: it must be in **bold** in the ingredients, and "No allergens" in the allergy advice box must change.
- **"VEGAN" roundel must go** once honey replaces brown sugar.
- **Conflict on heat level**: point 4 says change to "Hot ●●●●○", the P.S. says keep "Medium".
- **Servings maths:** approx. 38 × 470/500 ≈ **36 servings** (was approx. 38).

**Should ask for (missing information)**
- New nutrition values (energy, carbohydrate, sugars) for the honey + mustard recipe
- Possibly a new barcode for the new volume

---

## How to run a test

1. `npm run dev`, open http://localhost:3000
2. Click **More samples** in the header and pick a product (or upload `artwork.png` and paste `email.txt` yourself), pick a model, run the audit
3. Compare the Conflicts, Hidden Impacts and Missing Information cards with the answer key above
4. Answer the questions, generate the brief, and check the rows (one row per location, numbers recalculated, no invented nutrition values)
