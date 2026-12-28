/**
 * Tile art of the meteor storms: 16 x 16 painters in the style of textures/ (`meteorTileRecipes()` plugs into textures/recipes.js; painters receive (tile, baseColour, rng)).
 * The Asteroid Chunk: dark violet-grey rock with veins of glowing orange metal. Square shapes only.
 */
import {lighten, darken, shade} from "../textures/color.js";

const ROCK = [74, 66, 90], VEIN = [255, 154, 74], VEIN_HOT = [255, 214, 140];
/** Clumps of a darker and a lighter shade on the rock: the share of pixels that are darker (below) and lighter (above). */
const DARK_BELOW = 0.2, LIGHT_ABOVE = 0.85;
/** Veins drawn on the tile. */
const VEINS = 4;

const painters = {
  mt_asteroid: (t, c, r) => {
    const d = shade(ROCK, -0.22), l = shade(ROCK, 0.2);
    t.each(() => { const v = r(); return v < DARK_BELOW ? d : v > LIGHT_ABOVE ? l : ROCK; });
    for (let k = 0; k < VEINS; k++) {
      const x = (r() * 11) | 0, y = (r() * 13) | 0;
      t.rect(x, y, 4, 1, VEIN); t.rect(x + 3, y + 1, 2, 1, VEIN); t.set(x + 1, y, VEIN_HOT); t.rect(x, y + 1, 2, 1, darken(VEIN, 0.4));
    }
    for (let i = 0; i < 16; i++) { t.set(i, 0, lighten(ROCK, 0.12)); t.set(i, 15, darken(ROCK, 0.3)); }
  },
};

/** Pure function (builds painters). Every tile painter of the meteor storms. @example Object.keys(meteorTileRecipes()) // ["mt_asteroid"] */
export const meteorTileRecipes = () => ({...painters});
