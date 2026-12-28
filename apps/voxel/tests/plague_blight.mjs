// The blight: patch table, hard bounds, slow growth that stops, withering after a cleansing, and the Antidote on sick soil and on the heart. No browser.
// Usage: node apps/voxel/tests/plague_blight.mjs   (exit code 1 when a check fails)
import {ID, blocks} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {Blight} from "../src/game/plague/blight.js";
import {patchAt, patchesNear, growChance, inReach, timeToFill, CELL, PATCH_ONE_IN, SPAWN_CLEAR, MAX_RADIUS, CAP_COLUMNS, CLEANSE_RADIUS, GROW_EVERY_S} from "../src/game/plague/blightrules.js";
import {allows} from "../src/game/universe/profiles.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- the rules ---------- */
let cells = 0, patches = 0;
const SEED = "plague290", SPAN = 60;
for (let cz = -SPAN; cz < SPAN; cz++) for (let cx = -SPAN; cx < SPAN; cx++) { cells++; if (patchAt(SEED, cx, cz)) patches++; }
check("about one cell in nine has a patch, and the table is the same every time", Math.abs(patches / cells - 1 / PATCH_ONE_IN) < 0.02 && patchAt(SEED, 7, 9)?.id === patchAt(SEED, 7, 9)?.id, `${patches}/${cells}`);
let nearSpawn = 0, inCell = true;
for (let cz = -SPAN; cz < SPAN; cz++) for (let cx = -SPAN; cx < SPAN; cx++) {
  const p = patchAt(SEED, cx, cz);
  if (!p) continue;
  if (Math.hypot(p.x, p.z) < SPAWN_CLEAR) nearSpawn++;
  if (Math.floor(p.x / CELL) !== cx || Math.floor(p.z / CELL) !== cz) inCell = false;
}
check("no patch near the spawn, and each lies inside its own cell", nearSpawn === 0 && inCell);
check("growth chance falls from 1 to 0 at the cap", growChance(0) === 1 && growChance(CAP_COLUMNS) === 0 && growChance(CAP_COLUMNS * 2) === 0);
check("the cap is under a full circle of the hard radius", CAP_COLUMNS < Math.PI * MAX_RADIUS ** 2 * 0.5, `${CAP_COLUMNS} vs ${Math.round(Math.PI * MAX_RADIUS ** 2)}`);
check("half the cap takes at least ten minutes even if every step grows", timeToFill(0.5) > 600, `${Math.round(timeToFill(0.5) / 60)} min`);
check("patchesNear agrees with the table", patchesNear(SEED, 0, 0, 3000).every(p => patchAt(SEED, ...p.id.split(",").map(Number))?.id === p.id));
check("two text seeds do not share one patch table", JSON.stringify(patchesNear("aaa", 0, 0, 3000)) !== JSON.stringify(patchesNear("bbb", 0, 0, 3000)));
check("the blocks and items exist", ["pl_blight", "pl_heart", "pl_cleansed"].every(k => ID[k] > 0 && ITEM[k] !== undefined && items[ITEM[k]]));
check("home world only", allows("home", "structure:blight") && !allows("moon", "structure:blight"));

/* ---------- the runtime on a flat grass world ---------- */
const FIND = patchesNear(SEED, 4000, 4000, 4000)[0];
class Flat {
  constructor() { this.seed = SEED; this.edits = new Map(); }
  getBlock(x, y, z) { return this.edits.get(`${x},${y},${z}`) ?? (y < 0 ? ID.stone : y === 0 ? ID.grass : 0); }
  topY(x, z) { for (let y = 3; y >= -5; y--) if (this.getBlock(x, y, z) !== 0) return y; return -1; }
}
function game() {
  const world = new Flat(), log = {said: [], used: 0};
  const g = {
    world, net: {owns: () => true}, space: {inSpace: false}, particles: {add: () => {}}, say: t => log.said.push(t), sound: () => {},
    sim: {set: (x, y, z, id) => world.edits.set(`${x},${y},${z}`, id)},
    player: {body: {x: FIND.x + 10, z: FIND.z, y: 1}}, mobs: {list: [], time: 0, hooks: {consumeHeld: () => { log.used++; }}},
  };
  g.blight = new Blight(g);
  return {g, log, world};
}
const sickColumns = world => [...world.edits].filter(([k, id]) => id === ID.pl_blight).map(([k]) => k.split(",").map(Number));
const tick = (g, seconds) => { for (let t = 0; t < seconds; t += 1) g.blight.update(1); };

