// Frontier v9 food taste and variety (step A part 2, owner idea 2026-12-29). A person holds a taste belief per food kind with a source
// (grew up with it, was told, tried it), remembers what they ate lately, and enjoys a varied diet as much as their pickiness allows.
// What people want to eat steers consume() (sim.js), so it feeds demand, prices and jobs. Pleasure never blocks eating: a hungry person eats whatever there is.
import {rand} from "./rng.js";
import {ID, G, CH, FOODS} from "./data.js";

/** Food kinds a person can have a taste for (index = position in FOODS). */
export const FOOD_NAMES = ["grain", "fish", "bread"];
/** Where a taste came from: grew up (own household or town), told (a friend said), tried (ate it). */
export const TASTE_SRC = ["grew up", "told", "tried"];
const T = ID.taste;
const MAX_ENTROPY = Math.log(FOODS.length);

/** Pure function. Whether the land lets a town's people eat food k at all: grain and bread always (bread is baked from grain), fish only with a fish site. @example landAllows({res: {fish: 0.02}}, 1) // false */
export function landAllows(t, k) { return FOODS[k] !== G.fish || t.res.fish >= ID.siteMin; }

/** Pure function. A town's culture for food k, -CULTURE..CULTURE: what its people grew up calling yummy or yucky (seeded, same all game). @example cuisineOf(7, 2, 1) // about 0.2 */
export function cuisineOf(seed, townId, k) { return T.culture * (2 * rand(seed, CH.taste, townId, k, 0) - 1); }

/** Pure function. A person's own palate for food k, -PALATE..PALATE: what they will come to feel once they have eaten it a lot (seeded). @example palateOf(7, 12, 0) // about -0.1 */
export function palateOf(seed, id, k) { return T.palate * (2 * rand(seed, CH.taste, 1000 + id, k, 0) - 1); }

/** Pure function. How picky a person is: 1 - curious, 0..1. Picky people care about taste, curious ones about variety. @example pickiness({tr: {curious: 0.8}}) // about 0.2 */
export function pickiness(n) { return 1 - n.tr.curious; }

/** Pure function. Variety of a diet (shares per kind): entropy over its maximum, 0 (one kind) to 1 (even). @example variety([1, 1, 1]) // 1 @example variety([3, 0, 0]) // 0 */
export function variety(diet) {
  let sum = 0, h = 0;
  for (const x of diet) sum += x;
  if (sum <= 0) return 0;
  for (const x of diet) if (x > 0) h -= x / sum * Math.log(x / sum);
  return h / MAX_ENTROPY;
}

/** Pure function. Taste belief of person n for food k, {like, conf, src}, or null when they have never met it. @example likeOf({taste: [null]}, 0) // 0 */
export function likeOf(n, k) { const b = n.taste[k]; return b ? b.like : 0; }

/**
 * Command. Gives a new person (n, in town t) their starting tastes and an empty diet. A child takes the household's tastes at ID.familyShare of
 * their confidence (src grew up); everyone else grew up in the town's culture, with a personal wobble. Foods the land does not allow stay unknown.
 */
export function startTaste(w, t, n, parents) {
  n.taste = FOODS.map((_, k) => {
    const who = parents.filter(p => p.taste[k]);
    if (who.length) return {like: who.reduce((s, p) => s + p.taste[k].like, 0) / who.length, conf: ID.familyShare * Math.max(...who.map(p => p.taste[k].conf)), src: "grew up"};
    if (!landAllows(t, k)) return null;
    return {like: cuisineOf(w.seed, t.id, k) + palateOf(w.seed, n.id, k) * T.wobble, conf: T.startConf, src: "grew up"};
  });
  n.diet = FOODS.map(() => 0);
  n.feast = 0;
}

/**
 * Command (fills `out`, to avoid a new array per person-month). Each food kind's price per meal made cheaper by how much person n wants it: taste (liking
 * pulls up to T.pull) and, for the curious, the kinds they ate least lately. Lower = eaten first. cost: per-meal price of each kind.
 * @example wantedCost({taste: [{like: 1}, null, null], diet: [1, 1, 1], tr: {curious: 0}}, [1, 1, 1], []) // [0.87, 1, 1]
 */
