/**
 * Deterministic compliance rules. The AI reads the artwork and the email; these checks
 * re-test the regulatory traps in plain code, so they are caught even when a (small or
 * local) model misses them, and every finding carries the rule it comes from.
 *
 * Input is plain text: the email, and the artwork text (the panels the model read).
 * Rules are simplified EU/UK food-labelling checks, not legal advice.
 */

export type RuleKind = "impact" | "conflict" | "missing";

export interface ServingsCalc {
  /** New pack size this calculation assumes, e.g. "450g" */
  pack: string;
  servings: number;
  /** Text to print, e.g. "This pack contains 10 servings of 45g" */
  text: string;
  working: string;
}

export interface RuleFinding {
  rule_id: string;
  kind: RuleKind;
  title: string;
  description: string;
  severity: "high" | "medium" | "low";
  regulation: string;
  affected_elements: string[];
  /** Matches an AI finding that already covers this, so we confirm it instead of duplicating it. */
  dedupe: RegExp;
  /** For "missing" findings: the values to ask for. */
  fields?: { key: string; label: string; placeholder: string }[];
  allow_reserve?: boolean;
  /** Servings rule only: the computed statement for each candidate pack size. */
  servings?: { current: string; options: ServingsCalc[] };
}

export interface RuleInput {
  email: string;
  /** Everything read from the artwork, ideally with panel names. */
  artwork: string;
}

// ---------------------------------------------------------------- text helpers

const lower = (s: string) => s.toLowerCase();

/** Split into sentences/lines, keeping list items separate. */
function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && !/^(from|to|subject|cc|date)\s*:/i.test(s));
}

const ADD_VERB = /\b(add|adding|added|adds|swap(?:ping)?|switch(?:ing)? to|replac\w*|includ\w*|now with|introduc\w*|fortif\w*|new recipe)\b/i;
const NEGATION = /\b(don'?t|do not|never|no longer|remove|without|instead of)\b/i;

function wordRe(words: string[]) {
  return new RegExp(`\\b(${words.join("|")})\\b`, "i");
}

/** Does the email ask to add one of these words (ingredient or claim)? Returns the sentence. */
function emailAdds(email: string, words: string[]): string | null {
  const re = wordRe(words);
  for (const s of sentences(email)) {
    if (!re.test(s) || !ADD_VERB.test(s)) continue;
    // "swap the brown sugar for honey": the word after "for" is the one being added
    const swap = s.match(/\bswap\b.*?\bfor\b(.*)/i);
    if (swap && !re.test(swap[1])) continue;
    if (NEGATION.test(s) && !swap) continue;
    return s;
  }
  return null;
}

/** First sentence of the email mentioning any of the words (no verb needed). */
function emailMentions(email: string, words: string[]): string | null {
  const re = wordRe(words);
  return sentences(email).find((s) => re.test(s)) ?? null;
}

/** The ingredients statement on the artwork, if we can find it. */
function ingredientsText(artwork: string): string {
  const flat = flatten(artwork);
  const m = flat.match(/ingredients?\s*:?\s*(.*?)(?=\b(?:allergy|allergen advice|nutrition|storage|feeding guide|best before|important)\b|$)/i);
  return m ? m[1] : "";
}

/** Join wrapped lines ("NO ADDED | SUGAR") so phrases split across lines still match. */
function flatten(artwork: string): string {
  return artwork.replace(/\s*\|\s*/g, " ").replace(/\s+/g, " ");
}

const quote = (s: string, max = 140) => `"${s.length > max ? s.slice(0, max - 1) + "…" : s}"`;

// ---------------------------------------------------------------- quantities

type Dim = "mass" | "volume";
interface Qty {
  value: number; // in g or ml
  dim: Dim;
  raw: string;
}

const UNIT: Record<string, { dim: Dim; f: number }> = {
  kg: { dim: "mass", f: 1000 },
  g: { dim: "mass", f: 1 },
  l: { dim: "volume", f: 1000 },
  ltr: { dim: "volume", f: 1000 },
  litre: { dim: "volume", f: 1000 },
  liter: { dim: "volume", f: 1000 },
  cl: { dim: "volume", f: 10 },
  ml: { dim: "volume", f: 1 },
};

const QTY_RE = /(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l|ltr|litre|liter)\b(?!\s*(?:per|\/))/gi;

function parseQty(raw: string): Qty | null {
  const m = raw.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l|ltr|litre|liter)\b/i);
  if (!m) return null;
  const u = UNIT[m[2].toLowerCase()];
  return { value: parseFloat(m[1].replace(",", ".")) * u.f, dim: u.dim, raw: m[0].replace(/\s+/g, "") };
}

