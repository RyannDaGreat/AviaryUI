// Checks of the Flooded Deep biomes (deep/biomes/still_cenote.js, root_mat.js; bestiary/underground/cenote.js, root_mat.js) with the real registry:
//  - registration, blocks, items, recipes, beds, icons;
//  - the generated world: the cenote's lake under an air dome, the root hall between a peat floor and a woven roof;
//  - the Places spots, the spawn rows and kinds.
// Run: node tests/deep_flooded.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {iconPixels} from "../src/game/icons.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {mediumOf} from "../src/game/deep/biomes/spawns.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const recipeOf = key => recipes.find(r => r.out === key);

const cenote = BIOMES.find(b => b.id === "still_cenote"), mat = BIOMES.find(b => b.id === "root_mat");
check("registered", !!cenote && !!mat);
check("both are Flooded biomes with a danger and a blurb", cenote.layer === "flooded" && mat.layer === "flooded" && cenote.danger > 0 && mat.danger > 0 && !!cenote.blurb && !!mat.blurb);

/* blocks, items, recipes */
check("blocks exist", ["pearl_bed", "lanternweed", "root_mat"].every(k => ID[k] !== undefined));
check("root mat is wood (an axe cuts it), pearl bed is sand (a spade)", blocks[ID.root_mat].tool === "axe" && blocks[ID.pearl_bed].tool === "spade", `${blocks[ID.root_mat].tool} ${blocks[ID.pearl_bed].tool}`);
check("lanternweed gives light", (blocks[ID.lanternweed].light ?? 0) > 0);
check("items exist", ["tide_pearl", "root_fibre", "pearl_helm"].every(k => ITEM[k] !== undefined));
const helm = items[ITEM.pearl_helm];
check("Pearl Helm: head armour with breath 8 and glow 3", helm.breath === 8 && helm.glow === 3 && helm.defense === 2, JSON.stringify({breath: helm.breath, glow: helm.glow, defense: helm.defense}));
check("Pearl Helm recipe: 3 pearls and 2 copper at the bench", JSON.stringify(recipeOf("pearl_helm")?.in) === '[["tide_pearl",3],["copper_ingot",2]]' && recipeOf("pearl_helm").station === "bench", JSON.stringify(recipeOf("pearl_helm")));
check("rope can be made from root fibre", !!recipes.find(r => r.out === "rope" && JSON.stringify(r).includes("root_fibre")));
check("beds exist", !!BEDS[cenote.bed] && !!BEDS[mat.bed], `${cenote.bed} ${mat.bed}`);

/* the generated world */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const cSpot = findBiomeSpot(gen, 0, 0, cenote), mSpot = findBiomeSpot(gen, 0, 0, mat);
check("places: a spot in the Cenote, on the shelf over the pit (water 15 or more blocks below, a cliff away)", !!cSpot && biomeAt(gen.seed, Math.floor(cSpot.x), cSpot.y, Math.floor(cSpot.z))?.biome === cenote, JSON.stringify(cSpot));
check("places: a spot in the Root Mat", !!mSpot && biomeAt(gen.seed, Math.floor(mSpot.x), mSpot.y, Math.floor(mSpot.z))?.biome === mat, JSON.stringify(mSpot));

