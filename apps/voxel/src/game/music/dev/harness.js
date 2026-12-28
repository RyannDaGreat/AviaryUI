/**
 * Dev harness (not part of the game): renders the music engine offline (OfflineAudioContext) and measures the result, and lets a person
 * audition any theme live. Used by the scratch scripts in agents/.scratchpad/voxel2/music/ through puppeteer.
 *
 * Open `/src/game/music/dev/harness.html` on a dev server. `window.musicHarness` has:
 *   render({theme, variant, seconds, dynamics, frequency, danger, seed, switchTo, switchAt, explicit}) -> metrics (+ `wav` when asked)
 *   audition(theme, variant)   live playback through the same engine and audio graph as the game
 */
import {createAudio} from "../../audio.js";
import {MusicEngine, FADE_OUT} from "../engine.js";
import {THEMES} from "../themes.js";
import {loudness, samplePeak} from "./measure.js";

/** Sample rate and frame step of the offline renders. */
const SAMPLE_RATE = 44100, STEP = 0.05;
/** Default gain settings of the game (settings.js): master, effects, music, ambience. */
const GAME_VOLUMES = {master: 0.8, sfx: 1, music: 0.6, ambience: 0.7};

/** Pure function. mulberry32 random generator. @example seededRandom(1)() === seededRandom(1)() // true */
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Command. Waits until every piece of a theme is loaded. */
async function loaded(engine, themeId) {
  engine.prefetch(themeId);
  const ids = [...THEMES[themeId].day, ...THEMES[themeId].night].map(a => a.piece);
  for (let i = 0; i < 200; i++) {
    if (ids.every(id => engine.piece(id))) return;
    await new Promise(r => setTimeout(r, 25));
  }
  throw new Error(`pieces of ${themeId} did not load`);
}

/** Pure function. 16-bit PCM WAV bytes (base64) of two channels. */
function wavBase64(channels, fs) {
  const n = channels[0].length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, fs, true); v.setUint32(28, fs * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, channels[c][i])) * 32767, true);
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Command. Renders the engine for `seconds` and measures it.
 *
 * @param {object} o - {theme, variant = "day", seconds = 60, dynamics = true, frequency = "always", danger = 0, seed = 1, explicit = false,
 *   switchTo, switchAt (s), switchVariant, wav = false, stinger: {name, at}, loop, world (an id: pieces made for that world play there)}
 */
