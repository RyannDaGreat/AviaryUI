/**
 * The pure parts of how creatures and figures are lit: easing the light of their cell over time, and the size, strength, placement and ground of the blob shadow under them
 * (shaders/blob.js draws it, shaders/mob.js owns the cell light). No three.js here, so node tests run every function.
 */

/**
 * How fast a creature's light follows the light of its cell, per second. A creature that walks across cells sees the light jump by a level (1/15) at each cell
 * border and a person walking steps about two cells per second: at 6 per second the steps blur into a slope (time constant 1/6 s) while a creature carried into the
 * light of a torch is at 95 percent of it in half a second.
 */
export const LIGHT_EASE_RATE = 6;

/**
 * Pure function. Moves `current` toward `target`, the same way at any frame rate: the gap shrinks by exp(-rate * dt) each call, so two half steps equal one whole step.
 *
 * @param {number} current - value now
 * @param {number} target - value it eases to
 * @param {number} dt - seconds since the last call (0 changes nothing)
 * @param {number} [rate] - per second (LIGHT_EASE_RATE)
 * @returns {number}
 *
 * @example easeToward(0, 1, 0) // 0 (no time passed)
 * @example easeToward(0, 1, 1 / 6) // about 0.632 (one time constant covers 63 percent of the gap)
 * @example Math.abs(easeToward(easeToward(0, 1, 0.05), 1, 0.05) - easeToward(0, 1, 0.1)) < 1e-12 // true (frame rate does not matter)
 * @example easeToward(0.8, 0.2, 100) // 0.2 (a long frame lands on the target, never past it)
 */
export function easeToward(current, target, dt, rate = LIGHT_EASE_RATE) {
  return target + (current - target) * Math.exp(-rate * Math.max(0, dt));
}

/**
 * Pure function. Eases every number of `current` toward the same index of `target`, in place (a cell light is 6 numbers: sky, block, least, red, green, blue).
 *
 * @param {number[]|Float32Array} current - written
 * @param {ArrayLike<number>} target
 * @param {number} dt
 * @param {number} [rate]
 * @returns {number[]|Float32Array} `current`
 *
 * @example easeAll([0, 1], [1, 1], 1 / 6) // [0.632..., 1]
 */
export function easeAll(current, target, dt, rate = LIGHT_EASE_RATE) {
  for (let i = 0; i < current.length; i++) current[i] = easeToward(current[i], target[i], dt, rate);
  return current;
}

/** Radius of the blob shadow as a share of half the creature's width (a little wider than the body: the soft edge fades inside it). */
export const BLOB_WIDTH_SHARE = 1.2;
/** The blob also grows with a tall creature's height (a tall body leans more light away): this share of the height adds to the radius. */
export const BLOB_HEIGHT_SHARE = 0.08;
/** Darkest the blob gets at its middle, as an alpha over the ground: a contact shadow, not a hole. */
export const BLOB_MAX_ALPHA = 0.6;
/** The blob fades out as the creature leaves the ground: fully gone this many blocks up (a bird high in the air casts nothing a viewer would tie to it). */
export const BLOB_FADE_HEIGHT = 4;
/** Blobs are full strength to this distance from the eye (blocks) and gone at the second one: past it a creature is a few pixels and its blob only adds shimmer. */
export const BLOB_NEAR = 24, BLOB_FAR = 56;
/** In light with no direction (night without moon, a cave, shade) the blob keeps this share of its strength: the contact darkening of a body on the ground stays. */
export const BLOB_AMBIENT_SHARE = 0.35;
/** The blob slides away from the sun by this share of its radius, at full sun (it is the creature's shadow under it, not exactly below it). */
export const BLOB_SLIDE = 0.25;

/**
 * Pure function. How much direct light (sun or moon) reaches a creature: the strength of the light times how open the sky over its cell is, through the same gate as the
 * creature shader (shaders/mob.js: smoothstep(0.2, 0.55, sky light)), so the blob and the shading agree about shade.
 *
 * @param {number} strength - 0..1, the renderer's lightStrength
 * @param {number} sky - sky light of the cell, 0..1 (level / 15)
 * @returns {number} 0..1
 *
 * @example directLight(1, 1) // 1 (noon, in the open)
 * @example directLight(1, 0) // 0 (under a roof)
 * @example directLight(0.2, 1) // 0.2 (night with a moon)
 * @example directLight(1, 0.375) // 0.5 (the gate is half open at sky level 0.375)
 */
export function directLight(strength, sky) {
  const k = Math.min(1, Math.max(0, (sky - 0.2) / (0.55 - 0.2)));
  return Math.min(1, Math.max(0, strength)) * k * k * (3 - 2 * k);
}

