/**
 * Amberhive (under the bog): a mass of hivecomb with hive walls, a honeycomb lattice of chambers joined by short tunnels, sunsap pools on
 * chamber floors, hivesteel ore, hive-brick linings and the Queen's chamber (a big flat-floored hall) at the bottom.
 */
import {T, W as WALL} from "../../data/tiles.js";
import {LIQ} from "../../consts.js";
import {hash2} from "../../rng.js";
import {NATURAL, hostSet, floorBelow, placeChest} from "./grid.js";
import {makeZoneShape, eachInZone, borderTakes, touchesAir} from "./zones.js";
import {carveTunnel, connectToCaves} from "./tunnels.js";
import {tryLake} from "./basin.js";
import {scatterVeins} from "./ores.js";

const LATTICE_DX = 20, LATTICE_DY = 12;  // spacing of chamber centres; odd rows shift by half a step
const CHAMBER_RX = [5, 6.5], CHAMBER_RY = [3, 4];
const CHAMBER_SHAPE_MIN = 0.14;  // chambers only where the zone shape is at least this strong
const EDGE_RAGGED = 0.12, EDGE_RAGGED_STEPS = 8;  // chamber outlines are roughened by hash noise
const TUNNEL_R = 1.7, TUNNEL_WOBBLE = 1.5, EXTRA_LINK_CHANCE = 0.3;
const BRICK_CHANCE = 0.32, AMBERSTONE_CHANCE = 0.05;  // lining of chamber surfaces
const POOL_CHANCE = 0.45, POOL_DEPTH = [1, 3], POOL_MIN_CELLS = 6, POOL_CAP = 500;
const CHEST_CHANCE = 0.08;
const HIVESTEEL_DENSITY = 1300, MILLION = 1e6, HIVESTEEL_SIZE = [5, 10];  // veins per million cells of zone rectangle
const QUEEN_RX = 22, QUEEN_RY = 11, QUEEN_FLOOR_BACK = 3, QUEEN_BOTTOM_MARGIN = 22;  // queen chamber half sizes; floor row offset; distance of its floor above the zone bottom
const QUEEN_POOL_OFFSET = 14, QUEEN_POOL_HALF = 3, QUEEN_POOL_DEPTH = 2;
const OUTER_LINKS = 3, OUTER_LINK_R = 2;

/** Command. Carve an ellipse of air with a hash-roughened outline; only cells in `mask` (shape > 0) are touched. */
function carveEllipse(ctx, shape, cx, cy, rx, ry, floorY) {
  const {W, tile} = ctx;
  for (let y = Math.floor(cy - ry - 1); y <= Math.min(floorY, Math.ceil(cy + ry + 1)); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const nx = (x - cx) / rx, ny = (y - cy) / ry, rough = (hash2(x, y, 31) % EDGE_RAGGED_STEPS) / EDGE_RAGGED_STEPS * EDGE_RAGGED;
    if (nx * nx + ny * ny < 1 - EDGE_RAGGED / 2 + rough && shape(x, y) > 0) tile[y * W + x] = 0;
  }
}

