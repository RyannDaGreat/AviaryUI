/**
 * The family house on the sea cliff: a headland of grey rock that ends in a drop to the sea, with a lawn on top. The house stands at the
 * tip, so its upper rooms hang over the water. Local frame as in sites.js: u runs inland, w along the shore.
 */
import {ID} from "../blocks.js";
import {GEN_MIN_H as H, SEA} from "../constants.js"; // designed for the 2.1 world height (128)
import {fbm2, smoothstep, lerp, hash3, rand01} from "../noise.js";
import {noiseFor} from "./common.js";
import {toLocal} from "./sites.js";

/** Height of the lawn on the headland: the house needs 7 floors of 6 blocks and a roof above it, so it is capped by the world height. */
export const LAWN_Y = Math.min(H - 62, SEA + 34);
/** Seabed under the cliff, relative to the water line. */
const SEABED = SEA - 4;
/** The headland: a rounded blob (centre u, fade start, fade end) and the neck of land that joins it to the inland (half width, widening rate). */
const BLOB_U = 30, BLOB_FADE = [36, 30], NECK_HALF = 26, NECK_WIDEN = 1.6, NECK_FADE_BASE = 30;
/** Where the lawn begins to follow the natural land inland, and where it has fully joined it. */
const LAWN_FROM = 30, LAWN_TO = 95;

/**
 * Query. The terrain of a house site at a world point.
 *
 * @returns {{h: number, amp: number, strata: boolean, noTrees: boolean, cliff: number, u: number, w: number}} cliff is 0 on the lawn and 1 on the rock face
 */
export function shapeHouse(site, seed, x, z, hNat) {
  const N = noiseFor(seed, "house"), [u, w] = toLocal(site, x, z), d = Math.hypot(u, w);
  const weight = smoothstep(site.radius - 4, site.radius - 40, d);
  if (weight <= 0) return {h: hNat, amp: 0.25, strata: false, noTrees: false, cliff: 0, u, w};
  const dBlob = Math.hypot(u - BLOB_U, w), dNeck = u > BLOB_U ? NECK_FADE_BASE + Math.max(0, Math.abs(w) - NECK_HALF) * NECK_WIDEN : Infinity;
  const land = smoothstep(BLOB_FADE[0], BLOB_FADE[1], Math.min(dBlob, dNeck) + 2.5 * N.n2(x / 11, z / 11));
  const lawn = lerp(LAWN_Y, hNat, smoothstep(LAWN_FROM, LAWN_TO, u)) + 1.2 * fbm2(N.n2, x / 25, z / 25, 2);
  const hs = lerp(SEABED, lawn, land);
  const cliff = (1 - land) * weight;
  return {h: lerp(hNat, hs, weight) + 0.001, amp: 0.1, strata: true, noTrees: true, cliff, u, w};
}

/** Pure function of its inputs. The rock of the cliff face and the shore: grey stone with slate seams, grass above the lawn line. */
export function blockHouse(seed, x, y, z, layer, id, wet, lm) {
  if (wet || lm.cliff < 0.04) return id;
  if (layer < 0 || layer > 3) return id;
  const r = rand01(hash3(seed, x, y, z));
  return r < 0.25 ? ID.slate : r < 0.3 ? ID.mossstone : ID.stone;
}
