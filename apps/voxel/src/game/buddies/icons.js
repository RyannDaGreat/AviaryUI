/**
 * Item icon of the Buddyballs (16 x 16 pixel art): a ribbed seed pod in the shell colour that narrows to a tip below, a wide cap on top in the
 * cap colour, and a stem; a full ball's stem is lit. Plugs into icons.js as the painter of icon kind `buddyball`; the gym badges (icon kind
 * `badge`) are an eight-pointed medal in the gym's colours.
 */
import {hex, lighten, darken} from "../textures/color.js";

/** Rows of the cap (y 3..5) and of the pod (y 6..14): [first x, width] per row. */
const CAP_ROWS = [[5, 6], [3, 10], [2, 12]], POD_ROWS = [[3, 10], [2, 12], [2, 12], [2, 12], [3, 10], [3, 10], [4, 8], [5, 6], [7, 2]];
/** First row of the cap and of the pod, the columns of the ribs, the stem. */
const CAP_Y = 3, POD_Y = 6, RIBS = [5, 10], STEM = {x: 7, y: 1, w: 2, h: 2};
const STEM_BROWN = [106, 74, 42], GLOW = [255, 226, 122];

/** Command. Paints one ball. */
function buddyball(p, ic) {
  const shell = hex(ic.c1), cap = hex(ic.c2);
  POD_ROWS.forEach(([x0, w], i) => {
    const y = POD_Y + i;
    p.rect(x0, y, w, 1, shell);
    for (const x of RIBS) if (x > x0 && x < x0 + w - 1) p.set(x, y, darken(shell, 0.28));
    p.set(x0, y, darken(shell, 0.3)); p.set(x0 + w - 1, y, darken(shell, 0.4)); // rim shade
  });
  p.rect(3, 7, 2, 2, lighten(shell, 0.4)); // shine
  CAP_ROWS.forEach(([x0, w], i) => {
    const y = CAP_Y + i;
    p.rect(x0, y, w, 1, i === 0 ? lighten(cap, 0.2) : cap);
    p.set(x0, y, darken(cap, 0.3)); p.set(x0 + w - 1, y, darken(cap, 0.4));
  });
  p.rect(STEM.x, STEM.y, STEM.w, STEM.h, ic.full ? GLOW : STEM_BROWN);
}

/** The badge: rows of the eight-pointed medal (y 1..14) as [first x, width], and its middle stone. */
const BADGE_ROWS = [[7, 2], [6, 4], [3, 10], [2, 12], [3, 10], [3, 10], [1, 14], [1, 14], [3, 10], [3, 10], [2, 12], [3, 10], [6, 4], [7, 2]];
const BADGE_TOP = 1, STONE = {x: 6, y: 6, w: 4, h: 4};

/** Command. Paints a gym badge: the medal in the first colour, rimmed darker, with a stone of the second colour. */
function badge(p, ic) {
  const face = hex(ic.c1), stone = hex(ic.c2);
  BADGE_ROWS.forEach(([x0, w], i) => {
    const y = BADGE_TOP + i;
    p.rect(x0, y, w, 1, y < 8 ? lighten(face, 0.15) : face);
    p.set(x0, y, darken(face, 0.35)); p.set(x0 + w - 1, y, darken(face, 0.45));
  });
  p.rect(STONE.x, STONE.y, STONE.w, STONE.h, darken(stone, 0.2));
  p.rect(STONE.x + 1, STONE.y + 1, STONE.w - 2, STONE.h - 2, stone);
}

/** Painters by icon kind, merged into icons.js PAINTERS. */
export const BUDDY_ICON_PAINTERS = {buddyball, badge};
