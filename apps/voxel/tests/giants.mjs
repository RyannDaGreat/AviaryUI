// Checks of the Land of Giants (giants/: site, hall, yard, realm, stalk, growth, kind) that need no browser: the pure helpers (the examples in their
// docstrings), the generator in a real world (the sample world's first land, its plan, spawns, columns), that the stalk can be climbed from foot to realm,
// that a planted bean grows into the same stalk, and that every block of the buildings can be made by a player.
// Usage: node apps/voxel/tests/giants.mjs   (exit code 1 when a check fails)
import {terrainFor} from "../src/game/places.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {blocks, ID} from "../src/game/blocks.js";
import {ITEM, recipes} from "../src/game/items.js";
import {PLAYER} from "../src/game/player.js";
import {STALK, wingOf, wingCells, stalkLayer, stalkCrown} from "../src/game/giants/stalk.js";
import {textWidth, textCells} from "../src/game/giants/text.js";
import {stepCells, canGrowInto} from "../src/game/giants/growth.js";
import {makeOps, frame, boundsOf} from "../src/game/giants/ops.js";
import {medianOf, localToWorld, siteOfCell} from "../src/game/giants/site.js";
import {giantlandOps, planGiantland, REACH} from "../src/game/giants/plan.js";
import {realmOps, REALM_OVER, ISLAND} from "../src/game/giants/realm.js";
import {BEANSTALK, beanstalkOf, hallOf, islandDepth, nearRect} from "../src/game/giants/kind.js";
import {faceYaw, daysOfHall, worldPlan} from "../src/game/giants/people.js";
import {brickAt, plankAt, SEAT_TOP} from "../src/game/giants/hall.js";
import {disc} from "../src/game/giants/yard.js";
import {standAt} from "../src/game/giants/places.js";
import {columnWriter} from "../src/game/vast/kit.js";
import {GIANT_KINDS} from "../src/game/giants/creatures.js";
import {BESTIARY} from "../src/game/bestiary/index.js";
import {CS} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- pure helpers (the examples in their docstrings) ---------- */
check("stalk: a wing has 18 cells, wings turn +x +z -x -z", wingCells(0).length === 18 && wingOf(8) === 0 && wingOf(17) === 1 && wingOf(26) === 2 && wingOf(35) === 3 && wingOf(44) === 0 && wingOf(3) === -1);
check("stalk: layer 0 has the 2 x 2 stem and four vines, roots add four", stalkLayer(0).filter(c => c[2] === "bean_stem").length === 4 && stalkLayer(0).filter(c => c[2] === "bean_vine").length === 4 && stalkLayer(0, true).length - stalkLayer(0).length === 4);
check("stalk: every layer keeps all four vines, wing or not", Array.from({length: STALK.height}, (_, i) => stalkLayer(i)).every(l => l.filter(c => c[2] === "bean_vine").length === 4));
check("stalk: a wing layer has leaves and keeps the stem", stalkLayer(8).some(c => c[2] === "bean_leaf") && stalkLayer(8).filter(c => c[2] === "bean_stem").length === 4);
check("stalk: the crown has a cloud perch and a leaf cap", stalkCrown().filter(c => c[3] === "cloud_block").length > 30 && stalkCrown().some(c => c[3] === "bean_leaf"));
check("text: widths and cells", textWidth("STEW") === 15 && textWidth("") === 0 && textCells("I").length === 9 && JSON.stringify(textCells("A")[0]) === "[1,0]");
check("sites: medianOf", medianOf([5, 1, 3]) === 3 && medianOf([4, 2, 8, 6]) === 5);
check("sites: localToWorld turns with rot", JSON.stringify(localToWorld({x: 100, z: 200, rot: 0}, 3, 4)) === "[103,204]" && JSON.stringify(localToWorld({x: 100, z: 200, rot: 1}, 0, -5)) === "[105,200]");
check("ops: a frame turns boxes", (() => { const ops = makeOps(); frame(ops, 10, 10, 1).box(0, 5, 0, 0, 6, 2, 1); return JSON.stringify(ops.list[0].slice(0, 6)) === "[8,5,10,10,6,10]" && JSON.stringify(boundsOf(ops)) === "[8,10,10,10]"; })());
check("people: faceYaw", faceYaw(0, -1) === 0 && Math.abs(faceYaw(1, 0) + Math.PI / 2) < 1e-9);
check("people: a reader's day starts asleep and has a sitting window", (() => { const d = daysOfHall().reader.map(s => s.act).join(); return d === "sleep,eat,sit,eat,sit"; })());
check("people: worldPlan lifts to the floor and turns the path", (() => { const p = worldPlan([{path: [[1, 2]], face: [0, 1], act: "sit", from: 0, to: 1, over: 1}], (u, v) => [u, v], (a, b) => [a, b], 60); return p.stops[0].y === 61 && p.stops[0].path[0][0] === 1.5 && p.stops[0].path[0][1] === 2.5; })());
check("hall: brickAt is a wall block and plankAt a plank", [ID.stone_brick, ID.mossy_brick, ID.slate_tile].includes(brickAt(7)(1, 2, 3)) && [ID.oak_planks, ID.pine_planks].includes(plankAt(0, 0, 0)));
check("hall: a seat is knee height of a giant", SEAT_TOP === 3);
check("yard: a disc of radius 2 has 13 cells", (() => { const ops = makeOps(); disc(ops, 0, 0, 2, 5, 5, 1); return ops.list.reduce((n, [x0, , , x1]) => n + x1 - x0 + 1, 0) === 13; })());
check("kind: nearRect and islandDepth", nearRect([0, 0, 15, 15], 20, 8, 5) && !nearRect([0, 0, 15, 15], 40, 8, 5) && islandDepth(0, 0) === ISLAND.depth && islandDepth(ISLAND.radius, 0) === 1);
check("places: standAt turns the look with the hall", (() => { const s = standAt({x: 0, z: 0, rot: 0, L: 60}, [0, -56], [0, 1]); return s.z === -55.5 && s.y === 61 && s.yaw === faceYaw(0, 1); })());
check("climb: the realm is 60 to 90 seconds up at the player's climb speed", REALM_OVER / PLAYER.climb >= 60 && REALM_OVER / PLAYER.climb <= 90, `${(REALM_OVER / PLAYER.climb).toFixed(1)} s`);
check("growth: a planted stalk takes about a minute", (() => { const s = STALK.height * (STALK.stepSeconds[0] + STALK.stepSeconds[1] / 2) + STALK.sproutSeconds[0] + STALK.sproutSeconds[1] / 2; return s >= 45 && s <= 90; })());
check("creatures: the kinds are in the bestiary", ["giant_reader", "giant_shepherd", "golden_goose"].every(k => GIANT_KINDS[k] && BESTIARY[k]));

