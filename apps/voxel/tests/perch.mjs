// What birds can hold on to (alive/grip.js) and where flocks perch and roost (alive/perch.js, bestiary/birds.js): the grip of each block kind,
// each species' appetite, the spot search on a small fake world, and flocks that land in a row on a fence, sit on pilings and roost.
// Usage: node apps/voxel/tests/perch.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs} from "../src/game/mobs.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {ID, blocks} from "../src/game/blocks.js";
import {gripOf, gripOfId, appeal, slotsOn, lineYaw, SPECIES} from "../src/game/alive/grip.js";
import {perchSpots, clusterSpots, wanting, isPerch, spotYaw} from "../src/game/alive/perch.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name} ${ok ? "" : extra}`); if (!ok) failed++; };

/* ---------- the grip of each kind of block ---------- */
const kind = key => gripOfId(ID[key])?.kind ?? null;
check("an iron railing and a stone wall are lines (they run the block)", kind("iron_fence") === "line" && kind("stone_wall") === "line", `${kind("iron_fence")} ${kind("stone_wall")}`);
check("plank fence: post top 6/16", kind("fence") === "post" && gripOfId(ID.fence).width === 6);
check("rope rail: post top 2/16", gripOfId(ID.rope_rail).width === 2);
check("lamp post and flagpole: thin posts", kind("lamp_post") === "post" && kind("flagpole") === "post");
check("leaves are foliage, wheat a crop, thatch and slabs roofs", kind("oak_leaves") === "foliage" && kind("crop_wheat") === "crop" && kind("thatch") === "roof" && kind("oak_planks_slab") === "roof" && kind("oak_planks_stair_n") === "roof");
check("a log is a pillar: only a post when it stands alone", gripOfId(ID.oak_log).pillar === true && kind("oak_log") === "post");
check("not gripped: stone, dirt, water, torch, campfire, air", ["stone", "dirt", "water_8", "torch", "campfire", "air"].every(k => kind(k) === null), ["stone", "dirt", "water_8", "torch", "campfire", "air"].map(kind).join());
check("a thin line synthesised from boxes", JSON.stringify(gripOf({key: "wire", shape: "fence", boxes: [[0, 6, 7, 16, 8, 9]], sound: "metal"})) === JSON.stringify({kind: "line", top: 0.5, width: 2, run: 16, along: "x", cx: 0.5, cz: 0.5, pillar: false, lip: 0}));
check("a poster's edge (run under 12/16) is not a wire", gripOf({key: "p", shape: "box", boxes: [[0, 0, 7, 8, 8, 9]], sound: "wood"}) === null);
check("a wall decoration is not a perch", gripOf({key: "sign", shape: "box", attached: "wall", boxes: [[0, 0, 7, 16, 4, 9]], sound: "wood"}) === null);
check("isPerch keeps its old meaning", isPerch(ID.oak_leaves) && isPerch(ID.crop_wheat) && isPerch(ID.fence) && !isPerch(ID.stone));

/* ---------- species ---------- */
const wire = {kind: "line", width: 2}, piling = {kind: "post", width: 16}, leaves = {kind: "foliage", width: 16};
check("finches like wires, gulls do not use them", appeal(wire, SPECIES.finch, false, false) > 0 && appeal(wire, SPECIES.gull, false, false) === 0);
check("gulls love pilings; owls need 4/16", appeal(piling, SPECIES.gull, false, false) >= 3 && appeal({kind: "post", width: 2}, SPECIES.owl, false, false) === 0 && appeal({kind: "post", width: 6}, SPECIES.owl, false, false) > 0);
check("crows (2/16) stand on a rope rail post, gulls (3/16) cannot", appeal({kind: "post", width: 2}, SPECIES.crow, false, false) > 0 && appeal({kind: "post", width: 2}, SPECIES.gull, false, false) === 0);
check("a cold night sends finches into the leaves and off the wires", appeal(leaves, SPECIES.finch, true, true) > appeal(leaves, SPECIES.finch, true, false) && appeal(wire, SPECIES.finch, true, true) < appeal(wire, SPECIES.finch, true, false));
check("a line holds 3 finches or 2 crows per block", slotsOn({kind: "line", run: 16}, SPECIES.finch) === 3 && slotsOn({kind: "line", run: 16}, SPECIES.crow) === 2 && slotsOn({kind: "post", run: 6}, SPECIES.finch) === 1);
check("line yaw: +x looks -pi/2, +z looks pi", lineYaw("x", 1) === -Math.PI / 2 && lineYaw("z", 1) === Math.PI && lineYaw("z", -1) === 0);
check("birds on a line face the flock's way along it", spotYaw({face: 0.2}, [0, 0, 0, Math.PI / 2], 0) === Math.PI / 2 && spotYaw({face: 0.2}, [0, 0, 0, -Math.PI / 2], 0) === Math.PI / 2 && spotYaw({face: 3}, [0, 0, 0, 0], 0) === Math.PI);

