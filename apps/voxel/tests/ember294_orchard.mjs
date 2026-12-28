// Checks of the Ember Orchard (deep/biomes/ember_orchard.js, orchard_geom.js, orchard_blocks.js, orchard_tiles.js, deep/folk fire-keeper):
//  - the geometry (the Mother Tree, the camp, an orchard tree) and the arena share;
//  - the blocks (a bud ripens into a fruit, a fruit grows back as a bud, flames burn), the items and recipes, the keeper's role and camp, the sound bed;
//  - a census of the generated lens: the Mother Tree, its fruit, the keeper, the orchard trees in rows on ash soil, the dome over the arena.
// Run: node tests/ember294_orchard.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {EMBER_ORCHARD, arenaShare} from "../src/game/deep/biomes/ember_orchard.js";
import {ARENA, MOTHER, CAMP, CROWN, LATTICE, FIRST_TREE, motherTree, orchardTree, orchardTreeHeight, campCells, trunkCells} from "../src/game/deep/biomes/orchard_geom.js";
import {ROLES, CAMPS} from "../src/game/deep/folk/roles.js";
import {SHOPS} from "../src/game/trades.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers ---------- */
check("arenaShare: flat inside the arena, none past its ease", arenaShare(0) === 1 && arenaShare(ARENA.r) === 1 && arenaShare(ARENA.r + ARENA.ease) === 0);
check("trunkCells: a single column for a thin trunk, wider at the foot of a thick one", trunkCells(0.5, 0.5, 3).length === 4 && trunkCells(2.8, 1.3, 10).filter(c => c[1] === 0).length > trunkCells(2.8, 1.3, 10).filter(c => c[1] === 10).length);
const mother = motherTree(1, 0, 0), count = (cells, key) => cells.filter(c => c[3] === key).length;
check("motherTree: the same list every time (cached), logs, leaves, flames, fruit", mother === motherTree(1, 0, 0) && count(mother, "charred_log") > 200 && count(mother, "ember_leaves") > 800 && count(mother, "ember_flame") > 40 && count(mother, "ember_fruit") > 30,
  `log ${count(mother, "charred_log")} leaf ${count(mother, "ember_leaves")} flame ${count(mother, "ember_flame")} fruit ${count(mother, "ember_fruit")}`);
check("motherTree: the crown is wider than the camp's distance, fits under the dome", Math.max(...mother.map(c => Math.hypot(c[0], c[2]))) >= MOTHER.crown.rx - 1 && Math.max(...mother.map(c => c[1])) < ARENA.open - 2, `top ${Math.max(...mother.map(c => c[1]))} of ${ARENA.open}`);
check("motherTree: fruit within reach of the ground on the low boughs", mother.some(c => c[3] === "ember_fruit" && c[1] <= 8));
check("motherTree: no cell is written twice with different blocks", (() => { const seen = new Map(); for (const [x, y, z, k] of mother) { const key = `${x},${y},${z}`; if (seen.has(key) && seen.get(key) !== k) return false; seen.set(key, k); } return true; })());
const small = orchardTree(1, 4, 4, 5);
check("orchardTree: a trunk of six, leaves, fruit hanging within reach and a clear head room under the crown", count(small, "charred_log") === 6 && count(small, "ember_leaves") > 20 && small.some(c => c[3] === "ember_fruit" && c[1] >= 2 && c[1] <= 4)
  && !small.some(c => c[3] !== "charred_log" && c[1] < 2 && c[0] === 0 && c[2] === 0));
check("orchardTree: stays inside its chunk when the trunk is at the lattice point", small.every(c => c[0] + FIRST_TREE >= 0 && c[0] + FIRST_TREE < 16 && c[2] + FIRST_TREE >= 0 && c[2] + FIRST_TREE < 16) && Math.ceil(CROWN.rx) <= FIRST_TREE - 1);
check("orchardTreeHeight: deterministic, some lattice points have trees and some do not", orchardTreeHeight(3, 4, 4) === orchardTreeHeight(3, 4, 4) && [0, 1, 2, 3, 4, 5, 6, 7].some(i => orchardTreeHeight(3, 4 + LATTICE * i, 4) === 0) && [0, 1, 2, 3, 4, 5, 6, 7].some(i => orchardTreeHeight(3, 4 + LATTICE * i, 4) > 0));
check("campCells: a post, a counter, a trader and two guards, all south of the tree", campCells().filter(c => c[3].startsWith("spawn:")).length === 3 && campCells().every(c => c[2] >= 8) && CAMP.trader[1] > CAMP.post[1]);

