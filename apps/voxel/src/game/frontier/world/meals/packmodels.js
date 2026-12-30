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

const LINEN = "#d8c8a0", STRIPE = "#b8453a", WICKER = "#9a6b3a", WICKER_DARK = "#7a5228", COVER = "#e8e0c8";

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
