// Territory claims: which town's parcels cover which block. Each town lays its parcels from its own centre and, where water or a hillside skips a slot, sprawls far (a town of 80 lots reached 270 blocks, past the
// middle between it and its neighbour 297 blocks away), so two towns put lots on each other. Every town claims the cells of its parcels; the towns laid after it treat those cells as blocked ground (layout.js townPlan,
// the same path water and cliffs take: a slot within LANE_HALF of a claimed cell is passed over and the street goes on). A claim never moves, because a parcel never moves (lotledger.js).

/** A cell's key is one number (the same packing as streets.js layoutParcels): block coordinates lie well inside +-CELL_OFFSET, so (x, z) and the key map one to one. */
const CELL_SPAN = 65536, CELL_OFFSET = 32768; // 16 bits a coordinate

/**
 * Pure function. One number for a block cell.
 *
 * @param {number} x @param {number} z
 * @returns {number}
 * @example cellKey(3, 4) === cellKey(3, 4) && cellKey(3, 4) !== cellKey(4, 3) // true
 */
export const cellKey = (x, z) => (x + CELL_OFFSET) * CELL_SPAN + (z + CELL_OFFSET);

/**
 * Pure function. The cell keys of a rectangle.
 *
 * @param {number[]} rect - [x0, z0, x1, z1] inclusive block coordinates
 * @returns {number[]}
 * @example rectKeys([0, 0, 1, 1]).length // 4
 */
export function rectKeys([x0, z0, x1, z1]) {
  const keys = [];
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) keys.push(cellKey(x, z));
  return keys;
}

/**
 * Pure function. The blocked-ground test of one town: a cell is blocked when another town claims it.
 *
 * @param {Map<number, number>} owner - claimed cell key -> id of the town that claims it @param {number} townId - the asking town
 * @returns {(x: number, z: number) => boolean}
 * @example foreignBlocked(new Map([[cellKey(5, 5), 1]]), 0)(5, 5) // true
 * @example foreignBlocked(new Map([[cellKey(5, 5), 1]]), 1)(5, 5) // false (its own)
 */
export const foreignBlocked = (owner, townId) => (x, z) => { const o = owner.get(cellKey(x, z)); return o !== undefined && o !== townId && o !== ringOwner(townId); };

/**
 * Pure function. The owner value of a town's wall band cells (a band is not a lot: two walls of towns near each other cross, and a band yields to every lot, so it has its own owner value, below zero).
 *
 * @param {number} townId
 * @returns {number}
 * @example ringOwner(0) // -1
 */
export const ringOwner = townId => -(townId + 1);

/**
 * Command. A town lets go of the wall band it holds (townPlan does it before it claims its parcels again: a parcel may stand where the band stood, and the band is claimed anew afterwards).
 *
 * @param {Map<number, number>} owner - claimed cell key -> owner value (changed) @param {number[]} bandKeys - the band keys the town held
 * @example const o = new Map([[1, -1]]); releaseBand(o, [1]); o.size // 0
 */
export function releaseBand(owner, bandKeys) {
  for (const k of bandKeys) owner.delete(k);
}

/**
 * Command. A town claims what it keeps besides its parcels: its graveyard (claimed once, owner value the town id; throws when a cell is another's) and its wall band (owner value `ringOwner`; cells already
 * owned are skipped, so two bands may cross and a band yields to every lot). Books the town's box as the box of parcels, graveyard and band together, and a change of the graveyard or the band on `owner.stamps`
 * (the way `claim` does), so foreignStamp tells the towns laid after it when their ground changed. Call it after `claim` and `releaseBand`, every plan.
 *
 * @param {Map<number, number>} owner - claimed cell key -> owner value (changed) @param {number} townId @param {number[][]} parcelRects - [x0, z0, x1, z1] each @param {number[]|null} grave - [x0, z0, x1, z1]
 * @param {number[][]} band - rects of the wall band (ringRects) @param {{grave: number[], band: number[]}} kept - what it held last time
 * @returns {{grave: number[], band: number[]}} the keys held now (give them back as `kept` next time)
 * @example const o = new Map(); claimKept(o, 0, [[0, 0, 1, 1]], [5, 5, 5, 5], [[9, 9, 9, 9]], {grave: [], band: []}).band.length // 1
 */
export function claimKept(owner, townId, parcelRects, grave, band, kept) {
  const graveKeys = kept.grave.length || !grave ? kept.grave : addClaim(owner, townId, [grave]);
  const bandKeys = band.flatMap(rectKeys).filter(k => !owner.has(k));
  for (const k of bandKeys) owner.set(k, ringOwner(townId));
  const changed = graveKeys !== kept.grave || bandKeys.length !== kept.band.length || bandKeys.some((k, i) => k !== kept.band[i]);
  owner.stamps ??= new Map(); owner.boxes ??= new Map();
  if (changed) owner.stamps.set(townId, (owner.stamps.get(townId) ?? 0) + 1);
  const rects = [...parcelRects, ...(grave ? [grave] : []), ...band];
  owner.boxes.set(townId, [Math.min(...rects.map(r => r[0])), Math.min(...rects.map(r => r[1])), Math.max(...rects.map(r => r[2])), Math.max(...rects.map(r => r[3]))]);
  return {grave: graveKeys, band: bandKeys};
}

