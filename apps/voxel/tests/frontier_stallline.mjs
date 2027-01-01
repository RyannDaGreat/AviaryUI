// The line at a stall (T34-8 p1, p3, p4): seven buyers walk to ONE stall at once. Behaviour only (runs on old code too): no two standing buyers share a cell (old code: they all stand on the customer spot),
// at least 6 of 7 are served within 1 game hour of getting there, and the service order is the order they got in reach of the keeper (the player's own test, keeperReachWhy).
import assert from "node:assert/strict";
import {makeRig, play, onTrip, inReach, recordEnds, hourOf, BUYERS} from "./stallrig.mjs";

const LATENCY = Number(process.env.LATENCY ?? 78), PLAYED = 0.14, SERVED_MIN = 6, SERVE_WITHIN_H = 1; // the bar of T34-8 p1
const STILL = 0.05; // blocks a body moves between two ticks and still counts as standing

const rig = await makeRig(LATENCY), {rt} = rig, ends = recordEnds(rig);
const arrived = new Map(), last = new Map(), shared = [], cellOf = e => `${Math.floor(e.mob.body.x)},${Math.floor(e.mob.body.z)}`;
const buyers = await play(rig, PLAYED, (buyers, hour) => {
  const standing = [];
  for (const e of buyers) {
    const b = e.mob?.body, id = e.person.id, was = last.get(id);
    if (b && onTrip(rig, e) && inReach(rig, e) && !arrived.has(id)) arrived.set(id, hour);
    if (b && onTrip(rig, e) && was && Math.hypot(b.x - was.x, b.z - was.z) < STILL) standing.push(e);
    if (b) last.set(id, {x: b.x, z: b.z});
  }
  for (const a of standing) for (const b of standing) if (a.person.id < b.person.id && cellOf(a) === cellOf(b)) shared.push(`${hour}h ${a.person.id}+${b.person.id} on ${cellOf(a)}`);
});
const servedAt = new Map(buyers.map(e => [e.person.id, ends.get(e.person.id)?.find(x => x.why === "bought")?.hour]));
for (const e of buyers) { const id = e.person.id; console.log(`  buyer ${id} ${e.person.name}: in reach ${arrived.get(id) ?? "never"}h; served ${servedAt.get(id) ?? "no"}h; ends ${JSON.stringify(ends.get(id) ?? [])}; note ${rt.avatars.notes?.get(id) ?? "-"}`); }
console.log(`  standing buyers sharing a cell: ${shared.length} tick-pairs ${JSON.stringify(shared.slice(0, 6))}`);
const served = buyers.filter(e => arrived.has(e.person.id) && servedAt.get(e.person.id) !== undefined && servedAt.get(e.person.id) - arrived.get(e.person.id) <= SERVE_WITHIN_H); // only trips to THIS stall count (arrived)
const order = buyers.filter(e => arrived.has(e.person.id) && servedAt.has(e.person.id) && servedAt.get(e.person.id) !== undefined).sort((a, b) => arrived.get(a.person.id) - arrived.get(b.person.id) || a.person.id - b.person.id);
const late = order.flatMap((a, i) => order.slice(i + 1).filter(b => servedAt.get(b.person.id) < servedAt.get(a.person.id)).map(b => `${b.person.id} (in reach ${arrived.get(b.person.id)}h) served before ${a.person.id} (in reach ${arrived.get(a.person.id)}h)`));
console.log(`  p1 served within ${SERVE_WITHIN_H} h of getting there: ${served.length} of ${BUYERS}; p4 later arrivals served first: ${JSON.stringify(late)}; said ${JSON.stringify(rt.shop.said.slice(-8))}`);
/**
 * Pure function. The p2 rows (T34-8): per buyer in the order they got in reach, how long he waited (from reaching to his deal, or to a said end, or to the end of the run) against the bound ahead x median deal + margin.
 * The walk of the spec's bound is 0 here: the wait is counted from the moment he already stands in reach. A deal takes from the later of (his arrival, the previous deal) to his own.
 * @param {Array<{id: number, arrived: number, end?: number}>} rows - in arrival order @param {number} now - hour when the run ended @param {number} margin - hours
 * @returns {{median: number, rows: Array<{id: number, wait: number, ahead: number, bound: number, over: boolean}>}}
 * @example p2Rows([{id: 1, arrived: 1, end: 1.1}, {id: 2, arrived: 1.02, end: 1.2}], 2, 0.1).rows[1] // {id: 2, wait: 0.18, ahead: 1, bound: 0.2, over: false} (median deal 0.1)
 */
const p2Rows = (rows, now, margin) => {
  const deals = rows.filter(r => r.end !== undefined).map((r, i, done) => r.end - Math.max(r.arrived, done[i - 1]?.end ?? -Infinity)).sort((a, b) => a - b), median = deals[Math.floor(deals.length / 2)] ?? 0;
  return {median, rows: rows.map((r, ahead) => { const wait = +((r.end ?? now) - r.arrived).toFixed(3), bound = +(ahead * median + margin).toFixed(3); return {id: r.id, wait, ahead, bound, over: wait > bound}; })};
};
const P2_MARGIN_H = 0.1, ended = id => ends.get(id)?.find(x => x.hour >= arrived.get(id))?.hour; // the spec's .1 h; the first end of the trip after he got in reach (a deal or a said reason)
const p2 = p2Rows([...arrived.keys()].sort((a, b) => arrived.get(a) - arrived.get(b) || a - b).map(id => ({id, arrived: arrived.get(id), end: ended(id)})), hourOf(rt), P2_MARGIN_H);
console.log(`  p2 median deal ${p2.median.toFixed(3)} h; per buyer (wait, ahead, bound): ${p2.rows.map(r => `${r.id}: ${r.wait} h, ${r.ahead}, ${r.bound}${r.over ? " OVER" : ""}`).join("; ")}`);
console.log(`RESULT seed ${process.env.SEED ?? "frontier-6"} latency ${LATENCY}: p1 ${served.length} of ${BUYERS} served (counted by buyer, every keeper); p2 over ${p2.rows.filter(r => r.over).length}; p3 shared ${shared.length}; p4 out of order ${late.length}`);
assert.equal(shared.length, 0, `p3: two buyers stood on one cell ${shared.slice(0, 3)}`);
assert.ok(served.length >= SERVED_MIN, `p1: only ${served.length} of ${BUYERS} served within ${SERVE_WITHIN_H} h`);
assert.deepEqual(late, [], "p4: a later arrival was served first");
assert.deepEqual(p2.rows.filter(r => r.over), [], "p2: a buyer waited longer than ahead x median deal + margin");
console.log("frontier_stallline ok");
