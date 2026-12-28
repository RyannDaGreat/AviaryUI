/**
 * World data textures for the tile shader. Two RGBA8UI textures the size of the world, each texel one cell:
 *   t1: r tile id, g join mask (8 neighbours: bit0 N, 1 NE, 2 E, 3 SE, 4 S, 5 SW, 6 W, 7 NW; set = that neighbour continues the block), b wall id, a liquid amount
 *   t2: r blend material (tile id that bleeds into this one), g blend sides (bits 0-3 N E S W) | shape << 4 | liquidAbove << 7,
 *       b frame byte, a liquid type (bits 0-1) | wall-open sides (bits 2-5: N E S W have no wall)
 * CPU mirrors let a changed cell upload only its dirty rectangle.
 */
import {TILES} from "../data/tiles.js";
import {SHAPE, CHUNK} from "../consts.js";

const NEIGHBOURS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];  // N NE E SE S SW W NW
const SIDE_OFFSETS = [[0, -1], [1, 0], [0, 1], [-1, 0]];  // N E S W
const SIDE = {N: 1, E: 2, S: 4, W: 8};
/** Which sides of the cell a shape covers completely (a slope or half block is solid along these edges only). Indexed by SHAPE. */
const FULL_SIDES = {
  [SHAPE.FULL]: SIDE.N | SIDE.E | SIDE.S | SIDE.W, [SHAPE.HALF]: SIDE.S, [SHAPE.SLOPE_R]: SIDE.E | SIDE.S, [SHAPE.SLOPE_L]: SIDE.W | SIDE.S,
  [SHAPE.SLOPE_CR]: SIDE.N | SIDE.E, [SHAPE.SLOPE_CL]: SIDE.N | SIDE.W,
};
/** For neighbour direction k (N NE E SE S SW W NW), the side of the neighbour that faces the cell; 0 for diagonals. */
const FACING_SIDE = [SIDE.S, 0, SIDE.W, 0, SIDE.N, 0, SIDE.E, 0];
const CORNER = {TL: 1, TR: 2, BL: 4, BR: 8};
/** Which corner pixels of the cell a shape covers. Indexed by SHAPE. */
const COVERED_CORNERS = {
  [SHAPE.FULL]: 15, [SHAPE.HALF]: CORNER.BL | CORNER.BR, [SHAPE.SLOPE_R]: CORNER.TR | CORNER.BL | CORNER.BR, [SHAPE.SLOPE_L]: CORNER.TL | CORNER.BL | CORNER.BR,
  [SHAPE.SLOPE_CR]: CORNER.TL | CORNER.TR | CORNER.BR, [SHAPE.SLOPE_CL]: CORNER.TL | CORNER.TR | CORNER.BL,
};
/** For a diagonal neighbour direction k, the neighbour's corner that touches this cell; 0 for side neighbours. */
const FACING_CORNER = [0, CORNER.BL, 0, CORNER.TL, 0, CORNER.TR, 0, CORNER.BR];
const BLEND = TILES.map(def => def.blend ?? 0);
const IS_BLOCK = TILES.map(def => def.kind === "block");

export class WorldTextures {
  /** @param {WebGL2RenderingContext} gl @param {import("../world/world.js").World} world */
  constructor(gl, world) {
    this.gl = gl;
    this.world = world;
    const {width, height} = world;
    this.t1 = new Uint8Array(width * height * 4);
    this.t2 = new Uint8Array(width * height * 4);
    this.tex1 = this.makeTexture();
    this.tex2 = this.makeTexture();
    this.refreshRect(0, 0, width - 1, height - 1);
    this.uploadAll();
    world.dirtyChunks.clear();
  }

