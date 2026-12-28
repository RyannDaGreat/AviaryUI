/**
 * Audio: synthesized sound effects and procedural music with the plain Web Audio API (no samples, no files, no AudioWorklet).
 *   createAudio() -> {attach(game), detach(), update(game, dt, camera), resume(), applySettings(audioSettings), playTitle(), stopTitle(), debug()}
 * The engine calls attach/detach/update. `resume()` starts the AudioContext (browsers need a user gesture): attach() also arms one-shot
 * listeners for the first pointer or key press, so the engine does not have to call it.
 * `applySettings({master, sfx, music, muted})` takes values 0..1 and is cheap to call every frame.
 * Graph: sfx bus and music bus -> master gain -> compressor -> destination. One AudioContext per page; the context is created in `resume()`,
 * never at import time (this file also loads in Node for tests, where a fake context is passed as `options.ctx`).
 * Sound events: `game.emit("sfx", {key, x, y, vol})` (see sfx.js). Music: update() reads the game each frame (see music_select.js).
 */
import {createSfxPlayer, recipeFor, UnknownSfxError} from "./sfx.js";
import {createMusicDirector} from "./music.js";
import {pickTrack, readState} from "./music_select.js";

export const DEFAULT_SETTINGS = {master: 0.7, sfx: 0.8, music: 0.5, muted: false};
export const MUSIC_TRIM = 0.55;  // the music bus runs below the effects at equal slider positions, so effects stay readable over it
const SETTINGS_SMOOTH = 0.05;  // seconds time constant of volume changes: no clicks when a slider moves
const TICK_MS = 250;  // music scheduler timer period; music.js schedules 1.2 s ahead, so a late timer or slow frame never gaps the beat
const GESTURE_EVENTS = ["pointerdown", "keydown", "touchstart"];
const COMPRESSOR = {threshold: -16, knee: 12, ratio: 4, attack: 0.004, release: 0.2};  // keeps loud boss moments from clipping

/** Command. Build the shared graph: sfx bus + music bus -> master -> compressor -> destination. */
function buildGraph(ctx) {
  const master = ctx.createGain(), compressor = ctx.createDynamicsCompressor(), sfxBus = ctx.createGain(), musicBus = ctx.createGain();
  for (const [name, value] of Object.entries(COMPRESSOR)) compressor[name].value = value;
  sfxBus.connect(master); musicBus.connect(master); master.connect(compressor); compressor.connect(ctx.destination);
  return {master, sfxBus, musicBus};
}

/** Query. The AudioContext class of this browser; throws when there is none. */
function audioContextClass() {
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Ctx) throw new Error("this browser has no Web Audio (AudioContext)");
  return Ctx;
}

/**
 * Command. Create the audio system.
 * @param {{ctx?: object}} [options] `ctx`: an AudioContext (or a fake one in tests) to use instead of creating one on `resume()`
 */