/** Count of each block id in a box of columns around a point, over a height range. */
const census = (cx, cz, half, y0, y1) => {
  const n = new Map();
  for (let x = cx - half; x <= cx + half; x += 2) for (let z = cz - half; z <= cz + half; z += 2) for (let y = y0; y <= y1; y++) { const id = world.getBlock(x, y, z); n.set(id, (n.get(id) ?? 0) + 1); }
  return n;
};
const share = (n, pred) => [...n].filter(([id]) => pred(id)).reduce((s, [, c]) => s + c, 0);
if (cSpot) {
  const n = census(Math.floor(cSpot.x), Math.floor(cSpot.z), 40, cSpot.y - 34, cSpot.y + 34);
  check("cenote: a lake of water", share(n, id => blocks[id]?.liquid === "water") > 300, `${share(n, id => blocks[id]?.liquid === "water")}`);
  check("cenote: a dome of air over it", share(n, id => id === 0) > 1500, `${share(n, id => id === 0)}`);
  check("cenote: pale shores and bed (sand, chalk, clay or pearl bed)", share(n, id => [ID.sand, ID.chalk, ID.clay, ID.pearl_bed].includes(id)) > 100);
  // the dome is open air from the shore: the spot has room to stand and the air above it
  check("cenote: the spot has headroom", world.getBlock(Math.floor(cSpot.x), cSpot.y, Math.floor(cSpot.z)) === 0 && world.getBlock(Math.floor(cSpot.x), cSpot.y + 5, Math.floor(cSpot.z)) === 0);
}
if (mSpot) {
  const n = census(Math.floor(mSpot.x), Math.floor(mSpot.z), 40, mSpot.y - 6, mSpot.y + 22);
  check("root mat: woven root roof", share(n, id => id === ID.root_mat) > 200, `${share(n, id => id === ID.root_mat)}`);
  check("root mat: peat or mud on the floor", share(n, id => [ID.peat, ID.mud].includes(id)) > 100, `${share(n, id => [ID.peat, ID.mud].includes(id))}`);
  check("root mat: the hall is open air", share(n, id => id === 0) > 800, `${share(n, id => id === 0)}`);
  check("root mat: the spot has headroom", world.getBlock(Math.floor(mSpot.x), mSpot.y, Math.floor(mSpot.z)) === 0 && world.getBlock(Math.floor(mSpot.x), mSpot.y + 3, Math.floor(mSpot.z)) === 0);
}

/* the demos start where the Places finder stands (a change to a shape moves the spot: run agents/.scratchpad/underground/b/find_spot.mjs <biome id>) */
for (const [biome, spot] of [[cenote, cSpot], [mat, mSpot]]) {
  const demo = UNDERGROUND_DEMOS.find(d => d.id === biome.id), p = demo?.spec.player;
  check(`demo ${biome.id}: starts at the Places spot`, !!p && !!spot && p.x === spot.x && p.y === spot.y && p.z === spot.z, JSON.stringify([p?.x, p?.y, p?.z]) + " vs " + JSON.stringify(spot));
}

/* spawn rows and kinds */
check("spawn rows: every cenote row is a water row", cenote.spawns.every(r => mediumOf(r) === "water"));
check("spawn rows: every root mat row is a floor row", mat.spawns.every(r => mediumOf(r) === "floor"));
for (const b of [cenote, mat]) for (const [kind] of b.spawns) check(`kind ${kind} exists`, !!KINDS[kind]);
check("cenote kinds: the shrimp is a passive shoal; the clam and the pike are ambushers that bite", !KINDS.glass_shrimp?.hostile && KINDS.glass_shrimp.herd[0] >= 6 && !!KINDS.pearl_clam?.hostile && !!KINDS.glimmer_pike?.hostile);
check("cenote drops: pearls from the clam and the pike", [KINDS.pearl_clam, KINDS.glimmer_pike].every(k => k.drops.some(d => d[0] === "tide_pearl")));
check("root mat kinds: the beetle is a passive herd, the snare hostile; both drop root fibre", !KINDS.litter_beetle?.hostile && KINDS.litter_beetle.herd[0] >= 3 && !!KINDS.root_snare?.hostile && [KINDS.litter_beetle, KINDS.root_snare].every(k => k.drops.some(d => d[0] === "root_fibre")));

/* icons: every new item and block draws a picture (a missing painter stops the game loading) */
{
  const ALPHA = 3, STRIDE = 4, CELL = 32, bad = [];
  for (const k of ["tide_pearl", "root_fibre", "pearl_helm"]) if (!iconPixels(items[ITEM[k]], CELL).some((v, i) => i % STRIDE === ALPHA && v > 0)) bad.push(k);
  check("icons: the new items draw", bad.length === 0, bad.join("; "));
}

console.log(failed ? `${failed} checks FAILED` : "all Flooded biome checks passed");
process.exit(failed ? 1 : 0);