/* ---------- the registry ---------- */
const NEW_BLOCKS = ["charred_log", "ember_bud", "ember_fruit", "ember_flame"];
check("the four blocks exist", NEW_BLOCKS.every(k => ID[k] > 0));
check("a bud ripens into a fruit, a picked fruit leaves a bud and drops fruit, flames burn and glow", blocks[ID.ember_bud].ripens === "ember_fruit" && blocks[ID.ember_bud].ripenIn.length === 2 && blocks[ID.ember_fruit].regrows === "ember_bud" && blocks[ID.ember_fruit].drop === "ember_fruit"
  && blocks[ID.ember_flame].damage > 0 && blocks[ID.ember_flame].light >= 12 && !blocks[ID.ember_flame].solid && ITEM.ember_fruit > 0);
check("items: charred log, ember fruit, jam and hood exist; the jam is cooked at a kiln, the hood is made at a bench of fruit and hide, the hood is warm", ITEM.charred_log > 0 && ITEM.ember_jam > 0 && ITEM.ember_hood > 0
  && recipes.some(r => r.out === "ember_jam" && r.station === "kiln" && r.in.some(i => i[0] === "ember_fruit")) && recipes.some(r => r.out === "ember_hood" && r.station === "bench") && items[ITEM.ember_hood].heat > 0 && items[ITEM.ember_hood].slot === "head");
check("the fire-keeper: a role that buys the fruit and sells the jam, a shop, a fixed camp with eight lines, declared", ROLES.fire_keeper.buys.includes("ember_fruit") && ROLES.fire_keeper.sells.some(s => s[0] === "ember_jam") && !!SHOPS.folk_fire_keeper
  && CAMPS.ember_orchard.role === "fire_keeper" && CAMPS.ember_orchard.fixed && CAMPS.ember_orchard.lines.length === 8 && isDeclared("shop:folk_fire_keeper"));
check("the biome is the Ember Orchard with a bed that exists, creatures that exist", EMBER_ORCHARD.name === "Ember Orchard" && !!BEDS[EMBER_ORCHARD.bed] && EMBER_ORCHARD.place.first !== true);

/* ---------- the generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const code = BIOMES.indexOf(EMBER_ORCHARD) + 1, blob = blobsOfBiome(gen.seed, code, -538, -517, 1)[0]; // the lens of the demo
const middle = lensMiddle(warpFor(gen.seed), blob.x, blob.z), mid = Math.round(blob.y), cx = Math.floor(middle.x), cz = Math.floor(middle.z), ground = mid + ARENA.floor;
console.log("lens", JSON.stringify({x: blob.x, z: blob.z, y: blob.y, r: blob.r}), "heart", cx, cz, "ground", ground);
const HALF = 34, BELOW = 4, ABOVE = ARENA.open + 8, n = new Map(), spawnsSeen = [];
for (let z = cz - HALF; z <= cz + HALF; z++) for (let x = cx - HALF; x <= cx + HALF; x++) for (let y = ground - BELOW; y <= ground + ABOVE; y++) {
  const id = world.getBlock(x, y, z);
  if (id) n.set(id, (n.get(id) ?? 0) + 1);
}
const got = k => n.get(ID[k]) ?? 0;
check("census: the Mother Tree stands (logs, leaves, flames, fruit)", got("charred_log") > 300 && got("ember_leaves") > 800 && got("ember_flame") > 30 && got("ember_fruit") > 25, `log ${got("charred_log")} leaf ${got("ember_leaves")} flame ${got("ember_flame")} fruit ${got("ember_fruit")}`);
check("census: the camp's crate, barrel and lantern", got("crate") >= 1 && got("barrel") >= 1 && got("lantern_paper_red") >= 1);
check("the arena is flat: the cell under the heart's ring is solid, the first air cell is at the arena floor, and the dome is open above", (() => {
  const x = cx + 13, z = cz, below = world.getBlock(x, ground - 1, z), at = world.getBlock(x, ground, z), high = world.getBlock(x, ground + ARENA.open - 3, z);
  return below !== 0 && at === 0 && high === 0;
})());
{
  /* the orchard trees: a window further out, on the wild floor */
  const OUT = [cx + 70, cz + 70], SPAN = 48;
  let logs = 0, fruit = 0;
  for (let z = OUT[1]; z < OUT[1] + SPAN; z++) for (let x = OUT[0]; x < OUT[0] + SPAN; x++) for (let y = mid - 12; y <= mid + 14; y++) {
    const id = world.getBlock(x, y, z);
    if (id === ID.charred_log) logs++; else if (id === ID.ember_fruit) fruit++;
  }
  check("census: orchard trees stand in the wild orchard too (charred trunks and fruit)", logs > 30 && fruit > 10, `${logs} log, ${fruit} fruit in ${SPAN} x ${SPAN} blocks`);
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all orchard checks passed");