export function wantedCost(n, cost, out) {
  if (!T.on) { for (let k = 0; k < FOODS.length; k++) out[k] = cost[k]; return out; } // switched off: the price alone ranks the kinds
  const total = n.diet[0] + n.diet[1] + n.diet[2] || 1;
  for (let k = 0; k < FOODS.length; k++) out[k] = cost[k] / (1 + T.pull * likeOf(n, k) + T.varietyPull * n.tr.curious * (1 / FOODS.length - n.diet[k] / total));
  return out;
}

/** Pure function. Most of a month's meals one kind may give person n before the rest must come from other kinds (the curious want a mix; the picky may eat one kind). @example mealCap({tr: {curious: 1}}) // 0.75 */
export function mealCap(n) { return T.on ? 1 - T.mixMax * n.tr.curious : 1; }

/**
 * Pure function. How good a month of eating was for person n: the taste of what they ate (shares per kind, summing to 1) weighed up for the picky,
 * plus the variety of their recent diet weighed up for the curious.
 * @example pleasure({taste: [{like: 0.5}, null, null], diet: [1, 0, 0], tr: {curious: 0}}, [1, 0, 0]) // 0.25
 */
export function pleasure(n, shares) {
  let taste = 0;
  for (let k = 0; k < FOODS.length; k++) taste += shares[k] * likeOf(n, k);
  return T.tasteK * (0.5 + pickiness(n)) * taste + T.varietyK * n.tr.curious * variety(n.diet);
}

/**
 * Command. Person n (in town t) has eaten a month with `shares` per kind (summing to 1, or all 0 when nothing was eaten). Updates their diet memory and
 * their pleasure, learns the taste of any kind eaten for the first time (src tried), moves tastes slowly toward their own palate by experience, and now
 * and then picks up a friend's opinion about a food (src told).
 */
export function eaten(w, t, n, shares) {
  if (shares[0] + shares[1] + shares[2] <= 0) return;
  for (let k = 0; k < FOODS.length; k++) n.diet[k] += T.dietEma * (shares[k] - n.diet[k]);
  n.feast += T.feastEma * (pleasure(n, shares) - n.feast);
  for (let k = 0; k < FOODS.length; k++) {
    if (shares[k] < T.noticed) continue;
    const b = n.taste[k], own = palateOf(w.seed, n.id, k);
    if (!b) n.taste[k] = {like: own * T.wobble, conf: T.triedConf, src: "tried"};
    else { b.like += T.learn * (own - b.like); b.conf = Math.min(1, b.conf + T.learn); }
  }
  if (n.loved.length && rand(w.seed, CH.taste, n.id, 100, w.day) < T.talkP) {
    const friend = w.npcs[n.loved[Math.floor(rand(w.seed, CH.taste, n.id, 101, w.day) * n.loved.length)].id];
    const first = Math.floor(rand(w.seed, CH.taste, n.id, 102, w.day) * FOODS.length); // the first food, from a random start, the friend has a strong opinion about
    const k = FOODS.map((_, i) => (first + i) % FOODS.length).find(i => friend.taste[i] && Math.abs(friend.taste[i].like) >= T.opinion), theirs = friend.taste[k];
    if (k === undefined || !friend.alive || friend.town !== n.town) return;
    const mine = n.taste[k];
    if (!mine && landAllows(t, k)) n.taste[k] = {like: theirs.like * T.listen, conf: T.toldConf, src: "told"};
    else if (mine) mine.like += T.listen * (theirs.like - mine.like);
  }
}

/** Pure function. A person's tastes for the sheet: [{food, like, confidence, src}] for known foods, and their pickiness and recent diet. @example tasteView({tr: {curious: 0.5}, taste: [null, null, null], diet: [0, 0, 0]}).picky // 0.5 */
export function tasteView(n) {
  return {picky: +pickiness(n).toFixed(2), diet: Object.fromEntries(FOOD_NAMES.map((f, k) => [f, +n.diet[k].toFixed(2)])),
    tastes: n.taste.map((b, k) => b && {food: FOOD_NAMES[k], like: +b.like.toFixed(2), confidence: +b.conf.toFixed(2), src: b.src}).filter(Boolean), feast: +n.feast.toFixed(2)};
}
