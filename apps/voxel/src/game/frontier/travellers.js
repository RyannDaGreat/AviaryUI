/**
 * The people the sim has on a road right now, as the snapshot's optional view field `travellers` (read by world/travel.js, which draws them).
 * Shared by the sim iterations v3 and later: they all keep trading caravans in `w.caravans` and festival-trip families as people with
 * `away === -2`. Nothing here changes the sim; it only reads a world.
 *
 * Glossary: journey = one traveller or party with its legs; leg = one walk between two towns over one road, from sim day `start` to sim
 * day `end` (the party is at the first town at the start of day `start` and at the second by the start of day `end`); party = the people
 * walking together (a trader, plus the escort when one was hired; a travelling family).
 */

/**
 * Pure function. The caravan journeys of a world: one per caravan in `w.caravans` whose trader is alive.
 *
 * @param {object} w - sim world (caravans, npcs, edges, towns, day) @param {{GOODS: string[], Q: number, JOBS: string[], tripDays: (e: object) => number, ageOf: (w: object, n: object) => number}} k - the iteration's constants
 * @returns {object[]} journeys {id, kind: "trade", people: [{id, name, job, role}], legs, good, qty, price, robbed, fee, home, why}; `good` is null and `qty` 0 for an empty trip
 * @example caravansOf({caravans: [{id: 4, trader: 0, home: 0, from: 0, to: 1, edge: 0, good: 0, q: 2500, pFrom: 3, left: 10, arrive: 14, escort: -1, robbed: -1, fee: 0}], npcs: [{id: 0, name: "Ada", fam: "Stone", job: 0, alive: true}], edges: [{id: 0}], day: 12}, {GOODS: ["grain"], Q: 100, JOBS: ["farmer"], tripDays: () => 4, ageOf: () => 30})[0].legs // [{from: 0, to: 1, edge: 0, start: 10, end: 14}]
 */
export function caravansOf(w, k) {
  const out = [];
  for (const c of w.caravans) {
    const n = w.npcs[c.trader];
    if (!n.alive) continue;
    const start = c.left ?? c.arrive - k.tripDays(w.edges[c.edge]), people = [{id: n.id, name: n.name + " " + n.fam, job: k.JOBS[n.job], age: Math.floor(k.ageOf(w, n)), role: "trader"}];
    const escort = c.escort >= 0 ? w.npcs[c.escort] : null;
    if (escort?.alive) people.push({id: escort.id, name: escort.name + " " + escort.fam, job: k.JOBS[escort.job], age: Math.floor(k.ageOf(w, escort)), role: "escort"});
    out.push({id: "c" + c.id, kind: "trade", people, legs: [{from: c.from, to: c.to, edge: c.edge, start, end: c.arrive}], good: c.q > 0 ? k.GOODS[c.good] : null, qty: c.q / k.Q,
      price: c.pFrom, robbed: c.robbed >= 0, fee: c.fee ?? 0, home: c.home, why: tradeWhy(c, k)});
  }
  return out;
}

/**
 * Pure function. In plain words why a caravan is on the road.
 *
 * @param {object} c - caravan @param {{GOODS: string[], Q: number}} k
 * @returns {string}
 * @example tradeWhy({q: 2500, good: 0, from: 0, to: 1, home: 0, pFrom: 3}, {GOODS: ["grain"], Q: 100}) // "sells grain bought at 3 coin where the price is higher"
 * @example tradeWhy({q: 0, good: 0, from: 1, to: 0, home: 0}, {GOODS: ["grain"], Q: 100}) // "walks home"
 */
export function tradeWhy(c, k) {
  if (c.q > 0) return "sells " + k.GOODS[c.good] + " bought at " + (+c.pFrom).toFixed(1) + " coin where the price is higher";
  return c.to === c.home ? "walks home" : "goes to look at the market with nothing to sell";
}

/**
 * Pure function. The festival-trip journeys of a world: each family that set out to see fireworks (`away === -2`) walks to the festival
 * town, stays until the show, and walks home; the sim only says when they left (the festival's announcement day) and when they are back.
 *
 * @param {object} w - sim world (living, events, edges) @param {{JOBS: string[], noticeDays: number, ageOf: (w: object, n: object) => number}} k
 * @returns {object[]} journeys {id, kind: "visit", people, legs: [out, back], why}
 * @example visitsOf({living: [], events: [], edges: []}, {JOBS: [], noticeDays: 3, ageOf: () => 30}) // []
 */
export function visitsOf(w, k) {
  const groups = new Map();
  for (const n of w.living) if (n.alive && n.away === -2 && n.trip >= 0) { const key = n.trip + ":" + n.town + ":" + n.fam; groups.set(key, [...(groups.get(key) ?? []), n]); }
  const out = [];
  for (const [key, fam] of groups) {
    const fest = w.events[fam[0].trip], home = fam[0].town, edge = w.edges.find(e => (e.a === home && e.b === fest.town) || (e.b === home && e.a === fest.town));
    if (!edge) continue;
    const start = fest.day, back = fam[0].back, days = back - start - k.noticeDays, there = start + days, leaves = Math.max(back - days, there);
    out.push({id: "v" + key, kind: "visit", people: fam.map(n => ({id: n.id, name: n.name + " " + n.fam, job: k.JOBS[n.job], age: Math.floor(k.ageOf(w, n)), role: "family"})), good: null, qty: 0, home,
      legs: [{from: home, to: fest.town, edge: edge.id, start, end: there}, {from: fest.town, to: home, edge: edge.id, start: leaves, end: back}], why: "the " + fam[0].fam + " family goes to the fireworks"});
  }
  return out;
}

/**
 * Pure function. Every journey the sim has under way (caravans and festival trips), for the snapshot field `travellers`.
 *
 * @param {object} w - sim world @param {object} k - see caravansOf and visitsOf
 * @returns {object[]}
 */
export const travellersOf = (w, k) => [...caravansOf(w, k), ...visitsOf(w, k)];
