// Town sounds (sfx/town.js, and the bells and animal calls it now plays from recordings): every one renders from its recording (offline, headless Chrome, the game's own audio code), none clips, none is louder
// than a hand tool, beds sit under a footstep, and a bed called every TOWN_BED_REPEAT seconds never has a silent gap. The retaken sounds (RETAKEN): no
// retaken take is louder than the old takes, and every take of a one-strike sound strikes at once.
// Run: NODE_PATH=<a node_modules with puppeteer> node tests/town_sounds.mjs     Exit code 1 when a check fails. About a minute. No human has listened.
import {withAudioPage} from "./helpers/audio_page.mjs";
import {TOWN_SOUNDS, RECORDED_OLD, SAME_AS, RETAKEN, TOWN_BED_REPEAT, townPlays} from "../src/game/sfx/town.js";

/** Peak ceiling (dBFS) of one play at volume 1: samples.js PLAY_CEILING (0.89) is -1 dB. */
const PEAK_MAX_DB = -1;
/** The loudest a town hit may read on the game's meter: an axe blow (dig_wood) reads about -30, a felled tree is allowed 6 dB more. */
const HIT_MAX_DB = -24;
/** The loudest a recorded animal call may read: the synthesized calls it replaces read -14.5 to -17.6 dB; a recording must not be louder. */
const CALL_MAX_DB = -17;
/** Beds sit at least this far under a footstep on grass. */
const BED_BELOW_STEP_DB = 1;
/** A gap in a repeated bed: any 50 ms window this far under the bed's own loudest 100 ms. */
const GAP_DB = 20;
const BEDS = ["town_hearth", "town_sizzle", "town_stew", "town_crowd"];
/** Shortest buffer counted as a recording atlas (s), as in first_play.mjs: the smallest atlas (retake.ogg) is 8.8 s, a synthesized noise buffer is far shorter. */
const ATLAS_MIN_S = 5;
/** A retaken take may read at most this much over the loudest old take of its sound (dB, the game's meter): the cuts were levelled to the old takes' level. */
const RETAKE_RISE_DB = 0.5;
/** A strike starts at once: from the first sound (STRIKE_FLOOR_DB under the peak) to within 6 dB of the peak takes at most STRIKE_MAX_S. The faulty takes struck 65 and 210 ms late. */
const STRIKE_FLOOR_DB = 40, STRIKE_MAX_S = 0.03;
/** The retaken sounds that are one strike (page_flip is a rustle and oven_roar a fire that swells in over 50 ms). */
const STRIKES = ["hammer_tap", "dig_stone", "crate_thump"];
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

check("townPlays doctests", JSON.stringify(townPlays("town_fish_flop", () => 0.5)) === JSON.stringify([["town_fish_flop", 0, 1, 9250], ["town_fish_flop", 0.32, 0.75, 9250]]) && JSON.stringify(townPlays("town_crowd", () => 0.5)) === JSON.stringify([["town_crowd", 0, 1, 0]]));

