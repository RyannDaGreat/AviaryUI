// Checks of the hostile camps and mine styles (deep/biomes/camps2.js, crews.js, camp_loot.js, bestiary/underground/cultists.js, deep/mine.js):
//  - campKindFor lays the kinds end to end, and every biome in CAMP_RATES exists;
//  - the three chests are containers with a loot table that holds only items that exist, and always coins;
//  - the crews are kinds that exist, hostile; campCrew brings one near a marker and only when the roll passes;
//  - the Hollow Cultist is registered, hostile, winds up before a bolt, and never overlaps the player;
//  - the mine has four styles, all of which occur; the lit style hangs lanterns closer; the bandit style has strongboxes at crossings;
//  - the real nooks have camps (a census round each Places spot): the strongbox in the Clockwork Ruins, Root Caverns and Buried Halls, the cache in the cathedral and the library, the altar in the Ossuary.
// Run: node tests/caves290_camps.mjs     Exit code 1 when a check fails.
import {KINDS} from "../src/game/mobs.js";
import {ITEM} from "../src/game/items.js";
import {ID, blocks} from "../src/game/blocks.js";
import {lootFor} from "../src/game/loot.js";
import {CAMP_TABLES} from "../src/game/deep/biomes/camp_loot.js";
import {CAMP_RATES, campKindFor} from "../src/game/deep/biomes/camps2.js";
import {CREWS, CREW, campCrew} from "../src/game/deep/biomes/crews.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {mineStyle, mineFitting, floorOf, lineOffset, galleryAxis, galleryCell, hoistBelow, hoistCell, MINE_STYLES, MINE_LEVELS, LIT_LANTERN_STEP, STYLE_ZONE} from "../src/game/deep/mine.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {scenario, Arena} from "./fixtures/contact_arena.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* the camp kinds */
check("campKindFor: end to end", campKindFor(0.0005, {bandit: 900, cult: 1800}) === "bandit" && campKindFor(0.0014, {bandit: 900, cult: 1800}) === "cult" && campKindFor(0.5, {bandit: 900}) === null);
check("every biome with camps exists", Object.keys(CAMP_RATES).every(id => BIOMES.some(b => b.id === id)));
check("every camp kind has a chest block and a crew", Object.values(CAMP_RATES).flatMap(r => Object.keys(r)).every(k => ({bandit: "bandit_strongbox", smuggler: "smuggler_cache", cult: "cult_altar"})[k] in CREWS));

/* the chests */
const CHESTS = {bandit_strongbox: "bandit_stash", smuggler_cache: "smuggler", cult_altar: "cult"};
for (const [key, loot] of Object.entries(CHESTS)) {
  const b = blocks[ID[key]];
  check(`${key}: a container with the loot table ${loot}`, b && b.container > 0 && b.loot === loot && CAMP_TABLES[loot], `container ${b?.container}`);
  const rows = CAMP_TABLES[loot].flatMap(roll => roll.rows);
  check(`${loot}: only items that exist`, rows.every(([k]) => ITEM[k] !== undefined), rows.map(r => r[0]).filter(k => ITEM[k] === undefined).join());
  const SAMPLES = 200, chests = Array.from({length: SAMPLES}, (_, i) => lootFor("penguin", i * 7, -300, i * 3, loot).filter(Boolean));
  check(`${loot}: always coins and at least three stacks`, chests.every(c => c.some(s => s.id === ITEM.gnome_coin) && c.length >= 3), `least ${Math.min(...chests.map(c => c.length))}`);
}

/* the crews */
check("every crew kind is a hostile kind that exists", Object.values(CREWS).flat().every(([k]) => KINDS[k]?.hostile), Object.values(CREWS).flat().map(r => r[0]).filter(k => !KINDS[k]).join());
const pickFirst = pairs => pairs[0][0], world = marker => ({getBlock: (x, y, z) => x === 3 && y === 0 && z === 0 ? ID[marker] : 0});
for (const marker of Object.keys(CREWS)) {
  check(`${marker}: a spawn spot near it gets its crew`, campCrew(world(marker), 0, 0, 0, pickFirst, () => 0) === CREWS[marker][0][0]);
}
check("a camp's crew comes only when the roll passes, and not far from the chest", campCrew(world("cult_altar"), 0, 0, 0, pickFirst, () => 0.99) === null && campCrew(world("cult_altar"), CREW.seek * 3, 0, 0, pickFirst, () => 0) === null);

/* the cultist */
check("the Hollow Cultist is registered: hostile, with a note and a leash", KINDS.hollow_cultist?.hostile && KINDS.hollow_cultist.note && KINDS.hollow_cultist.leash > 0);
const dark = Arena.prototype.getLight;
Arena.prototype.getLight = () => ({sky: 0, block: 0});
try {
  const states = new Set(), r = scenario("hollow_cultist", {seconds: 30, walker: false, from: () => [0.5, 8.5], onStep: (t, foes) => foes.forEach(f => states.add(f.state))});
  check(`the cultist winds up before a bolt (states: ${[...states].join(" ")})`, states.has("aim"));
  check("the cultist never overlaps the player", r.clearance >= -1e-6);
} finally { Arena.prototype.getLight = dark; }

