/**
 * User settings: defaults, load and save in localStorage (per browser). Unknown or missing keys fall back to the defaults;
 * a storage failure is reported on the console and the settings still work for this session.
 */
import {defaultBindings} from "./input.js";
import {GRAPHICS_PRESETS} from "./shaders/constants.js";
import {EFFECT_DEFAULTS} from "./effects/toggles.js";
import {WARP_DEFAULTS} from "./warpnoise/options.js";
import {PHONE_BUDGET_MIB} from "./budget/limits.js";

const STORAGE_KEY = "penguin-voxel.settings";

/** Default settings. Ranges for the sliders live in the settings dialog. */
export const DEFAULT_SETTINGS = {
  memoryBudgetMiB: 0, // the memory governor's budget in MiB (budget/limits.js): 0 by device (a phone or tablet has one, a desktop none), -1 none, else the number; Settings, Memory
  viewDistance: 7, farDistance: 512, quality: 1, autoQuality: false, graphics: 1, ...GRAPHICS_PRESETS[1], blockVariety: 2, camera: 0, fov: 78, sensitivity: 1, invertY: false,
  placeFog: true, // fog by place, the "Place fog" switch (alive/placefog.js)
  planeLivery: "none", // camouflage of the friendly planes you launch ("none" or a key of fleet/livery.js LIVERIES; /livery)
  friendlyFire: false, // "Other players can hurt me": bullets, blades and blasts of other players hurt you online (net/pvp.js); off, they pass through you
  netStats: false, // "Network stats and ping": a readout of bytes per second sent and received, by message type, and each player's ping (net/stats.js, ui/NetOverlay.svelte)
  damageNumbers: false, // numbers that rise from a creature you hit with a gun or a bow (military/guns.js, weapons/hitfeed.js; Settings, Damage numbers)
  slowRides: false, // "Slow rides while the world loads": a ride (coaster, cart) brakes toward the land that is loaded when the land ahead is late (rails/stream.js); off (the default), a ride keeps its physical speed and the world loads along the route ahead of it
  smartEnemies: true, // "Smart enemies": armed enemies see and hear fairly, take cover, search, flank and heal (smart/); off, the old brains run
  hardcorePets: false, // "Hardcore pets": a tamed pet can really die; off, it goes down hurt and a vet or rest brings it back (pets/rules.js; Settings)
  regionAnnouncements: true, // the small zone card at the top left and its bell when you enter a new region (bestiary/runtime.js watchZone; Settings, Sound)
  master: 0.8, sfx: 1, music: 0.6, musicFrequency: "sometimes", ambience: 0.7, wind: 1, /* a multiplier of every wind sound: ambience wind, gusts, the glider's wind, a ride's wind (audio.js volumes.wind; Settings, Wind) */ whoosh: 0.5, /* the rush of blocks passing close at speed: coaster, flight, fall (sound/whoosh.js; Settings, Whoosh; 0 = off) */ dynamicReverb: true,
  robotChatter: "rare", // how much the test facility's steward says on its own: "rare", "normal" (the old cadence) or "off" (chatter.js; Settings, Sound)
  robotVoice: 1, robotVoiceOn: true, // the recorded voice of the test facility's steward (testlab/voice.js): its volume (audio bus "voice") and whether it speaks aloud (captions always show)
  detailStrength: 1, // Surface detail: a multiplier of the baked texel slopes (Settings slider); whether it is on is surfaceDetail, from the graphics level
  seasonClock: "turn", // "turn": the year goes round (seasons.js YEAR_DAYS), or a season name to keep it that season (Settings, Season clock)
  clouds: true, particles: true, weather: true, puddles: true, /* rain puddles, their splashes and wet prints (weather/puddles.js; Settings, Puddles) */ weatherParticles: 1, ...EFFECT_DEFAULTS, brightness: 1, minLight: 1, bobbing: true, screenShake: true, showHints: true,
  touchControls: "auto", // "auto": the touch pads show while the touch screen is the device in use; "on": always; "off": never (touch/mode.js)
  touchHand: "right", // the hand on the buttons: "right" puts the buttons at the right and the stick at the left; "left" mirrors them (touch/pads.js)
  touchSize: 1, // pad size: a multiplier of the kit's square unit (voxel.css --touch-scale)
  touchOpacity: 0.6, // how solid the pads are (voxel.css --touch-opacity)
  touchLook: 1, // look speed of a finger drag, a multiplier of touch/math.js LOOK_PER_PIXEL_RATIO
  touchTapUse: true, // tap the view to place or use, press and hold it to mine (the pad buttons always work)
  touchHaptics: true, // a short buzz on a press, where the browser has navigator.vibrate (not iOS Safari)
  touchLayout: {}, // pad id to its own place {right, bottom | top} in units (touch/pads.js applyLayout); the Move buttons editor writes it
  touchStick: "floating", // "floating": the stick appears under the thumb; "fixed": it stays at the corner
  warp: {...WARP_DEFAULTS}, // options of the warped-noise view (Shift+P); whether it is on is not saved
  bindings: defaultBindings(),
};

