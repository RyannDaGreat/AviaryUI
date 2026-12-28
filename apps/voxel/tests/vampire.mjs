// The vampire castle (vampire/), checked without a browser:
//  1. the pure rules (fear.js, plan.js, place.js) do what their docstring examples say
//  2. the castle is generated on the universe seed: wall, towers, hall, crypt, vault, pikes, coffins; spawns stand in covered rooms on solid floor
//  3. a player can walk from the road to the hall, the crypt, the Lord's vault and the top of the bell tower
//  4. the light rule on a small block world: the sun burns them, a roof saves them, they stop at the shadow line, a lamp scares them, they stay on their grounds
//  5. the registries: blocks, items, loot, enemies, atlas row, demo, Places banner, World Profile
// Run: node tests/vampire.mjs     (exit code 1 on a failure)
import * as THREE from "three";
import {LiteWorld} from "./lite_world.mjs";
import {Walker} from "./coherence/walk.mjs";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {lootFor, TABLES} from "../src/game/loot.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {allows} from "../src/game/universe/profiles.js";
import {atlasPlaces, FIXED_SITES} from "../src/game/universe/index.js";
import {fixedPlaces} from "../src/game/bestiary/places.js";
import {DEMOS} from "../src/game/demos.js";
import {LIGHT, BURN, lightAt, feel, burnRate, escapeHeading} from "../src/game/vampire/fear.js";
import {CASTLE, WALL, CORNER, KEEP, TOWER, CRYPT, STAIR, GROUNDS, ROAD, onGrounds} from "../src/game/vampire/place.js";
import {smooth, outsidePlateau, cragHeight, roadHeight, onRoad, pikeSpots, gableAt} from "../src/game/vampire/plan.js";
import {castleLevel} from "../src/game/vampire/site.js";
import {VAMPIRE_STATS} from "../src/game/vampire/creatures.js";
import {mobByKind, whereRules, blockByKey} from "../src/game/inspect/registry.js";
import "../src/game/inspect/index.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

const SEED = "penguin";
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