const fmtQty = (q: Qty) => q.raw;

/** Declared pack size on the artwork: "500g ℮", "Net weight: 500g", "1L ℮". */
function packSize(artwork: string): Qty | null {
  const e = artwork.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l)\s*(?:℮|e\b)/i);
  if (e) return parseQty(e[0]);
  const n = artwork.match(/net (?:weight|wt|volume|contents?)\s*:?\s*(\d+(?:[.,]\d+)?\s*(?:kg|g|ml|cl|l))/i);
  return n ? parseQty(n[1]) : null;
}

const NUTRIENT_WORDS = /\b(salt|sugars?|fat|saturates|fibre|fiber|protein|energy|calcium|sodium|carbohydrate|serving)\b/i;

/** New pack sizes the email asks for (several if it contradicts itself). */
function newPackSizes(email: string, current: Qty): Qty[] {
  const out: Qty[] = [];
  for (const s of sentences(email)) {
    if (NUTRIENT_WORDS.test(s)) continue; // "salt from 2.1g to 1.6g", "serving size from 250ml to 200ml"
    const qs = [...s.matchAll(QTY_RE)].map((m) => parseQty(m[0])!).filter((q) => q.dim === current.dim);
    if (!qs.length) continue;
    const fromTo = s.match(/\bfrom\b.*?\bto\b/i);
    for (const q of qs) {
      if (Math.abs(q.value - current.value) < 1e-9) continue; // the old size
      // In "from 500g to 400g" keep the target; a lone size in a sentence about size counts too.
      if (fromTo || /\b(pack|pouch|bottle|size|weight|volume|actually|going to be|now)\b/i.test(s)) out.push(q);
    }
  }
  // de-duplicate, keep email order (later instructions last)
  return out.filter((q, i) => out.findIndex((o) => o.value === q.value) === i);
}

/** "serving size ... from 250ml to 200ml" → 200ml */
function newServingSize(email: string): Qty | null {
  for (const s of sentences(email)) {
    if (!/\bserving\b/i.test(s)) continue;
    const m = s.match(/\bto\s+(\d+(?:[.,]\d+)?\s*(?:g|ml))\b/i);
    if (m) return parseQty(m[1]);
  }
  return null;
}

const roundServings = (n: number) => (Math.abs(n - Math.round(n)) < 0.05 ? `${Math.round(n)}` : `approx. ${Math.round(n)}`);

// ---------------------------------------------------------------- reference data

/** The 14 allergens of FIC Annex II, with the words that signal them. */
const ALLERGENS: { name: string; words: string[] }[] = [
  { name: "cereals containing gluten", words: ["wheat", "rye", "barley", "oats?", "spelt", "kamut"] },
  { name: "crustaceans", words: ["prawns?", "shrimps?", "crabs?", "lobsters?", "crustaceans?"] },
  { name: "eggs", words: ["eggs?"] },
  { name: "fish", words: ["fish", "anchov(?:y|ies)", "salmon", "tuna", "cod"] },
  { name: "peanuts", words: ["peanuts?", "groundnuts?"] },
  { name: "soybeans", words: ["soya", "soy", "soybeans?"] },
  { name: "milk", words: ["milk", "butter", "cream", "cheese", "whey", "lactose", "yogh?urt", "casein"] },
  { name: "nuts", words: ["almonds?", "hazelnuts?", "walnuts?", "cashews?", "pecans?", "brazil nuts?", "pistachios?", "macadamias?"] },
  { name: "celery", words: ["celery", "celeriac"] },
  { name: "mustard", words: ["mustard"] },
  { name: "sesame", words: ["sesame"] },
  { name: "sulphites", words: ["sulphites?", "sulfites?", "sulphur dioxide"] },
  { name: "lupin", words: ["lupin"] },
  { name: "molluscs", words: ["mussels?", "oysters?", "squid", "octopus", "molluscs?"] },
];

