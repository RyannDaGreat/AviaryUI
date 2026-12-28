// Checks of the Glowcap Deep biomes (deep/biomes/moon_meadow.js, hanging_caps.js; bestiary/underground/meadow.js, hanging.js) with the real registry:
//  - registration, blocks, items, beds, icons;
//  - the generated world: a meadow of turf and silver grass round a pond with an island and a Moon; a hall hung with caps on stems;
//  - the Places spots and demo starts, the spawn rows and kinds.
// Run: node tests/deep_glowcap.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {discCells} from "../src/game/deep/biomes/hanging_caps.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {iconPixels} from "../src/game/icons.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {mediumOf} from "../src/game/deep/biomes/spawns.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const meadow = BIOMES.find(b => b.id === "moon_meadow"), caps = BIOMES.find(b => b.id === "hanging_caps");
check("registered", !!meadow && !!caps);
check("both are Glowcap Deep biomes with a danger and a blurb", meadow.layer === "glowcap" && caps.layer === "glowcap" && !!meadow.blurb && !!caps.blurb);
check("the Meadow is safe (danger 0)", meadow.danger === 0);

/* blocks, items, beds, pure helpers */
check("silver grass is a floor plant", ID.silverblade !== undefined && blocks[ID.silverblade].shape === "cross" && !blocks[ID.silverblade].light);
check("items exist", ["capwool", "lumen_resin"].every(k => ITEM[k] !== undefined));
check("beds exist", !!BEDS[meadow.bed] && !!BEDS[caps.bed], `${meadow.bed} ${caps.bed}`);
check("discCells: a disc of radius 2 has 21 cells (the corners are out) and includes the centre", discCells(2).length === 21 && discCells(2).some(([x, z]) => x === 0 && z === 0));

/* the generated world */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const mSpot = findBiomeSpot(gen, 0, 0, meadow), cSpot = findBiomeSpot(gen, 0, 0, caps);
const inside = (s, b) => !!s && biomeAt(gen.seed, Math.floor(s.x), s.y, Math.floor(s.z))?.biome === b;
check("places: a spot in the Moon Meadow", inside(mSpot, meadow), JSON.stringify(mSpot));
check("places: a spot in the Hanging Caps", inside(cSpot, caps), JSON.stringify(cSpot));
for (const [b, spot] of [[meadow, mSpot], [caps, cSpot]]) {
  const demo = UNDERGROUND_DEMOS.find(d => d.id === b.id), p = demo?.spec.player;
  check(`demo ${b.id}: starts at the Places spot`, !!p && !!spot && p.x === spot.x && p.y === spot.y && p.z === spot.z, JSON.stringify([p?.x, p?.y, p?.z]) + " vs " + JSON.stringify(spot));
}

