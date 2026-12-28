/**
 * Dev page for src/game/audio.js: buttons for every sound and mood, sliders for volumes and ambience, and the offline
 * test suite (`window.runAudioTests()`), which renders every sound with an OfflineAudioContext and measures it.
 */
import {createAudio, loadSfxLibrary} from "../src/game/audio.js";
await loadSfxLibrary(); // the effect library is a chunk of its own; the measurements below need all of it

const SAMPLE_RATE = 44100;
const UPDATE_STEP = 1 / 60; // s of virtual time per audio.update() call in offline renders
const SFX_SECONDS = 5; // render window per sound effect
const MUSIC_SECONDS = 10;
const AMBIENCE_SECONDS = 5;
const TEST_FADE = 0.05; // music cross-fade used in tests, so 10 s windows are not mostly a fade-in
const TAIL_LEVEL = 0.001; // -60 dB
const TAIL_LIMIT = 4.5; // s; a sound still above -60 dB after this has not decayed inside its window
const ZERO_LEVEL = 0.002; // first and last samples must be below this
const MIN_PEAK = 0.01;
const ONSET_SECONDS = 0.003;
const ONSET_LIMIT = 0.25; // largest sample-to-sample step in the first 3 ms, as a fraction of the peak
const CLICK_WINDOW = 64; // samples of history for the mid-sound click detector
const CLICK_RATIO = 12;
const CLICK_MIN_STEP = 0.25;
const FFT_SIZE = 2048;
const MAX_FRAMES = 300;
const PLAY_BUDGET_MS = 1; // spec: play() must cost well under 1 ms
const SIMILAR_CENTROID = 0.12; // two materials whose spectral centroids are within 12% ...
const SIMILAR_TAIL = 0.25; // ... and whose lengths are within 25% ...
const SIMILAR_RMS = 0.2; // ... and whose loudness is within about 20% sound alike
const PLAY_COST_RUNS = 12;
const PLAY_COST_WARMUP = 4;
// Chrome's DynamicsCompressor starts with a heavy gain dip (about -13 dB for the first ~half second of a context), so sounds
// are rendered after this silent lead-in, as they would be in a running game.
const LEAD_SECONDS = 1;

// ---------------------------------------------------------------------------------------------------------------------
// Analysis
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Pure function. In-place radix-2 FFT of re/im (length a power of two).
 *
 * @example const re = new Float64Array([1, 0, 0, 0]), im = new Float64Array(4); fft(re, im); // re = [1, 1, 1, 1]
 */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/**
 * Pure function. Energy-weighted spectral centroid in Hz of mono samples [0, length).
 *
 * @param {Float32Array} mono
 * @example spectralCentroid(sineAt1kHz, 44100, sineAt1kHz.length) // about 1000
 */
function spectralCentroid(mono, sampleRate, length) {
  const hop = Math.max(FFT_SIZE / 2, Math.floor(length / MAX_FRAMES)), power = new Float64Array(FFT_SIZE / 2);
  const window = Float64Array.from({length: FFT_SIZE}, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT_SIZE));
  const re = new Float64Array(FFT_SIZE), im = new Float64Array(FFT_SIZE);
  for (let start = 0; start + FFT_SIZE <= Math.max(length, FFT_SIZE); start += hop) {
    for (let i = 0; i < FFT_SIZE; i++) { re[i] = (mono[start + i] || 0) * window[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < FFT_SIZE / 2; k++) power[k] += re[k] * re[k] + im[k] * im[k];
  }
  let num = 0, den = 0;
  for (let k = 1; k < FFT_SIZE / 2; k++) { num += k * power[k]; den += power[k]; }
  return den > 0 ? (num / den) * (sampleRate / FFT_SIZE) : 0;
}

/**
 * Pure function. Metrics of a rendered stereo buffer: peak, RMS over the audible part, time until the tail is below
 * -60 dB, non-finite sample count, first/last sample, onset step, mid-sound click count, spectral centroid, and the
 * left/right energy.
 *
 * @param {Float32Array} L - left channel
 * @param {Float32Array} R - right channel
 */
