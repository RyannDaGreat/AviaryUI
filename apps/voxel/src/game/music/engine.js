/**
 * The music engine. It plays ONE theme at a time (as Terraria does), as a performance of an arranged piece:
 *
 *   intro (the first chord alone) -> pass 1 (pad, bass, lead; a little colour) -> pass 2 (full colour, lead doubled) -> silence
 *
 * Stems (lead, bass, pad, color, perc, tension) are gain nodes, so the mix can change without restarting notes: danger fades the tension
 * stem in and ducks the lead. A change of theme crosses over with an equal-power fade. Between performances there is silence whose length
 * comes from the "Music frequency" setting. Stingers play over the music (which ducks) or into the silence.
 *
 * The engine only needs a wish ({theme, variant, danger, urgent, loop}) from the music director (`index.js`) and the audio graph from
 * `audio.internals` ({ctx, kit, bus, now, rand}). Time is the audio clock, so it works with an OfflineAudioContext (tests and calibration).
 */
import {VOICES} from "./voices.js";
import {arrange, foldPitch, stemOptions} from "./arranger.js";
import {performScore} from "./score.js";
import {THEMES} from "./themes.js";
import {LOADERS} from "./scores/index.js";
import {CALIBRATION} from "./calibration.js";
import {reportLoadFailure} from "../health.js";
import {STINGERS, degreeNote} from "./stingers.js";
import {mergePool, songsFor, kinSongs} from "./songs.js";
import {FileSong} from "./filesong.js";
import {pickFromBag, EMPTY_BAG, pieceId, restSeconds, variation} from "./pick.js";

/** Seconds of music scheduled ahead of the audio clock. */
export const LOOKAHEAD = 0.5;
/** Seconds a piece takes to fade in (Terraria: 200 frames, about 3.3 s). */
export const FADE = 3.5;
/**
 * Seconds a piece takes to fade out. Longer than FADE: a new piece starts with a bare pad for about a bar, so with equal times the sum
 * of the two dipped by 5 to 9 LU two seconds into a cross-fade (measured offline, see the report); the old one now stays longer.
 */
export const FADE_OUT = 6;
/** A new wish must hold this long (s) before the theme changes, unless it is urgent (boss, event, music box). Stops flapping at borders. */
export const DWELL = 6;
/** Pause (s) after the old theme has faded before the new one starts, when the frequency is not "always". */
export const SWITCH_PAUSE = 2.5;
/** How many times a piece is played in one performance. */
export const PASSES = 2;
/**
 * Frequency presets: seconds before the first performance, and the silence between performances: [min, max]. 2.3.31: longer silences, closer to the calm game this
 * music is styled after (its own gaps are 10 to 20 minutes, which is "rarely" now); "sometimes" was 60 to 180 s, so a small pool came round again within minutes.
 * Not approved by owner.
 */
export const FREQUENCY = {
  always: {first: [1, 3], gap: [2, 6]},
  sometimes: {first: [8, 25], gap: [120, 360]},
  rarely: {first: [40, 120], gap: [600, 1200]},
};
/** Share of the colour stem's level in the first pass. */
const COLOR_FIRST_PASS = 0.5;
/** Level of the stems when the music ducks for a stinger, and the time constant (s) of the duck. */
const DUCK_LEVEL = 0.4, DUCK_TAU = 0.25;
/** The smallest change of the performer duck that is applied (0.5 percent of the level, 0.04 dB), and the time constant (s) it follows the listener walking about with (slow: a walk past a stage should swell, not pump). */
const DUCK_STEP = 0.005, PERFORMER_DUCK_TAU = 0.6;
/** Time constants (s) of the tension level: it rises fast and falls slowly. */
const TENSION_UP = 1.2, TENSION_DOWN = 4;
/** Gain of the tension stem at full tension, and how much of the lead is taken away by danger above the theme's own tension. */
const TENSION_GAIN = 0.9, LEAD_DUCK = 0.4;
/** Points in a fade curve. */
const CURVE_POINTS = 64;
/** Seconds a finished or faded performance keeps its nodes (the longest note release plus the music reverb tail). */
export const RING_OUT = 6;
/** Level of a stinger relative to the music bus. */
const STINGER_LEVEL = 1;
/** How many of the last performances, in any place, a pick passes over while another piece is open (a piece shared by two themes, Clair de Lune, waits). */
export const RECENT_ANYWHERE = 4;

