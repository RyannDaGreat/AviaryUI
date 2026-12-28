// Tests of walking into and out of the Tardis (src/game/tardis/): the door state machine (shut blocks, open lets in, swing time), the arrival spot inside (floor, no void, inside the bounds, over many
// seeds) and outside (a checked spot in front of the box over many worlds), the old arrival that put the player on the roof, the manager's doors, and the fault paths.
// Run: node tests/tardis_enter295.mjs     Exit code 1 when a check fails.
import {blocks, ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js"; // the late items
import {tardisGenerator, BUILDING} from "../src/game/tardis/gen.js";
import {FLOOR, ARRIVAL, SPOTS, ENTRY_SPOTS, DOOR, ROOMS, roomAt} from "../src/game/tardis/plan.js";
import {Door, spotOf, zoneWants, stepSwing, swingAngle, OPEN_SECONDS, CLOSE_SECONDS, ENTER_AT, OPEN_RANGE, OPEN_ANGLE, LATCH_RANGE} from "../src/game/tardis/door.js";
import {standProblems, openDirections, pickSpot, exitSpots, isSolidId, EXIT_DISTANCE} from "../src/game/tardis/arrival.js";
import {Tardis, boxKey} from "../src/game/tardis/manager.js";
import {writeBox, boxDoor} from "../src/game/tardis/boxes.js";
import {landingBox, roughness} from "../src/game/tardis/landing.js";
import {SEA} from "../src/game/constants.js";
import {partsOf} from "../src/game/multiblock/define.js";
import {createTerrain} from "../src/game/terrain.js";
import {CURRENT_ERA, ERA_OLD} from "../src/game/world/era.js";
import {CS, colIndex} from "../src/game/constants.js";
import {AGES, ageSeed} from "../src/game/ages/catalog.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// --- the door state machine
check("spotOf: ahead of a door and to its side", JSON.stringify(spotOf([0.5, 65, -10], [0, 0, 1], [0.5, 65, -6.5])) === JSON.stringify({ahead: 3.5, side: 0}) && spotOf([10.5, 64, 4], [0, 0, -1], [11.5, 64, 1]).ahead === 3 && spotOf([10.5, 64, 4], [0, 0, -1], [11.5, 64, 1]).side === 1);
check("a shut door opens for a visitor in its front zone, not from far, not from behind", zoneWants({ahead: 2, side: 0}, false) && !zoneWants({ahead: OPEN_RANGE + 0.1, side: 0}, false) && !zoneWants({ahead: -2, side: 0}, false) && !zoneWants({ahead: 2, side: 3}, false) && !zoneWants(null, false));
check("an open door stays open at a distance where a shut one would not open, and for someone in the doorway", zoneWants({ahead: 3.5, side: 0}, true) && !zoneWants({ahead: 3.5, side: 0}, false) && zoneWants({ahead: -0.3, side: 0.1}, true));
check("swing: opening takes OPEN_SECONDS, shutting CLOSE_SECONDS, never past 0 or 1", near(stepSwing(0, true, OPEN_SECONDS / 2), 0.5) && stepSwing(0.9, true, 5) === 1 && near(stepSwing(1, false, CLOSE_SECONDS / 2), 0.5) && stepSwing(0.1, false, 5) === 0);
check("the leaf angle goes 0 to OPEN_ANGLE and is smooth at the ends", swingAngle(0) === 0 && near(swingAngle(1), OPEN_ANGLE) && near(swingAngle(0.5), OPEN_ANGLE / 2) && swingAngle(0.05) < 0.05 * OPEN_ANGLE);
{
  const door = new Door(), front = {ahead: 1.5, side: 0}, DT = 1 / 60;
  check("a new door is shut and blocks", door.p === 0 && !door.walkable && door.angle === 0);
  let t = 0, events = [], walkableAt = null, fullAt = null;
  while (t < 3) { const e = door.step(DT, front); if (e) events.push(e); t += DT; if (walkableAt === null && door.walkable) walkableAt = t; if (fullAt === null && door.p === 1) fullAt = t; }
  check("a visitor in front: it starts to open (once)", events.join() === "opened");
  check("it is not walkable at once: closed blocks until the leaves have swung ENTER_AT", walkableAt !== null && walkableAt >= ENTER_AT * OPEN_SECONDS - 2 * DT && walkableAt <= ENTER_AT * OPEN_SECONDS + 2 * DT, `walkable after ${walkableAt?.toFixed(3)} s`);
  check("it swings fully open in OPEN_SECONDS", fullAt !== null && near(fullAt, OPEN_SECONDS, 2 * DT), `full after ${fullAt?.toFixed(3)} s`);
  events = []; t = 0; let shutAt = null;
  while (t < 3) { const e = door.step(DT, {ahead: 8, side: 0}); if (e) events.push(e); t += DT; if (shutAt === null && door.p === 0) shutAt = t; }
  check("a visitor who walks off: it swings shut in CLOSE_SECONDS and says so once", events.join() === "shut" && near(shutAt, CLOSE_SECONDS, 3 * DT), `shut after ${shutAt?.toFixed(3)} s`);
  const behind = new Door(); for (let i = 0; i < 120; i++) behind.step(DT, {ahead: -1.5, side: 0});
  check("a visitor behind the box does not open it", behind.p === 0);
  const click = new Door(); click.toggle(); for (let i = 0; i < 60; i++) click.step(DT, {ahead: 6, side: 0});
  check("a right click opens it from where the zone would not", click.walkable);
  click.toggle(); for (let i = 0; i < 60; i++) click.step(DT, {ahead: 1, side: 0});
  check("a right click on an open door shuts it, and it stays shut while the visitor stands at it", click.p === 0);
  for (let i = 0; i < 60; i++) click.step(DT, {ahead: LATCH_RANGE + 2, side: 0});
  for (let i = 0; i < 90; i++) click.step(DT, {ahead: 1, side: 0});
  check("having walked off beyond LATCH_RANGE, the door follows the visitor again", click.walkable);
  const out = new Door(); out.disarm(); for (let i = 0; i < 120; i++) out.step(DT, {ahead: 0.9, side: 0});
  check("a visitor who has just stepped out of the door: it stays shut at their back", out.p === 0);
  for (let i = 0; i < 30; i++) out.step(DT, {ahead: 4, side: 0});
  for (let i = 0; i < 90; i++) out.step(DT, {ahead: 1.5, side: 0});
  check("...until they have walked off from it once; then it opens again when they come back", out.walkable);
  const stay = new Door(); for (let i = 0; i < 120; i++) stay.step(DT, {ahead: 1, side: 0});
  for (let i = 0; i < 120; i++) stay.step(DT, {ahead: 0.1, side: 0});
  check("it never swings shut on someone standing in the doorway", stay.p === 1);
}

// --- the generated inside: arrival spots over many seeds
const solid = (get, x, y, z) => isSolidId(get(x, y, z));
const insideWorld = seed => {
  const gen = tardisGenerator(seed), cols = new Map();
  return (x, y, z) => {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = `${cx},${cz}`;
    if (!cols.has(k)) cols.set(k, gen.column(cx, cz).blocks);
    return y < 0 || y >= 128 ? 0 : cols.get(k)[colIndex(x - cx * CS, y, z - cz * CS)];
  };
};
const SEEDS = Array.from({length: 40}, (_, i) => i * 7919 + 1);
{
  let bad = [], voids = 0;
  for (const seed of SEEDS) {
    const get = insideWorld(seed), {spot, rejected} = pickSpot(get, ENTRY_SPOTS, {bounds: BUILDING});
    if (!spot || spot !== ENTRY_SPOTS[0] || rejected.length) bad.push(seed);
    for (const s of Object.values(SPOTS)) if (standProblems(get, s).length || openDirections(get, s, BUILDING).length) voids++;
  }
  check(`the arrival spot has floor, room for the body and walls on every side, in ${SEEDS.length} seeds`, bad.length === 0, bad.join(" "));
  check("every named spot of the Tardis passes the same check", voids === 0, `${voids} failures`);
}
{
  const get = insideWorld(1), flood = (start) => { // every cell of air reachable from the arrival without a wall between: must stay inside the building, never reaching a cell outside its footprint
    const [x0, y0, z0, x1, y1, z1] = BUILDING, seen = new Set(), key = (x, y, z) => `${x},${y},${z}`, stack = [start];
    seen.add(key(...start));
    let escaped = null;
    while (stack.length) {
      const [x, y, z] = stack.pop();
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const n = [x + dx, y + dy, z + dz], k = key(...n);
        if (seen.has(k) || solid(get, ...n)) continue;
        if (n[0] < x0 || n[0] > x1 || n[1] < y0 || n[1] > y1 || n[2] < z0 || n[2] > z1) { escaped ??= n; continue; }
        seen.add(k); stack.push(n);
      }
    }
    return {cells: seen.size, escaped};
  };
  const {cells, escaped} = flood([Math.floor(ARRIVAL.x), ARRIVAL.y, Math.floor(ARRIVAL.z)]);
  check("everything open that you can reach from the arrival is inside the building (no hole to the void in the walls, floor or ceiling)", escaped === null && cells > 5000, `${cells} open cells, escape at ${escaped}`);
}
{
  const get = insideWorld(1), old = {x: 0.5, y: FLOOR + 1, z: DOOR.z + 1 - 0.04};
  const why = standProblems(get, old);
  check("the OLD arrival (the plane of the inner door, 0.04 from the wall) is rejected: the body is inside the wall", why.some(w => w.includes("inside the block")), why[0]);
  check("the check rejects a spot over a void (no floor), and one in a closed rock (inside blocks)", standProblems(() => 0, {x: 0.5, y: 10, z: 0.5}).some(w => w.includes("no solid floor")) && standProblems(() => ID.stone, {x: 0.5, y: 10, z: 0.5}).length > 0);
  check("the check rejects cells that are not loaded", standProblems(() => -1, {x: 0.5, y: 10, z: 0.5}).some(w => w.includes("not loaded")));
  check("openDirections names the sides that have no wall (a lone floor in the void)", openDirections((x, y) => y === 9 ? ID.stone : 0, {x: 0.5, y: 10, z: 0.5}, [-20, 0, -20, 20, 40, 20]).sort().join() === "east,north,south,up,west");
  check("the arrival is on the console room floor, facing the console (yaw PI looks south) and 3 blocks from the door zone", roomAt(Math.floor(ARRIVAL.x), Math.floor(ARRIVAL.z))?.id === "console" && ARRIVAL.yaw === Math.PI && ARRIVAL.z - (DOOR.z + 1) > OPEN_RANGE);
  check("a fault: when no spot passes, pickSpot gives null and the reasons", (() => { const r = pickSpot(() => 0, ENTRY_SPOTS, {bounds: BUILDING}); return r.spot === null && r.rejected.length === ENTRY_SPOTS.length && r.rejected.every(x => x.why.length); })());
  check("the room has a ceiling over the arrival: a body that falls lands in the room (roof above, row of solid)", ROOMS[0].h === 10 && solid(get, 0, FLOOR + ROOMS[0].h + 1, -6));
}