const SUGAR_WORDS = ["sugar", "cane sugar", "brown sugar", "honey", "syrup", "molasses", "agave", "dextrose", "glucose", "fructose", "sucrose", "treacle", "fruit juice concentrate"];
const ANIMAL_WORDS = ["honey", "milk", "eggs?", "butter", "cream", "cheese", "whey", "lactose", "casein", "gelatine?", "beeswax", "fish", "anchov(?:y|ies)", "meat", "chicken", "beef", "pork", "lard"];

/** Nutrient reference values (FIC Annex XIII) for "source of" claims. */
const NRV: Record<string, { amount: number; unit: string }> = {
  calcium: { amount: 800, unit: "mg" },
  iron: { amount: 14, unit: "mg" },
  "vitamin d": { amount: 5, unit: "µg" },
  "vitamin c": { amount: 80, unit: "mg" },
  "vitamin b12": { amount: 2.5, unit: "µg" },
  magnesium: { amount: 375, unit: "mg" },
  zinc: { amount: 10, unit: "mg" },
};

// ---------------------------------------------------------------- rules

type Rule = (input: RuleInput, ctx: Ctx) => RuleFinding | RuleFinding[] | null;

interface Ctx {
  emailL: string;
  artL: string;
  ingredients: string;
  /** Artwork text plus anything the email adds to the recipe. */
  willContain: (words: string[]) => string | null;
}

const honeyInfant: Rule = ({ email }, { artL, willContain }) => {
  const honey = willContain(["honey"]);
  if (!honey) return null;
  if (/not suitable for (infants|babies) under 12 months/i.test(artL)) return null;
  const all = `${artL}\n${lower(email)}`;
  const ages = [...all.matchAll(/from\s+(\d{1,2})\s*months?/g)].map((m) => Number(m[1])).filter((n) => n < 12);
  const infant = /\b(infants?|bab(?:y|ies)|toddlers?|weaning)\b/.test(all);
  if (!ages.length && !infant) return null;
  const ageNote = ages.length ? ` The pack targets "from ${Math.min(...ages)} months", so honey cannot be used in this product at all unless the age stage moves to 12 months or older.` : ` The pack is positioned for young children, so it must carry "Not suitable for infants under 12 months".`;
  return {
    rule_id: "HONEY_INFANTS",
    kind: ages.length ? "conflict" : "impact",
    title: "Honey: not suitable for infants under 12 months",
    description: `The product will contain ${honey}. Honey can carry Clostridium botulinum spores and must not be given to babies under 12 months.${ageNote}`,
    severity: "high",
    regulation: "FSA / NHS infant feeding guidance (infant botulism risk)",
    affected_elements: ["Front: age stage / positioning claim", "Back: warning statement"],
    dedupe: /12 months|infant botulism|botulism/i,
  };
};

const noAddedSugar: Rule = ({ email }, { artL, emailL }) => {
  const claimOnPack = /no added sugars?/.test(artL);
  const claimRequested = /no added sugars?/.test(emailL) && /\b(keep|add|retain)\b/.test(emailL);
  if (!claimOnPack && !claimRequested) return null;
  const added = emailAdds(email, SUGAR_WORDS);
  if (!added) return null;
  return {
    rule_id: "NO_ADDED_SUGAR",
    kind: "impact",
    title: '"No added sugar" claim no longer allowed',
    description: `The email adds a sweetening ingredient: ${quote(added)}. A "no added sugars" claim is only allowed if no mono- or disaccharides, and no other food used for its sweetening properties (honey and syrups included), are added. The claim must be removed or the recipe change dropped.`,
    severity: "high",
    regulation: "Reg (EC) 1924/2006, Annex (\"No added sugars\")",
    affected_elements: ['Front: "No added sugar" claim'],
    dedupe: /no added sugar/i,
  };
};

