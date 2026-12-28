/**
 * Chips: what a block throws when it is mined, broken, placed or landed on, by material. Stone throws grey chips and a little dust, glass bright
 * shards, leaves a drifting cloud of green flecks, sand and snow a puff, metal chips and sparks. The sounds of the same materials are `dig_<material>`,
 * `break_<material>` and so on (sfx/materials.js); the material names are the same.
 *
 * The particle pool (effects.js `Particles`) draws coloured squares that fall, shrink in opacity and die, so a look is made of: the chips (the block's
 * own colour), a puff (bigger, slow, lighter squares), sparks (tiny, bright, fast) and how all of them move (speed, gravity, life).
 */

/**
 * One look. count/speed scale the caller's count and speed of chips; size [min, max] and life [min, max] are of a chip; gravity pulls down (negative lifts);
 * shade is how much a chip's brightness varies around the block's colour; puff: dust squares per 12 chips (a break), with an optional colour (default the
 * block's colour lightened); sparks: bright squares per 12 chips, with their colour.
 * @typedef {{count: number, speed: number, size: number[], life: number[], gravity: number, shade: number, puff?: {n: number, size: number, rgb?: number[]}, sparks?: {n: number, rgb: number[], speed: number}}} ChipLook
 */

/** Chips of a break per this many chips of the call (the caller's count of 12 is a break, 3 a mining tick, 6 a placing): extras scale by count / BREAK_CHIPS. */
export const BREAK_CHIPS = 12;
/** A puff square rises this fast (blocks per second) and its life is this many seconds (a lingering dust cloud is short, not smoke). */
const PUFF_LIFT = 0.5, PUFF_LIFE = [0.35, 0.7];
/** How much lighter a puff is than its block (0 = the same colour, 1 = white). */
const PUFF_LIGHTEN = 0.35;
/** Gravity of a puff (it hangs in the air). */
const PUFF_GRAVITY = 0.6;
/** Sparks: size and life of one. */
const SPARK_SIZE = 0.045, SPARK_LIFE = [0.18, 0.38], SPARK_GRAVITY = 14;

const SPARKS_YELLOW = [1, 0.85, 0.45], SPARKS_ORANGE = [1, 0.55, 0.2], SPARKS_ICE = [0.85, 0.95, 1], SPARKS_SPORE = [0.8, 0.85, 0.7];

/** @type {Record<string, ChipLook>} by material (sfx/materials.js MATERIALS). `plain` is used for a material without a look of its own. */
export const CHIP_LOOKS = {
  plain: {count: 1, speed: 1, size: [0.09, 0.16], life: [0.5, 1], gravity: 12, shade: 0.4},
  stone: {count: 1, speed: 1, size: [0.08, 0.15], life: [0.5, 1], gravity: 13, shade: 0.5, puff: {n: 3, size: 0.22}},
  dirt: {count: 1, speed: 0.85, size: [0.1, 0.17], life: [0.45, 0.9], gravity: 16, shade: 0.35, puff: {n: 4, size: 0.24}},
  grass: {count: 1.2, speed: 0.9, size: [0.07, 0.14], life: [0.6, 1.1], gravity: 8, shade: 0.5, puff: {n: 2, size: 0.2}},
  sand: {count: 0.7, speed: 0.7, size: [0.05, 0.1], life: [0.5, 0.9], gravity: 7, shade: 0.25, puff: {n: 9, size: 0.3}},
  gravel: {count: 1.1, speed: 1.1, size: [0.09, 0.17], life: [0.5, 0.9], gravity: 17, shade: 0.55, puff: {n: 4, size: 0.2}},
  wood: {count: 1, speed: 1, size: [0.06, 0.14], life: [0.5, 1], gravity: 12, shade: 0.35},
  leaves: {count: 1.8, speed: 0.55, size: [0.06, 0.12], life: [0.9, 1.6], gravity: 3, shade: 0.5},
  glass: {count: 1.3, speed: 1.5, size: [0.06, 0.15], life: [0.6, 1.1], gravity: 15, shade: 0.2, sparks: {n: 6, rgb: SPARKS_ICE, speed: 4}},
  metal: {count: 0.8, speed: 1, size: [0.07, 0.13], life: [0.5, 0.9], gravity: 14, shade: 0.3, sparks: {n: 8, rgb: SPARKS_YELLOW, speed: 5}},
  cloth: {count: 1, speed: 0.5, size: [0.07, 0.13], life: [0.7, 1.2], gravity: 3, shade: 0.25, puff: {n: 5, size: 0.2}},
  snow: {count: 1, speed: 0.6, size: [0.06, 0.12], life: [0.7, 1.3], gravity: 4, shade: 0.12, puff: {n: 8, size: 0.28}},
  ice: {count: 1.2, speed: 1.3, size: [0.05, 0.12], life: [0.5, 1], gravity: 14, shade: 0.15, sparks: {n: 6, rgb: SPARKS_ICE, speed: 4}},
  water: {count: 1.3, speed: 1, size: [0.05, 0.1], life: [0.5, 0.9], gravity: 12, shade: 0.15},
  lava: {count: 1, speed: 0.9, size: [0.06, 0.12], life: [0.5, 1], gravity: 6, shade: 0.3, sparks: {n: 8, rgb: SPARKS_ORANGE, speed: 3}},
  crystal: {count: 1, speed: 1, size: [0.05, 0.12], life: [0.7, 1.2], gravity: 8, shade: 0.2, sparks: {n: 6, rgb: SPARKS_ICE, speed: 2.5}},
  mushroom: {count: 1, speed: 0.6, size: [0.06, 0.12], life: [0.7, 1.2], gravity: 4, shade: 0.3, puff: {n: 5, size: 0.2, rgb: SPARKS_SPORE}},
  brick: {count: 1, speed: 1, size: [0.1, 0.17], life: [0.5, 0.9], gravity: 15, shade: 0.4, puff: {n: 4, size: 0.22}},
  clay: {count: 1, speed: 0.9, size: [0.1, 0.17], life: [0.5, 0.9], gravity: 15, shade: 0.3, puff: {n: 3, size: 0.22}},
  mud: {count: 1, speed: 0.7, size: [0.11, 0.18], life: [0.4, 0.8], gravity: 20, shade: 0.3},
  bone: {count: 1, speed: 1, size: [0.06, 0.13], life: [0.5, 1], gravity: 13, shade: 0.25, puff: {n: 2, size: 0.16}},
};

