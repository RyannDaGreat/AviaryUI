/**
 * Sound effect player: the recipe registry, positional gain and pan, pitch variation, and a voice limit.
 * `createSfxPlayer({ctx, bus})` returns `{play(event), update(now), setListener(x, y), liveVoices()}`.
 * An unknown key throws `UnknownSfxError` from `recipeFor` and from `play`. The glue in audio.js reports it (one console.error per key) so a missing recipe is never silent.
 */
import {createVoice, play as playLayers, cutVoice} from "./synth.js";
import {TERRAIN} from "./sfx_terrain.js";
import {PLAYER} from "./sfx_player.js";
import {WEAPONS} from "./sfx_weapons.js";
import {CREATURES} from "./sfx_creatures.js";
import {BOSSES} from "./sfx_bosses.js";

export const RECIPES = {...TERRAIN, ...PLAYER, ...WEAPONS, ...CREATURES, ...BOSSES};

const PITCH_JITTER = 0.06;  // each play shifts its pitch by up to this fraction either way so repeats do not sound machine-made
const LATENCY = 0.005;  // seconds between "now" and the start of a sound, so the first samples are never scheduled in the past
const NEAR_PX = 120, FAR_PX = 720;  // world px: full volume inside NEAR_PX, silent at FAR_PX; the default view is about 480 px wide
const PAN_PX = 360;  // world px of horizontal offset that pans fully left or right
const MAX_PAN = 0.85;  // never hard-pan: a sound fully in one ear is tiring over headphones
// Hard limits (CPU): one voice is up to about ten live audio nodes mixed on the audio thread. Digging or a machine gun can ask for dozens of
// voices per second; unbounded, the audio thread underruns and the whole mix glitches. The oldest voice is cut when a limit is reached.
export const MAX_VOICES_PER_KEY = 4;
export const MAX_VOICES = 64;

export class UnknownSfxError extends Error {
  constructor(key) { super(`unknown sfx key "${key}": add a recipe in src/game/audio/sfx_*.js`); this.name = "UnknownSfxError"; this.key = key; }
}

/**
 * Query. The recipe (list of layer specs) for a key; throws UnknownSfxError for a key with no recipe.
 * @example recipeFor("coin").length // 2
 */
export function recipeFor(key) {
  const recipe = RECIPES[key];
  if (!recipe) throw new UnknownSfxError(key);
  return recipe;
}

/**
 * Pure function. Volume and stereo pan of a sound at (x, y) heard from `listener`; gain 0 beyond FAR_PX.
 * A sound with no position (x not a number) or with no listener yet plays centred at full volume.
 * @returns {{gain: number, pan: number}} gain 0..1, pan -1 (left) .. 1 (right)
 * @example spatial({x: 0, y: 0}, {x: 0, y: 0}) // {gain: 1, pan: 0}
 * @example spatial({x: 360, y: 0}, {x: 0, y: 0}).pan // 0.85 (to the right of the listener)
 * @example spatial({x: 5000, y: 0}, {x: 0, y: 0}).gain // 0
 */
export function spatial(at, listener) {
  if (!listener || !Number.isFinite(at.x)) return {gain: 1, pan: 0};
  const dx = at.x - listener.x, dy = (at.y ?? listener.y) - listener.y, dist = Math.hypot(dx, dy);
  const closeness = Math.min(1, Math.max(0, 1 - (dist - NEAR_PX) / (FAR_PX - NEAR_PX)));
  return {gain: closeness * closeness, pan: Math.max(-MAX_PAN, Math.min(MAX_PAN, dx / PAN_PX * MAX_PAN))};
}

/**
 * Command. Create the effect player on a context and a bus (the sfx bus node).
 * @param {{ctx: AudioContext, bus: AudioNode, random?: () => number}} o `random` is the pitch jitter source (a test passes a fixed one)
 */
export function createSfxPlayer({ctx, bus, random = Math.random}) {
  let listener = null;
  const voices = [];  // {key, v, panner, cut}, oldest first

  /** Command. Drop voices whose sound has ended: disconnect their nodes so the browser can free them. */
  function prune(now) {
    for (let i = voices.length - 1; i >= 0; i--) {
      if (voices[i].v.end > now) continue;
      voices[i].panner.disconnect();
      voices[i].v.out.disconnect();
      voices.splice(i, 1);
    }
  }

  /** Command. Fade out the oldest voice still sounding (of `key` when given, else of any key). It stays listed until `prune` frees it. */
  function dropOldest(now, key) {
    const e = voices.find(x => !x.cut && (key === undefined || x.key === key));
    cutVoice(e.v, now);
    e.cut = true;
  }

  /** Command. Play one sfx event {key, x, y, vol}. Out of hearing range plays nothing. Unknown key: throws UnknownSfxError. */
  function playEvent({key, x, y, vol = 1}) {
    const recipe = recipeFor(key);
    const {gain, pan} = spatial({x, y}, listener);
    if (gain * vol <= 0) return null;
    const now = ctx.currentTime;
    prune(now);
    if (voices.filter(e => !e.cut && e.key === key).length >= MAX_VOICES_PER_KEY) dropOldest(now, key);
    if (voices.filter(e => !e.cut).length >= MAX_VOICES) dropOldest(now);
    const out = ctx.createGain(), panner = ctx.createStereoPanner();
    out.gain.value = gain * vol;
    panner.pan.value = pan;
    out.connect(panner); panner.connect(bus);
    const v = createVoice(ctx, out, now + LATENCY, 1 + (random() * 2 - 1) * PITCH_JITTER);
    playLayers(v, recipe);
    voices.push({key, v, panner, cut: false});
    return v;
  }

  return {
    play: playEvent,
    setListener(x, y) { listener = {x, y}; },
    /** Command. Per frame housekeeping: free ended voices. */
    update(now) { prune(now); },
    /** Query. Number of voices still sounding (voices being faded out by the limit are not counted). */
    liveVoices() { return voices.filter(e => !e.cut).length; },
  };
}