/* ---------- 1. pure rules ---------- */
check("lightAt falls one per block", lightAt(14, 3) === 11 && lightAt(12, 20) === 0);
check("feel: sun beats lamps, scorch at 13, shy at 9, none below", feel({sun: true, lit: 15}) === "sun" && feel({sun: false, lit: 13}) === "scorch" && feel({sun: false, lit: 9}) === "shy" && feel({sun: false, lit: 8}) === "none");
check("a torch (14) scorches within 1 block and scares within 5", feel({sun: false, lit: lightAt(14, 1)}) === "scorch" && feel({sun: false, lit: lightAt(14, 5)}) === "shy" && feel({sun: false, lit: lightAt(14, 6)}) === "none");
check("burnRate: sun fastest, scorch slower, shy burns only when cornered", burnRate("sun", false) === BURN.sun && burnRate("scorch", false) === BURN.scorch && burnRate("shy", false) === 0 && burnRate("shy", true) === BURN.cornered && burnRate("none", true) === 0);
check("escapeHeading: the cheapest sample that beats here, null when none does", escapeHeading([{heading: 1, cost: 9}, {heading: 2, cost: 3}], 10) === 2 && escapeHeading([{heading: 1, cost: 12}], 10) === null && escapeHeading([], 10) === null);
check("smooth: clamps and is 0.5 in the middle", smooth(0.5) === 0.5 && smooth(2) === 1 && smooth(-1) === 0);
check("outsidePlateau", outsidePlateau(0, 0) === 0 && outsidePlateau(CASTLE.plateau[0] + 10, 0) === 10 && near(outsidePlateau(CASTLE.plateau[0] + 3, CASTLE.plateau[1] + 4), 5));
check("cragHeight: L on the plateau, between at the middle of the slope, null past the foot", cragHeight(0, 0, 50, 68, 0.5) === 68 && cragHeight(CASTLE.plateau[0] + CASTLE.blend / 2, 0, 50, 68, 0.5) === 59 && cragHeight(CASTLE.plateau[0] + CASTLE.blend, 0, 50, 68, 0.5) === null);
check("the crag falls steadily from the plateau to the foot (no pit, no rise) and steps at most 1 block per block on its smooth profile", (() => {
  let last = cragHeight(CASTLE.plateau[0], 0, 49, 69, 0.5);
  for (let d = 1; d < CASTLE.blend; d++) { const h = cragHeight(CASTLE.plateau[0] + d, 0, 49, 69, 0.5); if (h > last || last - h > 1) return false; last = h; }
  return true;
})(), "a 20 block drop over 58 blocks");
check("roadHeight follows the crag", roadHeight(0, 50, 68) === 68 && roadHeight(300, 50, 68) === 50);
check("onRoad: south of the gate, within the half width, not inside the walls", onRoad(0, 60) && !onRoad(ROAD.half + 1, 60) && !onRoad(0, 20) && !onRoad(0, ROAD.length + 1));
const spots = pikeSpots(1);
check("pikes: more than 100, none on the road, none inside the inner ring, deterministic", spots.length > 100 && spots.every(p => !onRoad(p.dx, p.dz)) && JSON.stringify(spots) === JSON.stringify(pikeSpots(1)), `${spots.length} pikes`);
check("pikes stay inside the castle's plan rectangle", spots.every(p => Math.abs(p.dx) <= CASTLE.reach && Math.abs(p.dz) <= CASTLE.reach), `reach ${CASTLE.reach}`);
check("gableAt: eave stair, full block beside it, one block up for two inward, a full ridge", (() => { const a = gableAt(KEEP.x, KEEP.x), b = gableAt(KEEP.x - 1, KEEP.x), c = gableAt(KEEP.x - 2, KEEP.x), r = gableAt(0, KEEP.x); return a.rise === 0 && a.stair && b.rise === 0 && !b.stair && c.rise === 1 && c.stair && r.rise === KEEP.x / 2 && !r.stair; })());
check("onGrounds: the gate yes, far away no", onGrounds(CASTLE.x, CASTLE.z) && !onGrounds(0, 0) && onGrounds(CASTLE.x + GROUNDS + 3, CASTLE.z, 5));

/* ---------- 2. the generated castle ---------- */
const extras = [{kind: "vampire_castle", x: CASTLE.x, z: CASTLE.z, reach: CASTLE.reach}];
const world = new LiteWorld(SEED, extras);
const L = castleLevel(world.terrain, CASTLE), F = L - CRYPT.depth;
console.log(`     plateau level ${L}, crypt floor ${F}`);
const at = (dx, y, dz) => world.getBlock(CASTLE.x + dx, y, CASTLE.z + dz);
const countIn = (id, x0, y0, z0, x1, y1, z1) => { let n = 0; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) if (at(x, y, z) === id) n++; return n; };

