/** Wood: quarter-sawn planks with wavy growth rings of color2, fine dark pores along the grain (grain runs along u). */
import {fbm, hexToRgb, mixRgb, paintTile, valueNoise} from "./marble.js";

const PORE_CELLS_ALONG = 6;     // pore streaks per tile along the grain: long and thin
const PORE_CELLS_ACROSS = 320;  // pore streaks per tile across the grain
const WARP_CELLS = 4;           // lattice cells of the slow wobble of the rings

export default {
  name: "wood",
  label: "Wood",
  params: {scale: 1, color2: "#2a170c", rings: 14, wobble: 0.6, pores: 0.35, roughness: 0.45, bump: 1.5, seed: 1},
  /**
   * Near-pure function (allocates canvases). One tile of wood grain.
   *
   * Args:
   *   size (number): canvas side in px
   *   base (string): early-wood (light) colour
   *   params ({color2: late-wood colour, rings: ring lines across the tile, wobble: how much the rings wander,
   *            pores: pore darkness 0..1, roughness: base roughness, bump: pore depth, seed: integer variant})
   *
   * Returns:
   *   {color, roughness, height}: canvases
   *
   * Examples:
   *   >>> // paint({size: 1024, base: "#6b4428", params: {color2: "#2a170c", rings: 14, wobble: 0.6, pores: 0.35, roughness: 0.45, bump: 1.5, seed: 1}}) -> walnut
   */
  paint({size, base, params}) {
    const early = hexToRgb(base), late = hexToRgb(params.color2);
    return paintTile(size, (u, v) => {
      const warp = fbm(u, v, WARP_CELLS, 5, params.seed) - 0.5;
      const ring = 0.5 + 0.5 * Math.sin(2 * Math.PI * (params.rings * v + params.wobble * params.rings * 0.25 * warp));
      const lateWood = Math.pow(ring, 3);
      const pore = Math.pow(valueNoise(u * PORE_CELLS_ALONG, v * PORE_CELLS_ACROSS, PORE_CELLS_ALONG, params.seed + 5, PORE_CELLS_ACROSS), 6);
      const figure = (fbm(u, v, WARP_CELLS * 2, 4, params.seed + 9) - 0.5) * 0.3;  // the slow light and dark of a real board
      const color = mixRgb(early.map(channel => channel * (1 + figure)), late, Math.min(1, lateWood * 0.85 + pore * params.pores));
      return {color: color.map(channel => Math.max(0, Math.min(255, channel))), roughness: params.roughness + pore * 0.3, height: 1 - pore * 0.6 - lateWood * 0.1};
    });
  },
};
