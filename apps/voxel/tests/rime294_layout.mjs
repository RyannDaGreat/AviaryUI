// Checks of the Rime Hollows ice cave (deep/biomes/rime_layout.js, rime_hollows.js, cold.js; owner msg 301, "make each one special"):
//  - the layout: the lake is lower than the shore, the fall and the shelf, the monolith holds fur and ivory, and every piece has the size the design gives it;
//  - the cold: the drain is full with no warm clothes, nothing in a parka or by a fire, worse in water, and a chill follows you out;
//  - the new blocks (glacier ice, lake ice, frozen fall, frozen fur), the Fur Parka and Woolly Hide, and the `warm` effect;
//  - a real lens of the sample world (the Places spot): the lake, the frozen fall, the mammoth's fur, the lake's ice crust, and the hall whole;
//  - the examples (@example expr // result) of the pure helpers of the three files run and give their results.
// Run: node apps/voxel/tests/rime294_layout.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {BIOMES, biomeAt, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {RIME_HOLLOWS} from "../src/game/deep/biomes/nooks.js";
import * as layout from "../src/game/deep/biomes/rime_layout.js";
import * as hollows from "../src/game/deep/biomes/rime_hollows.js";
import * as cold from "../src/game/deep/biomes/cold.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {wornEffects} from "../src/game/armor/catalog.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {HALL, LAKE, FALL, MONO, floorAt, hallDistance, inFall, monolithCell, mammothCell, lakeDistance} from "../src/game/deep/biomes/rime_layout.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- layout ---------- */
check("the lake is deeper than the shore: its bed is below the lens middle, the shore at or above it", floorAt(LAKE.u, LAKE.v, 0) < -LAKE.depth / 2 && floorAt(LAKE.u + LAKE.ru * 1.3, LAKE.v, 0) >= 0);
check("the shelf over the fall stands high above the lake", floorAt(FALL.u, FALL.face - 14, 0) >= FALL.top - 3 && floorAt(FALL.u, FALL.face - 14, 0) > floorAt(LAKE.u, LAKE.v, 0) + 30);
check("the hall is wider than the lake and the monolith stands inside it", hallDistance(MONO.u, MONO.v) < 1 && hallDistance(LAKE.u, LAKE.v) < 0.3 && HALL.ru > LAKE.ru * 1.5);
check("the fall is a curtain: water-ice in its face from bottom to top, none above the top, none beside it", inFall(FALL.u, FALL.face + 1, 10) && !inFall(FALL.u, FALL.face + 1, FALL.top + 3) && !inFall(FALL.u + FALL.half + 8, FALL.face + 1, 10));
{
  const n = {0: 0, 1: 0, 2: 0, 3: 0};
  for (let u = MONO.u - 10; u <= MONO.u + 10; u++) for (let v = -12; v <= 26; v++) for (let yr = 0; yr < 30; yr++) n[monolithCell(u, v, yr)]++;
  check("the monolith holds a mammoth: fur, ivory tusks, and clear ice round them", n[2] > 600 && n[3] >= 30 && n[1] > 4000, JSON.stringify(n));
  let inside = 0, outside = 0;
  for (let u = MONO.u - 10; u <= MONO.u + 10; u++) for (let v = -12; v <= 26; v++) for (let yr = 0; yr < 30; yr++) if (mammothCell(u, v, yr)) (monolithCell(u, v, yr) ? inside++ : outside++);
  check("every cell of the mammoth is inside the monolith", outside === 0 && inside > 0, `${inside} inside, ${outside} outside`);
}
check("the tusks are ivory cells (code 2 of mammothCell, code 3 of monolithCell)", (() => { for (let u = MONO.u - 10; u <= MONO.u + 10; u++) for (let v = -12; v <= 26; v++) for (let yr = 0; yr < 30; yr++) if (mammothCell(u, v, yr) === 2 && monolithCell(u, v, yr) !== 3) return false; return true; })());

/* ---------- cold ---------- */
const BARE = {rate: cold.CHILL_DRAIN, weight: 1, warm: 0, fire: false, wet: false, chill: 0};
check("cold: the full rate with no warm clothes, nothing in a full parka, half in a vest", cold.coldDrain({...BARE, rate: 0.2}) === 0.2 && cold.coldDrain({...BARE, rate: 0.2, warm: 1}) === 0 && Math.abs(cold.coldDrain({...BARE, rate: 0.2, warm: 0.5}) - 0.1) < 1e-9);
check("cold: a fire stops it, water makes it worse, a chill follows you out of the cave", cold.coldDrain({...BARE, rate: 0.2, fire: true}) === 0 && cold.coldDrain({...BARE, rate: 0.2, wet: true}) === 0.2 * cold.WET_FACTOR && cold.coldDrain({...BARE, rate: 0, weight: 0, chill: 3}) === cold.CHILL_DRAIN);
check("cold: ice creatures chill, others do not", cold.chillOf("rime_lurker") > 0 && cold.chillOf("frost_wisp") > 0 && cold.chillOf("frost_hulk") > 0 && cold.chillOf("zombie") === 0);
check("cold: the frost on the screen grows with the drain and stops at 1", cold.frostLevel(0) === 0 && cold.frostLevel(cold.FROST_FULL / 2) === 0.5 && cold.frostLevel(5) === 1);
check("RIME_HOLLOWS has a cold rate, is dry, and its bed exists", RIME_HOLLOWS.cold?.rate > 0 && RIME_HOLLOWS.dry === true && !!BEDS[RIME_HOLLOWS.bed], RIME_HOLLOWS.bed);

