// Ancient portal shrines (structures/portalshrine.js), without a browser, on generated worlds:
// - plans are deterministic, rare, inside their cell, and cheap to ask for (cost per cell and per column is printed)
// - a built shrine has its arch, basalt doorway with open air in front, plinth, five kneelers on solid ground, one doorway record
// - the ground round it is graded into the land (no floating plaza, no wall, no pit)
// - the far world its roll picks loads (the same far link a portal gun shot opens)
// Run: node tests/portal_shrine.mjs      (exit code 1 on a failure)
import {createTerrain} from "../src/game/terrain.js";
import {LiteWorld} from "./lite_world.mjs";
import {ID, blocks} from "../src/game/blocks.js";
import {planAt, plansOverlapping, NATURAL} from "../src/game/structures.js";
import {doorway, SHRINE_GRID} from "../src/game/structures/portalshrine.js";
import {groundingReport, describeReport, isMostlyClean} from "../src/game/structures/grounding.js";
import {CS} from "../src/game/constants.js";
import * as THREE from "three";
import {People, worshipperMood, turnBetween, rayBoxHit} from "../src/game/finds/people.js";
import {Shrines, shrineDestination, onShrine} from "../src/game/finds/shrines.js";
import {Portals} from "../src/game/portals.js";
import {installMobShading} from "../src/game/shaders/mob.js";
installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // what the renderer does: the figures' creature material needs the shared uniforms; nothing is drawn

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
/** Cube worlds a shrine can lead to (moon garden tide ember frost dust glow titan): a roll of this number comes back to the first. */
const SHRINE_WORLDS = 8;
const SEEDS = ["penguin", "tide", "mondrian"], CELLS = 6; // each seed: CELLS x CELLS grid cells round the origin (6, not 4: the placement claims (structures/claims.js) take a few sites, so the sample is wider)

// ---------- pure ----------
check(JSON.stringify(doorway(10, 20, 64, 0)) === JSON.stringify({n: [0, 0, -1], c: [10.5, 66, 20]}), "doorway faces -z at rot 0");
check(JSON.stringify(doorway(10, 20, 64, 1).n) === "[1,0,0]" && JSON.stringify(doorway(10, 20, 64, 2).n) === "[0,0,1]", "doorway turns with rot");

// ---------- the doorway's rules ----------
const SPEC = {c: [10.5, 66, 20], n: [0, 0, -1], roll: 0, heading: Math.PI};
check(onShrine(SPEC, 10, 65, 20) && onShrine(SPEC, 12, 66, 20) && onShrine(SPEC, 10, 65, 17) && !onShrine(SPEC, 10, 65, 12) && !onShrine(SPEC, 14, 65, 20), "onShrine: the arch and the plinth, not the plaza");
check(shrineDestination(0).body === "moon" && shrineDestination(1).body === "garden" && shrineDestination(SHRINE_WORLDS).body === "moon" && shrineDestination(256).face === 1, "shrineDestination: the roll picks a world and a face");
check(worshipperMood(20, Infinity).bow === 1 && worshipperMood(40, Infinity).bow === 0 && worshipperMood(3, Infinity).wary && worshipperMood(20, 2).back === 1 && worshipperMood(20, 9).bow === 1, "worshipperMood: kneel near, stand far, look when close or startled, kneel again after");
check(Math.abs(turnBetween(3, -3) - (2 * Math.PI - 6)) < 1e-9, "turnBetween takes the short way round");

{ // the manager, on the real Portals with a stubbed game
  const said = [], player = {body: {x: 100, z: 100}}, farLinks = [];
  const g = {loading: false, player, sound() {}, say: m => said.push(m), portalGun: {travelling: false, shots: [], farLink: (hit, yaw) => { const l = {world: hit.body, P: {}, hit, yaw}; farLinks.push(l); return l; }}};
  g.portals = new Portals(g);
  const shrines = new Shrines(g);
  shrines.add({c: [10.5, 66, 20], n: [0, 0, -1], roll: 1, heading: Math.PI}, 1);
  shrines.add({c: [10.5, 66, 20], n: [0, 0, -1], roll: 1, heading: Math.PI}, 1);
  check(shrines.list.size === 1, "a shrine record is kept once");
  shrines.update();
  check(!g.portals.list[0] && !g.portals.far[1], "far away: dormant");
  player.body.x = 10.5; player.body.z = 17; shrines.update();
  check(!!g.portals.list[0] && g.portals.far[1]?.world === "garden" && g.portals.linked(0), "walking up to the front wakes it: portal in slot 0, far link to the garden world in slot 1", said.join(" "));
  check(farLinks.length === 1 && farLinks[0].yaw === Math.PI && farLinks[0].hit.face === 0, "its far link is made facing the way through the arch");
  player.body.x = 10.5; player.body.z = 60; shrines.update();
  check(!g.portals.list[0] && !g.portals.far[1], "walking away closes the doorway it opened");
  g.portals.commit(1, {mine: true}); g.portals.setFar(0, {mine: true});
  player.body.z = 17; shrines.update();
  check(!shrines.list.get("10,20").awake, "walking up with their own portals open does not touch them");
  check(shrines.useAt({x: 10, y: 65, z: 17}) && g.portals.list[0] === shrines.list.get("10,20").P, "using the plinth wakes it anyway");
  g.portals.commit(1, {theirs: true}); player.body.z = 80; shrines.update();
  check(!!g.portals.list[1]?.theirs && !shrines.list.get("10,20").awake, "leaving does not close portals the player made since");
  check(!shrines.shotAt({x: 30, y: 65, z: 20}) && shrines.shotAt({x: 11, y: 66, z: 20}), "a shot at the plaza is a normal shot; a shot at the arch wakes it");
  shrines.removeColumn(1);
  check(shrines.list.size === 0, "an unloaded column takes its shrine");
}

