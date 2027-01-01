// Frontier v9 ROOM PROBE (room8; switch roomProbe, default 0; MEASURES ONLY, changes no behaviour; NOT APPROVED BY THE OWNER).
// Every day, for every household, the goods it holds against the room of the containers the far sim KNOWS it has, in whole units. Nothing is capped, refused or moved.
// RECORDS USED (all already in the far sim): the household pool (poolsOf: members, adults), each member's store n.hold, the town's stall claims t.claims (goods a member has listed), the placed surplus t.placed (goods left in a house),
//   room.js constants: CRATE_SLOTS 27 (blockwork.js CONTAINER_SLOTS), PACK_TOTAL_SLOTS 36 less COIN_SLOTS 3 = 33 per ADULT, HOUSE_CRATES 1, and stackOf(g) from items.js (64 grain/bread/planks/logs/stone, 1 tools).
// RECORDS THAT DO NOT EXIST: a crate count per household (the far has only the constant HOUSE_CRATES = 1: no record of crates made, bought or lost), a pack record per person (a pack is derived from adults, never kept), a child's pack,
//   a cart for cargo, the stall's own capacity. The near builds crates when it builds a house (world/packdesk.js registerHouseCrate); how many per house the far could know only by reading that registry at the handoff, then keeping its own count.
// Two variants: "stall in": goods listed on the stall count against the household (room.js heldAll, what the room rule uses today); "stall out": the stall's stock is the stall's, not the household's (T42-3), so only n.hold + placed count.
// Inflow attribution (m3): the door (hold.js holdProbe) tallies each day's giveGoods by kind; a household's NEW excess of a good (today's surplus less yesterday's, same household key) is split over the day's inflow kinds of that good
// into the household in proportion to the inflow; with no inflow it is "none" (the room shrank, or the excess grew with no giveGoods that day); a household key (lowest member id) not seen yesterday is "household changed" (a death, a move, a birth of a new house).
// NOTE: m3 sums the day-to-day INCREASES of a household's surplus, so a household that swings over and back counts each swing: it is a flow, not a stock.
import {GOODS, Q, DAYS_PER_YEAR} from "./data.js";
import {heldAll, slotsFilled, stackOf, roomSurplus, slotsOf, CRATE_SLOTS, PACK_TOTAL_SLOTS, COIN_SLOTS} from "./room.js";
import {poolsOf, peopleOf} from "./sim.js";
import {holdProbe} from "./hold.js";

export const DECADE_DAYS = 10 * DAYS_PER_YEAR;
export const VARIANTS = ["stall in", "stall out"];
/** The probe's tallies: variant -> {decades: [...], prev: Map(household key -> centi surplus by good)}. A decade row: {hhDays, over, crates: [0, 1, 2-4, 5+ counts], persons: {good: [units per person]}, why: {kind: {good: centi}}}. */
export const roomProbeStats = Object.fromEntries(VARIANTS.map(v => [v, {decades: [], prev: new Map()}]));

/**
 * Pure function. How many extra crates (beyond the packs of the adults) a household needs to hold `held`: its slots filled less the adults' pack slots, in crates of CRATE_SLOTS; 0 when the packs alone hold it.
 * @param {number[]} held centi-units by good @param {number[]} stacks units per slot by good @param {number} adults
 * @example cratesNeeded([6400, 0], [64, 64], 1) // 0 (1 slot in a 33-slot pack)
 * @example cratesNeeded([64 * 100 * 60, 0], [64, 64], 1) // 1 (60 slots: 33 in the pack, 27 in one crate)
 * @example cratesNeeded([64 * 100 * 61, 0], [64, 64], 1) // 2 (61 slots: 28 left over the pack, one crate holds 27)
 */
export function cratesNeeded(held, stacks, adults) {
  const filled = held.reduce((s, q, g) => s + slotsFilled(q, stacks[g]), 0);
  return Math.max(0, Math.ceil((filled - adults * (PACK_TOTAL_SLOTS - COIN_SLOTS)) / CRATE_SLOTS));
}

/** Pure function. Which bucket of the crate distribution (0, 1, 2-4, 5+) a count falls in. @example crateBucket(3) // 2 */
export const crateBucket = c => (c <= 1 ? c : c <= 4 ? 2 : 3);

/** Query. The goods a household holds: with the stall's listings (room.js heldAll) or without them (the stall's stock is the stall's). */
const heldOf = (t, members, stallIn) => heldAll(stallIn ? t : {claims: t.claims.map(() => []), placed: t.placed}, members);

/** Query. This day's inflow of good g into a household by kind of change: {why: centi-units}. Reads the door's tally. */
function inflowOf(members, g) {
  const out = {};
  for (const m of members) for (const [why, q] of Object.entries(holdProbe.inflow.get(m.id + ":" + g) ?? {})) out[why] = (out[why] ?? 0) + q;
  return out;
}

/** Command. One decade row of a variant, made on first use. Mutates stats.decades. */
function decadeRow(stats, d) {
  while (stats.decades.length <= d) stats.decades.push({hhDays: 0, over: 0, crates: [0, 0, 0, 0], persons: Object.fromEntries(GOODS.map(g => [g, []])), why: {}});
  return stats.decades[d];
}

/** Command. Measures one household for one variant: m1 (over room), m2 (units beyond room per person), m3 (new excess by inflow kind), m4 (crates needed). Mutates the decade row and stats.prev. */
function measure(stats, row, t, pool, stallIn, stacks) {
  const held = heldOf(t, pool.members, stallIn), key = Math.min(...pool.members.map(m => m.id)), known = stats.prev.has(key), prev = stats.prev.get(key) ?? GOODS.map(() => 0);
  const surplus = roomSurplus(held, stacks, slotsOf(pool.adults.length));
  row.hhDays++;
  row.crates[crateBucket(cratesNeeded(held, stacks, pool.adults.length))]++;
  if (surplus.some(q => q > 0)) row.over++;
  surplus.forEach((q, g) => {
    if (q > 0) row.persons[GOODS[g]].push(q / Q / pool.members.length);
    const fresh = q - prev[g];
    if (!(fresh > 0)) return;
    const inflow = known ? inflowOf(pool.members, g) : {"household changed": 1}, total = Object.values(inflow).reduce((a, b) => a + b, 0), kinds = total > 0 ? Object.entries(inflow) : [["none", 1]];
    for (const [why, part] of kinds) { const bucket = (row.why[why] ??= {}); bucket[GOODS[g]] = (bucket[GOODS[g]] ?? 0) + fresh * part / (total > 0 ? total : 1); }
  });
  stats.prev.set(key, surplus);
}

/**
 * Command (sim.js, once a day with the switch roomProbe on). Measures every household of every living town, in both variants, then clears the door's inflow tally. Mutates roomProbeStats and holdProbe.inflow; changes nothing in the world.
 * The first call only starts the door's tally (no day's inflow is known yet), so day 1 is not measured.
 */
export function roomProbeDay(w) {
  if (!holdProbe.inflow) { holdProbe.inflow = new Map(); return; }
  const stacks = GOODS.map((_, g) => stackOf(g)), d = Math.floor((w.day - 1) / DECADE_DAYS);
  for (const t of w.towns) {
    if (!t.alive) continue;
    for (const pool of poolsOf(w, peopleOf(w, t.id)).all) for (const v of VARIANTS) measure(roomProbeStats[v], decadeRow(roomProbeStats[v], d), t, pool, v === "stall in", stacks);
  }
  holdProbe.inflow.clear();
}