/* ---------- the spot search on a small fake world ---------- */
/** A fake world of stone below y 0 and what is set in `put`; topY scans down from y 20. */
function fakeWorld(put) {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  for (const [x, y, z, id] of put) cells.set(key(x, y, z), ID[id]);
  const getBlock = (x, y, z) => cells.get(key(x, y, z)) ?? (y < 0 ? ID.stone : 0);
  const topY = (x, z) => { for (let y = 20; y >= 0; y--) if (getBlock(x, y, z)) return y; return 0; };
  return {getBlock, topY, cells, put: (x, y, z, id) => cells.set(key(x, y, z), ID[id])};
}
const row = (x0, x1, y, z, id) => { const o = []; for (let x = x0; x <= x1; x++) o.push([x, y, z, id]); return o; };
const finchDay = wanting(SPECIES.finch, false, false), gullDay = wanting(SPECIES.gull, false, false), owlDay = wanting(SPECIES.owl, false, false), crowDay = wanting(SPECIES.crow, false, false);

{
  // a plank fence along x at z = 5 (post tops at y 1+1), a lone lamp post at (-6, -6), a piling (3 logs in a column, alone) at (9, 9)
  const w = fakeWorld([...row(0, 10, 0, 5, "fence"), [-6, 0, -6, "lamp_post"], [-6, 1, -6, "lamp_post"], [-6, 2, -6, "lamp_post_head"], [9, 0, 9, "oak_log"], [9, 1, 9, "oak_log"], [9, 2, 9, "oak_log"]]);
  const f = perchSpots(w.topY, w.getBlock, 5, 5, 6, 1, 4, finchDay);
  check("finches pick the fence, standing on the post top (y 1.0 + 1.0 = block top at 16/16)", f.length === 4 && f.every(s => s[1] === 1 && s[2] === 5.5), JSON.stringify(f));
  const fl = perchSpots(w.topY, w.getBlock, 5, 5, 6, 1, 40, finchDay).filter(s => s[2] === 5.5);
  check("the fence line runs along x (the neighbours say so): yaw is along x", fl.every(s => Math.abs(Math.abs(s[3]) - Math.PI / 2) < 1e-9), JSON.stringify(fl.slice(0, 2)));
  const g = perchSpots(w.topY, w.getBlock, 8, 8, 5, 1, 1, gullDay);
  check("a gull takes the piling's top (log, alone), not the farther fence post", g.length === 1 && g[0][0] === 9.5 && g[0][1] === 3 && g[0][2] === 9.5, JSON.stringify(g));
  const o = perchSpots(w.topY, w.getBlock, -3, -3, 6, 1, 1, owlDay);
  check("an owl cannot hold a 2/16 lamp post or head", o.length === 0, JSON.stringify(o));
  const c = perchSpots(w.topY, w.getBlock, -3, -3, 6, 1, 1, crowDay);
  check("a crow takes the lamp head (2/16)", c.length === 1 && c[0][0] === -5.5 && c[0][1] === 3, JSON.stringify(c));
}
{
  // a pillar that is part of a wall is not a post; a row of wire-like stone wall holds 3 finches per block
  const w = fakeWorld([...row(0, 4, 0, 0, "oak_log"), ...row(0, 4, 0, 1, "oak_log"), ...row(0, 4, 0, -1, "oak_log")]);
  check("logs in a block (a floor) are not pillars", perchSpots(w.topY, w.getBlock, 2, 0, 3, 1, 5, gullDay).length === 0);
  const wall = fakeWorld(row(0, 5, 0, 0, "stone_wall"));
  const s = perchSpots(wall.topY, wall.getBlock, 2.5, 0.5, 4, 1, 100, finchDay);
  check("a stone wall holds three finches per block, along x", s.length === 18 && new Set(s.map(v => v[0])).size === 18 && s.every(v => v[1] === 0.875 && v[3] !== null), `${s.length} ${JSON.stringify(s.slice(0, 3))}`);
}
{
  // a fence under a cobweb (the top block is air-like but not gripped): found below the top; a fence under a stone slab (a roof) is not
  const w = fakeWorld([[1, 0, 1, "fence"], [1, 1, 1, "web"], [4, 0, 4, "fence"], [4, 1, 4, "stone_slab"]]);
  const s = perchSpots(w.topY, w.getBlock, 2.5, 2.5, 5, 1, 10, finchDay);
  check("a perch below the column top is found when open air is above it; one under a roof is not", s.some(v => v[0] === 1.5 && v[2] === 1.5 && v[1] === 1) && !s.some(v => v[0] === 4.5 && v[2] === 4.5 && v[1] === 1), JSON.stringify(s));
}
{
  // dusk: finches roost in foliage in the cold, even when a wire is nearer
  const w = fakeWorld([...row(0, 8, 0, 3, "stone_wall"), ...row(0, 2, 5, 10, "oak_leaves")]);
  const warm = clusterSpots(w.topY, w.getBlock, 4, 2, 24, 3, wanting(SPECIES.finch, true, false)), cold = clusterSpots(w.topY, w.getBlock, 4, 2, 24, 3, wanting(SPECIES.finch, true, true));
  check("a warm night roosts finches on the near wall, a cold one in the tree", cold.length === 3 && cold.every(s => s[1] === 6) && warm.length === 3 && warm.every(s => s[1] === 0.875), `${JSON.stringify(warm)} ${JSON.stringify(cold)}`);
}