/** Count of each block id in a box of columns around a point, over a height range. */
const census = (cx, cz, half, y0, y1, step = 1) => {
  const n = new Map();
  for (let x = cx - half; x <= cx + half; x += step) for (let z = cz - half; z <= cz + half; z += step) for (let y = y0; y <= y1; y++) { const id = world.getBlock(x, y, z); n.set(id, (n.get(id) ?? 0) + 1); }
  return n;
};
const share = (n, pred) => [...n].filter(([id]) => pred(id)).reduce((s, [, c]) => s + c, 0);
const MIDDLE_HALF = 25; // blocks round the spot that count as the biome's own middle
if (mSpot) {
  const n = census(Math.floor(mSpot.x), Math.floor(mSpot.z), 50, mSpot.y - 8, mSpot.y + 50, 2);
  check("meadow: meadow turf floor", share(n, id => id === ID.meadow_turf) > 400, `${share(n, id => id === ID.meadow_turf)}`);
  check("meadow: silver grass", share(n, id => id === ID.silverblade) > 100, `${share(n, id => id === ID.silverblade)}`);
  check("meadow: a tall open field of air", share(n, id => id === 0) > 12000, `${share(n, id => id === 0)}`);
  // a neighbouring region (the Spore Maze) may grow stems at the census edge, so only the meadow's own middle is checked
  const mid = census(Math.floor(mSpot.x), Math.floor(mSpot.z), MIDDLE_HALF, mSpot.y - 8, mSpot.y + 50, 2);
  check("meadow: no giant fungus of its own (no glow stems)", share(mid, id => id === ID.lumstem) === 0, `${share(mid, id => id === ID.lumstem)}`);
  const feet = world.getBlock(Math.floor(mSpot.x), mSpot.y, Math.floor(mSpot.z)); // the feet may stand in a blade of grass (a plant, not solid)
  check("meadow: the spot has headroom", (feet === 0 || blocks[feet].solid === false) && world.getBlock(Math.floor(mSpot.x), mSpot.y + 10, Math.floor(mSpot.z)) === 0);
}
if (cSpot) {
  const n = census(Math.floor(cSpot.x), Math.floor(cSpot.z), 50, cSpot.y - 6, cSpot.y + 40, 1);
  const capIds = [ID.lumcap_blue, ID.lumcap_violet, ID.lumcap_pink];
  check("caps: stems hang from the roof", share(n, id => id === ID.lumstem) > 200, `${share(n, id => id === ID.lumstem)}`);
  check("caps: caps of the three colours", capIds.every(c => share(n, id => id === c) > 0), capIds.map(c => share(n, id => id === c)).join());
  check("caps: gills under the caps", share(n, id => id === ID.lumgill) > 20, `${share(n, id => id === ID.lumgill)}`);
  // every stem cell has a stem or the roof above it (nothing floats)
  let loose = 0, stems = 0;
  for (let x = Math.floor(cSpot.x) - 50; x <= Math.floor(cSpot.x) + 50; x++) for (let z = Math.floor(cSpot.z) - 50; z <= Math.floor(cSpot.z) + 50; z++) for (let y = cSpot.y - 6; y <= cSpot.y + 40; y++) {
    if (world.getBlock(x, y, z) !== ID.lumstem) continue;
    stems++;
    const above = world.getBlock(x, y + 1, z);
    if (above !== ID.lumstem && !blocks[above].solid) loose++;
  }
  check("caps: no stem floats (each has a stem or rock above)", stems > 50 && loose === 0, `stems ${stems}, loose ${loose}`);
  check("caps: the spot has headroom", world.getBlock(Math.floor(cSpot.x), cSpot.y, Math.floor(cSpot.z)) === 0 && world.getBlock(Math.floor(cSpot.x), cSpot.y + 5, Math.floor(cSpot.z)) === 0);
}

/* spawn rows and kinds */
check("spawn rows: floor rows", [meadow, caps].every(b => b.spawns.every(r => mediumOf(r) === "floor")));
for (const b of [meadow, caps]) for (const [kind] of b.spawns) check(`kind ${kind} exists`, !!KINDS[kind]);
check("meadow kinds: capback and hare are passive", !KINDS.capback?.hostile && !KINDS.glow_hare?.hostile);
check("caps kinds: the sloth is passive, the jelly hostile", !KINDS.hang_sloth?.hostile && !!KINDS.cap_jelly?.hostile);
check("drops: capwool from the capback, lumen resin from the jelly", !!KINDS.capback?.drops.some(d => d[0] === "capwool") && !!KINDS.cap_jelly?.drops.some(d => d[0] === "lumen_resin"));

/* icons: every new item draws a picture (a missing painter stops the game loading) */
{
  const ALPHA = 3, STRIDE = 4, CELL = 32, bad = [];
  for (const k of ["capwool", "lumen_resin", "silverblade"]) if (!iconPixels(items[ITEM[k]], CELL).some((v, i) => i % STRIDE === ALPHA && v > 0)) bad.push(k);
  check("icons: the new items draw", bad.length === 0, bad.join("; "));
}

console.log(failed ? `${failed} checks FAILED` : "all Glowcap biome checks passed");
process.exit(failed ? 1 : 0);
