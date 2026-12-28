// Season checks that need no browser (seasons.js, owner msg 156): the pure rules, the layout of the seasons round the spawn, the biomes each
// season allows, snow only in winter regions (in generated columns), autumn leaves in the fall, and the weather's cold rule.
// Usage: node apps/voxel/tests/seasons.mjs   (exit code 1 when a check fails)
import {BIOME, BIOMES} from "../src/game/biomes.js";
import {ID} from "../src/game/blocks.js";
import {regionSeason, seasonalBiome, snowShare, coldShare, autumnOf, leafTint, seasonBloom, seasonHumid, snowLift, SEASONS} from "../src/game/seasons.js";
import {siteOf} from "../src/game/weather/model.js";
import {createTerrain} from "../src/game/terrain.js";
import {CS, colIndex} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- pure rules ---------- */
const ask = {drift: () => 0.9, frozen: () => false};
check("the spawn is summer", regionSeason(0, 0) === "summer");
check("north is winter, south desert, east fall, west spring",
  [regionSeason(0, -9000), regionSeason(0, 9000), regionSeason(9000, 0), regionSeason(-9000, 0)].join() === "winter,desert,fall,spring");
check("summer has no Frostbite Shelf or taiga", seasonalBiome("summer", BIOME.FROST) === BIOME.FLATS && seasonalBiome("summer", BIOME.TAIGA) === BIOME.WOODS);
check("winter turns flats to Frostbite Shelf", seasonalBiome("winter", BIOME.FLATS) === BIOME.FROST);
check("desert turns woods to savanna", seasonalBiome("desert", BIOME.WOODS) === BIOME.SAVANNA);
check("snow on summer peaks only above the alpine line", snowShare("summer", BIOME.PEAKS, 120, ask) === 0 && snowShare("summer", BIOME.PEAKS, 200, ask) === 1);
check("snow on winter peaks from the old snow line", snowShare("winter", BIOME.PEAKS, 95, ask) === 1);
check("winter needle forest and weald hold snow, spring ones do not",
  snowShare("winter", BIOME.NEEDLE, 50, ask) > 0 && snowShare("winter", BIOME.WEALD, 50, ask) > 0 && snowShare("spring", BIOME.NEEDLE, 50, ask) === 0);
check("snow lines rise outside winter", snowLift("winter") === 0 && snowLift("fall") > 0);
check("cold: summer peaks at 100 are not cold, winter peaks are", coldShare(BIOME.PEAKS, 100, "summer") === 0 && coldShare(BIOME.PEAKS, 100, "winter") === 1);
check("cold: a world without seasons counts as not winter", coldShare(BIOME.NEEDLE, 100, undefined) === 0 && coldShare(BIOME.FROST, 40, undefined) === 1);
check("autumn colours only in the fall", autumnOf("fall", 0.5) === 1 && autumnOf("summer", 0.9) === 0);
check("spring leaves lean to lime", leafTint("spring", 0.5) < 0.28 && leafTint("summer", 0.5) === 0.5);
check("spring has more flowers, the fall fewer", seasonBloom("spring", 1) > 1 && seasonBloom("fall", 1) < 1);
check("spring is wetter, the desert drier", seasonHumid("spring") > 0 && seasonHumid("desert") < 0 && seasonHumid(undefined) === 0);
check("the weather: no snow on a summer mountain at 100, snow on a winter one",
  siteOf({biome: BIOME.PEAKS, humid: 0, season: "summer"}, 100).cold === 0 && siteOf({biome: BIOME.PEAKS, humid: 0, season: "winter"}, 100).cold === 1);

/* ---------- the world: seasons and biomes ---------- */
const terrain = createTerrain("penguin");
/** Each season's sample area: a point well inside it (the sectors start past the Old Lands, about 3.2 km out). */
const AREAS = {summer: [0, 0], winter: [0, -9000], desert: [0, 9000], fall: [9000, 0], spring: [-9000, 0]};
/** Biomes a season must not have (from the climate's picks: landmarks may still set their own). */
const NOT_IN = {
  summer: [BIOME.FROST, BIOME.TAIGA], spring: [BIOME.FROST, BIOME.TAIGA, BIOME.DUNES, BIOME.MESA], fall: [BIOME.FROST, BIOME.TAIGA, BIOME.DUNES],
  winter: [BIOME.FLATS, BIOME.WOODS, BIOME.SAVANNA, BIOME.DUNES, BIOME.MESA, BIOME.BLOOM, BIOME.BOG], desert: [BIOME.FROST, BIOME.TAIGA, BIOME.WOODS, BIOME.FLATS, BIOME.NEEDLE],
};
/** Profile grid per area: half width and step (blocks). */
const GRID_HALF = 1200, GRID_STEP = 60;
for (const [season, [cx, cz]] of Object.entries(AREAS)) {
  const counts = new Map(); let wrong = 0, n = 0;
  for (let x = cx - GRID_HALF; x <= cx + GRID_HALF; x += GRID_STEP) for (let z = cz - GRID_HALF; z <= cz + GRID_HALF; z += GRID_STEP) {
    const p = terrain.profile(x, z);
    if (p.season !== season) { wrong++; continue; }
    n++;
    if (p.lm?.biome !== undefined) continue; // a landmark (a canyon, a great place) keeps the biome it was designed with
    counts.set(p.biome, (counts.get(p.biome) ?? 0) + 1);
  }
  const bad = NOT_IN[season].filter(b => counts.has(b)).map(b => BIOMES[b].name);
  check(`${season}: the sample area is ${season}`, wrong === 0, `${wrong} of ${n + wrong} points in another season`);
  check(`${season}: none of the biomes it leaves out`, bad.length === 0, bad.join(", ") || [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([b, c]) => `${BIOMES[b].name} ${c}`).join(", "));
}
/** Old Lands radius (universe/regions.js BUDGET.old_lands) and the step of the ring of points checked on it. */
const OLD_LANDS = 2500, RIM_STEP_RAD = 0.1;
let notSummer = 0;
for (let a = 0; a < Math.PI * 2; a += RIM_STEP_RAD) for (const r of [0, OLD_LANDS / 2, OLD_LANDS]) if (terrain.seasonAt(Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)) !== "summer") notSummer++;
check("the Old Lands are summer to their rim", notSummer === 0, `${notSummer} points`);

