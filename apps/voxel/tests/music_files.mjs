// Checks of the song files (audio-file music made with Penguin Beats) that need no browser: every sidecar parses and points at an
// existing file, every theme and pool still resolves, the pool rules (exclusive, worlds), and the engine playing a song file with
// stub audio (start when buffered, fade, loop wish, pause with the context, end, dispose, errors).
// Usage: node apps/voxel/tests/music_files.mjs   (exit code 1 when a check fails)
import {readdirSync, readFileSync, existsSync, statSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {THEMES, THEME_IDS} from "../src/game/music/themes.js";
import {parseSidecar, songKey, songArrangement, mergePool, songsFor, creditLine, AUDIO_DIR, FILE_PREFIX} from "../src/game/music/songs.js";
import {MusicEngine, FADE, wishKey} from "../src/game/music/engine.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SONGS_DIR = join(ROOT, "src/game/music/songs"), PUBLIC_DIR = join(ROOT, "public", AUDIO_DIR);
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const throws = (fn, text) => { try { fn(); } catch (e) { return e.message.includes(text); } return false; };

// ---------- the sidecars on disk ----------
const folders = existsSync(SONGS_DIR) ? readdirSync(SONGS_DIR, {withFileTypes: true}).filter(d => d.isDirectory()) : [];
const paths = folders.flatMap(d => readdirSync(join(SONGS_DIR, d.name)).filter(f => f.endsWith(".json")).map(f => join(SONGS_DIR, d.name, f)));
const songs = paths.map(p => parseSidecar(JSON.parse(readFileSync(p, "utf8")), p, THEME_IDS)); // a bad sidecar throws, naming the file
check("every sidecar parses", true, `${songs.length} songs`);
for (const s of songs) {
  const file = join(PUBLIC_DIR, s.file);
  check(`${s.key}: the audio file exists`, existsSync(file), s.file);
  if (!existsSync(file)) continue;
  const bytes = statSync(file).size;
  const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], {encoding: "utf8"}));
  check(`${s.key}: ${seconds.toFixed(1)} s, ${(bytes / 1024).toFixed(0)} kB, loop points inside the file`, seconds > 0 && (s.loop.end ?? seconds) <= seconds + 0.01 && s.loop.start < seconds);
}
check("no two sidecars share a file", new Set(songs.map(s => s.file)).size === songs.length);
const orphans = folders.flatMap(d => existsSync(join(PUBLIC_DIR, d.name)) ? readdirSync(join(PUBLIC_DIR, d.name)).filter(f => f.endsWith(".opus") && !songs.some(s => s.file === `${d.name}/${f}`)) : []);
check("every opus file has a sidecar (else it is never played)", orphans.length === 0, orphans.join(", "));

// ---------- the format ----------
const raw = {title: "Morning Fields", theme: "meadow", pool: "day"}, path = "songs/meadow/morning-fields.json";
check("songKey", songKey("./songs/meadow/morning-fields.json") === "meadow/morning-fields");
const parsed = parseSidecar(raw, path, THEME_IDS);
check("defaults: file, loop, gain, world, exclusive", parsed.file === "meadow/morning-fields.opus" && parsed.loop.start === 0 && parsed.loop.end === null && parsed.gain === 1 && parsed.world === null && parsed.exclusive === false);
check("an unknown field is an error naming the file", throws(() => parseSidecar({...raw, gian: 1}, path, THEME_IDS), `${path}: unknown field "gian"`));
check("an unknown theme is an error", throws(() => parseSidecar({...raw, theme: "nope"}, path, THEME_IDS), "not a theme id"));
check("a theme that differs from the folder is an error", throws(() => parseSidecar({...raw, theme: "forest"}, path, THEME_IDS), "does not match the folder"));
check("a bad pool is an error", throws(() => parseSidecar({...raw, pool: "dusk"}, path, THEME_IDS), "pool must be"));
check("a backwards loop is an error", throws(() => parseSidecar({...raw, loop: {start: 5, end: 2}}, path, THEME_IDS), "loop"));
check("a zero gain is an error", throws(() => parseSidecar({...raw, gain: 0}, path, THEME_IDS), "gain"));
check("credit line", creditLine(parsed, "Meadow") === "Morning Fields (Meadow): original, made with Penguin Beats.");