/**
 * Pure function. Whether a performance in progress is left to play to its end although the wish has moved to another theme. Owner R247 ("the song always gets cut off early"):
 * the place changing (rain stopping, a step indoors) used to fade the song out 6 s later. Now only an URGENT wish (a boss, a fight, an event: the director's URGENT set) cuts it,
 * and a performance that was asked to loop (it never ends by itself) always gives way.
 *
 * @param {{looping: boolean}} perf - the performance playing
 * @param {{urgent: boolean}} wish - the new wish
 * @example protectsSong({looping: false}, {urgent: false}) // true (the storm stopped: the song finishes)
 * @example protectsSong({looping: false}, {urgent: true}) // false (a boss woke: the song gives way)
 * @example protectsSong({looping: true}, {urgent: false}) // false (a loop has no end)
 */
export const protectsSong = (perf, wish) => !perf.looping && !wish.urgent;

/** Pure function. Equal-power fade curve from `from` to `to` (cosine law). @example fadeCurve(0, 1, 3)[2] // 1 */
export function fadeCurve(from, to, points = CURVE_POINTS) {
  const out = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const x = i / (points - 1), a = Math.cos(x * Math.PI / 2), b = Math.sin(x * Math.PI / 2);
    out[i] = from * a + to * b;
  }
  return out;
}

/** Pure function. A number in [lo, hi] from a uniform random u in [0, 1). @example between([2, 6], 0.5) // 4 */
export const between = ([lo, hi], u) => lo + (hi - lo) * u;

/**
 * Pure function. The events of a whole performance (all passes), sorted by time, from an arranged piece.
 *
 * @param {object} arranged - result of `arrange`
 * @param {object} arrangement - the theme's arrangement (stem settings)
 * @returns {{events: object[], end: number, intro: number}} event: {t, stem, voice, midi (number or number[]), dur, vel, opts}
 * @example buildEvents({seconds: 10, bpm: 60, beatsPerBar: 4, stems: {lead: [], bass: [], pad: [{t: 0, dur: 4, midi: [48], vel: 0.5}], color: [], tension: [], perc: []}}, {pad: {voice: "pad"}, lead: {voice: "keys"}, bass: {voice: "bass"}, color: null}).end // 24
 */
export function buildEvents(arranged, arrangement) {
  const intro = arranged.beatsPerBar * 60 / arranged.bpm, events = [], {stems} = arranged;
  const cfg = {lead: arrangement.lead, bass: arrangement.bass, pad: arrangement.pad, color: arrangement.color};
  for (let pass = 0; pass < PASSES; pass++) {
    const base = intro + pass * arranged.seconds, last = pass === PASSES - 1;
    for (const stem of ["lead", "bass", "pad", "color"]) {
      const c = cfg[stem];
      if (!c) continue;
      const level = stem === "color" && !last ? COLOR_FIRST_PASS : 1;
      stems[stem].forEach((e, i) => {
        const first = stem === "pad" && pass === 0 && i === 0;
        events.push({t: first ? 0 : base + e.t, stem, voice: c.voice, midi: e.midi, dur: e.dur + (first ? intro : 0), vel: e.vel * level, opts: stemOptions(c)});
        if (stem === "lead" && last && c.double) events.push({t: base + e.t, stem, voice: c.double.voice, midi: foldPitch(e.midi + c.double.interval), dur: e.dur, vel: e.vel / Math.max(c.vel ?? 0.6, 0.01) * c.double.vel, opts: {}});
      });
    }
    for (const stem of ["perc", "tension"]) for (const e of stems[stem]) events.push({t: base + e.t, stem, voice: e.voice, midi: e.midi, dur: e.dur, vel: e.vel, opts: {}});
  }
  events.sort((a, b) => a.t - b.t);
  return {events, end: intro + PASSES * arranged.seconds, intro, key: arranged.key, seconds: arranged.seconds};
}