/**
 * Far view choices in blocks (0 = off), about half an octave apart. The last step is where the depth buffer runs out: with 24 depth
 * bits and the camera's near plane at 0.06 blocks (render.js), two surfaces d blocks away are told apart only when they lie about
 * d² / (0.06 · 2^24) blocks apart. At 32768 that is about 1070 blocks, the width of a far cell there (lod/layout.js: cells are about
 * d / 32 wide at distance d), so hills farther out would flicker through each other.
 */
export const FAR_VIEW_STEPS = [0, 128, 192, 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096, 6144, 8192, 12288, 16384, 24576, 32768];

/**
 * View distance choices in columns (16 blocks each): every whole number up to 32, then about a quarter octave apart. The last step is
 * the same depth-buffer limit as the far view: the camera's far plane follows the view distance (render.js applyRange), and 2048
 * columns is 32768 blocks. Nothing else stops a larger choice from working; the cost is memory and loading time, which grow with the
 * square of the distance (about 4200 columns are meshed at 32, about 16600 at 64), and the Settings label shows the estimate.
 */
export const VIEW_DISTANCE_STEPS = [...Array.from({length: 31}, (_, i) => i + 2), 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 448, 512, 640, 768, 896, 1024, 1280, 1536, 1792, 2048];

/**
 * Memory one meshed column takes on ordinary land, in MiB, measured at view distance 7 (seed penguin, 225 meshed columns): blocks 0.08,
 * light 0.03, mesh arrays 0.82 kept per section plus 0.82 in the joined buffers of the renderer, and 0.82 on the GPU. Deep caves and
 * mountains take more.
 */
const MESHED_COLUMN_MIB = 2.6;

/**
 * Pure function. The Settings label of a view distance: the columns, and for large distances about how much memory the meshed columns
 * take ((2R + 1)^2 of them).
 * @example viewLabel(7) // "7 columns"
 * @example viewLabel(64) // "64 · 42 GB"
 * @example viewLabel(2048) // "2048 · 42 TB"
 */
export function viewLabel(columns) {
  const gib = (2 * columns + 1) ** 2 * MESHED_COLUMN_MIB / 1024;
  if (gib * 1024 < VIEW_MEMORY_SHOWN_MIB) return `${columns} columns`;
  return `${columns} · ${gib < 1024 ? `${Math.round(gib)} GB` : `${Math.round(gib / 1024)} TB`}`; // short: the readout is two buttons wide
}
/** From this much memory on the label says how much (smaller amounts fit any machine that runs the game). */
const VIEW_MEMORY_SHOWN_MIB = 1024;

/**
 * Pure function. Index of the step nearest to a value in a list of steps.
 * @example nearestStep([2, 4, 8], 5) // 1
 * @example nearestStep(VIEW_DISTANCE_STEPS, 7) // 5
 */
export const nearestStep = (steps, value) => steps.reduce((best, v, i) => Math.abs(v - value) < Math.abs(steps[best] - value) ? i : best, 0);

/**
 * Pure function. Index of the far view step nearest to a distance.
 * @example farViewStep(512) // 5
 * @example farViewStep(600) // 5
 * @example farViewStep(0) // 0
 */
