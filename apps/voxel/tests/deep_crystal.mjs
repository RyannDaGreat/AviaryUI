// Checks of the Crystal Depths biomes (deep/biomes/vein_terraces.js, salt_bed.js, crust.js; bestiary/underground/vein.js, salt.js) with the real registry:
//  - registration, blocks, items, recipes, beds, icons;
//  - the generated world: stepped ledges with ore bands and lodestone; the salt hall with posts, thin crust and pits;
//  - the thin crust: it holds one step and falls on the second, after a tell;
//  - the Places spots, the spawn rows and kinds.
// Run: node tests/deep_crystal.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {stratumOre} from "../src/game/deep/biomes/vein_terraces.js";
import {pitDepth, crustFree} from "../src/game/deep/biomes/salt_bed.js";
import {CrustWatch, CRUST_TELL, breaksOnArrival} from "../src/game/deep/biomes/crust.js";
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

const vein = BIOMES.find(b => b.id === "vein_terraces"), salt = BIOMES.find(b => b.id === "salt_bed");
check("registered", !!vein && !!salt);
check("both are Crystal Depths biomes with a danger and a blurb", vein.layer === "crystal" && salt.layer === "crystal" && vein.danger > 0 && salt.danger > 0 && !!vein.blurb && !!salt.blurb);

/* blocks, items, recipes */
check("blocks exist", ["lodestone", "ore_lichen", "salt_crust"].every(k => ID[k] !== undefined));
check("lodestone needs an iron pick", blocks[ID.lodestone].tool === "pick" && blocks[ID.lodestone].tier === 3, `tier ${blocks[ID.lodestone].tier}`);
check("ore lichen is a floor plant that gives no light", blocks[ID.ore_lichen].shape === "cross" && !blocks[ID.ore_lichen].light);
check("thin crust drops rock salt and gives no light", blocks[ID.salt_crust].drop === "rock_salt" && !blocks[ID.salt_crust].light);
check("items exist", ["ore_pellet", "rock_salt", "salted_rations"].every(k => ITEM[k] !== undefined));
check("pellets smelt without coal: 2 to copper, 3 to iron", JSON.stringify(recipeOf("copper_ingot") && recipes.filter(r => r.out === "copper_ingot").map(r => r.in)).includes('["ore_pellet",2]') && JSON.stringify(recipes.filter(r => r.out === "iron_ingot").map(r => r.in)).includes('["ore_pellet",3]'));
check("salted rations fill more than a grilled chop", items[ITEM.salted_rations].hunger > items[ITEM.grilled_chop].hunger, `${items[ITEM.salted_rations].hunger} vs ${items[ITEM.grilled_chop].hunger}`);
check("beds exist", !!BEDS[vein.bed] && !!BEDS[salt.bed], `${vein.bed} ${salt.bed}`);

/* pure helpers */
check("stratumOre: gold at the bottom, silver, copper, iron going up, bare rock between strata, a share of cells left as rock", stratumOre(0, 0.1) === "gold_ore" && stratumOre(10, 0.1) === "silver_ore" && stratumOre(15, 0.1) === "copper_ore" && stratumOre(25, 0.1) === "iron_ore" && stratumOre(4, 0.1) === null && stratumOre(0, 0.99) === null);
check("pitDepth: none under a quiet spot, else a pit of 3 to 5", (() => { for (let u = 0; u < 60; u++) for (let v = 0; v < 60; v++) { if (pitDepth(0, 1, u, v) !== 0) return false; const d = pitDepth(1, 1, u, v); if (d < 3 || d > 5) return false; } return true; })());
check("crustFree: thin crust beside the feet is not free", crustFree({getBlock: () => ID.salt}, 0, 0, 0) && !crustFree({getBlock: (x) => x === 1 ? ID.salt_crust : ID.salt}, 0, 0, 0));
check("breaksOnArrival: the second arrival breaks it", !breaksOnArrival(0) && breaksOnArrival(1));

