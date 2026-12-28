/**
 * Ruins: a broken hall with half-standing walls, a doorway, a few pillars, loot crates, moss and leaves, and sometimes a hidden
 * shaft with a ladder down to a small vault. Breakage comes from hashes of 3-block patches so neighbouring cells break together.
 */
import {ID} from "../blocks.js";
import {hash3, rng, rand01} from "../noise.js";
import {footing, ladderId, torchId, randInt} from "./kit.js";
import {TOWER_THEMES} from "./tower.js";

const SALT = 7400;
/** Standing height of an unbroken ruin wall. */
const WALL_HEIGHT = 5;
/** Edge of the hash patches that break together. */
const PATCH = 3;
/** The vault below a stairwell: depth of its floor under the ground, interior size. */
const VAULT_FLOOR = 7, VAULT_ROOM = [5, 5], VAULT_HEIGHT = 4;

/**
 * Pure function. Height a wall column still stands to, from two random numbers (patch and cell) in [0, 1).
 *
 * @param {number} patch - shared by the cells of a patch
 * @param {number} cell - this cell's own roll
 * @param {number} base - unbroken height
 * @returns {number} blocks standing, 0..base
 *
 * @example standingHeight(1, 0, 5) // 5
 * @example standingHeight(0, 0, 5) // 1
 */
export function standingHeight(patch, cell, base) {
  return Math.max(0, Math.min(base, Math.floor(base * (0.2 + 0.85 * patch) - cell * 1.2 + 0.6)));
}

/**
 * Query. Plans a ruin.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L: number, hw: number, hd: number, theme: string, stairwell: boolean, id: number}} spec - hw, hd half width and depth
 * @returns {{rect: number[], parts: object[], kind: string, spec: object}}
 */