/** Command. Build the Amberhive inside `rect` ({x0, y0, x1, y1}); fills meta.bossSites.amberhive_queen. */
export function buildAmberhive(ctx, rnd, rect, tunnelNoise) {
  const {W} = ctx, shape = makeZoneShape(ctx, rect, "hive");
  const hostHive = hostSet(["hivecomb"]);

  // 1. solid mass of hivecomb, hive walls everywhere
  eachInZone(ctx, rect, shape, (i, x, y, s) => {
    if (s > 0.05) ctx.wall[i] = WALL.hive_wall;
    if (NATURAL[ctx.tile[i]] && borderTakes(s, hash2(x, y, 7) / 4294967296)) ctx.tile[i] = T.hivecomb;
  });

  // 2. honeycomb lattice of chambers
  const cols = Math.floor((rect.x1 - rect.x0) / LATTICE_DX), rows = Math.floor((rect.y1 - rect.y0 - QUEEN_BOTTOM_MARGIN - QUEEN_RY) / LATTICE_DY);
  const grid = [];
  for (let r = 0; r < rows; r++) {
    grid.push([]);
    for (let c = 0; c < cols; c++) {
      const cx = Math.round(rect.x0 + LATTICE_DX * (c + 0.5 + (r % 2) * 0.5)), cy = Math.round(rect.y0 + LATTICE_DY * (r + 1));
      if (shape(cx, cy) < CHAMBER_SHAPE_MIN) { grid[r].push(null); continue; }
      const ch = {cx, cy, rx: rnd.range(...CHAMBER_RX), ry: rnd.range(...CHAMBER_RY)};
      carveEllipse(ctx, shape, ch.cx, ch.cy, ch.rx, ch.ry, ctx.H);
      grid[r].push(ch);
    }
  }
  const chambers = grid.flat().filter(Boolean);
  const link = (a, b) => { if (a && b) carveTunnel(ctx, tunnelNoise, a.cx, a.cy, b.cx, b.cy, TUNNEL_R, TUNNEL_WOBBLE); };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = grid[r][c];
    if (!a) continue;
    link(a, grid[r][c + 1]);
    if (r + 1 < rows) {
      const below = [grid[r + 1][c], grid[r + 1][c + (r % 2 ? 1 : -1)]].filter(Boolean);
      if (below.length) link(a, below[rnd.int(0, below.length - 1)]);
      for (const b of below) if (rnd.chance(EXTRA_LINK_CHANCE)) link(a, b);
    }
  }

  // 3. queen's chamber: flat floor, brick lining, sunsap troughs; joined to a chamber of the last row
  const qx = Math.round((rect.x0 + rect.x1) / 2), qFloor = rect.y1 - QUEEN_BOTTOM_MARGIN, qy = qFloor - QUEEN_RY + QUEEN_FLOOR_BACK;
  carveEllipse(ctx, shape, qx, qy, QUEEN_RX, QUEEN_RY, qFloor);
  for (let x = qx - QUEEN_RX; x <= qx + QUEEN_RX; x++) if (ctx.tile[(qFloor + 1) * W + x] !== 0) ctx.tile[(qFloor + 1) * W + x] = T.hive_brick;
  for (const side of [-1, 1]) {  // sunsap troughs dug into the floor beside the arena centre, filled flush with the floor
    const tx = qx + side * QUEEN_POOL_OFFSET;
    for (let x = tx - QUEEN_POOL_HALF; x <= tx + QUEEN_POOL_HALF; x++) for (let y = qFloor + 1; y <= qFloor + QUEEN_POOL_DEPTH; y++) ctx.tile[y * W + x] = 0;
    tryLake(ctx, tx, qFloor, QUEEN_POOL_DEPTH, LIQ.SUNSAP, 4, POOL_CAP);
  }
  const lastRow = grid[rows - 1].filter(Boolean);
  if (lastRow.length) {
    const nearest = lastRow.reduce((m, ch) => (Math.abs(ch.cx - qx) < Math.abs(m.cx - qx) ? ch : m));
    carveTunnel(ctx, tunnelNoise, nearest.cx, nearest.cy, qx, qy, TUNNEL_R + 0.6, TUNNEL_WOBBLE);
  }
  ctx.meta.bossSites.amberhive_queen = {x: qx, y: qy};

  // 4. lining, pools, ore, chests
  eachInZone(ctx, rect, shape, (i, x, y) => {
    if (ctx.tile[i] !== T.hivecomb || !touchesAir(ctx, i)) return;
    const u = hash2(x, y, 11) / 4294967296;
    if (u < AMBERSTONE_CHANCE) ctx.tile[i] = T.amberstone; else if (u < AMBERSTONE_CHANCE + BRICK_CHANCE) ctx.tile[i] = T.hive_brick;
  });
  for (const ch of chambers) {
    if (rnd.chance(POOL_CHANCE)) tryLake(ctx, ch.cx, ch.cy, rnd.int(...POOL_DEPTH), LIQ.SUNSAP, POOL_MIN_CELLS, POOL_CAP);
    else if (rnd.chance(CHEST_CHANCE)) {
      const f = floorBelow(ctx, ch.cx, ch.cy, 12);
      if (f > 0) placeChest(ctx, ch.cx - 1, f - 2, 0, "chest_hive");
    }
  }
  const veins = Math.round(((rect.x1 - rect.x0) * (rect.y1 - rect.y0) / MILLION) * HIVESTEEL_DENSITY);
  scatterVeins(ctx, rnd, "hivesteel_ore", hostHive, veins, rect, HIVESTEEL_SIZE);

  // 5. entrances: join some outer chambers to the cave network
  const byX = chambers.slice().sort((a, b) => a.cx - b.cx), outer = [byX[0], byX[byX.length - 1], chambers.reduce((m, ch) => (ch.cy < m.cy ? ch : m))];
  for (const ch of outer.slice(0, OUTER_LINKS)) connectToCaves(ctx, tunnelNoise, ch.cx, ch.cy, rect, 1, OUTER_LINK_R);
}
