/**
 * Column generator of the Maintenance Chasm: terraces of banded cliff stone with great concrete slabs standing in the canyons (terrain.js),
 * the gallery wing on the plateau (gallery.js) and the catwalk across the chasm. One column at a time, a pure function of (seed, column).
 *
 * Cost: the height of each of the 256 cells (a few noise reads), then the solid fill. A column is mostly whole layers of one block, written
 * with `fill`; only the top few blocks of each cell and the cliff faces (where a neighbour is lower) are written cell by cell.
 */
import {CS, colIndex} from "../../../constants.js";
import {makeColumn} from "../../../ages/kit.js";
import {B} from "../../frame.js";
import {COLUMN_H, LOW, PLATEAU, SLAB, chasmTerrain, openingAt, CHASM_SLAB} from "./terrain.js";
import {drawGallery, GALLERY, portalAt as galleryPortal} from "./gallery.js";
import {drawCatwalk} from "./catwalk.js";
import {SLAB_DOOR_TO} from "./spots.js";

/** Cells of fresh grit on the top of every terrace and how far a cell's face counts as a cliff (blocks lower than a neighbour). */
const GRIT = 2, CLIFF_DROP = 3;
/** Row of lights on a slab opening's corridor, and the green sign above each opening: heights over the opening's floor. */
const SIGN_ABOVE = 4;

/**
 * Query. The chasm generator for a seed.
 *
 * @param {number} seed - integer seed
 * @returns {{column: Function, surfaceY: Function, portalAt: Function, terrain: object, seed: number}}
 */
export function chasmGenerator(seed) {
  const terrain = chasmTerrain(seed);
  const id = {
    bedrock: B("bedrock"), grit: B("lvl_grit"), strata: [B("lvl_strata_a"), B("lvl_strata_b"), B("lvl_strata_c")], slab: B("concrete_panel"), slabFloor: B("concrete"),
    light: B("lim_fluoro_dim"), doorEnd: B(SLAB_DOOR_TO ? "lvl_portal" : "concrete"), signX: B("lim_exit_sign_x"), signZ: B("lim_exit_sign_z"), portal: B("lvl_portal"),
  };

  /** Command. The ground of a column: fills each cell up to its terrace top (whole layers where possible), strata and grit, then a ledge row on the cliff faces. */
  function ground(c, heights) {
    const out = c.out, layer = CS * CS;
    let lowest = Infinity;
    for (const h of heights) lowest = Math.min(lowest, h);
    out.fill(id.bedrock, 0, layer);
    for (let y = 1; y <= lowest - GRIT; y++) out.fill(id.strata[terrain.strataAt(c.x0 + 8, y, c.z0 + 8)], y * layer, (y + 1) * layer); // the layers every cell of this column shares
    for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const h = heights[lz * CS + lx], x = c.x0 + lx, z = c.z0 + lz;
      for (let y = Math.max(1, lowest - GRIT + 1); y <= h; y++) out[colIndex(lx, y, lz)] = y > h - GRIT ? id.grit : id.strata[terrain.strataAt(x, y, z)];
    }
  }

  /** Command. The part of a slab inside the column: solid concrete, its openings carved with a lit corridor floor, green signs over them. */
  function slab(c, s) {
    const x0 = Math.max(s.x0, c.x0), x1 = Math.min(s.x1, c.x1), z0 = Math.max(s.z0, c.z0), z1 = Math.min(s.z1, c.z1);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const lx = x - c.x0, lz = z - c.z0, floorY = terrainFloor(c, lx, lz);
      for (let y = Math.max(1, floorY); y <= s.top; y++) {
        const open = openingAt(s, x, y, z);
        c.out[colIndex(lx, y, lz)] = open ? 0 : y === s.top ? id.slabFloor : id.slab;
      }
    }
    signs(c, s, x0, x1, z0, z1);
  }
  /** Query. The y a slab column starts at: the ground under it. */
  const terrainFloor = (c, lx, lz) => { let y = 0; for (let k = COLUMN_H - 1; k > 0; k--) if (c.out[colIndex(lx, k, lz)] > 0) { y = k; break; } return y; };

  /** Command. Green signs above every opening of a slab face and the lights inside the corridors, written where the column touches them. */
  function signs(c, s, x0, x1, z0, z1) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const u = s.axis === "x" ? x - s.x0 : z - s.z0, v = s.axis === "x" ? z - s.z0 : x - s.x0;
      if (u % SLAB.pitch !== 1 && u % SLAB.pitch !== 2) continue; // the middle two cells of an opening
      const face = v === 0 || v === SLAB.thick - 1;
      for (let y = LOW + 6; y <= s.top - 4; y++) {
        if (!openingAt(s, x, y, z)) continue;
        const row = (y - (PLATEAU + 1)) % SLAB.rowPitch, r = row < 0 ? row + SLAB.rowPitch : row;
        if (r === SLAB.high - 1 && face && u % SLAB.pitch === 1) c.set(x, y + 1, z, s.axis === "x" ? id.signX : id.signZ); // over the opening, flush in the wall face
        if (r === SLAB.high - 1 && !face && (v === 7 || v === SLAB.thick - 8)) c.set(x, y, z, id.light);
      }
    }
    if (s.fixed) portalWall(c, s);
  }
  /** Command. The portal at the end of the door opening: the wall of the corridor, the width of the opening. */
  function portalWall(c, s) {
    const z = CHASM_SLAB.z0 + 24, y0 = PLATEAU + 1;
    for (let x = -2; x <= 1; x++) for (let y = y0; y < y0 + 3; y++) c.set(x, y, z, id.doorEnd);
    for (let x = -2; x <= 1; x++) c.set(x, y0 + 3, z, id.light);
  }

  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz, COLUMN_H), heights = new Int32Array(CS * CS);
      for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) heights[lz * CS + lx] = terrain.heightAt(c.x0 + lx, c.z0 + lz);
      ground(c, heights);
      for (const s of terrain.slabsNear(c.x0, c.z0, c.x1, c.z1)) slab(c, s);
      if (c.hits(...GALLERY.rect)) drawGallery(c, seed);
      drawCatwalk(c);
      return c.finish();
    },
    surfaceY: (x, z) => terrain.heightAt(x, z),
    portalAt: (x, y, z) => galleryPortal(x, y, z) ?? (SLAB_DOOR_TO && z >= CHASM_SLAB.z0 && z <= CHASM_SLAB.z1 ? {to: SLAB_DOOR_TO, text: "The corridor goes on past where the slab ends. You come out in bare concrete."} : null),
    terrain, seed,
  };
}
