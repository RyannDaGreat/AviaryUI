// Checks of the music code that need no browser: the priority list, the scene helpers, the arranger, and every arrangement of every theme.
// Usage: node apps/voxel/tests/music.mjs   (exit code 1 when a check fails)
import {decide, RULES, SKY_ABOVE, REGION_THEME} from "../src/game/music/rules.js";
import {latch, biomeFlags, GROUPS, THRESHOLDS} from "../src/game/music/counts.js";
import {arrange, rows, mapPitch, foldPitch, MODE_MAPS, median, octaveToward, thin, beatSeconds, autoGrid, tensionLine, percLine, seeded} from "../src/game/music/arranger.js";
import {THEMES, THEME_IDS, usedPieces, arr} from "../src/game/music/themes.js";
import {VOICE_NAMES} from "../src/game/music/voices.js";
import {LOADERS} from "../src/game/music/scores/index.js";
import {STINGERS, degreeNote} from "../src/game/music/stingers.js";
import {buildEvents, buildPerformance, fadeCurve, between, FREQUENCY} from "../src/game/music/engine.js";
import {estimateKey} from "../src/game/music/tools/midi.mjs";
import {fadeExtremes} from "../src/game/music/dev/measure.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- the priority list ----------
const quiet = {musicBox: null, boss: false, fireworks: false, rain: 0, outdoors: 1, age: null, y: 40, land: 39, above: 1, underground: false, deep: false, night: false, is: {}, region: "meadow", danger: 0};
const scene = over => ({...quiet, ...over, is: {...quiet.is, ...(over.is ?? {})}});
const CASES = [
  ["plain surface falls to the region", scene({region: "forest"}), "forest", "region"],
  ["unknown region falls to meadow", scene({region: "nothing"}), "meadow", "region"],
  ["trees", scene({is: {leaf: true}}), "forest", "forest"],
  ["snow beats trees", scene({is: {leaf: true, snow: true}}), "snow", "snow"],
  ["sand", scene({is: {sand: true}}), "desert", "desert"],
  ["beach: sea beats sand", scene({is: {sand: true, sea: true}}), "ocean", "ocean"],
  ["mud", scene({is: {mud: true}}), "swamp", "swamp"],
  ["crystals beat snow", scene({is: {crystal: true, snow: true}}), "crystal", "crystal"],
  ["mushrooms beat crystals", scene({is: {crystal: true, shroom: true}}), "mushroom", "mushroom"],
  ["castle outdoors", scene({is: {castle: true}}), "castle", "castle"],
  ["castle underground is the dungeon", scene({is: {castle: true}, underground: true}), "dungeon", "dungeon"],
  ["glass city", scene({is: {glassCity: true}}), "glassCity", "glass-city"],
  ["town beats glass city", scene({is: {glassCity: true, town: true}}), "town", "town"],
  ["cave", scene({underground: true}), "cave", "cave"],
  ["deep cave", scene({underground: true, deep: true}), "deep", "deep"],
  ["crystal cave beats the plain cave", scene({underground: true, is: {crystal: true}}), "crystal", "crystal"],
  ["snow cave is snow", scene({underground: true, is: {snow: true}}), "snow", "snow"],
  ["lava underground is the underworld", scene({underground: true, is: {lava: true}}), "underworld", "underworld"],
  ["high over the ground is sky", scene({y: 90, land: 50, above: SKY_ABOVE + 20}), "sky", "sky"],
  ["standing on a high hill is not sky", scene({y: 95, land: 94, above: 1}), "meadow", "region"],
  ["sky beats biomes", scene({above: SKY_ABOVE, is: {snow: true}}), "sky", "sky"],
  ["rain outdoors is storm (gentle half)", scene({rain: 0.4}), "storm", "storm"],
  ["rain under a roof is not a storm", scene({rain: 0.4, outdoors: 0.1}), "meadow", "region"],
  ["rain in a cave is not a storm", scene({rain: 0.9, outdoors: 0, underground: true}), "cave", "cave"],
  ["bare rock high is mountain", scene({is: {rock: true}, y: 80, land: 79}), "mountain", "mountain"],
  ["bare rock in low land is not mountain", scene({is: {rock: true}, y: 50, land: 49}), "meadow", "region"],
  ["an Age", scene({age: "gloam", is: {snow: true}}), "age", "age"],
  ["fireworks beat an Age", scene({fireworks: true, age: "gloam"}), "fireworks", "fireworks"],
  ["boss beats fireworks", scene({boss: true, fireworks: true}), "boss", "boss"],
  ["music box beats the boss", scene({musicBox: "snow", boss: true}), "snow", "music-box"],
];
for (const [name, s, theme, rule] of CASES) {
  const d = decide(s);
  check(`rule: ${name}`, d.theme === theme && d.rule === rule, `-> ${d.rule}/${d.theme}`);
}
check("storm half follows the rain level", decide(scene({rain: 0.4})).variant === "day" && decide(scene({rain: 0.9})).variant === "night");
check("variant follows the clock", decide(scene({night: true})).variant === "night" && decide(scene({})).variant === "day");
check("every rule names a theme that exists", RULES.every(r => !r.theme || true) && Object.values(REGION_THEME).every(t => THEMES[t]));
check("the last rule always matches", RULES[RULES.length - 1].when({}) === true);
check("rule ids are unique", new Set(RULES.map(r => r.id)).size === RULES.length);
for (const rule of RULES) {
  const result = rule.theme(scene({musicBox: "snow", region: "meadow", nook: "nookWater", fair: "castle"}));
  check(`rule ${rule.id} gives a known theme`, !!THEMES[result], result);
}

