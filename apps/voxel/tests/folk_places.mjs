// Places rows of the cave folk camps (deep/places.js findCamp): one row per nook with a camp, and the finder gives a spot by a trader that passes the arrival checks.
// Run: node tests/folk_places.mjs     Exit code 1 when a check fails.
import {DEEP_PLACES, findCamp, campSpot} from "../src/game/deep/places.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {CAMPS} from "../src/game/deep/folk/camps.js";
import fs from "node:fs";
import {FOLK_DEMOS, FOLK_STARTS} from "../src/game/deep/folk/demos.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const rows = DEEP_PLACES.filter(r => r.id.startsWith("deep_camp_"));
check("one Places row for each nook with a camp, named after the nook", rows.length === Object.keys(CAMPS).length && rows.every(r => r.name.endsWith(" camp") && r.blurb.length > 20 && typeof r.find === "function"));
check("every row's id names a nook that exists", rows.every(r => BIOMES.some(b => `deep_camp_${b.id}` === r.id)));

const gen = createTerrain("penguin"), w = new GenWorld(gen), t0 = Date.now();
const spot = findCamp(gen, 0, 0, BIOMES.find(b => b.id === "root_caverns"));
check("the finder gives a spot at a camp of the Root Caverns", !!spot && Number.isFinite(spot.x) && Number.isFinite(spot.yaw), `${JSON.stringify(spot)} ${Date.now() - t0} ms`);
const mdi = JSON.parse(fs.readFileSync(new URL("../node_modules/@iconify-json/mdi/icons.json", import.meta.url), "utf8"));
check("the demo's icon exists in the icon set (vite refuses to serve the page when it does not)", FOLK_DEMOS.every(d => !!mdi.icons[d.icon.slice(4)] || !!mdi.aliases?.[d.icon.slice(4)]), FOLK_DEMOS[0].icon);
check("the demo starts at the Root Caverns camp spot, at the feet of the camp's Places spot", Math.hypot(FOLK_STARTS.cave_folk[0] - spot.x, FOLK_STARTS.cave_folk[2] - spot.z) < 1 && FOLK_STARTS.cave_folk[1] === spot.y, JSON.stringify(spot));
check("the spot stands on rock in open air", !!spot && w.getBlock(Math.floor(spot.x), spot.y, Math.floor(spot.z)) === 0 && w.getBlock(Math.floor(spot.x), spot.y - 1, Math.floor(spot.z)) !== 0);
check("campSpot gives null when no cell near the trader can be stood on", campSpot({getBlock: () => 1}, {x: 0, y: 0, z: 0}) === null);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all folk places checks passed");
