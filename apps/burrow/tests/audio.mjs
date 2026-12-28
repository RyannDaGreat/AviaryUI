/**
 * Audio test (Node, no Web Audio): a fake AudioContext records every node, so the sound recipes, the music composer, the director and the glue can run here.
 * Run from apps/burrow: `node tests/audio.mjs`. Prints PASS / FAIL lines, exits 1 if any check failed.
 *
 * a) every sfx key the game can emit (scanned from src, plus the data tables) has a recipe; an unknown key is reported once and never silent
 * b) every recipe builds, starts only sources that stop, reaches the output, and stays inside a loudness budget
 * c) spatial gain and pan, the voice limits
 * d) every track validates and composes valid notes in its own scale; compositions are deterministic and vary between passes
 * e) the music director: track choice for fake and real game states, settle rule, crossfade, intensity, stings, no leaked nodes
 * f) the glue (createAudio): graph, settings, events, update, debug; no AudioWorklet and no AudioContext at import time
 * g) the `@example` lines in the audio source files hold (a small doctest runner)
 */
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {generateWorld} from "../src/game/world/gen/index.js";
import {Game} from "../src/game/core/game.js";
import {BIOMES, biomeAt} from "../src/game/world/biomes.js";
import {TILES} from "../src/game/data/tiles.js";
import {PROJECTILES} from "../src/game/data/projectiles.js";
import {CREATURES} from "../src/game/data/creatures.js";
import {BOSSES as BOSS_DATA} from "../src/game/data/bosses.js";
import {TILE, DT} from "../src/game/consts.js";
import {createVoice, play} from "../src/game/audio/synth.js";
import * as synth from "../src/game/audio/synth.js";
import * as theory from "../src/game/audio/theory.js";
import * as sfxMod from "../src/game/audio/sfx.js";
import * as musicMod from "../src/game/audio/music.js";
import * as select from "../src/game/audio/music_select.js";
import * as compose from "../src/game/audio/music_compose.js";
import * as tracks from "../src/game/audio/music_tracks.js";
import * as voices from "../src/game/audio/music_voices.js";
import {createAudio, MUSIC_TRIM} from "../src/game/audio/audio.js";

const {RECIPES, recipeFor, UnknownSfxError, spatial, createSfxPlayer, MAX_VOICES_PER_KEY} = sfxMod;
const {TRACKS, STINGS} = tracks;
const {createMusicDirector, validateTrack, CROSSFADE_SECONDS} = musicMod;
const {pickTrack, readState, areaTrack} = select;
const {planBar} = compose;
const {SCALES} = theory;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "../src");
const AUDIO_DIR = path.join(SRC, "game/audio");
const SEED = 7;
const MAX_RECIPE_SECONDS = 4;  // the longest effect (a boss death rumble) must stay under this
const MAX_RECIPE_GAIN_SUM = 3;  // sum of the layer gains of one recipe; the compressor handles peaks, a typo (gain 30) must not pass
const BARS_CHECKED = 12;  // bars composed per track and intensity
const SETTLE_WAIT = 1;  // seconds a non-urgent track request is repeated before the test expects the switch (director settles after 0.8 s)
const STEP = 0.1;  // seconds the fake clock advances per simulated frame
const MIN_MIDI = 24, MAX_MIDI = 108;  // the sane musical range of any composed note

let failed = 0;
/** Command. Print a check result; count failures. */
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
}

// ---------------------------------------------------------------- fake Web Audio

