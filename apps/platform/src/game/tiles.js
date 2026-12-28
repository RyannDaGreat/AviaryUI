/* Tile definitions. A level layer is a grid of one-character codes (so level files and demo levels read as ASCII art).
   The main layer collides; back and front layers are decoration (back is drawn behind entities, front over them).
   SEMANTIC BINDING: tile-codes (art.js drawTile, engine.js collision, demos/*.js ASCII maps) */

export const EMPTY = ".";

/**
 * Every tile code. solid: "solid" blocks on all sides, "oneway" only from above, "none" passes.
 * Flags: auto (autotiled from same-code neighbours), ice, breakable (big player from below), bump (what hitting it from
 * below gives), crumble (falls apart after being stood on), hazard (hurts), coin (collected on touch).
 */
export const TILES = [
  {code: "#", name: "ground", label: "Ground", solid: "solid", auto: true, group: "Terrain"},
  {code: "S", name: "stone", label: "Stone block", solid: "solid", group: "Terrain"},
  {code: "I", name: "ice", label: "Ice", solid: "solid", ice: true, auto: true, group: "Terrain"},
  {code: "=", name: "ledge", label: "One-way ledge", solid: "oneway", group: "Terrain"},
  {code: "B", name: "brick", label: "Brick", solid: "solid", breakable: true, group: "Blocks"},
  {code: "?", name: "coinblock", label: "Coin block", solid: "solid", bump: "coin", group: "Blocks"},
  {code: "!", name: "powerblock", label: "Power block", solid: "solid", bump: "power", group: "Blocks"},
  {code: "U", name: "used", label: "Used block", solid: "solid", group: "Blocks"},
  {code: "X", name: "crumble", label: "Crumble block", solid: "solid", crumble: true, group: "Blocks"},
  {code: "o", name: "coin", label: "Coin", solid: "none", coin: true, group: "Items"},
  {code: "^", name: "spikes", label: "Spikes", solid: "none", hazard: "up", group: "Hazards"},
  {code: "v", name: "spikesdown", label: "Ceiling spikes", solid: "none", hazard: "down", group: "Hazards"},
  {code: "~", name: "liquid", label: "Deep water", solid: "none", hazard: "liquid", group: "Hazards"},
  // Decoration (back and front layers; harmless anywhere)
  {code: "t", name: "pine", label: "Pine", solid: "none", group: "Decor"},
  {code: "k", name: "shrub", label: "Shrub", solid: "none", group: "Decor"},
  {code: "g", name: "tuft", label: "Tuft", solid: "none", group: "Decor"},
  {code: "r", name: "rock", label: "Rock", solid: "none", group: "Decor"},
  {code: "c", name: "crystal", label: "Crystal", solid: "none", group: "Decor"},
  {code: "f", name: "fence", label: "Fence", solid: "none", group: "Decor"},
  {code: "l", name: "lantern", label: "Lantern", solid: "none", group: "Decor"},
  {code: "a", name: "arrow", label: "Arrow sign", solid: "none", group: "Decor"},
  {code: "i", name: "icicles", label: "Icicles", solid: "none", group: "Decor"},
  {code: "w", name: "wall", label: "Back wall", solid: "none", auto: true, group: "Decor"},
];

export const TILE_BY_CODE = Object.fromEntries(TILES.map(tile => [tile.code, tile]));
export const TILE_GROUPS = [...new Set(TILES.map(tile => tile.group))];

/**
 * Pure function. The definition of a tile code, or null for empty and unknown codes.
 *
 * @param {string} code - One character
 * @returns {object|null}
 *
 * @example tileInfo("#").name // "ground"
 * @example tileInfo(".") // null
 */
export function tileInfo(code) {
  return TILE_BY_CODE[code] ?? null;
}

/**
 * Pure function. How a code collides on the main layer: "solid", "oneway" or "none".
 *
 * @example solidity("B") // "solid"
 * @example solidity("=") // "oneway"
 * @example solidity("o") // "none"
 */
export function solidity(code) {
  return TILE_BY_CODE[code]?.solid ?? "none";
}
