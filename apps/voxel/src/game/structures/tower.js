/**
 * Stone towers: round or square, three to five floors joined by one ladder, windows, wall torches, a crate with loot on the top
 * floor, and a crenellated roof platform. Ruined towers lose a wedge of wall and some floors and grow leaves and hanging vines.
 */
import {ID} from "../blocks.js";
import {hash3, rng, rand01} from "../noise.js";
import {ladderId, torchId, footing, randInt, pick} from "./kit.js";

/** Rooms are this many blocks tall; floors are planks every FLOOR_GAP blocks (room height + the floor itself). */
const ROOM_HEIGHT = 4, FLOOR_GAP = ROOM_HEIGHT + 1;
/** Wall cells of a round tower lie within this distance of the centre (cell centres), measured past the radius. */
const ROUND_EDGE = 0.3;
const SALT = 7300;
/** The facing (0 north, 1 east, 2 south, 3 west) of the wall the ladder leans on. */
const LADDER_SIDE = 3;
/** Blocks over a floor that a wall torch hangs: one under the window row (windows are three up), so a torch never sits behind a window. */
const TORCH_UP = 2;
/** Share of the floor cells of a ruined tower that keep a vine hanging under them. */
const VINE_UNDER_FLOOR = 0.3;
/** Block key sets per material theme: main bricks, alternate bricks sprinkled in, floor planks. */
export const TOWER_THEMES = {
  stone: {main: "stone_brick", alt: "mossy_brick", rare: "rubble_brick"},
  moss: {main: "mossy_brick", alt: "stone_brick", rare: "rubble_brick"},
  deep: {main: "deep_brick", alt: "stone_brick", rare: "slate_tile"},
  red: {main: "red_brick", alt: "rubble_brick", rare: "stone_brick"},
  chalk: {main: "chalk_brick", alt: "stone_brick", rare: "rubble_brick"},
};

/**
 * Pure function. What a cell is for a tower of radius r: 0 outside, 1 wall, 2 inside.
 *
 * @param {number} dx - offset from the centre
 * @param {number} dz
 * @param {number} r - radius in blocks (3 or 4 give widths 7 and 9)
 * @param {boolean} round
 * @returns {number} 0 outside, 1 wall, 2 inside
 *
 * @example cellKind(3, 0, 3, true) // 1
 * @example cellKind(0, 0, 3, true) // 2
 * @example cellKind(3, 3, 3, true) // 0
 * @example cellKind(3, 3, 3, false) // 1
 */
export function cellKind(dx, dz, r, round) {
  if (round) {
    const d = Math.hypot(dx, dz);
    return d > r + ROUND_EDGE ? 0 : d > r - 1 + ROUND_EDGE ? 1 : 2;
  }
  const m = Math.max(Math.abs(dx), Math.abs(dz));
  return m > r ? 0 : m === r ? 1 : 2;
}

/**
 * Query. Plans one tower from a spec. The layout depends only on the spec and the seed.
 *
 * @param {object} gen - terrain generator
 * @param {{x: number, z: number, L: number, r: number, round: boolean, floors: number, ruined: boolean, theme: string, doorFacing: number, id: number}} spec
 *   x, z centre; L ground level (top ground block); id: any integer that makes this tower's randomness unique
 * @returns {{rect: number[], parts: object[], kind: string, spec: object}}
 */
