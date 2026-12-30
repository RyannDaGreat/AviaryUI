// Whoosh, measured as sound: renders the game's own whoosh graph (sound/whoosh.js on createAudio, default volumes) offline in headless Chrome,
// driven by the frame parameters of sound/whoosh_map.js for block layouts and events (and, with --recorded, parameters recorded in the real game),
// and checks it objectively: BUZZ (no tone standing out of the noise), ROUGHNESS (no rattle in the 20-150 Hz modulation band), CLICKS (no jump
// in the gain, at slider moves, teleports, pause and resume, a block placed), LEVEL (peak under -1 dBFS), RIDE (each pass stands 6 dB over the coaster in its band and lifts the level 4 dB) and SHAPE (one pass
// lasts and sweeps as the physics says). No human has listened: these are meters, not ears.
// Run: NODE_PATH=<node_modules with puppeteer> node tests/whoosh_audio.mjs [--out dir (WAVs + numbers.json)] [--recorded file.json]   Exit 1 on a failed check.
import {writeFileSync, readFileSync, mkdirSync} from "node:fs";
import {join} from "node:path";
import {withAudioPage} from "./helpers/audio_page.mjs";
import {LAYOUTS, fly, worldOf, wallAt, veeWall, range} from "./helpers/whoosh_layouts.mjs";
import {SOUND_SPEED, SPEED_REF} from "../src/game/sound/whoosh_map.js";

const SR = 48000;
/**
 * Thresholds, each with its reason.
 * BUZZ_DB: a spectral line this far over the median of its third-octave is a tone in the noise; tonal-noise rules (ECMA-74 prominence ratio,
 *   ISO 1996-2) call a tone prominent from about 9 dB. The comb of a real echo gives broad ripples of about 3 to 4 dB.
 * ROUGH_DEPTH: amplitude modulation in 20-150 Hz (the band heard as rattle or buzz) deeper than 10 percent is where roughness starts to be heard.
 * CLICK_STEP: the largest change of the applied gain from one sample to the next, as a share of the scenario's top gain. The graph's fastest
 *   glide (30 ms) moves at most 1/1440 of a step per sample; a click is a step in one sample (share 1). 0.005 leaves room for overlapping glides.
 *   Steps under SILENCE (a 16-bit file's last bit) are not counted: Chrome ends a glide toward 0 by setting 0 once it is about 1e-6 away.
 * HF_BURST_DB: a 2 ms window whose share of energy above 12 kHz is this far over the median share is a click in the noise render (the whoosh
 *   has little there; a click is a burst of highs, a swell is not).
 * PEAK_DBFS: the whoosh alone, at each scene's setting and without the game's limiter, peaks under this (-1 dBFS: no clipping, a hard limit of
 *   the output). The old caps (the ride wind + 5 dB, under a full gale) kept the whoosh masked and are gone: the owner could not hear it.
 * SHAPE_FACTOR: one pass's half-level length within this factor of the physics' (size + 2 d) / speed.
 */
const BUZZ_DB = 9, ROUGH_DEPTH = 0.1, CLICK_STEP = 0.005, HF_BURST_DB = 12, PEAK_DBFS = -1, SHAPE_FACTOR = 2;
/** Gain below which a render counts as silence (a 16-bit file's last bit is 3e-5). */
const SILENCE = 3e-5;
/** Peak of the `_loud` copies written for listening (-6 dBFS): the game's level is far lower, and 16 bits would lose a quiet sound's detail. */
const LISTEN_PEAK = 0.5;
/** Renders of each kind for the audio-thread cost; the fastest counts (other work on the machine only slows a render down). */
const COST_RUNS = 5;
/**
 * The moving comb. Stepped wall: windows of VEE_WIN s (one step of the wall, 20 blocks at 20 b/s); the graph's delay must span at least
 * VEE_SPAN over the flight, and each window's comb depth at its delay and at VEE_MISMATCH times it is printed (the comb is kept under 3 dB on
 * purpose, COMB_DB, too shallow to place in one second of noise). In the sound: a wall 0.5 and a wall 1.5 blocks away, 4 s each, must each
 * have a comb VEE_MATCH_DB deeper at its own delay than at the other's: the notches are where the distance puts them.
 */
const VEE_WIN = 1, VEE_MISMATCH = [0.8, 1.25], VEE_MATCH_DB = 0.5, VEE_SPAN = 0.015;
/**
 * Separate posts: SPARSE_PITCH blocks apart; the first SKIP_MS of the render is skipped (the flight starts beside a post); between two swells
 * the gain must fall to SPARSE_DIP of the lower peak (half: the two are heard as two, not one ripple).
 */
const SPARSE_PITCH = 10, SKIP_MS = 500, SPARSE_DIP = 0.5;
/** The return after a pause may be no quicker than this share of the fade-out (the same time constant gives 1; room for frame timing). */
const PAUSE_RISE_SHARE = 0.8;
/** Seconds rendered after the last frame: whoosh.js's dead-man fade starts HOLD 0.3 s after it and is gone (5 time constants of 0.1 s) by 0.8 s. */
const TAIL_S = 1;
/**
 * The standing comb (a second judge's method): per COMB_WIN s window, the power at the comb's peaks k / tau over its notches (k - 1/2) / tau, for
 * the peaks under COMB_TOP_HZ, in dB, averaged over k; tau is the graph's nearest echo delay in that window. A real car pass measured 0 to 2 dB;
 * a scene whose median window is over COMB_DB is heard as a hollow pitch at 1 / tau. COMB_SEG-sample Welch spectra (11.7 Hz bins at 48 kHz),
 * power read as the mean of the bins within COMB_BINS of each frequency.
 */
const COMB_WIN = 0.5, COMB_TOP_HZ = 1500, COMB_DB = 3, COMB_SEG = 4096, COMB_BINS = 1;
/**
 * COMB, judge 2's second meter: the long-average spectrum of the whole steady part (Welch: Hann segments of COMB_LONG_SEG samples, half
 * overlap) in dB, minus its own running median over COMB_LONG_MEDIAN bins (about 440 Hz: wider than a 4.4 ms comb's 227 Hz tooth spacing, so
 * the ripple survives); depth at a delay tau = the mean over the teeth k = 1..COMB_LONG_TEETH inside COMB_LONG_BAND of residual(k / tau) -
 * residual((k + 0.5) / tau). Checked at both echo paths' delays, limit COMB_DB.
 */
const COMB_LONG_SEG = 16384, COMB_LONG_MEDIAN = 151, COMB_LONG_BAND = [100, 1500], COMB_LONG_TEETH = 6;
/**
 * LOOP: the noise must not repeat. A steady tunnel of LOOP_SCENE_S seconds (from 1 s, after the fade-in); its waveform correlated with itself at
 * every lag from LOOP_LAGS[0] to LOOP_LAGS[1] seconds, and the left ear's with the right ear's at every lag in that range both ways, must show
 * no peak over LOOP_SIGMA times the scan's own noise (each lag's value scaled by the square root of its overlap, so a long lag's larger
 * scatter counts the same). The shared 2 s loop gave +0.58 at 2.000 s. LOOP_DECIMATE: samples averaged into one (48 kHz -> 12 kHz, the whoosh
 * is under 3.2 kHz) so the FFT stays 2^21 long. LOOP_EAR_R: the ears' own noises (unmixed from the two channels with the equal-power pan law of
 * EAR_PAN 0.6: cos 18 and sin 18 degrees) correlated at lag 0 must stay under this.
 */
const LOOP_SCENE_S = 60, LOOP_LAGS = [0.5, 30], LOOP_SIGMA = 6, LOOP_DECIMATE = 4, LOOP_EAR_R = 0.1, PAN_NEAR = Math.cos(Math.PI / 10), PAN_FAR = Math.sin(Math.PI / 10);