// ---------- the pools ----------
const fake = (theme, pool, name, over = {}) => parseSidecar({title: name, theme, pool, ...over}, `songs/${theme}/${name}.json`, THEME_IDS);
const a = fake("meadow", "day", "a"), b = fake("meadow", "day", "b", {exclusive: true, gain: 1.5}), n = fake("meadow", "night", "n"), m = fake("age", "night", "m", {world: "moon"});
check("songs join the pool after the generated ones", mergePool(THEMES.meadow.day, songsFor([a], "meadow", "day")).map(x => x.piece).join() === [...THEMES.meadow.day.map(x => x.piece), `${FILE_PREFIX}meadow/a`].join());
check("an exclusive song drops the generated pieces but keeps the score", mergePool(THEMES.meadow.night, [{...n, exclusive: true}]).map(x => x.piece).join() === `clair,${FILE_PREFIX}meadow/n`);
check("the song arrangement carries url, loop, trim and world", (x => x.file.url === `${AUDIO_DIR}meadow/b.opus` && x.trim === 1.5 && x.world === null)(songArrangement(b)));
const pickAll = (engine, theme, set, world = null) => { const seen = new Set(); for (let i = 0; i < 50; i++) { engine.last = {}; engine.rand = () => i / 50; seen.add(engine.pickArrangement(theme, set, true, world).arrangement.piece); } return [...seen]; };
check("without songs every theme and pool resolves to its own pieces", THEME_IDS.filter(id => !THEMES[id].songsOnly).every(id => ["day", "night"].every(set => pickAll(new MusicEngine({}), id, set).length > 0)));
check("with songs the pool holds both", pickAll(new MusicEngine({}, {songs: [a]}), "meadow", "day").includes(`${FILE_PREFIX}meadow/a`) && pickAll(new MusicEngine({}, {songs: [a]}), "meadow", "day").includes(THEMES.meadow.day[0].piece));
check("an exclusive song plays alone in its pool", pickAll(new MusicEngine({}, {songs: [b]}), "meadow", "day").join() === `${FILE_PREFIX}meadow/b`);
check("the other pool is untouched", pickAll(new MusicEngine({}, {songs: [b]}), "meadow", "night").join() === pickAll(new MusicEngine({}), "meadow", "night").join());
check("a moon song joins the moon's own pool (Clair de Lune there); elsewhere the pool is as before", pickAll(new MusicEngine({}, {songs: [m]}), "age", "night", "moon").sort().join() === `clair,${FILE_PREFIX}age/m` && pickAll(new MusicEngine({}, {songs: [m]}), "age", "night").join() === pickAll(new MusicEngine({}), "age", "night").join());
check("calibration keys of generated pieces do not move when a song joins", new MusicEngine({}, {songs: [a], rand: () => 0}).pickArrangement("meadow", "day", true).calibration === 0);
const songless = THEME_IDS.filter(id => THEMES[id].songsOnly && !songs.some(s => s.theme === id));
check("every songs-only theme (places.js) has a song: a theme without one would have nothing to play", songless.length === 0, songless.join(", "));
check("a songs-only theme plays the same song set whatever the variant", THEME_IDS.filter(id => THEMES[id].songsOnly && songs.some(s => s.theme === id)).every(id =>
  pickAll(new MusicEngine({}, {songs}), id, "day").join() === pickAll(new MusicEngine({}, {songs}), id, "night").join()));
check("the songs on disk resolve in their theme and pool", songs.every(s => pickAll(new MusicEngine({}, {songs}), s.theme, s.pool, s.world).includes(`${FILE_PREFIX}${s.key}`)));