// --- outside: the checked spot in front of the box, in many worlds
const outsideWorld = (terrain, box) => {
  const cols = new Map(), parts = new Map(partsOf("tardis", box.x, box.y, box.z, box.f).map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
  return (x, y, z) => {
    const over = parts.get(`${x},${y},${z}`); if (over) return over;
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = `${cx},${cz}`;
    if (!cols.has(k)) cols.set(k, terrain.generateColumn(cx, cz).blocks);
    const b = cols.get(k), h = b.length / (CS * CS);
    return y < 0 ? ID.stone : y >= h ? 0 : b[colIndex(x - cx * CS, y, z - cz * CS)];
  };
};
/** The landing the game picks (runtime.js pick): dry ground, the smoothest of a dozen looks round the point (the same rule, so the test sees the boxes the game makes). */
function landing(terrain, x, z, dry = true) {
  let best = null;
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, r = 5 + 3 * i, px = Math.floor(x + r * Math.cos(a)), pz = Math.floor(z + r * Math.sin(a));
    if (dry && terrain.surfaceY(px, pz) <= SEA) continue;
    const rough = roughness(terrain, px, pz);
    if (!best || rough < best.rough) best = {px, pz, rough};
  }
  return best ? landingBox(terrain, best.px, best.pz) : null;
}
function outsideRun(label, terrain, points, dry = true) {
  let found = 0, total = 0, notFirst = 0, bad = 0, floating = 0; const none = [];
  for (const [x, z] of points) {
    const box = landing(terrain, x, z, dry);
    if (!box) continue;
    const get = outsideWorld(terrain, box);
    // the harness's blocks are the terrain generator's own columns: where surfaceY says higher ground than they hold (a landing the game would put in the air) the box floats: counted, not tested
    if (!isSolidId(get(box.x, box.y - 1, box.z))) { floating++; continue; }
    const {spot} = pickSpot(get, exitSpots(box), {solid: isSolidId});
    total++;
    if (!spot) { none.push(JSON.stringify(box)); continue; }
    found++;
    if (standProblems(get, spot).length) bad++;
    if (spot.x !== exitSpots(box)[0].x || spot.z !== exitSpots(box)[0].z) notFirst++;
  }
  check(`${label}: a checked spot in front of the box for ${found} of ${total} landings; none unchecked`, bad === 0 && found * 4 >= total * 3 && total > 0, `${total - found} with none (they would get the nearest open ground), ${notFirst} not straight in front (a step or a tree), ${floating} floating boxes skipped${none.length ? " (none: " + none.join(" ") + "; a door against a house wall: the game then uses the nearest open ground)" : ""}`);
}
const POINTS = [[0, 0], [37, -91], [-250, 120], [600, 600], [-900, -40], [123, 456]];
for (const seed of ["penguin", "tardis-1", "walk-in", "moon-base"]) {
  outsideRun(`home world ${seed}, era ${CURRENT_ERA}`, createTerrain(seed, CURRENT_ERA), POINTS);
}
outsideRun("home world penguin, the oldest era", createTerrain("penguin", ERA_OLD), POINTS);
for (const age of AGES.slice(0, 4)) {
  const terrain = createTerrain(ageSeed(age.id, "penguin")), s = age.spawn;
  outsideRun(`Age ${age.id}`, terrain, [[s[0], s[2]], [s[0] + 5, s[2] + 5], [s[0] - 6, s[2] + 2]], false);
}
{
  // an underground cave: a tunnel 3 wide and 4 high in solid stone, the box at its end with its door along the tunnel; and a door against a wall (no room at all)
  const cave = (x, y, z) => y < 40 || y > 44 || Math.abs(z) > 1 || x < 0 || x > 30 ? ID.stone : 0, box = {x: 0, y: 40, z: 0, f: 1}, parts = new Set(partsOf("tardis", 0, 40, 0, 1).map(([x, y, z]) => `${x},${y},${z}`));
  const get = (x, y, z) => parts.has(`${x},${y},${z}`) ? ID.tardis : cave(x, y, z), {spot} = pickSpot(get, exitSpots(box));
  check("an underground tunnel: the spot is on the tunnel floor in front of the box", !!spot && spot.y === 40 && spot.x > 1 && standProblems(get, spot).length === 0, JSON.stringify(spot));
  const walled = (x, y, z) => parts.has(`${x},${y},${z}`) ? ID.tardis : y < 40 || (x === 2 && y < 50) || x < 0 ? ID.stone : 0;
  const r = pickSpot(walled, exitSpots(box));
  check("a box with its door against a wall: no spot passes, every rejection says why (the game then uses the nearest open ground and shows a fault)", r.spot === null && r.rejected.length === exitSpots(box).length && r.rejected.every(x => x.why.length));
}