{
  const {g, world, log} = game();
  tick(g, 3);
  check("a patch near the player wakes: a heart in the ground and a sick core round it", world.getBlock(FIND.x, 0, FIND.z) === ID.pl_heart && sickColumns(world).length > 10, `${sickColumns(world).length} columns`);
  tick(g, 3 * 3600);
  const cols = sickColumns(world), far = Math.max(...cols.map(([x, , z]) => Math.hypot(x - FIND.x, z - FIND.z)));
  check("after three hours it never passes the hard radius", far <= MAX_RADIUS, `farthest ${far.toFixed(1)}`);
  check("and never passes the cap", cols.length <= CAP_COLUMNS, `${cols.length} of ${CAP_COLUMNS}`);
  check("it did grow", cols.length > 60, `${cols.length}`);
  check("only the ground changed: nothing else in the world was touched", [...world.edits].every(([k, id]) => k.split(",")[1] === "0" || id === 0));
  const before = sickColumns(world).length;
  // a cleansing on the edge
  const [ex, , ez] = cols.reduce((a, c) => (Math.hypot(c[0] - FIND.x, c[2] - FIND.z) > Math.hypot(a[0] - FIND.x, a[2] - FIND.z) ? c : a));
  check("an Antidote on sick soil clears the ground round it and is used up", g.blight.use({x: ex, y: 0, z: ez, id: ID.pl_blight}, {key: "antidote"}) && log.used === 1 && sickColumns(world).length < before - 3, `${before} -> ${sickColumns(world).length}`);
  check("other items do nothing on it", !g.blight.use({x: ex, y: 0, z: ez, id: ID.pl_blight}, {key: "stick"}) && log.used === 1);
  check("a cleansed column is grass again", world.getBlock(ex, 0, ez) === ID.grass);
  // end the patch at its heart
  check("an Antidote on the heart makes Cleansed Stone", g.blight.use({x: FIND.x, y: 0, z: FIND.z, id: ID.pl_heart}, {key: "antidote"}) && world.getBlock(FIND.x, 0, FIND.z) === ID.pl_cleansed);
  tick(g, 3600);
  check("the sick soil of a dead patch withers away and the patch never wakes again", sickColumns(world).length === 0, `${sickColumns(world).length} left`);
}
{ // a fresh session in the same world finds what was left: a living patch is the same patch, a cleansed one stays dead
  const a = game();
  tick(a.g, 600);
  const grown = sickColumns(a.world).length;
  const b = game(); b.world.edits = new Map(a.world.edits);
  tick(b.g, 3);
  check("a reloaded patch counts its sick soil and carries on from there", b.g.blight.patches.get(FIND.id).cols.length - grown >= 0 && b.g.blight.patches.get(FIND.id).cols.length - grown <= 1, // it may grow one more in the 3 seconds it runs
     `${b.g.blight.patches.get(FIND.id).cols.length} vs ${grown}`);
  a.g.blight.use({x: FIND.x, y: 0, z: FIND.z, id: ID.pl_heart}, {key: "antidote"});
  const c = game(); c.world.edits = new Map(a.world.edits);
  tick(c.g, 3600);
  check("a cleansed patch does not come back in a new session", c.world.getBlock(FIND.x, 0, FIND.z) === ID.pl_cleansed && sickColumns(c.world).length === 0);
}
{ // a tree over the spot: the heart goes on the soil under the leaves; dry turf counts as soil
  const {g, world} = game();
  world.getBlock = (x, y, z) => (y < 0 ? ID.stone : y === 0 ? ID.turf_dry : y >= 1 && y <= 4 && Math.hypot(x - FIND.x, z - FIND.z) < 3 ? (y === 4 ? ID.oak_leaves : ID.oak_log) : 0);
  tick(g, 3);
  const heartCells = [...world.edits].filter(([, id]) => id === ID.pl_heart).map(([k]) => k);
  check("under a tree the heart goes on the ground, not on the leaves", heartCells.length === 1 && heartCells[0] === `${FIND.x},0,${FIND.z}`, heartCells.join(" "));
}
{ // a plant on the heart's spot is cleared so the heart shows
  const {g, world} = game();
  world.getBlock = (x, y, z) => world.edits.get(`${x},${y},${z}`) ?? (y < 0 ? ID.stone : y === 0 ? ID.grass : y === 1 && x === FIND.x && z === FIND.z ? ID.clover : 0);
  tick(g, 3);
  check("a plant above the new heart is removed", world.edits.get(`${FIND.x},1,${FIND.z}`) === 0 && world.getBlock(FIND.x, 0, FIND.z) === ID.pl_heart);
}
{ // rock over the spot, soil a few blocks away: the heart goes to the nearest soil
  const {g, world} = game(), AWAY = 5;
  world.getBlock = (x, y, z) => (y < 0 ? ID.stone : y === 0 ? (x - FIND.x >= AWAY ? ID.grass : ID.stone) : 0);
  tick(g, 3);
  const heart = [...world.edits].find(([, id]) => id === ID.pl_heart)?.[0];
  check("a spot of bare rock moves the heart to the nearest soil", heart === `${FIND.x + AWAY},0,${FIND.z}`, String(heart));
  const again = game(); again.world.getBlock = world.getBlock; again.world.edits = new Map(world.edits); tick(again.g, 3);
  check("and a new session finds that heart again instead of placing another", [...again.world.edits].filter(([, id]) => id === ID.pl_heart).length === 1);
}
{ // no soil near: no patch
  const {g, world} = game();
  world.getBlock = (x, y) => (y < 0 ? ID.stone : y === 0 ? ID.stone : 0);
  tick(g, 3600);
  check("rock all round: no patch", !world.edits.size);
}
{ // water, sand and the like carry no patch
  const {g, world} = game();
  world.getBlock = (x, y) => (y < 0 ? ID.stone : y === 0 ? ID.sand : 0);
  tick(g, 3600);
  check("a patch whose heart would be on sand never starts", sickColumns(world).length === 0 && !world.edits.size);
}
console.log(failed ? `${failed} failed` : "plague blight: ok");
process.exit(failed ? 1 : 0);
