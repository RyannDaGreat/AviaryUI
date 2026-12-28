// The dungeons, checked without a browser (seed "penguin"):
// - the pure helpers do what their docstring examples say (geometry, layout frames, beats, templates, swing, ball, relics)
// - the kinds' biome ids match biomes.js; every relic is an item with a sprite; every dungeon loot key is an item
// - layouts of many sites: rooms of a level never overlap, every door joins two rooms of its level across their shared wall, every room is
//   reachable from the entry, the key room is reachable without passing the locked door, the escape run opens onto the exit outside the grid,
//   and the same site gives the same layout
// - each demo's request still lands on its site and its start is the shrine spot
// - the generated demo dungeon: walking (one up, three down, ladders, stairs) reaches from the shrine door to the set piece's near side and
//   every side room; locked and false doors count as open
// - generation cost of a column over a dungeon against one without
// Run: node tests/dungeons.mjs     (exit code 1 on a failure)
import {LiteWorld} from "./lite_world.mjs";
import {blocks, ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {BIOME} from "../src/game/biomes.js";
import {lootFor} from "../src/game/loot.js";
import {createTerrain} from "../src/game/terrain.js";
import {KINDS, RELICS, B, levelDanger} from "../src/game/dungeons/kinds.js";
import {dungeonTileRecipes} from "../src/game/dungeons/tiles.js";
import {Pixmap, TILE_SIZE, makeRng} from "../src/game/textures/core.js";
import {RELIC_SPRITES} from "../src/game/dungeons/icons.js";
import {DUNGEON_TABLES} from "../src/game/dungeons/loot.js";
import {FACINGS, localToWorld, turn, hashInts, rngOf} from "../src/game/dungeons/geometry.js";
import {placeFacing} from "../src/game/dungeons/blockdefs.js";
import {beatsOf, roomBox, toWorld, toLocal, doorBetween, layoutSite} from "../src/game/dungeons/layout.js";
import {templatesFor, kindIsBuilt} from "../src/game/dungeons/rooms/index.js";
import {kindFor, clearOfStructures} from "../src/game/dungeons/plan.js";
import {shaftRing} from "../src/game/dungeons/draw.js";
import {swingAngle, rotate} from "../src/game/dungeons/traps/blades.js";
import {ballCells} from "../src/game/dungeons/traps/boulders.js";
import {cellsUnder} from "../src/game/dungeons/traps/table.js";
import {relicAt} from "../src/game/dungeons/traps/mechanisms.js";
import {DUNGEON} from "../src/game/dungeons/kind.js";
import {SITES, DUNGEON_DEMOS} from "../src/game/dungeons/demos.js";
import {shrineSpot, roomSpot} from "../src/game/dungeons/places.js";
import {shrineStands} from "../src/game/dungeons/surface.js";
import {GRID, LEVEL_CELLS, BLADE_ARC, BLADE_PERIOD} from "../src/game/dungeons/constants.js";
import {CS} from "../src/game/constants.js";
import {VENT_REACH, ventLift} from "../src/game/dungeons/traps/vents.js";

const SEED = "penguin";
/** Layouts checked per built kind (different seeds and places). */
const LAYOUTS = 40;
/** Walking: the most a step may climb and drop (blocks), and how many cells a walk may visit before it gives up. */
const STEP_UP = 1, STEP_DOWN = 3, WALK_LIMIT = 400000;
/** A column over a dungeon may cost at most this many times one without (generation stays cheap). */
const COST_RATIO = 4;
/** Rounds of the column timing; the fastest counts (other work on the machine only ever slows a round down). */
const COST_ROUNDS = 3;
let failures = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) failures++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------------- helpers ---------------- */
check(same(localToWorld(0, 1, 0), [0, -1]) && same(localToWorld(1, 0, 0), [1, 0]) && same(localToWorld(2, 3, 1), [3, 2]), "localToWorld examples");
for (const [name, paint] of Object.entries(dungeonTileRecipes())) { // the browser paints these at start: a kind without a sign glyph broke the load once
  let painted = null;
  try { paint(new Pixmap(new Uint8ClampedArray(TILE_SIZE * TILE_SIZE * 4)), [128, 128, 128], makeRng(1)); } catch (e) { painted = e; }
  check(!painted, `tile ${name} paints${painted ? ": " + painted.message : ""}`);
}
check(turn(3, 1) === 0 && turn(0, -1) === 3, "turn wraps");
check(hashInts(1, 2, 3) === hashInts(1, 2, 3) && hashInts(1, 2, 3) !== hashInts(3, 2, 1), "hashInts is stable and order-sensitive");
check(rngOf(7)() === rngOf(7)(), "rngOf is seeded");
check(placeFacing({nx: 1, ny: 0, nz: 0}, 0) === 1 && placeFacing({nx: 0, ny: 1, nz: 0}, 0) === 2, "placeFacing examples");
check(same(beatsOf({traps: ["darts", "crumble", "boulder"], setPiece: "chasm"}, 0, 2).map(b => b.role), ["teach", "test"]), "beatsOf level 1");
check(same(beatsOf({traps: ["darts", "crumble", "boulder"], setPiece: "chasm"}, 1, 2).map(b => b.role), ["teach", "test", "mix", "setpiece", "treasure", "escape"]), "beatsOf last level");
check(same(roomBox(0, 0, [0, 0, 1, 0], 1), {x0: 1, z0: 1, x1: 23, z1: 11, A: 11, L: 23, ox: 1, oz: 1}), "roomBox example");
check(same(toWorld({ox: 10, oz: 20, facing: 0}, 2, 3), [12, 17]) && same(toLocal({ox: 10, oz: 20, facing: 0}, 12, 17), [2, 3]), "toWorld / toLocal examples");
let inverse = true;
for (let f = 0; f < 4; f++) for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { const r = {ox: 3, oz: -7, facing: f}; inverse &&= same(toLocal(r, ...toWorld(r, a, b)), [a, b]); }
check(inverse, "toLocal inverts toWorld in every facing");
check(same(doorBetween(0, 0, 0, 0, 1), {x: 12, z: 6, axis: "z"}), "doorBetween example");
check(shaftRing(0, 0).cells.length === 16 && same(shaftRing(0, 0).cells[2], [0, -2]), "shaftRing examples");
check(kindFor(6, 50, KINDS).id === "sand" && kindFor(9, 50, KINDS) === null && kindFor(9, 70, KINDS).id === "anvil" && kindFor(9, 90, KINDS).id === "wind", "kindFor examples");
check(same(templatesFor({traps: ["darts", "crumble"]}, {role: "teach", trap: "darts"}).map(t => t.id), ["darts_teach"]) && same(templatesFor({}, {role: "mix", traps: ["darts", "crumble"]}).map(t => t.id), ["mix_darts_crumble"]), "templatesFor examples");
check(Math.abs(ventLift(0, 0.1) - 5.4) < 1e-9 && ventLift(20, 0.1) === 20, "ventLift examples");
check(kindIsBuilt(KINDS[0]) && !kindIsBuilt({traps: ["grinder"], setPiece: "levers", levels: [2, 3]}), "kindIsBuilt examples");
check(swingAngle(0, 0) === 0 && Math.abs(swingAngle(BLADE_PERIOD / 4, 0) - BLADE_ARC) < 1e-9, "swingAngle examples");
check(same(rotate([0, 0, 0, 1], [1, 2, 3]), [1, 2, 3]), "rotate identity");
check(ballCells().length === 19, "ballCells: 19 cells");
check(same(cellsUnder({x: 0.5, y: 3, z: 0.5, w: 0.6}), [[0, 2, 0]]) && cellsUnder({x: 1, y: 3, z: 0.5, w: 0.6}).length === 2, "cellsUnder examples");
check(RELICS.some(r => r[0] === relicAt("vine", 10, 20, 30)) && RELICS.find(r => r[0] === relicAt("vine", 10, 20, 30))[3] === "vine", "relicAt gives a relic of the kind");
check(levelDanger(KINDS[0], 0) === 2 && levelDanger(KINDS[0], 9) === 5, "levelDanger grows and stops at 5");

