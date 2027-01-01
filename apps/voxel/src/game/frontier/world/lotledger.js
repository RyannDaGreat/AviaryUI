/**
 * The lot ledger: which parcel of a town's street layout each building stands on, kept for as long as the world is played. A building never moves: layout.js lays parcels in the order the ledger
 * lists them, and a ledger only ever grows at its end, so a parcel's place is the same in every plan after it was first laid. The sim says which building is which by its id (a burned building
 * comes back under the same id when it is repaired); what the sim gives no id for (a ruin, a project under way, a staked plot) is matched by what it is.
 *
 * Glossary: entry = one parcel of the ledger (its size, and who has it: `id` of the sim's building when it has had one, `state`, `cls`); class = what a lot is for ("house", "job:smith", "venue",
 * "library", "underway:house", "plot"); state = "standing" (a building the sim lists), "ruin" (burnt, nobody's id), "underway" (a project's site), "plot" (staked and empty);
 * demand = one lot of the newest plan, wanting an entry; vanished = an entry whose sim id is not in the list now.
 * Every rule here is invented, not approved by owner (the reasons are in the comments).
 */

/** Project names the sim finishes as a lot kind other than "workplace:<name>". Food works have no lot kind of their own (the sim keeps no building for them on a lot), so they are drawn as a house. */
const FINISHES_AS = {house: "house", tavern: "venue:tavern", hall: "venue:hall", library: "library", mill: "house", granary: "house", irrigation: "house", "plough teams": "house"};
/** Projects that leave no building in the sim's list: a finished one is not the lot of a new building. */
const FOOD_WORKS = new Set(["mill", "granary", "irrigation", "plough teams"]);
/** Names of the venues: a burned tavern is a ruin of the venue class. */
const VENUES = new Set(["tavern", "hall"]);

/**
 * Pure function. The lot kind a project finishes as.
 * @param {string} name - the project's name in the snapshot (buildings.underway)
 * @returns {string}
 * @example finishedKind("smith") // "workplace:smith"
 * @example finishedKind("tavern") // "venue:tavern"
 */
export const finishedKind = name => FINISHES_AS[name] ?? "workplace:" + name;

/**
 * Pure function. The class of a lot kind: what its parcel is for.
 * @param {string} kind - "house", "ruin:house", "workplace:smith", "ruin:smith", "venue:tavern", "ruin:tavern", "library", "underway:house:37", "plot"
 * @returns {string}
 * @example classOf("ruin:smith") // "job:smith"
 * @example classOf("underway:house:37") // "underway:house"
 * @example classOf("ruin:tavern") // "venue"
 */
export function classOf(kind) {
  const [what, name = ""] = kind.split(":");
  if (what === "house") return "house";
  if (what === "venue" || (what === "ruin" && VENUES.has(name))) return "venue";
  if (what === "library") return "library";
  if (what === "ruin") return name === "house" ? "house" : "job:" + name;
  if (what === "workplace") return "job:" + name;
  if (what === "underway") return "underway:" + name;
  return "plot";
}

/**
 * Pure function. What a lot kind is in the ledger's terms: a building the sim lists, a ruin, a site, or an empty plot.
 * @returns {"standing"|"ruin"|"underway"|"plot"}
 * @example stateOf("house") // "standing"
 * @example stateOf("ruin:house") // "ruin"
 */
export const stateOf = kind => { const what = kind.split(":")[0]; return what === "ruin" || what === "underway" || what === "plot" ? what : "standing"; };

/** Pure function. The percent of labour done in a site's kind, 0 for any other. @example pctOf("underway:house:37") // 37 */
export const pctOf = kind => (kind.startsWith("underway:") ? Number(kind.split(":")[2]) : 0);

/**
 * Pure function. The sim's building id of each lot of a town, by lot kind order: the k-th house lot is the k-th house the sim lists, the k-th workshop of a trade the k-th of that trade, the venue the
 * listed building of its name, and a library's two plots are `<id>` and `<id>+`. Ruins, sites and plots have no id (null).
 *
 * @param {string[]} kinds - lotKinds result @param {Array<{id: number, kind: string, job?: string|null}>} list - TOWN.buildings.list (undefined: the sim lists none)
 * @returns {Array<string|null>}
 * @example lotIds(["house", "house", "workplace:smith", "ruin:smith", "plot"], [{id: 4, kind: "house"}, {id: 9, kind: "workplace", job: "smith"}, {id: 5, kind: "house"}]) // ["4", "5", "9", null, null]
 * @example lotIds(["library", "library"], [{id: 7, kind: "library"}]) // ["7", "7+"]
 * @example lotIds(["house", "house", "plot"], undefined) // ["house:#0", "house:#1", null] (no list: numbered by order)
 */
export function lotIds(kinds, list) {
  if (list === undefined) { // the sim (v3, v6) lists no buildings: the k-th lot of a kind is called "<kind>#k", so a plan after a plan finds each building in the parcel it had (a house that burns takes the last number: its parcel then goes to the ruin)
    const count = new Map();
    return kinds.map(kind => { const [what, name = ""] = kind.split(":"); if (what !== "house" && what !== "workplace" && what !== "venue" && what !== "library") return null; const key = what + ":" + name, k = count.get(key) ?? 0; count.set(key, k + 1); return `${key}#${k}`; });
  }
  const used = new Map();
  return kinds.map(kind => {
    const [what, name] = kind.split(":");
    if (what !== "house" && what !== "workplace" && what !== "venue" && what !== "library") return null;
    const mine = list.filter(b => (what === "house" ? b.kind === "house" : what === "workplace" ? b.kind === "workplace" && b.job === name : what === "venue" ? b.kind === name : b.kind === "library"));
    const k = used.get(what + name) ?? 0;
    used.set(what + name, k + 1);
    const at = what === "library" ? mine[0] : mine[k];
    if (!at && what === "workplace") return `workplace:${name}#${k}`; // a work lot the sim keeps no building for (layout.js withWorkLots): numbered like a house in a sim without a list, so its parcel is found again
    return at ? String(at.id) + (what === "library" && k ? "+".repeat(k) : "") : null;
  });
}