const lerp = (a, b, t) => a + (b - a) * t;
const between = (range, rand) => lerp(range[0], range[1], rand());

/**
 * Pure function. The look of a material's chips.
 *
 * @param {string} material - a name of sfx/materials.js (stone, glass, ...); anything else is `plain`
 * @returns {ChipLook}
 *
 * @example chipLook("glass").sparks.n // 6: glass throws bright shards
 * @example chipLook("sand").puff.n // 9: sand mostly makes a cloud
 * @example chipLook("nothing") === chipLook("plain") // true
 */
export const chipLook = material => CHIP_LOOKS[material] ?? CHIP_LOOKS.plain;

/**
 * Pure function. A colour made lighter, toward white.
 *
 * @param {number[]} rgb - 0..1 each
 * @param {number} amount - 0 (the same) to 1 (white)
 * @returns {number[]}
 *
 * @example lighten([0.2, 0.4, 0.6], 0.5) // [0.6, 0.7, 0.8]
 */
export const lighten = (rgb, amount) => rgb.map(c => lerp(c, 1, amount));

/**
 * Pure function. How many chips, puff squares and sparks a call makes.
 *
 * @param {ChipLook} look
 * @param {number} count - chips asked for by the caller (12 is a break)
 * @returns {{chips: number, puff: number, sparks: number}}
 *
 * @example countsFor(chipLook("metal"), 12) // {chips: 10, puff: 0, sparks: 8}: a break throws chips and sparks
 * @example countsFor(chipLook("sand"), 3) // {chips: 2, puff: 2, sparks: 0}: a mining tick: a few grains and a small cloud
 */
export function countsFor(look, count) {
  const share = count / BREAK_CHIPS;
  return {chips: Math.round(count * look.count), puff: Math.round((look.puff?.n ?? 0) * share), sparks: Math.round((look.sparks?.n ?? 0) * share)};
}

/**
 * Command. Throws the chips of a block: the block's own coloured squares, then a puff of dust and sparks where the material has them.
 *
 * @param {import("../effects.js").Particles} particles
 * @param {number} x @param {number} y @param {number} z - the block's corner (the chips start inside the block)
 * @param {number[]} rgb - the block's colour, 0..1 each
 * @param {string} material - sfx/materials.js name (soundOf)
 * @param {number} [count] - chips (12 a break, 3 a mining tick, 6 a placing)
 * @param {number} [speed] - how fast the chips fly (blocks per second)
 * @param {() => number} [rand] - random numbers 0..1
 */