/**
 * Pure function. The events of a performance of any piece: a score (score.js, played as written, once) or a converted piece (arranged into
 * stems, played PASSES times).
 *
 * @param {object} data - the piece module's data
 * @param {object} arrangement - the theme's arrangement; `arrangement.score` is true for a score
 * @returns {{events: object[], end: number, intro: number, key: {tonic: number, mode: string}, seconds: number}} seconds: one pass (a score: the music itself)
 */
export const buildPerformance = (data, arrangement) => arrangement.score ? performScore(data, arrangement) : buildEvents(arrange(data, arrangement), arrangement);

/**
 * Pure function. The key of a wish, to tell whether a song file picked earlier is still the one wanted.
 *
 * @param {string} themeId @param {string} variant @param {boolean} explicit @param {string|null} world
 * @returns {string}
 * @example wishKey("meadow", "day", true, null) // "meadow.day.true.null"
 * @example wishKey("age", "night", false, "moon") // "age.night.false.moon"
 */
export const wishKey = (themeId, variant, explicit, world) => `${themeId}.${variant}.${explicit}.${world}`;

export class MusicEngine {
  /**
   * @param {object} audio - the audio object (`internals` gives the graph once the context has started)
   * @param {object} [options]
   * @param {() => number} [options.rand=Math.random] - random source for gaps and pool picks
   * @param {(id: number|string) => Promise<object>} [options.loadPiece] - loads a piece module's data (default: the lazy loaders of the converted pieces and the scores)
   * @param {object[]} [options.songs] - parsed sidecars of the song files (songs.js, songs_registry.js); each joins the pool of its theme
   * @param {(file: object) => FileSong} [options.openFile] - opens a song file for playing (default: a streamed `<audio>` element)
   */
  constructor(audio, {rand = Math.random, loadPiece = id => LOADERS[id]().then(m => m.default), songs = [], openFile = file => new FileSong(this.audio.internals.ctx, file)} = {}) {
    this.audio = audio; this.rand = rand; this.loadPiece = loadPiece; this.songs = songs; this.openFile = openFile;
    this.pending = null; // the song file picked and loading, not yet playing: {key, theme, pick, file}
    this.frequency = "sometimes";
    this.wish = {theme: "meadow", variant: "day", danger: 0, urgent: false, loop: false, explicit: false};
    this.candidate = null; this.candidateSince = 0; this.stableTheme = null;
    this.current = null; this.fading = []; this.nextStart = null; this.tension = 0; this.loadError = null;
    this.cache = new Map(); this.last = {}; this.history = new Map(); this.recent = []; this.starting = null; this.pauseUntil = 0; this.duckUntil = 0;
    this.lastTheme = null; this.out = null; this.lastKey = {tonic: 0, mode: "major"}; this.stingerLog = [];
    this.stingerDucked = false; this.performerDuck = 1; // the two ducks of the output gains: a stinger's (DUCK_LEVEL) and a performance's (performers/mix.js duckLevel); the gains hold their product
  }

  /** Command. Sets "always", "sometimes" or "rarely" (how long the silences are). */
  setFrequency(name) {
    if (!FREQUENCY[name]) throw new Error(`music: unknown frequency "${name}" (use ${Object.keys(FREQUENCY).join(", ")})`);
    this.frequency = name;
    if (this.nextStart !== null && !this.current) this.nextStart = Math.min(this.nextStart, this.clock() + FREQUENCY[name].gap[1]);
  }

  /** Command. What the scene asks for: {theme, variant, danger, urgent, loop, explicit}; theme null is silence (the playing piece fades out, none starts). Cheap; call as often as you like. */
  setWish(wish) {
    if (wish.theme !== null && !THEMES[wish.theme]) throw new Error(`music: unknown theme "${wish.theme}"`);
    this.wish = {danger: 0, urgent: false, loop: false, explicit: false, ...wish};
  }

  /** Query. The audio clock, or 0 before the context exists. */
  clock() { return this.audio.internals?.now() ?? 0; }

