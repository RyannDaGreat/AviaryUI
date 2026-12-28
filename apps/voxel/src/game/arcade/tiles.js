/**
 * Tile art of the arcade cabinets (16 x 16 each), plugged into textures/recipes.js by `cabinetTileRecipes()`. A box of a block model shows the part of the
 * tile that lies under it, and row 0 is the top of the block, so the front is painted as the whole face of the cell: the marquee and the screen over the
 * control deck (rows 0 to 9, the screen housing and the deck's edge) and the coin door under it (rows 10 to 15). The lit screen is the bright part of the
 * tile, so it glows (shaders/chunk.js EMIT_MASK_FROM..TO); everything else is kept darker.
 */
import {N, noise, tones} from "../textures/core.js";
import {CABINETS} from "./cabinets.js";

/** Tone ramp: darkest, shadow, base, light, highlight. */
const FIVE = [-0.5, -0.22, 0, 0.22, 0.45];
/** Fixed colours: the dark bezel round a screen, the coin door, the buttons of the deck. */
const BEZEL = [18, 18, 24], DOOR = [28, 28, 34], BUTTONS = [[210, 60, 56], [230, 200, 70], [70, 130, 220]];
/** Rows of the front tile (row 0 is the top). */
const MARQUEE_ROWS = 2, SCREEN_FIRST = 3, SCREEN_LAST = 6, HOUSING_LAST = 7, DECK_FIRST = 8, DOOR_FIRST = 11, DOOR_LAST = 14;
/** Columns of the screen and of the housing the front box shows (the box spans 2 to 13). */
const SCREEN_LEFT = 3, SCREEN_RIGHT = 12, HOUSING_LEFT = 2, HOUSING_RIGHT = 13;
/** Share of a screen's texels that are dark picture parts, and how bright the odd (scan) rows are. */
const PICTURE_SHARE = 0.22, SCAN_DIM = 0.82;

/** Pure function. A colour scaled by a factor. @example scale([100, 200, 50], 0.5) // [50, 100, 25] */
const scale = (c, k) => c.map(v => Math.round(v * k));

/** Command. A plate of one colour with fine grain, the base of the painted faces. */
function plate(t, r, colour, amp = 0.3) {
  const sh = tones(colour, FIVE, amp), g = noise(r, 8);
  t.each((x, y) => sh[Math.min(4, 1 + Math.floor(g[y * N + x] * 2.4))]);
}

/** Command. The front of a cabinet: marquee, a lit screen with a few dark shapes in it, the deck's edge and a coin door with two slots. */
function front(cabinet) {
  return (t, c, r) => {
    const sh = tones(cabinet.body, FIVE, 0.6);
    plate(t, r, cabinet.body);
    for (let y = 0; y <= HOUSING_LAST; y++) for (let x = HOUSING_LEFT; x <= HOUSING_RIGHT; x++) t.set(x, y, BEZEL);
    for (let y = 0; y < MARQUEE_ROWS; y++) for (let x = HOUSING_LEFT + 1; x < HOUSING_RIGHT; x++) t.set(x, y, y ? scale(cabinet.screen, 0.7) : cabinet.screen);
    for (let y = SCREEN_FIRST; y <= SCREEN_LAST; y++) for (let x = SCREEN_LEFT; x <= SCREEN_RIGHT; x++) {
      const dark = r() < PICTURE_SHARE, scan = (y + 1) % 2 ? SCAN_DIM : 1;
      t.set(x, y, dark ? scale(cabinet.screen, 0.25) : scale(cabinet.screen, scan));
    }
    for (let x = 0; x < N; x++) { t.set(x, DECK_FIRST, sh[3]); t.set(x, DECK_FIRST + 1, sh[1]); }
    for (let y = DOOR_FIRST; y <= DOOR_LAST; y++) for (let x = 4; x <= 11; x++) t.set(x, y, DOOR);
    for (const x of [5, 10]) t.rect(x, DOOR_FIRST + 1, 1, 2, scale(cabinet.screen, 0.55));
    t.rect(7, DOOR_LAST - 1, 2, 1, sh[3]);
  };
}

/** Command. The side of a cabinet: its body colour, a lighter edge along the top and a thin line of the screen colour under it. */
function side(cabinet) {
  return (t, c, r) => {
    const sh = tones(cabinet.body, FIVE, 0.6);
    plate(t, r, cabinet.body);
    for (let x = 0; x < N; x++) { t.set(x, 0, sh[3]); t.set(x, 5, scale(cabinet.screen, 0.6)); t.set(x, N - 1, sh[0]); }
  };
}

/** Command. The deck and the top: dark plates with a ring of buttons that reads the same turned any way (the model's top tile does not turn with it). */
function deck(t, c, r) {
  plate(t, r, [40, 40, 48], 0.25);
  const rim = tones([40, 40, 48], FIVE);
  for (let i = 0; i < N; i++) for (const [x, y] of [[i, 0], [i, N - 1], [0, i], [N - 1, i]]) t.set(x, y, rim[3]);
  t.ellipse(8, 8, 2.2, 2.2, nd => nd > 0.5 ? [150, 150, 158] : [214, 70, 60]);
  [[4, 4], [11, 4], [4, 11], [11, 11]].forEach(([x, y], i) => t.ellipse(x, y, 1.6, 1.6, nd => nd > 0.6 ? scale(BUTTONS[i % BUTTONS.length], 0.6) : BUTTONS[i % BUTTONS.length]));
}

/** Command. The roof of the screen housing: a dark plate. */
function roof(t, c, r) { plate(t, r, [30, 30, 38], 0.2); }

/** Pure function. The tile names of one cabinet: `front` and `side`. @example tileNames("pinball") // {front: "cab_front_pinball", side: "cab_side_pinball"} */
export const tileNames = id => ({front: `cab_front_${id}`, side: `cab_side_${id}`});
/** The shared tiles of every cabinet. */
export const DECK_TILE = "cab_deck", ROOF_TILE = "cab_roof";

/** Query. Painters of the cabinet tiles, for textures/recipes.js. @returns {Record<string, Function>} tile name to painter (tile, colour, rng) */
export function cabinetTileRecipes() {
  const recipes = {[DECK_TILE]: deck, [ROOF_TILE]: roof};
  for (const cabinet of CABINETS) {
    const names = tileNames(cabinet.id);
    recipes[names.front] = front(cabinet); recipes[names.side] = side(cabinet);
  }
  return recipes;
}

