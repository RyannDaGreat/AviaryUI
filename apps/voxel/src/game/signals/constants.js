/**
 * Numbers of the signal system. The game's power is light, so a signal is a beam: an input part is a source that sends a beam while it is on,
 * a logic part reads how much light reaches it and sends a new beam, an output part acts while light reaches it. These constants say how strong
 * a signal beam is and how long each part takes. All times are ticks of the light engine (TICK_HZ = 20 per second).
 */
import {BIN_COUNT, LANTERN_BIN, POWER_MIN} from "../light/constants.js";

export {POWER_MIN};

/** Signal strength has 15 steps, like a comparator reading in other block games: 0 is off, 15 is a full lantern beam. */
export const LEVELS = 15;
/** Milli-lumens that one strength step is worth: a full beam holds BIN_COUNT * LANTERN_BIN. */
export const LEVEL_MLM = Math.floor(BIN_COUNT * LANTERN_BIN / LEVELS);

/** Ticks a button stays on after a press: stone is quick, wood is slow. */
export const BUTTON_TICKS = {button_stone: 20, button_wood: 30};
/** Ticks a light-break sensor holds its output after something crossed its line (a walking player crosses a line in about 4 ticks, too short for a door). */
export const TRIPWIRE_HOLD = 10;
/** Cells a light-break sensor looks along its line. Cost bound: every sensor scans its line on every tick and draws one box per cell. */
export const TRIPWIRE_RANGE = 24;
/** Ticks the output of an observer and of a rail eye stays on after the event. */
export const PULSE_TICKS = 3;
/** Ticks a delay relay waits, by its setting 0..3 (a fifth of a second to a second and a half). */
export const RELAY_DELAYS = [4, 10, 20, 30];
/** Entity weight on a weighted plate: a body counts this many steps, an item drop counts one step per item. */
export const BODY_WEIGHT = 5;

/** Ticks between two items a hopper moves, and between two items a sorter moves. */
export const HOPPER_TICKS = 8, SORTER_TICKS = 4;

/** Notes: 25 semitones, from F sharp 3 to F sharp 5. The setting 12 is the base pitch of the instrument. */
export const NOTE_STEPS = 25, NOTE_BASE_STEP = 12;
/** Pitch multipliers are relative to the instrument's own base (see sfx.js). */
export const NOTE_NAMES = ["F#", "G", "G#", "A", "A#", "B", "C", "C#", "D", "D#", "E", "F"];

/** Distance (blocks) at which parts draw their models; farther away they are still simulated by the light engine. Drawing cost, not a game rule. */
export const VIEW_RADIUS = 64;

/** The concrete colours: dye key, display name, block colour. They are the plaster hues of the region palettes (textures/palette.js), so concrete sits with the plaster of a place. */
export const CONCRETE_COLORS = [
  ["red", "Red", "#bf5a4e"], ["orange", "Orange", "#d98c4c"], ["yellow", "Yellow", "#dcc058"], ["green", "Green", "#68a052"], ["teal", "Teal", "#4a9e9a"],
  ["blue", "Blue", "#5a7cc0"], ["purple", "Purple", "#8a68b4"], ["pink", "Pink", "#df98b8"], ["black", "Black", "#5a5b66"],
];
/** Pieces of sand, pebble and dye that make a batch of powder, and how many powder blocks a batch gives. */
export const POWDER_BATCH = 8;