{ // the kneelers, on a real People manager with no world
  const scene = new THREE.Scene(), world = {getLight: () => ({sky: 15, block: 0}), topY: () => 64, getBlock: () => 0};
  const people = new People(scene, world), player = {x: 200, z: 0};
  people.addWorshipper({x: 10.5, y: 65, z: 17.5, focus: [10.5, 20], tunic: "#5a6a8a", hat: "#d8d0b0", phase: 0}, 7);
  people.addWorshipper({x: 10.5, y: 65, z: 17.5, focus: [10.5, 20], tunic: "#5a6a8a", hat: "#d8d0b0", phase: 0}, 7);
  const w = [...people.worshippers.values()][0], run = (seconds, at, clock0 = 0) => { for (let t = 0; t < seconds; t += 0.05) people.update(0.05, clock0 + t, at, 0, 1200); };
  check(people.worshippers.size === 1, "a worshipper record is kept once");
  run(1, player);
  check(!w.live, "far away nobody is drawn");
  player.x = 10.5; player.z = -4; run(3, player, 10);
  check(!!w.live && w.bow > 0.99 && Math.abs(turnBetween(w.live.group.rotation.y, Math.PI)) < 0.05, "in range: drawn, kneeling, facing the doorway (+z)", `bow ${w.bow.toFixed(2)} yaw ${w.live.group.rotation.y.toFixed(2)}`);
  const hit = people.worshipperHit([10.5, 65.7, 12], [0, 0, 1], 8);
  check(hit?.worshipper === w && Math.abs(hit.t - 5.1) < 0.05, "a kneeler can be talked to (a ray from in front of it hits it)", hit && hit.t.toFixed(2));
  check(people.worshipperHit([10.5, 68, 12], [0, 0, 1], 8) === null && rayBoxHit([0, 0.5, -5], [0, 0, 1], 10, [-1, 0, -1], [1, 1, 1]) === 4, "a ray over its head misses");
  player.x = 10.5; player.z = 13.5; run(3, player, 20);
  check(w.bow < 0.01 && Math.abs(turnBetween(w.live.group.rotation.y, 0)) < 0.1, "close by it stands and looks at the player (-z)", `bow ${w.bow.toFixed(2)} yaw ${w.live.group.rotation.y.toFixed(2)}`);
  player.x = 10.5; player.z = -6; run(0.1, player, 30); // a jump: the player came through a portal
  player.x = 10.5; player.z = 9; run(1, player, 31);
  check(w.back > 0.9 && w.live.group.position.z < 17.5, "a player who lands among them startles them: they step back", `back ${w.back.toFixed(2)}`);
  run(10, player, 33);
  check(w.back < 0.01, "and they settle again");
  people.removeColumn(7);
  check(people.worshippers.size === 0 && people.group.children.length === 0, "an unloaded column takes its kneelers and their figures");
}

// ---------- the plans of a few seeds ----------
const found = [];
for (const seed of SEEDS) {
  const gen = createTerrain(seed), again = createTerrain(seed);
  let n = 0, ms = 0;
  for (let iz = -CELLS / 2; iz < CELLS / 2; iz++) for (let ix = -CELLS / 2; ix < CELLS / 2; ix++) {
    const c = SHRINE_GRID.cell, cellRect = [ix * c, iz * c, (ix + 1) * c - 1, (iz + 1) * c - 1];
    for (const kind of NATURAL.slice(0, NATURAL.findIndex(k => k.name === "portal_shrine"))) plansOverlapping(gen, kind.name, cellRect); // the earlier kinds are planned for this ground anyway: not the shrine's cost
    const t0 = performance.now();
    const plan = planAt(gen, "portal_shrine", ix, iz);
    ms += performance.now() - t0;
    const twin = planAt(again, "portal_shrine", ix, iz);
    check(JSON.stringify(plan?.centre) === JSON.stringify(twin?.centre) && plan?.view?.yaw === twin?.view?.yaw, `cell ${seed} ${ix},${iz}: same plan twice`);
    if (!plan) continue;
    n++;
    const [x0, z0, x1, z1] = plan.rect;
    check(x0 >= ix * c && z0 >= iz * c && x1 < (ix + 1) * c && z1 < (iz + 1) * c, `cell ${seed} ${ix},${iz}: plan inside its cell`);
    found.push({seed, gen, plan});
  }
  const cells = CELLS * CELLS;
  console.log(`     ${seed}: ${n} shrines in ${cells} cells (one per ${Math.round(cells * SHRINE_GRID.cell ** 2 / Math.max(n, 1) / 1e6 * 100) / 100} million blocks squared), ${ms.toFixed(0)} ms for all plans (${(ms / cells).toFixed(1)} ms a cell, ${(ms / cells / (SHRINE_GRID.cell / CS) ** 2 * 1000).toFixed(2)} us a column)`);
}
check(found.length >= 3, "shrines exist, but rarely", `${found.length} in ${SEEDS.length * CELLS * CELLS} cells`);
check(found.length <= SEEDS.length * CELLS * CELLS * SHRINE_GRID.chance, "no more than one per cell, at the grid's chance");