/**
 * RIDE: a coaster's own sound (the ride voice) is sent into the whoosh, and the whoosh's rush (sound/whoosh.js) swells on each pass. The bar
 * (the owner could not hear the old whoosh, which this test once required to be 8-15 dB UNDER the ride): on a pass, at the default setting,
 * the whoosh's part (on minus off) is at least RIDE_BAND_DB over the ride in RIDE_BAND (Hann windows of RIDE_FFT samples), and the whole
 * level of a RIDE_WIN window rises at least RIDE_RISE_DB over the same render with the Whoosh at 0. Only windows where the ride sounds count
 * (within RIDE_BED_RANGE_DB of its loudest window). "steady" rides (a tunnel or wall all the way, no pass) are a soft air, not a hiss: the rush is present in its
 * band (at least 0 dB over the ride there) but lifts the whole level at most RIDE_STEADY_RISE_DB (no more than the least a pass must give; measured: a steady tunnel 3.3 dB, its mouth 13.5) from STEADY_FROM_S on (0.5 s fade-in plus 4 time constants of the pass follower; a pass lifts it RIDE_RISE_DB or more). The "top" render: the Whoosh at the top of
 * the slider (2 x the default), through the game's compressor and limiter, peaks under PEAK_DBFS. RIDE_OPEN_DB: in the open the whoosh's
 * part is at least this far under the ride (absent). All invented values, not approved by the owner. RIDE_SAME: with the Whoosh at 0
 * the ride sounds as before the send, sample by sample, to this (float sums in another order). RIDE_ROUGH_ADD: the whoosh adds at most a
 * fifth of ROUGH_DEPTH (an audible rattle) to the ride's own 20-150 Hz modulation; RIDE_BUZZ_ADD: and at most this many dB to its most
 * prominent tone. RIDE_FLAT: the voice's state off the curves, as wind_sources.mjs rideAt uses it.
 */
const RIDE_BAND_DB = 6, RIDE_RISE_DB = 4, RIDE_STEADY_RISE_DB = RIDE_RISE_DB, STEADY_FROM_S = 1.5, RIDE_BAND = [1500, 6000], RIDE_FFT = 4096, RIDE_BED_RANGE_DB = 20, RIDE_OPEN_DB = 40, RIDE_WIN = 0.1, RIDE_SAME = 1e-6, RIDE_ROUGH_ADD = 0.02, RIDE_BUZZ_ADD = 1;
const RIDE_FLAT = {vertical: 1, lateral: 0, slopeDown: 0, curvature: 0, upY: 1, onChain: false, liftSpeed: 3.2, brake: 0};

const args = process.argv.slice(2), arg = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const OUT = arg("--out"), RECORDED = arg("--recorded"), RIDE = arg("--ride"); // --ride: a whole ride recorded in the game (ride voice state per frame), checked as the synthetic rides are
if (OUT) mkdirSync(OUT, {recursive: true});
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const db = x => 20 * Math.log10(Math.max(x, 1e-12));

// ----- scenarios: frame parameters from the pure model -----
const pauseGap = (frames, from, to) => frames.filter(f => f.t < from || f.t >= to); // no update comes between from and to (a hidden tab)
const wallFrom = (t0, wall) => t => (t < t0 ? LAYOUTS.open : wall); // a wall is built next to the line at t0 (a block placed)
const builtWall = worldOf(wallAt(-1));
/** The stepped wall: one block farther every VEE_RUN blocks, out to VEE_STEPS (5.5 blocks: the tilted rays still reach it within REACH 8). */
const VEE_RUN = 20, VEE_STEPS = 5, VEE = worldOf(veeWall(0, VEE_RUN, VEE_STEPS));
const SCENES = {
  still: {frames: fly(LAYOUTS.tunnel, 0, {seconds: 4, z0: 0}), label: "standing still in a tunnel"},
  walk: {frames: fly(LAYOUTS.tunnel, 4.4, {seconds: 4, z0: 0}), label: "walking through a tunnel (4.4 b/s)"},
  sprintFly: {frames: fly(LAYOUTS.rowLeft, 22, {seconds: 6}), label: "sprint-flying (22 b/s) beside a low rail on the left", speed: 22},
  onePass20: {frames: fly(LAYOUTS.oneBlock, 20, {seconds: 4, z0: 40}), label: "one block passed on the left at 20 b/s, 0.5 block away"},
  ...Object.fromEntries([5, 10, 20, 40].map(v => [`posts${v}`, {frames: fly(LAYOUTS.postsLeft, v, {seconds: 5}), label: `posts every 2 blocks on the left at ${v} b/s`, speed: v}])),
  ...Object.fromEntries([5, 10, 20, 40].map(v => [`rail${v}`, {frames: fly(LAYOUTS.rowLeft, v, {seconds: 5}), label: `a 1-block-pitch row (a low rail) on the left at ${v} b/s`, speed: v}])),
  ...Object.fromEntries([20, 40].map(v => [`sparse${v}`, {frames: fly(LAYOUTS.postsSparse, v, {seconds: 5}), label: `posts every 10 blocks on the left at ${v} b/s`, speed: v}])),
  vee20: {frames: fly(VEE, 20, {seconds: 11, z0: VEE_RUN * (VEE_STEPS + 0.5)}), label: `a stepped wall on the left at 20 b/s: ${VEE_STEPS + 0.5} blocks away, nearing to 0.5, going away again`, speed: 20},
  wall30: {frames: fly(LAYOUTS.wallLeft, 30, {seconds: 5}), label: "a wall on the left at 30 b/s", speed: 30},
  wallFar30: {frames: fly(worldOf(wallAt(-2)), 30, {seconds: 5}), label: "a wall 1.5 blocks away on the left at 30 b/s", speed: 30},
  tunnel30: {frames: fly(LAYOUTS.tunnel, 30, {seconds: 5}), label: "a tunnel at 30 b/s", speed: 30},
  tunnel52: {frames: fly(LAYOUTS.tunnel, 52, {seconds: 5}), label: "a tunnel at a coaster's top speed (52 b/s)", speed: 52},
  steady60: {frames: fly(LAYOUTS.tunnel, 30, {seconds: LOOP_SCENE_S, z0: 1100}), label: `a tunnel at 30 b/s for ${LOOP_SCENE_S} s (the noise must not repeat)`, speed: 30},
  fall55: {frames: fly(LAYOUTS.wallLeft, t => Math.min(55, 30 * t), {seconds: 6}), label: "a fall beside a cliff, from rest to terminal speed (55 b/s)", speed: 55},
  slider: {frames: fly(LAYOUTS.tunnel, 30, {seconds: 6, setting: t => (t < 2 ? 0.5 : t < 3 ? 1 : t < 4 ? 0 : 0.5)}), label: "tunnel at 30 b/s, the Whoosh slider jumps 50 -> 100 -> 0 -> 50 %", events: true},
  teleport: {frames: fly(LAYOUTS.tunnel, 40, {seconds: 5, teleportAt: 2.5}), label: "tunnel at 40 b/s, a teleport at 2.5 s", events: true},
  pause: {frames: pauseGap(fly(LAYOUTS.tunnel, 40, {seconds: 6}), 2, 4), label: "tunnel at 40 b/s, the frames stop for 2 s (hidden tab) and come back", events: true},
  blockPlaced: {frames: fly(LAYOUTS.open, 30, {seconds: 5, at: wallFrom(2.5, builtWall)}), label: "open sky at 30 b/s, a wall appears on the left at 2.5 s", events: true},
};
if (RECORDED) for (const [name, rec] of Object.entries(JSON.parse(readFileSync(RECORDED, "utf8")))) SCENES[`game_${name}`] = {frames: rec.frames, label: `recorded in the game: ${rec.label}`, recorded: true};
const secondsOf = s => s.frames[s.frames.length - 1].t + TAIL_S;
/** Pure function. Frames of `fly` with the ride voice's state at the frame's speed. @example withRide(fly(LAYOUTS.open, 40))[0].ride.speed // 40 */
const withRide = frames => frames.map(f => ({...f, ride: {...RIDE_FLAT, speed: f.p.speed}}));
/** A tunnel from z -100 to -40 (walls x -1 and 1, floor and roof round the ear at y 10.5), and wooden supports: posts y 5..13 every 6 blocks on the left. */
const TUNNEL_MOUTH = range(-100, -40).flatMap(z => [...range(9, 12).flatMap(y => [[-1, y, z], [1, y, z]]), [0, 8, z], [-1, 13, z], [0, 13, z], [1, 13, z]]);
const SUPPORTS = range(-30, 30).flatMap(i => range(5, 13).map(y => [-1, y, 6 * i]));
const RIDES = {
  rideSparse40: {frames: withRide(fly(LAYOUTS.postsSparse, 40, {seconds: 5})), surface: "steel", label: "a coaster at 40 b/s past posts 10 blocks apart on the left", passes: null}, // null: numbers only (one post's swell lasts about 50 ms)
  rideTunnelMouth52: {frames: withRide(fly(worldOf(TUNNEL_MOUTH), 52, {seconds: 4, z0: -10})), surface: "steel", label: "a coaster at 52 b/s into and out of a tunnel", passes: true},
  rideSupports30: {frames: withRide(fly(worldOf(SUPPORTS), 30, {seconds: 4})), surface: "wood", label: "a wooden coaster at 30 b/s past supports 6 blocks apart on the left", passes: true},
  rideTunnel52: {frames: withRide(fly(LAYOUTS.tunnel, 52, {seconds: 5})), surface: "steel", label: "a coaster at 52 b/s inside a long tunnel", passes: "steady", comb: true},
  rideWoodWall30: {frames: withRide(fly(LAYOUTS.wallLeft, 30, {seconds: 5})), surface: "wood", label: "a wooden coaster at 30 b/s beside a long wall (more clacks)", passes: "steady", comb: true},
  rideOpen40: {frames: withRide(fly(LAYOUTS.open, 40, {seconds: 4})), surface: "steel", label: "a coaster at 40 b/s in the open", passes: false},
};
if (RIDE) { const r = JSON.parse(readFileSync(RIDE, "utf8")); RIDES.rideGame = {frames: r.frames.filter(f => f.ride), surface: r.surface, label: `recorded in the game: ${r.coaster}, ${r.ended}`, passes: null, perSecond: true, comb: true}; }

