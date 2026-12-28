/**
 * Light engine constants. Everything the beam simulation does is integer math: lumens in milli-lumens, positions in
 * 1/1024 of a block, directions as indices into small lookup tables, colour as six integer bins. Floats are for drawing only,
 * so two clients that run the same ticks hold bit-identical state.
 */

/** Milli-lumens in one lumen. */
export const LUMEN = 1000;
/** Fixed-point units per block (positions of beam vertices). */
export const FIXED = 1024;
/** Half a block in fixed-point units: beams run from cell centre to cell centre. */
export const HALF = FIXED / 2;

/** Colour bins a beam carries, one milli-lumen value each. Hue order around the wheel, 60 degrees apart. */
export const BIN_NAMES = ["red", "amber", "green", "teal", "blue", "violet"];
export const BIN_COUNT = BIN_NAMES.length;
/** Screen colour of a full bin (drawing only). */
export const BIN_RGB = [[255, 56, 48], [255, 188, 40], [88, 255, 96], [48, 232, 236], [84, 120, 255], [210, 84, 255]];

/**
 * Direction indices. 0..7 run clockwise from north in 45 degree steps (north is -z, east is +x); 8 is up, 9 is down.
 * The eight mirror facings use the same indices for the direction their reflecting face points to.
 */
export const DIR_NAMES = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west", "up", "down"];
export const HORIZONTAL_DIRS = 8;
export const DIR_COUNT = DIR_NAMES.length;
export const UP = 8, DOWN = 9;
export const DIR_DX = Int8Array.from([0, 1, 1, 1, 0, -1, -1, -1, 0, 0]);
export const DIR_DY = Int8Array.from([0, 0, 0, 0, 0, 0, 0, 0, 1, -1]);
export const DIR_DZ = Int8Array.from([-1, -1, 0, 1, 1, 1, 0, -1, 0, 0]);
/** Fixed-point length of one cell step in each direction (a diagonal step is 1024 * sqrt(2), rounded once, here). */
export const DIR_LEN = Int32Array.from([1024, 1448, 1024, 1448, 1024, 1448, 1024, 1448, 1024, 1024]);

/** Beam power at the start of a lantern: each of the six bins carries this many milli-lumens (18 lumens in all). */
export const LANTERN_BIN = 3000;
/** Milli-lumens every bin loses per block travelled: a plain lantern beam reaches about 375 blocks. */
export const FADE_PER_BLOCK = 8;
/** A colour filter keeps this fraction (numerator over denominator) of its own bin and drops the rest. */
export const FILTER_KEEP = [9, 10];
/** A part counts as powered when the beam arriving holds at least this many milli-lumens in total. */
export const POWER_MIN = 1000;

/**
 * Hard limits. Each one stops a loop that could otherwise run away: mirrors can send a beam round a ring, and splitters in a
 * ring split it again every lap, so the number of beams could grow without bound before the fade empties them.
 */
export const MAX_STEPS_PER_BEAM = 640;
export const MAX_POLYLINES_PER_SOURCE = 96;

/** Simulation ticks per second (machines and beams advance on whole ticks; frames only draw). */
export const TICK_HZ = 20;
/** Ticks without a retrace after which a source's beams count as frozen (baked into static ribbons). */
export const FREEZE_TICKS = 20;

/** Rotor turn: phase units per eighth of a turn, and the power (milli-lumens) that gives one eighth of a turn per second. */
export const ROTOR_STEP = 1024;
export const ROTOR_POWER_PER_STEP_RATE = 4000;
/** Piston stroke (one block) and speeds in fixed-point units per second. */
export const PISTON_STROKE = FIXED;
export const PISTON_SPEED = 4 * FIXED;
/**
 * Lift: speed going up and coming down in fixed-point units per second. The stroke has no limit of its own: a lift rises as far as the cells above it are free.
 * Each tick it checks the cells up to LIFT_LOOKAHEAD blocks above the platform (it moves 0.1 block per tick, so cells farther up cannot matter yet): reading
 * the whole free column up to the world ceiling (hundreds of thousands of blocks in open sky) every tick would cost more than a frame.
 */
export const LIFT_LOOKAHEAD = 2;
export const LIFT_UP_SPEED = 2 * FIXED;
export const LIFT_DOWN_SPEED = 3 * FIXED;
/** Shutter blink mode: ticks open, then ticks closed. */
export const BLINK_TICKS = 30;

/** A mirror or splitter whose state `b` is this turns two facings (a quarter turn) per use instead of one: the towers of the Beacon Works (beacon/) are made so. */
export const QUARTER_TURN = 1;
/** Seconds a Ledger needs to open one part's housing. */
export const INSPECT_SECONDS = 2.5;

/** Texels from the edge of the light volume over which beam light fades out (hides the window border). Shared by volume.js and the chunk shader. */
export const EDGE_FADE = 6;