// ---------- built shrines: the natural one of the first seed, and a forced one at each of the four turns ----------
const {BODIES} = await import("../src/game/space/belt.js"), WORLDS = BODIES.filter(b => b.id !== "home");

/**
 * Command. Builds a shrine's columns and checks the finished world: arch, doorway, plinth, kneelers, grade.
 * @param {string} label @param {string} seed @param {object} gen - terrain generator the world reads @param {object} plan @param {object[]} extras - forced requests
 */
function checkBuilt(label, seed, gen, plan, extras) {
  const [x, z] = plan.centre, L = plan.view.y - 1, world = new LiteWorld(seed, extras), bare = new LiteWorld(seed);
  world.terrain = gen;
  const spawns = [];
  for (let cz = plan.rect[1] >> 4; cz <= plan.rect[3] >> 4; cz++) for (let cx = plan.rect[0] >> 4; cx <= plan.rect[2] >> 4; cx++) spawns.push(...gen.generateColumn(cx, cz, extras).spawns);
  const shrineRecords = spawns.filter(s => s.prop === "portal_shrine"), folk = spawns.filter(s => s.prop === "worshipper");
  check(shrineRecords.length === 1 && folk.length === 5, `${label}: one doorway record and five kneelers`, `${shrineRecords.length} / ${folk.length}`);
  const rec = shrineRecords[0], [nx, , nz] = rec.n;
  check(Math.abs(rec.c[0] - (x + 0.5 + nx / 2)) < 1e-9 && Math.abs(rec.c[2] - (z + 0.5 + nz / 2)) < 1e-9 && rec.c[1] === L + 2, `${label}: the record's portal centre is on the doorway's front face`);
  const at = (px, pz, y) => world.getBlock(px, y, pz), solid = id => !!blocks[id]?.solid, open = id => !blocks[id]?.solid;
  check(at(x, z, L + 1) === ID.basalt && at(x, z, L + 2) === ID.basalt, `${label}: the doorway is solid basalt, two high (the portal's wall)`);
  check([L + 1, L + 2, L + 3].every(y => open(at(x + nx, z + nz, y))), `${label}: open air in front of the doorway`);
  check(solid(at(x + nx, z + nz, L)), `${label}: the plaza is solid under it`);
  check(at(x, z, L + 3) === ID.star_marble, `${label}: the keystone is star marble`);
  check(folk.every(f => { const fx = Math.floor(f.x), fz = Math.floor(f.z); return solid(at(fx, fz, f.y - 1)) && open(at(fx, fz, f.y)) && open(at(fx, fz, f.y + 1)) && Math.hypot(f.focus[0] - f.x, f.focus[1] - f.z) < 9; }), `${label}: every kneeler stands on the plaza, in the open, near the doorway`);
  const report = groundingReport(world, {rect: plan.rect.map((v, i) => v + (i < 2 ? 16 : -16)), floorY: L, baseline: bare, margin: 12});
  console.log(`     ${label}, round the plaza: ${describeReport(report)}`);
  check(isMostlyClean(report), `${label}: the shrine is set into the land`);
  check(WORLDS[rec.roll % WORLDS.length] !== undefined, `${label}: the roll picks a cube world`, WORLDS[rec.roll % WORLDS.length]?.id);
}

{
  const {seed, gen, plan} = found[0];
  checkBuilt("natural", seed, gen, plan, []);
  const x = plan.centre[0], z = plan.centre[1] + SHRINE_GRID.cell / 2; // half a cell away from the natural one, so the two do not overlap
  for (let rot = 0; rot < 4; rot++) {
    const extras = [{kind: "portal_shrine", x, z, rot}], world = new LiteWorld(seed, extras);
    const forced = (await import("../src/game/structures/kinds.js")).forcedPlan(gen, extras[0]);
    checkBuilt(`forced rot ${rot}`, seed, gen, forced, extras);
  }
}

console.log(failures ? `portal_shrine: ${failures} FAILED` : "portal_shrine: ok");
process.exit(failures ? 1 : 0);