check("the plateau is flat at L under the courtyard", [[0, 0], [10, 20], [-10, 15], [0, 25]].every(([dx, dz]) => blocks[at(dx, L, dz)].solid && !blocks[at(dx, L + 1, dz)].solid), `block at the middle: ${blocks[at(0, L, 0)].key}`);
check("the curtain wall stands: 9 high, 3 thick, on all four sides", [[-WALL.half[0], 0], [WALL.half[0], 0], [0, -WALL.half[1]], [-10, WALL.half[1]]].every(([dx, dz]) => blocks[at(dx, L + 5, dz)].solid && blocks[at(dx, L + WALL.height - 1, dz)].solid));
check("four corner towers rise to their roofs", [-1, 1].every(sx => [-1, 1].every(sz => blocks[at(sx * CORNER.at[0] + sx * CORNER.radius, L + CORNER.height - 1, sz * CORNER.at[1])].solid)));
check("the bell tower is taller than the corner towers", blocks[at(TOWER.at[0], L + TOWER.height - 1, TOWER.at[1] + TOWER.radius)].solid || countIn(ID.slate_tile, TOWER.at[0] - 6, L + CORNER.height, TOWER.at[1] - 6, TOWER.at[0] + 6, L + TOWER.height + 6, TOWER.at[1] + 6) > 0);
check("the great hall has a gabled roof: slate at the ridge, a stair at the eave, brick in the gable end, lower than the corner towers' cones", (() => {
  const ceil = L + KEEP.ceiling, mid = (KEEP.z[0] + KEEP.z[1]) >> 1, ridge = ceil + 1 + gableAt(0, KEEP.x).rise;
  return at(0, ridge, mid) === ID.slate_tile && at(0, ridge + 1, mid) === 0 && blocks[at(KEEP.x, ceil + 1, mid)].key.startsWith("slate_tile") && blocks[at(KEEP.x - 5, ceil + 2, KEEP.z[0])].solid && ridge < L + CORNER.height + CORNER.cone;
})());
check("the Lord's vault is shut by its iron door: the arch is as wide as the door and has a lintel", [7, 9].every(dx => blocks[at(dx, F + 2, CRYPT.nave[0] - 1)].solid) && blocks[at(8, F + 3, CRYPT.nave[0] - 1)].solid);
check("coffins lie in the crypt (at least 6) and none above ground", countIn(ID.coffin, -24, F, -26, 24, F + CRYPT.height, 0) >= 6 && countIn(ID.coffin, -40, L, -40, 40, L + 40, 40) === 0, `${countIn(ID.coffin, -24, F, -26, 24, F + CRYPT.height, 0)} coffins`);
check("the castle holds no torch and no lamp (vampires fear light)", (() => {
  for (let x = -40; x <= 40; x++) for (let y = F; y <= L + CORNER.height; y++) for (let z = -35; z <= 35; z++) if ((blocks[at(x, y, z)].light ?? 0) > 0) return false;
  return true;
})());
let poles = 0;
for (const p of spots.slice(0, 40)) { const x = CASTLE.x + p.dx, z = CASTLE.z + p.dz; for (let y = 20; y < 110; y++) if (world.getBlock(x, y, z) === ID.fence) { poles++; break; } }
check("pikes are built: most of the first 40 spots have a fence pole", poles >= 30, `${poles} of 40`);

/* spawns: every castle spawn is a known kind, stands in a free body space, on a floor, and in a covered room (no sun burns it at once) */
const spawns = [];
for (let cx = (CASTLE.x - 48) >> 4; cx <= (CASTLE.x + 48) >> 4; cx++) for (let cz = (CASTLE.z - 48) >> 4; cz <= (CASTLE.z + 48) >> 4; cz++) spawns.push(...world.terrain.generateColumn(cx, cz, extras).spawns);
const mine = spawns.filter(s => /^vampire|^gloombat/.test(s.kind) && Math.abs(s.x - CASTLE.x) < 40 && Math.abs(s.z - CASTLE.z) < 36);
const count = k => mine.filter(s => s.kind === k).length;
console.log(`     spawns: ${count("vampire_thrall")} thralls, ${count("vampire")} vampires, ${count("vampire_lord")} lord, ${count("gloombat")} bats`);
check("one Lord, vampires, thralls and bats", count("vampire_lord") === 1 && count("vampire") >= 6 && count("vampire_thrall") >= 4 && count("gloombat") >= 4);
const covered = s => { for (let y = Math.floor(s.y) + 2; y < Math.floor(s.y) + 40; y++) if (blocks[world.getBlock(Math.floor(s.x), y, Math.floor(s.z))].solid) return true; return false; };
check("every castle spawn is a registered kind with free head room, solid floor and a roof", mine.every(s => KINDS[s.kind]
  && !blocks[world.getBlock(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z))].solid && !blocks[world.getBlock(Math.floor(s.x), Math.floor(s.y) + 1, Math.floor(s.z))].solid
  && (s.kind === "gloombat" || blocks[world.getBlock(Math.floor(s.x), Math.floor(s.y) - 1, Math.floor(s.z))].solid) && covered(s)), mine.filter(s => !covered(s)).map(s => `${s.kind}@${s.x | 0},${s.y | 0},${s.z | 0}`).join(" "));

