/**
 * The giant mountain: a lone massif with three ridge arms, a rough face of cliffs, an icefall tongue down one flank, and altitude belts
 * from forest through shrubs and scree to snow. Its size comes from params.js (real size in the tall world). Heights are shares of the
 * relief; the large shapes (warp, ridges, glacier) are stretched by MOUNTAIN_SCALE; small rock detail keeps its size in blocks, so the
 * slopes stay climbable rock and not spikes as tall as the 2.1 mountain.
 *
 * `shapeMountain` is called by the terrain profile, `blockMountain` by the column generator.
 */
import {ID} from "../blocks.js";
import {BIOME} from "../biomes.js";
import {fbm2, smoothstep, lerp, hash3, rand01, clamp} from "../noise.js";
import {noiseFor} from "./common.js";
import {MOUNTAIN_BASE_Y, MOUNTAIN_SUMMIT_Y, MOUNTAIN_RELIEF, MOUNTAIN_RADIUS, MOUNTAIN_SCALE} from "./params.js";

/** The steep part of the mountain reaches out to this share of the footprint; beyond it the foothills fade into the natural land. */
const CORE_SHARE = 0.42;
export const CORE_RADIUS = MOUNTAIN_RADIUS * 0.94 * CORE_SHARE;
/** Where the foothills meet the natural terrain: inside this share of the footprint the ground is the foothill plain. */
const FOOT_SHARE = 0.62;
/** Inside this radius the foothill plain has fully replaced the natural land, so the mountain's height there needs no natural height. */
export const PLAIN_RADIUS = MOUNTAIN_RADIUS * FOOT_SHARE * 0.7;
/** The summit is a flat disc of this radius (blocks), the place for the marker. */
export const SUMMIT_FLAT = 4;
/** Ridge arms: how many, and how far they push the foot of the mountain out (share of the radius). */
const ARMS = 3, ARM_PUSH = 0.3;
/** Height share profile exponent: below 1 the upper mountain is steeper than a cone. */
const PROFILE_POWER = 0.82;
/** Ridges and buttresses: amplitude as a share of the relief (2.1 size, and real size: lower, a ridge hundreds of blocks high is plenty), wavelength in blocks at the 2.1 size (stretched by MOUNTAIN_SCALE). */
const CRAG_SHARE = MOUNTAIN_SCALE > 1 ? 0.04 : 0.09, CRAG_SCALE = 34;
/** Rock detail: cliffs and ledges of a fixed size in blocks (amplitude, wavelength), at every size of mountain. */
const ROCK_AMP = 14, ROCK_SCALE = 34;
/** Middle-sized spurs between the two, amplitude in blocks and wavelength in blocks (both grow with the square root of the scale). */
const SPUR_AMP = 10, SPUR_SCALE = 60;
/** The warp that keeps the mountain from being a perfect cone: wavelength in blocks at the 2.1 size, and strength (share of the distance). One smooth octave and this strength keep the height rising all the way in to the summit (a stronger or rougher warp makes rings of high ground around the mountain that a trail cannot climb past). */
const WARP_SCALE = 70, WARP_SHARE = 0.06;
/** Square root of the scale: the size factor of the middle-sized shapes (glacier width, spurs). */
const MID_SCALE = Math.sqrt(MOUNTAIN_SCALE);
/** The ridge arm the trail climbs is calm: within TRAIL_CALM[0] radians of it big ridges and spurs keep this share of their height, rising to full by TRAIL_CALM[1] radians (so the trail walks on rock, not through it or over hollows). */
const TRAIL_CALM = [0.75, 1.1], CALM_SHARE = 0.12;

/** Altitude belts as shares of the relief above the foothill plain: where each kind of cover ends. */
export const BELTS = {bigPine: 0.1, pine: 0.24, smallPine: 0.38, shrub: 0.5, meadow: 0.58, rock: 0.78};
/** The snow line: above it snow covers rock; the glacier tongue lies between these two shares. */
export const SNOW_LINE = 0.66, GLACIER_TOP = 0.68, GLACIER_BOTTOM = 0.3;
/** Glacier tongue half width at its top and bottom (blocks) and the depth the ice trough is cut (blocks). */
const GLACIER_WIDTH = [26, 14], TROUGH_DEPTH = 4;

