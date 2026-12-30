// Frontier v9 kin (report section 25.3 L7): kind people give coin to close kin who are poor. Nothing here looks at sex,
// gender or orientation.
import {ID, ADULT_AGE} from "./data.js";
import {ageOf} from "./world.js";
import {log, nameOf} from "./sim.js";
import {comfortCoin} from "./mind.js";
import {payOut} from "./economy.js";
import {possessed, order} from "./possess.js";
import {curved, curveYes, curveNumbers, yearOf} from "./curves.js";

/**
 * Query. Close kin of n who live in town t, are grown, are at home, and hold less than the town's cushion (ID.cushion x comfortCoin):
 * parents, grown children and siblings by a shared mother or father. Poorest first, then lower id.
 * @param {object} w - world
 * @param {object} t - the town
 * @param {object} n - the person
 * @returns {{p: object, bond: string}[]} the poor kin with their relation to n ("parent", "child", "sibling")
 * @example poorKin(w, t, ada) // [{p: Bo, bond: "sibling"}, {p: Cy, bond: "child"}]: Bo holds 3 coin, Cy 20, the cushion is 30
 */
export function poorKin(w, t, n) {
  const sibs = [n.mother, n.father].filter(id => id >= 0).flatMap(id => w.npcs[id].kids).filter(id => id !== n.id);
  const bond = new Map();
  for (const [ids, name] of [[[n.mother, n.father], "parent"], [n.kids, "child"], [sibs, "sibling"]]) for (const id of ids) if (id >= 0 && !bond.has(id)) bond.set(id, name);
  const cushion = ID.cushion * comfortCoin(t);
  return [...bond].map(([id, name]) => ({p: w.npcs[id], bond: name}))
    .filter(({p}) => p.alive && p.town === t.id && p.away < 0 && ageOf(w, p) >= ADULT_AGE && p.coin < cushion)
    .sort((a, b) => a.p.coin - b.p.coin || a.p.id - b.p.id);
}

/**
 * Query. Whether person n could give to kin now: a grown person at home holding more than the cushion, with poor close kin. Returns the
 * poorest kin and the gift (ID.giveShare of the surplus), or null. Says nothing about whether they would: that is their kindness.
 * @param {object} w - world
 * @param {object} n - the person
 * @returns {{kin: {p: object, bond: string}, gift: number, surplus: number}|null}
 * @example giftOf(w, ada) // {kin: {p: Bo, bond: "sibling"}, gift: 12, surplus: 24}: Ada holds 54 coin over a cushion of 30
 */
export function giftOf(w, n) {
  if (ageOf(w, n) < ADULT_AGE || n.away >= 0 || n.town < 0) return null;
  const t = w.towns[n.town], surplus = n.coin - ID.cushion * comfortCoin(t), gift = Math.floor(ID.giveShare * surplus);
  const kin = gift >= 1 ? poorKin(w, t, n)[0] : null;
  return kin ? {kin, gift, surplus} : null;
}

/**
 * Command (generator: yields only for a possessed person, see order in possess.js). Once a year (the caller's cadence) a person with
 * something to give to poor kin (giftOf) decides: the automated policy gives when they are kinder than ID.giveKind; a possessed
 * person is asked, with that as the policy's answer and its reason. A gift moves coin from giver to receiver (event gift).
 * @param {object} w - world
 * @param {object} t - the giver's town
 * @param {object} n - the giver
 */
export function* giftDecision(w, t, n) {
  const c = giftOf(w, n);
  if (!c) return;
  const oldRule = n.tr.kind > ID.giveKind, draw = curved("give_kin") ? curveYes(w.seed, "give_kin", n, c.kin.p.id, yearOf(w)) : null, policy = draw ? draw.yes : oldRule, give = {kind: "give", to: c.kin.p.id}; // curves: the five-point curve of kindness, one draw per kin per year
  if (possessed(w, n)) {
    const lead = draw ? "kindness " + n.tr.kind.toFixed(2) + " makes giving " + Math.round(draw.p * 100) + "% likely (draw " + draw.roll.toFixed(2) + "; the old rule, kindness above " + ID.giveKind + ", says " + (oldRule ? "give" : "stay") + "), so " + (policy ? "they are" : "they are not") + " ready to give " : (policy ? "they are kind enough (" : "they are not kind enough (") + n.tr.kind.toFixed(2) + " against " + ID.giveKind + ") to give ";
    const why = {text: lead + c.gift + " coin to " + nameOf(c.kin.p) + ", their " + c.kin.bond + " who has " + c.kin.p.coin,
      numbers: {kindness: +n.tr.kind.toFixed(2), giveKind: ID.giveKind, surplus: c.surplus, gift: c.gift, kinCoin: c.kin.p.coin, oldRule: oldRule ? "give" : "stay", ...(draw && curveNumbers("give_kin", draw))}};
    const act = yield* order(w, t, n, "gift", policy ? give : {kind: "stay"}, [{kind: "stay"}, give], {kind: "stay"}, why);
    if (act.kind !== "give") return;
  } else if (!policy) return;
  payOut(w, n, c.kin.p, c.gift, "gift", t.id);
  log(w, "gift", t.id, [n.id, c.kin.p.id], -1, nameOf(n) + " gave " + c.gift + " coin to " + nameOf(c.kin.p) + ", their " + c.kin.bond + " (who had " + (c.kin.p.coin - c.gift) + ")", {coin: c.gift, bond: c.kin.bond});
}