const veganClaim: Rule = ({ email }, { artL, emailL, willContain }) => {
  const VEG = /\b(vegan|suitable for vegans|plant[- ]based)\b/;
  const onPack = VEG.test(artL);
  const requested = VEG.test(emailL);
  if (!onPack && !requested) return null;
  const animal = willContain(ANIMAL_WORDS);
  if (!animal) return null;
  return {
    rule_id: "VEGAN_CLAIM",
    kind: requested && !onPack ? "conflict" : "impact",
    title: '"Vegan" claim conflicts with an animal ingredient',
    description: `The product will contain ${animal}. That is not vegan. A vegan claim (${onPack ? "on the pack" : "requested in the email"}) would mislead consumers, so it must be removed or not added.`,
    severity: "high",
    regulation: "Reg (EU) 1169/2011, Art 7 (fair information practices)",
    affected_elements: ["Front: vegan claim / badge"],
    dedupe: /vegan/i,
  };
};

const reducedClaim: Rule = ({ email }) => {
  const m = email.match(/["“']?reduced\s+(salt|sugars?|fat|saturates|calories|energy)["”']?/i);
  if (!m) return null;
  const nutrient = m[1].toLowerCase().replace(/s$/, "").replace("calorie", "energy");
  const s = sentences(email).find((x) => new RegExp(`\\b${nutrient}`, "i").test(x) && /\bfrom\b.*\bto\b/i.test(x));
  const threshold = nutrient === "salt" || nutrient === "sodium" ? 25 : 30;
  if (!s) {
    return {
      rule_id: "REDUCED_CLAIM",
      kind: "missing",
      title: `Evidence for the "Reduced ${nutrient}" claim`,
      description: `A "reduced ${nutrient}" claim needs at least a ${threshold}% reduction compared with the previous or a similar product. Supply the old and new values per 100g so the reduction can be checked.`,
      severity: "medium",
      regulation: "Reg (EC) 1924/2006, Annex (\"Reduced [nutrient]\")",
      affected_elements: [`Front: "Reduced ${nutrient}" flash`],
      dedupe: new RegExp(`reduced ${nutrient}`, "i"),
      fields: [
        { key: "old_per_100g", label: `Old ${nutrient} per 100g`, placeholder: "e.g. 2.1" },
        { key: "new_per_100g", label: `New ${nutrient} per 100g`, placeholder: "e.g. 1.6" },
      ],
    };
  }
  const nums = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(?:g|mg|kcal|kj)/gi)].map((x) => parseFloat(x[1]));
  if (nums.length < 2) return null;
  const [from, to] = nums;
  const cut = ((from - to) / from) * 100;
  const ok = cut >= threshold;
  return {
    rule_id: "REDUCED_CLAIM",
    kind: "impact",
    title: ok ? `"Reduced ${nutrient}" claim meets the ${threshold}% threshold` : `"Reduced ${nutrient}" claim is not allowed`,
    description: `${from} → ${to} is a ${cut.toFixed(1)}% reduction. A "reduced ${nutrient}" claim needs at least ${threshold}%. ${ok ? "The claim can be used; state the reduction on pack." : `The flash must not be added (or the ${nutrient} must drop to ${(from * (1 - threshold / 100)).toFixed(2)} or less).`}`,
    severity: ok ? "low" : "high",
    regulation: "Reg (EC) 1924/2006, Annex (\"Reduced [nutrient]\")",
    affected_elements: [`Front: "Reduced ${nutrient}" flash`],
    dedupe: new RegExp(`reduced ${nutrient}`, "i"),
  };
};