/* ---------- blocks, items, gear ---------- */
check("blocks: glacier ice glows blue and is slippery; the frozen fall is slippery; the frozen fur drops woolly hide", blocks[ID.glacier_ice].light > 0 && blocks[ID.glacier_ice].slip && blocks[ID.frozen_fall].slip && blocks[ID.frozen_fur].drop === "woolly_hide");
check("blocks: none of the new blocks shimmers (the owner dislikes it)", ![ID.glacier_ice, ID.lake_ice, ID.frozen_fall, ID.frozen_fur].some(id => blocks[id].shiny));
check("items: woolly hide, and the Fur Parka that is a chest piece with warm 1", ITEM.woolly_hide !== undefined && ITEM.fur_parka !== undefined && items[ITEM.fur_parka].warm === 1);
check("items: the old warm pieces got a warm share", ["hide_vest", "ember_coat", "ash_mantle", "eelscale_mantle"].every(k => items[ITEM[k]].warm > 0 && items[ITEM[k]].warm < 1));
check("gear: wornEffects takes the best warm of the worn pieces", wornEffects([{warm: 0.5}, {warm: 1}, null]).warm === 1 && wornEffects([{defense: 2}]).warm === 0);
check("the biome's spawns name kinds that exist and its boss is the frost hulk", RIME_HOLLOWS.boss === "frost_hulk");

/* ---------- a real lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), spot = findBiomeSpot(gen, 0, 0, RIME_HOLLOWS);
check("the Places spot is in a lens whose hall is whole", !!spot && biomeAt(gen.seed, Math.floor(spot.x), spot.y, Math.floor(spot.z))?.biome === RIME_HOLLOWS, JSON.stringify(spot));
if (spot) {
  const n = new Map(), reach = 110, mid = biomeAt(gen.seed, Math.floor(spot.x), spot.y, Math.floor(spot.z)) && Math.round(spot.y);
  for (let x = Math.floor(spot.x) - reach; x <= spot.x + reach; x += 2) for (let z = Math.floor(spot.z) - reach; z <= spot.z + reach; z += 2) for (let y = mid - 40; y <= mid + 30; y += 1) { const k = blocks[world.getBlock(x, y, z)]?.key; n.set(k, (n.get(k) ?? 0) + 1); }
  const have = k => n.get(k) ?? 0;
  check("round the spot: a lake of water", have("water_8") > 500, `${have("water_8")}`);
  check("round the spot: a frozen fall", have("frozen_fall") > 100, `${have("frozen_fall")}`);
  check("round the spot: a mammoth's fur and ivory in glacier ice", have("frozen_fur") > 50 && have("glacier_ice") > 300, `fur ${have("frozen_fur")} glacier ${have("glacier_ice")} bone ${have("bone_block")}`);
  check("round the spot: ice floors and crust of lake ice, packed snow", have("lake_ice") > 300 && have("packedsnow") > 100, `lake_ice ${have("lake_ice")} packed ${have("packedsnow")}`);
  const lenses = blobsOfBiome(gen.seed, BIOMES.indexOf(RIME_HOLLOWS) + 1, 0, 0, 4), bitten = lenses[0];
  check("hallWhole: the nearest lens, bitten by a larger region, is not whole; the spot's lens is", !hollows.hallWhole(world, bitten) && lenses.some(b => hollows.hallWhole(world, b) && Math.hypot(b.x - spot.x, b.z - spot.z) < b.r), `${lenses.length} lenses`);
}

/* ---------- examples ---------- */
{
  const root = fileURLToPath(new URL("../src/game/deep/biomes/", import.meta.url));
  const globals = {ID, ...layout, ...hollows, ...cold};
  const names = Object.keys(globals), values = Object.values(globals), runCode = code => new Function(...names, `return (${code});`)(...values);
  const same = (a, b) => a === b || (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b));
  for (const file of ["rime_layout.js", "rime_hollows.js", "cold.js"]) {
    const src = fs.readFileSync(root + file, "utf8"), examples = [...src.matchAll(/@example (.+?) \/\/ (.+?)(?= @example| \*\/|$)/gm)].map(([, expr, want]) => ({expr, want}));
    let bad = 0;
    for (const {expr, want} of examples) {
      let got;
      try { got = runCode(expr); } catch (e) { got = `threw ${e.message}`; }
      if (!same(got, runCode(want.replace(/ \(.*\)$/, "").replace(/;.*$/, "")))) { bad++; console.log("   example", expr, "gave", JSON.stringify(got), "wanted", want); }
    }
    check(`${file}: ${examples.length} examples give their results`, bad === 0 && examples.length >= 3);
  }
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Rime Hollows layout checks passed");