export function throwChips(particles, x, y, z, rgb, material, count = BREAK_CHIPS, speed = 3, rand = Math.random) {
  const look = chipLook(material), n = countsFor(look, count), s = speed * look.speed;
  for (let k = 0; k < n.chips; k++) {
    const shade = 1 - look.shade / 2 + rand() * look.shade;
    particles.add([x + rand(), y + rand(), z + rand()], [(rand() - 0.5) * s, rand() * s * 0.8, (rand() - 0.5) * s], rgb.map(c => c * shade), between(look.size, rand), between(look.life, rand), look.gravity);
  }
  const puffRgb = look.puff?.rgb ?? lighten(rgb, PUFF_LIGHTEN);
  for (let k = 0; k < n.puff; k++) {
    particles.add([x + rand(), y + rand(), z + rand()], [(rand() - 0.5) * s * 0.5, PUFF_LIFT * (0.5 + rand()), (rand() - 0.5) * s * 0.5], puffRgb, look.puff.size * (0.7 + rand() * 0.6), between(PUFF_LIFE, rand), PUFF_GRAVITY);
  }
  for (let k = 0; k < n.sparks; k++) {
    const sp = look.sparks.speed, a = rand() * Math.PI * 2;
    particles.add([x + 0.5, y + 0.5, z + 0.5], [Math.cos(a) * sp * rand(), sp * (0.3 + rand()), Math.sin(a) * sp * rand()], look.sparks.rgb, SPARK_SIZE, between(SPARK_LIFE, rand), SPARK_GRAVITY);
  }
}

/** A landing: dust squares per block fallen (at most LAND_DUST_MAX), their outward speed, and the fall under which a landing raises none. */
const LAND_DUST_PER_BLOCK = 2, LAND_DUST_MAX = 18, LAND_DUST_SPEED = 1.1, LAND_DUST_FROM = 0.4;
/** How dusty a landing is: DUSTINESS_BASE for any ground, plus one per PUFF_PER_DUSTINESS puff squares of the material (sand: 9), at most MAX_DUSTINESS. */
const DUSTINESS_BASE = 0.35, PUFF_PER_DUSTINESS = 4, MAX_DUSTINESS = 1.75;
/** Dust of a landing is bigger than chips, and rises a little. */
const LAND_DUST_SIZE = 0.2, LAND_DUST_LIFE = [0.4, 0.8], LAND_DUST_LIFT = 0.5;

/**
 * Pure function. How many dust squares a landing raises, from the fall in blocks and what is landed on (a material without dust raises few).
 *
 * @param {number} fall - blocks fallen
 * @param {string} material
 * @returns {number}
 *
 * @example landDustCount(0.2, "stone") // 0: a hop
 * @example landDustCount(4, "sand") // 14: a fall onto sand
 * @example landDustCount(4, "glass") // 3: glass raises no dust
 */
export function landDustCount(fall, material) {
  if (fall < LAND_DUST_FROM) return 0;
  const puff = chipLook(material).puff, factor = puff ? Math.min(MAX_DUSTINESS, puff.n / PUFF_PER_DUSTINESS + DUSTINESS_BASE) : DUSTINESS_BASE;
  return Math.min(LAND_DUST_MAX, Math.round(fall * LAND_DUST_PER_BLOCK * factor));
}

/**
 * Command. The dust ring of a landing: squares that fly outward from the feet along the ground, more for a longer fall, coloured like what was landed on.
 *
 * @param {import("../effects.js").Particles} particles
 * @param {number} x @param {number} y @param {number} z - the feet
 * @param {number[]} rgb - colour of the ground, 0..1 each
 * @param {string} material - of the ground
 * @param {number} fall - blocks fallen
 * @param {() => number} [rand]
 */
export function landingDust(particles, x, y, z, rgb, material, fall, rand = Math.random) {
  const n = landDustCount(fall, material), puffRgb = chipLook(material).puff?.rgb ?? lighten(rgb, PUFF_LIGHTEN), speed = LAND_DUST_SPEED * (1 + Math.min(1, fall / 8));
  for (let k = 0; k < n; k++) {
    const a = rand() * Math.PI * 2, out = speed * (0.4 + rand() * 0.6);
    particles.add([x + Math.cos(a) * 0.25, y + 0.05, z + Math.sin(a) * 0.25], [Math.cos(a) * out, LAND_DUST_LIFT * rand(), Math.sin(a) * out], puffRgb, LAND_DUST_SIZE * (0.6 + rand() * 0.8), between(LAND_DUST_LIFE, rand), PUFF_GRAVITY);
  }
}