async function render(o) {
  const seconds = o.seconds ?? 60, ctx = new OfflineAudioContext(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const seed = o.seed ?? 1, audio = createAudio({context: ctx, seed, dynamics: o.dynamics ?? true});
  audio.setVolumes(GAME_VOLUMES); audio.setAmbience({wind: 0}); audio.startContext();
  const engine = new MusicEngine(audio, {rand: seededRandom(seed)});
  // An offline context renders only after the whole schedule exists, so a node the engine disconnects while scheduling (a finished or
  // faded performance, `sweep`) would be missing from the render. Keep every node until the render is over.
  engine.sweep = () => {};
  engine.setFrequency(o.frequency ?? "always");
  await loaded(engine, o.theme);
  if (o.switchTo) await loaded(engine, o.switchTo);
  engine.setWish({theme: o.theme, variant: o.variant ?? "day", danger: o.danger ?? 0, urgent: true, explicit: o.explicit ?? true, loop: o.loop ?? false, world: o.world});
  const log = [];
  let switched = false, stung = false;
  for (let t = 0; t < seconds; t += STEP) {
    if (o.switchTo && !switched && t >= o.switchAt) { engine.setWish({theme: o.switchTo, variant: o.switchVariant ?? "day", urgent: true, explicit: true, danger: o.danger ?? 0}); switched = true; log.push({t, event: "switch"}); }
    if (o.stinger && !stung && t >= o.stinger.at) { engine.stinger(o.stinger.name); stung = true; log.push({t, event: "stinger"}); }
    if (o.dangerAt && t >= o.dangerAt[0] && t < o.dangerAt[0] + STEP) engine.setWish({...engine.wish, danger: o.dangerAt[1]});
    audio.update(STEP); engine.update(STEP);
  }
  const buffer = await ctx.startRendering(), channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const loud = loudness(channels, SAMPLE_RATE);
  const stats = engine.stats();
  const result = {theme: o.theme, variant: o.variant ?? "day", seconds, integrated: loud.integrated, peakDb: samplePeak(channels), momentary: loud.momentary.map(l => (Number.isFinite(l) ? Math.round(l * 10) / 10 : -99)), active: loud.active, stats, log, fade: FADE_OUT};
  if (o.wav) result.wav = wavBase64(channels, SAMPLE_RATE);
  return result;
}

/**
 * Command. Runs the engine's clock for `seconds` of game time without rendering any audio, and returns when each performance started and
 * how long it lasted, so the silences between pieces can be measured for each music frequency.
 *
 * @param {object} o - {theme, variant = "day", seconds = 1800, frequency = "sometimes", seed = 1}
 * @returns {{starts: {t: number, length: number, piece: number}[], gaps: number[]}} gaps: seconds of silence between a performance's end and the next start
 */
async function timeline(o) {
  const seconds = o.seconds ?? 1800, seed = o.seed ?? 1, ctx = new OfflineAudioContext(2, SAMPLE_RATE, SAMPLE_RATE);
  const audio = createAudio({context: ctx, seed, dynamics: false});
  audio.setVolumes(GAME_VOLUMES); audio.setAmbience({wind: 0}); audio.startContext();
  const engine = new MusicEngine(audio, {rand: seededRandom(seed)});
  engine.setFrequency(o.frequency ?? "sometimes");
  await loaded(engine, o.theme);
  engine.setWish({theme: o.theme, variant: o.variant ?? "day", danger: 0, urgent: false, explicit: false, loop: false});
  const starts = [];
  let last = null;
  for (let t = 0; t < seconds; t += STEP) {
    audio.update(STEP); engine.update(STEP);
    if (engine.current && engine.current !== last) { last = engine.current; starts.push({t: engine.current.startT, length: engine.current.end, piece: engine.current.piece}); }
  }
  const gaps = starts.slice(1).map((s, i) => s.t - (starts[i].t + starts[i].length));
  return {theme: o.theme, frequency: o.frequency ?? "sometimes", seconds, seed, starts, gaps, first: starts[0]?.t ?? null};
}

/** Command. Live playback of a theme through the real audio graph (from a button press). */
let live = null;
async function audition(theme, variant = "day", world = null) {
  if (!live) {
    const audio = createAudio();
    audio.startContext();
    live = {audio, engine: new MusicEngine(audio)};
    live.engine.setFrequency("always");
    setInterval(() => { live.audio.update(0.05); live.engine.update(0.05); }, 50);
  }
  await loaded(live.engine, theme);
  live.engine.setWish({theme, variant, urgent: true, explicit: true, world});
  return live.engine.stats();
}

window.musicHarness = {render, timeline, audition, themes: Object.keys(THEMES)};

/** The scored pieces (score.js), each in the places that play it: a button per theme and time of day (and world) that has one. */
const scoredList = document.getElementById("scored");
if (scoredList) for (const [id, theme] of Object.entries(THEMES)) for (const set of ["day", "night"]) for (const a of theme[set].filter(a => a.score)) {
  const b = document.createElement("button");
  b.textContent = `Clair de Lune: ${theme.name} (${set}${a.world ? `, ${a.world}` : ""})`;
  b.onclick = () => audition(id, set, a.world);
  scoredList.append(b);
}

const list = document.getElementById("themes");
if (list) for (const id of Object.keys(THEMES)) for (const variant of ["day", "night"]) {
  const b = document.createElement("button");
  b.textContent = `${THEMES[id].name} (${variant})`;
  b.onclick = () => audition(id, variant);
  list.append(b);
}
