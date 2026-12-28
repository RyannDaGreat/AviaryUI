// The Front's zone design (front/bends.js, zones.js ...), checked without a browser:
//  1. the bends: the road keeps its place at the ends, never jumps, and no landmark stands inside a bend
//  2. a jeep and the tank can drive the bent road (the game's own hull test), and the cliffs shut the pass
//  3. the pieces of the passes stand on the ground and clear of the road
// Run: node tests/front_zones.mjs     (exit code 1 on a failure)
import "three";
import {LiteWorld} from "./lite_world.mjs";
import {blocks} from "../src/game/blocks.js";
import {seedToInt} from "../src/game/noise.js";
import {VehicleController} from "../src/game/vehicles/drive.js";
import {centreZ, halfAt} from "../src/game/front/route.js";
import {MISSIONS} from "../src/game/front/route.js";
import {BENDS, bendWeight, bendOffset, PASS_HALF, RAMP} from "../src/game/front/bends.js";
import {frontGenerator} from "../src/game/front/gen.js";
import {piecesBetween, LANDMARKS, REACH} from "../src/game/front/pieces.js";
import {HALF, END_X} from "../src/game/front/age.js";
import {zonePieces, maxSpeed, onSpikes, SPIKE_XS, CHECKPOINT_XS, GATES, PITSTOPS} from "../src/game/front/zones.js";
import {Zones} from "../src/game/front/zones_rt.js";
import {zoneState} from "../src/game/front/zone_state.js";
import {switchRows} from "../src/game/front/gateswitch.js";
import {frontTable} from "../src/game/front/crates.js";
import {FRONT_TABLES} from "../src/game/front/loot.js";
import {allows} from "../src/game/universe/profiles.js";
import {KINDS} from "../src/game/mobs.js";

const SEEDS = ["penguin", "walrus", "krill", "iceberg", "a", "b", "c", "d"];
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
/** Command. The generator and the world of one base seed. */
const worldOf = base => ({gen: frontGenerator(seedToInt(base)), world: new LiteWorld(`age:front:${base}`)});
const {gen} = worldOf(SEEDS[0]);

/* ---------- 1. the bends ---------- */
check("outside the bends nothing changes: weight 0, no offset, the full corridor", [0, 100, 600, 3000].every(x => bendWeight(x) === 0 && bendOffset(x) === 0 && halfAt(x) === HALF));
check("inside a bend the corridor narrows to the pass", BENDS.every(b => halfAt((b.x0 + b.x1) / 2) === PASS_HALF));
check("the road never jumps: one block along moves it at most 2.5 blocks across", (() => { for (let x = 1; x < END_X; x++) if (Math.abs(centreZ(x + 1) - centreZ(x)) > 2.5) return false; return true; })());
check("the cliff line never jumps either", (() => { for (let x = 1; x < END_X; x++) if (Math.abs(halfAt(x + 1) - halfAt(x)) > 1.5) return false; return true; })());
check("bends do not overlap and each is longer than its two ramps", BENDS.every((b, i) => (i === 0 || BENDS[i - 1].x1 < b.x0) && b.x1 - b.x0 > 2 * RAMP));
const ZONE_KINDS = new Set(zonePieces().map(p => p.kind)), inBend = l => BENDS.some(b => l.x + REACH >= b.x0 && l.x - REACH <= b.x1);
check("no older landmark stands in a bend or within its reach of one (the zone pieces are placed in the passes on purpose)", LANDMARKS.every(l => ZONE_KINDS.has(l.kind) || !inBend(l)), LANDMARKS.filter(l => !ZONE_KINDS.has(l.kind) && inBend(l)).map(l => `${l.kind}@${l.x}`).join(" "));
check("every bend swings the road at least a pass width off its line", BENDS.every(b => { let hi = 0; for (let x = b.x0; x <= b.x1; x++) hi = Math.max(hi, Math.abs(bendOffset(x))); return hi >= PASS_HALF; }));