/**
 * Command (appends to and updates `entries`). Gives every lot of the newest plan an entry of the ledger. Rules, in this order (each takes the first unclaimed entry in the ledger's order):
 * (1) a lot with a sim id takes the entry that id had; (2) a ruin takes an entry of its class that is a ruin already, else one whose id vanished (it burned); (3) a building with a new id takes the site
 * of its project (the one furthest along), else a ruin or vanished entry of its class (it was rebuilt where it stood); (4) a site takes a site of the same project, else a plot of its size; (5) a plot takes
 * a plot entry; a lot that finds nothing gets a NEW entry at the end of the ledger (new entries are added in the order of `rank`). Entries nobody claims are empty plots and are returned as `extra`.
 *
 * @param {Array<{size: {w: number, d: number}, id: string|null, cls: string, state: string, name: string, pct: number}>} entries - the ledger (changed)
 * @param {Array<{kind: string, id: string|null, size: {w: number, d: number}, rank: number}>} demands - the lots of the plan, in lot order; `size` is what a NEW entry would be
 * @returns {{slots: number[], extra: number[]}} slots[i] = entry of demand i; extra = entries that no lot claims (to be drawn as plots)
 * @example const e = []; assignLots(e, [{kind: "house", id: "4", size: {w: 9, d: 9}, rank: 0}, {kind: "plot", id: null, size: {w: 7, d: 7}, rank: 1}]).slots // [0, 1]
 * @example assignLots(e, [{kind: "plot", id: null, size: {w: 7, d: 7}, rank: 1}, {kind: "house", id: "4", size: {w: 13, d: 9}, rank: 0}]).slots // [1, 0] (house 4 stays in its parcel, at its size)
 */
export function assignLots(entries, demands) {
  const slots = Array(demands.length).fill(-1), claimed = new Set(), present = new Set(demands.map(d => d.id).filter(Boolean));
  const free = (test = () => true) => entries.map((e, j) => j).filter(j => !claimed.has(j) && test(entries[j], j));
  const same = (a, b) => a.w === b.w && a.d === b.d && (a.reserve?.d ?? 0) === (b.reserve?.d ?? 0);
  const vanished = e => e.id !== null && !present.has(e.id);
  const take = (i, j) => { slots[i] = j; claimed.add(j); };
  const order = demands.map((d, i) => i), byRank = [...order].sort((a, b) => demands[a].rank - demands[b].rank);
  const todo = test => order.filter(i => slots[i] < 0 && test(demands[i]));
  for (const i of todo(d => d.id)) { const j = entries.findIndex((e, k) => e.id === demands[i].id && !claimed.has(k)); if (j >= 0) take(i, j); } // (1)
  for (const i of todo(d => stateOf(d.kind) === "ruin")) { // (2)
    const cls = classOf(demands[i].kind), mine = free(e => e.cls === cls), pick = mine.find(j => entries[j].state === "ruin" && entries[j].id === null) ?? mine.find(j => entries[j].state === "ruin") ?? mine.find(j => vanished(entries[j]));
    if (pick !== undefined) take(i, pick);
  }
  for (const i of todo(d => stateOf(d.kind) === "standing")) { // (3)
    const cls = classOf(demands[i].kind), kind = demands[i].kind;
    const sites = free(e => e.state === "underway" && !FOOD_WORKS.has(e.name) && finishedKind(e.name) === kind).sort((a, b) => entries[b].pct - entries[a].pct || a - b);
    const mine = free(e => e.cls === cls && (e.state === "ruin" || vanished(e)));
    const pick = sites[0] ?? mine[0];
    if (pick !== undefined) take(i, pick);
  }
  for (const i of todo(d => stateOf(d.kind) === "underway")) { // (4)
    const [, name] = demands[i].kind.split(":"), pct = pctOf(demands[i].kind);
    const sites = free(e => e.state === "underway" && e.name === name).sort((a, b) => Math.abs(entries[a].pct - pct) - Math.abs(entries[b].pct - pct) || a - b);
    const pick = sites[0] ?? free(e => e.state === "plot" && same(e.size, demands[i].size))[0];
    if (pick !== undefined) take(i, pick);
  }
  for (const i of todo(d => stateOf(d.kind) === "ruin")) { const pick = free(e => e.state === "plot" && same(e.size, demands[i].size))[0]; if (pick !== undefined) take(i, pick); } // a ruin the ledger never saw stand
  for (const i of todo(d => stateOf(d.kind) === "plot")) { const pick = free(e => e.state === "plot")[0]; if (pick !== undefined) take(i, pick); } // (5)
  for (const i of byRank) if (slots[i] < 0) { entries.push({size: demands[i].size, id: null, cls: "", state: "plot", name: "", pct: 0}); take(i, entries.length - 1); }
  demands.forEach((d, i) => {
    const e = entries[slots[i]], [, name] = d.kind.split(":");
    Object.assign(e, {cls: classOf(d.kind), state: stateOf(d.kind), name: stateOf(d.kind) === "underway" ? name : "", pct: pctOf(d.kind)});
    if (d.id) e.id = d.id;
  });
  const extra = free();
  for (const j of extra) entries[j].state = "plot"; // nobody has it: an empty plot (it keeps its id, so a building the sim brings back finds its place)
  return {slots, extra};
}