export const farViewStep = blocks => nearestStep(FAR_VIEW_STEPS, blocks);

/**
 * Query. Reads saved settings merged over the defaults.
 * @returns {typeof DEFAULT_SETTINGS}
 */
/** Default bindings that were changed: [action, old default, new default]. A saved binding that is still the old default takes the new one (Ctrl+W closes a browser tab; F is fullscreen now; J opens Warp, so the ship rocket moved to K). */
const MOVED_BINDINGS = [["sprint", "ControlLeft", "KeyR"], ["lamp", "KeyF", "KeyL"], ["rocket", "KeyJ", "KeyK"]];

/** Saved binding ids of the three actions that the one Look closer key replaced (hail a shuttle, Field Guide, read a sign). */
const LOOK_OLD_IDS = ["read", "guide", "hail"];

/**
 * Command. Folds the old Hail, Field Guide and Read bindings into the one Look closer binding, in place: a key the owner moved (not U) wins, and the old ids go
 * (a leftover id would keep claiming its key from the game after the owner rebinds Look closer).
 *
 * @param {Record<string, string>} bindings - merged bindings; `look` and the old ids are changed
 * @param {Record<string, string>|undefined} saved - the bindings as saved in the browser
 * @example // saved {guide: "KeyG"} -> bindings.look === "KeyG", bindings.guide undefined
 */
export function migrateLook(bindings, saved) {
  const moved = LOOK_OLD_IDS.map(id => saved?.[id]).find(code => code && code !== DEFAULT_SETTINGS.bindings.look);
  if (moved && !saved.look) bindings.look = moved;
  for (const id of LOOK_OLD_IDS) delete bindings[id];
}

/**
 * The "Phone" preset of Settings (a button): the lightest picture the game offers, for a phone's GPU, memory and battery. It is also where a phone starts the
 * first time (a touch screen with no mouse and no saved settings). Resolution 0.5 is times the device pixel ratio, so a phone at ratio 3 draws at ratio 1.5.
 * View distance 4 columns is about a fifth of the meshed columns of the default 7 (memory and load time grow with its square); the far view stays on, short.
 */
export const PHONE_PRESET = {graphics: 0, ...GRAPHICS_PRESETS[0], quality: 0.5, autoQuality: true, viewDistance: 4, farDistance: 192, particles: false, weatherParticles: 0.5, volumetricClouds: false, memoryBudgetMiB: PHONE_BUDGET_MIB};

/**
 * Pure function. The settings a first visit starts with: the defaults, with the Phone preset on a touch screen that has no mouse.
 * @param {{coarse: boolean, hover: boolean}} env - `(pointer: coarse)` and `(any-hover: hover)`
 * @example firstSettings({coarse: true, hover: false}).viewDistance // 4
 * @example firstSettings({coarse: false, hover: true}).viewDistance // 7
 */
export const firstSettings = ({coarse, hover}) => coarse && !hover ? {...DEFAULT_SETTINGS, ...PHONE_PRESET} : DEFAULT_SETTINGS;

export function loadSettings() {
  let saved = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) saved = JSON.parse(raw);
  } catch (err) { console.error("Penguin Voxel: could not read saved settings:", err); }
  // settings saved before the graphics sub-options existed take the sub-options of their graphics level
  const bindings = {...DEFAULT_SETTINGS.bindings, ...(saved.bindings ?? {})};
  for (const [action, was, now] of MOVED_BINDINGS) if (bindings[action] === was) bindings[action] = now;
  migrateLook(bindings, saved.bindings);
  const start = Object.keys(saved).length ? DEFAULT_SETTINGS : firstSettings({coarse: matchMedia("(pointer: coarse)").matches, hover: matchMedia("(any-hover: hover)").matches}); // a first visit on a phone starts light
  return {...start, ...GRAPHICS_PRESETS[saved.graphics ?? start.graphics], ...saved, bindings};
}

/** Command. Writes settings to localStorage. */
export function saveSettings(settings) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); }
  catch (err) { console.error("Penguin Voxel: could not save settings:", err); }
}
