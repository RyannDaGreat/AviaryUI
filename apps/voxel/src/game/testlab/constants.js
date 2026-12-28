/**
 * The Larkspur Deep Annex ("test facility"): names, sizes and numbers shared by the generator, the runtime and the tests.
 *
 * Story: Larkspur Gate Works, a research company nobody remembers, built a deep annex under a jungle ruin to test its Gate Emitter
 * (a handheld device that opens two linked gates in special white panels). The annex is run by SADOS, a facility steward program
 * that has been alone for a long time. Everything here is original: names, lines, shapes and colours.
 */

/** Overseer and device names (user-facing text). The company is Larkspur Gate Works, the facility the Larkspur Deep Annex (lines.js says both). */
export const OVERSEER = "SADOS"; // said "SayDos": overseer.js voices the name with its own two syllables
/** The gun the case hands out is the Portal Gun (portalgun/). The facility's old Gate Emitter stays registered so saved item ids never move; inventories load it as a Portal Gun. */
export const GUN_KEY = "portal_gun";
export const LEGACY_GUN_KEY = "gate_emitter", LEGACY_GUN_NAME = "Gate Emitter";

/** Plan kind name (structures/kinds.js natural kind and forced request kind). */
export const KIND = "testlab";

/** Chamber interior in blocks: u east (0..W-1), y up (0..H-1) from the floor surface; across the room v runs -MID_V..MID_V. */
export const CH_W = 17, CH_H = 7;
/** v of the middle row of a chamber (doors are 3 wide, centred here) and the doorway size. */
export const MID_V = 7, DOOR_W = 3, DOOR_H = 3;
/** Rest room and lift room interior width (u), and the lift platform side. */
export const REST_W = 7, LIFT_SIDE = 3;
/** The intake hall at the entrance shaft: interior width (u). */
export const HALL_W = 9;
/** Thickness of an exit wall: the gate cell, then the field cell. */
export const EXIT_WALL = 2;

/** Floor of the first tier of the Old Annex: in the Crystal Depths (layer -160..-384), well under the water tables of the Flooded Deep. */
const OLD_ANNEX = -220;
/**
 * Floor surface height (y of the walking surface) of each tier. Tiers are 13 apart: an interior is 7 tall, a hull block above it, the pits of
 * a chamber are 4 deep with a hull block under them, and one block of rock lies between two tiers. The first three tiers are the annex of
 * 2.1; since the tall world (2.3) the Deep Lift at the east end of tier 3 drops 226 blocks to two more tiers in the Crystal
 * Depths (the Old Annex, chambers 10 to 15), and the end room is at the east end of the last tier. Tiers under y 1 are drawn by
 * vast/annex/kind.js in the deep slabs (the surface structure writer stops at y 1).
 */
export const TIER_Y = [32, 19, 6, OLD_ANNEX, OLD_ANNEX - 13];
/** The tier the Deep Lift arrives at (the first tier of the Old Annex), and the Deep Lift's speed in blocks per second (it travels 226 blocks: about 20 s). */
export const DEEP_TIER = 3, DEEP_LIFT_SPEED = 11;
/** Depth of every pit (blocks below the floor surface to the pit's own floor), and the chamber a fall in it is measured from. */
export const PIT_DEPTH = 4;
/** Lowest ground height the site may have anywhere over the footprint: the top tier's hull plus 3 blocks of cover. */
export const MIN_GROUND = TIER_Y[0] + CH_H + 1 + 3;

/** Natural placement: grid cell, margin from the cell edge (the footprint half size must stay under it) and the chance per cell. */
export const CELL = 640, CELL_MARGIN = 110, CELL_CHANCE = 0.55, CELL_TRIES = 80, CELL_SALT = 8800;
/** Radius of the levelled ground and ruin around the entrance on the surface. */
export const RUIN_RADIUS = 13;

/** Seconds: lifts wait before they start, and travel speed in blocks per second. */
export const LIFT_WAIT = 1.4, LIFT_SPEED = 5.5;
/** Hard light bridge: width in cells and longest run (cells). The run needs a bound: two gates facing each other would feed a bridge into itself without end, and the trace runs several times a second. */
export const BRIDGE_WIDTH = 3, BRIDGE_MAX = 48;
/** Seconds a launch pad rests after it fires (so a body landing back on it is not thrown twice at once). */
export const PAD_REST = 0.6;
/** Gravity (blocks per second squared) the pads aim with: the player's own (player.js PLAYER.gravity). */
export const GRAVITY = 30;
/** A carried cube hangs this far (blocks) in front of the eye; a cube can be grabbed from this far. */
export const CARRY_DISTANCE = 1.7, GRAB_REACH = 3.4;
/** A fall of this many blocks below a chamber's floor puts the visitor back at the chamber door. */
export const PIT_RESET = 2.2;
/** Seconds the overseer waits between two spoken lines (so lines never stack), and how long a caption stays. */
export const LINE_GAP = 3.5, CAPTION_SECONDS_PER_WORD = 0.42, CAPTION_MIN = 2.6;

/** Shuttle (chamber 7): speed in blocks per second and the seconds it waits at each end. */
export const SHUTTLE_SPEED = 2.5, SHUTTLE_DWELL = 3;
/** A lift calls when a visitor has stood in its room this long (seconds). */
export const LIFT_CALL_WAIT = 0.6;
/** How far from a site's footprint (blocks) its devices run: about the view distance, so a site works as long as any of it is on screen. */
export const SITE_REACH = 110;
/** Seconds between two passes of the slow device checks (gate and button blocks, bridge traces). */
export const DEVICE_TICK = 0.15;
/** The clearance (blocks) kept between a carried cube and a wall. */
export const CUBE_CLEARANCE = 0.6;
/** Most the carry direction may tilt (radians): a cube held while you look straight down stays in front of your feet, not under them. */
export const CARRY_TILT = 0.5;
/** Button size (blocks, a button is pressed by a body inside this reach of its centre) and how high above its cell floor a body counts as standing on it. */
export const BUTTON_REACH = 0.45, BUTTON_HEIGHT = 0.45;
/** Pad cell: a body within this height of the pad top counts as standing on it. */
export const PAD_HEIGHT = 0.5;
/** A lift's room: half width and half depth of the area where a visitor calls it (blocks around the shaft centre). */
export const LIFT_ROOM_HALF = [3.5, 7];
/** Height of a launch pad's top face over its cell floor (blocks): the 3/16 box of the lab_pad block (blockdefs.js). */
export const PAD_TOP = 3 / 16;
