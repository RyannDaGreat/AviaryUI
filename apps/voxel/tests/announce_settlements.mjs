// Settlements and the zone card (bestiary/settlements.js, announce.js; owner msg 274: a village that lies over several regions rang for each).
// Scripted paths through made-up zones, then straight walks through real villages on the real terrain: the village is announced once and the
// regions under it stay silent, and leaving it announces at most one region after the grace. Also prints what one settlement lookup costs.
// Usage: node apps/voxel/tests/announce_settlements.mjs   (exit code 1 when a check fails)
import {createTerrain} from "../src/game/terrain.js";
import {zoneAt} from "../src/game/bestiary/zones.js";
import {announceStep, startAnnouncer, holdKey, DWELL, REPEAT_HOLD, COOLDOWN, SETTLEMENT_GRACE} from "../src/game/bestiary/announce.js";
import {settlementAt, settlementName, SETTLEMENT_MARGIN, standsNear} from "../src/game/bestiary/settlements.js";
import {fixedPlaces} from "../src/game/bestiary/places.js";
import {planAt} from "../src/game/structures.js";

/** The game looks the zone up every 0.4 s (bestiary/runtime.js ZONE_EVERY); the walker moves 5 blocks a second. */
const LOOK_EVERY = 0.4, SPEED = 5, STEP_BLOCKS = SPEED * LOOK_EVERY;
/** The real-village walks: how many villages to walk (those that lie over at least two regions come first), how far the cell scan goes, and how far past the village each walk starts and ends (blocks). */
const VILLAGES_WANTED = 8, SCAN_CELLS = 40, RUN_OUT = 400;
/** Timing of the scripted walks (seconds). */
const IN_VILLAGE = 60, OPEN_LAND = 300;

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

const region = (n, tier, danger = 1) => ({key: `region:${n}`, kind: "region", tier, danger, name: `R${n}`});
const village = (n, danger = 1) => ({key: `settlement:village:${n}`, kind: "settlement", tier: null, danger, name: `V${n} Village`});

/** Query (test helper). Feeds [seconds, zone] looks to the announcer. @returns {{at: number, zone: object, bells: number}[]} the announcements */
function drive(looks) {
  let s = startAnnouncer();
  const out = [];
  for (const [t, zone] of looks) {
    const r = announceStep(s, zone, t);
    s = r.state;
    if (r.announce) out.push({at: t, ...r.announce});
  }
  return out;
}
/** Pure function (test helper). Looks every LOOK_EVERY seconds from 0 to `seconds`, the zone given by `zoneOf(t)`. */
const looksFor = (seconds, zoneOf) => Array.from({length: Math.floor(seconds / LOOK_EVERY) + 1}, (_, i) => [i * LOOK_EVERY, zoneOf(i * LOOK_EVERY)]);

// ---------- names and footprints ----------
check("settlement names", settlementName("Ashvel Reach", "village") === "Ashvel Village" && settlementName("Ashvel Reach", "town", 1) === "Ashvel Hamlet" && settlementName("Ashvel Reach", "town", 3) === "Ashvel Town");
check("a plan's empty box is not a settlement", !standsNear({rect: [0, 0, 50, 50], parts: [{rect: [0, 0, 4, 4]}]}, [30, 30, 60, 60]) && standsNear({rect: [0, 0, 50, 50]}, [30, 30, 60, 60]));

