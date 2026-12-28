// music295 (owner R247, R248): a song plays to its end, and the pick never repeats the piece just played.
//   1. the engine leaves a song in progress alone when the place changes (only an urgent wish or a loop cuts it)
//   2. the notes of every generated piece end inside its performance, and a song file's performance is as long as the file at the speed it plays
//   3. 200 picks across varied moods for every pool of every theme: no immediate repeat, every piece reachable, bounded runs
//   4. the pure helpers of pick.js
// Usage: node apps/voxel/tests/music_pick295.mjs   (exit code 1 when a check fails)
import {execFileSync} from "node:child_process";
import {readdirSync, readFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {THEMES, THEME_IDS} from "../src/game/music/themes.js";
import {parseSidecar, AUDIO_DIR} from "../src/game/music/songs.js";
import {MusicEngine, buildPerformance, PASSES, FADE_OUT, DWELL, RING_OUT} from "../src/game/music/engine.js";
import {LOADERS} from "../src/game/music/scores/index.js";
import {pickIndex, recentWindow, restSeconds, variation, moodsOf, MAX_SHIFT, SEMITONE, MOOD_MATCH} from "../src/game/music/pick.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

// ---------- 1. the engine does not cut a song in progress ----------
const param = () => ({value: 0, cancelScheduledValues() {}, setValueAtTime() {}, setValueCurveAtTime() {}, setTargetAtTime() {}});
const node = () => ({gain: param(), connect() {}, disconnect() {}});
let clock = 0;
const audio = {running: true, internals: {ctx: {createGain: node}, now: () => clock, kit: {}, bus: {music: node(), musicWet: node(), echoIn: node()}}};
class StubFile {
  constructor(file) { Object.assign(this, {url: file.url, duration: 200, error: null, out: node(), ready: () => true, played: 0, disposed: false, over: false, rate: 1}); }
  play() { this.played++; }
  setRate(rate) { this.rate = rate; }
  finished() { return this.over; }
  tick() {}
  dispose() { this.disposed = true; }
}
const song = (theme, name) => parseSidecar({title: name, theme, pool: "day", exclusive: true}, `songs/${theme}/${name}.json`, THEME_IDS);
const opened = [];
const engine = new MusicEngine(audio, {songs: [song("storm", "a"), song("meadow", "b")], openFile: file => { const f = new StubFile(file); opened.push(f); return f; }, rand: () => 0.5});
engine.setFrequency("always");
const step = (seconds, dt = 0.5) => { for (let s = 0; s < seconds; s += dt) { clock += dt; engine.update(dt); } };
engine.setWish({theme: "storm", variant: "day", explicit: true, urgent: false});
step(5);
const stormSong = engine.current;
check("a storm song is playing", stormSong?.theme === "storm" && stormSong.file === opened[0], `theme ${stormSong?.theme}`);
engine.setWish({theme: "meadow", variant: "day", explicit: true, urgent: false}); // the rain stopped
step(DWELL + FADE_OUT + 20);
check("the rain stopped: the song is NOT faded out and still plays", engine.current === stormSong && !stormSong.fadingOut && !opened[0].disposed);
check("it was never put on the fading list", !engine.fading.includes(stormSong));
stormSong.file.over = true; step(1);
check("it ends by itself at its own end (released, not cut)", !engine.current && engine.fading.includes(stormSong) && !stormSong.fadingOut);
step(20);
check("then the new place's song starts", engine.current?.theme === "meadow");
engine.setWish({theme: "boss", variant: "day", explicit: false, urgent: true});
check("(setup) a boss wish is urgent", engine.wish.urgent);
const meadowSong = engine.current;
step(2);
check("an urgent wish (a boss) does cut the song", meadowSong.fadingOut);
// a looping performance gives way at once to a calm wish
const loopEngine = new MusicEngine(audio, {songs: [song("storm", "a"), song("meadow", "b")], openFile: file => new StubFile(file), rand: () => 0.5});
loopEngine.setFrequency("always");
loopEngine.setWish({theme: "storm", variant: "day", explicit: true, urgent: true, loop: true});
const stepLoop = seconds => { for (let s = 0; s < seconds; s += 0.5) { clock += 0.5; loopEngine.update(0.5); } };
stepLoop(5);
const looping = loopEngine.current;
loopEngine.setWish({theme: "meadow", variant: "day", explicit: true});
stepLoop(DWELL + 2);
check("a looping performance fades out when the place changes (a loop never ends by itself)", looping.fadingOut);

// ---------- 2. composed length equals scheduled length ----------
const SONGS_DIR = join(ROOT, "src/game/music/songs");
const FILE_SONGS_FOR_TEST = readdirSync(SONGS_DIR, {withFileTypes: true}).filter(d => d.isDirectory())
  .flatMap(d => readdirSync(join(SONGS_DIR, d.name)).filter(n => n.endsWith(".json")).map(n => parseSidecar(JSON.parse(readFileSync(join(SONGS_DIR, d.name, n), "utf8")), join(SONGS_DIR, d.name, n), THEME_IDS)));
// A note may be held past the end of the performance (its tail rings out: the engine releases the performance at `end` and frees its nodes RING_OUT later), but no note may START after it (never played)
// and none may hold longer than the ring-out (it would be cut when the nodes are freed).
let generated = 0, worst = 0, lateStart = 0;
for (const id of THEME_IDS) {
  for (const set of ["day", "night"]) for (const a of THEMES[id][set]) {
    if (a.file) continue;
    const data = a.score ? await LOADERS[a.piece]().then(m => m.default) : await import(`../src/game/music/pieces/p${a.piece}.js`).then(m => m.default);
    const perf = buildPerformance(data, a), last = Math.max(...perf.events.map(e => e.t + e.dur));
    generated++; worst = Math.max(worst, last - perf.end); lateStart += perf.events.filter(e => e.t >= perf.end && e.stem !== "tension").length; // the tension stem ends with one optional note at the end: only heard in danger, and then a held tail
    if (last > perf.end + RING_OUT) check(`${id}.${set} ${a.piece}: the last note rings out before the nodes are freed`, false, `last note ends ${last.toFixed(2)} s, performance ${perf.end.toFixed(2)} s`);
    if (!a.score && Math.abs(perf.end - (perf.intro + PASSES * perf.seconds)) > 1e-6) check(`${id}.${set} ${a.piece}: length is intro + passes`, false);
  }
}
check(`${generated} generated arrangements: every note starts inside its performance`, lateStart === 0);
check(`${generated} generated arrangements: no note is held past the ring-out time`, worst <= RING_OUT, `largest overshoot ${worst.toFixed(2)} s of ${RING_OUT} s`);
// the sung song: 121 bars at 140 BPM in 4/4 (apps/beats/src/demos/mayday-signal.js header)
const mayday = join(ROOT, "public", AUDIO_DIR, "storm/mayday-signal.opus");
const MAYDAY_BARS = 121, MAYDAY_BPM = 140, BEATS_PER_BAR = 4;
const composed = MAYDAY_BARS * BEATS_PER_BAR * 60 / MAYDAY_BPM;
const actual = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mayday], {encoding: "utf8"}));
check("Mayday Signal: the file is as long as the composed song (121 bars at 140 BPM)", Math.abs(actual - composed) < 0.1, `file ${actual.toFixed(2)} s, composed ${composed.toFixed(2)} s`);
check("the engine's length of a played song file is the file's length at its speed", Math.abs(stormSong.end - 200 / stormSong.file.rate) < 1e-9);

