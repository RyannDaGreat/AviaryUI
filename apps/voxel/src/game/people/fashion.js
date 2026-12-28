/**
 * The gnome signature and the hair weights: what a gnome puts on its head and how long its hair is, drawn from named weights.
 *
 * Why this file exists (agents/reports/gnomelook295.md): before the character designer (people/) every gnome wore the same pointy hat and a white beard. The designer gave each
 * gnome a hat from its outfit's own short list (flat caps, berets, bandanas, coifs, helmets), so pointy hats fell to 12 percent in a hill village and almost none in a snow or
 * dune one, and the long hair of women hung at the back and sides where nobody sees it from the front. The pointy hat is what a gnome IS, so it comes back as the signature: any
 * hat that is only fashion (not a helmet, a toque, a sou'wester or another hat that does a job) is drawn again from HAT_WEIGHTS, where the pointy family is the biggest.
 *
 * All the functions are pure; the dice come in as rolls in [0, 1).
 */

/** Hats that do a job or name a trade, and so are never swapped for fashion: helmets, the baker's toque, rain and bee gear, rank, faith, the fair troupe, the farmer's and gardener's own hats. */
export const KEPT_HATS = new Set(["pot_helm", "soldier_helm", "miner_helmet", "hardhat", "toque", "sou_wester", "sailor_cap", "bee_veil", "aviator_cap", "turban", "fez", "mushroom_cap",
  "jester", "crown", "monk_cowl", "straw_wide", "flower_crown"]);

/**
 * The fashion hats of a gnome: [hat id, weight, family]. The pointy family (a stack of boxes narrowing to a tip, parts.js) is the gnome signature: 39 of 92, so about 4 in 10 of the
 * gnomes who are free to choose. The rest keep the village varied: soft hoods and beanies, flat caps (a third of what they were), wide brims, a bare head about 1 in 7, and a rare crown.
 */
export const HAT_WEIGHTS = [
  ["pointy_hat", 12, "pointy"], ["floppy_cone", 14, "pointy"], ["bent_cone", 10, "pointy"], ["wizard_cone", 3, "pointy"],
  ["bobble_beanie", 6, "soft"], ["nightcap", 3, "soft"], ["hood", 5, "soft"],
  ["flat_cap", 6, "cap"], ["beret", 4, "cap"], ["bandana", 3, "cap"],
  ["straw_wide", 5, "brim"], ["derby", 2, "brim"],
  ["none", 14, "bare"],
  ["flower_crown", 4, "crown"], ["crown", 1, "crown"],
];

/** Pure function. A weighted pick from `[{weight}]` rows with a roll in [0, 1). @example weightedPick([{weight: 1, id: "a"}, {weight: 3, id: "b"}], 0.5).id // "b" */
export function weightedPick(rows, roll) {
  let at = roll * rows.reduce((s, r) => s + r.weight, 0);
  for (const r of rows) { at -= r.weight; if (at < 0) return r; }
  return rows[rows.length - 1];
}

/**
 * Pure function. The hat a gnome wears: its own when it does a job, else a fashion hat from HAT_WEIGHTS (the pointy family boosted in a themed place).
 *
 * @param {object} o
 * @param {string} o.hat - the hat the outfit gave ("none" for a bare head)
 * @param {number} o.roll - [0, 1)
 * @param {{pointyBoost?: number}|null} [o.theme] - a place's theme (themes.js)
 * @returns {string} a hat id (parts.js HATS)
 * @example fashionHat({hat: "pot_helm", roll: 0.1}) // "pot_helm" (a helmet stays)
 * @example fashionHat({hat: "flat_cap", roll: 0.1}) // "pointy_hat" (the first of the signature)
 * @example fashionHat({hat: "none", roll: 0.99}) // "crown"
 */
export function fashionHat({hat, roll, theme = null}) {
  if (KEPT_HATS.has(hat)) return hat;
  return weightedPick(HAT_WEIGHTS.map(([id, weight, family]) => ({id, weight: weight * (family === "pointy" ? theme?.pointyBoost ?? 1 : 1)})), roll).id;
}

/** Hair style weights of adults by presentation. Women: long and loose, braids and ponytails are the most. Men: short cuts most, long hair a fifth, bald about 1 in 10. */
export const HAIR_WEIGHTS = {
  feminine: {long: 24, braid: 14, ponytail: 12, bun: 10, pigtails: 6, curls: 8, bob: 8, topknot: 4, crop: 4},
  masculine: {crop: 14, bowl: 10, mop: 10, tuft: 6, bald: 10, topknot: 6, curls: 8, ponytail: 8, long: 14, braid: 4},
};

/**
 * Pure function. The hair style of an adult or elder.
 *
 * @param {object} o
 * @param {"feminine"|"masculine"} o.presentation
 * @param {number} o.roll - [0, 1)
 * @param {{hair?: Record<string, number>}|null} [o.theme] - a place's theme: its own weights replace the usual
 * @returns {string} a hair style (parts.js HAIRS)
 * @example hairStyleOf({presentation: "feminine", roll: 0}) // "long"
 * @example hairStyleOf({presentation: "masculine", roll: 0}) // "crop"
 * @example hairStyleOf({presentation: "feminine", roll: 0.99, theme: {hair: {long: 1, bun: 1}}}) // "bun"
 */
export function hairStyleOf({presentation, roll, theme = null}) {
  const table = theme?.hair ?? HAIR_WEIGHTS[presentation];
  return weightedPick(Object.entries(table).map(([id, weight]) => ({id, weight})), roll).id;
}
