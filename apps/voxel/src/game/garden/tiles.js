/**
 * Tile art of the garden blocks (16 x 16 each): wrought iron railing (black and white, cutout), wooden lattice with and without ivy (cutout), a clipped
 * hedge, flower beds in four colours, garden stone, the birdbath's water, and the iron and glass of a lamp post. `gardenTileRecipes()` plugs into
 * textures/recipes.js; `GARDEN_CUTOUT` joins the cutout set in textures.js (every pixel of those is alpha 0 or 255).
 */
import {N, noise, tones} from "../textures/core.js";
import {BED_COLOURS} from "./palette.js";

/** Cutout tiles. */
export const GARDEN_CUTOUT = new Set(["iron_fence_black", "iron_fence_white", "trellis_wood", "trellis_ivy"]);

/** Base colours (r, g, b). */
const IRON_BLACK = [38, 38, 46], IRON_WHITE = [232, 232, 238], WOOD = [168, 128, 76], IVY = [64, 132, 58], HEDGE = [46, 104, 52], STONE = [196, 194, 186], WATER = [70, 132, 204];
const LAMP_IRON = [44, 46, 54], LAMP_GLASS = [255, 214, 120];
/** Tone ramp shared by the painters: darkest, shadow, base, light. */
const FOUR = [-0.5, -0.22, 0, 0.26];
/** Spacing of the railing's bars in pixels (a divisor of the tile, so the bars repeat evenly across blocks), the first rows of its two rails, and the rows of a bar's spear tip. */
const BAR_GAP = 4, RAIL_ROWS = [4, 11], TIP_ROWS = 2;
/** Spacing of the lattice's diagonal strips in pixels. */
const LATTICE_GAP = 4;
/** Flowers painted on one bed tile. */
const BLOOMS_PER_TILE = 22;

/** Command. Railing: upright bars with spear tips between two rails, clear between them (a cutout). */
function railing(base) {
  return t => {
    const sh = tones(base, FOUR);
    t.each((x, y) => {
      const bar = x % BAR_GAP === 1, beside = x % BAR_GAP === 0 || x % BAR_GAP === 2;
      if (y === 0) return bar ? sh[3] : null;
      if (y === TIP_ROWS - 1) return bar || beside ? sh[3] : null; // the spear head is one pixel wider each side
      const rail = RAIL_ROWS.findIndex(r => y === r || y === r + 1);
      if (rail >= 0) return sh[y === RAIL_ROWS[rail] ? 3 : 1];
      return bar ? sh[x % 8 === 1 ? 2 : 1] : null;
    });
  };
}

/** Command. Lattice: two sets of crossing diagonal strips with a frame round the tile (a cutout). */
function lattice(withIvy) {
  return (t, c, r) => {
    const wood = tones(WOOD, FOUR), leaf = tones(IVY, FOUR), g = noise(r, 8);
    t.each((x, y) => {
      const frame = x === 0 || x === N - 1 || y === 0 || y === N - 1;
      const strip = (x + y) % LATTICE_GAP === 0 || (x - y + N) % LATTICE_GAP === 0;
      if (withIvy && (strip || frame) && g[y * N + x] > 0.5) return leaf[g[y * N + x] > 0.8 ? 3 : 2];
      if (withIvy && g[y * N + x] > 0.72 && !strip) return leaf[1];
      return frame || strip ? wood[(x + y) % 3 ? 2 : 3] : null;
    });
  };
}

/** Command. Hedge: dense clipped leaves in dark and light clumps, with no gaps. */
function hedge(t, c, r) {
  const sh = tones(HEDGE, FOUR), g = noise(r, 8), f = noise(r, 4);
  t.each((x, y) => { const v = g[y * N + x] * 0.7 + f[y * N + x] * 0.5; return sh[v > 0.78 ? 3 : v > 0.5 ? 2 : v > 0.3 ? 1 : 0]; });
}

/** Command. Flower bed: green leaves under a scatter of blooms of the bed's colours. */
function bed(colours) {
  return (t, c, r) => {
    const leaf = tones(IVY, FOUR), g = noise(r, 8);
    t.each((x, y) => leaf[g[y * N + x] > 0.7 ? 3 : g[y * N + x] > 0.4 ? 2 : 1]);
    for (let k = 0; k < BLOOMS_PER_TILE; k++) {
      const x = Math.floor(r() * N), y = Math.floor(r() * N), bloom = colours[Math.floor(r() * colours.length)], lit = tones(bloom, FOUR);
      t.set(x, y, lit[3]); t.set(x + 1, y, lit[2]); t.set(x, y + 1, lit[1]);
    }
  };
}

/** Command. Garden stone: pale stone with fine speckle and a slightly lighter top edge. */
function gardenStone(t, c, r) {
  const sh = tones(STONE, FOUR, 0.6), g = noise(r, 8), f = noise(r, 16);
  t.each((x, y) => sh[y === 0 ? 3 : f[y * N + x] > 0.88 ? 1 : g[y * N + x] > 0.62 ? 3 : 2]);
}

/** Command. Birdbath water: still blue with a few paler ripples. */
function birdbathWater(t, c, r) {
  const sh = tones(WATER, FOUR, 0.6), g = noise(r, 4);
  t.each((x, y) => sh[(x + 2 * y) % 7 === 0 && g[y * N + x] > 0.4 ? 3 : g[y * N + x] > 0.55 ? 2 : 1]);
}

/** Command. Lamp iron: black iron with a faint sheen down the left. */
function lampIron(t, c, r) {
  const sh = tones(LAMP_IRON, FOUR, 0.8), g = noise(r, 8);
  t.each((x, y) => sh[x === 1 ? 3 : x === N - 2 ? 0 : g[y * N + x] > 0.8 ? 1 : 2]);
}

/** Command. Lamp glass: warm pane with a dark frame cross. */
function lampGlass(t, c, r) {
  const sh = tones(LAMP_GLASS, [-0.45, -0.1, 0, 0.18]), g = noise(r, 4);
  t.each((x, y) => (x === 0 || x === N - 1 || x === N / 2 || y === 0 || y === N - 1 ? sh[0] : sh[g[y * N + x] > 0.6 ? 3 : 2]));
}

/** Query. Tile name to painter for the garden's tiles. */
export function gardenTileRecipes() {
  return {
    iron_fence_black: railing(IRON_BLACK), iron_fence_white: railing(IRON_WHITE), trellis_wood: lattice(false), trellis_ivy: lattice(true), hedge_leaf: hedge,
    ...Object.fromEntries(Object.entries(BED_COLOURS).map(([name, colours]) => [`bed_${name}`, bed(colours)])),
    garden_stone: gardenStone, birdbath_water: birdbathWater, lamp_post_iron: lampIron, lamp_post_glass: lampGlass,
  };
}