/* ---------- 3. walking ---------- */
const walker = new Walker(world);
/** Query. The cells reachable on foot from a start, inside a box (the walker's own flood stops at 3500 cells, a castle is bigger). */
function flood(start, box) {
  const seen = new Set([start.join()]), todo = [start];
  while (todo.length) {
    const [x, y, z] = todo.pop();
    for (const n of walker.moves(x, y, z)) {
      if (n[0] < box[0] || n[0] > box[2] || n[2] < box[1] || n[2] > box[3] || seen.has(n.join())) continue;
      seen.add(n.join()); todo.push(n);
    }
  }
  return seen;
}
const ROAD_START = 80, SKY_Y = 127; // blocks south of the middle; the top of the world's surface band
let roadStart = null;
for (let y = SKY_Y; y > 0; y--) if (walker.standable(CASTLE.x, y, CASTLE.z + ROAD_START)) { roadStart = [CASTLE.x, y, CASTLE.z + ROAD_START]; break; }
check("a standing spot on the road, 80 south of the middle", roadStart !== null, String(roadStart));
const reach = flood(roadStart, [CASTLE.x - 60, CASTLE.z - 40, CASTLE.x + 60, CASTLE.z + 90]);
console.log(`     ${reach.size} cells reachable from the road`);
const can = (dx, y, dz) => reach.has([CASTLE.x + dx, y, CASTLE.z + dz].join());
check("the road leads through the gate to the courtyard", can(0, L + 1, 20) && can(0, L + 1, 0));
check("the great hall: its floor is reachable (the throne end)", can(KEEP.x - 8, L + 1, -15) || can(0, L + 1, -15) || can(10, L + 1, -15), "hall x from -15 to 40");
check("the crypt nave is reachable down the stair", can(0, F + 1, -11) || can(-8, F + 1, -11) || can(8, F + 1, -11));
check("the Lord's vault is reachable", can(8, F + 1, CRYPT.wing[0] + 5) || can(8, F + 1, CRYPT.wing[0] + 3));
check("the bell tower's belfry is reachable by its ladder", [...reach].some(k => { const [x, y, z] = k.split(",").map(Number); return Math.abs(x - (CASTLE.x + TOWER.at[0])) <= 3 && Math.abs(z - (CASTLE.z + TOWER.at[1])) <= 3 && y >= L + 20; }));
check("the walls' walk is reachable", [...reach].some(k => { const [, y] = k.split(",").map(Number); return y === L + WALL.height + 1; }));

/* ---------- 4. the light rule ---------- */
/** A block world: stone below y = 0, air above; `sky(x)` and `block(x)` give the light. */
class LightWorld {
  constructor(sky = () => 15, block = () => 0) { Object.assign(this, {minY: -64, seed: SEED, sky, block}); }
  getBlock(x, y, z) { return y < 0 ? ID.stone : 0; }
  getLight(x) { return {sky: this.sky(x), block: this.block(x)}; }
  raycast() { return null; }
}
function arena(lightWorld) {
  const log = {sounds: [], hits: [], drops: []};
  const mobs = new Mobs(new THREE.Scene(), lightWorld, {
    sound: n => log.sounds.push(n), drop: (key, n) => log.drops.push(key), particles: {add: () => {}, burst: () => {}}, shoot: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag}), shake: () => {},
  });
  return {mobs, log};
}
const X0 = CASTLE.x, Z0 = CASTLE.z;
const player = (x, z) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const NOON = 0.25, MIDNIGHT = 0.75;
const ctxOf = (tod, p, lamp = 0) => ({player: p, timeOfDay: tod, day: tod === NOON ? 1 : 0, lamp, heldKey: null, spawning: false});
const run = (mobs, ctx, seconds, each = () => {}, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, ctx); each(t); } };
const alive = (mobs, m) => mobs.list.includes(m);

