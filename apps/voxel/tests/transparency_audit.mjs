// Transparency audit core (node, no browser): meshes every block alone in a small region with the real mesher, then reads which render pass
// each quad lands in and what the alpha of the tile it uses really is. Used by tests/transparency.mjs and by the report scripts.
import {meshColumn} from "../src/game/mesher.js";
import {blocks, TILES} from "../src/game/blocks.js";
import {paintTiles} from "../src/game/textures.js";
import {RW} from "../src/game/light.js";
import {CS, LEGACY_H as H} from "../src/game/constants.js";
/** Pure function. The mesh span of a 128-layer test region from y = 0, meshing the sections up to yMax + 1 (the 2.1 rule). @example span(20).syHi // 1 */
const span = yMax => ({y0: 0, syLo: 0, syHi: Math.min(H / CS - 1, Math.floor((yMax + 1) / CS)), floorY: 0});

const TILE_PIXELS = 16 * 16, TILE_BYTES = TILE_PIXELS * 4;
/** Alpha at or below this is clear in the blend pass (shader `uAlphaTest` of the blend material), below OPAQUE_PASS_CUT in the opaque pass. */
const BLEND_CUT = 0.02 * 255, OPAQUE_PASS_CUT = 0.45 * 255;
const FLOOR_Y = 0, BLOCK_Y = 1, MID = CS + 8;
/** The floor under the block: a block whose tile no other block uses, so its layer can be left out of the result. */
const FLOOR_ID = blocks.findIndex(b => b.key === "bedrock");
const FLOOR_LAYERS = new Set(blocks[FLOOR_ID].faceTiles);
const idx = (x, y, z) => (y * RW + z) * RW + x;

/** Query. Alpha statistics of every tile layer: {clear, solid, partial, min, max} pixel counts and the alpha range of the partial pixels. */
export function tileStats(data = paintTiles()) {
  return TILES.map((name, layer) => {
    let clear = 0, solid = 0, partial = 0, lo = 255, hi = 0;
    for (let i = 0; i < TILE_PIXELS; i++) {
      const a = data[layer * TILE_BYTES + i * 4 + 3];
      if (a === 0) clear++; else if (a === 255) solid++; else { partial++; lo = Math.min(lo, a); hi = Math.max(hi, a); }
    }
    return {name, clear, solid, partial, lo: partial ? lo : null, hi: partial ? hi : null, kind: partial ? "blend" : clear ? "cutout" : "opaque"};
  });
}

/** Query. The layers (and their quad counts) a block draws in each pass when it stands alone on a stone floor. */
export function meshPasses(id) {
  const region = new Uint16Array(RW * RW * H), sky = new Uint8Array(RW * RW * H).fill(15), blk = new Uint8Array(RW * RW * H);
  region[idx(MID, FLOOR_Y, MID)] = FLOOR_ID;
  region[idx(MID, BLOCK_Y, MID)] = id;
  const out = {op: new Map(), bl: new Map()};
  for (const section of meshColumn(region, sky, blk, span(BLOCK_Y + 1))) for (const pass of ["op", "bl"]) {
    const m = section[pass];
    if (!m) continue;
    // each quad has 4 vertices; the layer is the z of the uvw triple
    for (let v = 0; v < m.pos.length / 3; v += 4) {
      const layer = Math.round(m.uvw[v * 3 + 2]);
      if (FLOOR_LAYERS.has(layer) && id !== FLOOR_ID) continue;
      out[pass].set(layer, (out[pass].get(layer) ?? 0) + 1);
    }
  }
  return out;
}

/**
 * Query. One audit row per block (air excluded).
 * @returns {Array<{id, key, shape, alpha, opaque, passes: string, op: string[], bl: string[], opKinds: string[], blKinds: string[], flags: string[]}>}
 */
export function auditBlocks() {
  const stats = tileStats();
  const rows = [];
  for (const d of blocks) {
    if (d.id === 0) continue;
    const {op, bl} = meshPasses(d.id);
    const kinds = map => [...new Set([...map.keys()].map(l => stats[l].kind))].sort();
    const flags = [];
    const opKinds = kinds(op), blKinds = kinds(bl);
    if (opKinds.includes("blend")) flags.push("blend-tile-in-opaque-pass");
    if (op.size + bl.size === 0) flags.push("draws-nothing");
    if (bl.size && !blKinds.includes("blend") && !blKinds.includes("cutout")) flags.push("blend-pass-all-opaque");
    const holes = [...op.keys(), ...bl.keys()].some(l => stats[l].clear > 0 || stats[l].partial > 0);
    if (d.opaque && holes) flags.push("opaque-flag-with-holes");
    if (d.alpha === null && (opKinds.includes("cutout"))) flags.push("undeclared-cutout");
    if (d.alpha === "cutout" && op.size && !opKinds.includes("cutout")) flags.push("declared-cutout-all-opaque");
    if (d.alpha === "blend" && !bl.size && op.size) flags.push("declared-blend-in-opaque-pass");
    rows.push({id: d.id, key: d.key, shape: d.shape, alpha: d.alpha, opaque: d.opaque, passes: `${op.size ? "op" : ""}${op.size && bl.size ? "+" : ""}${bl.size ? "bl" : ""}` || "none",
      op: [...op.keys()].map(l => stats[l].name), bl: [...bl.keys()].map(l => stats[l].name), opKinds, blKinds, flags});
  }
  return rows;
}
