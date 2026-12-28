// The season clock (seasons.js "the season clock", seasonclock.js), without a browser: the year phase, which regions follow it, cold and snow melt,
// crop speed, the leaf look, the layer info flags for deciduous leaves, the weather site and the settings.
// Run: node tests/seasons_clock.mjs     Exit code 1 when a check fails.
import {BIOME} from "../src/game/biomes.js";
import {blocks, ID, TILES, FACE_TILE} from "../src/game/blocks.js";
import {YEAR_DAYS, START_PHASE, YEAR_SEASONS, CLOCK_SETTINGS, yearPhase, clockSeason, followsClock, seasonNow, coldNow, cropSpeed, seasonBlend, leafLook, thaws, NEUTRAL_LOOK} from "../src/game/seasons.js";
import {siteOf} from "../src/game/weather/model.js";
import {buildLayerInfo, deciduousOf, SEASON_ROW, INFO_ROWS} from "../src/game/shaders/layers.js";
import {DEFAULT_SETTINGS} from "../src/game/settings.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

/* ---------- the year ---------- */
check("a new world starts on the first morning of summer", yearPhase(0, 0) === START_PHASE && clockSeason(yearPhase(0, 0)) === "summer");
check("a year is YEAR_DAYS days: the same phase a year later", near(yearPhase(3, 0.4), yearPhase(3 + YEAR_DAYS, 0.4)));
check("the year phase stays in 0..1 over 10 years of days", Array.from({length: 10 * YEAR_DAYS * 4}, (_, i) => yearPhase(Math.floor(i / 4), (i % 4) / 4)).every(p => p >= 0 && p < 1));
check("the phase grows through the day", yearPhase(2, 0.5) > yearPhase(2, 0.1));
const seen = new Set(); for (let d = 0; d < YEAR_DAYS; d++) seen.add(clockSeason(yearPhase(d, 0)));
check("one year goes through all four seasons", seen.size === 4, [...seen].join());
const order = []; for (let d = 0; d < YEAR_DAYS; d++) { const s = clockSeason(yearPhase(d, 0)); if (order.at(-1) !== s) order.push(s); }
check("they come in order: summer, fall, winter, spring (a year from the start of summer)", order.join() === "summer,fall,winter,spring", order.join());
check("frozen clock: each season keeps its middle, whatever the day", YEAR_SEASONS.every(s => clockSeason(yearPhase(7, 0.9, s)) === s && yearPhase(7, 0.9, s) === yearPhase(900, 0.1, s)));
let threw = false; try { yearPhase(0, 0, "monsoon"); } catch (e) { threw = /monsoon/.test(e.message); }
check("an unknown clock setting throws and names itself", threw);
check("the settings list is turn plus the four seasons, and the default turns", CLOCK_SETTINGS.join() === "turn,spring,summer,fall,winter" && DEFAULT_SETTINGS.seasonClock === "turn");
check("the year length is a named constant above 0", Number.isFinite(YEAR_DAYS) && YEAR_DAYS > 0);

/* ---------- who follows ---------- */
check("summer, spring and fall regions follow the clock; winter and desert do not; no season has no clock", ["summer", "spring", "fall"].every(followsClock) && !followsClock("winter") && !followsClock("desert") && !followsClock(undefined));
check("a following region has the clock's season, another keeps its own", seasonNow("summer", 0.8) === "winter" && seasonNow("winter", 0.3) === "winter" && seasonNow("desert", 0.8) === "desert" && seasonNow(undefined, 0.8) === undefined);

/* ---------- snow, melt, cold ---------- */
check("a clock winter makes lowland cold in a following region", coldNow(BIOME.FLATS, 40, "summer", 0.88) > 0 && coldNow(BIOME.WOODS, 40, "spring", 0.88) > 0);
check("the other seasons keep the lowland warm", [0.1, 0.4, 0.6].every(p => coldNow(BIOME.FLATS, 40, "summer", p) === 0));
check("hot biomes and desert regions stay warm in a clock winter", coldNow(BIOME.DUNES, 40, "summer", 0.88) === 0 && coldNow(BIOME.FLATS, 40, "desert", 0.88) === 0);
check("frost stays cold all year, in any region", [0.1, 0.4, 0.6, 0.88].every(p => coldNow(BIOME.FROST, 40, "summer", p) === 1));
check("peaks above the alpine line stay snowy in summer, low peaks only in a clock winter", coldNow(BIOME.PEAKS, 200, "summer", 0.4) === 1 && coldNow(BIOME.PEAKS, 100, "summer", 0.4) === 0 && coldNow(BIOME.PEAKS, 100, "summer", 0.88) === 1);
check("a winter region's cold does not depend on the clock", [0.1, 0.4, 0.88].every(p => coldNow(BIOME.NEEDLE, 40, "winter", p) === coldNow(BIOME.NEEDLE, 40, "winter", 0.88)));
check("snow melts in spring and summer of a following region only", thaws("summer", 0.15) && thaws("summer", 0.4) && !thaws("summer", 0.6) && !thaws("summer", 0.88) && !thaws("winter", 0.15) && !thaws("desert", 0.4));
check("no melt where it is still cold: peaks above the alpine line in summer", thaws("summer", 0.4) && coldNow(BIOME.PEAKS, 200, "summer", 0.4) > 0);