// ---------- the engine plays a song file (stub audio) ----------
const param = () => ({value: 0, cancelScheduledValues() {}, setValueAtTime() {}, setValueCurveAtTime() {}, setTargetAtTime() {}});
const node = () => ({gain: param(), connect() {}, disconnect() { this.cut = true; }});
let clock = 0;
const audio = {running: true, internals: {ctx: {createGain: node}, now: () => clock, kit: {}, bus: {music: node(), musicWet: node(), echoIn: node()}}};
class StubFile {
  constructor(file) { Object.assign(this, {url: file.url, duration: 100, error: null, out: node(), ready: () => this.buffered, buffered: false, played: 0, disposed: false, over: false, ticks: []}); }
  play() { this.played++; }
  setRate(rate) { this.rate = rate; }
  finished() { return this.over; }
  tick(running, loop) { this.ticks.push([running, loop]); }
  dispose() { this.disposed = true; }
}
const opened = [];
const engine = new MusicEngine(audio, {songs: [b], openFile: file => { const f = new StubFile(file); opened.push(f); return f; }, rand: () => 0});
engine.setFrequency("always");
const step = (seconds, dt = 0.5) => { for (let s = 0; s < seconds; s += dt) { clock += dt; engine.update(dt); } };
engine.setWish({theme: "meadow", variant: "day", explicit: true});
step(10);
check("nothing starts before the file is buffered, and only one file is opened while waiting", !engine.current && opened.length === 1, `opened ${opened.length}`);
opened[0].buffered = true;
step(1);
check("it starts once buffered, and plays the element once", engine.current?.piece === `${FILE_PREFIX}meadow/b` && opened[0].played === 1);
check("its trim is the sidecar gain, it has no stems, and its length is the file's", engine.current.trim === 1.5 && Object.keys(engine.current.stems).length === 0 && engine.stats().length === 100 / opened[0].rate);
check("a performance does not end by the audio clock", (step(150), engine.current?.file === opened[0] && !opened[0].disposed));
audio.running = false; step(1);
check("a suspended context is passed to the song (it pauses)", opened[0].ticks.at(-1)[0] === false);
audio.running = true; step(1);
check("a running context is passed to the song (it resumes)", opened[0].ticks.at(-1)[0] === true);
engine.setWish({theme: "meadow", variant: "day", explicit: true, loop: true}); step(1);
check("the loop wish reaches the song", opened[0].ticks.at(-1)[1] === true);
engine.setWish({theme: "meadow", variant: "day", explicit: true, loop: false}); step(1);
check("and is taken away again", opened[0].ticks.at(-1)[1] === false);
opened[0].over = true; step(1);
check("a song that played to its end is released and the next one starts after the gap", !engine.current && engine.fading.includes(engine.fading.find(p => p.file === opened[0])));
step(10);
check("the next performance opens a new file (the same song again: the pool has one)", opened.length === 2 && !engine.current);
opened[1].buffered = true; step(1);
check("and plays it once it is buffered", engine.current?.file === opened[1]);
check("the finished song is disposed after its ring-out", opened[0].disposed);
engine.setWish({theme: "cave", variant: "day", explicit: true, urgent: true}); step(20);
check("a theme change fades the song out and frees it", opened[1].disposed && engine.current?.theme !== "meadow");
engine.setWish({theme: "meadow", variant: "day", explicit: true, urgent: true}); step(1.5);
const waiting = opened.at(-1);
engine.setWish({theme: "forest", variant: "day", explicit: true, urgent: true}); step(1);
check("a song still loading is freed when the wish moves to another theme", waiting.disposed && engine.pending === null);
// a wish that picks a song file opens it when the wish is made, before the dwell and the gap, so it is buffered when due
const warmed = [];
const warmEngine = new MusicEngine(audio, {songs: [b], openFile: file => { const f = new StubFile(file); warmed.push(f); return f; }, rand: () => 0});
warmEngine.setWish({theme: "meadow", variant: "day", explicit: true});
clock += 0.5; warmEngine.update(0.5);
check("a wish that picks a song file opens it at once (before the dwell and the gap), and plays nothing yet", warmed.length === 1 && !warmEngine.current && warmEngine.pending?.file === warmed[0]);
clock += 0.5; warmEngine.update(0.5);
check("the same wish keeps the one file", warmed.length === 1);
warmEngine.setWish({theme: "forest", variant: "day", explicit: true});
clock += 0.5; warmEngine.update(0.5);
check("a wish that moves on frees the file it opened", warmed[0].disposed && warmEngine.pending === null);
check("wishKey names theme, variant, explicit and world", wishKey("meadow", "day", true, null) === "meadow.day.true.null");
const broken = new MusicEngine(audio, {songs: [b], openFile: file => { const f = new StubFile(file); f.buffered = true; opened.push(f); return f; }, rand: () => 0});
broken.setFrequency("always"); broken.setWish({theme: "meadow", variant: "day", explicit: true}); step(0);
let thrown = null;
try { for (let i = 0; i < 20; i++) { clock += 0.5; broken.update(0.5); if (broken.current?.file) broken.current.file.error = new Error("music: boom"); } } catch (e) { thrown = e; }
check("a song file error is thrown, not swallowed", thrown?.message === "music: boom");

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