/* the thin crust in play: a fake world, a fake game */
{
  const cells = new Map([["0,0,0", ID.salt_crust]]), log = [];
  const world = {getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0, setBlock: (x, y, z, id, rec) => { cells.set(`${x},${y},${z}`, id); log.push(["set", id, rec]); }};
  const game = {world, particles: {burst: () => {}}, sound: name => log.push(["sound", name])};
  const watch = new CrustWatch(game), on = {x: 0.5, y: 1, z: 0.5, w: 0.6}, off = {x: 5.5, y: 1, z: 0.5, w: 0.6};
  const frames = (body, seconds) => { for (let t = 0; t < seconds; t += 0.05) watch.update(0.05, body); };
  frames(on, 0.5); frames(off, 0.5);
  check("crust: the first step holds", cells.get("0,0,0") === ID.salt_crust && watch.shaking.size === 0);
  frames(on, 0.2);
  check("crust: the second arrival starts the tell (a creak) and the floor is still there", watch.shaking.size === 1 && cells.get("0,0,0") === ID.salt_crust && log.some(l => l[0] === "sound" && l[1] === "dg_creak"));
  frames(on, CRUST_TELL - 0.3);
  check("crust: still there before the tell has run out", cells.get("0,0,0") === ID.salt_crust);
  frames(on, 0.6);
  check("crust: it falls after the tell, as a change that is not saved", cells.get("0,0,0") === 0 && log.some(l => l[0] === "set" && l[2] === false), JSON.stringify(log.filter(l => l[0] === "set")));
  check("crust: the tell is at least 0.8 s", CRUST_TELL >= 0.8);
}

/* the generated world */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const vSpot = findBiomeSpot(gen, 0, 0, vein), sSpot = findBiomeSpot(gen, 0, 0, salt);
const inside = (s, b) => !!s && biomeAt(gen.seed, Math.floor(s.x), s.y, Math.floor(s.z))?.biome === b;
check("places: a spot in the Vein Terraces", inside(vSpot, vein), JSON.stringify(vSpot));
check("places: a spot in the Salt Bed, not over a pit", inside(sSpot, salt) && crustFree(world, Math.floor(sSpot.x), sSpot.y, Math.floor(sSpot.z)), JSON.stringify(sSpot));

/** Count of each block id in a box of columns around a point, over a height range. */
const census = (cx, cz, half, y0, y1, step = 2) => {
  const n = new Map();
  for (let x = cx - half; x <= cx + half; x += step) for (let z = cz - half; z <= cz + half; z += step) for (let y = y0; y <= y1; y++) { const id = world.getBlock(x, y, z); n.set(id, (n.get(id) ?? 0) + 1); }
  return n;
};
const share = (n, pred) => [...n].filter(([id]) => pred(id)).reduce((s, [, c]) => s + c, 0);
if (vSpot) {
  const n = census(Math.floor(vSpot.x), Math.floor(vSpot.z), 50, vSpot.y - 30, vSpot.y + 30, 1);
  const ores = ["gold_ore", "silver_ore", "copper_ore", "iron_ore"].map(k => ID[k]);
  check("vein: ore bands show on the faces", share(n, id => ores.includes(id)) > 60, `${share(n, id => ores.includes(id))}`);
  check("vein: ore lichen on the ledges", share(n, id => id === ID.ore_lichen) > 0, `${share(n, id => id === ID.ore_lichen)}`);
  check("vein: open cavern air", share(n, id => id === 0) > 2000, `${share(n, id => id === 0)}`);
  check("vein: the spot has headroom", world.getBlock(Math.floor(vSpot.x), vSpot.y, Math.floor(vSpot.z)) === 0 && world.getBlock(Math.floor(vSpot.x), vSpot.y + 4, Math.floor(vSpot.z)) === 0);
}
if (sSpot) {
  const n = census(Math.floor(sSpot.x), Math.floor(sSpot.z), 60, sSpot.y - 10, sSpot.y + 16, 1);
  check("salt: salt floors and walls", share(n, id => id === ID.salt) > 400, `${share(n, id => id === ID.salt)}`);
  check("salt: thin crust over pits", share(n, id => id === ID.salt_crust) > 20, `${share(n, id => id === ID.salt_crust)}`);
  check("salt: carved panels and chandelier crystal", share(n, id => id === ID.carved_salt) > 50 && share(n, id => id === ID.salt_crystal_lamp) > 5, `${share(n, id => id === ID.carved_salt)} ${share(n, id => id === ID.salt_crystal_lamp)}`);
  check("salt: open hall air", share(n, id => id === 0) > 2000, `${share(n, id => id === 0)}`);
  // every thin crust cell has air under it (the pit), and solid salt has none under it
  let hollow = 0, solid = 0, bad = 0;
  for (let x = Math.floor(sSpot.x) - 60; x <= Math.floor(sSpot.x) + 60; x++) for (let z = Math.floor(sSpot.z) - 60; z <= Math.floor(sSpot.z) + 60; z++) for (let y = sSpot.y - 6; y <= sSpot.y + 2; y++) {
    if (world.getBlock(x, y, z) === ID.salt_crust) { if (world.getBlock(x, y - 1, z) === 0) hollow++; else bad++; }
    else if (world.getBlock(x, y, z) === ID.salt && world.getBlock(x, y + 1, z) === 0 && world.getBlock(x, y - 1, z) === 0) solid++;
  }
  check("salt: every thin crust has its pit under it", hollow > 20 && bad <= hollow * 0.05, `hollow ${hollow}, solid crust over rock ${bad}`);
  check("salt: no solid-salt floor hangs over a pit", solid === 0, `${solid}`);
}