  /** Command. Builds the shared output nodes the first time the context exists. Returns false until then. */
  ensureOut() {
    if (this.out) return true;
    const net = this.audio.internals;
    if (!net) return false;
    const {ctx, bus} = net, gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.out = {dry: gain(1), rev: gain(1), echo: gain(1), stinger: gain(STINGER_LEVEL), stingerWet: gain(0.8)};
    this.out.dry.connect(bus.music); this.out.rev.connect(bus.musicWet); this.out.echo.connect(bus.echoIn);
    this.out.stinger.connect(bus.music); this.out.stingerWet.connect(bus.musicWet);
    return true;
  }

  /** Query. The arrangements of a theme's pool: the generated ones and the song files (see songs.js mergePool), and the songs a small pool borrows from its kin (songs.js kinSongs). */
  poolOf(themeId, set) {
    const own = mergePool(THEMES[themeId][set], songsFor(this.songs, themeId, set));
    return [...own, ...kinSongs(own, this.songs, themeId, set)];
  }

  /**
   * Command. Starts loading the pieces of a theme in the background (so a performance can start the moment it is wanted). A song file is not
   * loaded here: only the file that the wish picks, by `warmFile`, since a pool holds several and each is 1 to 3 MB.
   */
  prefetch(themeId) {
    for (const set of ["day", "night"]) for (const a of this.poolOf(themeId, set)) if (!a.file) this.piece(a.piece);
  }

  /**
   * Command. When a wish picks a song file, starts loading that one file now, when the wish is made (the player has come to a new place), instead of when
   * the song is due (after the dwell and the gap): it is buffered by then. It is the file `startPerformance` will play, kept in `pending` (one file
   * per wish; a wish that moves on frees it). Nothing happens for a wish that picks a generated piece.
   *
   * @param {{theme: string, variant: string, explicit: boolean, world?: string|null}} w - the wish
   */
  warmFile(w) {
    const key = wishKey(w.theme, w.variant, w.explicit, w.world ?? null);
    if (this.pending?.key === key) return;
    const pick = this.pickArrangement(w.theme, w.variant, w.explicit, w.world ?? null, w.moods);
    if (!pick.arrangement.file) return;
    this.dropPending();
    this.pending = {key, theme: w.theme, pick, file: this.openFile(pick.arrangement.file)};
  }

  /** Query. The data of a piece once loaded (starts the load the first time), else null. */
  piece(id) {
    let entry = this.cache.get(id);
    if (!entry) {
      entry = {data: null};
      this.cache.set(id, entry);
      this.loadPiece(id).then(d => { entry.data = d; }, err => { this.loadError = err; reportLoadFailure(err, `the music piece ${id}`); });
    }
    return entry.data;
  }

  /**
   * Query. Picks the arrangement for a theme and variant (pick.js pickFromBag): a shuffle bag per pool, by the moods of the moment, passing over pieces heard lately anywhere (the bag is kept when the performance starts). An arrangement with a
   * `world` is played only in that world, and alone there when the pool has one for it; the others play in every world. The pool holds the song files too.
   * `calibration` is the index the calibration table uses: the place among the generated arrangements of the pool.
   */
  pickArrangement(themeId, variant, explicit, world = null, moods = []) {
    const theme = THEMES[themeId];
    const set = theme.pick === "single" ? "day" : theme.pick === "chance" && !explicit ? (this.last[themeId]?.set === "day" ? "night" : "day") : variant;
    const all = this.poolOf(themeId, set), own = all.filter(a => a.world === world), pool = own.length ? own : all.filter(a => !a.world);
    const historyKey = `${themeId}.${set}.${world}`, {index, bag} = pickFromBag(pool, this.history.get(historyKey) ?? EMPTY_BAG, moods, this.rand(), this.recent);
    return {set, index, historyKey, bag, poolSize: pool.length, arrangement: pool[index], calibration: pool.filter(a => !a.file).indexOf(pool[index])};
  }