  /** Command. Allocate one world-sized integer texture. */
  makeTexture() {
    const {gl, world} = this;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8UI, world.width, world.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  /**
   * Query. Does the neighbour at (x, y), in direction `k`, continue the block along the shared edge? A side neighbour counts when its shape is solid
   * along the edge that faces this cell (a slope meets the block beside it without an outline); a diagonal one when it covers the corner that touches this cell.
   * Outside the world counts as continuing, except above it.
   */
  joins(x, y, k) {
    const w = this.world;
    if (y < 0) return false;
    if (x < 0 || x >= w.width || y >= w.height) return true;
    const i = y * w.width + x;
    if (!IS_BLOCK[w.tile[i]] || w.tile[i] === 0) return false;
    return FACING_SIDE[k] ? (FULL_SIDES[w.shape[i]] & FACING_SIDE[k]) !== 0 : (COVERED_CORNERS[w.shape[i]] & FACING_CORNER[k]) !== 0;
  }

  /** Command. Recompute both texels of one cell from the world arrays. */
  refreshCell(x, y) {
    const w = this.world, i = y * w.width + x, o = i * 4, id = w.tile[i];
    let join = 0, blendMat = 0, blendSides = 0;
    if (id !== 0 && IS_BLOCK[id]) {
      for (let k = 0; k < 8; k++) if (this.joins(x + NEIGHBOURS[k][0], y + NEIGHBOURS[k][1], k)) join |= 1 << k;
      if (BLEND[id] > 0) {
        let best = 0;
        for (let s = 0; s < 4; s++) {
          const nx = x + SIDE_OFFSETS[s][0], ny = y + SIDE_OFFSETS[s][1];
          if (nx < 0 || ny < 0 || nx >= w.width || ny >= w.height) continue;
          const nid = w.tile[ny * w.width + nx];
          if (nid !== id && nid !== 0 && IS_BLOCK[nid] && BLEND[nid] > BLEND[id] && BLEND[nid] > BLEND[best]) best = nid;
        }
        if (best) {
          blendMat = best;
          for (let s = 0; s < 4; s++) {
            const nx = x + SIDE_OFFSETS[s][0], ny = y + SIDE_OFFSETS[s][1];
            if (nx >= 0 && ny >= 0 && nx < w.width && ny < w.height && w.tile[ny * w.width + nx] === best) blendSides |= 1 << s;
          }
        }
      }
    }
    let wallOpen = 0;
    if (w.wall[i] !== 0) {
      for (let s = 0; s < 4; s++) {
        const nx = x + SIDE_OFFSETS[s][0], ny = y + SIDE_OFFSETS[s][1];
        if (nx >= 0 && ny >= 0 && nx < w.width && ny < w.height && w.wall[ny * w.width + nx] === 0) wallOpen |= 1 << s;
      }
    }
    const liqAbove = y > 0 && w.liq[i - w.width] > 0 && w.liqType[i - w.width] === w.liqType[i] ? 1 : 0;
    const t1 = this.t1, t2 = this.t2;
    t1[o] = id; t1[o + 1] = join; t1[o + 2] = w.wall[i]; t1[o + 3] = w.liq[i];
    t2[o] = blendMat; t2[o + 1] = blendSides | (w.shape[i] << 4) | (liqAbove << 7); t2[o + 2] = w.frame[i]; t2[o + 3] = (w.liqType[i] & 3) | (wallOpen << 2);
  }

  /** Command. Recompute every cell in an inclusive rectangle plus a one-cell border (neighbours' masks depend on it). */
  refreshRect(x0, y0, x1, y1) {
    const w = this.world;
    for (let y = Math.max(0, y0 - 1); y <= Math.min(w.height - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(w.width - 1, x1 + 1); x++) this.refreshCell(x, y);
  }

  /** Command. Upload both mirrors in full (after construction). */
  uploadAll() {
    const {gl, world} = this;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    for (const [tex, data] of [[this.tex1, this.t1], [this.tex2, this.t2]]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, world.width, world.height, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, data);
    }
  }

  /** Command. Re-derive and upload every chunk the world marked dirty since the last call, then clear the marks. */
  sync() {
    const {gl, world} = this, dirty = world.dirtyChunks;
    if (dirty.size === 0) return;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, world.width);
    for (const chunk of dirty) {
      const cx = chunk % world.chunksX, cy = Math.floor(chunk / world.chunksX);
      const x0 = cx * CHUNK, y0 = cy * CHUNK, x1 = Math.min(world.width - 1, x0 + CHUNK - 1), y1 = Math.min(world.height - 1, y0 + CHUNK - 1);
      this.refreshRect(x0, y0, x1, y1);
      const ux0 = Math.max(0, x0 - 1), uy0 = Math.max(0, y0 - 1), ux1 = Math.min(world.width - 1, x1 + 1), uy1 = Math.min(world.height - 1, y1 + 1);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, ux0);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, uy0);
      for (const [tex, data] of [[this.tex1, this.t1], [this.tex2, this.t2]]) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, ux0, uy0, ux1 - ux0 + 1, uy1 - uy0 + 1, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, data);
      }
    }
    dirty.clear();
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  }
}