// ----- render in the browser -----
const fromBase64 = s => { const b = Buffer.from(s, "base64"); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const R = await withAudioPage(async page => {
  const out = {scenes: {}, ride: {}};
  for (const [name, s] of Object.entries(SCENES)) {
    const job = {frames: s.frames.map(f => ({t: f.t, p: f.p, setting: f.setting})), seconds: secondsOf(s)};
    const [noise, env, comb] = await page.evaluate(async j => {
      const W = await import("/tests/helpers/whoosh_render.mjs");
      return [await W.renderWhoosh(j), await W.renderWhoosh({...j, mode: "envelope"}), await W.renderWhoosh({...j, mode: "comb"})];
    }, job);
    out.scenes[name] = {noise: {L: fromBase64(noise.L), R: fromBase64(noise.R), loud: noise.loud, renderMs: noise.renderMs}, env: {L: fromBase64(env.L), R: fromBase64(env.R)}, comb: {L: fromBase64(comb.L), R: fromBase64(comb.R)}}; // comb: the rush muted, for the comb and echo checks (the rush has no comb and would bury it)
  }
  out.rides = {};
  for (const [name, s] of Object.entries(RIDES)) {
    const job = {frames: s.frames.map(f => ({t: f.t, p: f.p, setting: f.setting, ride: f.ride})), seconds: secondsOf(s), surface: s.surface};
    const rs = await page.evaluate(async j => {
      const W = await import("/tests/helpers/whoosh_render.mjs");
      return [await W.renderRide({...j, mode: "on"}), await W.renderRide({...j, mode: "off"}), await W.renderRide({...j, mode: "bare"}), await W.renderRide({...j, mode: "top"})];
    }, job);
    const [on, off, bare, top] = rs.map(r => ({L: fromBase64(r.L), R: fromBase64(r.R)}));
    out.rides[name] = {on, off, bare, top};
  }
  out.cost = await page.evaluate(async COST_RUNS => { // render time of 20 s with and without the whoosh graph (the game's buses and reverbs run in both)
    const W = await import("/tests/helpers/whoosh_render.mjs"), p = {L: {gain: 0.01, delay: 0.005, highpass: 200}, R: {gain: 0.01, delay: 0.004, highpass: 200}, colour: 2000, speed: 30}; // speed: whoosh.js sets the rush band from it
    const frames = Array.from({length: 1200}, (_, i) => ({t: i / 60, p, setting: 0.5})), runs = {none: [], noise: []};
    await W.renderWhoosh({frames, seconds: 20, mode: "noise"}); // warm-up: the first render pays for compiling
    for (let i = 0; i < COST_RUNS; i++) for (const mode of Object.keys(runs)) runs[mode].push((await W.renderWhoosh({frames, seconds: 20, mode})).renderMs);
    return {none: Math.min(...runs.none), whoosh: Math.min(...runs.noise), seconds: 20, runs};
  }, COST_RUNS);
  out.ref = await page.evaluate(async speeds => {
    const W = await import("/tests/helpers/wind_sources.mjs"), {WIND_GALE_LEVEL} = await import("/src/game/sound/windlevel.js");
    const flat = {speed: 0, vertical: 1, lateral: 0, slopeDown: 0, curvature: 0, upY: 1, onChain: false, liftSpeed: 3.2, brake: 0}, ride = {};
    for (const v of speeds) ride[v] = (await W.rideAt({...flat, speed: v}, true)).loud;
    return {ride, gale: (await W.ambienceWindAt(WIND_GALE_LEVEL)).loud};
  }, [20, 30, 40, 52, 55]);
  return out;
});

// ----- analysis (pure functions) -----
/** Pure function. In-place radix-2 FFT of re/im (length a power of 2). */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}
/** Pure function. Welch power spectrum (Hann, 50 % overlap) of x: Float64Array of n/2 bin powers, bin width SR / n. */
function welch(x, n = 8192) {
  const out = new Float64Array(n / 2), win = Float64Array.from({length: n}, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  let count = 0;
  for (let s = 0; s + n <= x.length; s += n / 2, count++) {
    const re = Float64Array.from({length: n}, (_, i) => x[s + i] * win[i]), im = new Float64Array(n);
    fft(re, im);
    for (let k = 0; k < n / 2; k++) out[k] += re[k] * re[k] + im[k] * im[k];
  }
  return out.map(p => p / Math.max(1, count));
}
/** Pure function. Largest dB by which a spectral bin (100 Hz..8 kHz) stands over the median of its third-octave, and where. */
function buzzProminence(x) {
  const n = 8192, P = welch(x, n), hz = k => k * SR / n;
  let worst = {db: -Infinity, hz: 0};
  for (let k = Math.ceil(100 * n / SR); k < 8000 * n / SR; k++) {
    const lo = Math.floor(k / 2 ** (1 / 6)), hi = Math.ceil(k * 2 ** (1 / 6)), band = Array.from(P.subarray(lo, hi + 1)).sort((a, b) => a - b), med = band[band.length >> 1];
    const d = 10 * Math.log10(P[k] / med);
    if (d > worst.db) worst = {db: d, hz: hz(k)};
  }
  return worst;
}
/** Pure function. The applied gain (envelope render, both channels) decimated to 1 kHz by block means. */
const envelopeKHz = env => { const m = SR / 1000, out = new Float64Array(Math.floor(env.L.length / m)); for (let i = 0; i < out.length; i++) { let s = 0; for (let j = 0; j < m; j++) s += env.L[i * m + j] + env.R[i * m + j]; out[i] = s / (2 * m); } return out; };
/** Pure function. RMS depth of the 20-150 Hz modulation of a 1 kHz envelope over its loud part (above a tenth of its top), by DFT bins. */
function roughDepth(e) {
  const top = Math.max(...e), idx = [...e.keys()].filter(i => e[i] > top / 10);
  if (!idx.length) return 0;
  const part = e.slice(idx[0], idx[idx.length - 1] + 1), n = 2 ** Math.floor(Math.log2(part.length)), seg = part.slice(0, n);
  const mean = seg.reduce((a, b) => a + b, 0) / n, re = Float64Array.from(seg, v => v / mean - 1), im = new Float64Array(n);
  fft(re, im);
  let p = 0;
  for (let k = Math.ceil(20 * n / 1000); k <= Math.floor(150 * n / 1000); k++) p += 2 * (re[k] ** 2 + im[k] ** 2) / (n * n);
  return Math.sqrt(p);
}
/** Pure function. Largest one-sample change of the applied gain, as a share of its top, and when (s). */
const clickStep = env => {
  let top = 0, step = 0, at = 0;
  for (const ch of [env.L, env.R]) for (let i = 1; i < ch.length; i++) { top = Math.max(top, Math.abs(ch[i])); const d = Math.abs(ch[i] - ch[i - 1]); if (d > step && d > SILENCE) { step = d; at = i / SR; } }
  return {share: top > 0 ? step / top : 0, at};
};
/**
 * Pure function. The largest share of 2 ms energy above about 12 kHz (the second difference is the highpass) in the window's whole energy, over
 * the median share, among the windows where the sound is on (energy above a hundredth of its top); in dB, and when. A click is a burst of highs
 * in the noise's own spectrum; a swell (louder in every band at once) leaves the share where it was, so it is not counted.
 * @returns {{db: number, at: number}} at: seconds
 */
function hfBurst(x) {
  const w = SR * 0.002, share = [], all = [];
  for (let s = 2; s + w <= x.length; s += w) {
    let p = 0, q = 0;
    for (let i = s; i < s + w; i++) { const d = x[i] - 2 * x[i - 1] + x[i - 2]; p += d * d; q += x[i] * x[i]; }
    share.push(q > 0 ? p / q : 0); all.push(q);
  }
  const top = Math.max(...all), on = [...share.keys()].filter(i => all[i] > top / 100);
  if (!on.length) return {db: 0, at: 0};
  const sorted = on.map(i => share[i]).sort((a, b) => a - b), worst = on.reduce((b, i) => (share[i] > share[b] ? i : b));
  return {db: 10 * Math.log10(share[worst] / sorted[sorted.length >> 1]), at: (2 + worst * w) / SR};
}
/** Pure function. Peak of |x| over a stretch. */
const peakOf = x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
/**
 * Pure function. The echo's delay (s) in x[from..from+n] by the cepstrum: the comb of an echo is a ripple of the log spectrum with spacing 1 / delay,
 * which the inverse FFT of the log spectrum turns into a peak at the delay; the noise's smooth colour stays at short quefrencies. Searches lo..hi.
 * Welch-averaged log spectrum (segments of `seg` samples, half overlap).
 * @returns {{lag: number, z: number}} z: the peak's height over the cepstrum's spread in the search range (a clear echo is several)
 */
function echoLag(x, from, n, lo, hi, seg = 2048) {
  const P = welch(x.subarray(from, from + n), seg), re = new Float64Array(seg), im = new Float64Array(seg);
  for (let k = 0; k < seg / 2; k++) { re[k] = Math.log(P[k] + 1e-30); if (k) re[seg - k] = re[k]; }
  fft(re, im); // real and even: the forward transform is the inverse up to scale
  const a = Math.floor(lo * SR), b = Math.ceil(hi * SR), c = Array.from(re.subarray(a, b + 1)), mean = c.reduce((s, v) => s + v, 0) / c.length;
  const sd = Math.sqrt(c.reduce((s, v) => s + (v - mean) ** 2, 0) / c.length), top = Math.max(...c);
  return {lag: (a + c.indexOf(top)) / SR, z: (top - mean) / sd};
}
/**
 * Pure function. The comb of an echo `tau` s late in x[from..from+n]: mean over k of the power at k / tau over the power at (k - 1/2) / tau
 * (peaks over notches), for k / tau up to COMB_TOP_HZ, in dB (COMB_SEG Welch spectra, each frequency read as the mean of COMB_BINS bins either side).
 * @example combDepth(whiteNoise, 0, 24000, 0.0044) // about 0 (no echo)
 */
function combDepth(x, from, n, tau) {
  const P = welch(x.subarray(from, from + n), COMB_SEG), bin = SR / COMB_SEG;
  const at = f => { const c = Math.round(f / bin); let s = 0, m = 0; for (let i = Math.max(0, c - COMB_BINS); i <= c + COMB_BINS; i++, m++) s += P[i]; return s / m; };
  const dbs = [];
  for (let k = 1; k / tau <= COMB_TOP_HZ; k++) dbs.push(10 * Math.log10(at(k / tau) / at((k - 0.5) / tau)));
  return dbs.length ? dbs.reduce((a, b) => a + b, 0) / dbs.length : 0;
}
/** Command. A 16-bit stereo WAV, the samples times `gain`. */
function writeWav(path, L0, R0, gain = 1) {
  const L = L0.map(v => v * gain), R = R0.map(v => v * gain), n = L.length, buf = Buffer.alloc(44 + n * 4), top = Math.max(peakOf(L), peakOf(R), 1e-9);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  if (top > 1) throw new Error(`writeWav: ${path} clips (peak ${top})`);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(L[i] * 32767), 44 + 4 * i); buf.writeInt16LE(Math.round(R[i] * 32767), 46 + 4 * i); }
  writeFileSync(path, buf);
}