/** A fake AudioParam: records events, enforces the real API's rules for exponential ramps and finite numbers. */
class FakeParam {
  constructor(owner, value = 0) { this.owner = owner; this.value = value; this.last = value; this.events = []; }
  #finite(v, t) { if (!Number.isFinite(v) || !Number.isFinite(t)) throw new Error(`non-finite automation ${v} @ ${t}`); }
  setValueAtTime(v, t) { this.#finite(v, t); this.value = v; this.last = v; this.events.push(["set", v, t]); return this; }
  linearRampToValueAtTime(v, t) { this.#finite(v, t); this.last = v; this.events.push(["lin", v, t]); return this; }
  exponentialRampToValueAtTime(v, t) {
    this.#finite(v, t);
    if (v <= 0 || this.last <= 0) throw new Error(`exponential ramp touching zero (${this.last} -> ${v})`);
    this.last = v; this.events.push(["exp", v, t]); return this;
  }
  setTargetAtTime(v, t) { this.#finite(v, t); this.value = v; this.events.push(["target", v, t]); return this; }
  cancelScheduledValues() { return this; }
}

/** A fake AudioNode. `params` names the AudioParams it owns. */
class FakeNode {
  constructor(ctx, kind, params = {}, props = {}) {
    this.ctx = ctx; this.kind = kind; this.out = []; this.connected = true;
    for (const [name, v] of Object.entries(params)) this[name] = new FakeParam(this, v);
    Object.assign(this, props);
    ctx.created.push(this);
  }
  connect(dest) { this.out.push(dest); return dest; }
  disconnect() { this.out = []; this.connected = false; }
  start(t) { this.startAt = t; this.startedWhen = this.ctx.currentTime; }
  stop(t) { this.stopAt = t; }
}

/** A fake AudioContext with a manual clock. */
class FakeContext {
  constructor() { this.created = []; this.currentTime = 0; this.sampleRate = 8000; this.state = "running"; this.destination = new FakeNode(this, "destination"); }
  createGain() { return new FakeNode(this, "gain", {gain: 1}); }
  createOscillator() { return new FakeNode(this, "osc", {frequency: 440, detune: 0}, {type: "sine", source: true}); }
  createBufferSource() { return new FakeNode(this, "noise", {}, {source: true, loop: false, buffer: null}); }
  createBiquadFilter() { return new FakeNode(this, "filter", {frequency: 350, Q: 1, gain: 0}, {type: "lowpass"}); }
  createStereoPanner() { return new FakeNode(this, "panner", {pan: 0}); }
  createDelay() { return new FakeNode(this, "delay", {delayTime: 0}); }
  createDynamicsCompressor() { return new FakeNode(this, "compressor", {threshold: 0, knee: 0, ratio: 0, attack: 0, release: 0}); }
  createBuffer(channels, length) { return {length, getChannelData: () => new Float32Array(length)}; }
  resume() { this.state = "running"; return Promise.resolve(); }
  sources() { return this.created.filter(n => n.source); }
}

/** Query. Can `node` reach `target` by connections (including connections into an AudioParam, which count as reaching the param's owner)? */
function reaches(node, target, seen = new Set()) {
  if (node === target) return true;
  if (seen.has(node)) return false;
  seen.add(node);
  return node.out.some(next => reaches(next.owner ?? next, target, seen));
}

/** Query. Problems with the sources a context created: not started, no stop time, stops before it starts, never stops, scheduled in the past, or not reaching `sink`. */
function sourceProblems(ctx, sink, maxEnd = Infinity) {
  const problems = [];
  for (const s of ctx.sources()) {
    if (s.startAt === undefined) problems.push(`${s.kind} never started`);
    else if (!Number.isFinite(s.stopAt)) problems.push(`${s.kind} has no stop time`);
    else if (s.stopAt < s.startAt) problems.push(`${s.kind} stops before it starts`);
    else if (s.stopAt > maxEnd) problems.push(`${s.kind} runs until ${s.stopAt.toFixed(1)} s`);
    if (s.startAt !== undefined && s.startAt < s.startedWhen - 1e-9) problems.push(`${s.kind} scheduled in the past`);
    if (sink && !reaches(s, sink)) problems.push(`${s.kind} does not reach the output`);
  }
  return problems;
}

/** Command. A minimal event emitter with the same on/emit contract as Game, for glue tests that need no world. */
class FakeGame {
  constructor() { this.l = new Map(); }
  on(type, fn) { if (!this.l.has(type)) this.l.set(type, []); this.l.get(type).push(fn); return () => this.l.set(type, this.l.get(type).filter(f => f !== fn)); }
  emit(type, data) { for (const fn of this.l.get(type) ?? []) fn(data); }
}

/** Command. Capture console.error while `fn` runs; returns the messages. */
function captureErrors(fn) {
  const saved = console.error, seen = [];
  console.error = (...a) => seen.push(a.join(" "));
  try { fn(); } finally { console.error = saved; }
  return seen;
}

// ---------------------------------------------------------------- a) every sfx key has a recipe

/** Query. All .js files under a folder, except the audio folder itself. */
function sourceFiles(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return p === AUDIO_DIR ? [] : sourceFiles(p);
    return e.name.endsWith(".js") ? [p] : [];
  });
}

const quoted = text => [...text.matchAll(/"([a-z_0-9]+)"/g)].map(m => m[1]);

/** Query. Every sfx key found in the source tree (emit calls, boss helper calls, telegraph calls, hit and death sound fields, "sfx keys:" header comments). */
function scanSfxKeys() {
  const keys = new Set();
  for (const file of sourceFiles(SRC)) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/emit\("sfx",\s*\{key:\s*([^}]*?)(?:,\s*x:|\})/g)) quoted(m[1].replace(/===\s*"[a-z_0-9]+"/g, "").replace(/`.*$/s, "")).forEach(k => keys.add(k));
    for (const m of src.matchAll(/\bsfx\(\s*[\w.]+,\s*"([a-z_0-9]+)"/g)) keys.add(m[1]);
    for (const m of src.matchAll(/telegraph\([^)]*?"(tele_\w+|crawl_drop)"/g)) keys.add(m[1]);
    for (const m of src.matchAll(/(?:hitSound|deathSound):\s*"([a-z_0-9]+)"/g)) keys.add(m[1]);
    for (const m of src.matchAll(/sfx keys( used)?:\s*([^\n]*(?:\n \*\s+[^\n]*)?)/g)) m[2].split(/[\s,.]+/).filter(k => /^[a-z]+_[a-z_0-9]+$/.test(k)).forEach(k => keys.add(k));
  }
  return keys;
}

/** Query. The keys the game builds from data: dig sounds by tile material, projectile sounds, creature hit and kill sounds by body type. */
function dataSfxKeys() {
  const keys = new Set(["dig_stone"]);  // the fallback when a tile has no sound
  for (const t of TILES) if (t.sound) keys.add(`dig_${t.sound}`);
  for (const p of Object.values(PROJECTILES)) { if (p.sound) keys.add(p.sound); if (p.hitSound) keys.add(p.hitSound); }
  for (const c of Object.values(CREATURES)) keys.add(c.snd === "flesh" ? "hit" : `hit_${c.snd}`).add(c.snd === "flesh" ? "kill" : `kill_${c.snd}`);
  return keys;
}

const scanned = scanSfxKeys(), fromData = dataSfxKeys();
const allKeys = new Set([...scanned, ...fromData]);
const missing = [...allKeys].filter(k => !RECIPES[k]);
check(`every sfx key the game can emit has a recipe (${allKeys.size} keys: ${scanned.size} in source, ${fromData.size} from data)`, missing.length === 0, missing.join(" "));
check("the scan found the dynamic and boss keys", ["dig_glass", "kill_ghost", "hit_ice", "boss_roar", "tele_wail", "crawl_drop", "pyr_step", "sov_eclipse", "arrow_hit", "bow"].every(k => allKeys.has(k)));

let threw = null;
try { recipeFor("no_such_sound"); } catch (e) { threw = e; }
check("recipeFor throws UnknownSfxError for an unknown key", threw instanceof UnknownSfxError && /no_such_sound/.test(threw.message));

// ---------------------------------------------------------------- b) every recipe builds and stops

const recipeKeys = Object.keys(RECIPES);
let recipeProblems = [], longest = {key: "", end: 0}, loudest = {key: "", sum: 0};
for (const key of recipeKeys) {
  const ctx = new FakeContext(), sink = ctx.createGain();
  sink.connect(ctx.destination);
  const v = createVoice(ctx, sink, ctx.currentTime);
  try { play(v, RECIPES[key]); } catch (e) { recipeProblems.push(`${key}: ${e.message}`); continue; }
  if (v.sources.length === 0) recipeProblems.push(`${key}: no source`);
  for (const p of sourceProblems(ctx, sink, MAX_RECIPE_SECONDS)) recipeProblems.push(`${key}: ${p}`);
  const sum = RECIPES[key].flat(Infinity).reduce((s, l) => s + (l.gain ?? 0), 0);
  if (sum > MAX_RECIPE_GAIN_SUM) recipeProblems.push(`${key}: gain sum ${sum.toFixed(2)}`);
  if (sum > loudest.sum) loudest = {key, sum};
  if (v.end > longest.end) longest = {key, end: v.end};
}
check(`all ${recipeKeys.length} recipes build, start sources that stop, and reach the output`, recipeProblems.length === 0, recipeProblems.slice(0, 5).join("; "));
console.log(`      longest ${longest.key} ${longest.end.toFixed(2)} s, loudest layer sum ${loudest.key} ${loudest.sum.toFixed(2)}`);
check("every recipe is a distinct sound (no two recipes share one table)", new Set(recipeKeys.map(k => JSON.stringify(RECIPES[k]))).size === recipeKeys.length);

{
  const {NOTE_INSTRUMENTS, PERC_INSTRUMENTS} = await import("../src/game/audio/music_voices.js");
  const instrumentProblems = [];
  const CHECK_HZ = 220, CHECK_SECONDS = 1.5, CHECK_VEL = 0.8;
  for (const [name, make] of [...Object.entries(NOTE_INSTRUMENTS).map(([n, f]) => [n, v => f(v, CHECK_HZ, CHECK_SECONDS, CHECK_VEL)]), ...Object.entries(PERC_INSTRUMENTS).map(([n, f]) => [n, v => f(v, CHECK_VEL)])]) {
    const ctx = new FakeContext(), sink = ctx.createGain();
    sink.connect(ctx.destination);
    make(createVoice(ctx, sink, ctx.currentTime));
    if (ctx.sources().length === 0) instrumentProblems.push(`${name}: no source`);
    for (const p of sourceProblems(ctx, sink, MAX_RECIPE_SECONDS + CHECK_SECONDS)) instrumentProblems.push(`${name}: ${p}`);
  }
  check(`all ${Object.keys(NOTE_INSTRUMENTS).length} pitched and ${Object.keys(PERC_INSTRUMENTS).length} percussion instruments build and stop`, instrumentProblems.length === 0, instrumentProblems.slice(0, 3).join("; "));
}

// ---------------------------------------------------------------- c) spatial and voice limits

{
  const here = {x: 1000, y: 500};
  check("spatial: at the listener is full volume, centred", spatial({x: 1000, y: 500}, here).gain === 1 && spatial({x: 1000, y: 500}, here).pan === 0);
  check("spatial: right is positive pan, left is negative", spatial({x: 1300, y: 500}, here).pan > 0 && spatial({x: 700, y: 500}, here).pan < 0);
  check("spatial: far away is silent, nearer is louder", spatial({x: 5000, y: 500}, here).gain === 0 && spatial({x: 1300, y: 500}, here).gain > spatial({x: 1600, y: 500}, here).gain);
  check("spatial: no position or no listener plays centred", spatial({}, here).gain === 1 && spatial({x: 3, y: 3}, null).gain === 1);

  const ctx = new FakeContext(), bus = ctx.createGain();
  const player = createSfxPlayer({ctx, bus, random: () => 0.5});
  player.setListener(1000, 500);
  check("far sounds are dropped", player.play({key: "coin", x: 9000, y: 500}) === null && player.liveVoices() === 0);
  for (let i = 0; i < MAX_VOICES_PER_KEY * 3; i++) player.play({key: "dig_stone", x: 1000, y: 500});
  check(`at most ${MAX_VOICES_PER_KEY} voices per key sound at once (oldest dropped)`, player.liveVoices() === MAX_VOICES_PER_KEY, `live ${player.liveVoices()}`);
  const cutSources = ctx.sources().filter(s => s.stopAt <= ctx.currentTime + 0.05);
  check("dropped voices are cut right away (their sources are stopped)", cutSources.length > 0);
  ctx.currentTime += 5;
  player.update(ctx.currentTime);
  check("ended voices are freed", player.liveVoices() === 0);
  let unknown = null;
  try { player.play({key: "zzz_missing", x: 1000, y: 500}); } catch (e) { unknown = e; }
  check("play throws for an unknown key", unknown instanceof UnknownSfxError);
  const pitched = new FakeContext(), p2 = createSfxPlayer({ctx: pitched, bus: pitched.createGain(), random: () => 1});
  p2.play({key: "coin"});
  const lowFreq = new FakeContext(), p3 = createSfxPlayer({ctx: lowFreq, bus: lowFreq.createGain(), random: () => 0});
  p3.play({key: "coin"});
  check("pitch varies per play", pitched.sources()[0].frequency.events[0][1] > lowFreq.sources()[0].frequency.events[0][1]);
}

// ---------------------------------------------------------------- d) tracks and composition

const trackNames = Object.keys(TRACKS);
let trackProblems = [], composeProblems = [];
for (const name of trackNames) {
  const track = TRACKS[name];
  try { validateTrack(track); } catch (e) { trackProblems.push(e.message); continue; }
  const scale = SCALES[track.mode], steps = compose.barSteps(track);
  for (let intensity = 1; intensity <= 3; intensity++) {
    for (let bar = 0; bar < BARS_CHECKED; bar++) {
      for (const e of planBar(track, bar, intensity)) {
        const where = `${name} bar ${bar} ${e.layer}`;
        if (!(e.step >= 0 && e.step < steps)) composeProblems.push(`${where}: step ${e.step}`);
        if (!(e.vel > 0 && e.vel <= 1.5)) composeProblems.push(`${where}: velocity ${e.vel}`);
        if (e.midi !== undefined) {
          if (!(e.midi >= MIN_MIDI && e.midi <= MAX_MIDI)) composeProblems.push(`${where}: note ${e.midi} out of range`);
          if (!scale.includes((((e.midi - track.root) % 12) + 12) % 12)) composeProblems.push(`${where}: note ${e.midi} is not in ${track.mode}`);
        }
      }
    }
  }
}
check(`all ${trackNames.length} tracks validate`, trackProblems.length === 0, trackProblems.slice(0, 3).join("; "));
check("composed notes are in range, in the track's own scale, and on the bar grid", composeProblems.length === 0, composeProblems.slice(0, 3).join("; "));
check("composition is deterministic", JSON.stringify(planBar(TRACKS.meadow_day, 5, 1)) === JSON.stringify(planBar(TRACKS.meadow_day, 5, 1)));
{
  const loop = TRACKS.meadow_day.prog.length, melodyOf = pass => JSON.stringify(Array.from({length: loop}, (_, b) => planBar(TRACKS.meadow_day, pass * loop + b, 1).filter(e => e.layer === "mel").map(e => [e.step, e.midi])));
  check("the melody varies between passes of the loop", new Set([0, 1, 2, 3].map(melodyOf)).size >= 3);
  const bossLow = planBar(TRACKS.boss_vigil, 0, 1), bossHigh = planBar(TRACKS.boss_vigil, 0, 3);
  check("boss intensity adds layers (phase 3 has more events than phase 1)", bossHigh.length > bossLow.length, `${bossLow.length} -> ${bossHigh.length}`);
  check("the layers join in order (arp joins at phase 2, snare at phase 3)", !bossLow.some(e => e.layer === "arp") && planBar(TRACKS.boss_vigil, 0, 2).some(e => e.layer === "arp") && !planBar(TRACKS.boss_vigil, 0, 2).some(e => e.inst === "snare") && bossHigh.some(e => e.inst === "snare"));
  check("tempo rises with the boss phase", compose.stepSeconds(TRACKS.boss_vigil, 3) < compose.stepSeconds(TRACKS.boss_vigil, 1));
}
{
  const distinct = new Set(trackNames.map(n => `${TRACKS[n].mode}/${TRACKS[n].bpm}/${TRACKS[n].root}`));
  check("tracks differ in mode, tempo or key", distinct.size >= trackNames.length * 0.9, `${distinct.size} of ${trackNames.length} distinct`);
  const night = ["meadow", "shore", "dunes", "frost", "bog", "sky"].every(b => TRACKS[`${b}_night`].bpm < TRACKS[`${b}_day`].bpm);
  check("every night track is slower than its day track", night);
}

// ---------------------------------------------------------------- e) selection

const BASE = {biome: "meadow", night: false};
const expect = (name, state, track) => check(`pickTrack: ${name} -> ${track}`, pickTrack(state).track === track, `got ${pickTrack(state).track}`);
expect("meadow day", BASE, "meadow_day");
expect("meadow night", {...BASE, night: true}, "meadow_night");
expect("frost day", {biome: "frost", night: false}, "frost_day");
expect("bog night", {biome: "bog", night: true}, "bog_night");
expect("dirt", {biome: "dirt", night: true}, "dirt");
expect("caverns", {biome: "caverns"}, "caverns");
expect("deep (glimmerdeep)", {biome: "glimmerdeep"}, "glimmerdeep");
expect("cinderdeep", {biome: "cinderdeep"}, "cinderdeep");
expect("amberhive", {biome: "amberhive"}, "amberhive");
expect("sky island at night", {biome: "sky", night: true}, "sky_night");
expect("title screen", {title: true}, "title");
expect("dead is silent", {biome: "meadow", dead: true, boss: {music: "boss_vigil", phase: 1}}, null);
for (const [key, def] of Object.entries(BOSS_DATA)) {
  expect(`boss ${key}`, {...BASE, boss: {music: def.music, phase: 2}}, def.music);
  check(`boss ${key} has a track`, !!TRACKS[def.music]);
}
check("boss phase sets intensity (clamped to 1..3)", pickTrack({...BASE, boss: {music: "boss_vigil", phase: 3}}).intensity === 3 && pickTrack({...BASE, boss: {music: "boss_vigil", phase: 9}}).intensity === 3 && pickTrack({...BASE, boss: {music: "boss_vigil", phase: 1}}).intensity === 1);
check("a boss start is urgent (no settle delay)", pickTrack({...BASE, boss: {music: "boss_vigil", phase: 1}}).urgent === true);
expect("Gloam Moon on the surface", {biome: "meadow", night: true, event: "gloam_moon"}, "event_gloam_moon");
expect("Gremlin Raid on the surface", {biome: "dunes", event: "gremlin_raid"}, "event_gremlin_raid");
expect("Starfall on the surface", {biome: "frost", night: true, event: "starfall"}, "event_starfall");
expect("an event does not follow the player underground", {biome: "caverns", event: "gloam_moon"}, "caverns");
expect("a boss beats an event", {biome: "meadow", event: "gloam_moon", boss: {music: "boss_pyrrhos", phase: 1}}, "boss_pyrrhos");
check("every biome has a day and a night track", BIOMES.every(b => TRACKS[areaTrack(b, false)] && TRACKS[areaTrack(b, true)]), BIOMES.filter(b => !TRACKS[areaTrack(b, false)] || !TRACKS[areaTrack(b, true)]).join(" "));
check("every stored track is used by some state", trackNames.every(n => n === "title" || n.startsWith("boss_") || n.startsWith("event_") || BIOMES.some(b => [areaTrack(b, false), areaTrack(b, true)].includes(n))));

// ---------------------------------------------------------------- e) director

/** Command. Advance the fake clock by `seconds` in STEP frames, calling `each(ctx)` per frame (the glue's tick). */
function advance(ctx, seconds, each) {
  for (let t = 0; t < seconds - 1e-9; t += STEP) { ctx.currentTime += STEP; each(); }
}

{
  const ctx = new FakeContext(), out = ctx.createGain();
  out.connect(ctx.destination);
  const dir = createMusicDirector({ctx, out});
  dir.request("meadow_day");
  dir.tick();
  check("director: first request starts at once", dir.debug().track === "meadow_day");
  const before = ctx.sources().length;
  advance(ctx, 10, () => { dir.request("meadow_day"); dir.tick(); });
  check("director: notes are scheduled ahead as time passes", ctx.sources().length > before + 50, `${before} -> ${ctx.sources().length} sources`);
  const problems = sourceProblems(ctx, ctx.destination);
  check("director: every note source starts in the future, stops, and reaches the output", problems.length === 0, problems.slice(0, 3).join("; "));

  dir.request("frost_day");
  check("director: a non-urgent change waits to settle", dir.debug().track === "meadow_day");
  advance(ctx, SETTLE_WAIT, () => { dir.request("frost_day"); dir.tick(); });
  check("director: after it settles the track changes", dir.debug().track === "frost_day");
  check("director: the old track fades while the new one plays", JSON.stringify(dir.debug().fading) === JSON.stringify(["meadow_day"]));
  const oldFade = ctx.created.filter(n => n.kind === "gain" && n.gain.events.some(e => e[0] === "lin" && e[1] === 0));
  const ramp = oldFade[0]?.gain.events.find(e => e[0] === "lin" && e[1] === 0), setAt = oldFade[0]?.gain.events.filter(e => e[0] === "set").at(-1);
  check(`director: the crossfade lasts ${CROSSFADE_SECONDS} s`, !!ramp && Math.abs(ramp[2] - setAt[2] - CROSSFADE_SECONDS) < 1e-9);
  advance(ctx, 10, () => { dir.request("frost_day"); dir.tick(); });
  check("director: the faded track is freed", dir.debug().fading.length === 0 && dir.debug().instances === 1, JSON.stringify(dir.debug()));

  dir.request("boss_vigil", {intensity: 1, urgent: true});
  check("director: an urgent request switches at once", dir.debug().track === "boss_vigil" && dir.debug().intensity === 1);
  dir.request("boss_vigil", {intensity: 2, urgent: true});
  check("director: a phase change raises the intensity without restarting", dir.debug().track === "boss_vigil" && dir.debug().intensity === 2 && dir.debug().fading.length === 1);
  dir.request(null);
  check("director: null fades to silence at once", dir.debug().track === null);

  dir.sting("death");
  check("director: a sting holds the loops silent", dir.debug().silentHold && dir.debug().track === null);
  dir.request("meadow_day");
  check("director: loops stay silent during the sting", dir.debug().track === null);
  advance(ctx, STINGS.death.length + 0.5, () => dir.tick());
  dir.request("meadow_day");
  check("director: music resumes after the sting", dir.debug().track === "meadow_day");
  advance(ctx, 10, () => { dir.request("meadow_day"); dir.tick(); });
  const last = sourceProblems(ctx, null);  // freed fades and stings are disconnected on purpose, so only start and stop are checked here
  check("director: no leaked or unstopped sources after the whole run", last.length === 0, last.slice(0, 3).join("; "));
  const errors = captureErrors(() => { try { dir.request("no_such_track", {urgent: true}); } catch (e) { threw = e; } });
  check("director: an unknown track throws and is reported", threw instanceof musicMod.UnknownTrackError && errors.length === 1);
}

{
  const LOOPS = 2, problems = [];
  for (const name of trackNames) {
    const ctx = new FakeContext(), out = ctx.createGain();
    out.connect(ctx.destination);
    const dir = createMusicDirector({ctx, out}), track = TRACKS[name];
    dir.request(name, {intensity: 3, urgent: true});
    const seconds = LOOPS * track.prog.length * compose.barSteps(track) * compose.stepSeconds(track, 1);
    advance(ctx, seconds, () => dir.tick());
    for (const p of sourceProblems(ctx, ctx.destination)) problems.push(`${name}: ${p}`);
    if (ctx.sources().length < LOOPS * track.prog.length) problems.push(`${name}: almost no notes (${ctx.sources().length})`);
  }
  check(`every one of the ${trackNames.length} tracks plays through ${LOOPS} loops at full intensity with valid, stopping, connected sources`, problems.length === 0, problems.slice(0, 3).join("; "));
}

// ---------------------------------------------------------------- e) real game states

console.log("generating tiny world...");
const world = generateWorld({seed: SEED, size: "tiny"});
const game = new Game(world, {seed: SEED});
game.spawner.update = () => {};

/** Query. The first tile (scanning rows, then columns) of a biome, or null. */
function findBiome(key) {
  const stepX = 8, stepY = 4;
  for (let y = 0; y < world.height; y += stepY) for (let x = 0; x < world.width; x += stepX) if (biomeAt(world, x, y) === key) return {x, y};
  return null;
}
{
  const found = {};
  for (const b of BIOMES) {
    const at = findBiome(b);
    if (!at) continue;
    game.player.x = at.x * TILE; game.player.y = at.y * TILE; game.player.dead = false;
    game.time.hour = 12;
    const day = readState(game), dayPick = pickTrack(day);
    game.time.hour = 23;
    const night = pickTrack(readState(game));
    found[b] = [day.biome, dayPick.track, night.track];
  }
  const wrong = Object.entries(found).filter(([b, [got, dayT, nightT]]) => got !== b || !TRACKS[dayT] || !TRACKS[nightT]);
  check(`readState finds the biome under the player (${Object.keys(found).length} of ${BIOMES.length} biomes present in this world)`, wrong.length === 0, JSON.stringify(wrong));
  check("the main biomes exist in the test world", ["meadow", "caverns", "cinderdeep"].every(b => found[b]), Object.keys(found).join(" "));
  check("a real surface biome changes track between day and night", found.meadow[1] === "meadow_day" && found.meadow[2] === "meadow_night");

  game.player.x = world.meta.spawn.x * TILE; game.player.y = world.meta.spawn.y * TILE; game.time.hour = 12;
  for (const key of ["gloam_moon", "gremlin_raid", "starfall"]) {
    game.events.start(key);
    const state = readState(game);
    check(`readState reports the ${key} event and picks its track`, state.event === key && pickTrack(state).track === `event_${key}`, JSON.stringify(state.event));
    game.events.end("done");
  }
  check("readState reports no event when none runs", readState(game).event === null);
  const realHud = game.bosses.hud;
  game.bosses.hud = () => ({music: "boss_rimeheart", phase: 3});
  check("readState reads the boss bar", JSON.stringify(readState(game).boss) === JSON.stringify({music: "boss_rimeheart", phase: 3}));
  game.bosses.hud = realHud;
}

// ---------------------------------------------------------------- f) the glue

{
  const ctx = new FakeContext(), audio = createAudio({ctx});
  check("createAudio before resume: update does nothing and nothing was created", (() => { audio.update(game, DT, {x: 0, y: 0}); return ctx.created.length === 1 && audio.debug().voices === 0; })());  // 1 = the fake destination
  audio.applySettings({master: 0.5, sfx: 0.4, music: 0.8, muted: false});
  const fakeGame = new FakeGame();
  audio.attach(fakeGame);
  const errs = captureErrors(() => { fakeGame.emit("sfx", {key: "coin", x: 0, y: 0, vol: 1}); fakeGame.emit("sfx", {key: "made_up_a"}); fakeGame.emit("sfx", {key: "made_up_a"}); fakeGame.emit("sfx", {key: "made_up_b"}); });
  check("an unknown sfx key is reported once per key and never crashes the game", errs.length === 2 && /made_up_a/.test(errs[0]) && /made_up_b/.test(errs[1]) && JSON.stringify(audio.debug().unknownSfx) === '["made_up_a","made_up_b"]', errs.join(" | "));
  await audio.resume();
  const graphNodes = ctx.created.filter(n => ["compressor", "gain"].includes(n.kind));
  const compressor = ctx.created.find(n => n.kind === "compressor");
  check("graph: master -> compressor -> destination, with separate sfx and music buses", !!compressor && compressor.out[0] === ctx.destination && graphNodes.filter(n => n.out.some(o => o.kind === "gain" && reaches(o, compressor))).length >= 2);
  const masterGain = ctx.created.find(n => n.kind === "gain" && n.out.includes(compressor));
  check("settings: master, sfx and music reach the bus gains", masterGain.gain.value === 0.5 && ctx.created.filter(n => n.kind === "gain" && n.out.includes(masterGain)).map(n => +n.gain.value.toFixed(3)).sort().join() === [0.4, 0.8 * MUSIC_TRIM].map(x => +x.toFixed(3)).sort().join());
  audio.applySettings({muted: true});
  check("settings: muted silences the master and keeps the other values", masterGain.gain.value === 0 && audio.debug().settings.music === 0.8);
  audio.applySettings({muted: false});
  fakeGame.emit("sfx", {key: "coin", x: 0, y: 0, vol: 1});
  fakeGame.emit("sfx", {key: "explode", x: 99999, y: 0, vol: 1});
  const camera = {x: 0, y: 0};
  audio.update(null, DT, camera);
  check("update with no game and no title plays nothing", audio.debug().track === null);
  audio.playTitle();
  audio.update(null, DT, camera);
  check("playTitle: the title music plays without a game", audio.debug().track === "title");
  audio.stopTitle();
  audio.update(null, DT, camera);
  check("stopTitle: the title music fades out", audio.debug().track === null);
  audio.attach(game);
  game.player.x = world.meta.spawn.x * TILE; game.player.y = world.meta.spawn.y * TILE; game.time.hour = 12;
  audio.update(game, DT, camera);
  check("update: the meadow plays in the meadow by day", audio.debug().track === "meadow_day", audio.debug().track);
  game.emit("sfx", {key: "dig_stone", x: camera.x, y: camera.y});
  check("an sfx event through the real game creates a voice", audio.debug().voices >= 1);
  game.emit("died", {cause: "test"});
  check("died: the death sting silences the loops", audio.debug().silentHold && audio.debug().track === null);
  ctx.currentTime += STINGS.death.length + 1;
  audio.update(game, DT, camera);
  check("after the sting the area music returns", audio.debug().track === "meadow_day");
  game.emit("boss", {state: "end", won: false});
  check("a lost boss fight plays no victory sting", !audio.debug().silentHold);
  game.emit("boss", {state: "end", won: true});
  check("a won boss fight plays the victory sting", audio.debug().silentHold);
  audio.detach();
  game.emit("sfx", {key: "coin", x: 0, y: 0});
  check("detach: events no longer play", audio.debug().track === null);
  const problems = sourceProblems(ctx, null);
  check("glue: every source started and stopped", problems.length === 0, problems.slice(0, 3).join("; "));
}

// ---------------------------------------------------------------- f) source rules

{
  const sources = fs.readdirSync(AUDIO_DIR).filter(f => f.endsWith(".js")).map(f => [f, fs.readFileSync(path.join(AUDIO_DIR, f), "utf8")]);
  check("no AudioWorklet anywhere (plain http is not a secure context)", sources.every(([, s]) => !/AudioWorkletNode|audioWorklet\b|\.addModule\(/.test(s)));
  const makers = sources.filter(([, s]) => /new\s+\(?\s*\w*\s*(audioContextClass\(\)|AudioContext)/.test(s)).map(([f]) => f);
  check("only audio.js creates an AudioContext, and only inside resume()", makers.join() === "audio.js" && !/^\s*(const|let)\s+\w+\s*=\s*new\s+(\w+\.)?AudioContext/m.test(sources.find(([f]) => f === "audio.js")[1]));
  check("the audio modules import in Node without any Web Audio global", typeof globalThis.AudioContext === "undefined");
  const banned = /\b(delve|tapestry|seamless|vibrant|intricate|whimsical)\b/i;
  check("no filler words in the audio source", sources.every(([, s]) => !banned.test(s)));
  const noLog = sources.filter(([f, s]) => /catch\s*\(\w*\)\s*\{\s*\}/.test(s)).map(([f]) => f);
  check("no empty catch blocks", noLog.length === 0, noLog.join());
}

// ---------------------------------------------------------------- g) doctests

{
  const scope = {...synth, ...theory, ...sfxMod, ...musicMod, ...select, ...compose, ...tracks, ...voices};
  const names = Object.keys(scope), values = names.map(n => scope[n]);
  /** Query. Evaluate an expression with the audio exports in scope. */
  const evaluate = expr => new Function(...names, `return (${expr});`)(...values);
  const normalize = v => JSON.stringify(v, (k, x) => (x === undefined ? "__undefined__" : x));
  let total = 0, bad = [];
  for (const file of fs.readdirSync(AUDIO_DIR).filter(f => f.endsWith(".js"))) {
    for (const line of fs.readFileSync(path.join(AUDIO_DIR, file), "utf8").split("\n")) {
      const m = line.match(/@example\s+(.*?)\s+\/\/\s+(.*)$/);
      if (!m) continue;
      total++;
      let expected;
      const expectedText = m[2].replace(/\s*\*\/\s*$/, ""), text = expectedText.replace(/\s+\([^)]*\)\s*$/, "");  // a trailing remark in parentheses is a comment
      try { expected = evaluate(text); } catch { expected = evaluate(expectedText); }
      let actual;
      try { actual = evaluate(m[1]); } catch (e) { bad.push(`${file}: ${m[1]} threw ${e.message}`); continue; }
      if (normalize(actual) !== normalize(expected)) bad.push(`${file}: ${m[1]} gave ${normalize(actual)}, expected ${normalize(expected)}`);
    }
  }
  check(`${total} @example lines in the audio files hold`, bad.length === 0, bad.slice(0, 4).join(" || "));
}

console.log(failed ? `\n${failed} check(s) FAILED` : "\nall audio checks passed");
process.exit(failed ? 1 : 0);
