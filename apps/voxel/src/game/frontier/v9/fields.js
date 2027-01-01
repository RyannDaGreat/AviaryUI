// econ9 (switch farmField, default 0; not approved by the owner): the far farm is a FIELD of cells that a household holds, not a rate on a person.
// A field has old cells (cleared more than a year ago: wheatPerCellYear each) and recent cells (cleared within the year: newCellWheatPerYear each). A farmer clears clearPerYear cells a year until the cap.
// When a farmer leaves the job or dies, his field stays in the town's register; the next farmer who needs one takes it (his own household's first, then the biggest), so only new ground is first-year.
// A field nobody works for lapseDays is overgrown and removed. No coin changes hands for a field (a sale would need the tab: not built).
import {ID, DAYS_PER_YEAR, FARM_FIELD, fieldRates, RING_EDGES, RING_BY_BIOME, RING2_BY_BIOME, WALK_SPEED} from "./data.js";
import {DAY_SECONDS} from "./goods_table.js";

/**
 * Query (reads switch farmFieldLow, default 0). Wheat a year (not centi-units) a field gives at its current cells.
 * @param {{old: number, recent: Array<[number, number]>}} f - field: old cells and recent clearings [day, cells]
 * @example yearWheat({old: 100, recent: [[5, 20]]}) // 280 (100 x 2.6 + 20 x 1.0)
 * @example yearWheat({old: 0, recent: [[0, 45]]}) // 45 (a first-year field)
 */
export function yearWheat(f) {
  const r = fieldRates();
  return (f.old * r.wheatPerCellYear + f.recent.reduce((s, [, c]) => s + c, 0) * r.newCellWheatPerYear) * (1 - (f.walk ?? 0));
}

/**
 * Pure function. Cells a field holds. @example cellsOf({old: 100, recent: [[5, 20]]}) // 120
 */
export function cellsOf(f) { return f.old + f.recent.reduce((s, [, c]) => s + c, 0); }

/**
 * Pure function. The field a farmer takes up, from the register's entries: his own, else one nobody has worked for more than graceDays (his household's first, then the biggest), else none.
 * @param {Array<{owner:number, head:number, f:object}>} reg - the town's register
 * @example takeable([{owner: 1, head: 9, f: {old: 5, recent: [], last: 0}}], {id: 2, head: 9}, 10) // the entry of owner 1 (idle for 10 days)
 */
export function takeable(reg, n, day) {
  const own = reg.find(e => e.owner === n.id);
  if (own) return own;
  const free = reg.filter(e => e.f.last < day - FARM_FIELD.graceDays);
  free.sort((a, b) => (b.head === n.head) - (a.head === n.head) || cellsOf(b.f) - cellsOf(a.f) || a.owner - b.owner);
  return free[0] ?? null;
}

/**
 * Query (reads RING_BY_BIOME, or RING2_BY_BIOME with farmRing2). The cumulative arable cells of town t within each of RING_EDGES blocks (nearest town wins): the table of one near town of the same biome, chosen by the far town's id.
 * @example ringOf({id: 2, biome: "desert"}) // [57, 95, 103, 103, 103] (a boxed town: 103 cells in all)
 */
export function ringOf(t) { const tabs = (ID.v9.farmRing2 ? RING2_BY_BIOME : RING_BY_BIOME)[t.biome]; return tabs[t.id % tabs.length]; }

/**
 * Pure function. How far (blocks) the n-th arable cell lies, nearest first: linear between the cumulative counts at the ring edges (0 cells at 0 blocks); past the last ring, the last edge.
 * @param {number[]} cum cumulative cells at RING_EDGES @param {number} n cells counted from the nearest
 * @example radiusOf([57, 95, 103, 103, 103], 28.5) // 12.5 (halfway through the first 57 cells, which lie within 25 blocks)
 * @example radiusOf([57, 95, 103, 103, 103], 80) // 40.1
 */
export function radiusOf(cum, n) {
  let lo = 0, loR = 0;
  for (let i = 0; i < cum.length; i++) {
    if (n <= cum[i]) return cum[i] === lo ? RING_EDGES[i] : loR + (RING_EDGES[i] - loR) * (n - lo) / (cum[i] - lo);
    lo = cum[i]; loR = RING_EDGES[i];
  }
  return RING_EDGES[RING_EDGES.length - 1];
}

/**
 * Pure function. The share of a work day lost to the round-trip walk to ground `radius` blocks away (1 walk out and back a day), at most 1.
 * @example walkShare(40) // 0.0253 (80 blocks at 4.4 blocks a second is 18 s of a 720 s day)
 * @example walkShare(400) // 0.2525
 */
