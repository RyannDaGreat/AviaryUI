/**
 * The pack's models, as boxes in blocks (centre of the base at the origin, y up): a bundle of linen tied at the top (the cloth) and a small woven basket with a linen cover and a handle (the basket), each in
 * three states: closed with food, open with the food showing, and empty (the cloth folded flat, the basket with no cover). The top of a closed pack is the knot or the handle, PACK_GRIP high (packpose.js): where
 * the hand holds it. Colours and sizes invented, not approved by owner.
 *
 * Glossary: state = `full` (closed, food inside), `open` (the food shows on the cloth or in the basket; the food model is added by packfx.js), `empty` (nothing inside, closed or folded);
 * food rest = the height above the base where the food model stands when the pack is open.
 */

/** Pure function. A box record for packfx.js boxGroup: size [w, h, d] and centre `at` in blocks, hex colour. @example b(0.2, 0.1, 0.2, 0, 0.05, 0, "#fff").at // [0, 0.05, 0] */
const b = (w, h, d, x, y, z, hex) => ({size: [w, h, d], at: [x, y, z], hex});

/** Colours picked to stand out against the grass, the ground and the browns and olives of the clothes (a cream bundle read as a cake, a brown basket vanished against a brown coat). Invented, not approved by owner. */
const LINEN = "#3f6fb5", STRIPE = "#f2ecd8", WICKER = "#e0a82e", WICKER_DARK = "#8a5a1e", COVER = "#f2ecd8";

export const PACK_MODELS = {
  cloth: {
    full: [b(0.28, 0.15, 0.24, 0, 0.075, 0, LINEN), b(0.29, 0.03, 0.25, 0, 0.075, 0, STRIPE), b(0.08, 0.09, 0.08, 0, 0.195, 0, LINEN), b(0.1, 0.03, 0.1, 0, 0.255, 0, STRIPE)],
    open: [b(0.52, 0.02, 0.52, 0, 0.01, 0, LINEN), b(0.52, 0.021, 0.07, 0, 0.0105, 0.225, STRIPE), b(0.52, 0.021, 0.07, 0, 0.0105, -0.225, STRIPE)],
    empty: [b(0.22, 0.04, 0.2, 0, 0.02, 0, LINEN), b(0.23, 0.041, 0.04, 0, 0.02, 0, STRIPE)],
    foodRest: 0.02, foodScale: 0.75,
  },
  basket: {
    full: [b(0.32, 0.14, 0.22, 0, 0.07, 0, WICKER), b(0.34, 0.03, 0.24, 0, 0.145, 0, WICKER_DARK), b(0.3, 0.02, 0.2, 0, 0.17, 0, COVER), b(0.3, 0.021, 0.06, 0, 0.17, 0, STRIPE),
      b(0.03, 0.1, 0.03, -0.15, 0.22, 0, WICKER_DARK), b(0.03, 0.1, 0.03, 0.15, 0.22, 0, WICKER_DARK), b(0.33, 0.03, 0.04, 0, 0.265, 0, WICKER_DARK)],
    open: [b(0.32, 0.14, 0.22, 0, 0.07, 0, WICKER), b(0.34, 0.03, 0.24, 0, 0.145, 0, WICKER_DARK), b(0.03, 0.1, 0.03, -0.15, 0.22, 0, WICKER_DARK), b(0.03, 0.1, 0.03, 0.15, 0.22, 0, WICKER_DARK), b(0.33, 0.03, 0.04, 0, 0.265, 0, WICKER_DARK)],
    empty: [b(0.32, 0.14, 0.22, 0, 0.07, 0, WICKER), b(0.34, 0.03, 0.24, 0, 0.145, 0, WICKER_DARK), b(0.03, 0.1, 0.03, -0.15, 0.22, 0, WICKER_DARK), b(0.03, 0.1, 0.03, 0.15, 0.22, 0, WICKER_DARK), b(0.33, 0.03, 0.04, 0, 0.265, 0, WICKER_DARK), b(0.3, 0.02, 0.2, 0, 0.13, 0, "#5a3a1a")],
    foodRest: 0.15, foodScale: 0.5,
  },
};

/** The cloth a pack is eaten on, spread on the ground under the sitter (packfx.js): size [w, h, d] in blocks, wide enough for the sitter and the food. Invented, not approved by owner. */
export const MAT = {size: [0.95, 0.02, 0.95]};
const mat = (body, edge) => [{size: MAT.size, at: [0, MAT.size[1] / 2, 0], hex: body}, {size: [MAT.size[0], MAT.size[1] + 0.001, 0.07], at: [0, MAT.size[1] / 2, MAT.size[2] / 2 - 0.035], hex: edge}, {size: [MAT.size[0], MAT.size[1] + 0.001, 0.07], at: [0, MAT.size[1] / 2, -MAT.size[2] / 2 + 0.035], hex: edge}];
/** The mat of each pack kind: the cloth itself, or the basket's linen cover. Boxes centred on the mat's middle with y from 0 at the ground. */
export const MAT_MODELS = {cloth: mat(LINEN, STRIPE), basket: mat(COVER, STRIPE)};