/**
 * Pure function. Correlation of `a` with `b` at every lag from `lo` to `hi` seconds, both ways (b later is +), each lag averaged over its own
 * overlap and scaled by the square root of that overlap, z(k) = r(k) sqrt(n - |k|), so noise scatters the same at every lag. The signals are
 * first averaged in blocks of `dec` samples and made zero-mean; the sums come from one FFT product (cross-correlation theorem).
 *
 * @param {Float32Array} a @param {Float32Array} b - same length @param {number} sr - Hz @param {number} dec @param {number} lo @param {number} hi
 * @returns {{peak: number, noise: number, lag: number, r: number}} the largest |z|, the RMS of z over the scan, and the lag (s) and plain r at the peak
 * @example correlationScan(x, x, 48000, 4, 0.5, 30) // x = a 2 s noise tiled 30 times: {lag: 2, r: about 1, peak / noise far over 6}
 * @example correlationScan(y, y, 48000, 4, 0.5, 30) // y = 60 s of fresh noise: {peak / noise about 4 to 5, r under 0.02}
 */
function correlationScan(a, b, sr, dec, lo, hi) {
  const n = Math.floor(a.length / dec), rate = sr / dec;
  let N = 1; while (N < 2 * n) N <<= 1;
  const prep = x => {
    const y = new Float64Array(N);
    let mean = 0;
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < dec; j++) s += x[i * dec + j]; y[i] = s / dec; mean += y[i] / n; }
    for (let i = 0; i < n; i++) y[i] -= mean;
    return y;
  };
  const ar = prep(a), br = prep(b), ai = new Float64Array(N), bi = new Float64Array(N);
  let ea = 0, eb = 0;
  for (let i = 0; i < n; i++) { ea += ar[i] * ar[i]; eb += br[i] * br[i]; }
  fft(ar, ai); fft(br, bi);
  for (let k = 0; k < N; k++) { const re = ar[k] * br[k] + ai[k] * bi[k], im = ar[k] * bi[k] - ai[k] * br[k]; ar[k] = re; ai[k] = -im; } // conj(A) B, conjugated: fft of it, conjugated, / N is the inverse
  fft(ar, ai);
  const scale = n / Math.sqrt(ea * eb);
  let peak = 0, lag = 0, r = 0, sq = 0, count = 0;
  for (let k = Math.ceil(lo * rate); k <= Math.floor(hi * rate) && k < n; k++) for (const sign of [1, -1]) {
    const rk = ar[sign > 0 ? k : N - k] / N / (n - k) * scale, z = rk * Math.sqrt(n - k);
    sq += z * z; count++;
    if (Math.abs(z) > peak) { peak = Math.abs(z); lag = sign * k / rate; r = rk; }
  }
  return {peak, noise: Math.sqrt(sq / count), lag, r};
}
/**
 * Pure function. Judge 2's long-average comb depth (dB) of x[from..to) at each delay in `taus` (seconds); see COMB_LONG_SEG.
 *
 * @param {Float32Array} x @param {number} from @param {number} to - samples @param {number[]} taus
 * @returns {number[]} one depth per tau
 * @example longCombDepth(noise, 0, 5 * SR, [0.00434]) // [about 0] for plain noise
 * @example longCombDepth(combed, 0, 5 * SR, [0.00434]) // [about 2.6] for noise plus a copy at share 0.15 delayed 4.34 ms: 20 log10(1.15 / 0.85)
 */