/* ---------- generated columns: snow and leaves ---------- */
const SNOWY = new Set([ID.snow, ID.packedsnow, ID.snowdirt, ...Object.keys(ID).filter(k => k.startsWith("snow_layer")).map(k => ID[k])]);
const AUTUMN_LEAVES = new Set([ID.leaves_red, ID.leaves_amber, ID.leaves_gold, ID.ember_leaves]);
const GREEN_LEAVES = new Set([ID.oak_leaves, ID.oak_leaves_lime, ID.oak_leaves_deep]);
/** Columns generated per area: SIDE x SIDE, COL_STEP chunk columns apart. */
const SIDE = 5, COL_STEP = 6;
for (const [season, [x, z]] of Object.entries(AREAS)) {
  let tops = 0, snowyTops = 0, autumn = 0, green = 0;
  const t0 = performance.now();
  for (let i = 0; i < SIDE; i++) for (let j = 0; j < SIDE; j++) {
    const cx = Math.floor(x / CS) + (i - 2) * COL_STEP, cz = Math.floor(z / CS) + (j - 2) * COL_STEP;
    const {blocks: out, surf} = terrain.generateColumn(cx, cz), colH = out.length / (CS * CS);
    for (let lx = 0; lx < CS; lx += 3) for (let lz = 0; lz < CS; lz += 3) {
      if (terrain.seasonAt(cx * CS + lx, cz * CS + lz) !== season) continue;
      // the highest non-air cell of the column: snow layers and plants sit above the ground surface
      let top = 0;
      for (let y = colH - 1; y > 0; y--) { const id = out[colIndex(lx, y, lz)]; if (id) { top = id; break; } }
      tops++; if (SNOWY.has(top) || SNOWY.has(out[colIndex(lx, surf[lz * CS + lx], lz)])) snowyTops++;
      if (AUTUMN_LEAVES.has(top)) autumn++; else if (GREEN_LEAVES.has(top)) green++;
    }
  }
  const share = snowyTops / Math.max(1, tops);
  const ms = (performance.now() - t0) / (SIDE * SIDE);
  if (season === "winter") check("winter: snow covers most of the land", share > 0.4, `${(share * 100).toFixed(0)}% of ${tops} tops; ${ms.toFixed(0)} ms per column`);
  else check(`${season}: no snow`, snowyTops === 0, `${snowyTops} of ${tops} tops; ${ms.toFixed(0)} ms per column`);
  if (season === "fall") check("fall: most broadleaf crowns have turned", autumn > green, `${autumn} autumn tops, ${green} green`);
  if (season === "summer" || season === "spring") check(`${season}: no autumn leaves`, autumn === 0, `${autumn} autumn tops, ${green} green`);
}

// regions: every finite point has a region; a point that is not finite is a caller bug and fails loudly with its coordinates (it was a null dereference
// inside the terrain worker: "Cannot read properties of null (reading 'radius')" in megaAt)
{
  const FAR = [0, 1e5, -1e5, 2 ** 31, 1e15, -1e20, 1e300], NOT_FINITE = [NaN, Infinity, -Infinity, undefined];
  const missing = FAR.flatMap(x => FAR.filter(z => !terrain.regionAt(x, z)?.region?.radius).map(z => [x, z]));
  check("regions: every finite point, however far, has a region with a radius", missing.length === 0, JSON.stringify(missing.slice(0, 3)));
  for (const bad of NOT_FINITE) for (const [x, z] of [[bad, 7], [7, bad]]) {
    let message = "";
    try { terrain.regionAt(x, z); } catch (e) { message = e instanceof RangeError ? e.message : `not a RangeError: ${e.message}`; }
    check(`regions: regionAt(${x}, ${z}) throws a RangeError that names the point`, message.includes("not finite") && message.includes(`x=${x}`) && message.includes(`z=${z}`), message);
  }
}

console.log(failed ? `${failed} checks FAILED` : "all passed");
process.exit(failed ? 1 : 0);