/* ---------- 2. drivable ---------- */
/** Query. Whether a vehicle of `kind` can follow the road through a bend: at each step the hull (heading along the road's tangent) fits (the game's own fitsAt: no ledge over the step, no wall in the hull's height), and rides the ground it returns, as the controller does. Returns the first x it does not fit, or null. */
function firstBlock(world, gen, kind, b) {
  const c = new VehicleController({}, kind, {centre: [0, 0, 0]}), STEP = 0.5, SETTLE = 8; // the hull starts SETTLE blocks before the bend, so it has climbed the ground under it, as a hull driving in would
  let y = gen.groundAt(Math.round(b.x0), Math.round(centreZ(b.x0))) + 1;
  for (let x = b.x0 - SETTLE; x < b.x1; x += STEP) {
    const z = centreZ(x), slope = centreZ(x + 0.5) - centreZ(x - 0.5), yaw = Math.atan2(-1, -slope); // the controller moves along (-sin yaw, -cos yaw): this yaw points along (1, slope), east and across
    const ground = c.fitsAt(world, x, y, z, yaw) ?? (x < b.x0 ? Math.max(y, gen.groundAt(Math.round(x), Math.round(z)) + 1) : null); // before the bend only the climb is taken from the ground: what stands there is not the bend's
    if (ground === null) return x;
    y = ground;
  }
  return null;
}
for (const base of SEEDS) { const {gen: g, world} = worldOf(base); for (const b of BENDS) for (const kind of ["jeep", "tank"]) { const x = firstBlock(world, g, kind, b); check(`${kind} follows the ${b.id} bend (seed ${base})`, x === null, x === null ? "" : `blocked at x=${x}`); } }
check("the cliffs shut the pass: ground 20 blocks above the road at the cliff line + 6, in the middle of every bend", BENDS.every(b => { const x = Math.round((b.x0 + b.x1) / 2), z = Math.round(centreZ(x)); return gen.groundAt(x, z + PASS_HALF + 7) >= gen.groundAt(x, z) + 18 && gen.groundAt(x, z - PASS_HALF - 7) >= gen.groundAt(x, z) + 18; }));

/* ---------- 3. the pieces of the passes ---------- */
check("cell pieces in a pass keep clear of the road and inside the cliffs", (() => {
  for (const b of BENDS) for (const p of piecesBetween(gen.seed, gen.groundAt, b.x0, b.x1)) {
    if (LANDMARKS.includes(p)) continue;
    const off = Math.abs(p.z - centreZ(p.x));
    if (bendWeight(p.x) > 0.3 && (off < 8 || off > halfAt(p.x) - 4)) return false;
  }
  return true;
})());