function longCombDepth(x, from, to, taus) {
  const n = COMB_LONG_SEG, half = n / 2, binHz = SR / n, psd = new Float64Array(half + 1);
  const hann = Float64Array.from({length: n}, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  let segs = 0;
  for (let a = from; a + n <= to; a += half, segs++) {
    const re = Float64Array.from({length: n}, (_, i) => x[a + i] * hann[i]), im = new Float64Array(n);
    fft(re, im);
    for (let k = 0; k <= half; k++) psd[k] += re[k] * re[k] + im[k] * im[k];
  }
  const db = Array.from(psd, p => 10 * Math.log10(p / segs + 1e-30)), w = COMB_LONG_MEDIAN >> 1;
  const res = db.map((v, k) => { const s = db.slice(Math.max(0, k - w), k + w + 1).sort((p, q) => p - q); return v - s[s.length >> 1]; });
  const at = f => { const b = f / binHz, i = Math.floor(b); return res[i] + (res[i + 1] - res[i]) * (b - i); };
  return taus.map(tau => {
    const f0 = 1 / tau, ks = [];
    for (let k = 1; k <= COMB_LONG_TEETH; k++) if (k * f0 >= COMB_LONG_BAND[0] && (k + 0.5) * f0 <= COMB_LONG_BAND[1]) ks.push(k);
    return ks.reduce((s, k) => s + at(k * f0) - at((k + 0.5) * f0), 0) / ks.length;
  });
}
/**
 * Pure function. RMS level (dB) of each whole window of `n` samples.
 * @example windowDbs(new Float32Array(96000).fill(0.5), 48000) // [-6.02, -6.02]
 */
const windowDbs = (x, n) => Array.from({length: Math.floor(x.length / n)}, (_, k) => { let s = 0; for (let i = k * n; i < (k + 1) * n; i++) s += x[i] * x[i]; return 10 * Math.log10(s / n + 1e-24); });
/** Pure function. RMS of each 1 ms block (a 1 kHz amplitude envelope, for roughDepth). @example rmsKHz(new Float32Array(96).fill(0.5)) // [0.5, 0.5] */
const rmsKHz = x => { const m = SR / 1000; return Float64Array.from({length: Math.floor(x.length / m)}, (_, k) => { let s = 0; for (let i = k * m; i < (k + 1) * m; i++) s += x[i] * x[i]; return Math.sqrt(s / m); }); };
/** Pure function. Pearson correlation of two equal-length arrays at lag 0. @example pearson([1, 2, 3], [2, 4, 6]) // 1 */
function pearson(a, b) {
  let ma = 0, mb = 0, ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ma += a[i] / a.length; mb += b[i] / a.length; }
  for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
  return ab / Math.sqrt(aa * bb);
}

// ----- checks -----
const numbers = {ref: R.ref, scenes: {}};
console.log(`reference (game meter, dB): ride wind as the rider hears it ${Object.entries(R.ref.ride).map(([v, l]) => `${v} b/s ${l.toFixed(1)}`).join(", ")}; full gale ${R.ref.gale.toFixed(1)}`);
const rideAt = v => { const s = Object.keys(R.ref.ride).map(Number).sort((a, b) => a - b); return R.ref.ride[s.reduce((b, x) => (Math.abs(x - v) < Math.abs(b - v) ? x : b))]; };
for (const [name, s] of Object.entries(SCENES)) {
  const r = R.scenes[name], mono = Float32Array.from(r.noise.L, (x, i) => (x + r.noise.R[i]) / 2), peak = Math.max(peakOf(r.noise.L), peakOf(r.noise.R));
  const n = {label: s.label, loud: r.noise.loud, peakDb: db(peak), renderMs: r.noise.renderMs, seconds: secondsOf(s)};
  if (OUT) writeWav(join(OUT, `${name}.wav`), r.noise.L, r.noise.R);
  if (OUT && peak > SILENCE) writeWav(join(OUT, `${name}_loud.wav`), r.noise.L, r.noise.R, LISTEN_PEAK / peak); // for ears: the same sound, its peak raised to LISTEN_PEAK
  n.listenGainDb = peak > SILENCE ? db(LISTEN_PEAK / peak) : 0;
  if (name === "still" || name === "walk") { check(`${name}: silent`, peak < SILENCE, `peak ${db(peak).toFixed(1)} dBFS`); numbers.scenes[name] = n; continue; }
  const env = envelopeKHz(r.env);
  n.buzz = buzzProminence(mono); n.rough = roughDepth(env); n.click = clickStep(r.env); n.hf = hfBurst(mono);
  check(`${name}: BUZZ no tone over the noise (<= ${BUZZ_DB} dB)`, n.buzz.db <= BUZZ_DB, `worst ${n.buzz.db.toFixed(1)} dB at ${n.buzz.hz.toFixed(0)} Hz`);
  check(`${name}: ROUGHNESS 20-150 Hz modulation depth <= ${ROUGH_DEPTH}`, n.rough <= ROUGH_DEPTH, `${n.rough.toFixed(3)}`);
  check(`${name}: CLICKS gain step per sample <= ${CLICK_STEP} of the top`, n.click.share <= CLICK_STEP, `${n.click.share.toExponential(2)} at ${n.click.at.toFixed(3)} s`);
  check(`${name}: CLICKS no 2 ms burst of highs (above 12 kHz, as a share of the sound) over ${HF_BURST_DB} dB`, n.hf.db <= HF_BURST_DB, `${n.hf.db.toFixed(1)} dB at ${n.hf.at.toFixed(3)} s`);
  if (s.speed) console.log(`   ${name}: level ${n.loud.toFixed(1)} dB (game meter) vs the ride wind at ${s.speed} b/s ${rideAt(s.speed).toFixed(1)}, a full gale ${R.ref.gale.toFixed(1)}`);
  check(`${name}: LEVEL peak ${db(peak).toFixed(1)} dBFS < ${PEAK_DBFS} (no clipping, without the game's limiter)`, db(peak) < PEAK_DBFS);
  numbers.scenes[name] = n;
}