/* ---------- a planted bean, on a fake block world: the same stalk as the generated one ---------- */
{
  const world = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  const sim = {world: {getBlock: (x, y, z) => y < 0 ? -1 : world.get(key(x, y, z)) ?? 0}, set: (x, y, z, id) => world.set(key(x, y, z), id), hooks: {sound() {}}};
  const {stalkStep} = await import("../src/game/giants/growth.js");
  const [x, y, z] = [0, 10, 0];
  sim.set(x, y - 1, z, ID.dirt);
  sim.set(x, y, z, ID.bean_shoot);
  let layers = 0;
  for (let guard = 0; guard < STALK.height + 5; guard++) {
    let top = null;
    for (const [k, id] of world) if (id === ID.bean_shoot) { const [a, b, c] = k.split(",").map(Number); top = [a, b, c]; }
    if (!top) break;
    sim.set(...top, ID.bean_stem); stalkStep(sim, ...top); layers++;
  }
  const stems = [...world.values()].filter(id => id === ID.bean_stem).length;
  check("growth: the stalk grows to its height and stops", layers === STALK.height, `${layers} layers`);
  check("growth: 4 stem blocks per layer, plus the crown's cap", stems === STALK.height * 4 + 4 * 3 - 0, `${stems} stems`);
  check("growth: no shoot is left, a cloud perch is on top", ![...world.values()].includes(ID.bean_shoot) && [...world.values()].filter(id => id === ID.cloud_block).length > 30);
  // climbable: every height has a vine, or a leaf one can stand on, next to the stem
  const climbable = y => [...world].some(([k, id]) => { const [, b] = k.split(",").map(Number); return b === y && id === ID.bean_vine; });
  let gaps = 0; for (let h = y; h < y + STALK.height; h++) if (!climbable(h)) gaps++;
  check("growth: a vine at every height of the stalk", gaps === 0, `${gaps} heights without a vine`);
  check("growth: canGrowInto refuses ground and takes air and leaves", canGrowInto(0) && !canGrowInto(ID.stone) && canGrowInto(ID.oak_leaves));
  check("growth: stepCells always puts a shoot above until the top", stepCells(10).filter(c => c[3] === "bean_shoot").length === 1 && stepCells(STALK.height - 1).filter(c => c[3] === "bean_shoot").length === 0);
}

