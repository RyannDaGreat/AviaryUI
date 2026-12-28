/**
 * Tile glyphs for the steampunk machine parts: riveted brass and iron plates with one picture that says what the part does.
 * `STEAM_GLYPHS` is looked up by tiles.js for every part view it has no optics glyph for. Painters take (tile, colour, bin).
 */
import {lighten, darken} from "../textures/color.js";

const BRASS = [[70, 48, 24], [122, 86, 40], [176, 128, 58], [214, 170, 82], [244, 216, 128]];
const IRON = [[40, 42, 50], [70, 74, 86], [104, 110, 124], [150, 156, 170]];
const SIZE = 16;
const LAST = SIZE - 1;

/** Pure function. "#rrggbb" -> [r, g, b]. @example hexToRgb("#ff8000") // [255, 128, 0] */
const hexToRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Command. A riveted brass plate in a tone (0..3). */
function brassPlate(t, tone = 1) {
  t.each((x, y) => {
    if (x === 0 || y === 0) return BRASS[Math.min(4, tone + 2)];
    if (x === LAST || y === LAST) return BRASS[Math.max(0, tone - 1)];
    return BRASS[tone];
  });
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { t.set(x, y, BRASS[4]); t.set(x + (x < 8 ? 1 : -1), y + (y < 8 ? 1 : -1), BRASS[0]); }
}

/** Command. A filled disc. */
const disc = (t, cx, cy, r, colour) => t.ellipse(cx, cy, r, r, () => colour);

/** Command. A cogwheel: `teeth` teeth round a hub, drawn with a start angle. */
function cogShape(t, cx, cy, radius, teeth, colour) {
  disc(t, cx, cy, radius, darken(colour, 0.35));
  for (let i = 0; i < teeth; i++) {
    const a = i * Math.PI * 2 / teeth;
    for (let k = radius - 1; k <= radius + 1; k++) t.set(Math.round(cx + Math.cos(a) * k), Math.round(cy + Math.sin(a) * k), colour);
  }
  disc(t, cx, cy, radius - 1.5, colour); disc(t, cx, cy, 2, IRON[0]); disc(t, cx, cy, 1, BRASS[4]);
}