/**
 * Pure function. Radius (blocks) of the blob shadow of a creature.
 *
 * @param {number} width - body width in blocks
 * @param {number} height - body height in blocks
 * @returns {number}
 *
 * @example blobRadius(0.6, 1.25) // 0.46 (a gnome)
 * @example blobRadius(1.4, 1.2) > blobRadius(0.6, 1.25) // true (a boulderback casts a wider one)
 */
export function blobRadius(width, height) { return width / 2 * BLOB_WIDTH_SHARE + height * BLOB_HEIGHT_SHARE; }

/**
 * Pure function. Alpha (0..1) of a blob shadow.
 *
 * - `height`: blocks the creature's feet are above the ground (0 standing): fades to 0 at BLOB_FADE_HEIGHT.
 * - `distance`: blocks from the eye: full to BLOB_NEAR, 0 at BLOB_FAR.
 * - `direct`: how much direct light (sun or moon) reaches the creature, 0..1 (strength of the light times the cell's open sky): the shadow keeps BLOB_AMBIENT_SHARE
 *   of its strength without it and gains the rest with it. Night, a cave and shade give a faint contact shadow; noon a full one.
 *
 * @param {{height: number, distance: number, direct: number}} s
 * @returns {number}
 *
 * @example blobAlpha({height: 0, distance: 5, direct: 1}) // 0.6 (noon, standing, near)
 * @example blobAlpha({height: 0, distance: 5, direct: 0}) // 0.21 (night: the contact part only)
 * @example blobAlpha({height: 2, distance: 5, direct: 1}) // 0.3 (half way up the fade)
 * @example blobAlpha({height: 0, distance: 56, direct: 1}) // 0 (too far to matter)
 * @example blobAlpha({height: 5, distance: 5, direct: 1}) // 0 (high in the air)
 */
export function blobAlpha({height, distance, direct}) {
  const up = 1 - Math.min(1, Math.max(0, height / BLOB_FADE_HEIGHT));
  const away = 1 - Math.min(1, Math.max(0, (distance - BLOB_NEAR) / (BLOB_FAR - BLOB_NEAR)));
  const light = BLOB_AMBIENT_SHARE + (1 - BLOB_AMBIENT_SHARE) * Math.min(1, Math.max(0, direct));
  return BLOB_MAX_ALPHA * up * away * light;
}

/**
 * Pure function. Where the blob sits relative to the creature's feet: pushed away from the light along the ground, by BLOB_SLIDE of its radius times how direct the light is.
 *
 * @param {number[]} lightDir - [x, y, z] unit vector from the world to the light (the renderer's uLightDir)
 * @param {number} radius
 * @param {number} direct - 0..1, as for blobAlpha
 * @returns {number[]} [dx, dz] in blocks
 *
 * @example blobSlide([0, 1, 0], 1, 1) // [0, 0] (sun straight up: no slide; the zeros are real zeros)
 * @example blobSlide([0.6, 0.8, 0], 1, 1) // [-0.15, 0] (sun to the +x side: the shadow goes to -x)
 * @example blobSlide([0.6, 0.8, 0], 1, 0) // [0, 0] (no direct light: nothing to slide away from)
 */
export function blobSlide(lightDir, radius, direct) {
  const k = -BLOB_SLIDE * radius * Math.min(1, Math.max(0, direct));
  return [k * lightDir[0] + 0, k * lightDir[2] + 0];
}

/**
 * Pure function. The top of the ground under a point: scans down from `y` for the first solid cell. Cells are whole blocks; `topOf(x, y, z)` gives the height (blocks, in the
 * cell) of the solid surface of a cell, or -1 when it has none (air, water, plants).
 *
 * @param {(x: number, y: number, z: number) => number} topOf
 * @param {number} x @param {number} y - height of the feet @param {number} z
 * @param {number} reach - cells to look down: past BLOB_FADE_HEIGHT the blob is invisible, so the scan has no reason to go further
 * @returns {number} the ground height, or NaN when none lies within reach
 *
 * @example groundBelow((x, y, z) => y <= 10 ? 1 : -1, 3.5, 12.4, 3.5, 4) // 11 (the cell 10 is solid, its surface is at 10 + 1)
 * @example groundBelow(() => -1, 0, 5, 0, 4) // NaN (nothing under)
 */
export function groundBelow(topOf, x, y, z, reach) {
  const cx = Math.floor(x), cz = Math.floor(z), start = Math.floor(y);
  for (let cy = start; cy >= start - reach; cy--) {
    const top = topOf(cx, cy, cz);
    if (top >= 0 && cy + top <= y + 1e-6) return cy + top;
  }
  return NaN;
}
