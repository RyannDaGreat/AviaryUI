/**
 * What the Frontier sim's event log says about its towns, boiled down for the town cards (towncard.js) and the chronicle (storyview.js): which goods leave
 * a town for which towns, which arrive from where, and the big things that happened to it lately. It reads only the adapter's generic events and snapshot
 * (adapter.js), so it works for any iteration; it runs in the sim's worker (simworker.js query "digest") because the full history is only there.
 * Nothing here is invented: every row is counted from logged events. Only the two windows below are choices (not approved by owner).
 *
 * Glossary: flow = goods carried from one town to another by caravans (kind "caravan_arrived"); recent = within RECENT_YEARS sim years of today; big event = a kind
 * of event in BIG that a town's people would talk about for years (fire, raid, famine, a master, a founding, a wall).
 */

/** Years a flow or a big event counts as recent (the town card talks about the last decade). */
export const RECENT_YEARS = 10;

/** Pure function. Whether a sim day is within `years` of `today`. @example within(1190, 1200, 12, 10) // true (10 days is under a year) */
export const within = (day, today, daysPerYear, years = RECENT_YEARS) => today - day <= years * daysPerYear && day <= today;

/**
 * Pure function. One finished caravan trip of the event log: what, how much, from which town to which. The origin is in the event's text only ("... from A to B and sold ...";
 * the event's own town is the destination), so it is matched against the real town names.
 *
 * @param {{kind: string, town: number, text: string, data?: {good: string, qty: number}}} e
 * @param {Array<{id: number, name: string}>} towns
 * @returns {{good: string, qty: number, from: number, to: number}|null} null for any other event, or when the text names no known origin
 * @example caravanOf({kind: "caravan_arrived", town: 1, text: "Ann Fry brought 12 fish from Coldfield to Reedmere and sold it for 40 coin (paid 30)", data: {good: "fish", qty: 12}}, [{id: 0, name: "Coldfield"}, {id: 1, name: "Reedmere"}])
 *   // {good: "fish", qty: 12, from: 0, to: 1}
 * @example caravanOf({kind: "born", town: 1, text: "x"}, []) // null
 */
export function caravanOf(e, towns) {
  if (e.kind !== "caravan_arrived" || !e.data) return null;
  const from = towns.find(t => e.text.includes(` from ${t.name} to `));
  return from ? {good: e.data.good, qty: e.data.qty, from: from.id, to: e.town} : null;
}

/**
 * Pure function. How the towns trade: for each town the goods it sent out (to which towns) and took in (from which), counted from the recent caravan trips.
 *
 * @param {object[]} events - full event history @param {{day: number, daysPerYear: number, towns: object[]}} snap @param {number} [years]
 * @returns {{out: Object<number, Object<string, {units: number, to: Object<number, number>}>>, in: Object<number, Object<string, {units: number, from: Object<number, number>}>>}}
 * @example tradeFlows([{kind: "caravan_arrived", day: 5, town: 1, text: "A B brought 4 fish from Cold to Reed and sold it", data: {good: "fish", qty: 4}}], {day: 6, daysPerYear: 12, towns: [{id: 0, name: "Cold"}, {id: 1, name: "Reed"}]}).out[0].fish
 *   // {units: 4, to: {1: 4}}
 */
export function tradeFlows(events, snap, years = RECENT_YEARS) {
  const out = {}, into = {};
  for (const e of events) {
    if (e.kind !== "caravan_arrived" || !within(e.day, snap.day, snap.daysPerYear, years)) continue;
    const c = caravanOf(e, snap.towns);
    if (!c) continue;
    const o = ((out[c.from] ??= {})[c.good] ??= {units: 0, to: {}}), i = ((into[c.to] ??= {})[c.good] ??= {units: 0, from: {}});
    o.units += c.qty; o.to[c.to] = (o.to[c.to] ?? 0) + c.qty;
    i.units += c.qty; i.from[c.from] = (i.from[c.from] ?? 0) + c.qty;
  }
  return {out, in: into};
}

/** Event kinds that are big for a town, each with the words of the entry (a function of the event). Hazards are named by their data. */
const BIG = {
  hazard: e => ({fire: "a fire", tornado: "a tornado", storm: "a storm", zombies: "a zombie night", blight: "a blight that hurt the harvest"})[e.data?.hazard] ?? "a disaster",
  raid: () => "a raid on the road",
  camp_formed: () => "bandits made a camp on its road",
  camp_cleared: () => "a bandit camp on its road was cleared",
  skill_milestone: () => "a master of a craft rose",
  town_founded: () => "settlers founded a new town",
  stage_change: e => `it grew into a ${e.data?.to ?? "new stage"}`,
  wall_done: () => "its wall was finished",
  town_abandoned: () => "the town was left empty",
  festival: e => (e.data?.phase === "show" ? "a fireworks night" : null),
};

/**
 * Pure function. The big events of one town in the last years, newest last: the sim's own text, plus a plain label for the kind.
 *
 * @param {object[]} events @param {number} townId @param {{day: number, daysPerYear: number}} snap @param {number} [years]
 * @returns {Array<{index: number, day: number, kind: string, label: string, text: string, actors: number[]}>}
 * @example bigEvents([{kind: "hazard", day: 5, town: 0, actors: [], text: "Fire in the smiths' workshop of Cold", data: {hazard: "fire"}}], 0, {day: 6, daysPerYear: 12})[0].label // "a fire"
 */
export function bigEvents(events, townId, snap, years = RECENT_YEARS) {
  const out = [];
  events.forEach((e, i) => {
    if (e.town !== townId || !BIG[e.kind] || !within(e.day, snap.day, snap.daysPerYear, years)) return;
    const label = BIG[e.kind](e);
    if (label) out.push({index: e.index ?? i, day: e.day, kind: e.kind, label, text: e.text, actors: e.actors});
  });
  return out;
}

/**
 * Pure function. People of a town who starved lately (died with a cause that says so): famine in numbers, from the "died" events.
 * @param {object[]} events @param {number} townId @param {{day: number, daysPerYear: number}} snap @param {number} [years] @returns {number}
 * @example starvedCount([{kind: "died", day: 3, town: 0, data: {cause: "starved"}}], 0, {day: 4, daysPerYear: 12}) // 1
 */
export function starvedCount(events, townId, snap, years = RECENT_YEARS) {
  return events.filter(e => e.kind === "died" && e.town === townId && /starv|hunger/.test(e.data?.cause ?? "") && within(e.day, snap.day, snap.daysPerYear, years)).length;
}

/**
 * Pure function. Everything the town cards need from the event history, for every town at once.
 * @param {object[]} events - full history @param {object} snap
 * @returns {{day: number, flows: {out: object, in: object}, big: Object<number, object[]>, starved: Object<number, number>}}
 * @example digestOf([], {day: 0, daysPerYear: 12, towns: [{id: 0, name: "A"}]}).big // {0: []}
 */
export function digestOf(events, snap) {
  const ids = snap.towns.map(t => t.id);
  return {day: snap.day, flows: tradeFlows(events, snap), big: Object.fromEntries(ids.map(id => [id, bigEvents(events, id, snap)])), starved: Object.fromEntries(ids.map(id => [id, starvedCount(events, id, snap)]))};
}
