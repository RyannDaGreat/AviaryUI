/**
 * Bullet physics rules for military/guns.js `trace`: which blocks a bullet goes through, what it loses on the way, and when it glances off a wall and flies on.
 * Leaves, glass and other thin blocks let every bullet through; piercing ammo also goes through harder walls (a few); each wall costs damage. A bullet that
 * skims a hard wall at a shallow angle bounces off it as a second, weaker shot. All pure functions.
 */
/** Blocks at or under this hardness are thin: every bullet goes through them (leaves 0.2, wool, glass). */
export const THIN_HARDNESS = 0.5;
/** Hardness up to which piercing ammo (`ammo.pierce` > 0) goes through (ammo `breach` raises it). */
export const PIERCE_HARDNESS = 2;
/** Most thin blocks one bullet goes through (a bullet in a hedge of leaves stops somewhere). */
export const MAX_THIN_PASSES = 4;
/** Share of damage a bullet keeps after each thin block, and after each wall pierced by armour-piercing ammo. */
export const KEEP_THIN = 0.75, KEEP_PIERCED = 0.6;
/** A bullet glances when the cosine between its path and the wall is under this (about 17 degrees from the surface). */
const GRAZE_COS = 0.3;
/** Hardness from which a wall throws a glancing bullet back (stone and harder; dirt and wood eat it). */
export const RICOCHET_HARDNESS = 1.5;
/** Share of damage that is left in a ricochet. */
export const RICOCHET_KEEP = 0.5;

/**
 * Pure function. How a bullet gets through a block: "thin" (free), "pierce" (costs one of the ammo's pierce charges), or null (stopped).
 *
 * @param {{hardness: number, glass?: boolean}} def - block definition (`glass`: military/guns.js blockIsGlass)
 * @param {{pierce?: number, breach?: number}} ammo
 * @param {number} pierceLeft - charges left
 * @returns {"thin"|"pierce"|null}
 *
 * @example passKind({hardness: 0.2}, {pierce: 0}, 0) // "thin"
 * @example passKind({hardness: 1.5}, {pierce: 1}, 1) // "pierce"
 * @example passKind({hardness: 1.5}, {pierce: 1}, 0) // null  (no charge left)
 * @example passKind({hardness: 3}, {pierce: 3}, 3) // null  (too hard)
 * @example passKind({hardness: 3}, {pierce: 3, breach: 6}, 3) // "pierce"
 */
export function passKind(def, ammo, pierceLeft) {
  if (def.glass || def.hardness <= THIN_HARDNESS) return "thin";
  return pierceLeft > 0 && def.hardness <= (ammo.breach ?? PIERCE_HARDNESS) ? "pierce" : null;
}

/**
 * Pure function. Damage share a bullet keeps after the walls it went through.
 *
 * @param {number} thin - thin blocks passed
 * @param {number} pierced - walls pierced
 * @returns {number}
 *
 * @example wallScale(0, 0) // 1
 * @example wallScale(2, 0) // 0.5625
 * @example wallScale(0, 1) // 0.6
 */
export const wallScale = (thin, pierced) => KEEP_THIN ** thin * KEEP_PIERCED ** pierced;

/**
 * Pure function. Whether a bullet skims a wall: its unit path against the wall's unit normal.
 *
 * @example grazes([1, 0, 0.1], [0, 0, 1]) // true  (nearly along the wall)
 * @example grazes([0, 0, 1], [0, 0, 1]) // false  (straight on)
 */
export const grazes = (dir, normal) => Math.abs(dir[0] * normal[0] + dir[1] * normal[1] + dir[2] * normal[2]) < GRAZE_COS;

/**
 * Pure function. The path of a bullet after bouncing off a wall (mirror reflection).
 *
 * @example reflect([1, -1, 0], [0, 1, 0]) // [1, 1, 0]
 */
export function reflect(dir, normal) {
  const along = dir[0] * normal[0] + dir[1] * normal[1] + dir[2] * normal[2];
  return dir.map((v, i) => v - 2 * along * normal[i]);
}