// --- the manager: doors of the boxes, the portal pair only walkable when open (the interior is in the same world: no world switch, so no loading state)
{
  const events = [], pins = new Map(), edits = new Map(), box = {x: 8, y: 50, z: 8, f: 2}; writeBox(edits, box, true);
  const portals = {list: [null, null], far: [null, null], commit(i, P) { this.list[i] = P; this.far[i] = null; }, clear() { this.list = [null, null]; this.far = [null, null]; }};
  const body = {x: 8.5, y: 50, z: 8.5 + 20}, world = {edits, on() {}, pin: (k, ...a) => pins.set(k, a), unpin: k => pins.delete(k)};
  const game = {seed: "penguin", ages: {id: null, linking: false}, loading: false, world, portals, portalGun: {travelling: false, shots: []}, mobs: {list: []}, player: {body}, finds: {props: null}, sound: n => events.push(n), say: t => events.push("say:" + t)};
  const t = new Tardis(game), door = t.doorOf(box);
  let loadingSeen = false;
  const frame = (n, z = body.z) => { body.z = z; for (let i = 0; i < n; i++) { t.update(1 / 60); if (game.loading || game.ages.linking) loadingSeen = true; } };
  frame(60, 8.5 + 9);
  check("near the box: the pair is made, the door is shut, both portals are shut and sealed, and the console room is pinned", door.p === 0 && portals.list[0]?.door && portals.list[1]?.door && portals.list[0].shut === true && portals.list[0].sealed === true && portals.list[1].shut === true && pins.has("tardis-room"));
  check("the far end is in the SAME world: the inner door's frame carries an interior number and no far link is used", Number.isInteger(portals.list[1].interior) && portals.far[0] === null && portals.far[1] === null);
  frame(60, 8.5 + 1.6);
  check("walking up to the door: it opens with a creak", door.p > 0 && events.includes("tardis_creak"), events.join());
  frame(60, 8.5 + 9); frame(20, 8.5 + 1.6);
  check("a door only just opening is still shut for the portal (no walking through a leaf)", !door.walkable && portals.list[0].shut === true);
  frame(60, 8.5 + 1.6);
  check("fully open: both portals are open for the body (not shut, not sealed)", door.walkable && portals.list[0].shut === false && portals.list[0].sealed === false && portals.list[1].shut === false);
  frame(120, 8.5 + 7);
  check("walking away: it swings shut with the thud, and its portals are shut again", door.p === 0 && events.includes("tardis_door") && portals.list[0]?.shut !== false);
  body.z = 8.5 + 1.2;
  check("a right click on the box opens it (and says so); a second one shuts it", (() => { const before = events.length; const id = partsOf("tardis", 8, 50, 8, 2)[0][3], hit = {id, x: 8, y: 50, z: 8}; t.use(hit); const open = door.hold === "open"; frame(10, 8.5 + 1.2); t.use(hit); return open && door.hold === "shut" && events.slice(before).some(e => e.includes("swings shut")); })());
  frame(30, 8.5 + 100);
  check("far away: the pair is closed and the pins are gone (small memory)", portals.list[0] === null && pins.size === 0);
  // passing through: the ends swap, the player's pin follows
  frame(60, 8.5 + 9);
  game.mobs.list.push({friend: true, body: {x: body.x, y: body.y, z: body.z + 2, vx: 1, vy: 0, vz: 1}});
  const eye = [body.x, body.y + 1.6, body.z];
  t.passed(portals.list[0], portals.list[1], eye);
  check("passing into the room: the pin moves to the land round the box and a friend comes along", pins.has("tardis-land") && !pins.has("tardis-room") && game.mobs.list[0].body.vx === 0);
  check("the loading state never became active during the trip (no Age link, no fade)", loadingSeen === false);
}
{
  // the real Portals class (portals.js) honours `shut`: no cell behind a shut portal is open for the body
  const {Portals, makePortal} = await import("../src/game/portals.js");
  const P = new Portals({world: {getBlock: () => 0}, player: {body: {x: 0, y: 0, z: 0}, eye: [0, 0, 0], dir: [0, 0, 1]}});
  const frame = {...makePortal([0.5, 65.95, -10], [0, 0, 1], [0, 1, 0]), w: 0.8, h: 1.9, door: true};
  P.list[0] = frame; P.far[1] = {world: "tardis", P: frame};
  frame.shut = true; const shutLinked = P.linked(0), shutHole = P.holes(0, 65, -11);
  frame.shut = false; const openLinked = P.linked(0);
  check("Portals.linked: a shut door leads nowhere and opens no cells; an open one does", shutLinked === false && shutHole === false && openLinked === true, `${shutLinked} ${shutHole} ${openLinked}`);
}

// --- the world edge guard and the walls: nothing generated is open to the void; the building bounds hold the rooms
check("the building bounds hold every room with its walls", ROOMS.every(r => r.rect[0] > BUILDING[0] && r.rect[1] > BUILDING[2] && r.rect[2] < BUILDING[3] && r.rect[3] < BUILDING[5]) && BUILDING[1] < FLOOR && BUILDING[4] > FLOOR + 10);

console.log(failed ? `tardis_enter295: ${failed} check(s) FAILED` : "tardis_enter295: all checks passed");
process.exit(failed ? 1 : 0);