// ---------- the rule on made-up zones ----------
// a walk into a village that lies over regions: the zone is the village the whole way, whatever lies under it
let ev = drive(looksFor(IN_VILLAGE, () => village(1)));
check("a village is announced once, after the dwell", ev.length === 1 && ev[0].zone.name === "V1 Village" && ev[0].at >= DWELL && ev[0].at < DWELL + LOOK_EVERY + 1e-9, JSON.stringify(ev.map(e => [e.at, e.zone.name])));
ev = drive(looksFor(DWELL - 0.4, () => village(1)));
check("a village passed in under the dwell is not announced", ev.length === 0);
// walk in from a large region, through the village, out into another large region; plenty of time after
const regionA = region(10, 1, 2), regionB = region(11, 1, 2), regionC = region(12, 0, 3);
const T_IN = 20, T_OUT = T_IN + IN_VILLAGE, T_END = T_OUT + OPEN_LAND;
const crossing = t => t < T_IN ? regionA : t < T_OUT ? village(2) : regionB;
ev = drive(looksFor(T_END, crossing));
check("walk through a village: region A on the way in, the village, then at most one region after it", ev.length <= 3 && ev.filter(e => e.zone.kind === "settlement").length <= 1, JSON.stringify(ev.map(e => [Math.round(e.at), e.zone.name])));
// no region may announce while inside, or inside the grace after (the grace runs from the last look inside, one look before T_OUT)
check("no region announces inside the village or inside the grace after it", ev.every(e => e.zone.kind !== "region" || e.at < T_IN || e.at >= T_OUT - LOOK_EVERY + SETTLEMENT_GRACE - 1e-9), JSON.stringify(ev.map(e => [Math.round(e.at), e.zone.name])));
// starting inside the village: exactly the village. A short stay: the region after it falls inside the cooldown of the village's announcement and is dropped.
// A long stay (the cooldown is over before the grace is): the region is announced once, after the grace.
for (const [label, stay] of [["a short stay", IN_VILLAGE], ["a long stay", 2 * COOLDOWN]]) {
  ev = drive(looksFor(stay + OPEN_LAND, t => t < stay ? village(3) : regionB));
  const after = ev.filter(e => e.zone.kind === "region");
  check(`${label} in a village: the village once`, ev.filter(e => e.zone.kind === "settlement").length === 1);
  check(`${label}: leaving announces at most one region, not before the grace`, after.length <= 1 && after.every(e => e.at >= stay - LOOK_EVERY + SETTLEMENT_GRACE - 1e-9 && e.at - ev[0].at >= COOLDOWN), JSON.stringify(ev.map(e => [Math.round(e.at), e.zone.name])));
  if (stay > COOLDOWN) check(`${label}: the region after the village is announced once`, after.length === 1, JSON.stringify(ev.map(e => [Math.round(e.at), e.zone.name])));
}
// a village with several region ids under it: the zone does not change with them, so nothing else rings (the scripted zones are all the village)
ev = drive(looksFor(IN_VILLAGE, t => ({...village(4), danger: Math.floor(t / 7) % 4})));
check("a village whose rating changes underfoot still announces once", ev.length === 1);
// the village's own hold: out to open land (nothing rated) and back within the hold rings nothing; after the hold and cooldown it may ring again
const there = t => t < 20 || (t >= 80 && t < 100) ? village(5) : null;
ev = drive(looksFor(100, there));
check("the village name is held: coming back inside the hold does not announce it again", ev.length === 1, JSON.stringify(ev.map(e => [Math.round(e.at), e.zone.name])));
const later = t => t < 20 || (t >= REPEAT_HOLD + 100 && t < REPEAT_HOLD + 130) ? village(5) : null;
ev = drive(looksFor(REPEAT_HOLD + 130, later));
check("after the hold the village is announced again", ev.length === 2, JSON.stringify(ev.map(e => [Math.round(e.at), e.zone.name])));
// two villages: each is its own name, held separately, with the cooldown between them (one met inside the cooldown is dropped, as for any zone)
ev = drive(looksFor(30 + COOLDOWN + 30, t => t < 30 ? village(6) : village(7)));
check("a second village right after the first (inside the cooldown) is dropped, not queued", ev.length === 1, JSON.stringify(ev.map(e => [Math.round(e.at), e.zone.name])));
ev = drive(looksFor(30 + COOLDOWN + 30, t => t < 30 ? village(6) : t < 30 + COOLDOWN ? null : village(7)));
check("a second village after the cooldown is announced under its own name", ev.length === 2 && ev[1].zone.name === "V7 Village" && ev[1].at - ev[0].at >= COOLDOWN, JSON.stringify(ev.map(e => [Math.round(e.at), e.zone.name])));
void regionC; void holdKey;

// ---------- real villages on the real terrain ----------
const gen = createTerrain("penguin");
const places = fixedPlaces();
const VILLAGE_CELL = 112; // structures/kinds.js VILLAGE.cell

/** Query (test helper). The villages found in a square of cells round the origin, nearest first. */
function findVillages() {
  const found = [];
  for (let iz = -SCAN_CELLS; iz <= SCAN_CELLS; iz++) for (let ix = -SCAN_CELLS; ix <= SCAN_CELLS; ix++) {
    const plan = planAt(gen, "village", ix, iz);
    if (plan) found.push({plan, x: (plan.rect[0] + plan.rect[2]) / 2, z: (plan.rect[1] + plan.rect[3]) / 2});
  }
  return found.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
}
const t0 = performance.now();
const all = findVillages();
console.log(`${all.length} villages in ${(2 * SCAN_CELLS + 1) ** 2} cells (${VILLAGE_CELL} blocks), planned in ${(performance.now() - t0).toFixed(0)} ms`);

/**
 * Query (test helper). Walks a straight line through a village, RUN_OUT blocks either side of its reach.
 * @returns {{regions: number, events: object[], insideTimes: number[], beforeRings: number}} regions = region ids under the walk while inside a settlement;
 * insideTimes = the times (s) of the looks that were inside a settlement or its margin
 */