export function planTower(gen, spec) {
  const {x: tx, z: tz, L, r, round, floors, ruined, doorFacing} = spec;
  const theme = TOWER_THEMES[spec.theme];
  const top = L + FLOOR_GAP * floors;
  const rect = [tx - r - 2, tz - r - 2, tx + r + 2, tz + r + 2];
  const rnd = rng(hash3(gen.seed, tx, tz, SALT + spec.id));
  const breakAngle = rnd() * Math.PI * 2, breakWidth = 0.7 + rnd() * 0.9, breakDepth = 0.4 + rnd() * 0.5;
  const ladder = [-(r - 1), 0];
  const lootAt = [r - 2, r - 2];
  const dirStep = [[0, -1], [1, 0], [0, 1], [-1, 0]][doorFacing];
  const door = [dirStep[0] * r, dirStep[1] * r];
  const hash = (x, y, z, s) => rand01(hash3(gen.seed + SALT + s, x, y, z));
  const brick = (x, y, z) => {
    const h = hash(x, y, z, 1);
    return ID[h < 0.15 ? theme.alt : h < 0.2 ? theme.rare : theme.main];
  };
  /** Pure function. How much of the wall column survives (0..1) at an offset: ruined towers have a broken wedge. */
  const survive = (dx, dz) => {
    if (!ruined) return 1;
    let da = Math.abs(Math.atan2(dz, dx) - breakAngle); if (da > Math.PI) da = 2 * Math.PI - da;
    const wedge = Math.max(0, 1 - da / breakWidth);
    return 1 - wedge * (1 - breakDepth) - 0.25 * hash(dx + 7, 0, dz + 7, 2);
  };
  /** Pure function. The highest wall block of the column at an offset from the middle (the roof parapet when the tower stands whole, lower where a ruin has broken; the wall the ladder leans on never breaks, so the ladder climbs to the loot). */
  const wallTop = (dx, dz) => ruined && !(dx === -r && dz === 0) ? L + Math.floor((top + 1 - L) * Math.max(0, survive(dx, dz))) : top + 1;
  const draw = b => {
    for (let z = Math.max(b.z0, rect[1]); z <= Math.min(b.z1, rect[3]); z++) for (let x = Math.max(b.x0, rect[0]); x <= Math.min(b.x1, rect[2]); x++) {
      const dx = x - tx, dz = z - tz, kind = cellKind(dx, dz, r, round);
      if (kind === 0) continue;
      // foundation and ground floor
      footing(b, x, L, z, ID[theme.main]);
      b.set(x, L, z, kind === 1 ? brick(x, L, z) : ID.oak_planks);
      if (kind === 2) {
        b.fill(x, L + 1, z, x, top + ROOM_HEIGHT, z, 0, id => id !== 0);
        for (let k = 1; k <= floors; k++) {
          const y = L + FLOOR_GAP * k;
          const hole = dx === ladder[0] && dz === ladder[1];
          const gone = ruined && k < floors && hash(x, y, z, 3) < 0.35 * (1 - survive(dx, dz) + 0.3);
          if (!hole && !gone) {
            b.set(x, y, z, k === floors ? brick(x, y, z) : ID.oak_planks);
            if (ruined && k < floors && hash(x, y, z, 6) < VINE_UNDER_FLOOR) b.set(x, y - 1, z, ID.hangvine); // a vine hangs from a floor that is still there
          }
        }
        continue;
      }
      // wall column: rises to the roof platform plus a parapet, ruins break it down
      const roofTop = top + 1;
      const lim = wallTop(dx, dz);
      const crenel = (dx + dz) % 2 === 0;
      for (let y = L + 1; y <= Math.min(lim, roofTop); y++) {
        if (y === roofTop && !crenel) continue;
        b.set(x, y, z, brick(x, y, z));
      }
      if (ruined && lim < roofTop && hash(x, lim, z, 4) < 0.5) {
        b.set(x, lim + 1, z, ID.oak_leaves);
        if (hash(x, lim, z, 5) < 0.5) b.set(x, lim, z, ID.oak_leaves);
      }
    }
    drawDetails(b);
  };
  /** Command. Door, windows, torches, ladder, loot and roof lanterns, only where they land in this column. */
  const drawDetails = b => {
    const ix = tx + ladder[0], iz = tz + ladder[1];
    if (b.inside(ix, iz)) {
      for (let y = L + 1; y <= top; y++) b.set(ix, y, iz, ladderId(1));
    }
    const dxw = tx + door[0], dzw = tz + door[1];
    if (b.inside(dxw, dzw)) { b.fill(dxw, L + 1, dzw, dxw, L + 2, dzw, 0); b.mb(spec.door ?? "door_oak", dxw, L + 1, dzw, doorFacing); }
    for (let k = 0; k < floors; k++) {
      const y = L + FLOOR_GAP * k;
      for (const [sx, sz, f] of [[1, 0, 1], [-1, 0, 3], [0, 1, 2], [0, -1, 0]]) {
        if (k === 0 && f === doorFacing) continue;
        const wx = tx + sx * r, wz = tz + sz * r;
        if (b.inside(wx, wz) && survive(sx * r, sz * r) > 0.6 + 0.4 * (y - L) / (top - L)) b.set(wx, y + 3, wz, k % 2 === 0 && f !== LADDER_SIDE ? 0 : ID.glass); // the ladder's wall keeps glass, never an open window
      }
      const torchX = tx, torchZ = tz - (r - 1);
      if (b.inside(torchX, torchZ) && y + TORCH_UP <= wallTop(0, -r)) b.set(torchX, y + TORCH_UP, torchZ, torchId(2)); // a torch needs its wall
      const tx2 = tx, tz2 = tz + (r - 1);
      if (b.inside(tx2, tz2) && !(k === 0 && doorFacing === 2) && y + TORCH_UP <= wallTop(0, r)) b.set(tx2, y + TORCH_UP, tz2, torchId(0));
    }
    const lx = tx + lootAt[0], lz = tz + lootAt[1], ly = L + FLOOR_GAP * (floors - 1) + 1;
    if (b.inside(lx, lz)) { b.set(lx, ly, lz, ID.crate); if (floors > 3) b.set(lx - 1, ly, lz, ID.barrel); }
    // furniture one floor down: a bookshelf and a cot
    if (floors >= 3 && b.inside(tx + 1, tz - (r - 1))) b.set(tx + 1, L + FLOOR_GAP * (floors - 2) + 1, tz - (r - 1), ID.bookshelf);
    if (b.inside(tx - 1, tz + (r - 1)) && floors >= 2) b.set(tx - 1, L + FLOOR_GAP + 1, tz + (r - 1), ID.cot);
    // roof torches on the four wall midpoints
    for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const wx = tx + sx * (r - 1), wz = tz + sz * (r - 1);
      if (b.inside(wx, wz) && cellKind(sx * (r - 1), sz * (r - 1), r, round) === 2 && !ruined) b.set(wx, top + 1, wz, ID.torch);
    }
  };
  return {kind: "tower", rect, spec, parts: [{rect, draw}]};
}

/**
 * Pure function. Fills in tower options from a hash when a spec leaves them out.
 *
 * @param {number} h - uint32
 * @param {object} [given] - fields to keep
 * @returns {{r: number, round: boolean, floors: number, ruined: boolean, theme: string, doorFacing: number}}
 *
 * @example towerOptions(0, {r: 4}).r // 4
 */
export function towerOptions(h, given = {}) {
  const r = rng(h);
  return {
    r: given.r ?? randInt(r(), 3, 4), round: given.round ?? r() < 0.55, floors: given.floors ?? randInt(r(), 3, 5), ruined: given.ruined ?? r() < 0.35,
    theme: given.theme ?? pick(Object.keys(TOWER_THEMES), Math.floor(r() * 1000)), doorFacing: given.doorFacing ?? Math.floor(r() * 4),
  };
}