export function createAudio(options = {}) {
  let ctx = options.ctx ?? null, graph = null, sfx = null, music = null, timer = null;
  let game = null, camera = null, titleActive = false, unlisten = [];
  let settings = {...DEFAULT_SETTINGS};
  const reportedSfx = new Set();

  /** Command. Push the settings onto the bus gains. */
  function applyLevels() {
    if (!graph) return;
    const now = ctx.currentTime;
    graph.master.gain.setTargetAtTime(settings.muted ? 0 : settings.master, now, SETTINGS_SMOOTH);
    graph.sfxBus.gain.setTargetAtTime(settings.sfx, now, SETTINGS_SMOOTH);
    graph.musicBus.gain.setTargetAtTime(settings.music * MUSIC_TRIM, now, SETTINGS_SMOOTH);
  }

  /** Command. Create the context, graph, effect player and music director (once). */
  function ensureContext() {
    if (graph) return;
    ctx = ctx ?? new (audioContextClass())();
    graph = buildGraph(ctx);
    sfx = createSfxPlayer({ctx, bus: graph.sfxBus});
    music = createMusicDirector({ctx, out: graph.musicBus});
    applyLevels();
  }

  /** Command. Run the music scheduler from a timer too, so a slow or hidden frame loop never stops the music. */
  function startTimer() {
    if (timer !== null || typeof globalThis.setInterval !== "function") return;
    timer = globalThis.setInterval(() => music.tick(), TICK_MS);
  }

  /** Command. One sfx event from the game. A key without a recipe is reported once (console.error) and skipped, so a missing sound never crashes the game loop. */
  function onSfx(event) {
    try { recipeFor(event.key); } catch (err) {
      if (!(err instanceof UnknownSfxError)) throw err;
      if (!reportedSfx.has(event.key)) { reportedSfx.add(event.key); console.error(err.message); }
      return;
    }
    if (graph && ctx.state === "running") sfx.play(event);
  }

  /** Command. Death and victory stings. */
  const onDied = () => { if (graph) music.sting("death"); };
  const onBoss = event => { if (graph && event.state === "end" && event.won) music.sting("victory"); };

  /** Command. Start the context on the first user gesture (arms once; removes itself). */
  function armGesture() {
    if (typeof globalThis.addEventListener !== "function") return;
    const fire = () => { disarm(); audio.resume(); };
    const disarm = () => { for (const name of GESTURE_EVENTS) globalThis.removeEventListener(name, fire); };
    for (const name of GESTURE_EVENTS) globalThis.addEventListener(name, fire);
    unlisten.push(disarm);
  }

  const audio = {
    /** Command. Subscribe to a game's events. */
    attach(g) {
      audio.detach();
      game = g; titleActive = false;
      unlisten.push(g.on("sfx", onSfx), g.on("died", onDied), g.on("boss", onBoss));
      armGesture();
    },

    /** Command. Unsubscribe from the game and fade the music out. */
    detach() {
      for (const off of unlisten) off();
      unlisten = [];
      game = null;
      if (music) music.stop();
    },

    /** Command. Per frame: positional listener, the music choice, and the music scheduler. Does nothing until `resume()` has created the context. */
    update(g, dt, cam) {
      if (!graph) return;
      camera = cam ?? camera;
      if (camera) sfx.setListener(camera.x, camera.y);
      const state = g ? readState(g) : {title: titleActive};
      if (g || titleActive) {
        const choice = pickTrack(state);
        music.request(choice.track, choice);
      } else music.request(null, {urgent: false});
      music.tick();
      sfx.update(ctx.currentTime);
    },

    /** Command. Start (or resume) the audio context. Call from a user gesture; safe to call again. */
    resume() {
      ensureContext();
      startTimer();
      return Promise.resolve(ctx.resume()).catch(err => { console.error("audio: the AudioContext could not start", err); throw err; });
    },

    /** Command. Apply {master, sfx, music, muted}. Missing fields keep their value. Cheap to call every frame. */
    applySettings(s) {
      const next = {...settings, ...s};
      if (Object.keys(next).every(k => next[k] === settings[k])) return;
      settings = next;
      applyLevels();
    },

    /** Command. Play the title screen music (when no game is attached). `update(null, dt)` keeps it going; attach() ends it. */
    playTitle() { titleActive = true; },

    /** Command. Stop the title music. */
    stopTitle() { titleActive = false; },

    /** Query. Debug snapshot for tests and the browser check: context state, current track, voices, reported unknown keys, settings. */
    debug() {
      const m = music ? music.debug() : {track: null, intensity: 0, fading: [], instances: 0, silentHold: false};
      return {state: ctx ? ctx.state : "none", ...m, voices: sfx ? sfx.liveVoices() : 0, unknownSfx: [...reportedSfx], settings: {...settings}, sampleRate: ctx?.sampleRate ?? 0};
    },
  };
  return audio;
}
