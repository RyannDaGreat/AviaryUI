/**
 * Shared constants. Units are metres-ish "world units"; Y is up.
 * A domino faces +Z (local): it falls toward +Z, its -Z face ends up on top ("face" colour).
 * World forward of a domino with yaw a is (sin a, 0, cos a).
 */

/** Base domino size at scale k=1. Ratio 1 : 3.1 : 6.2 like a real tile. thickness is along local Z, width along X. */
export const DOMINO = {thickness: 0.16, width: 0.5, height: 1.0};

/** Physics defaults. Gravity is stronger than 9.8 so a 1-unit tile falls as briskly as a real 5 cm tile does. */
export const PHYSICS = {gravity: 30, friction: 0.55, floorFriction: 0.7, dominoDensity: 1, ballDensity: 3, linearDamping: 0.01, angularDamping: 0.02};

/** Default centre-to-centre spacing as a fraction of the tile height (tuned with the headless sim test). */
export const DEFAULT_SPACING = 0.5;

/** A tile counts as fallen once its up-vector tilts this far from vertical (cos of 50 degrees). */
export const FALLEN_UP_Y = Math.cos(50 * Math.PI / 180);

/** Quality presets: physics steps per second (of simulated time) and solver iterations. */
export const QUALITY = {
  low: {label: "Low", hz: 60, iterations: 4},
  medium: {label: "Medium", hz: 90, iterations: 4},
  high: {label: "High", hz: 120, iterations: 6},
  ultra: {label: "Ultra", hz: 240, iterations: 8},
};

/** Tile size presets: scale k applied to DOMINO. */
export const SIZES = [
  {value: 0.5, label: "Mini"},
  {value: 1, label: "Normal"},
  {value: 1.6, label: "Large"},
  {value: 2.6, label: "Giant"},
];

/** Slow-motion steps (simulation seconds per real second). */
export const SPEEDS = [
  {value: 1, label: "1x"},
  {value: 0.5, label: "1/2x"},
  {value: 0.25, label: "1/4x"},
  {value: 0.1, label: "1/10x"},
  {value: 0.03, label: "1/30x"},
];

/** Snap grid steps in world units (0 = off). */
export const SNAPS = [
  {value: 0, label: "Off"},
  {value: 0.25, label: "0.25"},
  {value: 0.5, label: "0.5"},
  {value: 1, label: "1.0"},
];

/** Recording rate of the replay, in frames per simulated second. */
export const REPLAY_HZ = 30;  // half the display rate keeps a long stress run small in memory; playback interpolates between frames

/** Keyframe interval of the replay recording, in frames: full pose copies so scrubbing never replays from the start. */
export const REPLAY_KEYFRAME = 30;

/** Player eye height and walk speeds, world units. */
export const PLAYER = {eye: 1.25, walk: 4, sprint: 9, reach: 12, throwSpeed: 16, pushSpeed: 3.2, flickSpeed: 8, ballRadius: 0.3};

/** Collision membership bits: statics are rayable by the player, dominoes are not. */
export const GROUP = {static: 0x0002, domino: 0x0001, prop: 0x0004};
