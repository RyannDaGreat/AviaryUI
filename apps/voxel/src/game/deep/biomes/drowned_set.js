/**
 * The smaller set pieces of the Flooded Caves (drowned.js), as pure functions of a cell's offset from the piece's anchor (decorate.js slab independence). Each returns a
 * key (see drowned_props.js KEYS), "air" for a cell that keeps air under the water, or null for open water. Offsets: `dx`, `dz` blocks from the anchor, `h` blocks over the floor
 * under it (the first open cell is 0).
 *
 *  - the Diving Bell (G): a bell of green copper standing off the floor with air inside, a ring of planks to stand on at the water line, a lantern, a chest and a diver's bones;
 *  - the Vault (T): a drowned treasure room: a plinth with the hoard chest, a ring of pillars, four gilded chests, urns, coins on the floor;
 *  - the Dive Camp (E): crates, a barrel, a lantern, a campfire and the first stake of the rope line, on the dry shore;
 *  - the lost diver's cache (A) and the end of the cut rope: bones, a chest and a lantern.
 */
import {hash3, rand01} from "../../noise.js";

/** The bell: outer radius, wall thickness, how high the skirt stands (and where the rim and the water line are: the floor of the ring), and the ring of planks inside it. */
export const BELL = {radius: 3.8, wall: 1.1, skirt: 4, rim: 2, ring: [1.5, 2.7]};
/** Height over the floor of the bell's roof (the top of the dome) and of a chain over it: blocks. */
export const BELL_TOP = BELL.skirt + BELL.radius, BELL_CHAIN = 5;
/** The vault: radius of the pillar ring, how many pillars, the radius of the ring of chests, the plinth's half width, and the share of floor cells with coins. */
export const VAULT = {pillarRing: 10, pillars: 8, chestRing: 5.5, plinth: 1.5, coins: 0.22, urnRing: [12, 13.5], urns: 0.12};

/**
 * Pure function. What the Diving Bell has at a cell.
 *
 * @param {number} dx @param {number} dz @param {number} h @param {number} seed
 * @returns {string|null}
 * @example bellCell(0, 0, 3, 1) // "air" (inside, over the pool)
 * @example bellCell(3.4, 0, 3, 1) // "shell"
 * @example bellCell(3.4, 0, 0.5, 1) // null (the gap under the rim: you swim in here)
 * @example bellCell(0, 0, BELL_TOP + 2, 1) // "chain"
 */
export function bellCell(dx, dz, h, seed) {
  const r = Math.hypot(dx, dz), {radius, wall, skirt, rim, ring} = BELL;
  if (h < 0 || h > BELL_TOP + BELL_CHAIN) return null;
  if (r < 0.6 && h > BELL_TOP) return "chain";
  const outer = h <= skirt ? radius : Math.sqrt(Math.max(0, radius * radius - (h - skirt) ** 2)), inner = outer - wall;
  if (h < rim) return null; // the gap under the rim stays water
  if (r <= outer && r > inner) return h < rim + 1 ? "rim" : window(dx, dz, h) ? "pane" : "shell";
  if (r > inner) return null;
  if (h < rim + 1) return r >= ring[0] ? "plank" : "air";
  if (h < rim + 2 && r >= ring[0]) return furniture(dx, dz, seed);
  return "air";
}

/** Pure function. Whether a shell cell at this height is a window: two small ones, opposite each other, at the height of a face. @example window(3.4, 0, 5) // true */
const window = (dx, dz, h) => h >= 5 && h < 6 && Math.abs(dz) < 0.6 && Math.abs(dx) > 1.5;