/* ---------- cost of one search ---------- */
{
  // a busy town block: fences, walls, roofs and lamps over 29 x 29 columns
  const put = [];
  for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) { const r = (x * 7 + z * 13) & 7; if (r === 0) put.push([x, 0, z, "fence"]); else if (r === 1) put.push([x, 0, z, "oak_planks_slab"]); else if (r === 2) { put.push([x, 0, z, "oak_log"], [x, 1, z, "oak_log"]); } }
  const w = fakeWorld(put);
  const N = 300, t0 = performance.now();
  for (let i = 0; i < N; i++) perchSpots(w.topY, w.getBlock, i % 3, i % 5, 14, 1, 6, i % 2 ? finchDay : crowDay);
  const ms = (performance.now() - t0) / N;
  check("one search (radius 14, 841 columns, a dense town, a map for a world) stays under 5 ms", ms < 5, `${ms.toFixed(3)} ms`);
  console.log(`     per search ${ms.toFixed(3)} ms (fake world: topY scans 20 cells per column, so this is an upper bound on real columnAt)`);
}

/* ---------- flocks in the creature loop ---------- */
const flatHooks = {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}};
function worldOf(put) { const w = fakeWorld(put); return {minY: -64, seed: "penguin", terrain: {}, getBlock: w.getBlock, getLight: () => ({sky: 15, block: 0}), topY: w.topY, column: () => null, raycast: () => null, put: w.put}; }
const playerFar = {x: -40, y: 0, z: 4, w: 0.6, h: 1.8, yaw: 0, dead: false};
function runFlock(world, kinds, ctxOver, seconds, tick = () => {}) {
  const mobs = new Mobs(new THREE.Scene(), world, {...flatHooks}), group = mobs.nextGroup++, ctx = {player: playerFar, timeOfDay: 0.2, day: 1, lamp: 0, heldKey: null, spawning: false, ...ctxOver};
  const birds = kinds.map((k, i) => mobs.spawn(k, 4 + i, 5, 4, {group, home: [5, 5]}));
  for (let s = 0; s < 60 * seconds; s++) { mobs.update(1 / 60, ctx); tick(s, birds, ctx); }
  return {mobs, birds, ctx};
}
{
  // five finches over a fence line in a flat field land in a row on it, all facing along the fence the same way
  const fenceWorld = worldOf(row(0, 12, 0, 5, "fence"));
  let rowSeen = false, sameWay = false;
  const {birds} = runFlock(fenceWorld, Array(5).fill("finch"), {}, 90, (s, bs) => {
    const sit = bs.filter(m => m.perched);
    if (sit.length === 5 && !rowSeen) { rowSeen = sit.every(m => Math.abs(m.body.z - 5.5) < 0.2 && Math.abs(m.body.y - 1) < 0.2); sameWay = sit.every(m => Math.abs(Math.cos(m.dir - sit[0].dir) - 1) < 0.05 || Math.abs(m.dir - sit[0].dir) < 0.05); }
  });
  check("finches land in a row on the fence at its post tops", rowSeen, `${birds.map(m => `${m.perched} ${m.body.x.toFixed(1)},${m.body.y.toFixed(1)},${m.body.z.toFixed(1)}`).join(" | ")}`);
  check("and face the same way along it", rowSeen && sameWay);
}
{
  // three gulls at a pier: pilings stand out of the water; they land on them, and roost there at dusk
  const pier = [];
  for (const [x, z] of [[2, 2], [8, 2], [5, 8]]) for (let y = -2; y <= 2; y++) pier.push([x, y, z, "oak_log"]);
  const world = worldOf(pier);
  const {birds, mobs, ctx} = runFlock(world, ["gull", "gull", "gull"], {}, 120, (s, bs) => {});
  const onPost = bs => bs.filter(m => m.perched && [[2, 2], [8, 2], [5, 8]].some(([x, z]) => Math.abs(m.body.x - x - 0.5) < 0.3 && Math.abs(m.body.z - z - 0.5) < 0.3));
  let everOn = 0;
  for (let s = 0; s < 60 * 120; s++) { mobs.update(1 / 60, ctx); if (s % 30 === 0) everOn = Math.max(everOn, onPost(birds).length); }
  check("gulls land on pilings", everOn >= 1, `most at once: ${everOn}`);
  ctx.timeOfDay = 0.44;
  for (let s = 0; s < 60 * 70; s++) { ctx.timeOfDay += 0.06 / (60 * 70); mobs.update(1 / 60, ctx); }
  ctx.timeOfDay = 0.75;
  for (let s = 0; s < 60 * 20; s++) mobs.update(1 / 60, ctx);
  check("gulls roost on the pilings for the night", birds.every(m => !m.removed) && onPost(birds).length >= 1 && birds.every(m => m.perched), `${birds.map(m => m.perched).join()} on posts ${onPost(birds).length}`);
  ctx.timeOfDay = 0.97;
  for (let s = 0; s < 60 * 4; s++) mobs.update(1 / 60, ctx);
  check("a dawn lifts them", birds.every(m => !m.perched));
}
{
  // an owl does not roost at night (it hunts), a crow flock does
  const tree = []; for (let x = 6; x <= 8; x++) for (let z = 6; z <= 8; z++) tree.push([x, 5, z, "oak_leaves"], [x, 4, z, "oak_leaves"]);
  const world = worldOf(tree);
  const {birds, mobs, ctx} = runFlock(world, ["crow", "crow", "crow"], {timeOfDay: 0.44}, 1);
  for (let s = 0; s < 60 * 70; s++) { ctx.timeOfDay += 0.06 / (60 * 70); mobs.update(1 / 60, ctx); }
  ctx.timeOfDay = 0.75; for (let s = 0; s < 60 * 20; s++) mobs.update(1 / 60, ctx);
  check("a crow flock roosts in the tree top at night", birds.every(m => m.perched && m.body.x > 5.5 && m.body.x < 9.5 && m.body.y > 5.5), birds.map(m => `${m.perched} ${m.body.x.toFixed(1)},${m.body.y.toFixed(1)}`).join(" | "));
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