export function walkShare(radius) { return Math.min(1, 2 * radius / WALK_SPEED / DAY_SECONDS); }

/** Measurement counters (econ9; bookkeeping only, never read by the sim): how farmers came by a field, by year of the run: {heir: [per year], takeover: [...], fresh: [...]}; heir = a field of their own household, takeover = another household's idle field, fresh = a new field. Command target: noteTake mutates it. */
export const fieldTakes = {heir: [], takeover: [], fresh: []};

/**
 * Command. Counts one way a farmer came by a field today (null: it was already theirs). Mutates fieldTakes.
 * @example noteTake(24, "heir") // fieldTakes.heir[2] is 1 more (day 24 is year 2)
 */
function noteTake(day, kind) {
  if (!kind) return;
  const year = Math.floor(day / DAYS_PER_YEAR);
  fieldTakes[kind][year] = (fieldTakes[kind][year] ?? 0) + 1;
}

/**
 * Command. The farmer's field for today: finds or takes up one (town register t.fieldReg), clears today's cells, moves clearings older than a year into old cells, marks it worked today.
 * Mutates t.fieldReg and the field. Returns the field {old, recent, last, day}.
 */
export function fieldToday(w, t, n) {
  const day = w.day, reg = t.fieldReg ??= [];
  if (t.fieldRegDay !== day) { t.fieldRegDay = day; t.fieldReg = reg.filter(e => e.f.last >= day - FARM_FIELD.lapseDays); }
  const live = t.fieldReg;
  let e = takeable(live, n, day);
  noteTake(day, e ? (e.owner === n.id ? null : e.head === n.head ? "heir" : "takeover") : "fresh");
  if (!e) { e = {owner: n.id, head: n.head, f: {old: 0, recent: [], last: day, day: -1}}; live.push(e); }
  e.owner = n.id; e.head = n.head;
  const f = e.f;
  if (f.day !== day) {
    f.day = day; f.last = day;
    f.old += f.recent.filter(([d]) => day - d >= DAYS_PER_YEAR).reduce((s, [, c]) => s + c, 0);
    f.recent = f.recent.filter(([d]) => day - d < DAYS_PER_YEAR);
    const others = live.reduce((s, x) => x === e ? s : s + cellsOf(x.f), 0), cum = ID.v9.farmRing ? ringOf(t) : null;
    const room = Math.min(fieldRates().cap - cellsOf(f), cum ? cum[cum.length - 1] - others - cellsOf(f) : Infinity), clear = Math.max(0, Math.min(room, FARM_FIELD.clearPerYear / DAYS_PER_YEAR));
    f.walk = cum ? walkShare(radiusOf(cum, others + (cellsOf(f) + clear) / 2)) : 0; // the field's middle cell: nearest-first claims, so this field starts where the others end
    n.dayCells = clear; // toolUses: a hoe is used up on cells newly cleared (farm4: tilled soil stays tilled, an established cell is not re-tilled)
    if (clear > 0) f.recent.push([day, clear]);
  }
  return f;
}

/**
 * Query (kernel10; hand-over of the standing crop, not approved by the owner). The far field of person `person` as the near side needs it to put the far crop in the ground: the cells he holds (old and cleared within the year), the wheat a year a cell gives (fieldRates) and the walk share the far already takes off. Changes nothing (fieldToday clears cells; this does not).
 * `cells` is a fraction when the far has cleared part of a cell today: the near side rounds it. Null when the person holds no field (the register of his town has none of his).
 * @param {{fieldReg?: Array<{owner: number, f: object}>}} t the person's town @param {number} person
 * @returns {{cells: number, old: number, recent: number, wheatPerCellYear: number, newCellWheatPerYear: number, walk: number, last: number}|null}
 * @example fieldStateOf({fieldReg: [{owner: 7, f: {old: 60, recent: [[3, 10]], last: 20}}]}, 7) // {cells: 70, old: 60, recent: 10, wheatPerCellYear: 2.6, newCellWheatPerYear: 1, walk: 0, last: 20}
 */
export function fieldStateOf(t, person) {
  const e = t.fieldReg?.find(x => x.owner === person);
  if (!e) return null;
  const r = fieldRates();
  return {cells: cellsOf(e.f), old: e.f.old, recent: cellsOf(e.f) - e.f.old, wheatPerCellYear: r.wheatPerCellYear, newCellWheatPerYear: r.newCellWheatPerYear, walk: e.f.walk ?? 0, last: e.f.last};
}
