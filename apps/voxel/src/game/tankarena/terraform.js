/**
 * Ground changes of the Tank Arena: craters, pits, tunnels, hills of earth, stone walls and glowing magma rock. Each works on an `env`
 * with getBlock(x, y, z) and setBlock(x, y, z, id) (the game's sim in the browser, a generated world in the node test), so the match logic
 * runs the same in both. A `guard(x, y, z)` keeps added blocks out of the tanks' hulls.
 */
import {ID, SOLID, blocks} from "../blocks.js";

/** Query. Whether a cell is solid ground (unloaded cells, -1, are not). */
export const isSolid = (env, x, y, z) => { const id = env.getBlock(x, y, z); return id > 0 && !!SOLID[id]; };

/**
 * Query. Height of the top of the highest solid cell of a column at or below `fromY` (the y just above it), or -Infinity within `depth`.
 * @example // surfaceAt(env, 10, 4, 80) -> 45 when the column's top solid block is y 44
 */
export function surfaceAt(env, x, z, fromY, depth = 96) {
  const fx = Math.floor(x), fz = Math.floor(z), top = Math.floor(fromY);
  for (let y = top; y > top - depth; y--) if (isSolid(env, fx, y, fz)) return y + 1;
  return -Infinity;
}

/** Query. Whether a block may be blown away (anything but air, bedrock and liquids). */
const breakable = id => id > 0 && id !== ID.bedrock && !blocks[id].liquid;

/**
 * Command. Blows a crater: every breakable cell within r of c goes; the outer fifth is ragged (half its cells stay), and grass and snow on
 * the lip turn to bare earth. Returns how many cells went.
 *
 * @param {object} env @param {number[]} c - middle @param {number} r - radius (blocks) @param {() => number} rand - 0..1
 */
export function crater(env, c, r, rand) {
  if (r <= 0) return 0;
  const reach = Math.ceil(r + 1), [cx, cy, cz] = c.map(Math.floor);
  let n = 0;
  for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
    const x = cx + dx, y = cy + dy, z = cz + dz, d = Math.hypot(x + 0.5 - c[0], y + 0.5 - c[1], z + 0.5 - c[2]), id = env.getBlock(x, y, z);
    if (d <= r && breakable(id) && (d < r * 0.8 || rand() < 0.5)) { env.setBlock(x, y, z, 0); n++; }
    else if (d <= r + 1.2 && (id === ID.grass || id === ID.snow) && env.getBlock(x, y + 1, z) === 0) env.setBlock(x, y, z, ID.dirt);
  }
  return n;
}

/** Command. Clears a smooth ball (a tunnel step, a furrow): every breakable cell within r of c. */
export function carve(env, c, r) {
  const reach = Math.ceil(r), [cx, cy, cz] = c.map(Math.floor);
  for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
    const x = cx + dx, y = cy + dy, z = cz + dz;
    if (Math.hypot(x + 0.5 - c[0], y + 0.5 - c[1], z + 0.5 - c[2]) <= r && breakable(env.getBlock(x, y, z))) env.setBlock(x, y, z, 0);
  }
}

/** Command. Bores a pit: a cylinder of radius r from a little above c down `depth` blocks. */
export function pit(env, c, r, depth) {
  const reach = Math.ceil(r), [cx, cy, cz] = c.map(Math.floor);
  for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
    if (Math.hypot(dx, dz) > r) continue;
    for (let y = cy + 3; y > cy - depth; y--) if (breakable(env.getBlock(cx + dx, y, cz + dz))) env.setBlock(cx + dx, y, cz + dz, 0);
  }
}

/**
 * Command. Heaps a hill of earth on the ground round c: height h in the middle falling to 0 at radius r (a paraboloid), grass on top.
 * Cells for which guard is true (a tank's hull) stay empty.
 */
export function mound(env, c, r, h, guard) {
  const reach = Math.ceil(r), [cx, , cz] = c.map(Math.floor);
  for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
    const d = Math.hypot(dx, dz), hh = Math.round(h * (1 - (d / r) ** 2));
    if (hh <= 0) continue;
    const x = cx + dx, z = cz + dz, base = surfaceAt(env, x, z, c[1] + h + 4, h + 24);
    if (!Number.isFinite(base)) continue;
    for (let k = 0; k < hh; k++) if (!guard(x, base + k, z) && env.getBlock(x, base + k, z) === 0) env.setBlock(x, base + k, z, k === hh - 1 ? ID.grass : ID.dirt);
  }
}

/**
 * Command. Raises a stone wall across a direction: `w` wide (across dir), `thick` deep (along dir), `h` high from the ground of each column.
 *
 * @param {number[]} dir - [dx, dz] the line of fire (any length)
 */
export function wall(env, c, dir, w, h, thick, guard) {
  const len = Math.hypot(dir[0], dir[1]) || 1, fx = dir[0] / len, fz = dir[1] / len, seen = new Set();
  for (let a = -w / 2; a <= w / 2; a += 0.5) for (let b = -thick / 2; b <= thick / 2; b += 0.5) {
    const x = Math.floor(c[0] - fz * a + fx * b), z = Math.floor(c[2] + fx * a + fz * b), key = `${x},${z}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const base = surfaceAt(env, x, z, c[1] + h, h + 24);
    if (!Number.isFinite(base)) continue;
    for (let k = 0; k < h; k++) if (!guard(x, base + k, z) && !isSolid(env, x, base + k, z)) env.setBlock(x, base + k, z, ID.stone);
  }
}

/** Command. Turns the bare ground within r of c (solid cells with air above) into glowing magma rock. Returns the cells changed. */
export function magmatize(env, c, r) {
  const reach = Math.ceil(r), [cx, cy, cz] = c.map(Math.floor), out = [];
  for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
    const x = cx + dx, y = cy + dy, z = cz + dz;
    if (Math.hypot(dx, dy, dz) > r || !isSolid(env, x, y, z) || env.getBlock(x, y + 1, z) !== 0) continue;
    if (env.getBlock(x, y, z) === ID.bedrock) continue;
    env.setBlock(x, y, z, ID.magmarock); out.push([x, y, z]);
  }
  return out;
}