/* ---------------- data ---------------- */
check(Object.entries(B).every(([k, v]) => BIOME[k] === v), "kinds.js biome ids match biomes.js");
check(RELICS.length === 30 && RELICS.every(([k]) => ITEM[k] !== undefined && RELIC_SPRITES.includes(k)), "30 relics, each an item with a sprite");
const lootKeys = Object.values(DUNGEON_TABLES).flat().flatMap(r => r.rows.map(row => row[0]));
check(lootKeys.every(k => ITEM[k] !== undefined), `every dungeon loot key is an item (${new Set(lootKeys).size} keys)`);
check(lootFor(SEED, 1, 2, 3, "dungeon_key").some(s => s && s.id === ITEM.dg_key), "a key chest holds a temple key");
check(blocks.filter(b => b.trap?.type === "plate" && !b.trap.down).every(b => ID[b.key + "_down"] !== undefined), "every trap plate has a _down twin");

/* ---------------- layouts ---------------- */
for (const kind of KINDS.filter(kindIsBuilt)) {
  let overlap = 0, badDoor = 0, unreachable = 0, keyBad = 0, exitBad = 0, unstable = 0, made = 0;
  for (let n = 0; n < LAYOUTS; n++) {
    const site = {x: 5000 + n * 1600, z: -3000, seed: hashInts(n, 99), kind, levels: kind.levels[n % 2], floor0: 40};
    const L = layoutSite(site);
    if (!L) continue;
    made++;
    if (!same(L, layoutSite(site))) unstable++;
    const byLevel = {};
    for (const r of L.rooms) {
      const lv = (byLevel[r.level] ??= new Set());
      for (let j = r.cells[1]; j <= r.cells[3]; j++) for (let i = r.cells[0]; i <= r.cells[2]; i++) { const k = `${i},${j}`; if (lv.has(k)) overlap++; lv.add(k); }
    }
    for (const d of L.doors) {
      const [a, b] = d.rooms.map(i => L.rooms[i]);
      const onWall = r => (d.axis === "z" ? (d.x === r.x0 - 1 || d.x === r.x1 + 1) && d.z >= r.z0 && d.z <= r.z1 : (d.z === r.z0 - 1 || d.z === r.z1 + 1) && d.x >= r.x0 && d.x <= r.x1);
      if (!a || !b || a.level !== b.level || !onWall(a) || !onWall(b)) badDoor++;
    }
    const reach = blocked => {
      const seen = new Set([0]), todo = [0];
      while (todo.length) {
        const i = todo.pop(), r = L.rooms[i];
        for (const d of L.doors) {
          if (!d.rooms.includes(i) || blocked(d)) continue;
          for (const j of d.rooms) if (!seen.has(j)) { seen.add(j); todo.push(j); }
        }
        const sh = L.shafts.find(s => s.level === r.level && r.role === "stair");
        if (sh) { const j = L.rooms.findIndex(q => q.role === "landing" && q.level === r.level + 1); if (j >= 0 && !seen.has(j)) { seen.add(j); todo.push(j); } }
      }
      return seen;
    };
    const all = reach(() => false);
    if (all.size !== L.rooms.length) unreachable++;
    for (const keyDoor of L.doors.filter(d => d.kind === "key")) {
      const noKey = reach(d => d === keyDoor), level = L.rooms[keyDoor.rooms[0]].level;
      const keyRoom = L.rooms.findIndex(r => r.role === "key" && r.level === level);
      if (keyRoom < 0 || !noKey.has(keyRoom)) keyBad++;
    }
    const exit = L.rooms.find(r => r.role === "exit"), esc = L.rooms.find(r => r.role === "escape");
    if (!exit || !esc || !(exit.cells[0] < 0 || exit.cells[1] < 0 || exit.cells[0] >= LEVEL_CELLS || exit.cells[1] >= LEVEL_CELLS)) exitBad++;
  }
  check(made >= LAYOUTS * 0.9, `${kind.name}: ${made} of ${LAYOUTS} layouts found`);
  check(overlap === 0, `${kind.name}: rooms of a level never share a cell`);
  check(badDoor === 0, `${kind.name}: every door joins two rooms of its level across their wall (${badDoor} bad)`);
  check(unreachable === 0, `${kind.name}: every room is reachable from the entry (${unreachable} layouts with a cut-off room)`);
  check(keyBad === 0, `${kind.name}: every locked door's key room is reachable without it`);
  check(exitBad === 0, `${kind.name}: the escape run opens onto an exit outside the grid`);
  check(unstable === 0, `${kind.name}: a site always gives the same layout`);
}