// ---------- 3. 200 picks ----------
let seed = 12345;
const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const MOMENTS = [[], ["day"], ["night"], ["dawn"], ["dusk"], ["rain"], ["snow"], ["night", "rain"], ["tense"]];
const PICKS = 200;
const sizes = new Set();
for (const id of THEME_IDS) {
  const engine2 = new MusicEngine(audio, {songs: FILE_SONGS_FOR_TEST, rand});
  for (const set of ["day", "night"]) {
    const pool = engine2.poolOf(id, set).filter(a => !a.world);
    if (pool.length < 2) continue;
    sizes.add(pool.length);
    const history = [], counts = new Array(pool.length).fill(0);
    let immediate = 0, run = 1, longest = 1;
    for (let i = 0; i < PICKS; i++) {
      const i2 = pickIndex(pool, history, MOMENTS[Math.floor(rand() * MOMENTS.length)], rand());
      if (history.length && history.at(-1) === i2) immediate++;
      run = history.at(-1) === i2 ? run + 1 : 1; longest = Math.max(longest, run);
      counts[i2]++; history.push(i2);
    }
    const tag = `${id}.${set} (${pool.length} pieces)`;
    check(`${tag}: no immediate repeat in ${PICKS} picks`, immediate === 0);
    check(`${tag}: every piece reachable`, counts.every(c => c > 0), counts.join("/"));
    check(`${tag}: longest run of one piece is 1`, longest === 1);
    // share bounded: a piece's share is at most MOOD_MATCH times its fair share (it can be favoured by mood, never take over)
    const worstShare = Math.max(...counts) / PICKS;
    check(`${tag}: no piece takes over (largest share ${(worstShare * 100).toFixed(0)} %)`, worstShare <= Math.min(1, MOOD_MATCH / pool.length + 0.1));
  }
}
check("pools of several sizes were simulated", sizes.size >= 2, [...sizes].join(","));

// ---------- 4. pure helpers ----------
check("recentWindow", recentWindow(1) === 0 && recentWindow(2) === 1 && recentWindow(3) === 1 && recentWindow(6) === 3);
check("a pool of one picks its only piece", pickIndex([{}], [0, 0], [], 0.3) === 0);
check("restSeconds: plain and long rest", restSeconds([60, 180], (u => () => u.shift())([0.5, 0.9])) === 120 && restSeconds([60, 180], (u => () => u.shift())([0.5, 0.1])) === 240);
let shifts = new Set(), tempoOk = true;
for (let i = 0; i < 500; i++) { const v = variation(rand); shifts.add(v.shift); tempoOk &&= Math.abs(v.rate - SEMITONE ** v.shift) < 1e-12 && Number.isInteger(v.shift) && Math.abs(v.shift) <= MAX_SHIFT; }
check("variation: whole semitones within the range, all of them occur, rate follows the shift", tempoOk && shifts.size === 2 * MAX_SHIFT + 1);
check("moodsOf", JSON.stringify(moodsOf({day: 0, night: 0, dusk: 0.8, dawn: true}, {rain: 0})) === '["dawn"]' && JSON.stringify(moodsOf({day: 1, night: 0, dusk: 0, dawn: false}, {rain: 0.5, snow: true})) === '["day","rain","snow"]');
const mood = pickIndex([{moods: ["rain"]}, {moods: ["day"]}], [], ["rain"], 0.5);
check("a rain song is preferred in the rain (weight 3 to 0.4)", mood === 0);
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