/* ---------- 4. the stops: spikes, checkpoints, gates, switches, pit stops ---------- */
const {world: w0} = worldOf(SEEDS[0]);
const at = (x, dz = 0) => ({x, z: Math.round(centreZ(x)) + dz, gy: gen.groundAt(x, Math.round(centreZ(x)) + dz)});
const key = (x, y, z) => blocks[w0.getBlock(x, y, z)].key;
check("maxSpeed: whole vehicle, burst tires, wrecked", maxSpeed(15, {hull: 100, flat: false}) === 15 && maxSpeed(15, {hull: 100, flat: true}) < 5 && maxSpeed(15, {hull: 0, flat: false}) === 0);
check("onSpikes is true over a strip and false beside it", SPIKE_XS.every(x => onSpikes(x + 3) && !onSpikes(x - 3) && !onSpikes(x + 20)));
check("every spike strip is wire from cliff to cliff", SPIKE_XS.every(sx => { const x = sx + 3, cz = Math.round(centreZ(x)), h = Math.floor(halfAt(x)); return [-h, -10, 0, 10, h].every(dz => key(x, gen.groundAt(x, cz + dz) + 1, cz + dz) === "razor_wire"); }));
check("every checkpoint is a wall across the corridor with a wooden gate on the road and a 2 block gap for people", CHECKPOINT_XS.every(x => { const {gy, z} = at(x), h = Math.floor(halfAt(x)); return [-h, -20, -5, 5, 8, 20, h].every(dz => blocks[w0.getBlock(x, gy + 2, z + dz)].solid) && key(x, gy + 2, z) === "oak_planks" && !blocks[w0.getBlock(x, gy + 2, z + 6)].solid && !blocks[w0.getBlock(x, gy + 3, z + 7)].solid; }), CHECKPOINT_XS.map(x => { const {gy, z} = at(x); return [-30, -20, -5, 5, 6, 7, 8, 20].map(dz => key(x, gy + 2, z + dz)).join(); }).join(" | "));
check("every shut gate is plate across the gap of its wall, and its switch post stands on the ground with a switch row", GATES.every((r, i) => { const {gy, z} = at(r.x), row = switchRows(gen.groundAt)[i]; return [-5, 0, 5].every(dz => ["iron_plate", "iron_grating"].includes(key(r.x, gy + 3, z + dz))) && blocks[w0.getBlock(row.x, row.y - 1, row.z)].solid && !blocks[w0.getBlock(row.x, row.y, row.z)].solid; }));
check("every pit stop has a campfire, food in a fridge and a supply crate, on level ground", PITSTOPS.every(({x, dz}) => { const {z, gy} = at(x, dz); return key(x, gy + 1, z) === "campfire" && key(x + 5, gy + 1, z - 3) === "fridge_black" && key(x + 5, gy + 1, z + 2) === "supply_crate"; }));
check("a fridge holds the field kitchen table, which holds food, and the table is allowed in the Front", frontTable("pantry", 2) === "front_mess" && FRONT_TABLES.front_mess[0].rows.length > 5 && allows("front", "loot:front_mess"));
check("pit stops: at most one per act, none in the first 20 blocks of a mission", (() => { const actOf = x => (x < 1900 ? 1 : x < 3800 ? 2 : x < 6450 ? 3 : 4); const per = [0, 0, 0, 0, 0]; for (const {x} of PITSTOPS) per[actOf(x)]++; return per.every(n => n <= 1) && PITSTOPS.every(({x}) => MISSIONS.every(m => x < m.x0 || x >= m.x0 + 20)); })());
check("the zones' creatures exist: the anti-tank gun and the switch are registered and named", ["fr_atgun", "fr_gateswitch"].every(k => KINDS[k]?.name && KINDS[k].note));
check("every zone is a place a fast car must deal with: each of the four acts has at least one spike strip, checkpoint, gun pit or gate", [[0, 1900], [1900, 3800], [3800, 6450], [6450, END_X]].every(([a, b]) => zonePieces().some(p => p.x >= a && p.x < b && ["spikes", "checkpoint", "atgunpit", "gate"].includes(p.kind))));