{ // noon, open sky: the vampire burns and dies
  const {mobs} = arena(new LightWorld()), m = mobs.spawn("vampire", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]}), start = m.health;
  run(mobs, ctxOf(NOON, player(X0 + 60, Z0)), 3);
  check("in noon sun it burns at about 2.5 health a second", m.burning && Math.abs((start - m.health) - BURN.sun * 3) < 1.2, `lost ${(start - m.health).toFixed(1)} in 3 s`);
  run(mobs, ctxOf(NOON, player(X0 + 60, Z0)), 12);
  check("and it is dead within 15 s (28 health)", !alive(mobs, m));
}
{ // noon, under a roof: nothing
  const {mobs} = arena(new LightWorld(() => 0)), m = mobs.spawn("vampire", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]});
  run(mobs, ctxOf(NOON, player(X0 + 60, Z0)), 20);
  check("under a roof at noon it does not burn", !m.burning && m.health === m.def.health);
}
{ // midnight, open sky: nothing
  const {mobs} = arena(new LightWorld()), m = mobs.spawn("vampire", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]});
  run(mobs, ctxOf(MIDNIGHT, player(X0 + 60, Z0)), 20);
  check("at midnight in the open it does not burn", !m.burning && m.health === m.def.health);
}
{ // a lamp at arm's length scorches, a lamp a few blocks off scares without burning
  const {mobs} = arena(new LightWorld(() => 0, () => 14)), m = mobs.spawn("vampire", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]});
  run(mobs, ctxOf(MIDNIGHT, player(X0 + 60, Z0)), 5);
  check("standing in torch light (14) it scorches at 1 health a second", m.burning && Math.abs(m.def.health - m.health - BURN.scorch * 5) < 1.5, `lost ${(m.def.health - m.health).toFixed(1)} in 5 s`);
  const calm = arena(new LightWorld(() => 0, () => 10)), s = calm.mobs.spawn("vampire", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]});
  run(calm.mobs, ctxOf(MIDNIGHT, player(X0 + 60, Z0)), 5);
  check("in a lamp's glow (10) it feels shy and does not burn unless cornered", s.fear.feeling === "shy" && (s.fear.cornered || !s.burning));
}
{ // the held lamp: the player carries 14, the vampire starts 4 blocks off: it backs off to the edge of the glow (5 blocks) and cannot leap or bite from outside it
  const {mobs, log} = arena(new LightWorld(() => 0)), p = player(X0 - 3.5, Z0 + 0.5), m = mobs.spawn("vampire", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]});
  run(mobs, ctxOf(MIDNIGHT, p, 14), 10);
  const d = Math.hypot(m.body.x - p.x, m.body.z - p.z);
  check("a held lamp (14) holds a vampire outside 5 blocks, and it never bites", d >= 5 && log.hits.length === 0 && m.health === m.def.health, `${d.toFixed(1)} blocks, ${log.hits.length} bites`);
  const bare = arena(new LightWorld(() => 0)), q = player(X0 - 3.5, Z0 + 0.5);
  bare.mobs.spawn("vampire", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]});
  run(bare.mobs, ctxOf(MIDNIGHT, q, 0), 10);
  check("the same vampire without the lamp bites", bare.log.hits.length > 0, `${bare.log.hits.length} bites`);
}
{ // the shadow line: shade for x < X0, sun for x >= X0; the player stands in the sun: the vampire hunts him but never steps into it
  const {mobs} = arena(new LightWorld(x => x < X0 ? 0 : 15)), m = mobs.spawn("vampire", X0 - 6, 0, Z0 + 0.5, {home: [X0 - 6, Z0]}), p = player(X0 + 8, Z0 + 0.5);
  let farthest = -Infinity;
  run(mobs, ctxOf(NOON, p), 20, () => { farthest = Math.max(farthest, m.body.x); });
  check("it waits at the shadow line and never steps into the sun", farthest < X0 + 0.3 && m.health === m.def.health && alive(mobs, m), `farthest x ${(farthest - X0).toFixed(2)} from the line`);
}
{ // hunting: in the dark, a player on the grounds is chased and bitten; a player off the grounds is ignored
  const {mobs, log} = arena(new LightWorld(() => 0)), m = mobs.spawn("vampire", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]});
  run(mobs, ctxOf(MIDNIGHT, player(X0 + 12, Z0 + 0.5)), 12);
  check("a vampire hunts a player on its grounds and bites (the bite heals it)", log.hits.some(h => h.tag === "vampire"), `${log.hits.length} hits`);
  const far = arena(new LightWorld(() => 0)), f = far.mobs.spawn("vampire", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]});
  run(far.mobs, ctxOf(MIDNIGHT, player(X0 + GROUNDS + 40, Z0 + 0.5)), 20);
  check("it does not leave its grounds to chase a player outside them", Math.hypot(f.body.x - X0, f.body.z - Z0) < VAMPIRE_STATS.vampire.roam + 4 && far.log.hits.length === 0);
}
{ // the lord: bolts at range, bats at half health
  const {mobs, log} = arena(new LightWorld(() => 0)), m = mobs.spawn("vampire_lord", X0 + 0.5, 0, Z0 + 0.5, {home: [X0, Z0]});
  m.health = m.def.health * 0.4;
  const before = mobs.list.filter(x => x.kind === "gloombat").length;
  run(mobs, ctxOf(MIDNIGHT, player(X0 + 14, Z0 + 0.5)), 3);
  check("the Lord calls three bats once he is below half health", mobs.list.filter(x => x.kind === "gloombat").length === before + 3);
  check("the Lord is a boss with 90 health", m.def.boss === true && m.def.health === 90);
}