const NAMES = [...TOWN_SOUNDS, ...RECORDED_OLD, ...Object.keys(SAME_AS), ...Object.keys(RETAKEN)];
const r = await withAudioPage(page => page.evaluate(async ({names, beds, repeat, atlasMin, retaken, floorDb}) => {
  const OA = window.OA, groups = ["town", "townbed", "beasts", "body", "door", "retake", "item", "material", "ui", "machine", "world"], out = {one: {}, bed: {}, takes: {}};
  out.step = OA.measure(await OA.render({seconds: 2, groups, script: (audio, t) => { if (t === 0) audio.play("step_grass"); }}), 0);
  // every take of a retaken sound, old (its base entry) and new (its retake layer), played alone through samples.js playTake at mid level and rate
  const S = await import("/src/game/sfx/samples.js"), mid = () => 0.5;
  const takeAlone = async (entry, i, lp) => {
    const [, length] = entry.at[i], ctx = new OfflineAudioContext(1, Math.ceil((length + 0.1) * 48000), 48000);
    const v = {k: {ctx}, out: ctx.destination, t: 0, pitch: 1, rand: mid, o: {}, end: 0};
    S.playTake(v, `alone:${i}`, {...entry, at: [entry.at[i]], peaks: [entry.peaks[i]], gains: [entry.gains[i]], lp});
    const x = (await ctx.startRendering()).getChannelData(0);
    let peak = 0; for (const s of x) peak = Math.max(peak, Math.abs(s));
    const first = x.findIndex(s => Math.abs(s) >= peak * 10 ** (-floorDb / 20)), strike = x.findIndex(s => Math.abs(s) >= peak / 2);
    return {loud: S.windowLoudnessDb(x, 48000), strike: (strike - first) / 48000};
  };
  for (const [name, [layer, lp]] of Object.entries(retaken)) {
    const old = S.sampleOf(name), now = S.sampleOf(layer), oldLp = old.lp;
    out.takes[name] = {old: [], now: []};
    for (let i = 0; i < old.at.length; i++) out.takes[name].old.push(await takeAlone(old, i, oldLp));
    for (let i = 0; i < now.at.length; i++) out.takes[name].now.push(await takeAlone(now, i, lp));
  }
  out.kinds = {}; let cur = null; // per sound: sources started from a recording atlas (a buffer of atlasMin s or more) and synthesized ones (oscillators, short noise loops)
  const bs = AudioBufferSourceNode.prototype.start, os = OscillatorNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (cur) { const k = out.kinds[cur] ??= {rec: 0, synth: 0}; k[this.buffer?.duration >= atlasMin ? "rec" : "synth"]++; } return bs.apply(this, a); };
  OscillatorNode.prototype.start = function (...a) { if (cur) (out.kinds[cur] ??= {rec: 0, synth: 0}).synth++; return os.apply(this, a); };
  for (const n of names) out.one[n] = (cur = n, OA.measure(await OA.render({seconds: 8, groups, volumes: {master: 1}, script: (audio, t) => { if (t === 0) audio.play(n); }}), 0));
  cur = null;
  for (const n of beds) {
    let next = 0;
    const s = await OA.render({seconds: 14, groups, script: (audio, t) => { if (t >= next) { audio.play(n); next += repeat; } }});
    const w = 2400, part = s.subarray(48000 * 1, 48000 * 13); let low = Infinity;
    for (let i = 0; i + w <= part.length; i += w) { let e = 0; for (let j = i; j < i + w; j++) e += part[j] ** 2; low = Math.min(low, 10 * Math.log10(e / w + 1e-24)); }
    out.bed[n] = {...OA.measure(s, 1), low};
  }
  return out;
}, {names: NAMES, beds: BEDS, repeat: TOWN_BED_REPEAT, atlasMin: ATLAS_MIN_S, retaken: RETAKEN, floorDb: STRIKE_FLOOR_DB}));

for (const [n, {old, now}] of Object.entries(r.takes)) {
  const most = list => Math.max(...list.map(t => t.loud)), late = list => Math.max(...list.map(t => t.strike));
  const info = list => list.map(t => `${t.loud.toFixed(1)} dB/${(t.strike * 1000).toFixed(0)} ms`).join(", ");
  console.log(`     ${n} takes, old: ${info(old)}; retaken: ${info(now)}`);
  check(`${n} no retaken take louder than its loudest old take`, most(now) <= most(old) + RETAKE_RISE_DB, `${most(now).toFixed(1)} vs ${most(old).toFixed(1)} dB`);
  if (STRIKES.includes(n)) check(`${n} every retaken take strikes within ${STRIKE_MAX_S * 1000} ms`, late(now) <= STRIKE_MAX_S, `latest ${(late(now) * 1000).toFixed(0)} ms (old takes: ${(late(old) * 1000).toFixed(0)} ms)`);
}
for (const n of NAMES) {
  const m = r.one[n];
  check(`${n} plays its recording`, m.loud > -80, `${m.loud.toFixed(1)} dB`);
  check(`${n} peak under ${PEAK_MAX_DB} dBFS`, m.peak <= PEAK_MAX_DB, `${m.peak.toFixed(1)} dBFS`);
  if (TOWN_SOUNDS.includes(n) && !BEDS.includes(n)) check(`${n} no louder than ${HIT_MAX_DB} dB`, m.loud <= HIT_MAX_DB, `${m.loud.toFixed(1)} dB`);
  if (/^(bst|mob)_/.test(n)) check(`${n} no louder than ${CALL_MAX_DB} dB`, m.loud <= CALL_MAX_DB, `${m.loud.toFixed(1)} dB`);
  if (RECORDED_OLD.includes(n) || SAME_AS[n] || RETAKEN[n]) check(`${n} plays only recordings`, (r.kinds[n]?.synth ?? 0) === 0 && r.kinds[n]?.rec > 0, JSON.stringify(r.kinds[n]));
}
for (const n of BEDS) {
  const b = r.bed[n];
  check(`${n} sits under a footstep`, b.loud <= r.step.loud - BED_BELOW_STEP_DB, `bed ${b.loud.toFixed(1)} dB, step ${r.step.loud.toFixed(1)} dB`);
  check(`${n} repeated every ${TOWN_BED_REPEAT} s has no gap`, b.low > b.loud - GAP_DB - 10 * Math.log10(2), `quietest 50 ms ${b.low.toFixed(1)} dB`);
}
process.exit(failed ? 1 : 0);