/* ---------- the sample world's first land ---------- */
const gen = terrainFor(UNIVERSE_SEED);
const stalk = gen.vast.nearest("beanstalk", 0, 0);
check("world: the sample world has a land within 1500 blocks of the spawn", stalk && Math.hypot(stalk.x, stalk.z) < 1500, stalk ? `${stalk.x}, ${stalk.z}` : "none");
const [hx, hz] = hallOf(stalk);
const land = {x: hx, z: hz, L: stalk.L, rot: stalk.rot, seed: stalk.seed};
check("world: the stalk site matches beanstalkOf the land", JSON.stringify(beanstalkOf(land)) === JSON.stringify(stalk));
check("world: the stalk box lies inside its cell", Math.floor(stalk.box[0] / 1600) === Math.floor(stalk.box[2] / 1600) && Math.floor(stalk.box[1] / 1600) === Math.floor(stalk.box[3] / 1600));
const plan = planGiantland(land), ops = giantlandOps(land);
check("plan: boxes lie inside the plan's rectangle", ops.list.every(([x0, , z0, x1, , z1]) => x0 >= plan.rect[0] && z0 >= plan.rect[1] && x1 <= plan.rect[2] && z1 <= plan.rect[3]), JSON.stringify(boundsOf(ops)) + " in " + JSON.stringify(plan.rect));
check("plan: rect is REACH round the hall", plan.rect[2] - plan.rect[0] === 2 * REACH);
check("plan: three giants, six sheep", ops.spawns.filter(s => s.kind.startsWith("giant")).length === 3 && ops.spawns.filter(s => s.kind === "sheep").length === 6);
check("plan: every giant has a plan with valid windows and a radius", ops.spawns.filter(s => s.kind.startsWith("giant")).every(s => s.radius >= 100 && s.plan.stops.length >= 2 && s.plan.stops.every(t => t.from >= 0 && t.from <= 1 && t.to >= 0 && t.to <= 1 && t.path.length >= 1 && Number.isFinite(t.yaw) && t.y > land.L)));
check("plan: spawns stand on the ground", ops.spawns.every(s => s.y === land.L + 1 || s.kind === "sheep" && s.y === land.L + 1));
const rOps = realmOps(stalk);
check("realm: a giant on the throne and the goose in the roost", rOps.spawns.some(s => s.kind === "giant_reader") && rOps.spawns.some(s => s.kind === "golden_goose"));
check("realm: the realm's boxes stay over the cloud and within the island and castle", rOps.list.every(([, y0]) => y0 >= stalk.realmY - 1) && rOps.list.every(([x0, , z0, x1, , z1]) => Math.hypot(x0 - stalk.x, z0 - stalk.z) <= ISLAND.radius + 20 && Math.hypot(x1 - stalk.x, z1 - stalk.z) <= ISLAND.radius + 20));

