/**
 * Item icons of the Backrooms guide items (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind. Drawn inside columns and rows 1 to 14
 * so icons.js has room for its outline.
 */
import {hex, lighten, darken} from "../../textures/color.js";

/** Command. Wanderer's Notebook: a worn cloth cover with a dark spine and an elastic band, pages showing at the edge. c1 is the cover, c2 the page edge. */
function notebook(p, ic) {
  const cover = hex(ic.c1), pages = hex(ic.c2);
  p.rect(3, 2, 10, 12, cover); p.rect(3, 2, 10, 1, lighten(cover, 0.3)); p.rect(3, 13, 10, 1, darken(cover, 0.35));
  p.rect(3, 2, 2, 12, darken(cover, 0.3));                                          // the spine
  p.rect(13, 3, 1, 10, pages); p.rect(13, 4, 1, 1, darken(pages, 0.25));            // the pages at the edge
  p.rect(10, 2, 1, 12, darken(cover, 0.5));                                         // the elastic band
  p.rect(6, 4, 3, 4, lighten(cover, 0.45)); p.rect(7, 5, 1, 2, darken(cover, 0.2)); // a label with a scrawl
  p.set(6, 9, lighten(cover, 0.2)); p.set(8, 10, lighten(cover, 0.2));              // worn spots
}

/** Command. Survey Reel: a small film reel, a dark rim with three round holes round a brass hub. c1 is the rim, c2 the hub. */
function reel(p, ic) {
  const rim = hex(ic.c1), hub = hex(ic.c2);
  p.rect(3, 3, 10, 10, rim); p.rect(4, 2, 8, 12, rim); p.rect(2, 4, 12, 8, rim);
  for (const [x, y] of [[5, 5], [9, 5], [7, 9]]) p.rect(x, y, 2, 2, darken(rim, 0.6));
  p.rect(7, 7, 2, 2, hub); p.set(7, 7, lighten(hub, 0.4));
  p.rect(4, 3, 8, 1, lighten(rim, 0.3));
}

/** Command. Surveyor's Medal: a brass disc on a ribbon. c1 is the brass, c2 the ribbon. */
function medal(p, ic) {
  const brass = hex(ic.c1), ribbon = hex(ic.c2);
  p.rect(6, 1, 4, 5, ribbon); p.rect(7, 1, 1, 5, lighten(ribbon, 0.3));
  p.rect(5, 6, 6, 7, brass); p.rect(4, 7, 8, 5, brass); p.rect(6, 5, 4, 1, darken(brass, 0.3));
  p.rect(7, 8, 2, 2, darken(brass, 0.35)); p.rect(5, 7, 1, 3, lighten(brass, 0.4));
}

/** Command. Amber Water: a glass bottle with a cork, half full of amber water. c1 is the water. */
function amberWater(p, ic) {
  const water = hex(ic.c1), glass = [200, 224, 230];
  p.rect(5, 6, 6, 8, glass); p.rect(6, 4, 4, 2, glass); p.rect(6, 2, 4, 2, [150, 110, 70]);
  p.rect(6, 8, 4, 5, water); p.rect(6, 8, 4, 1, lighten(water, 0.35)); p.rect(9, 9, 1, 3, darken(water, 0.25));
  p.rect(5, 6, 1, 6, lighten(glass, 0.3));
}

export const GUIDE_ICON_PAINTERS = {wanderers_notebook: notebook, survey_reel: reel, survey_medal: medal, amber_water: amberWater};
