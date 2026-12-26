import catalogue from "./foods.json" with { type: "json" };

export const foodSource = {
  name: "McCance and Widdowson’s Composition of Foods Integrated Dataset (CoFID) 2021",
  publisher: "Public Health England",
  licence: "Open Government Licence v3.0",
  url: "https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid",
};

// Add more UK foods here when the catalogue needs extending.
// Each item needs a unique id, a name, kcal per 100g (or 100ml), and unit "g" or "ml".
export const extraFoods = [];

const foods = [...catalogue, ...extraFoods];
const byId = new Map(foods.map((food) => [food.id, food]));

const ukTerms = {
  aubergine: ["aubergine"],
  aubergines: ["aubergine"],
  biscuit: ["biscuit"],
  biscuits: ["biscuit"],
  chip: ["potato chips", "chips"],
  chips: ["potato chips", "chips"],
  cookie: ["biscuit"],
  cookies: ["biscuit"],
  coriander: ["coriander"],
  courgette: ["courgette"],
  courgettes: ["courgette"],
  crisp: ["potato crisps", "crisp"],
  crisps: ["potato crisps", "crisp"],
  jacket: ["baked flesh and skin"],
  mince: ["mince"],
  porridge: ["porridge"],
  prawn: ["prawn"],
  prawns: ["prawn"],
  rocket: ["rocket"],
  squash: ["squash"],
  sweetcorn: ["sweetcorn", "sweet corn"],
  yoghurt: ["yogurt", "yoghurt"],
  yogurt: ["yogurt", "yoghurt"],
};
const phrases = {
  "jacket potato": "potatoes old baked flesh and skin",
  "jacket potatoes": "potatoes old baked flesh and skin",
};

function fold(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function foodById(id) {
  return byId.get(String(id || "")) || null;
}

export function portionKcal(food, amount) {
  return Math.round((Number(food.kcal) * Number(amount)) / 100);
}

function wordMatch(word, token) {
  return (
    word === token ||
    word === token + "s" ||
    word + "s" === token ||
    word.startsWith(token) ||
    token.startsWith(word)
  );
}
export function searchFoods(query, limit = 18) {
  const raw = fold(query);
  if (raw.length < 2) return [];
  const q = phrases[raw] || raw;
  const tokens = q
    .split(" ")
    .filter((token) => token && !["and", "with", "the"].includes(token));
  const groups = tokens.map((token) => ukTerms[token] || [token]);
  const scored = [];
  for (const food of foods) {
    const name = fold(food.name);
    if (
      !groups.every((options) =>
        options.some((term) => name.includes(fold(term))),
      )
    )
      continue;
    const words = name.split(" ");
    let score = 0;
    if (name === q || name === raw) score += 200;
    if (name.startsWith(q) || name.startsWith(raw)) score += 80;
    if (wordMatch(words[0], tokens[0]) || wordMatch(words[0], raw)) score += 70;
    if (tokens.every((token) => words.some((word) => wordMatch(word, token))))
      score += 35;
    if (name.includes(raw)) score += 20;
    score += Math.max(0, 36 - words.length * 2);
    if (!raw.includes("homemade") && name.includes("homemade")) score -= 18;
    if (!raw.includes("bread") && name.includes("bread")) score -= 24;
    if (!raw.includes("split") && name.includes("split")) score -= 16;
    if ((raw === "chips" || raw === "chip") && name.startsWith("potato chips"))
      score += 50;
    if ((raw === "chips" || raw === "chip") && name.includes("chocolate chip"))
      score -= 40;
    if (
      (raw === "crisps" || raw === "crisp") &&
      name.startsWith("potato crisps")
    )
      score += 50;
    scored.push({ food, score });
  }
  scored.sort(
    (a, b) =>
      b.score - a.score || a.food.name.localeCompare(b.food.name, "en-GB"),
  );
  return scored.slice(0, limit).map((row) => row.food);
}

export function foodCount() {
  return foods.length;
}