/** Pure function. Angle difference wrapped to -PI..PI. @example angleDiff(0.1, 2 * Math.PI - 0.1) // 0.2 (about) */
export const angleDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

/** Query (cached on the site). The angles of the mountain: where the ridge arms point and where the glacier runs. */
export function mountainConfig(site) {
  if (!site.mountainCfg) {
    const r = k => rand01(hash3(site.id, k, 1, 5150)) * 2 * Math.PI;
    const arm = r(0);
    // the glacier lies between two arms; the base camp trail climbs an arm, away from the glacier
    site.mountainCfg = {arm, glacier: arm + Math.PI / ARMS, trailAngle: arm + 2 * Math.PI / ARMS * 2};
  }
  return site.mountainCfg;
}

/**
 * Pure function. Share of the relief (0 at the foothill plain, 1 at the summit) for a scaled distance t = 1 - d / core radius.
 *
 * @example heightShare(1) // 1
 * @example heightShare(0) // 0
 * @example heightShare(0.5) > 0.5 // true
 */
export const heightShare = t => Math.pow(clamp(t, 0, 1), PROFILE_POWER);

/**
 * Query. The terrain of a mountain site at a world point.
 *
 * @param {object} site
 * @param {number} seed
 * @param {number} x @param {number} z
 * @param {number} hNat - natural height
 * @returns {object} {h, trend (the height without crags and glacier: the smooth slope trails follow), biome, amp, strata, noTrees, a (share of the relief at the surface), glacier (0..1), crag (0..1), d}
 */
export function shapeMountain(site, seed, x, z, hNat) {
  const N = noiseFor(seed, "mountain"), cfg = mountainConfig(site), dx = x - site.x, dz = z - site.z, d = Math.hypot(dx, dz);
  const theta = Math.atan2(dz, dx);
  const warp = 1 + WARP_SHARE * N.n2(x / (WARP_SCALE * MOUNTAIN_SCALE), z / (WARP_SCALE * MOUNTAIN_SCALE));
  const arms = 1 + ARM_PUSH * Math.cos(ARMS * (theta - cfg.arm)) * smoothstep(0.1, 0.45, d / MOUNTAIN_RADIUS);
  const dEff = d / (arms * warp);
  const t = clamp(1 - Math.max(0, dEff - SUMMIT_FLAT) / CORE_RADIUS, 0, 1);
  const plainBlend = smoothstep(MOUNTAIN_RADIUS * FOOT_SHARE * 1.4, PLAIN_RADIUS, d);
  const plain = MOUNTAIN_BASE_Y + 3 * fbm2(N.n2, x / 90 + 40, z / 90, 2);
  const ground = lerp(hNat, plain, plainBlend);
  // cliffs: ridged noise, strongest half way up, zero at the summit and at the foot; big ridges scale with the mountain, rock detail does not
  const ridgeAt = scale => Math.max(0, 1 - Math.abs(fbm2(N.n2, x / scale, z / scale + 70, 3)) - 0.55) / 0.45;
  const crag = ridgeAt(ROCK_SCALE), ridge = MOUNTAIN_SCALE > 1 ? ridgeAt(CRAG_SCALE * MOUNTAIN_SCALE) : crag, spur = MOUNTAIN_SCALE > 1 ? ridgeAt(SPUR_SCALE * MID_SCALE) : 0;
  const mid = Math.sin(Math.PI * t);
  const trend = ground + (MOUNTAIN_SUMMIT_Y - ground) * heightShare(t); // smooth, rising all the way in: the slope the trail follows
  const calm = MOUNTAIN_SCALE > 1 ? lerp(CALM_SHARE, 1, smoothstep(TRAIL_CALM[0], TRAIL_CALM[1], Math.abs(angleDiff(theta, cfg.trailAngle)))) : 1;
  const detail = MOUNTAIN_SCALE > 1 ? ROCK_AMP * (crag - 0.25) + calm * SPUR_AMP * MID_SCALE * (spur - 0.25) : 0;
  let h = trend + mid * mid * (calm * MOUNTAIN_RELIEF * CRAG_SHARE * (ridge - 0.25) + detail);
  // the glacier: a trough down one flank with crevasses
  const lat = d * Math.abs(angleDiff(theta, cfg.glacier)), a0 = (h - MOUNTAIN_BASE_Y) / MOUNTAIN_RELIEF;
  const along = smoothstep(GLACIER_BOTTOM - 0.04, GLACIER_BOTTOM + 0.06, a0) * smoothstep(GLACIER_TOP + 0.05, GLACIER_TOP - 0.05, a0);
  const gw = lerp(GLACIER_WIDTH[1], GLACIER_WIDTH[0], clamp(a0 / GLACIER_TOP, 0, 1)) * MID_SCALE * (1 + 0.25 * N.n2(x / (40 * MID_SCALE), z / (40 * MID_SCALE)));
  const glacier = t > 0 ? smoothstep(gw, gw * 0.55, lat) * along : 0;
  if (glacier > 0) {
    h -= TROUGH_DEPTH * MID_SCALE * glacier;
    const line = Math.abs(N.n2(x / 13, z / 13 + 90) + 0.4 * N.n2(x / 5, z / 5));
    if (glacier > 0.5 && line < 0.055) h -= 4;
  }
  h = Math.min(h, MOUNTAIN_SUMMIT_Y);
  const touched = plainBlend > 0.02;
  const a = (h - MOUNTAIN_BASE_Y) / MOUNTAIN_RELIEF;
  const biome = !touched ? undefined : a > BELTS.shrub ? BIOME.PEAKS : BIOME.TAIGA;
  return {h, trend, biome, amp: 0.15, strata: touched, noTrees: touched, a, glacier, crag, d};
}

