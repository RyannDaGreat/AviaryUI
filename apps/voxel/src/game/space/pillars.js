/**
 * World pillars: the colossal landmark on each of a cube world's eight corners. Pure functions of the square distance to the corner, so the
 * pillar is whole in every chart (cube.js cornerDistance): three faces meet at a corner and the chart lays them at quarter turns about it.
 *
 * A pillar is impassable: its blocks cannot be broken (space/blocks.js) and every style rises from a sheer base taller than any jump
 * (BASE_WALL), with tiers at least TIER_MIN high, so nobody walks onto a corner. Each style is a profile: half width as a function of height.
 *
 * Material codes returned by `pillarCell`: 0 air, 1 wall, 2 trim, 3 glow.
 */

/** Height of the sheer base of every pillar (blocks): more than the highest jump in any world (the Moon's low gravity gives about 5). */
export const BASE_WALL = 40;
/** Least tier height (blocks) for the stepped styles: a tier is a wall, never a stair. */
const TIER_MIN = 24;
/** Width of the flat plaza round the foot of a pillar (blocks), and of the blend from it back to the land. */
export const PLAZA = 12, PLAZA_BLEND = 40;

export const AIR = 0, WALL = 1, TRIM = 2, GLOW = 3;

/**
 * Pure function. Half width (square distance from the corner) of a pillar at height y above its foot, for a style. Returns -1 above the top.
 *
 * @param {string} style - obelisk, ziggurat, lighthouse, spire, crystal
 * @param {number} y - blocks above the foot
 * @param {number} R - half width at the foot
 * @param {number} H - height
 * @returns {number}
 * @example halfWidth("obelisk", 0, 48, 520) // 48
 * @example halfWidth("obelisk", 600, 48, 520) // -1
 */
export function halfWidth(style, y, R, H) {
  if (y < 0) return R;
  if (y > H) return -1;
  const t = y / H;
  switch (style) {
    case "obelisk": return t < 0.92 ? R * (1 - 0.45 * t) : R * 0.586 * (1 - (t - 0.92) / 0.08); // a tall taper and a pyramid cap
    case "ziggurat": { const tiers = Math.max(1, Math.floor(H / Math.max(TIER_MIN, H / 9))), k = Math.min(tiers - 1, Math.floor(t * tiers)); return R * (1 - k / (tiers + 1)); }
    case "lighthouse": return t < 0.85 ? R * (1 - 0.35 * t) : t < 0.9 ? R * 0.75 : R * 0.45; // a tower, a gallery, a lamp room
    case "spire": return R * Math.pow(1 - t, 1.6); // a needle with a concave flank
    case "crystal": return R * (t < 0.7 ? 1 - 0.2 * t : (1 - t) / 0.3 * 0.86); // a prism with a pointed end
    default: throw new Error(`pillars: unknown style ${style}`);
  }
}

/**
 * Pure function. What stands at one cell of a pillar: the material code (AIR, WALL, TRIM, GLOW).
 *
 * @param {string} style
 * @param {number} r - square distance from the corner (cube.js cornerDistance r), cell centre
 * @param {number} s - the smaller of the two axis distances (for window columns)
 * @param {number} y - blocks above the foot
 * @param {number} R @param {number} H
 * @returns {number}
 * @example pillarCell("obelisk", 10, 3, 5, 48, 520) // 1 (inside the base)
 * @example pillarCell("obelisk", 60, 3, 5, 48, 520) // 0 (outside)
 */
export function pillarCell(style, r, s, y, R, H) {
  const w = halfWidth(style, y, R, H);
  if (w < 0 || r >= w) return AIR;
  const skin = r >= w - 1.5; // the outer two cells are the face of the pillar
  if (y >= H - 3) return GLOW; // every pillar ends in a light that is seen from far away
  if (!skin) return WALL;
  if (y < BASE_WALL) return y === BASE_WALL - 1 || y < 2 ? TRIM : WALL;
  switch (style) {
    case "obelisk": return y % 48 < 2 ? TRIM : s % 12 < 2 && y % 48 > 20 && y % 48 < 30 ? GLOW : WALL;
    case "ziggurat": return y % TIER_MIN < 2 ? TRIM : s % 16 < 3 && y % TIER_MIN > 8 && y % TIER_MIN < 14 ? GLOW : WALL;
    case "lighthouse": return y / H > 0.9 ? GLOW : Math.floor(y / 40) % 2 ? TRIM : s % 20 < 2 && y % 40 > 16 && y % 40 < 22 ? GLOW : WALL;
    case "spire": return s % 9 < 1 && y % 30 < 18 ? GLOW : y % 60 < 3 ? TRIM : WALL;
    case "crystal": return (s + y) % 23 < 2 ? GLOW : y % 50 < 2 ? TRIM : WALL;
    default: throw new Error(`pillars: unknown style ${style}`);
  }
}

/** Names of the corners by index (cube.js cornerDistance: bit 0 x > 0, bit 1 y > 0, bit 2 z > 0), used for the pillars' names. */
export const CORNER_NAMES = ["Low North-West", "Low North-East", "High North-West", "High North-East", "Low South-West", "Low South-East", "High South-West", "High South-East"];