  /**
   * Command. Starts a performance if its piece is loaded (a song file: if enough of it is buffered; it is picked once and kept while it
   * loads, so the next call does not open another file). Returns true when it started.
   */
  startPerformance(themeId, variant, explicit, t, world = null, moods = []) {
    const theme = THEMES[themeId], key = wishKey(themeId, variant, explicit, world);
    const picked = this.pending?.key === key ? this.pending.pick : this.pickArrangement(themeId, variant, explicit, world, moods);
    const {set, index, calibration} = picked, play = variation(this.rand);
    let arrangement = picked.arrangement, built, file = null;
    if (arrangement.file) {
      if (this.pending?.key !== key) { this.dropPending(); this.pending = {key, theme: themeId, pick: {set, index, arrangement, calibration}, file: this.openFile(arrangement.file)}; }
      file = this.pending.file;
      if (!file.ready()) return false;
      file.setRate(play.rate); // each play is a little faster or slower, and so higher or lower (pick.js variation)
      built = {events: [], end: file.duration / play.rate, intro: 0, key: this.lastKey, seconds: file.duration / play.rate};
    } else {
      this.dropPending(); // a song file picked earlier for another wish is not wanted any more
      const data = this.piece(arrangement.piece);
      if (!data) return false;
      if (!arrangement.score) arrangement = {...arrangement, shift: (arrangement.shift ?? 0) + play.shift, bpm: arrangement.bpm * play.tempo}; // a score is played as written
      built = buildPerformance(data, arrangement);
    }
    this.pending = null;
    const {ctx} = this.audio.internals, gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const trim = arrangement.trim ?? CALIBRATION[`${themeId}.${set}.${calibration}`] ?? 1;
    const fade = {dry: gain(0), rev: gain(0), echo: gain(0)};
    fade.dry.connect(this.out.dry); fade.rev.connect(this.out.rev); fade.echo.connect(this.out.echo);
    const perf = {theme: themeId, set, index, piece: arrangement.piece, arrangement, ...built, startT: t, idx: 0, fade, trim, level: 0, fadeStart: t, fadeFrom: 0, fadeTo: 1, fadeEnd: t + FADE, fadingOut: false, stems: {}, looping: !!this.wish.loop, tenseBase: theme.tense ?? 0, ended: false, file};
    if (file) { file.out.connect(fade.dry); file.play(); } // a song file is already mixed: no stems, no reverb or echo sends
    else for (const [name, wet, echo] of [["lead", arrangement.lead.wet, arrangement.lead.echo], ["bass", arrangement.bass.wet, 0], ["pad", arrangement.pad.wet, arrangement.pad.echo ?? 0], ["color", arrangement.color?.wet ?? 0, arrangement.color?.echo ?? 0], ["perc", 0.3, 0], ["tension", 0.4, 0]]) {
      const g = gain(name === "tension" ? 0 : 1), w = gain(wet ?? 0), e = gain(echo ?? 0);
      g.connect(fade.dry); g.connect(w); w.connect(fade.rev); g.connect(e); e.connect(fade.echo);
      perf.stems[name] = g;
    }
    this.fadeIn(perf, t);
    this.last[themeId] = {set, index};
    this.history.set(picked.historyKey, picked.bag); // the shuffle bag of this pool after the pick (pick.js pickFromBag)
    this.recent = [...this.recent, pieceId(picked.arrangement)].slice(-RECENT_ANYWHERE);
    this.lastKey = built.key;
    this.current = perf; this.nextStart = null;
    return true;
  }

  /** Command. Forgets the song file that was picked and loading, and frees it. */
  dropPending() {
    this.pending?.file.dispose();
    this.pending = null;
  }