const newAllergens: Rule = ({ email }, { ingredients, artL }) => {
  const out: RuleFinding[] = [];
  for (const a of ALLERGENS) {
    const s = emailAdds(email, a.words);
    if (!s) continue;
    if (wordRe(a.words).test(ingredients) || wordRe(a.words).test(artL)) continue; // already on the pack
    const name = s.match(wordRe(a.words))![0];
    const noneOnPack = /\bno allergens?\b|allergen[- ]free/.test(artL);
    out.push({
      rule_id: `NEW_ALLERGEN_${a.name.toUpperCase().replace(/\W+/g, "_")}`,
      kind: "impact",
      title: `New allergen: ${name.toUpperCase()} (${a.name})`,
      description: `The email adds ${quote(s, 100)}. ${a.name[0].toUpperCase() + a.name.slice(1)} is one of the 14 regulated allergens: it must be emphasised (e.g. in bold) in the ingredients list${noneOnPack ? ', and the "No allergens" statement in the allergy advice must be changed' : ", and the allergy advice must be updated"}.`,
      severity: "high",
      regulation: "Reg (EU) 1169/2011, Art 9(1)(c), Art 21 and Annex II",
      affected_elements: ["Back: ingredients list", "Back: allergy advice"],
      dedupe: new RegExp(`\\b(${a.words.join("|")})\\b[^.]*\\b(allergen|bold|emphasi)|\\b(allergen|bold|emphasi)\\w*\\b[^.]*\\b(${a.words.join("|")})\\b`, "i"),
    });
  }
  return out;
};

const glutenFree: Rule = ({ email }, { artL }) => {
  if (!/gluten[- ]free/.test(artL)) return null;
  const s = sentences(email).find((x) => /\b(not|no longer|isn'?t|aren'?t)\b[^.]*gluten[- ]free|contains? gluten/i.test(x));
  if (!s) return null;
  return {
    rule_id: "GLUTEN_FREE",
    kind: "impact",
    title: '"Gluten free" claims can no longer be used',
    description: `${quote(s)}. "Gluten free" requires no more than 20 mg/kg gluten, which an uncertified supply cannot guarantee. Every gluten-free claim on the pack must go, and the allergy advice should state that the oats contain gluten.`,
    severity: "high",
    regulation: "Reg (EU) 828/2014 (gluten-free claims); Reg (EU) 1169/2011, Annex II",
    affected_elements: ['Front: "Gluten free" badge', "Back: ingredients / allergy advice"],
    dedupe: /gluten/i,
  };
};

