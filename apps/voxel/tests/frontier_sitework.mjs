// Site work of a lot (world/sitework.js), trodden surfaces (paint.js surfaceStep) and biome-true fields (fieldpaint.js inBiome), plus the nearAny helper of the town clearing (land/terrain.js).
// Run: cd apps/voxel && node tests/frontier_sitework.mjs
import {lotSiteWork} from "../src/game/frontier/world/sitework.js";
import {surfaceStep, trodden, vergeOf, idOf} from "../src/game/frontier/world/paint.js";
import {inBiome, fieldBlocks} from "../src/game/frontier/world/fieldpaint.js";
import {nearAny} from "../src/game/frontier/world/land/terrain.js";
import {ID} from "../src/game/blocks.js";

let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const dry = {waterAt: () => false}, lot = {x0: 0, z0: 0, x1: 0, z1: 0, y: 42};

const rise = lotSiteWork(lot, {...dry, naturalHeightAt: () => 44}, () => 0);
check(rise.level === 42 && rise.dig.length === 9 && rise.dig.every(d => d.from === 43 && d.to === 44) && rise.fill.length === 0, "a lot 2 below the ground digs 2 blocks on each of its 9 columns (lot and margin)");
const dip = lotSiteWork(lot, {...dry, naturalHeightAt: () => 40}, () => 0);
check(dip.fill.length === 9 && dip.fill[0].from === 41 && dip.fill[0].to === 42 && dip.dig.length === 0, "a lot above the ground fills the dip");
const tree = lotSiteWork(lot, {...dry, naturalHeightAt: () => 42}, (x, y, z) => (x === 0 && z === 0 && y >= 43 && y <= 47 ? ID.oak_log : x === 1 && z === 0 && y === 46 ? ID.oak_leaves : x === 0 && z === 1 && y === 43 ? ID.tallgrass : 0));
check(tree.trees.length === 2 && tree.trees.some(t => t.x === 0 && t.z === 0 && t.from === 43 && t.to === 47) && tree.cover.length === 1 && tree.cover[0].z === 1, "a trunk and a crown are tree work, a tuft of grass is cover work");
check(lotSiteWork(lot, {naturalHeightAt: () => 44, waterAt: (x) => x === -1}, () => 0).dig.length === 6, "wet columns are left out");

check(surfaceStep("sand").trodden === "path_sand" && surfaceStep("grass").trodden === "path" && trodden("snow") === "packedsnow" && trodden("desert") === "path_sand", "a path looks different on sand, grass and snow");
check(vergeOf("plains") === "gravel" && vergeOf("desert") === null && vergeOf("coast") === null && vergeOf("snow") === null, "gravel lies beside lanes on earth only");
check(ID.path_sand !== undefined && idOf("path_sand") === ID.path_sand, "path_sand is a block");
let threw = false; try { surfaceStep("lava"); } catch { threw = true; }
check(threw, "an unknown ground has no trodden look (it throws)");

const grass = {ground: "grass", above: "grass_tall"};
check(inBiome(grass, "desert").ground === "sand" && inBiome(grass, "desert").above === "dry_brush" && inBiome(grass, "coast").above === null && inBiome(grass, "plains").ground === "grass", "a fallow field carries the ground and cover of its biome");
const field = {x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, keys = new Set(fieldBlocks(field, {fallow: true, blight: false, stages: []}, {snow: false, biome: "desert"}).flatMap(b => (b[3] ? [b[3]] : [])));
check(!keys.has("grass") && !keys.has("grass_tall") && !keys.has("grass_short"), "a fallow desert field has no grass in it");
check(nearAny([0, 0, 3, 1], 1, [], [[1, 1]]).join("") === "11101110" && nearAny([0, 0, 3, 0], 1, [[4, 0, 6, 0]], []).join("") === "0001", "nearAny marks the cells within reach");

if (bad) { console.log(`${bad} checks FAILED`); process.exit(1); }
console.log("all site work checks pass");
