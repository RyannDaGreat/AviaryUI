/**
 * World size constants shared by every module.
 *
 * The world is a grid of chunk columns (CS x CS wide). A column is stored as vertical sections of CS x CS x CS blocks
 * (column.js): an all-air section takes no memory, an all-one-block section shares one read-only array, so height costs
 * nothing where it is air or plain rock. Two bands make up a column:
 * - the surface band, y 0 up to the column's own top, generated in one piece by terrain.js (as tall as the land needs);
 * - the deep band, y MIN_Y .. -1, generated in slabs of DEEP_SLAB blocks by deep/ only where the player comes near.
 */

/** Chunk column width and depth in blocks; also the height of a section. */
export const CS = 16;
/**
 * Engine limit on |y|. Technical reason: chunk meshes keep vertex y as an absolute float32 (mesher.js), and the smallest
 * model detail is one texel, 1/16 block. A float32 holds every multiple of 1/16 exactly only while |y| < 2^19 (24-bit
 * mantissa, 4 bits spent on the sixteenths); higher up, model edges start to round and z-fight. Horizontally there is no such
 * limit: x and z meshes are local to the render origin (origin.js) and the column key reaches 2^25 columns (world/columnkey.js).
 */
export const Y_LIMIT = 2 ** 19;
/**
 * Field of view (degrees, vertical) the camera accepts. A perspective projection is undefined at 180 degrees (tan(90 degrees) is infinite), so the top is
 * 179; 0 would be a pinhole, so the bottom is 1. Sprint, gliding and zooming add to the setting, so the camera clamps the final value, not the slider.
 */
export const FOV_MIN = 1, FOV_MAX = 179;
/** Sky ceiling: blocks exist for y < MAX_Y (building above it is refused). The engine limit, not a game rule. */
export const MAX_Y = Y_LIMIT;
/**
 * The floor of the world: bedrock under the underworld, which is the last depth layer (deep/layers.js ends there and checks it).
 * Not an engine cap: the owner asked for layers "down to hell", and hell is the bottom. More layers can go deeper without
 * any engine change, down to -Y_LIMIT.
 */
export const MIN_Y = -1024;
/** The surface band always generates at least y 0 .. GEN_MIN_H - 1 (the 2.1 world height; every older structure fits in it). */
export const GEN_MIN_H = 128;
/** Height of the flat columns that Ages and assemblies still use (they keep the 2.1 layout: 0..127). */
export const LEGACY_H = 128;
/** Deep band generation and loading step in blocks (four sections). */
export const DEEP_SLAB = 64;
/** Ground height value of an (x, z) with no ground (surf arrays of generated columns). */
export const NO_GROUND = -1;
/** Pure function. Height in layers of a flat column array (CS * CS cells per layer). @example flatHeight(new Uint16Array(256 * 128)) // 128 */
export const flatHeight = out => out.length / (CS * CS);
/** Sea level: water fills open air at or below this y. */
export const SEA = 32;
/** Index of a block inside a flat chunk column whose array starts at y = 0 (x, z in 0..15). Negative y gives negative indexes (edit keys use that). */
export const colIndex = (x, y, z) => (y * CS + z) * CS + x;
/** Key of a column in Maps. */
export const colKey = (cx, cz) => `${cx},${cz}`;
/** Pure function. Floor-divides a world coordinate into its column coordinate. @example chunkOf(-1) // -1 */
export const chunkOf = v => Math.floor(v / CS);
/** Pure function. Section index of a world y (floor division by CS, also below zero). @example sectionOf(-1) // -1 */
export const sectionOf = y => y >> 4;
/** Lowest section index of the world. */
export const SY_MIN = MIN_Y >> 4;
if (MIN_Y % DEEP_SLAB !== 0 || DEEP_SLAB % CS !== 0) throw new Error("constants: MIN_Y must be a whole number of deep slabs, a slab a whole number of sections");
if (-MIN_Y > Y_LIMIT) throw new Error("constants: MIN_Y is below the engine limit");