  /** Command. Fades a performance in (equal power) from its current level. */
  fadeIn(perf, t) {
    perf.fadeStart = t; perf.fadeFrom = perf.level; perf.fadeTo = 1; perf.fadeEnd = t + FADE;
    for (const g of Object.values(perf.fade)) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(perf.fadeFrom * perf.trim, t); g.gain.setValueCurveAtTime(fadeCurve(perf.fadeFrom * perf.trim, perf.trim), t, FADE); }
  }

  /** Command. Fades a performance out; it is freed once the fade is over. */
  fadeOut(perf, t) {
    perf.level = this.levelOf(perf, t);
    perf.fadeStart = t; perf.fadeFrom = perf.level; perf.fadeTo = 0; perf.fadeEnd = t + FADE_OUT; perf.fadingOut = true;
    for (const g of Object.values(perf.fade)) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(perf.fadeFrom * perf.trim, t); g.gain.setValueCurveAtTime(fadeCurve(perf.fadeFrom * perf.trim, 0), t, FADE_OUT); }
    this.fading.push(perf);
    if (this.current === perf) this.current = null;
  }

  /** Command. The performance ended by itself: nothing is cut, its reverb rings out, then it is freed. */
  release(perf, t) {
    perf.fadeEnd = t;
    this.fading.push(perf);
    if (this.current === perf) this.current = null;
  }

  /** Query. The fade level (0..1) of a performance at time t (equal-power curve between its fade start and end). */
  levelOf(perf, t) {
    const x = Math.min(1, Math.max(0, (t - perf.fadeStart) / (perf.fadeEnd - perf.fadeStart)));
    return perf.fadeFrom * Math.cos(x * Math.PI / 2) + perf.fadeTo * Math.sin(x * Math.PI / 2);
  }

  /** Command. Plays the events of a performance that are due within the lookahead. */
  schedule(perf, t) {
    if (perf.file) { perf.file.tick(this.audio.running !== false, perf === this.current && this.wish.loop); return; } // a song file has no notes: it only follows the context and the loop wish
    const horizon = t + LOOKAHEAD, {kit} = this.audio.internals, tension = this.tension, danger = Math.max(0, tension - perf.tenseBase);
    perf.stems.tension.gain.setTargetAtTime(tension * TENSION_GAIN, t, 0.3);
    perf.stems.lead.gain.setTargetAtTime(1 - LEAD_DUCK * danger, t, 0.5);
    while (perf.idx < perf.events.length && perf.startT + perf.events[perf.idx].t < horizon) {
      const e = perf.events[perf.idx++], when = perf.startT + e.t;
      if (when < t - 0.1) continue; // the page was hidden: do not play a pile of old notes at once
      if (e.stem === "tension" && tension < 0.03 && perf.tenseBase < 0.03) continue;
      VOICES[e.voice](kit, perf.stems[e.stem], Math.max(when, t), e.midi, {dur: e.dur, vel: e.vel, ...e.opts});
    }
  }

  /** Command. Frees performances whose fade-out is over. */
  sweep(t) {
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const p = this.fading[i];
      if (t < p.fadeEnd + RING_OUT) continue; // scheduled notes and the reverb ring out first
      for (const g of [...Object.values(p.stems), ...Object.values(p.fade)]) g.disconnect();
      p.file?.dispose();
      this.fading.splice(i, 1);
    }
  }

  /** Command. Moves the three output gains to the product of the stinger duck and the performer duck, with the time constant `tau`. Needs `ensureOut`. */
  applyDuck(t, tau) {
    const level = (this.stingerDucked ? DUCK_LEVEL : 1) * this.performerDuck;
    for (const g of [this.out.dry, this.out.rev, this.out.echo]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(level, t, tau); }
  }

  /**
   * Command. Lowers the ambient music to `level` (0..1, 1 = not lowered) because a gnome performance is heard (performers/mix.js duckLevel), so the two do not fight. Cheap; call every frame.
   * A change smaller than DUCK_STEP is ignored (it is not audible and each change restarts the gain's ramp). Before the output nodes exist nothing is stored, so the next call applies it.
   */
  setPerformerDuck(level) {
    if (!this.ensureOut() || Math.abs(level - this.performerDuck) < DUCK_STEP) return;
    this.performerDuck = level;
    this.applyDuck(this.clock(), PERFORMER_DUCK_TAU);
  }

  /** Command. Duck the music for a stinger and play it. */
  stinger(name) {
    const def = STINGERS[name];
    if (!def) throw new Error(`music: unknown stinger "${name}"`);
    if (!this.ensureOut()) return false;
    const t = this.clock() + 0.02, {kit} = this.audio.internals;
    const {tonic, mode} = this.current?.key ?? this.lastKey;
    this.stingerDucked = true; this.applyDuck(t, DUCK_TAU);
    this.duckUntil = t + def.duck;
    for (const [at, degree, dur, vel] of def.notes) {
      const degrees = Array.isArray(degree) ? degree : [degree];
      if (def.voice === "pad") VOICES.pad(kit, this.out.stinger, t + at, degrees.map(d => degreeNote(tonic, mode, d) - 12), {dur, vel, cut: [700, 2200], attack: 0.25, release: 1.6});
      else for (const d of degrees) VOICES[def.voice](kit, this.out.stinger, t + at, degreeNote(tonic, mode, d), {dur, vel});
      if (def.color) VOICES[def.color](kit, this.out.stingerWet, t + at, degreeNote(tonic, mode, degrees[degrees.length - 1]) + 12, {dur, vel: vel * 0.4});
    }
    this.stingerLog.push({name, at: t});
    return true;
  }

  /** Command. Per frame: decides, starts, schedules, fades. */
  update(dt) {
    if (this.loadError) throw this.loadError;
    if (!this.ensureOut()) return;
    const t = this.clock(), w = this.wish;
    this.checkFiles();
    if (this.pending && this.pending.theme !== w.theme) this.dropPending(); // the place changed while its song was loading
    // unduck after a stinger
    if (this.duckUntil && t > this.duckUntil) { this.stingerDucked = false; this.applyDuck(t, DUCK_TAU * 4); this.duckUntil = 0; }
    // tension follows danger, or the theme's own level
    const want = Math.max(w.danger, this.current?.tenseBase ?? 0), tau = want > this.tension ? TENSION_UP : TENSION_DOWN;
    this.tension += (want - this.tension) * (1 - Math.exp(-dt / tau));
    // a wish must hold for DWELL seconds (urgent ones do not wait)
    if (!this.candidate || this.candidate.theme !== w.theme) { this.candidate = {theme: w.theme}; this.candidateSince = t; if (w.theme !== null) { this.prefetch(w.theme); this.warmFile(w); } }
    const stable = w.urgent || t - this.candidateSince >= DWELL;
    const preset = FREQUENCY[this.frequency];
    if (this.nextStart === null && !this.current && !this.starting) this.nextStart = t + between(preset.first, this.rand());
    const cur = this.current;
    if (cur) {
      if (cur.theme !== w.theme && stable && !protectsSong(cur, w)) { // the place changed: fade this one out, start the new one (at once for events or "always")
        this.fadeOut(cur, t);
        this.nextStart = t + (w.urgent || this.frequency === "always" ? 0 : SWITCH_PAUSE + FADE_OUT * 0.3);
      } else {
        this.schedule(cur, t);
        if (cur.file ? cur.file.finished() : t >= cur.startT + cur.end) { // the performance is over: its notes have rung out; silence (or a loop) follows
          this.release(cur, t);
          this.nextStart = w.loop ? t : t + restSeconds(preset.gap, this.rand);
        }
      }
    } else if (this.nextStart !== null) {
      if (stable && this.lastTheme !== null && this.candidate.theme !== this.lastTheme && !w.urgent) this.nextStart = Math.min(this.nextStart, t + preset.gap[0] * 0.5);
      if (t >= this.nextStart && w.theme !== null) { // a silent wish starts nothing
        if (this.startPerformance(w.theme, w.variant, w.explicit, t, w.world, w.moods)) { this.lastTheme = w.theme; this.nextStart = null; this.schedule(this.current, t); }
      }
    }
    // a piece that is fading out keeps playing its notes while its gain falls (cutting the notes made a 1 to 3 s hole in every cross-fade)
    for (const p of this.fading) if (t < p.fadeEnd) this.schedule(p, t);
    this.sweep(t);
  }

  /** Command. A song file that failed to load or play is reported (health.js) and thrown by the next update, like a piece that failed to load. */
  checkFiles() {
    for (const perf of [this.current, ...this.fading, this.pending]) {
      const error = perf?.file?.error;
      if (error) { this.loadError = error; reportLoadFailure(error, `the song file ${perf.file.url}`); throw error; }
    }
  }

  /** Query. A snapshot for the dev page and tests. */
  stats() {
    const c = this.current, t = this.clock();
    return {theme: c?.theme ?? null, set: c?.set ?? null, piece: c?.piece ?? null, elapsed: c ? t - c.startT : 0, length: c?.end ?? 0, nextIn: this.nextStart === null ? null : Math.max(0, this.nextStart - t), tension: this.tension, fading: this.fading.length, frequency: this.frequency, wish: this.wish.theme};
  }
}