// SHAPE: one block passed at 20 b/s, 0.5 block away (centre 1 block away)
{
  const s = SCENES.onePass20, r = R.scenes.onePass20, env = envelopeKHz(r.env), top = Math.max(...env), on = [...env.keys()].filter(i => env[i] >= top / 2);
  const width = (on[on.length - 1] - on[0] + 1) / 1000, speed = 20, d = 1, predicted = (1 + 2 * d) / speed;
  check(`SHAPE: one pass lasts ${(width * 1000).toFixed(0)} ms at half level; physics (size + 2d) / v = ${(predicted * 1000).toFixed(0)} ms (within x${SHAPE_FACTOR})`, width > predicted / SHAPE_FACTOR && width < predicted * SHAPE_FACTOR);
  const peakAt = env.indexOf(top) / 1000, f = s.frames.reduce((b, x) => (Math.abs(x.t - peakAt) < Math.abs(b.t - peakAt) ? x : b));
  // Reported, not checked: a 0.15 s burst gives too few spectra for a clear cepstral peak (measured z about 2, where the wall gives 4.5), so the echo lag is checked on the wall below.
  const want = f.p.L.delay, lag = echoLag(r.comb.L, Math.floor((peakAt - 0.04) * SR), Math.floor(0.08 * SR), 0.001, 0.02, 1024);
  console.log(`info SHAPE: echo lag at the peak of the single pass ${(lag.lag * 1000).toFixed(2)} ms, cepstral peak ${lag.z.toFixed(1)} sd (graph delay ${(want * 1000).toFixed(2)} ms = 2 x ${(want * SOUND_SPEED / 2).toFixed(2)} blocks / c); too short to measure`);
  const wf = SCENES.wall30.frames.at(-1), wl = echoLag(R.scenes.wall30.comb.L, 2 * SR, 2 * SR, 0.001, 0.02);
  check(`SHAPE: beside a wall the echo is ${(wl.lag * 1000).toFixed(2)} ms late (graph delay ${(wf.p.L.delay * 1000).toFixed(2)} ms)`, Math.abs(wl.lag - wf.p.L.delay) < 0.0003, `cepstral peak ${wl.z.toFixed(1)} sd`);
  const sweep = s.frames.filter(x => x.p.L.gain > f.p.L.gain / 4).map(x => SOUND_SPEED / (4 * (x.p.L.delay * SOUND_SPEED / 2)));
  console.log(`   first comb notch over the pass (Hz, every frame above a quarter of the peak): ${sweep.map(v => v.toFixed(0)).join(" ")}`);
  check("SHAPE: the first notch rises as the block comes near and falls as it goes", sweep.length >= 3 && Math.max(...sweep) > sweep[0] && Math.max(...sweep) > sweep[sweep.length - 1]);
  numbers.shape = {width, predicted, lag, want, sweep};
}
// SHAPE: the comb moves with the distance. Along the stepped wall, window by window: the comb in the sound sits at the graph's delay of that
// window (its depth there beats its depth at delays VEE_MISMATCH times off), so the notches follow the wall in and out.
{
  const s = SCENES.vee20, r = R.scenes.vee20, rows = [];
  for (let t0 = VEE_WIN / 2; t0 + VEE_WIN <= secondsOf(s) - TAIL_S; t0 += VEE_WIN) {
    const fr = s.frames.filter(f => f.t >= t0 && f.t < t0 + VEE_WIN), ds = fr.map(f => f.p.L.delay);
    const want = ds.reduce((a, b) => a + b, 0) / ds.length, spread = Math.max(...ds) - Math.min(...ds);
    const face = Math.min(VEE_STEPS, Math.floor(Math.abs(fr[fr.length >> 1].z) / VEE_RUN)) + 0.5;
    const depthAt = tau => combDepth(r.comb.L, Math.floor(t0 * SR), Math.floor(VEE_WIN * SR), tau);
    rows.push({t: t0, face, want, spread, match: depthAt(want), off: Math.max(...VEE_MISMATCH.map(m => depthAt(want * m)))});
  }
  console.log(`   stepped wall, 20 b/s: time s | wall face away (blocks) | graph delay ms (2 x face / 343) | comb dB at that delay | best comb dB at x ${VEE_MISMATCH.join(" or x ")}`);
  console.log("   (the comb is kept under about 1 dB here on purpose; one second of noise is too short to place it: shown, not checked)");
  for (const x of rows) console.log(`   ${x.t.toFixed(2)} | ${x.face.toFixed(1)} | ${(x.want * 1000).toFixed(2)} (${(2 * x.face / SOUND_SPEED * 1000).toFixed(2)}) | ${x.match.toFixed(2)} | ${x.off.toFixed(2)}`);
  const wants = rows.map(x => x.want), span = Math.max(...wants) - Math.min(...wants);
  check(`SHAPE: the echo's delay follows the wall in and out: it spans ${(span * 1000).toFixed(1)} ms (>= ${VEE_SPAN * 1000})`, span >= VEE_SPAN);
  numbers.vee = rows;
  // ... and the comb in the sound is where the distance puts it: a wall 0.5 and a wall 1.5 blocks away, each 4 s, each comb deeper at its own delay
  const whole = name => { const s = SCENES[name], tau = s.frames.at(-1).p.L.delay; return {tau, depthAt: t => combDepth(R.scenes[name].comb.L, SR, Math.floor((secondsOf(s) - TAIL_S - 1) * SR), t)}; };
  const a = whole("wall30"), b = whole("wallFar30"), aOwn = a.depthAt(a.tau), aOther = a.depthAt(b.tau), bOwn = b.depthAt(b.tau), bOther = b.depthAt(a.tau);
  check(`SHAPE: the comb sits at the wall's own delay: near wall (${(a.tau * 1000).toFixed(2)} ms) ${aOwn.toFixed(2)} dB there vs ${aOther.toFixed(2)} at the far wall's delay; far wall (${(b.tau * 1000).toFixed(2)} ms) ${bOwn.toFixed(2)} vs ${bOther.toFixed(2)} (each at least ${VEE_MATCH_DB} dB deeper at its own)`,
    aOwn - aOther >= VEE_MATCH_DB && bOwn - bOther >= VEE_MATCH_DB);
}
// PAUSE: frames stop at 2 s and come back at 4 s; the return must be as gentle as the fade (10-90 % times of the applied gain)
{
  const env = envelopeKHz(R.scenes.pause.env), level = env[1900], back = env[5500];
  const cross = (from, to, value, rising) => { for (let i = from; i < to; i++) if (rising ? env[i] >= value : env[i] <= value) return i; return to; };
  const fall = cross(2000, 4000, 0.1 * level, false) - cross(2000, 4000, 0.9 * level, false), rise = cross(4000, 5500, 0.9 * back, true) - cross(4000, 5500, 0.1 * back, true);
  check(`PAUSE: the sound comes back in ${rise} ms (10-90 %), as gently as it faded (${fall} ms; at least ${PAUSE_RISE_SHARE * 100}% of it)`, rise >= PAUSE_RISE_SHARE * fall);
  numbers.pause = {fall, rise};
}
// SHAPE: posts 10 blocks apart are separate swells (the gap is longer than a swell), with the gain dipping well down between them
for (const v of [20, 40]) {
  const env = envelopeKHz(R.scenes[`sparse${v}`].env), gapMs = Math.round(SPARSE_PITCH / v * 1000), peaks = [], dips = [];
  const half = gapMs >> 1, top = Math.max(...env);
  for (let i = SKIP_MS; i + half < env.length; i++) { // a swell: the loudest moment within half a gap either side, and not a trickle
    let best = true; for (let j = i - half; j <= i + half && best; j++) if (env[j] > env[i] || (env[j] === env[i] && j < i)) best = false; // a flat top counts once
    if (best && env[i] > top / 10) peaks.push(i);
  }
  for (let k = 1; k < peaks.length; k++) { let low = Infinity; for (let j = peaks[k - 1]; j < peaks[k]; j++) low = Math.min(low, env[j]); dips.push(low / Math.min(env[peaks[k - 1]], env[peaks[k]])); }
  const worst = Math.max(...dips);
  check(`SHAPE: posts 10 blocks apart at ${v} b/s are ${peaks.length} separate swells, ${(1000 / gapMs).toFixed(1)} a second: between two the gain falls to ${(worst * 100).toFixed(0)}% of the lower peak at most (<= ${SPARSE_DIP * 100}%)`, peaks.length >= 3 && worst <= SPARSE_DIP);
}
// COMB: no standing hollow pitch beside a wall, in a tunnel or by a rail (median window peak-to-notch at the nearest delay)
for (const name of ["wall30", "tunnel30", "tunnel52", "sprintFly", "vee20"]) {
  const s = SCENES[name], r = R.scenes[name], depths = [];
  for (let t0 = 1; t0 + COMB_WIN <= secondsOf(s) - TAIL_S; t0 += COMB_WIN) {
    const fr = s.frames.filter(f => f.t >= t0 && f.t < t0 + COMB_WIN), tau = fr.reduce((a, f) => a + f.p.L.delay, 0) / fr.length;
    if (fr.every(f => f.p.L.gain < SILENCE)) continue;
    depths.push(combDepth(r.comb.L, Math.floor(t0 * SR), Math.floor(COMB_WIN * SR), tau));
  }
  depths.sort((a, b) => a - b);
  const median = depths[depths.length >> 1];
  if (name === "vee20") console.log(`info COMB: ${name} median ${median.toFixed(1)} dB (the wall moves: shown, not checked)`);
  else check(`COMB: ${name} peak to notch at the echo's own delay, median of ${depths.length} windows <= ${COMB_DB} dB`, median <= COMB_DB, `${median.toFixed(1)} dB (worst window ${depths[depths.length - 1].toFixed(1)})`);
  numbers.scenes[name].comb = median;
}
// COMB on judge 2's long-average meter, at both echo paths' delays
for (const name of ["wall30", "tunnel30", "tunnel52", "sprintFly", "steady60", ...(RECORDED ? ["game_fall"] : [])]) {
  const s = SCENES[name], from = name === "game_fall" ? 1 : 0.5, to = s.frames.at(-1).t; // game_fall: from 1 s, after the jump starts (as judge 2 did)
  const delays = s.frames.filter(f => f.t >= from && f.t <= to && f.p.L.gain >= SILENCE).map(f => f.p.L.delay).sort((a, b) => a - b), tau = delays[delays.length >> 1];
  const {L, R: Rt} = R.scenes[name].noise, mono = L.map((x, i) => (x + Rt[i]) / 2); // judge 2 measures the mean of the two channels
  const [d1, d2] = longCombDepth(mono, Math.floor(from * SR), Math.floor(to * SR), [tau, tau * Math.SQRT2]);
  check(`COMB (judge 2's long-average meter): ${name} at ${(tau * 1000).toFixed(2)} and ${(tau * 1000 * Math.SQRT2).toFixed(2)} ms <= ${COMB_DB} dB`, Math.max(d1, d2) <= COMB_DB, `${d1.toFixed(1)} / ${d2.toFixed(1)} dB`);
  numbers.scenes[name].combLong = [d1, d2];
}
// LOOP: the noise does not repeat at any lag a ride has, and the two ears hear different noise
{
  const r = R.scenes.steady60.noise, from = SR, to = LOOP_SCENE_S * SR; // from 1 s: after the fade-in
  const L = r.L.subarray(from, to), Rt = r.R.subarray(from, to), det = PAN_NEAR * PAN_NEAR - PAN_FAR * PAN_FAR;
  const earL = L.map((x, i) => (PAN_NEAR * x - PAN_FAR * Rt[i]) / det), earR = Rt.map((x, i) => (PAN_NEAR * x - PAN_FAR * L[i]) / det);
  const show = s => `peak ${(s.peak / s.noise).toFixed(1)} x noise at ${s.lag.toFixed(3)} s (r ${s.r.toFixed(3)})`;
  const tiled = L.map((_, i) => L[i % (2 * SR)]), control = correlationScan(tiled, tiled, SR, LOOP_DECIMATE, ...LOOP_LAGS);
  check(`LOOP meter: it finds a 2 s loop (the steady scene's first 2 s tiled) over ${LOOP_SIGMA} x noise`, control.peak > LOOP_SIGMA * control.noise, show(control));
  const auto = correlationScan(L, L, SR, LOOP_DECIMATE, ...LOOP_LAGS), cross = correlationScan(earL, earR, SR, LOOP_DECIMATE, ...LOOP_LAGS), ear0 = pearson(earL, earR);
  check(`LOOP: ${LOOP_SCENE_S - 1} s of steady tunnel, the left channel against itself at ${LOOP_LAGS[0]}-${LOOP_LAGS[1]} s: no peak over ${LOOP_SIGMA} x noise`, auto.peak <= LOOP_SIGMA * auto.noise, show(auto));
  check(`LOOP: the left ear's noise against the right's at +-${LOOP_LAGS[0]}-${LOOP_LAGS[1]} s: no peak over ${LOOP_SIGMA} x noise`, cross.peak <= LOOP_SIGMA * cross.noise, show(cross));
  check(`LOOP: the two ears' noises at lag 0 correlate under ${LOOP_EAR_R}`, Math.abs(ear0) < LOOP_EAR_R, ear0.toFixed(3));
  numbers.loop = {control, auto, cross, ear0};
}
/**
 * Pure function. The bar's two numbers for a ride render: `band`, the largest margin (dB) of the whoosh's part over the ride in RIDE_BAND
 * (Hann window of RIDE_FFT samples), and `rise`, the largest rise (dB) of the whole level of a RIDE_WIN window with the whoosh over without;
 * both only where the ride sounds (within RIDE_BED_RANGE_DB of its loudest window), from 0.5 s in.
 *
 * @param {number} [from] - first sample looked at (a steady ride skips the start, where the rush rises with the speed and the follower settles)
 * @param {Float32Array} on - mono, whoosh on @param {Float32Array} off - mono, Whoosh 0 @param {Float32Array} part - on minus off
 * @returns {{band: number, rise: number}}
 * @example passMargins(on, off, part) // {band: 24.4, rise: 14} (a coaster into a tunnel at 52 b/s)
 */
