/**
 * The 16 x 16 icons of the directional lights (icons.js spreads FLASHLIGHT_ICON_PAINTERS into its painter table). Original pixel art, drawn here:
 * a brass torch with a pale lens, a violet mushroom lamp, a brass ring around a gold lens, a caged magma core, a box lamp with a prism.
 * Each painter gets `ic = {c1, c2}` from the item's icon hint (items.js): c1 the body colour, c2 the glow colour.
 */
import {hex, lighten, darken} from "../textures.js";

const STEEL = [150, 156, 170], WHITE = [255, 255, 255];

/**
 * Command. Paints a diagonal shape: `shape(along, across)` gets the position along the line from the bottom left corner to the top right (0 to about 22) and across it
 * (positive toward the top left), in pixels, and returns a colour or null. The beam lights are held like a wand (hand.js: grip bottom left), so they are drawn this way.
 * @param {object} p - Pixmap @param {(along: number, across: number) => number[]|null} shape
 */
function diagonal(p, shape) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const ax = x + 0.5, ay = 15.5 - y, c = shape((ax + ay) * Math.SQRT1_2, (ay - ax) * Math.SQRT1_2);
    if (c) p.set(x, y, c);
  }
}

/** Command. Miner's Flashlight: a brass tube with grip rings, a red switch, a wider steel head, a pale lens, rays; pointing to the top right. */
function minerFlashlight(p, ic) {
  const body = hex(ic.c1), glow = hex(ic.c2);
  diagonal(p, (a, b) => {
    const w = Math.abs(b);
    if (a >= 2.5 && a < 10.5 && w <= 1.5) return (a > 4.2 && a < 5.1) || (a > 7.1 && a < 8) ? darken(body, 0.35) : b > 0.5 ? lighten(body, 0.4) : b < -0.8 ? darken(body, 0.3) : body;
    if (a >= 5.8 && a < 7 && b > 1.5 && b <= 2.3) return [196, 60, 52];
    if (a >= 10.5 && a < 13.6 && w <= 2.8) return w > 2.1 ? (b > 0 ? lighten(STEEL, 0.4) : darken(STEEL, 0.3)) : STEEL;
    if (a >= 13.6 && a < 14.8 && w <= 2.3) return w < 1 ? WHITE : glow;
    if (a >= 15.5 && a < 20 && (w < 0.7 || (w > 1.8 && w < 2.5 && a < 18))) return lighten(glow, 0.5);
    return null;
  });
}

/** Command. Mushroom Lamp: a violet cap with pale spots on a glass stem, a copper foot, spores drifting up. */
function mushroomLamp(p, ic) {
  const cap = hex(ic.c1), glow = hex(ic.c2);
  p.ellipse(8, 6, 6.5, 4, (nd, dx, dy) => dy > 1.5 ? null : nd > 0.8 ? darken(cap, 0.3) : dy < -1 ? lighten(cap, 0.3) : cap);
  for (const [x, y] of [[5, 5], [9, 4], [11, 6], [7, 7]]) p.rect(x, y, 2, 1, lighten(glow, 0.55));         // spots
  p.rect(6, 9, 4, 4, glow); p.rect(6, 9, 1, 4, lighten(glow, 0.5)); p.rect(9, 9, 1, 4, darken(glow, 0.3));   // glass stem
  p.rect(5, 13, 6, 2, [196, 128, 82]); p.rect(5, 13, 6, 1, [236, 176, 120]);                                // foot
  for (const [x, y] of [[2, 3], [13, 2], [3, 9], [13, 10]]) p.set(x, y, lighten(glow, 0.3));                // spores
}

/** Command. Sun Lens: a round gold lens in a brass ring on a short handle, with a glint. */
function sunLens(p, ic) {
  const ring = hex(ic.c1), gold = hex(ic.c2);
  p.rect(2, 12, 4, 2, darken(ring, 0.3)); p.rect(3, 11, 3, 1, ring); p.set(2, 13, lighten(ring, 0.2));        // handle
  p.ellipse(9, 7, 6, 6, (nd, dx, dy) => nd > 0.78 ? (dx + dy < 0 ? lighten(ring, 0.4) : darken(ring, 0.3)) : lighten(gold, 0.15 - nd * 0.35));
  p.rect(6, 4, 3, 1, WHITE); p.set(6, 5, WHITE); p.set(5, 5, lighten(gold, 0.6));                            // glint
  for (const [x, y] of [[15, 1], [14, 0], [15, 7], [1, 1]]) p.set(x, y, lighten(gold, 0.45));                // sun sparks
}

/** Command. Magma Lantern: an iron cage round a core of glowing magma, a ring to carry it. */
function magmaLantern(p, ic) {
  const glow = hex(ic.c1), iron = hex(ic.c2);
  p.ellipse(8, 3, 3, 2.5, nd => nd > 0.5 ? STEEL : null);                                                    // ring
  p.rect(4, 5, 8, 2, lighten(iron, 0.15)); p.rect(4, 5, 8, 1, lighten(iron, 0.4));                           // lid
  p.rect(4, 7, 8, 6, darken(glow, 0.45));                                                                    // core
  for (const [x, y, c] of [[5, 8, 0.3], [8, 7, 0.55], [10, 9, 0.2], [6, 10, 0.5], [9, 11, 0.35], [5, 12, 0.1]]) p.rect(x, y, 2, 2, lighten(glow, c));
  p.set(8, 7, [255, 236, 170]); p.set(9, 7, [255, 236, 170]); p.set(6, 10, [255, 236, 170]);                 // hot spots
  for (const x of [4, 7, 11]) p.rect(x, 7, 1, 6, iron);                                                      // bars
  p.rect(3, 13, 10, 2, darken(iron, 0.1)); p.rect(3, 13, 10, 1, lighten(iron, 0.15));                        // base
}

/** Command. Prism Spotlight: a dark box lamp on a stand, a lens ring, a glass prism and a fan of colours; pointing to the top right. */
function prismSpotlight(p, ic) {
  const body = hex(ic.c1), glass = hex(ic.c2);
  diagonal(p, (a, b) => {
    const w = Math.abs(b);
    if (a >= 2 && a < 9 && w <= 3.2) return w > 2.4 ? (b > 0 ? lighten(body, 0.4) : darken(body, 0.4)) : a < 3.2 ? lighten(body, 0.2) : (a > 4 && a < 5.5 && w < 1) ? [250, 210, 120] : body;
    if (a >= 9 && a < 10.6 && w <= 3.6) return w > 2.8 ? lighten(STEEL, 0.3) : STEEL;
    if (a >= 10.6 && a < 11.4 && w <= 2.6) return glass;
    if (a >= 11.4 && a < 15 && w <= (15 - a) * 0.75) return lighten(glass, 0.55 - (a - 11.4) * 0.1);
    if (a >= 15.6 && a < 20 && w <= 3.2) return [[255, 120, 120], [255, 220, 120], [120, 255, 160], [130, 160, 255]][Math.min(3, Math.floor((b + 3.2) / 1.6))];
    return null;
  });
}

export const FLASHLIGHT_ICON_PAINTERS = {miner_flashlight: minerFlashlight, mushroom_lamp: mushroomLamp, sun_lens: sunLens, magma_lantern: magmaLantern, prism_spotlight: prismSpotlight};