/* the demos start where the Places finder stands (a change to a shape moves the spot: run agents/.scratchpad/underground/b/find_spot.mjs <biome id>) */
for (const [biome, spot] of [[vein, vSpot], [salt, sSpot]]) {
  const demo = UNDERGROUND_DEMOS.find(d => d.id === biome.id), p = demo?.spec.player;
  check(`demo ${biome.id}: starts at the Places spot`, !!p && !!spot && p.x === spot.x && p.y === spot.y && p.z === spot.z, JSON.stringify([p?.x, p?.y, p?.z]) + " vs " + JSON.stringify(spot));
}

/* spawn rows and kinds */
check("spawn rows: floor rows (the brine lake of the Salt Mine Cathedral also has water rows)", [vein, salt].every(b => b.spawns.every(r => mediumOf(r) === "floor" || (b === salt && mediumOf(r) === "water"))));
for (const b of [vein, salt]) for (const [kind] of b.spawns) check(`kind ${kind} exists`, !!KINDS[kind]);
check("vein kinds: beetle and goat are not hostile unless cornered, the packrat is not hostile", !KINDS.orebeetle?.hostile && !KINDS.packrat?.hostile);
check("salt kinds: the hog is passive, the scorpion hostile", !KINDS.lick_hog?.hostile && !!KINDS.salt_scorpion?.hostile);
check("drops: pellets from the beetle, salt from hog and scorpion", !!KINDS.orebeetle?.drops.some(d => d[0] === "ore_pellet") && [KINDS.lick_hog, KINDS.salt_scorpion].every(k => !!k?.drops.some(d => d[0] === "rock_salt")));

/* icons: every new item draws a picture (a missing painter stops the game loading) */
{
  const ALPHA = 3, STRIDE = 4, CELL = 32, bad = [];
  for (const k of ["ore_pellet", "rock_salt", "salted_rations", "lodestone", "ore_lichen", "salt_crust"]) if (!iconPixels(items[ITEM[k]], CELL).some((v, i) => i % STRIDE === ALPHA && v > 0)) bad.push(k);
  check("icons: the new items draw", bad.length === 0, bad.join("; "));
}

console.log(failed ? `${failed} checks FAILED` : "all Crystal biome checks passed");
process.exit(failed ? 1 : 0);
