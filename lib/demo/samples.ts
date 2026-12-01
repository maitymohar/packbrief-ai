/** The extra sample products in public/samples (fictional brands). Loaded from the header menu. */
export interface SampleProduct {
  id: string;
  name: string;
  tests: string;
  image: string;
  email: string;
  fileName: string;
}

export const SAMPLES: SampleProduct[] = [
  {
    id: "1-moonbeam-oat-drink",
    name: "Moonbeam Oat Drink (1L carton)",
    tests: "added sugar, gluten-free, calcium claim, servings",
    image: "/samples/1-moonbeam-oat-drink/artwork.png",
    email: "/samples/1-moonbeam-oat-drink/email.txt",
    fileName: "moonbeam-oat-drink-1l-artwork.png",
  },
  {
    id: "2-little-sprout-baby-puree",
    name: "Little Sprout Baby Purée (pouch)",
    tests: "honey for infants, vegan, no added sugar",
    image: "/samples/2-little-sprout-baby-puree/artwork.png",
    email: "/samples/2-little-sprout-baby-puree/email.txt",
    fileName: "little-sprout-apple-mango-90g-artwork.png",
  },
  {
    id: "3-ember-oak-bbq-sauce",
    name: "Ember & Oak BBQ Sauce (label)",
    tests: "reduced salt, new allergen, vegan, heat conflict",
    image: "/samples/3-ember-oak-bbq-sauce/artwork.png",
    email: "/samples/3-ember-oak-bbq-sauce/email.txt",
    fileName: "ember-oak-bbq-500ml-label.png",
  },
];