/** Pure function. What stands on the ring of the bell: a chest, a lantern opposite it and bones between, at three fixed angles from the seed. @example typeof furniture(2, 0, 1) // "string" or "object" */
function furniture(dx, dz, seed) {
  const turn = rand01(hash3(seed + 9751, 1, 1, 1)) * 2 * Math.PI, a = Math.atan2(dz, dx) - turn, norm = (a + 4 * Math.PI) % (2 * Math.PI), spot = Math.round(norm / (2 * Math.PI / 3)) % 3;
  const gap = Math.abs(norm - spot * 2 * Math.PI / 3);
  return gap < 0.28 ? ["chest", "lantern", "bones"][spot] : "air";
}

/**
 * Pure function. What the Vault has at a cell: plinth and hoard, pillars, gilded chests, urns, coins.
 *
 * @param {number} dx @param {number} dz @param {number} h @param {number} seed
 * @returns {string|null}
 * @example vaultCell(0, 0, 0, 1) // "plinth"
 * @example vaultCell(0, 0, 1, 1) // "hoard"
 * @example vaultCell(VAULT.pillarRing, 0, 3, 1) // "pillar"
 */
export function vaultCell(dx, dz, h, seed) {
  const r = Math.hypot(dx, dz), angle = Math.atan2(dz, dx);
  if (Math.abs(dx) <= VAULT.plinth && Math.abs(dz) <= VAULT.plinth && h === 0) return "plinth";
  if (Math.abs(dx) < 0.5 && Math.abs(dz) < 0.5 && h >= 1 && h < 2) return "hoard";
  const step = 2 * Math.PI / VAULT.pillars, pillarAngle = Math.round(angle / step) * step;
  if (h >= 0 && Math.abs(angle - pillarAngle) < 0.5 && Math.hypot(dx - Math.cos(pillarAngle) * VAULT.pillarRing, dz - Math.sin(pillarAngle) * VAULT.pillarRing) < 0.9) return h === 0 ? "plinth" : h === 1 && Math.abs(pillarAngle - Math.PI / 4) < 1e-9 ? "lantern" : "pillar";
  const quarter = Math.PI / 2, chestAngle = Math.round((angle - Math.PI / 4) / quarter) * quarter + Math.PI / 4;
  if (h === 0 && Math.hypot(dx - Math.cos(chestAngle) * VAULT.chestRing, dz - Math.sin(chestAngle) * VAULT.chestRing) < 0.6) return "gilded";
  if (h === 0 && r > VAULT.urnRing[0] && r < VAULT.urnRing[1] && rand01(hash3(seed + 9752, Math.round(dx), 0, Math.round(dz))) < VAULT.urns) return "urn";
  if (h === 0 && r < VAULT.pillarRing - 1 && rand01(hash3(seed + 9753, Math.round(dx), 0, Math.round(dz))) < VAULT.coins) return "coins";
  return null;
}

/** The dive camp: [dx, dz, h, key] of each thing, from the anchor on the shore. */
export const CAMP = [[0, 0, 0, "crate"], [0, 0, 1, "lantern"], [1, 0, 0, "crate"], [-1, 1, 0, "barrel"], [2, 2, 0, "campfire"], [-2, -1, 0, "stake"], [-2, -1, 1, "stake"], [1, 2, 0, "crate"]];

/**
 * Pure function. What the Dive Camp has at a cell.
 *
 * @example campCell(0, 0, 0) // "crate"
 * @example campCell(5, 5, 0) // null
 */
export const campCell = (dx, dz, h) => CAMP.find(([x, z, y]) => x === dx && z === dz && y === h)?.[3] ?? null;

/** The lost diver's cache and the end of the cut rope: [dx, dz, h, key]. */
export const CACHE = [[0, 0, 0, "chest"], [1, 0, 0, "bones"], [-1, 1, 0, "bones"], [0, -1, 0, "lantern"], [2, 1, 0, "urn"]];

/** Pure function. What the cache has at a cell. @example cacheCell(0, 0, 0) // "chest" */
export const cacheCell = (dx, dz, h) => CACHE.find(([x, z, y]) => x === dx && z === dz && y === h)?.[3] ?? null;