function passMargins(on, off, part, from = SR / 2) {
  const w = Math.round(RIDE_WIN * SR), dbs = windowDbs(off, w), top = Math.max(...dbs), hann = Float64Array.from({length: RIDE_FFT}, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / RIDE_FFT));
  const bandPower = (x, at) => {
    const re = Float64Array.from(hann, (h, i) => h * (x[at + i] ?? 0)), im = new Float64Array(RIDE_FFT);
    fft(re, im);
    let p = 0;
    for (let k = Math.ceil(RIDE_BAND[0] * RIDE_FFT / SR); k <= RIDE_BAND[1] * RIDE_FFT / SR; k++) p += re[k] * re[k] + im[k] * im[k];
    return p;
  };
  const pow = (x, a) => { let s = 0; for (let i = a; i < a + w; i++) s += x[i] * x[i]; return s / w + 1e-24; };
  let band = -Infinity, rise = -Infinity;
  for (let a = from; a + Math.max(w, RIDE_FFT) <= off.length; a += w / 2) {
    if (10 * Math.log10(pow(off, a)) < top - RIDE_BED_RANGE_DB) continue;
    rise = Math.max(rise, 10 * Math.log10(pow(on, a) / pow(off, a)));
    band = Math.max(band, 10 * Math.log10((bandPower(part, a) + 1e-24) / (bandPower(off, a) + 1e-24)));
  }
  return {band, rise};
}
// RIDE: the coaster's own sound echoed by near surfaces, and the rush of each pass
for (const [name, s] of Object.entries(RIDES)) {
  const {on, off, bare, top} = R.rides[name], mono = b => b.L.map((x, i) => (x + b.R[i]) / 2), mOn = mono(on), mOff = mono(off), part = mOn.map((x, i) => x - mOff[i]);
  let same = 0;
  for (const ch of ["L", "R"]) for (let i = 0; i < off[ch].length; i++) same = Math.max(same, Math.abs(off[ch][i] - bare[ch][i]));
  check(`RIDE ${name}: Whoosh at 0 sounds as the ride did before the send (largest sample difference <= ${RIDE_SAME})`, same <= RIDE_SAME, same.toExponential(1));
  const w = Math.round(RIDE_WIN * SR), dbPart = windowDbs(part, w), dbRide = windowDbs(mOff, w);
  const over = Math.max(...dbPart.map((d, i) => (dbRide[i] > 20 * Math.log10(SILENCE) ? d - dbRide[i] : -Infinity))); // windows where the ride sounds
  const {band, rise} = passMargins(mOn, mOff, part, s.passes === "steady" ? STEADY_FROM_S * SR : SR / 2), topPeak = db(Math.max(peakOf(top.L), peakOf(top.R)));
  console.log(`   ${name}: whoosh's part over the ride in ${RIDE_BAND.join("-")} Hz ${band.toFixed(1)} dB, whole level rise ${rise.toFixed(1)} dB, loudest part vs ride ${over.toFixed(1)} dB, top-setting peak ${topPeak.toFixed(1)} dBFS`);
  if (s.passes === true) check(`RIDE ${name}: the whoosh stands at least ${RIDE_BAND_DB} dB over the ride in ${RIDE_BAND.join("-")} Hz`, band >= RIDE_BAND_DB, `${band.toFixed(1)} dB`);
  if (s.passes === "steady") check(`RIDE ${name}: a long wall or tunnel is a soft air: present in ${RIDE_BAND.join("-")} Hz (>= 0 dB over the ride) and the whole level rises at most ${RIDE_STEADY_RISE_DB} dB`, band >= 0 && rise <= RIDE_STEADY_RISE_DB, `band ${band.toFixed(1)} dB, rise ${rise.toFixed(1)} dB`);
  if (s.passes === true) check(`RIDE ${name}: a pass lifts the whole level at least ${RIDE_RISE_DB} dB over Whoosh 0`, rise >= RIDE_RISE_DB, `${rise.toFixed(1)} dB`);
  if (s.passes !== false) check(`RIDE ${name}: Whoosh at the top of the slider, full mix with the game's limiter, peaks under ${PEAK_DBFS} dBFS`, topPeak < PEAK_DBFS, `${topPeak.toFixed(1)} dBFS`);
  if (s.passes === false) check(`RIDE ${name}: in the open the whoosh's part is at least ${RIDE_OPEN_DB} dB under the ride's sound`, over <= -RIDE_OPEN_DB, `${over.toFixed(1)} dB`);
  const bOn = buzzProminence(mOn), bOff = buzzProminence(mOff), rOn = roughDepth(rmsKHz(mOn)), rOff = roughDepth(rmsKHz(mOff));
  check(`RIDE ${name}: BUZZ the whoosh adds no tone (most prominent bin with it <= without + ${RIDE_BUZZ_ADD} dB, or under the ${BUZZ_DB} dB tone threshold: the rush is broadband noise and lifts the highs evenly)`, bOn.db <= Math.max(bOff.db + RIDE_BUZZ_ADD, BUZZ_DB), `${bOn.db.toFixed(1)} at ${bOn.hz.toFixed(0)} Hz vs ${bOff.db.toFixed(1)} at ${bOff.hz.toFixed(0)} Hz`);
  check(`RIDE ${name}: ROUGHNESS the whoosh adds no rattle to the clacks (20-150 Hz depth with it <= without + ${RIDE_ROUGH_ADD})`, rOn <= rOff + RIDE_ROUGH_ADD, `${rOn.toFixed(3)} vs ${rOff.toFixed(3)}`);
  if (s.comb) {
    const fr = s.frames.filter(f => f.t >= 0.5 && f.p.L.gain >= SILENCE).map(f => f.p.L.delay).sort((a, b) => a - b), tau = fr[fr.length >> 1], to = Math.floor(s.frames.at(-1).t * SR);
    const [c1, c2] = longCombDepth(mOn, SR / 2, to, [tau, tau * Math.SQRT2]), [o1, o2] = longCombDepth(mOff, SR / 2, to, [tau, tau * Math.SQRT2]);
    check(`RIDE ${name}: COMB (judge 2's long-average meter) of the ride with the whoosh at ${(tau * 1000).toFixed(2)} and ${(tau * 1000 * Math.SQRT2).toFixed(2)} ms <= ${COMB_DB} dB`, Math.max(c1, c2) <= COMB_DB, `${c1.toFixed(1)} / ${c2.toFixed(1)} dB (the ride alone ${o1.toFixed(1)} / ${o2.toFixed(1)})`);
  }
  if (s.perSecond) {
    console.log(`   ${name} per second (RMS dB): second | ride with whoosh | ride alone | whoosh's part | part under the ride`);
    const sOff = windowDbs(mOff, SR), sPart = windowDbs(part, SR), rows = windowDbs(mOn, SR).map((d, i) => [i, d, sOff[i], sPart[i]]);
    for (const [i, a, b, c] of rows) console.log(`   ${i} | ${a.toFixed(1)} | ${b.toFixed(1)} | ${c.toFixed(1)} | ${(c - b).toFixed(1)}`);
  }
  numbers.rides = {...numbers.rides, [name]: {label: s.label, same, over, buzz: [bOn, bOff], rough: [rOn, rOff]}};
  if (OUT) { const top = Math.max(peakOf(on.L), peakOf(on.R), peakOf(off.L), peakOf(off.R)); writeWav(join(OUT, `${name}_on.wav`), on.L, on.R, LISTEN_PEAK / top); writeWav(join(OUT, `${name}_off.wav`), off.L, off.R, LISTEN_PEAK / top); }
}
// ROUGHNESS table past rows
console.log(`ROUGHNESS (20-150 Hz depth): posts every 2: ${[5, 10, 20, 40].map(v => `${v} b/s ${numbers.scenes[`posts${v}`].rough.toFixed(3)}`).join(", ")}; rail: ${[5, 10, 20, 40].map(v => `${v} b/s ${numbers.scenes[`rail${v}`].rough.toFixed(3)}`).join(", ")}`);
console.log(`LEVEL (dB, game meter): ${Object.entries(numbers.scenes).map(([k, v]) => `${k} ${v.loud.toFixed(1)}`).join(", ")}`);
const audioMs = Math.max(0, R.cost.whoosh - R.cost.none) / R.cost.seconds;
console.log(`audio thread: the whoosh graph adds about ${audioMs.toFixed(2)} ms of render per second of sound (${(audioMs / 10).toFixed(3)} % of one core; offline render of the game's buses: ${(R.cost.none / R.cost.seconds).toFixed(2)} ms/s without, ${(R.cost.whoosh / R.cost.seconds).toFixed(2)} with; fastest of ${COST_RUNS}, all ms: ${JSON.stringify(R.cost.runs)})`);
numbers.audioMsPerSecond = audioMs; numbers.cost = R.cost;
if (OUT) writeFileSync(join(OUT, "numbers.json"), JSON.stringify(numbers, null, 1));
console.log(failed ? `${failed} checks FAILED` : "all whoosh audio checks passed");
process.exit(failed ? 1 : 0);