function walkVillage(v, angle, withSettlements) {
  const reach = Math.hypot(v.plan.rect[2] - v.plan.rect[0], v.plan.rect[3] - v.plan.rect[1]) / 2 + SETTLEMENT_MARGIN + RUN_OUT, dx = Math.cos(angle), dz = Math.sin(angle);
  const steps = Math.floor(2 * reach / STEP_BLOCKS), ids = new Set(), insideTimes = [];
  let s = startAnnouncer(), prev = null, rings = 0;
  const events = [];
  for (let i = 0; i < steps; i++) {
    const x = v.x - dx * reach + dx * STEP_BLOCKS * i, z = v.z - dz * reach + dz * STEP_BLOCKS * i, t = i * LOOK_EVERY;
    const zone = zoneAt(gen, [], x, z, places, withSettlements);
    if (settlementAt(gen, x, z)) { insideTimes.push(t); ids.add(gen.regionAt(x, z).region.id); }
    if (zone && zone.key !== prev?.key) rings++;
    prev = zone;
    const r = announceStep(s, zone, t);
    s = r.state;
    if (r.announce) events.push({at: t, kind: r.announce.zone.kind, name: r.announce.zone.name});
  }
  return {regions: ids.size, events, insideTimes, beforeRings: rings};
}
/** Pure function (test helper). Whether a time is inside a settlement or inside the grace after the last look inside one. */
const quietAt = (w, t) => w.insideTimes.some(ti => ti <= t && t - ti < SETTLEMENT_GRACE - 1e-9);
/** Pure function (test helper). The announcements of a walk that are a region (or the home ground) and fall where the walk is quiet. */
const regionsRung = w => w.events.filter(e => (e.kind === "region" || e.kind === "home") && quietAt(w, e.at));

// pick the villages that lie over the most regions (for each, the best of a few directions)
const ANGLES = [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4];
const candidates = all.slice(0, 60).map(v => ANGLES.map(a => ({v, a, w: walkVillage(v, a, true)})).sort((p, q) => q.w.regions - p.w.regions)[0]).filter(c => c.w.insideTimes.length);
candidates.sort((p, q) => q.w.regions - p.w.regions);
const chosen = candidates.slice(0, VILLAGES_WANTED);
const oldWalks = candidates.map(c => walkVillage(c.v, c.a, false));
const oldRung = oldWalks.filter(w => regionsRung(w).length > 0).length, oldTotal = oldWalks.reduce((n, w) => n + regionsRung(w).length, 0);
console.log(`over ${candidates.length} villages (best of four directions each): the old rule rang a region inside a village or its grace ${oldTotal} times (${oldRung} villages), the new rule ${candidates.reduce((n, c) => n + regionsRung(c.w).length, 0)} times`);
check("the new rule never rings a region inside a village or its grace", candidates.every(c => regionsRung(c.w).length === 0));
check("real villages were found", chosen.length > 0, `${chosen.length}`);
const multi = chosen.filter(c => c.w.regions >= 2).length;
check("at least one real village lies over two or more regions", multi > 0, `${multi} of ${chosen.length} chosen, regions under each: ${chosen.map(c => c.w.regions).join(",")}`);
for (const {v, a, w} of chosen) {
  const settlements = w.events.filter(e => e.kind === "settlement"), old = walkVillage(v, a, false);
  const label = `village at ${Math.round(v.x)},${Math.round(v.z)} over ${w.regions} region(s), angle ${(a * 180 / Math.PI).toFixed(0)}`;
  console.log(`  ${label}: zone changes before ${old.beforeRings}, regions rung inside before ${regionsRung(old).length}, announcements after ${JSON.stringify(w.events.map(e => [Math.round(e.at), e.name]))}`);
  check(`${label}: no region announces inside it or inside the grace`, regionsRung(w).length === 0);
  check(`${label}: each settlement name announced at most once`, new Set(settlements.map(e => e.name)).size === settlements.length);
  const tail = w.events.filter(e => e.kind !== "settlement" && e.at >= Math.max(...w.insideTimes) + SETTLEMENT_GRACE);
  check(`${label}: after the last settlement and the grace, at most one region announces`, tail.length <= 1, `${tail.length}`);
}

// cost of a lookup (the game does one every 0.4 s): the first look at new ground plans it, later looks use the plan cache
const probe = createTerrain("penguin-cost");
const timings = [];
for (let i = 0; i < 400; i++) { const t = performance.now(); settlementAt(probe, 2000 + i * STEP_BLOCKS, -3000); timings.push(performance.now() - t); }
timings.sort((p, q) => p - q);
console.log(`settlement lookup over 400 polls on fresh ground (800 s of walking): median ${timings[200].toFixed(3)} ms, p99 ${timings[396].toFixed(2)} ms, worst ${timings[399].toFixed(1)} ms`);
const warm = [];
for (let i = 0; i < 400; i++) { const t = performance.now(); settlementAt(probe, 2000 + i * STEP_BLOCKS, -3000); warm.push(performance.now() - t); }
warm.sort((p, q) => p - q);
console.log(`same 400 polls again (plans cached): median ${warm[200].toFixed(3)} ms, worst ${warm[399].toFixed(3)} ms`);

console.log(failed ? `${failed} check(s) FAILED` : "all checks pass");
process.exit(failed ? 1 : 0);