export const STEAM_GLYPHS = {
  shaft(t) {
    brassPlate(t, 1);
    t.rect(1, 6, 14, 4, IRON[1]); t.rect(1, 6, 14, 1, IRON[3]); t.rect(1, 9, 14, 1, IRON[0]);
    for (const x of [3, 8, 12]) t.rect(x, 5, 1, 6, BRASS[3]);
  },
  cog(t) { brassPlate(t, 0); cogShape(t, 8, 8, 4, 8, BRASS[3]); },
  big_cog(t) { brassPlate(t, 0); cogShape(t, 8, 8, 6, 12, BRASS[2]); disc(t, 8, 8, 3.2, BRASS[1]); disc(t, 8, 8, 2, IRON[0]); disc(t, 8, 8, 1, BRASS[4]); },
  gearbox(t) {
    brassPlate(t, 1);
    t.rect(3, 3, 10, 10, IRON[1]); t.rect(3, 3, 10, 1, IRON[3]); t.rect(3, 12, 10, 1, IRON[0]);
    cogShape(t, 6, 6, 2.6, 6, BRASS[3]); cogShape(t, 10, 10, 2.6, 6, BRASS[2]);
  },
  clutch(t, c) {
    brassPlate(t, 1);
    t.rect(1, 6, 5, 4, IRON[1]); t.rect(10, 6, 5, 4, IRON[1]);
    t.rect(6, 4, 4, 8, BRASS[3]); t.rect(6, 4, 1, 8, BRASS[4]); t.rect(9, 4, 1, 8, BRASS[0]);
    t.set(8, 8, lighten(c, 0.6));
  },
  conveyor(t) {
    t.each((x, y) => (y < 3 || y > 12 ? IRON[1] : (x + (y >> 1)) % 4 < 2 ? IRON[0] : IRON[1]));
    t.rect(0, 3, 16, 1, IRON[3]); t.rect(0, 12, 16, 1, IRON[0]);
    for (const x of [2, 8, 14]) t.rect(x, 7, 1, 3, BRASS[3]);
  },
  hopper(t) {
    brassPlate(t, 0);
    for (let y = 3; y < 13; y++) t.rect(3 + (y - 3) / 2 | 0, y, 10 - (y - 3 | 0), 1, y < 5 ? IRON[2] : IRON[1]);
    t.rect(6, 12, 4, 2, IRON[0]); t.rect(3, 3, 10, 1, BRASS[4]);
  },
  saw(t) {
    brassPlate(t, 1);
    disc(t, 8, 8, 5.5, IRON[2]);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; t.set(Math.round(8 + Math.cos(a) * 6.5), Math.round(8 + Math.sin(a) * 6.5), IRON[3]); }
    disc(t, 8, 8, 3.5, IRON[1]); disc(t, 8, 8, 1.4, BRASS[4]);
  },
  millstone(t) {
    brassPlate(t, 0);
    disc(t, 8, 8, 6, [150, 146, 136]); disc(t, 8, 8, 4.6, [186, 180, 168]);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; for (let k = 1; k < 4; k++) t.set(Math.round(8 + Math.cos(a) * k), Math.round(8 + Math.sin(a) * k), [128, 124, 114]); }
    disc(t, 8, 8, 1.2, BRASS[4]);
  },
  mixer(t) {
    brassPlate(t, 1);
    disc(t, 8, 8, 6, BRASS[0]); disc(t, 8, 8, 5, [214, 190, 140]);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5; for (let k = 1; k < 5; k++) t.set(Math.round(8 + Math.cos(a) * k), Math.round(8 + Math.sin(a) * k), IRON[3]); }
    disc(t, 8, 8, 1.4, BRASS[4]);
  },
  press(t) {
    brassPlate(t, 2);
    t.rect(2, 3, 2, 11, IRON[2]); t.rect(12, 3, 2, 11, IRON[2]); t.rect(2, 2, 12, 2, BRASS[3]);
    t.rect(7, 4, 2, 4, IRON[3]); t.rect(4, 8, 8, 2, BRASS[4]); t.rect(4, 12, 8, 2, IRON[1]);
  },
  drive(t) {
    brassPlate(t, 2);
    t.rect(2, 2, 12, 12, IRON[1]); t.rect(2, 2, 12, 1, IRON[3]); t.rect(2, 13, 12, 1, IRON[0]);
    t.rect(7, 3, 2, 8, BRASS[4]); t.rect(4, 10, 8, 2, BRASS[3]); t.rect(5, 4, 6, 1, BRASS[2]); t.rect(5, 6, 6, 1, BRASS[2]); t.rect(5, 8, 6, 1, BRASS[2]);
  },
  oven(t) {
    brassPlate(t, 0);
    t.rect(3, 4, 10, 9, IRON[0]); t.rect(4, 6, 8, 5, [255, 150, 60]); t.rect(5, 7, 6, 3, [255, 214, 120]);
    t.rect(3, 3, 10, 1, BRASS[4]); t.rect(6, 1, 4, 2, IRON[2]);
  },
};

/** Icon painters for the machine items: a sack of grain or flour, a lump of dough, a loaf of bread. */
export const STEAM_ICON_PAINTERS = {
  sack(p, ic) {
    const body = ic.c1, band = ic.c2;
    const c = hexToRgb(body), b = hexToRgb(band);
    p.rect(4, 5, 8, 9, c); p.rect(3, 7, 10, 6, c); p.rect(4, 5, 8, 1, lighten(c, 0.3)); p.rect(3, 12, 10, 1, darken(c, 0.3));
    p.rect(5, 3, 6, 3, darken(c, 0.15)); p.rect(4, 5, 8, 1, b); p.rect(5, 4, 1, 1, lighten(c, 0.4));
  },
  dough(p, ic) {
    const c = hexToRgb(ic.c1);
    p.ellipse(8, 9, 6.4, 4.4, (nd, dx, dy) => nd > 0.75 ? darken(c, 0.25) : dy > 1.5 ? darken(c, 0.12) : dy < -1.5 && dx < 0 ? lighten(c, 0.35) : c);
  },
  loaf(p, ic) {
    const c = hexToRgb(ic.c1);
    p.ellipse(8, 9, 7, 4.6, (nd, dx, dy) => nd > 0.75 ? darken(c, 0.4) : dy > 2 ? darken(c, 0.3) : dy < -1.5 ? lighten(c, 0.3) : c);
    for (const x of [4, 7, 10]) p.line(x, 6, x + 2, 9, darken(c, 0.5));
  },
};