// ---------- scene helpers ----------
check("latch on", latch(false, 100, [90, 60]) === true);
check("latch holds in the band", latch(true, 70, [90, 60]) === true && latch(false, 70, [90, 60]) === false);
check("latch off", latch(true, 50, [90, 60]) === false);
check("biome flags: snow", biomeFlags({snow: 500}, {}).snow === true);
check("biome flags: a little snow is not snow", biomeFlags({snow: 100}, {}).snow === false);
check("biome flags: sea from water", biomeFlags({water: 300}, {}).sea === true);
check("biome flags: coast with some water", biomeFlags({water: 100, coast: 10}, {}).sea === true);
check("every threshold group is a known group", Object.keys(THRESHOLDS).every(g => GROUPS.includes(g)));

// ---------- arranger helpers ----------
check("rows", eq(rows([1, 2, 3, 4, 5, 6], 3), [[1, 2, 3], [4, 5, 6]]));
check("mapPitch lydian", mapPitch(65, {tonic: 0, map: MODE_MAPS["major>lydian"], shift: 0}) === 66);
check("mapPitch shift", mapPitch(60, {tonic: 0, map: null, shift: 2}) === 62);
check("foldPitch", foldPitch(20) === 32 && foldPitch(120) === 96 && foldPitch(60) === 60);
check("median", median([60, 72, 64]) === 64);
check("octaveToward", octaveToward([48, 52, 55], 72) === 24 && octaveToward([70, 74], 72) === 0);
check("thin keeps the grid", eq(thin([{t: 0, midi: 60, dur: 0.5}, {t: 0.5, midi: 62, dur: 0.5}, {t: 1, midi: 64, dur: 1}], {grid: 1, keep: 2, cap: 4}).map(n => n.midi), [60, 64]));
check("beatSeconds constant", beatSeconds(4, 60, 0, 100) === 4 && beatSeconds(100, 60, 1, 100) < 100);
check("autoGrid", autoGrid(100, 100, 60) === 0 && autoGrid(300, 100, 72) === 0.5 && autoGrid(400, 100, 100) === 1);
check("tension line has two heartbeats in two bars", tensionLine({tonic: 2, beats: 8, beatsPerBar: 4}, {}).filter(e => e.voice === "thump").length === 4);
check("perc line", percLine({tonic: 0, beats: 8, beatsPerBar: 4}, {thump: true}).length === 4);
check("seeded is repeatable", seeded(5)() === seeded(5)());
check("estimateKey", estimateKey([{midi: 60, dur: 2}, {midi: 64, dur: 1}, {midi: 67, dur: 1}]).name === "C major");
check("degreeNote", degreeNote(0, "major", 0) === 72 && degreeNote(0, "major", 2) === 76 && degreeNote(9, "minor", 7) === 81);
check("fadeCurve ends", fadeCurve(0, 1, 3)[0] === 0 && Math.abs(fadeCurve(0, 1, 3)[2] - 1) < 1e-6);
check("equal power: a^2 + b^2 = 1 in the middle", (() => { const c = fadeCurve(1, 0, 65), d = fadeCurve(0, 1, 65); return Math.abs(c[32] ** 2 + d[32] ** 2 - 1) < 0.01; })());
check("between", between([2, 6], 0.5) === 4);
check("fadeExtremes", fadeExtremes([-20, -20, -20, -23, -20, -20, -20], 2, 4, 2).dip === 3);
check("frequency presets are ordered", FREQUENCY.always.gap[1] < FREQUENCY.sometimes.gap[0] && FREQUENCY.sometimes.gap[1] < FREQUENCY.rarely.gap[1] && FREQUENCY.sometimes.first[1] < FREQUENCY.rarely.first[1]);
check("arr merges a stem override", arr(37, 54, "warm", {lead: {voice: "bell"}}).lead.voice === "bell");
check("arr can remove the colour stem", arr(37, 54, "warm", {color: null}).color === null);