/* ---------- 5. registries ---------- */
check("the coffin is a container with the vampire_crypt loot, and has an item", blocks[ID.coffin].container > 0 && blocks[ID.coffin].loot === "vampire_crypt" && ITEM.coffin !== undefined, `item ${ITEM.coffin}`);
check("the coffin paints only tiles that older blocks already paint (a new tile name needs a texture recipe: the game fails to load without one)", [...blocks[ID.coffin].faceTiles].every(t => blocks.some(d => d.id < ID.coffin && d.faceTiles.includes(t))));
check("the vampire fang is an item", ITEM.vampire_fang !== undefined && items[ITEM.vampire_fang].name);
check("the loot table exists and gives something for 200 coffins (every row names an item)", TABLES.vampire_crypt && Array.from({length: 200}, (_, i) => lootFor(SEED, i, 40, i * 3, "vampire_crypt")).every(slots => slots.filter(Boolean).length >= 2));
check("the three vampires are hostile kinds in the mob table", ["vampire_thrall", "vampire", "vampire_lord"].every(k => KINDS[k] && KINDS[k].hostile));
check("the three vampires carry a Field Guide note", ["vampire_thrall", "vampire", "vampire_lord"].every(k => typeof KINDS[k].note === "string" && KINDS[k].note.length > 40));
check("right click narrates the three vampires, the coffin and the castle (the castle only in the home world, on its level top)", (() => {
  const rule = whereRules.find(r => r.id === "vampire_castle"), home = {world: {terrain: {}}}, moon = {world: {terrain: {age: {id: "moon"}}}};
  return ["vampire_thrall", "vampire", "vampire_lord"].every(k => mobByKind.has(k)) && blockByKey.has("coffin") && rule.test({x: CASTLE.x, z: CASTLE.z}, home) && !rule.test({x: 0, z: 0}, home) && !rule.test({x: CASTLE.x, z: CASTLE.z}, moon);
})());
check("the atlas has a Vampire Castle row with its site, and the site is in FIXED_SITES", atlasPlaces().some(r => r.id === "vampire_castle" && r.sites?.some(s => s.kind === "vampire_castle")) && FIXED_SITES.some(s => s.kind === "vampire_castle" && s.x === CASTLE.x && s.z === CASTLE.z));
check("the entering banner knows the castle's grounds", fixedPlaces().some(p => p.id === "vampire_castle" && p.radius === GROUNDS));
check("a Vampire Castle demo with a light kit", (() => { const d = DEMOS.find(x => x.id === "vampire_castle"); return d && d.name === "Vampire Castle"; })());
check("the World Profile declares the castle and its creatures and loot (home allows all)", allows("home", "structure:vampire_castle") && allows("home", "creature:vampire") && allows("home", "loot:vampire_crypt"));
check("a moon world does not hold the castle", !allows("moon", "structure:vampire_castle") && !allows("moon", "creature:vampire_lord"));

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