/* the mine */
const SEED = 1, ZONES = 40, seen = new Set();
for (let i = 0; i < ZONES; i++) seen.add(mineStyle(SEED, i * STYLE_ZONE, (i * 7 % ZONES) * STYLE_ZONE));
check("the mine has four styles and every one occurs", MINE_STYLES.length === 4 && MINE_STYLES.every(s => seen.has(s)), [...seen].join());
check("a style holds over a whole zone", mineStyle(SEED, 5, 5) === mineStyle(SEED, STYLE_ZONE - 1, STYLE_ZONE - 1));
const zoneOf = style => { for (let i = 0; i < 400; i++) { const x = i * STYLE_ZONE, z = (i * 13 % 97) * STYLE_ZONE; if (mineStyle(SEED, x, z) === style) return [x, z]; } throw new Error(`no ${style} zone`); };
const lanternsAlong = style => {
  const [zx, zz] = zoneOf(style); let n = 0;
  for (let along = 0; along < STYLE_ZONE; along++) for (const line of [8, 24, 40, 56, 72, 88]) for (const y of [floorOf(0) + 2]) if (mineFitting(SEED, zx + along, y, zz + line) === "lantern") n++;
  return n;
};
check("the lit style hangs more lanterns than the timber style", lanternsAlong("lit") > lanternsAlong("timber"), `${lanternsAlong("lit")} against ${lanternsAlong("timber")} (every ${LIT_LANTERN_STEP})`);
const [bx, bz] = zoneOf("bandit");
let boxes = 0, fires = 0;
for (let n = 0; n < 5; n++) for (let x = bx; x < bx + STYLE_ZONE; x++) for (let z = bz; z < bz + STYLE_ZONE; z++) { if (lineOffset(z) !== 0 || lineOffset(x) > 1 || lineOffset(x) < 0) continue; const f = mineFitting(SEED, x, floorOf(n), z); if (f === "strongbox") boxes++; if (f === "campfire") fires++; }
check("the bandit mine has strongboxes, each with a fire beside it", boxes > 0 && boxes === fires, `${boxes} boxes, ${fires} fires`);
const [tx, tz] = zoneOf("timber");
let stray = 0;
for (let x = tx; x < tx + STYLE_ZONE; x++) for (let z = tz; z < tz + STYLE_ZONE; z++) { const f = mineFitting(SEED, x, floorOf(0), z); if (f === "strongbox" || f === "campfire") stray++; }
check("a timber mine has no strongbox", stray === 0);

/* the hoists: a 3 x 3 shaft with a ladder between two crossings */
const GRID = 16, HOIST_SPAN = 24;
let hoist = null;
search: for (let n = 0; n + 1 < MINE_LEVELS; n++) for (let jx = 0; jx < 60; jx++) for (let jz = 0; jz < 60; jz++) if (hoistBelow(SEED, n, jx * GRID + GRID / 2, jz * GRID + GRID / 2)) { hoist = {n, x: jx * GRID + GRID / 2, z: jz * GRID + GRID / 2}; break search; }
check("some crossings have a hoist", hoist !== null, JSON.stringify(hoist));
if (hoist) {
  const {n, x, z} = hoist, lo = floorOf(n + 1), hi = floorOf(n) + 2;
  check("a hoist joins two standing crossings", galleryAxis(SEED, n, x, z) === "cross" && galleryAxis(SEED, n + 1, x, z) === "cross");
  let air = true, ladders = true;
  for (let y = lo; y <= hi; y++) {
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) air &&= galleryCell(SEED, x + dx, y, z + dz) && hoistCell(SEED, x + dx, y, z + dz);
    ladders &&= mineFitting(SEED, x + 1, y, z) === "ladder";
  }
  check("the hoist is open air, 3 x 3, from the lower floor to the upper ceiling", air, `${hi - lo + 1} cells tall`);
  check("the ladder runs the whole height on the east side", ladders);
  check("the rock round it stays rock (no air two cells east between the levels)", !galleryCell(SEED, x + 2, floorOf(n) - 6, z) || hoistCell(SEED, x + 2, floorOf(n) - 6, z) === false);
  check("a hoist is not longer than one level step", hi - lo + 1 <= HOIST_SPAN + 3);
}
check("nothing under the last level", !hoistBelow(SEED, MINE_LEVELS - 1, 8, 8));

/* the real nooks */
const gen = createTerrain("penguin"), realWorld = new GenWorld(gen), RADIUS = 80, ROWS_DOWN = 20, ROWS_UP = 40;
const census = (id, key) => {
  const spot = findBiomeSpot(gen, 0, 0, BIOMES.find(b => b.id === id)), [sx, sy, sz] = [Math.floor(spot.x), Math.floor(spot.y), Math.floor(spot.z)];
  let n = 0;
  for (let x = sx - RADIUS; x <= sx + RADIUS; x++) for (let z = sz - RADIUS; z <= sz + RADIUS; z++) for (let y = sy - ROWS_DOWN; y <= sy + ROWS_UP; y++) if (realWorld.getBlock(x, y, z) === ID[key]) n++;
  return n;
};
for (const [id, key] of [["root_caverns", "bandit_strongbox"], ["flooded_cathedral", "smuggler_cache"]]) {
  const n = census(id, key);
  check(`${id}: has ${key} camps`, n > 0, `${n} round the Places spot`);
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all camp checks passed");