export function planRuin(gen, spec) {
  const {x: tx, z: tz, L, hw, hd, stairwell} = spec;
  const theme = TOWER_THEMES[spec.theme];
  const rect = [tx - hw - 3, tz - hd - 3, tx + hw + 3, tz + hd + 3];
  const rnd = rng(hash3(gen.seed, tx, tz, SALT + spec.id));
  const doorSide = Math.floor(rnd() * 4);
  const shaft = [-hw + 3, -hd + 2];
  const crates = [[hw - 2, hd - 2], [-hw + 2, hd - 2], [hw - 2, 1]].filter(() => rnd() < 0.7);
  if (!crates.length) crates.push([hw - 2, hd - 2]);
  const pillars = [[-hw + 2, hd - 2], [hw - 2, -hd + 2], [0, hd - 2], [-hw + 2, 0]].filter(() => rnd() < 0.75);
  const h = (x, y, z, s) => rand01(hash3(gen.seed + SALT + s, x, y, z));
  const brick = (x, y, z) => { const r = h(x, y, z, 1); return ID[r < 0.3 ? theme.alt : r < 0.4 ? theme.rare : theme.main]; };
  const isDoor = (dx, dz) => (doorSide === 0 && dz === -hd && Math.abs(dx) <= 1) || (doorSide === 2 && dz === hd && Math.abs(dx) <= 1)
    || (doorSide === 1 && dx === hw && Math.abs(dz) <= 1) || (doorSide === 3 && dx === -hw && Math.abs(dz) <= 1);
  const draw = b => {
    for (let z = Math.max(b.z0, rect[1]); z <= Math.min(b.z1, rect[3]); z++) for (let x = Math.max(b.x0, rect[0]); x <= Math.min(b.x1, rect[2]); x++) {
      const dx = x - tx, dz = z - tz;
      const inside = Math.abs(dx) <= hw && Math.abs(dz) <= hd;
      if (!inside) continue;
      const wall = Math.abs(dx) === hw || Math.abs(dz) === hd;
      const patch = h(Math.floor(x / PATCH), 0, Math.floor(z / PATCH), 6), cell = h(x, 0, z, 7);
      // clear plants and trees from the footprint, lay a cracked floor
      b.fill(x, L + 1, z, x, L + WALL_HEIGHT + 2, z, 0, id => id !== 0);
      if (wall) {
        footing(b, x, L, z, brick(x, L, z));
        const hgt = isDoor(dx, dz) ? 0 : standingHeight(patch, cell, WALL_HEIGHT);
        b.set(x, L, z, brick(x, L, z));
        for (let y = L + 1; y <= L + hgt; y++) b.set(x, y, z, brick(x, y, z));
        if (hgt >= 2 && h(x, 1, z, 8) < 0.3) b.set(x, L + hgt + 1, z, ID.oak_leaves);
        if (hgt >= 2 && h(x, 2, z, 9) < 0.25) b.set(x, L + hgt, z, ID.hangvine) ;
      } else {
        const r = h(x, 3, z, 10);
        if (r < 0.65) b.set(x, L, z, ID[r < 0.4 ? theme.main : r < 0.55 ? theme.alt : "polished"]);
      }
    }
    // pillars: tall stumps with a few cap slabs
    for (const [px, pz] of pillars) {
      const x = tx + px, z = tz + pz;
      if (!b.inside(x, z)) continue;
      const ph = randInt(h(x, 0, z, 11), 2, WALL_HEIGHT + 1);
      b.set(x, L, z, ID[theme.main]);
      for (let y = L + 1; y <= L + ph; y++) b.set(x, y, z, ID.pillar);
      if (h(x, 4, z, 12) < 0.5) b.set(x, L + ph + 1, z, ID[`${theme.main}_slab`]);
    }
    for (const [cx, cz] of crates) {
      const x = tx + cx, z = tz + cz;
      if (b.inside(x, z)) { b.set(x, L, z, ID[theme.main]); b.set(x, L + 1, z, ID.crate); }
    }
    if (stairwell) drawStairwell(b);
  };
  /** Command. A floor hole with a ladder shaft down to a vault holding crates. */
  const drawStairwell = b => {
    const sx = tx + shaft[0], sz = tz + shaft[1];
    const vx0 = sx - 2, vx1 = sx + 2, vz0 = sz - 1, vz1 = sz + VAULT_ROOM[1] - 2;
    const floorY = L - VAULT_FLOOR, topY = floorY + VAULT_HEIGHT;
    b.fill(vx0 - 1, floorY, vz0 - 1, vx1 + 1, topY + 1, vz1 + 1, ID[theme.main]);
    b.fill(vx0, floorY + 1, vz0, vx1, topY, vz1, 0);
    // shaft: air up through the roof of the vault and the floor, lined behind the ladder
    b.fill(sx, topY + 1, sz, sx, L, sz, 0);
    b.fill(sx - 1, topY + 1, sz, sx + 1, L - 1, sz, ID[theme.main]);
    b.fill(sx - 1, topY + 1, sz - 1, sx + 1, L - 1, sz - 1, ID[theme.main]);
    b.fill(sx - 1, topY + 1, sz + 1, sx + 1, L - 1, sz + 1, ID[theme.main]);
    b.fill(sx, topY + 1, sz, sx, L - 1, sz, 0);
    b.fill(sx, floorY + 1, sz, sx, L, sz, ladderId(2));
    b.fill(sx, floorY + 1, sz - 1, sx, L, sz - 1, ID[theme.main]);
    b.set(sx - 1, L, sz, ID[theme.main]); b.set(sx + 1, L, sz, ID[theme.main]);
    // vault furniture
    b.set(vx1, floorY + 1, vz1, ID.crate); b.set(vx1 - 1, floorY + 1, vz1, ID.crate); b.set(vx0, floorY + 1, vz1, ID.barrel);
    b.set(vx0, floorY + 1, vz0 + 2, ID.bookshelf); b.set(vx0, floorY + 2, vz0 + 2, ID.bookshelf);
    b.set(sx, floorY + 2, vz1, torchId(0)); b.set(vx0 + 1, floorY + 3, vz1, ID.web);
  };
  return {kind: "ruin", rect, spec, parts: [{rect, draw}]};
}
