// Frontier v9 gossip about defaults (econ9, GS1; switch ID.v9.gossipDefault, default 0, needs tabCredit=1; theory13's rule, NOT approved by the owner; far farm law not near-matched). No town list and no cap:
// a default is known to the lender at once (credit.js settleCredit writes it into his own record). Others learn it only by being told along ties: the lender tells his kin and his friends (a tie of MIND.friendTie or
// more) in the town, each hearer tells his own, and so on until nobody new is left to tell. A hearer lowers HIS OWN belief that the household repays by what he heard: the amount told (1 for the lender's own default)
// times his trust in the teller (his tie to the teller, or credit.kinTrust when they are kin, never below 0); he tells on what he HEARD, so the word thins with every retelling. It goes into hearer.told[debtor id].broken,
// which tabrule.js beliefOf reads as told.broken (spec 7.23). It is told of every living member of the defaulting household (the people of his town under the same head), since the buyer who comes next may be any of them.
// Every default is one event "default_told" (the lender, the debtor, how many heard, the weight they heard); no event per hearer.
import {ID, MIND} from "./data.js";
import {isKin} from "./credit.js";
import {log, nameOf} from "./sim.js";

/**
 * Pure function. A hearer's trust in a teller: his tie to the teller, or kinTrust when they are kin and the tie is lower, never below 0.
 * @example trustIn(0.5, false, 0.3) // 0.5
 * @example trustIn(0.1, true, 0.3) // 0.3 (kin)
 * @example trustIn(-0.4, false, 0.3) // 0 (he does not believe someone he dislikes)
 */
export const trustIn = (tie, kin, kinTrust) => Math.max(0, tie, kin ? kinTrust : 0);

/**
 * Pure function. What a hearer takes in: the amount told, weighted by his trust in the teller.
 * @example heardAmount(1, 0.5) // 0.5 (the lender tells a friend of tie .5)
 * @example heardAmount(0.5, 0.4) // 0.2 (the friend tells his own friend of tie .4)
 */
export const heardAmount = (told, trust) => told * trust;

/** Query. The people a teller tells: his kin that are alive in the town and everyone in his ties at or above MIND.friendTie who is alive in the town. @example tellsOf(w, ann) // [bo, cy] */
export function tellsOf(w, teller) {
  const ids = new Set([teller.mother, teller.father, teller.spouse, ...Object.keys(teller.ties).filter(id => teller.ties[id] >= MIND.friendTie).map(Number)].filter(id => id >= 0));
  return [...ids].map(id => w.npcs[id]).filter(m => m && m.alive && m.town === teller.town);
}

/**
 * Command. Tells `amount` of something about a household along ties and writes what each hearer took in into hearer.told[member id][field] ("broken": defaults, a fraction of one; "owes": coin the household has out on tabs). The word thins by the
 * hearer's trust in the teller at each retelling; a negative amount takes back what was told before (a repaid tab; `owes` never goes below 0). Mutates the hearers' `told` books. Returns how many heard and the sum of what they heard.
 * @param {object} w world @param {object} lender who tells first @param {object} debtor a member of the household told of @param {number} amount what is told @param {"broken"|"owes"} field
 */
export function tellAlong(w, lender, debtor, amount, field) {
  const household = debtor.head >= 0 ? w.living.filter(m => m.alive && m.town === debtor.town && m.head === debtor.head) : [debtor];
  const known = new Set([lender.id, ...household.map(m => m.id)]), queue = [{teller: lender, amount}], kinTrust = ID.v9.credit.kinTrust;
  let heard = 0, weight = 0;
  for (let i = 0; i < queue.length; i++) {
    const {teller, amount: told} = queue[i];
    for (const h of tellsOf(w, teller)) {
      if (known.has(h.id)) continue;
      known.add(h.id);
      const got = heardAmount(told, trustIn(h.ties[teller.id] ?? 0, isKin(h, teller), kinTrust));
      if (got === 0) continue;
      h.told ??= {};
      for (const m of household) { const rec = h.told[m.id] ??= {kept: 0, broken: 0, owes: 0}; rec[field] = Math.max(0, (rec[field] ?? 0) + got); }
      heard++; weight += got;
      queue.push({teller: h, amount: got});
    }
  }
  return {heard, weight};
}

/**
 * Command (switch gossipDefault). A default has just been written into the lender's record: the lender tells, and the word goes along ties (see the top of the file). Mutates each hearer's `told` book and logs one event "default_told".
 * @param {object} w world @param {object} lender the person who lost the coin @param {object} debtor who did not repay @returns {{heard: number, weight: number}} how many people heard and the sum of what they heard
 */
export function spreadDefault(w, lender, debtor, amount = 1) {
  const {heard, weight} = tellAlong(w, lender, debtor, amount, "broken");
  log(w, "default_told", lender.town, [lender.id, debtor.id], -1, nameOf(lender) + " told of " + nameOf(debtor) + "'s unpaid IOU: " + heard + " people heard it along their ties", {lender: lender.id, debtor: debtor.id, heard, weight: +weight.toFixed(2)});
  return {heard, weight};
}