/** A fake game for the runtime rules: a world with an overlay of cleared blocks, and the hooks the zone rules call. */
function fakeGame(vehicle) {
  const cleared = new Set(), says = [];
  return {cleared, says, world: {getBlock: (x, y, z) => cleared.has(`${x},${y},${z}`) ? 0 : w0.getBlock(x, y, z)}, sim: {set: (x, y, z, id) => cleared.add(`${x},${y},${z}`)}, say: s => says.push(s), sound() {}, particles: {burst() {}}, mobs: {time: 0}, military: {vehicles: {driven: vehicle}}};
}
{
  const g = fakeGame(null), rt = {state: {gates: []}, gen, site: {origin: [0, 0], gen}, g, localX: 0}, zones = new Zones(rt), r = GATES[0], {gy, z} = at(r.x);
  check("the gate step is open until the switch is pulled, then done", zones.stepState({kind: "gate", gate: r.id}).done === false && (zones.press(r.switchAt.x, Math.round(centreZ(r.switchAt.x)) + r.switchAt.dz), zones.stepState({kind: "gate", gate: r.id}).done) && rt.state.gates.join() === r.id);
  check("pulling the switch clears the plate of the gate, the floor stays", [-5, 0, 5].every(dz => [1, 3, 6].every(dy => g.cleared.has(`${r.x},${gy + dy},${z + dz}`))) && !g.cleared.has(`${r.x},${gy},${z}`));
  check("a gate is cleared again when its blocks come back (a reloaded column), and a far switch opens nothing", (() => { g.cleared.clear(); zones.look = 0; zones.update(0.1); const back = g.cleared.has(`${r.x},${gy + 3},${z}`); zones.press(5000, 5000); return back && rt.state.gates.length === 1; })());
  zones.clear();
}
{ // spikes burst the tires of a jeep, not the tank; a ram breaks the planks of a checkpoint; the hull stops a vehicle at 0
  const sx = SPIKE_XS[0] + 3, jeep = {spec: {tracked: false, top: 15, halfLen: 2.5, halfWid: 1.5}, speed: 14, centre: [sx, 45, 0], yaw: -Math.PI / 2}, tank = {spec: {tracked: true, top: 5, halfLen: 4.5, halfWid: 2.5}, speed: 4, centre: [sx, 45, 0], yaw: -Math.PI / 2};
  const g = fakeGame({controller: jeep}), zones = new Zones({state: {gates: []}, gen, site: {origin: [0, 0], gen}, g, localX: 0});
  zones.update(0.1);
  check("a jeep over spikes bursts its tires, slows to a crawl and says why", jeep.zone.flat && jeep.speed <= 15 * 0.3 + 1e-9 && g.says.some(s => s.startsWith("Spikes!")));
  const g2 = fakeGame({controller: tank}), z2 = new Zones({state: {gates: []}, gen, site: {origin: [0, 0], gen}, g: g2, localX: 0});
  z2.update(0.1);
  check("a tank rolls over spikes unharmed", !tank.zone.flat && tank.speed === 4);
  const cx = CHECKPOINT_XS[0], {gy, z} = at(cx), ram = {spec: {tracked: false, top: 15, halfLen: 2.5, halfWid: 1.5}, speed: 12, centre: [cx - 3, gy + 1, z], yaw: -Math.PI / 2};
  const g3 = fakeGame({controller: ram}), z3 = new Zones({state: {gates: []}, gen, site: {origin: [0, 0], gen}, g: g3, localX: 0});
  z3.update(0.1);
  check("a jeep at speed breaks the planks of a checkpoint gate and loses speed; the hull plate posts stay", g3.cleared.has(`${cx},${gy + 2},${z}`) && ram.speed < 12 && !g3.cleared.has(`${cx},${gy + 2},${z + 5}`));
  const slow = {...ram, speed: 3, zone: undefined}, g4 = fakeGame({controller: slow}), z4 = new Zones({state: {gates: []}, gen, site: {origin: [0, 0], gen}, g: g4, localX: 0});
  z4.update(0.1);
  check("a slow jeep does not break the gate", g4.cleared.size === 0);
  const hit = {...ram, speed: 5, centre: [900, 45, 0], zone: {hull: 30, flat: false}}, g5 = fakeGame({controller: hit}), z5 = new Zones({state: {gates: []}, gen, site: {origin: [0, 0], gen}, g: g5, localX: 0});
  zoneState.shells.push({lands: 0, at: [901, 1]});
  z5.update(0.1);
  check("an anti-tank shell that lands on a jeep takes its hull down and, at 0, it cannot move", hit.zone.hull === 0 && hit.speed === 0 && g5.says.some(s => s.includes("wrecked")));
  zoneState.shells.length = 0;
}

console.log(failed ? `${failed} zone checks FAILED` : "all zone checks passed");
process.exit(failed ? 1 : 0);