const servings: Rule = ({ email, artwork }) => {
  const pack = packSize(artwork);
  if (!pack) return null;
  const stmt =
    artwork.match(/[^|.]*?(?:approx\.?\s*)?(\d+(?:\.\d+)?)\s*servings?\s*of\s*(\d+(?:[.,]\d+)?\s*(?:g|ml))[^|.]*/i) ??
    artwork.match(/[^|.]*?(?:approx\.?\s*)?(\d+(?:\.\d+)?)\s*servings?\s*per\s*(?:pack|bottle|pouch|carton|bag|jar|tub)[^|.]*/i);
  if (!stmt) return null;
  // Drop anything before the sentence proper, e.g. "32g " left over from a "0.32g" table cell.
  const current = stmt[0].trim().replace(/^(?:[\d.,]+\s*(?:g|mg|ml|kcal|kj)?\s+)+(?=[a-z])/i, "");
  const oldServings = parseFloat(stmt[1]);
  const servingSize = stmt[2] ? parseQty(stmt[2]) : null;
  const newServing = newServingSize(email);
  const packs = newPackSizes(email, pack);
  if (!packs.length && !newServing) return null;

  const candidates = packs.length ? packs : [pack];
  const size = newServing ?? servingSize;
  /** Rewrite the pack's own sentence with the new count (and serving size), fixing "approx.". */
  const restate = (n: number) => {
    const whole = Math.abs(n - Math.round(n)) < 0.05;
    let t = current.replace(/(approx\.?\s*)?(\d+(?:\.\d+)?)(\s*servings?)/i, (_m, approx, _num, word) =>
      `${whole ? "" : approx || "approx. "}${Math.round(n)}${word}`
    );
    if (size && stmt[2]) t = t.replace(stmt[2], fmtQty(size));
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const options: ServingsCalc[] = candidates.map((p) => {
    const n = size ? p.value / size.value : (oldServings * p.value) / pack.value;
    const working = size ? `${fmtQty(p)} ÷ ${fmtQty(size)} = ${n.toFixed(1)}` : `${oldServings} × ${fmtQty(p)} / ${fmtQty(pack)} = ${n.toFixed(1)}`;
    return { pack: fmtQty(p), servings: n, text: restate(n), working };
  });
  return {
    rule_id: "SERVINGS_MATHS",
    kind: "impact",
    title: "Servings-per-pack statement must be recalculated",
    description: `The pack says ${quote(current)}. ${options.map((o) => `At ${o.pack}: ${o.working} → "${o.text}".`).join(" ")}`,
    severity: "high",
    regulation: "Reg (EU) 1169/2011, Art 33 and Annex XV (per-portion values)",
    affected_elements: ["Back: servings statement"],
    dedupe: /serving/i,
    servings: { current, options },
  };
};

const perPortionColumn: Rule = ({ email, artwork }) => {
  const pack = packSize(artwork);
  const packs = pack ? newPackSizes(email, pack) : [];
  const newServing = newServingSize(email);
  // A whole-pack column ("per pouch (90g)") changes with the pack size...
  const packCol = artwork.match(/per\s+(pouch|pack|bottle|carton|jar|bag)\s*\(\s*\d+(?:[.,]\d+)?\s*(?:g|ml)\s*\)/i);
  // ...a per-serving column ("per 250ml", "per 45g serving") changes with the serving size.
  const servCol = artwork.match(/per\s+(?!100\s*(?:g|ml)\b)(\d+(?:[.,]\d+)?\s*(?:g|ml))\b(\s*serving)?/i);
  let col: string | null = null;
  let why = "";
  if (packCol && packs.length) {
    col = packCol[0].trim();
    why = `The pack size changes to ${packs.map(fmtQty).join(" or ")}`;
  } else if (servCol && newServing) {
    col = servCol[0].trim();
    why = `The serving size changes to ${fmtQty(newServing)}`;
  }
  if (!col) return null;
  return {
    rule_id: "PER_PORTION_COLUMN",
    kind: "impact",
    title: `"${col}" nutrition column must be recalculated`,
    description: `${why}, so every value in the "${col}" column of the nutrition table (and any %RI) must be recalculated from the per 100g/ml values.`,
    severity: "medium",
    regulation: "Reg (EU) 1169/2011, Art 33",
    affected_elements: [`Back: nutrition table ("${col}" column)`],
    dedupe: /per (pouch|pack|bottle|serving|portion|\d+\s*(g|ml))|column/i,
  };
};

const sourceOfClaim: Rule = ({ email }, { artL }) => {
  const m = email.match(/["“']?(source of|high in|rich in)\s+(calcium|iron|vitamin [a-z0-9]+|magnesium|zinc)["”']?/i);
  if (!m) return null;
  const nutrient = m[2].toLowerCase();
  const nrv = NRV[nutrient];
  const s = sentences(email).find((x) => new RegExp(nutrient, "i").test(x) && /\d/.test(x));
  const v = s?.match(/(\d+(?:\.\d+)?)\s*(mg|µg|ug|mcg)\s*per\s*100\s*(ml|g)/i);
  const inTable = new RegExp(`\\b${nutrient}\\b[^|]*\\d`, "i").test(artL.replace(/source of \w+/gi, ""));
  if (!nrv || !v) return null;
  const pct = (parseFloat(v[1]) / nrv.amount) * 100;
  const liquid = v[3].toLowerCase() === "ml";
  const need = (liquid ? 7.5 : 15) * (/high|rich/i.test(m[1]) ? 2 : 1);
  const ok = pct >= need;
  return {
    rule_id: "NUTRIENT_CLAIM",
    kind: "impact",
    title: `"${m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()} ${nutrient}" claim: ${ok ? "allowed" : "not allowed"}${inTable ? "" : ", add it to the nutrition table"}`,
    description: `${v[1]}${v[2]} per 100${v[3]} = ${pct.toFixed(0)}% of the ${nrv.amount}${nrv.unit} reference intake; the claim needs at least ${need}% per 100${v[3]}${liquid ? " for drinks" : ""}. ${ok ? "It qualifies." : "It does not qualify."}${inTable ? "" : ` ${nutrient[0].toUpperCase() + nutrient.slice(1)} is not in the nutrition table yet: a claim requires the amount and %RI to be declared there.`}`,
    severity: ok && inTable ? "low" : "medium",
    regulation: "Reg (EC) 1924/2006, Annex; Reg (EU) 1169/2011, Art 30(2) and Annex XIII",
    affected_elements: [`Front: "${m[0].replace(/["“”']/g, "")}" flash`, `Back: nutrition table (${nutrient} row)`],
    dedupe: new RegExp(`${nutrient}`, "i"),
  };
};

const barcode: Rule = ({ email, artwork }) => {
  const pending = sentences(email).find((s) => /\b(barcode|gtin|ean)\b/i.test(s) && /\b(new|coming|pending|next week|leave|blank|reserve)\b/i.test(s));
  if (pending) {
    return {
      rule_id: "BARCODE_PENDING",
      kind: "missing",
      title: "New barcode is still pending",
      description: `${quote(pending)}. Never reuse the old barcode. Enter the new 13 digits if you have them, or reserve the space so the agency prints "[LEAVE BLANK - RESERVED FOR GS1 BARCODE]".`,
      severity: "medium",
      regulation: "GS1 GTIN Management Standard",
      affected_elements: ["Back: barcode"],
      dedupe: /barcode|gtin|ean/i,
      allow_reserve: true,
      fields: [{ key: "ean13", label: "EAN-13 digits", placeholder: "13 digits from GS1" }],
    };
  }
  const pack = packSize(artwork);
  if (!pack || !newPackSizes(email, pack).length) return null;
  if (/\b(barcode|gtin|ean)\b/i.test(email)) return null; // the email already deals with it
  return {
    rule_id: "BARCODE_NET_QUANTITY",
    kind: "missing",
    title: "New barcode (GTIN) for the new pack size",
    description: "A change to the declared net quantity normally needs a new GTIN, so the old barcode should not be reused. Enter the new 13 digits, or reserve the space.",
    severity: "medium",
    regulation: "GS1 GTIN Management Standard (change of declared net content)",
    affected_elements: ["Back: barcode"],
    dedupe: /barcode|gtin|ean/i,
    allow_reserve: true,
    fields: [{ key: "ean13", label: "EAN-13 digits", placeholder: "13 digits from GS1" }],
  };
};

const recipeNutrition: Rule = ({ email }) => {
  const recipeChange = sentences(email).find(
    (s) => /\b(recipe|ingredient|adding|add|swap|increas\w*|reduc\w*|fortif\w*)\b/i.test(s) && /\d+(?:\.\d+)?\s*%|\bswap\b|\bnew recipe\b/i.test(s)
  );
  if (!recipeChange) return null;
  if (/energy[^.]*\d[^.]*(fat|carbohydrate)/i.test(email)) return null; // values supplied
  return {
    rule_id: "RECIPE_NUTRITION",
    kind: "missing",
    title: "Updated nutrition values for the new recipe",
    description: `The recipe changes (${quote(recipeChange, 90)}), so the nutrition table must be re-issued from lab or calculated data. These values must not be estimated.`,
    severity: "high",
    regulation: "Reg (EU) 1169/2011, Art 9(1)(l), Art 30-31",
    affected_elements: ["Back: nutrition table"],
    dedupe: /nutrition/i,
    fields: [
      { key: "energy_kj", label: "Energy (kJ)", placeholder: "per 100g/ml" },
      { key: "energy_kcal", label: "Energy (kcal)", placeholder: "per 100g/ml" },
      { key: "fat", label: "Fat (g)", placeholder: "" },
      { key: "saturates", label: "of which saturates (g)", placeholder: "" },
      { key: "carbohydrate", label: "Carbohydrate (g)", placeholder: "" },
      { key: "sugars", label: "of which sugars (g)", placeholder: "" },
      { key: "protein", label: "Protein (g)", placeholder: "" },
      { key: "salt", label: "Salt (g)", placeholder: "" },
    ],
  };
};

/** The email names two different new pack sizes (e.g. point 1 says 400g, the P.S. says 450g). */
const packSizeConflict: Rule = ({ email, artwork }) => {
  const pack = packSize(artwork);
  if (!pack) return null;
  const sizes = newPackSizes(email, pack);
  if (sizes.length < 2) return null;
  const list = sizes.map(fmtQty);
  const numRe = sizes.map((q) => q.raw.replace(/(\d)([a-z])/i, "$1\\s?$2")).join("|");
  return {
    rule_id: "PACK_SIZE_CONFLICT",
    kind: "conflict",
    title: `New pack size: ${list.join(" or ")}?`,
    description: `The email gives more than one new size for the ${fmtQty(pack)} pack: ${list.join(", ")}. The later instruction usually wins, but the net quantity drives the ℮ mark, the servings statement and the barcode, so it must be confirmed.`,
    severity: "high",
    regulation: "Reg (EU) 1169/2011, Art 9(1)(e) and Art 23 (net quantity)",
    affected_elements: ["Front: net quantity", "Back: net quantity", "Back: servings statement"],
    dedupe: new RegExp(`(${numRe}).*(${numRe})`, "is"),
  };
};

const STOP = new Set("a an the to of for and or in on at is are be it this that we our you your please also just now new can so as by with from not no do don't dont after all keep change".split(" "));
const bigrams = (s: string) => {
  const w = lower(s).replace(/[^a-z0-9% ]+/g, " ").split(/\s+/).filter((x) => x && !STOP.has(x));
  return new Set(w.slice(1).map((x, i) => `${w[i]} ${x}`));
};

/** A P.S. (or late "actually / after all") line that reverses an earlier numbered instruction. */
const psOverride: Rule = ({ email }) => {
  const all = sentences(email);
  const psAt = all.findIndex((s) => /^p\.?\s?s\b/i.test(s));
  if (psAt < 0) return null;
  const out: RuleFinding[] = [];
  const earlier = all.slice(0, psAt);
  for (const late of all.slice(psAt)) {
    if (!/\b(keep|don'?t|do not|not|after all|actually|instead|leave|stays?)\b/i.test(late)) continue;
    const lateGrams = bigrams(late);
    const hit = earlier.find((e) => [...bigrams(e)].some((g) => lateGrams.has(g) && !/\d/.test(g)));
    if (!hit) continue;
    const shared = [...bigrams(hit)].find((g) => lateGrams.has(g) && !/\d/.test(g))!;
    if (out.some((o) => o.title.includes(shared))) continue;
    out.push({
      rule_id: `PS_OVERRIDE_${shared.toUpperCase().replace(/\W+/g, "_")}`,
      kind: "conflict",
      title: `P.S. changes an earlier instruction about "${shared}"`,
      description: `Earlier: ${quote(hit, 110)} Later: ${quote(late, 110)} Confirm which instruction the agency should follow.`,
      severity: "high",
      regulation: "Brief accuracy: contradictory instructions must be resolved before artwork",
      affected_elements: [shared],
      dedupe: new RegExp(shared.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\W+(?:\\w+\\W+)?"), "i"),
    });
  }
  return out;
};

export const RULES: Rule[] = [packSizeConflict, psOverride, honeyInfant, noAddedSugar, veganClaim, reducedClaim, newAllergens, glutenFree, servings, perPortionColumn, sourceOfClaim, barcode, recipeNutrition];

/** Run every rule. Never throws: a broken rule is skipped, not fatal. */
export function runRules(input: RuleInput): RuleFinding[] {
  const artL = lower(flatten(input.artwork));
  const emailL = lower(input.email);
  const ingredients = ingredientsText(input.artwork);
  const ctx: Ctx = {
    artL,
    emailL,
    ingredients,
    willContain: (words) => {
      const inPack = ingredients.match(wordRe(words)) ?? (ingredients ? null : input.artwork.match(wordRe(words)));
      if (inPack) return `${inPack[0].toLowerCase()}, already on the pack`;
      const s = emailAdds(input.email, words);
      if (!s) return null;
      return `${s.match(wordRe(words))![0].toLowerCase()}, added in the email (${quote(s, 90)})`;
    },
  };
  const out: RuleFinding[] = [];
  for (const rule of RULES) {
    try {
      const r = rule(input, ctx);
      if (Array.isArray(r)) out.push(...r);
      else if (r) out.push(r);
    } catch {
      /* skip */
    }
  }
  return out;
}

/** Artwork text from the panels the model read, tagged with panel names. */
export function artworkText(panels: { panel: string; verbatim_text: string }[]): string {
  return panels.map((p) => `${p.panel}: ${p.verbatim_text}`).join(" | ");
}