/* ---------- weather site ---------- */
const flats = {biome: BIOME.FLATS, humid: 0, season: "summer"};
check("siteOf without a phase is the region's own season", siteOf(flats, 40).cold === 0);
check("siteOf with a clock winter is cold and with a clock summer is not", siteOf(flats, 40, 0.88).cold > 0 && siteOf(flats, 40, 0.4).cold === 0);
check("siteOf in spring is wetter than in summer (seasonHumid follows the clock)", siteOf(flats, 40, 0.15).humid > siteOf(flats, 40, 0.4).humid);
check("siteOf in a world without seasons ignores the clock", siteOf({biome: BIOME.FLATS, humid: 0}, 40, 0.88).cold === 0);

/* ---------- crops ---------- */
check("crops: summer 1, spring faster, fall and winter slower, never stopped", cropSpeed("summer", 0.375) === 1 && cropSpeed("summer", 0.125) > 1 && cropSpeed("summer", 0.625) < 1 && cropSpeed("summer", 0.875) < cropSpeed("summer", 0.625) && cropSpeed("summer", 0.875) > 0);
check("crops in a winter or desert region grow at the usual speed", cropSpeed("winter", 0.875) === 1 && cropSpeed("desert", 0.875) === 1);
check("seasonBlend: the middle of a season is its value, the turn is the mean", seasonBlend([0, 10, 20, 30], 0.375) === 10 && near(seasonBlend([0, 10, 20, 30], 0.5), 15) && near(seasonBlend([0, 10, 20, 30], 0), 15));
check("seasonBlend is continuous across the year's end", near(seasonBlend([0, 10, 20, 30], 0.9999), seasonBlend([0, 10, 20, 30], 0), 0.05));

/* ---------- leaf look ---------- */
const look = phase => Array.from(leafLook(new Float32Array(4), phase));
check("summer leaves are as they are", look(0.375).every((v, i) => near(v, NEUTRAL_LOOK[i], 1e-6)));
check("fall leaves lose green and blue: orange, a few have fallen", look(0.625)[0] > 1.5 && look(0.625)[2] < 0.5 && look(0.625)[3] > 0);
check("winter crowns are thin; spring has none fallen and a lime cast", look(0.875)[3] > look(0.625)[3] && look(0.125)[3] === 0 && look(0.125)[1] > look(0.125)[2]);
check("the leaf look is smooth: neighbouring phases differ little", Array.from({length: 400}, (_, i) => i / 400).every(p => look(p).every((v, k) => Math.abs(v - look(p + 0.0025)[k]) < 0.1)));
const scratch = new Float32Array(4); check("leafLook writes and returns the scratch array (no allocation)", leafLook(scratch, 0.5) === scratch);

/* ---------- layer info: which leaves turn ---------- */
const keys = Object.fromEntries(blocks.map((b, id) => [b.key, id]));
check("oak, cloud and blossom leaves are deciduous", ["oak_leaves", "cloud_leaves", "blossom_leaves", "oak_leaves_lime"].every(k => deciduousOf(blocks[keys[k]])));
check("pine, bog, cypress, palm and kelp leaves stay as they are", ["pine_leaves", "bog_leaves", "cypress_leaves", "palm_leaves", "lt_kelp_frond", "redwood_leaves"].every(k => !deciduousOf(blocks[keys[k]])));
check("blocks that are not leaves are never deciduous", !deciduousOf(blocks[ID.stone]) && !deciduousOf(blocks[ID.oak_log]));
const info = buildLayerInfo();
const flagged = layer => info[(SEASON_ROW * TILES.length + layer) * 4];
check("the layer info has the season row after the first row", info.length === TILES.length * 4 * INFO_ROWS && SEASON_ROW === 1);
check("the oak leaf tile is flagged, the pine leaf, stone and log tiles are not",
  [0, 1, 2, 3, 4, 5].every(f => flagged(FACE_TILE[ID.oak_leaves * 6 + f]) === 255) && [ID.pine_leaves, ID.stone, ID.oak_log].every(id => [0, 1, 2, 3, 4, 5].every(f => flagged(FACE_TILE[id * 6 + f]) === 0)));
check("the first row is what it was: the oak leaf still sways (R > 0, G = 0)", info[FACE_TILE[ID.oak_leaves * 6] * 4] > 0 && info[FACE_TILE[ID.oak_leaves * 6] * 4 + 1] === 0);
check("no tile other than deciduous leaves is flagged", (() => { let bad = 0; for (let t = 0; t < TILES.length; t++) if (flagged(t) && !blocks.some((b, id) => deciduousOf(b) && [0, 1, 2, 3, 4, 5].some(f => FACE_TILE[id * 6 + f] === t))) bad++; return bad === 0; })());

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
