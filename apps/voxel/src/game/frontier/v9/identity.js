// Frontier v9 identity (report section 25, item 1): what a person is, sampled once in code from their id and their parents (no LLM, no
// state). Six traits, a few values, a calling, gender and attraction, likes. Everything here is a pure function of (seed, id, parents).
// All numbers are invented and not approved by owner (see ID in data.js).
import {rand} from "./rng.js";
import {ID, CH, J} from "./data.js";

export const TRAITS = ["bold", "greed", "social", "patient", "curious", "kind"];
export const VALUES = ["family", "craft", "wealth", "freedom", "community", "adventure"];
/** What a person may like, each with the trade it draws them to (null: no trade). */
export const LIKES = {farming: J.farmer, fishing: J.fisher, baking: J.baker, wood: J.woodcutter, joinery: J.sawyer, stone: J.quarrier, mining: J.miner,
  metal: J.smith, paper: J.papermaker, books: J.scribe, fire: J.pyrotechnist, building: J.builder, trade: J.trader, guarding: J.guard, music: null, walking: null, animals: null, cooking: J.baker};
const LIKE_NAMES = Object.keys(LIKES);

/** Pure function. Roughly normal draw (mean 0, sd about 1) from the keyed stream: three uniforms summed. @example Math.abs(normal(1, 4, 7, 0)) < 3 // true */
function normal(seed, id, k, salt) { return 2 * (rand(seed, CH.trait, id, k, salt) + rand(seed, CH.trait, id, k, salt + 1) + rand(seed, CH.trait, id, k, salt + 2) - 1.5); }

/**
 * Pure function. The six traits of a person in [0, 1]: a fresh draw from the population (mean 0.5, sd ID.traitSd, one shared factor
 * so traits correlate weakly: ID.traitShared of the draw is common to all six), then, when there are parents, ID.inherit of the
 * parents' mean plus the rest fresh.
 * @example traitsOf(7, 12, null, null) // {bold: 0.41, greed: 0.66, social: 0.35, patient: 0.52, curious: 0.58, kind: 0.47}
 * @example traitsOf(7, 13, {bold: 1, greed: 1, social: 1, patient: 1, curious: 1, kind: 1}, {bold: 1, greed: 1, social: 1, patient: 1, curious: 1, kind: 1}).bold // about 0.6
 */
export function traitsOf(seed, id, mom, dad) {
  const shared = normal(seed, id, 30, 0), out = {};
  TRAITS.forEach((name, k) => {
    const draw = 0.5 + ID.traitSd * (ID.traitShared * shared + Math.sqrt(1 - ID.traitShared ** 2) * normal(seed, id, 31 + k, 0));
    const kin = mom && dad ? (mom[name] + dad[name]) / 2 : null;
    out[name] = Math.min(1, Math.max(0, kin === null ? draw : ID.inherit * kin + (1 - ID.inherit) * draw));
  });
  return out;
}

/**
 * Pure function. A person's gender, attraction and orientation label from their sex (as born): about ID.trans differ from their sex
 * (woman, man or non-binary "x"), and attraction is straight, gay or bi (ID.gay, ID.bi). attract = the genders they may love.
 * @example orientationOf(7, 12, "f") // {gender: "f", orient: "straight", attract: ["m"], queer: false}
 */
export function orientationOf(seed, id, sex) {
  const u = rand(seed, CH.trait, id, 60, 0), v = rand(seed, CH.trait, id, 61, 0), x = rand(seed, CH.trait, id, 62, 0);
  const trans = u < ID.trans, gender = !trans ? sex : x < 0.5 ? (sex === "f" ? "m" : "f") : "x";
  const orient = v < ID.gay ? "gay" : v < ID.gay + ID.bi ? "bi" : "straight";
  const other = gender === "f" ? ["m"] : gender === "m" ? ["f"] : ["f", "m"];
  const attract = orient === "straight" ? other : orient === "gay" ? [gender] : ["f", "m", "x"];
  return {gender, orient, attract, queer: trans || orient !== "straight"};
}