/* ---------- the columns: the stalk from foot to top, the island, the harp, the doors ---------- */
{
  const colH = 640, out = new Map();
  const colOf = (cx, cz) => { const k = `${cx},${cz}`; if (!out.has(k)) out.set(k, new Uint16Array(CS * colH * CS)); return out.get(k); };
  const drawAll = (box) => {
    for (let cz = Math.floor(box[1] / CS); cz <= Math.floor(box[3] / CS); cz++) for (let cx = Math.floor(box[0] / CS); cx <= Math.floor(box[2] / CS); cx++) {
      const w = columnWriter(colOf(cx, cz), cx, cz, 0, colH);
      BEANSTALK.draw(stalk, w);
    }
  };
  drawAll(stalk.box);
  const at = (x, y, z) => colOf(x >> 4, z >> 4)[(y * CS + (z & 15)) * CS + (x & 15)];
  const [sx, sz, L, top] = [stalk.x, stalk.z, stalk.L, stalk.realmY];
  let stemGaps = 0, vineGaps = 0;
  for (let y = L - 2; y <= top + 3; y++) { if (at(sx, y, sz) !== ID.bean_stem) stemGaps++; if (![[2, 1], [1, 2], [-1, 0], [0, -1]].some(([dx, dz]) => at(sx + dx, y, sz + dz) === ID.bean_vine || at(sx + dx, y, sz + dz) === ID.bean_leaf) && y > L && y <= top + 3) vineGaps++; }
  check("kind: the stem runs from the ground to the top", stemGaps === 0, `${stemGaps} gaps`);
  check("kind: a vine or leaf by the stem at every height", vineGaps === 0, `${vineGaps} gaps`);
  check("kind: the cloud surface is a disc of cloud blocks round the stalk", at(sx + 20, top, sz) === ID.cloud_block && at(sx, top - 1, sz + 10) === ID.cloud_block && at(sx + ISLAND.radius + 3, top, sz) === 0);
  check("kind: air above the island between the stalk and the castle's path", at(sx + 12, top + 1, sz + 12) !== ID.bean_stem);
  check("kind: the harp is on its plinth", (() => { for (const [k, col] of out) for (let i = 0; i < col.length; i++) if (col[i] === ID.giant_harp) return true; return false; })());
  check("kind: the island holds chests and a hay roost", (() => { let chests = 0, hay = 0; for (const col of out.values()) for (let i = 0; i < col.length; i++) { if (col[i] === ID.vault_chest) chests++; if (col[i] === ID.hay_bale) hay++; } return chests === 2 && hay > 20; })());
  check("kind: nothing drawn under the island's depth below the cloud", (() => { for (let y = top - ISLAND.depth - 2; y > top - ISLAND.depth - 4; y--) if (at(sx + 20, y, sz) === ID.cloud_block) return false; return true; })());
}

/* ---------- every block of the buildings is one a player can make (or find) ---------- */
{
  const NATURAL = new Set(["oak_log", "hay_bale", "tilled", "water_8", "vault_chest"]); // trees, the farm, the pail and the loot chests: made or found, never crafted from ingots
  const used = new Set();
  for (const o of [ops, rOps]) for (const [, y0, , , , , id] of o.list) { if (typeof id === "function") for (let i = 0; i < 60; i++) used.add(id(i, y0, i * 3)); else used.add(id); }
  for (const key of ["bean_stem", "bean_vine", "bean_leaf", "cloud_block", "giant_harp"]) used.add(ID[key]);
  const missing = [];
  for (const id of used) {
    if (id === 0) continue;
    if (id === undefined) { missing.push("undefined block"); continue; }
    const k = blocks[id].item ?? blocks[id].key;
    if (NATURAL.has(blocks[id].key)) continue;
    if (ITEM[k] === undefined || !recipes.some(r => r.out === k)) missing.push(blocks[id].key);
  }
  check("craft: every block of the halls has an item and a recipe", missing.length === 0, missing.join(", "));
  check("craft: the Magic Bean and the Golden Egg are items", ITEM.magic_bean > 0 && ITEM.golden_egg > 0);
}

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
