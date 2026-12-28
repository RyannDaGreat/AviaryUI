/** Leather: pebbled full-grain hide, raised pebbles of the material colour with darker creases of color2 between them. */
import {fbm, hash2, hexToRgb, mixRgb, paintTile} from "./marble.js";

const MOTTLE_CELLS = 6;   // lattice cells of the slow colour variation across a tile

/**
 * Pure function. Tileable cellular (Worley) noise: distances to the nearest and second nearest random cell points.
 *
 * Args:
 *   u, v (number): 0..1 in the tile
 *   cells (number): integer cells across the tile
 *   seed (number): integer
 *
 * Returns:
 *   [f1, f2]: distances in cell units
 *
 * Examples:
 *   >>> // cellular(0.5, 0.5, 8, 1) -> [0.21, 0.63] (about; f1 <= f2)
 */
export function cellular(u, v, cells, seed) {
  const x = u * cells, y = v * cells, cx = Math.floor(x), cy = Math.floor(y);
  let f1 = Infinity, f2 = Infinity;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const ix = cx + dx, iy = cy + dy, wx = ((ix % cells) + cells) % cells, wy = ((iy % cells) + cells) % cells;
      const px = ix + hash2(wx, wy, seed), py = iy + hash2(wx, wy, seed + 1);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
  }
  return [f1, f2];
}

export default {
  name: "leather",
  label: "Leather",
  params: {scale: 2, color2: "#2a160c", pebbles: 44, crease: 0.12, roughness: 0.5, bump: 3, seed: 1},
  /**
   * Near-pure function (allocates canvases). One tile of pebbled leather.
   *
   * Args:
   *   size (number): canvas side in px
   *   base (string): leather colour
   *   params ({color2: crease colour, pebbles: grain cells across the tile, crease: crease width in cells,
   *            roughness: pebble roughness, bump: grain depth, seed: integer variant})
   *
   * Returns:
   *   {color, roughness, height}: canvases
   *
   * Examples:
   *   >>> // paint({size: 1024, base: "#6a3a1e", params: {color2: "#2a160c", pebbles: 44, crease: 0.12, roughness: 0.5, bump: 3, seed: 1}}) -> brown calf grain
   */
  paint({size, base, params}) {
    const hide = hexToRgb(base), dark = hexToRgb(params.color2);
    return paintTile(size, (u, v) => {
      const [f1, f2] = cellular(u, v, params.pebbles, params.seed);
      const edge = Math.min(1, (f2 - f1) / params.crease);   // 0 in a crease, 1 on a pebble
      const dome = 1 - f1 * 0.6;                             // pebbles are rounded on top
      const mottle = (fbm(u, v, MOTTLE_CELLS, 4, params.seed + 4) - 0.5) * 0.5;
      const color = mixRgb(hide.map(channel => channel * (1 + mottle)), dark, (1 - edge) * 0.55);
      return {color: color.map(channel => Math.max(0, Math.min(255, channel))), roughness: params.roughness + (1 - edge) * 0.25, height: edge * 0.7 + dome * 0.3};
    });
  },
};