/** Pure function. A snow chance (0..1) by share of the relief and ruggedness: rock sheds snow on crags. */
const snowChance = (a, crag) => smoothstep(SNOW_LINE - 0.06, SNOW_LINE + 0.12, a) * (1 - 0.7 * crag);

/**
 * Pure function of its inputs. The block of the mountain at a cell: forest floor below the shrub belt, scree and meadow above it, bare
 * rock with snow patches, then snow and ice on the high mountain and the glacier.
 *
 * @param {number} seed
 * @param {number} x @param {number} y @param {number} z
 * @param {number} layer - depth below the surface (0 top), -1 deep inside
 * @param {number} id - what the ordinary generator chose
 * @param {boolean} wet - water above
 * @param {object} lm - the shape result
 */
export function blockMountain(seed, x, y, z, layer, id, wet, lm) {
  if (wet) return id;
  const r = rand01(hash3(seed, x, y, z)), a = lm.a;
  if (lm.glacier > 0.15 && a > GLACIER_BOTTOM) {
    if (layer === 0) return lm.glacier > 0.45 ? (r < 0.35 ? ID.packedsnow : ID.ice) : ID.packedsnow;
    if (layer >= 0 && layer <= 3 && lm.glacier > 0.45) return ID.ice;
  }
  if (a > BELTS.meadow) {
    const snowy = r < snowChance(a, lm.crag);
    if (layer === 0) return snowy ? (a > 0.82 ? ID.snow : ID.packedsnow) : lm.crag > 0.4 ? (r < 0.5 ? ID.slate : ID.stone) : r < 0.5 ? ID.gravel : ID.stone;
    if (layer >= 1 && layer <= 3) return snowy && a > 0.82 ? ID.packedsnow : ID.stone;
    return a > 0.5 ? ID.stone : id;
  }
  if (a > BELTS.shrub) {
    if (layer === 0) return lm.crag > 0.5 ? ID.stone : r < 0.3 ? ID.gravel : r < 0.45 ? ID.mossstone : ID.grass;
    if (layer >= 1 && layer <= 2) return lm.crag > 0.5 ? ID.stone : ID.dirt;
    return id;
  }
  if (lm.crag > 0.6 && a > BELTS.bigPine) return layer >= 0 && layer <= 3 ? ID.stone : id;
  if (layer === 0 && a > BELTS.smallPine && r < 0.18) return ID.gravel;
  return id;
}