/**
 * Pure function. Whether a and b may love each other: each is attracted to the other's gender (sex-blind: nothing else about either).
 * @example mutual({gender: "f", attract: ["f"]}, {gender: "f", attract: ["f", "m"]}) // true
 * @example mutual({gender: "f", attract: ["m"]}, {gender: "f", attract: ["m"]}) // false
 */
export function mutual(a, b) { return a.attract.includes(b.gender) && b.attract.includes(a.gender); }

/**
 * Pure function. Two or three likes (distinct) and a calling: the trade of the first like that has one, for ID.calling of people
 * (else -1: no calling). Likes are drawn weighted to the parents' likes when they have them (a trader's child hears of trading).
 * @example likesOf(7, 12, []).likes.length // 2 or 3
 */
export function likesOf(seed, id, parentLikes) {
  const n = 2 + (rand(seed, CH.trait, id, 70, 0) < ID.thirdLike ? 1 : 0), likes = [];
  for (let k = 0; likes.length < n && k < 40; k++) {
    const inherited = parentLikes.length && rand(seed, CH.trait, id, 71 + k, 0) < ID.likeInherit;
    const pool = inherited ? parentLikes : LIKE_NAMES;
    const pick = pool[Math.floor(rand(seed, CH.trait, id, 120 + k, 0) * pool.length)];
    if (!likes.includes(pick)) likes.push(pick);
  }
  const drawn = likes.find(l => LIKES[l] !== null);
  const calling = drawn !== undefined && rand(seed, CH.trait, id, 72, 0) < ID.calling ? LIKES[drawn] : -1;
  return {likes, calling};
}

/**
 * Pure function. Two or three values of a person (distinct), each drawn with a weight from the traits that go with it (family: kind,
 * craft: patient, wealth: greed, freedom: curious, community: social, adventure: bold).
 * @example valuesOf(7, 12, {bold: 1, greed: 0, social: 0, patient: 0, curious: 0, kind: 0}).includes("adventure") // very likely
 */
export function valuesOf(seed, id, tr) {
  const weight = {family: tr.kind, craft: tr.patient, wealth: tr.greed, freedom: tr.curious, community: tr.social, adventure: tr.bold};
  const n = 2 + (rand(seed, CH.trait, id, 80, 0) < ID.thirdValue ? 1 : 0), out = [];
  for (let k = 0; out.length < n && k < 40; k++) {
    const pool = VALUES.filter(v => !out.includes(v)), total = pool.reduce((s, v) => s + ID.valueFloor + weight[v], 0);
    let r = rand(seed, CH.trait, id, 81 + k, 0) * total, pick = pool[pool.length - 1];
    for (const v of pool) { r -= ID.valueFloor + weight[v]; if (r < 0) { pick = v; break; } }
    out.push(pick);
  }
  return out;
}

/** Pure function. Whether a person holds a value. @example holds({values: ["family"]}, "family") // true */
export function holds(n, value) { return n.values.includes(value); }

/**
 * Pure function. Whether a and b are close kin (parent and child, or sharing a parent): they do not court each other.
 * @example kinOf({id: 3, mother: 1, father: 2}, {id: 4, mother: 1, father: -1}) // true (half-siblings)
 * @example kinOf({id: 3, mother: 1, father: 2}, {id: 5, mother: 7, father: 8}) // false
 */
export function kinOf(a, b) {
  const shares = (x, y) => x >= 0 && x === y;
  return shares(a.mother, b.mother) || shares(a.father, b.father) || a.id === b.mother || a.id === b.father || b.id === a.mother || b.id === a.father;
}

/**
 * Pure function. The value a person takes up to replace one they lost: the one their traits favour most among those they do not hold (never craft: that is what they gave up).
 * @example nextValue({values: ["family"], tr: {kind: 0.5, patient: 0.5, greed: 0.9, curious: 0.1, social: 0.2, bold: 0.3}}) // "wealth"
 */
export function nextValue(n) {
  const weight = {family: n.tr.kind, craft: n.tr.patient, wealth: n.tr.greed, freedom: n.tr.curious, community: n.tr.social, adventure: n.tr.bold};
  return VALUES.filter(v => v !== "craft" && !n.values.includes(v)).sort((a, b) => weight[b] - weight[a] || VALUES.indexOf(a) - VALUES.indexOf(b))[0];
}