// ---------- themes ----------
check("at least 16 themes", THEME_IDS.length >= 16, `${THEME_IDS.length}`);
check("every theme has a day and a night arrangement (the songs-only themes of places.js have song files instead)", THEME_IDS.every(id => THEMES[id].songsOnly || THEMES[id].day.length && THEMES[id].night.length));
for (const id of usedPieces()) check(`piece ${id} has a loader`, typeof LOADERS[id] === "function");

const KEY_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const report = [];
for (const id of THEME_IDS) for (const set of ["day", "night"]) for (const [index, a] of THEMES[id][set].entries()) {
  const piece = (await LOADERS[a.piece]()).default, built = buildPerformance(piece, a);
  const name = `${id}.${set}.${index} (piece ${a.piece})`;
  const voices = [a.lead?.voice, a.bass?.voice, a.pad?.voice, a.color?.voice].filter(Boolean);
  const times = built.events.map(e => e.t);
  const sorted = times.every((t, i) => i === 0 || t >= times[i - 1]);
  const finite = built.events.every(e => Number.isFinite(e.t) && Number.isFinite(e.dur) && e.dur > 0 && (Array.isArray(e.midi) ? e.midi.every(Number.isFinite) : Number.isFinite(e.midi)) && e.vel > 0 && e.vel < 2);
  const pitched = built.events.filter(e => e.stem !== "perc" && e.voice !== "shaker" && e.voice !== "thump").flatMap(e => [].concat(e.midi));
  const lo = Math.min(...pitched), hi = Math.max(...pitched);
  const rate = (a.score ? piece.notes.rh.length / 3 : arrange(piece, a).stems.lead.length) / built.seconds;
  // a scored piece is one whole performance of the music as written, so it may be several minutes (a converted piece is one excerpt of up to 200 s, played twice)
  const longest = a.score ? 600 : 200;
  check(`arrangement ${name}`, voices.every(v => VOICE_NAMES.includes(v)) && sorted && finite && lo >= 24 && hi <= 108 && built.seconds > 25 && built.seconds < longest && built.end < 2 * longest,
    `${KEY_NAMES[built.key.tonic]} ${built.key.mode}, ${a.score ? "score" : `${a.bpm} bpm`}, ${built.seconds.toFixed(0)} s per pass, lead ${rate.toFixed(1)}/s, notes ${lo}-${hi}, ${built.events.length} events, performance ${built.end.toFixed(0)} s`);
  report.push({theme: id, set, index, piece: a.piece, key: `${KEY_NAMES[built.key.tonic]} ${built.key.mode}`, bpm: a.bpm, passSeconds: Math.round(built.seconds), performanceSeconds: Math.round(built.end), leadPerSecond: Number(rate.toFixed(2)), lo, hi, voices: voices.join("+")});
}
import {writeFileSync, mkdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
const REPORT_DIR = fileURLToPath(new URL("../../../agents/.scratchpad/voxel2/music/", import.meta.url));
mkdirSync(REPORT_DIR, {recursive: true});
writeFileSync(`${REPORT_DIR}arrangements.json`, JSON.stringify(report, null, 1));

check("stingers use known voices", Object.values(STINGERS).every(s => VOICE_NAMES.includes(s.voice) && (!s.color || VOICE_NAMES.includes(s.color))));

console.log(failed ? `${failed} checks FAILED` : "all checks passed");
process.exit(failed ? 1 : 0);