/* ---------------- demos ---------------- */
const T = createTerrain(SEED);
for (const demo of DUNGEON_DEMOS) {
  const req = demo.spec.extras[0], site = DUNGEON.forced(T, req), want = SITES[req.dungeon];
  check(site && site.x === want.at[0] && site.z === want.at[1], `${demo.id}: the request lands on its site (${site?.x}, ${site?.z})`);
  if (!site) continue;
  const spot = shrineSpot(site);
  check(spot.x === want.start.x && spot.y === want.start.y && spot.z === want.start.z && Math.abs(spot.yaw - want.start.yaw) < 1e-9, `${demo.id}: the start is the shrine spot ${JSON.stringify(spot)}`);

  /* walking through the generated dungeon */
  const W = new LiteWorld(SEED, demo.spec.extras);
  const passable = id => id === 0 || id < 0 ? id === 0 : !blocks[id].solid || blocks[id].trap?.type === "keydoor" || blocks[id].trap?.type === "false";
  const climb = id => id > 0 && !!blocks[id].climb;
  const lifted = (x, y, z) => { // in an updraft vent's column: air all the way down to a vent within its reach
    for (let k = 1; k <= VENT_REACH; k++) { const id = W.getBlock(x, y - k, z); if (id > 0 && blocks[id].trap?.type === "vent") return true; if (!passable(id)) return false; }
    return false;
  };
  const standable = (x, y, z) => passable(W.getBlock(x, y, z)) && passable(W.getBlock(x, y + 1, z)) && (!passable(W.getBlock(x, y - 1, z)) || climb(W.getBlock(x, y, z)) || blocks[W.getBlock(x, y, z)]?.liquid || lifted(x, y, z));
  const inBox = (x, z) => x >= site.box[0] && x <= site.box[2] && z >= site.box[1] && z <= site.box[3];
  const start = [Math.floor(spot.x), Math.floor(spot.y), Math.floor(spot.z)], seen = new Set([start.join(",")]), todo = [start];
  while (todo.length && seen.size < WALK_LIMIT) {
    const [x, y, z] = todo.pop(), here = W.getBlock(x, y, z);
    const next = [];
    for (const [dx, dz] of FACINGS) for (let dy = STEP_UP; dy >= -STEP_DOWN; dy--) {
      if (dy > 0 && !passable(W.getBlock(x, y + 2, z))) continue;
      if (standable(x + dx, y + dy, z + dz)) { next.push([x + dx, y + dy, z + dz]); break; }
      if (!passable(W.getBlock(x + dx, y + dy + 1, z + dz))) break;
    }
    if (climb(here) || climb(W.getBlock(x, y + 1, z)) || lifted(x, y, z)) next.push([x, y + 1, z], [x, y - 1, z]);
    for (const c of next) { const k = c.join(","); if (!seen.has(k) && inBox(c[0], c[2]) && standable(...c)) { seen.add(k); todo.push(c); } }
  }
  const visited = (x, y, z) => seen.has(`${x},${y},${z}`);
  check(clearOfStructures(T, site) && shrineStands(W, site), `${demo.id}: the site is clear of other structures, and the game sees its shrine (shrineStands)`);
  const L = site.layout, setpiece = L.rooms.find(r => r.role === "setpiece");
  const sp = roomSpot(site, setpiece);
  check(visited(Math.floor(sp.x), sp.y, Math.floor(sp.z)), `${demo.id}: walking reaches the set piece's door from the shrine (${seen.size} cells walked)`);
  const before = q => { const d = L.doors.find(d => d.rooms[1] === q.index); return q.level !== setpiece.level || d.rooms[0] < setpiece.index; }; // past the set piece you swing, not walk
  for (const r of L.rooms.filter(q => (["loot", "secret", "key"].includes(q.role) && before(q)) || (q.level === 0 && q.role !== "exit"))) {
    let any = false;
    for (let z = r.z0; z <= r.z1 && !any; z++) for (let x = r.x0; x <= r.x1 && !any; x++) any = visited(x, r.y + 1, z);
    check(any, `${demo.id}: walking reaches the ${r.role} room (level ${r.level + 1}, ${r.template})`);
  }

  /* generation cost */
  const t = createTerrain(SEED), cx = Math.floor(site.x / CS), cz = Math.floor(site.z / CS);
  t.generateColumn(cx + 40, cz + 40); t.generateColumn(cx + 5, cz + 5, demo.spec.extras); // warm up (the second also places the site once)
  const timed = gen => { let best = Infinity; for (let n = 0; n < COST_ROUNDS; n++) { const t0 = performance.now(); for (let k = 0; k < 4; k++) gen(k); best = Math.min(best, (performance.now() - t0) / 4); } return best; };
  const plain = timed(k => t.generateColumn(cx + 40 + k, cz + 40)), over = timed(k => t.generateColumn(cx + k - 1, cz, demo.spec.extras));
  check(over < plain * COST_RATIO, `${demo.id}: a column over the dungeon costs ${over.toFixed(1)} ms, one without ${plain.toFixed(1)} ms`);
}

console.log(failures ? `${failures} FAILED` : "all dungeon checks passed");
process.exit(failures ? 1 : 0);
