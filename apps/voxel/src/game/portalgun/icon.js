/**
 * The Portal Gun's 16 x 16 icon (icons.js spreads PORTALGUN_ICON_PAINTERS into its painter table): the gun from the side, muzzle to
 * the right, a pale body with a dark grip, the core glowing half red and half blue, three talons around a glowing emitter.
 */
import {hex, lighten, darken} from "../textures.js";

const SHELL = [222, 218, 206], SHELL_LO = [170, 166, 156], DARK = [38, 40, 46], METAL = [118, 126, 138];

/**
 * Command. Paints the Portal Gun icon.
 * @param {object} p - Pixmap (textures.js): rect(x, y, w, h, rgb), set(x, y, rgb)
 * @param {{c1: string, c2: string}} ic - the two portal colours
 */
function portalGun(p, ic) {
  const red = hex(ic.c1), blue = hex(ic.c2);
  p.rect(2, 10, 3, 4, DARK); p.rect(2, 10, 1, 4, lighten(DARK, 0.3));      // grip
  p.rect(1, 5, 9, 5, SHELL); p.rect(1, 5, 9, 1, [250, 248, 240]); p.rect(1, 9, 9, 1, SHELL_LO); // body
  p.rect(2, 4, 6, 1, DARK);                                                // spine
  p.rect(3, 6, 2, 3, red); p.rect(5, 6, 2, 3, blue);                       // core window
  p.set(3, 6, lighten(red, 0.5)); p.set(5, 6, lighten(blue, 0.5));
  p.rect(10, 4, 2, 7, DARK);                                               // collar
  p.rect(12, 6, 2, 3, METAL);                                              // neck
  p.rect(14, 6, 1, 3, [255, 255, 255]);                                    // emitter
  p.rect(12, 3, 3, 1, SHELL); p.set(15, 4, lighten(blue, 0.3));            // top talon
  p.rect(12, 11, 3, 1, SHELL); p.set(15, 10, lighten(red, 0.3));           // bottom talon
  p.set(8, 7, darken(SHELL, 0.25)); p.set(8, 8, darken(SHELL, 0.25));
}

export const PORTALGUN_ICON_PAINTERS = {portal_gun: portalGun};