/**
 * Command. A town claims more cells (it keeps what it has). Throws when a cell is another town's.
 *
 * @param {Map<number, number>} owner - claimed cell key -> town id (changed) @param {number} townId @param {number[][]} rects - [x0, z0, x1, z1]
 * @returns {number[]} the keys claimed now
 * @example addClaim(new Map(), 0, [[0, 0, 1, 1]]).length // 4
 */
export function addClaim(owner, townId, rects) {
  const keys = rects.flatMap(rectKeys);
  for (const k of keys) {
    if (owner.has(k)) throw new Error(`frontier claims: town ${townId} laid a parcel on a cell of town ${owner.get(k)}`);
    owner.set(k, townId);
  }
  return keys;
}

/**
 * Pure function (of the stamps and boxes `claim` booked). What the claims of the OTHER towns inside a box are, as a string that changes exactly when one of those towns' claims changed (or a town's claims came into the box).
 *
 * @param {Map} owner - the claims map (claim books `stamps` and `boxes` on it) @param {number} townId - the asking town (its own claims do not count) @param {number[]} box - [x0, z0, x1, z1]
 * @returns {string}
 * @example const owner = new Map(); claim(owner, 1, [], [[0, 0, 1, 1]]); [foreignStamp(owner, 0, [0, 0, 5, 5]), foreignStamp(owner, 0, [9, 9, 12, 12]), foreignStamp(owner, 1, [0, 0, 5, 5])] // ["1:1,", "", ""]
 */
export function foreignStamp(owner, townId, box) {
  let out = "";
  for (const [id, b] of owner.boxes ?? []) if (id !== townId && b && b[0] <= box[2] && b[2] >= box[0] && b[1] <= box[3] && b[3] >= box[1]) out += `${id}:${owner.stamps.get(id)},`;
  return out;
}

/**
 * Command. A town claims the cells of its parcels: it lets go of the cells it claimed before (the plan before) and takes the new ones. Throws when a cell is already another town's (that is a bug in the caller: parcels are laid round foreign claims).
 *
 * @param {Map<number, number>} owner - claimed cell key -> town id (changed) @param {number} townId @param {number[]} before - the keys this town claimed last time @param {number[][]} rects - [x0, z0, x1, z1] of each parcel
 * @returns {number[]} the keys now claimed (give them back as `before` next time); `before` itself when the cells are the same. A change is booked on `owner.stamps` (town id -> count of its changes) and `owner.boxes` (town id -> [x0, z0, x1, z1] of its cells), which foreignStamp reads
 * @example const owner = new Map(); claim(owner, 0, [], [[0, 0, 1, 1]]).length // 4
 */
export function claim(owner, townId, before, rects) {
  const keys = rects.flatMap(rectKeys);
  if (keys.length === before.length && keys.every((k, i) => k === before[i])) return before; // the same cells again (a parcel never moves): nothing changes
  owner.stamps ??= new Map(); owner.boxes ??= new Map();
  owner.stamps.set(townId, (owner.stamps.get(townId) ?? 0) + 1);
  owner.boxes.set(townId, rects.length ? [Math.min(...rects.map(r => r[0])), Math.min(...rects.map(r => r[1])), Math.max(...rects.map(r => r[2])), Math.max(...rects.map(r => r[3]))] : null);
  for (const k of before) owner.delete(k);
  for (const k of keys) {
    if (owner.has(k)) throw new Error(`frontier claims: town ${townId} laid a parcel on a cell of town ${owner.get(k)}`);
    owner.set(k, townId);
  }
  return keys;
}

/** Cells deep a town's wall band is claimed: the wall is 2 thick, its corner towers 4 and gate towers 3 deep (walls.js), and its stairs sit inside. Invented, not approved by owner. */
export const WALL_BAND = 5;

/**
 * Pure function. The four rectangles (no overlap) of a town's wall band: the outer WALL_BAND cells of the square ring of half-size W round (cx, cz) (walls.js ringGeometry: cells cx-W .. cx+W-1).
 *
 * @param {number} cx @param {number} cz @param {number} W - wall half-size
 * @returns {number[][]} [x0, z0, x1, z1] each
 * @example ringRects(0, 0, 10).length // 4
 * @example ringRects(0, 0, 10)[0] // [-10, -10, 9, -6] (the north strip)
 */
export const ringRects = (cx, cz, W) => [
  [cx - W, cz - W, cx + W - 1, cz - W + WALL_BAND - 1], [cx - W, cz + W - WALL_BAND, cx + W - 1, cz + W - 1],
  [cx - W, cz - W + WALL_BAND, cx - W + WALL_BAND - 1, cz + W - WALL_BAND - 1], [cx + W - WALL_BAND, cz - W + WALL_BAND, cx + W - 1, cz + W - WALL_BAND - 1]];