function analyse(L, R, sr) {
  const n = L.length;
  const mono = new Float32Array(n);
  let peak = 0, sumSq = 0, bad = 0, last = -1, energyL = 0, energyR = 0;
  for (let i = 0; i < n; i++) {
    const a = L[i], b = R[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) { bad++; continue; }
    const m = Math.max(Math.abs(a), Math.abs(b));
    peak = Math.max(peak, m);
    sumSq += (a * a + b * b) / 2; energyL += a * a; energyR += b * b;
    mono[i] = (a + b) / 2;
    if (m > TAIL_LEVEL) last = i;
  }
  const active = Math.max(last + 1, 1);
  let onset = 0;
  for (let i = 1; i < Math.min(n, Math.floor(ONSET_SECONDS * sr)); i++) onset = Math.max(onset, Math.abs(mono[i] - mono[i - 1]));
  let clicks = 0, history = 0;
  for (let i = 1; i < n; i++) {
    const d = Math.abs(mono[i] - mono[i - 1]);
    const average = history / Math.min(i, CLICK_WINDOW);
    if (i > CLICK_WINDOW && d > CLICK_MIN_STEP && d > CLICK_RATIO * (average + 0.005)) clicks++;
    history += d;
    if (i >= CLICK_WINDOW) history -= Math.abs(mono[i - CLICK_WINDOW + 1] - mono[i - CLICK_WINDOW]);
  }
  return {
    peak, rms: Math.sqrt(sumSq / active), tail: (last + 1) / sr, bad,
    first: Math.max(Math.abs(L[0]), Math.abs(R[0])), end: Math.max(Math.abs(L[n - 1]), Math.abs(R[n - 1])),
    onset: peak > 0 ? onset / peak : 0, clicks, centroid: spectralCentroid(mono, sr, active), energyL, energyR,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Offline rendering and the suite
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Command (renders audio). Builds a fresh audio object on an OfflineAudioContext, lets `setup` drive it, optionally
 * advances the virtual clock with update() (music, ambience), renders, and returns the metrics and timings.
 */
async function renderOffline({seconds, setup, dynamics = true, update = false}) {
  const lead = Math.round(LEAD_SECONDS * SAMPLE_RATE);
  const ctx = new OfflineAudioContext(2, lead + Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const audio = createAudio({context: ctx, seed: 1, dynamics, fadeSeconds: TEST_FADE});
  audio.startContext();
  audio.update(LEAD_SECONDS); // the sound starts after a silent lead-in (see LEAD_SECONDS)
  setup(audio);
  if (update) for (let t = 0; t < seconds; t += UPDATE_STEP) audio.update(UPDATE_STEP);
  const buffer = await ctx.startRendering();
  return {...analyse(buffer.getChannelData(0).subarray(lead), buffer.getChannelData(1).subarray(lead), buffer.sampleRate), audio};
}

/**
 * Command. Cost in ms of one play() call, warmed up: the median of the last plays out of several on a fresh object.
 */
function playCost(name) {
  const audio = createAudio({context: new OfflineAudioContext(2, SAMPLE_RATE, SAMPLE_RATE), seed: 1});
  audio.startContext();
  const times = [];
  for (let i = 0; i < PLAY_COST_RUNS; i++) {
    const t0 = performance.now();
    audio.play(name);
    times.push(performance.now() - t0);
  }
  return times.slice(PLAY_COST_WARMUP).sort((a, b) => a - b)[Math.floor((PLAY_COST_RUNS - PLAY_COST_WARMUP) / 2)];
}

/** Pure function. Fixed-width text of a number. @example fmt(0.12345, 3) // "0.123" */
const fmt = (x, digits) => x.toFixed(digits);

/**
 * Pure function. Problems of an effect render, as a list of strings (empty = pass).
 */
function sfxProblems(r, raw) {
  const out = [];
  if (r.peak >= 1) out.push("peak >= 1");
  if (r.peak <= MIN_PEAK) out.push("too quiet");
  if (r.bad) out.push(`${r.bad} non-finite`);
  if (r.tail > TAIL_LIMIT) out.push(`tail ${fmt(r.tail, 1)} s`);
  if (r.first > ZERO_LEVEL) out.push("first sample not 0");
  if (r.end > ZERO_LEVEL) out.push("last sample not 0");
  if (r.onset > ONSET_LIMIT) out.push("hard onset");
  if (r.clicks) out.push(`${r.clicks} clicks`);
  if (raw.peak >= 1) out.push(`raw peak ${fmt(raw.peak, 2)}`);
  return out;
}

/** Pure function. Problems of a music or ambience render (the first sample and loudness rules are the same). */
function loopProblems(r) {
  const out = [];
  if (r.peak >= 1) out.push("peak >= 1");
  if (r.peak <= MIN_PEAK) out.push("too quiet");
  if (r.bad) out.push(`${r.bad} non-finite`);
  if (r.first > ZERO_LEVEL) out.push("first sample not 0");
  if (r.clicks) out.push(`${r.clicks} clicks`);
  return out;
}

/**
 * Command (renders audio). Measures one sound effect: with and without the master dynamics, plus the cost of play().
 *
 * @returns {object} one row of the effect table
 */
async function measureSfx(name) {
  const r = await renderOffline({seconds: SFX_SECONDS, setup: a => a.play(name)});
  const raw = await renderOffline({seconds: SFX_SECONDS, setup: a => a.play(name), dynamics: false});
  return {name, peak: r.peak, rawPeak: raw.peak, rms: r.rms, tail: r.tail, bad: r.bad, centroid: r.centroid, onset: r.onset, clicks: r.clicks, first: r.first, end: r.end, playMs: playCost(name), problems: sfxProblems(r, raw)};
}

/** Command (renders audio). Measures the effects whose names match a pattern and lists look-alike materials among them. For tuning. */
window.runSfxSubset = async pattern => {
  const rows = [];
  for (const name of createAudio().names.filter(n => new RegExp(pattern).test(n))) rows.push(await measureSfx(name));
  return {rows, distinct: materialsDistinct(rows)};
};

/** Command. Runs every offline test. Returns {sfx, music, ambience, api, summary}. Also stored in window.__audioResults. */
async function runAudioTests(log = () => {}) {
  const sfxNames = createAudio().names;
  const sfx = [], music = [], ambience = [], api = [];
  const playTimes = [];
  for (const name of sfxNames) {
    const row = await measureSfx(name);
    playTimes.push(row.playMs);
    sfx.push(row);
    log(`sfx ${name} ${row.problems.join(", ") || "ok"}`);
  }
  const moods = createAudio().moods.filter(m => m !== "off");
  const variants = moods.flatMap(m => (m === "combat" ? [[m, 0], [m, 0.5], [m, 1]] : [[m, 0.5]]));
  for (const [mood, intensity] of variants) {
    const r = await renderOffline({seconds: MUSIC_SECONDS, update: true, setup: a => a.setMusic({mood, intensity})});
    const problems = loopProblems(r);
    music.push({name: intensity === 0.5 ? mood : `${mood}@${intensity}`, peak: r.peak, rms: r.rms, bad: r.bad, centroid: r.centroid, clicks: r.clicks, first: r.first, problems});
    log(`music ${mood}@${intensity} ${problems.join(", ") || "ok"}`);
  }
  for (const layer of createAudio().ambienceLayers) {
    const r = await renderOffline({seconds: AMBIENCE_SECONDS, update: true, setup: a => a.setAmbience({[layer]: 1})});
    const problems = loopProblems(r);
    ambience.push({name: layer, peak: r.peak, rms: r.rms, bad: r.bad, centroid: r.centroid, clicks: r.clicks, first: r.first, problems});
    log(`ambience ${layer} ${problems.join(", ") || "ok"}`);
  }
  api.push(...await apiTests(), materialsDistinct(sfx));
  const failing = [...sfx, ...music, ...ambience, ...api].filter(r => r.problems.length);
  const maxPlay = Math.max(...playTimes);
  const meanPlay = playTimes.reduce((a, b) => a + b, 0) / playTimes.length;
  const summary = {
    sfxCount: sfx.length, musicCount: music.length, ambienceCount: ambience.length, apiCount: api.length, failing: failing.map(f => `${f.name}: ${f.problems.join(", ")}`),
    peakMax: Math.max(...sfx.map(s => s.peak)), rawPeakMax: Math.max(...sfx.map(s => s.rawPeak)), peakMin: Math.min(...sfx.map(s => s.peak)),
    tailMax: Math.max(...sfx.map(s => s.tail)), nanTotal: [...sfx, ...music, ...ambience].reduce((a, s) => a + s.bad, 0),
    playMsMean: meanPlay, playMsMax: maxPlay, playBudgetMs: PLAY_BUDGET_MS,
  };
  const results = {sfx, music, ambience, api, summary};
  window.__audioResults = results;
  return results;
}

/**
 * Pure function. Test result listing pairs of materials that sound alike in the same mode (centroid, length and loudness
 * all within the SIMILAR_* limits).
 *
 * @param {{name: string, centroid: number, tail: number, rms: number}[]} sfx - rows of the effect table
 * @example materialsDistinct([{name: "dig_a", centroid: 100, tail: 0.1, rms: 0.1}, {name: "dig_b", centroid: 105, tail: 0.1, rms: 0.1}]).problems // ["dig_a ~ dig_b"]
 */
function materialsDistinct(sfx) {
  const similar = [];
  for (const mode of ["dig", "break", "place", "step"]) {
    const rows = sfx.filter(s => s.name.startsWith(`${mode}_`));
    rows.forEach((a, i) => rows.slice(i + 1).forEach(b => {
      const close = (x, y, limit) => Math.abs(Math.log(x / y)) < limit;
      if (close(a.centroid, b.centroid, SIMILAR_CENTROID) && close(a.tail + 0.05, b.tail + 0.05, SIMILAR_TAIL) && close(a.rms, b.rms, SIMILAR_RMS)) similar.push(`${a.name} ~ ${b.name}`);
    }));
  }
  return {name: "materials sound different", problems: similar};
}

/** Command. Behaviour tests of the API: errors, no-ops before startContext, distance, panning, the voice cap, determinism. */
async function apiTests() {
  const out = [];
  const check = (name, problems) => out.push({name, problems: problems.filter(Boolean)});
  const fresh = new Audio_();
  let threw = false;
  try { fresh.play("no_such_sound"); } catch (e) { threw = /unknown sound/.test(e.message); }
  check("unknown name throws", [!threw && "did not throw"]);
  check("no AudioContext before startContext", [fresh.context !== null && "context exists"]);
  fresh.play("jump"); fresh.setAmbience({wind: 1}); fresh.setMusic({mood: "meadow"}); fresh.setListener({x: 0, y: 0, z: 0, yaw: 0}); fresh.update(0.016);
  check("calls before startContext are no-ops", [fresh.context !== null && "context created"]);
  let moodThrew = false;
  try { fresh.setMusic({mood: "nope"}); } catch { moodThrew = true; }
  check("unknown mood throws", [!moodThrew && "did not throw"]);

  const far = await renderOffline({seconds: 1, setup: a => { a.setListener({x: 0, y: 0, z: 0, yaw: 0}); a.play("break_stone", {x: 60, y: 0, z: 0}); }});
  check("silent past 48 blocks", [far.peak > 0 && `peak ${far.peak}`]);
  const near = await renderOffline({seconds: 1, setup: a => { a.setListener({x: 0, y: 0, z: 0, yaw: 0}); a.play("break_stone", {x: 5, y: 0, z: 0}); }});
  const mid = await renderOffline({seconds: 1, setup: a => { a.setListener({x: 0, y: 0, z: 0, yaw: 0}); a.play("break_stone", {x: 30, y: 0, z: 0}); }});
  check("distance attenuates", [!(mid.peak < near.peak * 0.5) && `near ${fmt(near.peak, 3)} mid ${fmt(mid.peak, 3)}`]);
  check("sound to the right pans right", [!(near.energyR > near.energyL * 3) && `L ${fmt(near.energyL, 4)} R ${fmt(near.energyR, 4)}`]);
  const turned = await renderOffline({seconds: 1, setup: a => { a.setListener({x: 0, y: 0, z: 0, yaw: Math.PI}); a.play("break_stone", {x: 5, y: 0, z: 0}); }});
  check("turning around swaps sides", [!(turned.energyL > turned.energyR * 3) && `L ${fmt(turned.energyL, 4)} R ${fmt(turned.energyR, 4)}`]);
  const ahead = await renderOffline({seconds: 1, setup: a => { a.setListener({x: 0, y: 0, z: 0, yaw: 0}); a.play("break_stone", {x: 0, y: 0, z: -5}); }});
  check("sound ahead is centred", [Math.abs(ahead.energyL - ahead.energyR) > 0.05 * (ahead.energyL + ahead.energyR) && `L ${fmt(ahead.energyL, 4)} R ${fmt(ahead.energyR, 4)}`]);
  const quiet = await renderOffline({seconds: 1, setup: a => a.play("break_stone", {volume: 0.25})});
  const loud = await renderOffline({seconds: 1, setup: a => a.play("break_stone", {volume: 1})});
  check("volume option scales", [!(quiet.peak < loud.peak * 0.4) && `${fmt(quiet.peak, 3)} vs ${fmt(loud.peak, 3)}`]);
  const low = await renderOffline({seconds: 1, setup: a => a.play("break_wood", {pitch: 0.7})});
  const high = await renderOffline({seconds: 1, setup: a => a.play("break_wood", {pitch: 1.5})});
  check("pitch option shifts the spectrum", [!(high.centroid > low.centroid * 1.2) && `${fmt(low.centroid, 0)} vs ${fmt(high.centroid, 0)}`]);
  const capped = await renderOffline({seconds: 2, setup: a => { for (let i = 0; i < 100; i++) a.play("break_stone"); }});
  check("100 simultaneous sounds stay under 1.0 peak", [capped.peak >= 1 && `peak ${capped.peak}`, capped.bad && "non-finite"]);
  let voiceCount = 0;
  await renderOffline({seconds: 1, setup: a => { for (let i = 0; i < 100; i++) a.play("break_stone"); voiceCount = a.stats().voices; }});
  check("voice cap is 32", [voiceCount > 32 && `${voiceCount} voices`]);
  const a1 = await renderOffline({seconds: 1, setup: a => a.play("step_grass")});
  const a2 = await renderOffline({seconds: 1, setup: a => a.play("step_grass")});
  check("same seed repeats a sound", [a1.peak !== a2.peak && `${a1.peak} vs ${a2.peak}`]);
  const started = await renderOffline({seconds: MUSIC_SECONDS, update: true, setup: a => a.setMusic({mood: "meadow"})});
  check("setMusic before the first update starts music", [started.peak < MIN_PEAK && "silent"]);
  const switched = await renderOffline({seconds: MUSIC_SECONDS, update: true, setup: a => { a.setMusic({mood: "meadow"}); a.setMusic({mood: "off"}); }});
  check("setMusic off is silent", [switched.peak > 0 && `peak ${switched.peak}`]);
  return out;
}

/** Query. A fresh, locked audio object (kept in a function so the test can show nothing runs before startContext). */
function Audio_() { return createAudio(); }

window.runAudioTests = runAudioTests;

// ---------------------------------------------------------------------------------------------------------------------
// Interactive page
// ---------------------------------------------------------------------------------------------------------------------

const audio = createAudio();
window.audio = audio;
const app = document.getElementById("app"), statusEl = document.getElementById("status"), unlockButton = document.getElementById("startContext");

/** Command. Creates an element: h("button", {onclick}, "text"). */
function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

/** Command. A labelled slider that calls onInput(value). */
function slider(label, min, max, value, step, onInput) {
  const input = h("input", {type: "range", min, max, value, step});
  const text = h("span", {}, String(value));
  input.addEventListener("input", () => { text.textContent = input.value; onInput(Number(input.value)); });
  return h("label", {}, label, input, text);
}

const state = {pitch: 1, positional: false, x: 8, mood: "off"};
const section = (title, ...children) => { app.append(h("h2", {}, title), h("div", {className: "row"}, ...children)); };

unlockButton.addEventListener("click", () => { statusEl.textContent = audio.startContext() ? "running" : "starting"; });
addEventListener("pointerdown", () => audio.startContext(), {once: false});

const channels = ["master", "sfx", "music", "ambience"];
section("Volume", ...channels.map(c => slider(c, 0, 1, c === "master" ? 0.8 : c === "sfx" ? 1 : c === "music" ? 0.6 : 0.7, 0.01, v => audio.setVolumes({[c]: v}))));
section("Ambience", ...audio.ambienceLayers.map(n => slider(n, 0, 1, 0, 0.01, v => audio.setAmbience({[n]: v}))));
const moodButtons = audio.moods.map(m => h("button", {textContent: m, onclick: () => {
  state.mood = m; audio.setMusic({mood: m});
  for (const b of moodButtons) b.classList.toggle("on", b.textContent === m);
}}));
section("Music", ...moodButtons, slider("intensity", 0, 1, 0.5, 0.01, v => audio.setMusic({intensity: v})));
section("Effect options",
  slider("pitch", 0.5, 2, 1, 0.01, v => { state.pitch = v; }),
  slider("listener yaw", -3.14, 3.14, 0, 0.01, yaw => audio.setListener({x: 0, y: 0, z: 0, yaw})),
  h("label", {}, "positional", h("input", {type: "checkbox", onchange: e => { state.positional = e.target.checked; }})),
  slider("x offset", -50, 50, 8, 1, v => { state.x = v; }));
audio.setListener({x: 0, y: 0, z: 0, yaw: 0});

const groups = [
  ["Blocks", n => /^(dig|break|place|step)_/.test(n)],
  ["Creatures", n => n.startsWith("mob_")],
  ["Guns", n => n.startsWith("gun_") || n === "hit_marker" || n.startsWith("impact_")],
  ["Player and world", () => true],
];
const used = new Set();
for (const [title, test] of groups) {
  const names = audio.names.filter(n => !used.has(n) && test(n));
  names.forEach(n => used.add(n));
  const row = names.map(n => h("button", {textContent: n, onclick: () => {
    audio.play(n, {pitch: state.pitch, ...(state.positional ? {x: state.x, y: 0, z: 0} : {})});
  }}));
  section(`${title} (${names.length})`, ...row);
}

const results = h("div", {id: "summary"}), table = h("div");
section("Offline tests", h("button", {textContent: "Run tests", onclick: async () => {
  results.textContent = "running...";
  const r = await runAudioTests();
  results.textContent = JSON.stringify(r.summary, null, 2);
  table.replaceChildren(resultTable(r));
}}));
app.append(results, table);

/** Command. Builds the results table element. */
function resultTable(r) {
  const rows = [...r.sfx.map(s => ["sfx", s]), ...r.music.map(s => ["music", s]), ...r.ambience.map(s => ["ambience", s])];
  const head = h("tr", {}, ...["kind", "name", "peak", "raw peak", "rms", "tail s", "centroid Hz", "problems"].map(t => h("th", {}, t)));
  const body = rows.map(([kind, s]) => h("tr", {className: s.problems.length ? "fail" : ""},
    ...[kind, s.name, fmt(s.peak, 3), s.rawPeak === undefined ? "" : fmt(s.rawPeak, 3), fmt(s.rms, 4), s.tail === undefined ? "" : fmt(s.tail, 2), fmt(s.centroid, 0), s.problems.join(", ")].map(t => h("td", {}, t))));
  return h("table", {}, head, ...body);
}

let last = performance.now();
/** Command. Frame loop: feeds the camera-less listener and runs audio.update. */
function frame(time) {
  audio.update(Math.min((time - last) / 1000, 0.25));
  last = time;
  const s = audio.stats();
  statusEl.textContent = `${s.state}, ${s.voices} voices`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
