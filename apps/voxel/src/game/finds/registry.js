/**
 * What the world holds, seen from the main thread: the wonders, vaults and working places near a spot (read from the structure plans, which
 * are the same ones the generator draws), the rumours on a town's board, and the map scraps that point at a vault.
 */
import {planAt, cellsAround} from "../structures.js";
import {WONDER_GRID, VAULT_GRID, WORKS_GRID} from "../structures/finds/kinds.js";
import {hash3} from "../noise.js";

/** How close the player must come to a wonder to count it as found, in blocks. */
export const WONDER_FOUND_RADIUS = 28;
/** How far a rumour or a map scrap reaches for a place, in blocks. */
const RUMOUR_RADIUS = 520, SCRAP_RADIUS = 900;
/** A scrap never points at the vault it lay in: anything closer than this to the chest is "here". */
const SAME_PLACE = 20;
/** Bits per axis of a packed target: coordinates up to +-8.4 million blocks (two of these fit in a JS integer exactly, 48 bits). */
const TARGET_BITS = 24, TARGET_OFFSET = 2 ** (TARGET_BITS - 1), TARGET_SPAN = 2 ** TARGET_BITS;
/** Compass names, clockwise from north, in steps of 45 degrees (z grows to the south). */
const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
/** Distances in rumours are rounded to this many blocks (a rumour is vague on purpose). */
const RUMOUR_ROUND = 50;
const GRIDS = {wonder: WONDER_GRID, vault: VAULT_GRID, works: WORKS_GRID};

/**
 * Pure function. Packs a place into one integer (stored in the durability field of a map scrap).
 *
 * @example unpackTarget(packTarget(-1200, 345)) // {x: -1200, z: 345}
 */
export const packTarget = (x, z) => (Math.round(x) + TARGET_OFFSET) * TARGET_SPAN + (Math.round(z) + TARGET_OFFSET);

/**
 * Pure function. The place packed by `packTarget`, or null for 0 (a stack that carries nothing).
 *
 * @example unpackTarget(0) // null
 * @example unpackTarget(packTarget(7, -9)) // {x: 7, z: -9}
 */
export function unpackTarget(n) {
  if (!n) return null;
  return {x: Math.floor(n / TARGET_SPAN) - TARGET_OFFSET, z: (n % TARGET_SPAN) - TARGET_OFFSET};
}

/**
 * Pure function. Compass name of the direction from the origin to (dx, dz) (north is -z).
 *
 * @example compassName(0, -10) // "north"
 * @example compassName(7, 7) // "south-east"
 */
export const compassName = (dx, dz) => COMPASS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];

/**
 * Query. Plans of one find kind whose middle lies within a radius of a spot, nearest first.
 *
 * @param {object} terrain - terrain generator (the world's `terrain`)
 * @param {"wonder"|"vault"|"works"} kind
 * @param {number} x @param {number} z
 * @param {number} radius - blocks
 * @returns {Array<{plan: object, dist: number}>}
 */
export function findsNear(terrain, kind, x, z, radius) {
  const grid = GRIDS[kind], out = [];
  for (const [ix, iz] of cellsAround(grid, [x - radius, z - radius, x + radius, z + radius])) {
    const plan = planAt(terrain, kind, ix, iz);
    if (!plan) continue;
    const dist = Math.hypot(plan.centre[0] - x, plan.centre[1] - z);
    if (dist <= radius) out.push({plan, dist});
  }
  return out.sort((a, b) => a.dist - b.dist);
}

/**
 * Query. The place a map scrap found at (x, z) points at: the nearest vault that has something in it, other than the one it lay in.
 *
 * @returns {{x: number, z: number, name: string}|null}
 */
export function scrapTarget(terrain, x, z) {
  const hit = findsNear(terrain, "vault", x, z, SCRAP_RADIUS).find(f => !f.plan.pure && f.dist > SAME_PLACE);
  return hit ? {x: hit.plan.centre[0], z: hit.plan.centre[1], name: hit.plan.name} : null;
}

/**
 * Query. One rumour for a board at (x, z): a vague line about a wonder, a vault or a working place nearby that nobody has found yet,
 * different for each `n` (the board's reads so far).
 *
 * @param {object} terrain
 * @param {number} x @param {number} z - the board
 * @param {Set<string>} found - keys of discovered wonders ("wonder:x,z")
 * @param {number} n - how many times boards have been read (picks the line)
 * @returns {string}
 */
export function rumourFor(terrain, x, z, found, n) {
  const pool = [];
  for (const kind of ["wonder", "vault", "works"]) for (const f of findsNear(terrain, kind, x, z, RUMOUR_RADIUS)) {
    if (f.dist < SAME_PLACE) continue;
    if (kind === "wonder" && found.has(`wonder:${f.plan.centre[0]},${f.plan.centre[1]}`)) continue;
    pool.push({kind, ...f});
  }
  if (!pool.length) return "Nothing posted today. Try the next town.";
  const pick = pool[hash3(Math.round(x), Math.round(z), n, 4242) % pool.length];
  const [px, pz] = pick.plan.centre, way = compassName(px - x, pz - z), away = Math.max(RUMOUR_ROUND, Math.round(pick.dist / RUMOUR_ROUND) * RUMOUR_ROUND);
  if (pick.kind === "wonder") return `Travellers talk of the ${pick.plan.name}, about ${away} blocks ${way}.`;
  if (pick.kind === "vault") return `Someone swears a ${pick.plan.name} lies about ${away} blocks ${way}. Bring a light.`;
  return `The folk at the ${pick.plan.name}, about ${away} blocks ${way}, trade fair.`;
}
