// Frontier v9 orphan home (econ9; switch ID.v9.orphanHome, default 0; main's ruling, not approved by the owner). A minor with no adult in his household at home (both parents dead, or at home neither parent nor guardian: the parents are on the road or in another town) made no food order and was fed by nobody
// (econ9 buy-path trace: a 10-year-old starved beside his mother and father's town with 930 meals of kin food). He is TAKEN IN, in the order of the estate chain: 1 kin at home (a grandparent or a grown brother or sister; the parents themselves are away or dead), 2 the friends of his parents by tie (tie >= MIND.friendTie, strongest first),
// 3 a kind neighbour (the household of an adult who chooses to by the old kindness rule, the one with the fewest children to raise first). Whoever takes him in feeds him as their own: the child's `guardian` is set, and householdsOf puts him in that household while his parents are not at home (parents come first when they are).
// Every taking-in is an event "taken_in" (child, the one who took him, the step, the tie, the parents' state); w.orphanBook counts, for the world, the minors who were ever left without a home (seen), who took them the first time (kin / friend / neighbour; again = a later taking in of a child already taken in: his guardian was away) and who nobody took (still seen and never taken).
import {ID, MIND, ADULT_AGE, WORK_AGE} from "./data.js";
import {ageOf} from "./world.js";
import {isKin} from "./credit.js";
import {kindEnough} from "./help.js";
import {householdsOf, log, nameOf, peopleChanged} from "./sim.js";

/**
 * Pure function. The step by which a household can take a minor in, from the closeness of the adult `a` to the minor `m`'s family: "kin" (a parent of m's parent, or an adult who shares a parent with m, or m's own parent or spouse), "friend" (a tie to a parent of m of at least `friendTie`, returned with the tie), else null.
 * @param {{id: number, mother: number, father: number, spouse: number, ties: object}} a the adult @param {{mother: number, father: number, spouse: number, id: number}} m the minor @param {(id: number) => ({mother: number, father: number}|undefined)} person looks up a person by id @param {number} friendTie tie from which a parent's friend counts
 * @example stepOf({id: 9, mother: 4, father: -1, spouse: -1, ties: {}}, {id: 2, mother: 4, father: 5, spouse: -1}, id => ({4: {mother: -1, father: -1}, 5: {mother: -1, father: -1}})[id], 0.3) // {step: "kin", tie: 0} (a sister: same mother)
 * @example stepOf({id: 9, mother: -1, father: -1, spouse: -1, ties: {5: 0.6}}, {id: 2, mother: 4, father: 5, spouse: -1}, () => undefined, 0.3) // {step: "friend", tie: 0.6}
 * @example stepOf({id: 9, mother: -1, father: -1, spouse: -1, ties: {}}, {id: 2, mother: 4, father: 5, spouse: -1}, () => undefined, 0.3) // null
 */
export function stepOf(a, m, person, friendTie) {
  const parents = [m.mother, m.father].filter(id => id >= 0), grand = parents.flatMap(id => { const p = person(id); return p ? [p.mother, p.father] : []; });
  if (isKin(a, m) || grand.includes(a.id) || (a.mother >= 0 && a.mother === m.mother) || (a.father >= 0 && a.father === m.father)) return {step: "kin", tie: 0};
  const tie = Math.max(0, ...parents.map(id => a.ties[id] || 0));
  return tie >= friendTie ? {step: "friend", tie} : null;
}

/**
 * Command (switch orphanHome). Once a day in a town: every household at home that has no adult (its members are minors: the parents are dead, away or elsewhere) is taken in whole by one household of the town, by the chain kin, then friends of the parents, then a kind neighbour. Sets `guardian` of each child (householdsOf then
 * puts them in the taker's household while their parents are not at home), logs "taken_in", and books w.orphanBook. A household nobody takes stays as it was (booked as seen, never taken). Mutates the children's guardian, the world's orphanBook and the log. Returns the children taken in.
 * @param {object} w world @param {object} t the town @param {object[]} list the town's residents at home (alive, not away)
 */
export function takeInMinors(w, t, list) {
  const book = w.orphanBook ??= {seen: {}, taken: {}, kin: 0, friend: 0, neighbour: 0, again: 0}, byId = id => (id >= 0 ? w.npcs[id] : undefined);
  const adults = list.filter(n => ageOf(w, n) >= ADULT_AGE && ageOf(w, n) < WORK_AGE[1]);
  const dependants = a => list.filter(m => ageOf(w, m) < ADULT_AGE && (m.guardian === a.id || m.mother === a.id || m.father === a.id)).length;
  let taken = 0;
  for (const fam of householdsOf(w, list)) {
    if (fam.some(m => ageOf(w, m) >= ADULT_AGE)) continue;
    for (const m of fam) book.seen[m.id] ??= w.day;
    const ranked = adults.map(a => ({a, ...fam.map(m => stepOf(a, m, byId, MIND.friendTie)).filter(Boolean).sort((x, y) => (x.step === "kin" ? -1 : 1) - (y.step === "kin" ? -1 : 1) || y.tie - x.tie)[0]})).filter(x => x.step);
    const kin = ranked.filter(x => x.step === "kin").sort((x, y) => dependants(x.a) - dependants(y.a) || x.a.id - y.a.id), friends = ranked.filter(x => x.step === "friend").sort((x, y) => y.tie - x.tie || x.a.id - y.a.id);
    const kind = adults.filter(a => !fam.includes(a) && kindEnough(w, a, fam[0])).sort((x, y) => dependants(x) - dependants(y) || x.id - y.id).map(a => ({a, step: "neighbour", tie: 0}));
    const pick = kin[0] ?? friends[0] ?? kind[0];
    if (!pick) continue;
    for (const m of fam) { m.guardian = pick.a.id; if (m.id in book.taken) book.again++; else book[pick.step]++; book.taken[m.id] = pick.step; taken++; }
    peopleChanged(w);
    log(w, "taken_in", t.id, [...fam.map(m => m.id), pick.a.id], -1, nameOf(pick.a) + " took in " + fam.map(nameOf).join(", ") + " (" + pick.step + ")", {step: pick.step, tie: +pick.tie.toFixed(2), children: fam.length});
  }
  return taken;
}
