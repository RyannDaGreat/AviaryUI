/**
 * Tile painters of the furniture blocks. Same rules as the rest of the texture set (textures.js, textures/families.js):
 * calm fills from one base colour, OKLab ramps, light from the top left, nothing painted as a shadow, every tile 16 x 16 and
 * wrapping, cutouts exactly 0 or 255 alpha. A painter is `(tile, colour, rng, name) => void`; the colour is the tile's base colour.
 *
 * A tile that sits on a thin or small box is seen through a window: the box shows the part of the tile that lies at the same
 * place in the block (textures are anchored to the world grid). So a picture frame that covers x 1..15 and y 2..14 of its block is
 * painted in that rectangle of the tile.
 */
import {N, OCT_FINE, clamp, fbm, grain, noise, rankLevels, ri, shade, tones, BANDS_ROCK, specks} from "../textures/core.js";
import {hex, lighten, mix} from "../textures/color.js";
import {planks, plaster} from "../textures/wood.js";

/** Pure function. Colour from a "#rrggbb" string. @example col("#ff0000") // [255, 0, 0] */
export const col = hex;

/** Command. Fills a rectangle given by corners (inclusive). */
const box = (t, x0, y0, x1, y1, c) => t.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, c);
/** Command. Draws the ring of a rectangle (inclusive corners). */
const ring = (t, x0, y0, x1, y1, c) => { for (let x = x0; x <= x1; x++) { t.set(x, y0, c); t.set(x, y1, c); } for (let y = y0; y <= y1; y++) { t.set(x0, y, c); t.set(x1, y, c); } };
const light = c => shade(c, 0.5), dark = c => shade(c, -0.55);

/* -------------------------------------------------------------------------------------------------------- materials */

export const wood = planks;
export const painted = plaster;

/** Fabric weave: share of the energy per band, horizontal streaks, luminance spread. */
const FABRIC_BANDS = [0.18, 0.3, 0.52], FABRIC_DIR = -0.5, FABRIC_STD = 7;
/** Command. Upholstery cloth: soft horizontal weave, no brick look (the wool block painter reads as bricks at sofa size). */
export const fabric = (t, c, r) => { grain(t, r, c, {bands: FABRIC_BANDS, dir: FABRIC_DIR, std: FABRIC_STD}); };

/** Command. Brushed metal: fine vertical grain. */
export const metal = (t, c, r) => { grain(t, r, c, {bands: BANDS_ROCK, dir: 0.85, std: 6}); };

/** Command. Glazed ceramic: smooth, with a pale glint on the top left. */
export function ceramic(t, c, r) {
  grain(t, r, c, {std: 3});
  for (let i = 0; i < 3; i++) { const x = 1 + ri(r, 12), y = 1 + ri(r, 12); t.set(x, y, light(c)); t.set(x + 1, y, light(c)); }
}

/** Command. Wall tile: 8 px tiles with a grout line. */
export function wallTile(t, c, r) {
  grain(t, r, c, {std: 3});
  const grout = mix(c, [150, 148, 144], 0.55);
  for (let i = 0; i < N; i++) { t.set(i, 0, grout); t.set(0, i, grout); t.set(i, 8, grout); t.set(8, i, grout); }
}

/** Command. Marble: pale body with soft grey veins. */
export function marble(t, c, r) {
  grain(t, r, c, {std: 3});
  const vein = mix(c, [120, 124, 134], 0.45);
  let y = 2 + ri(r, 4);
  for (let x = 0; x < N; x++) { y = clamp(y + (r() < 0.5 ? 0 : r() < 0.5 ? 1 : -1), 0, N - 1); t.set(x, y, vein); if (r() < 0.3) t.set(x, y + 1, mix(c, vein, 0.5)); }
  y = 10 + ri(r, 4);
  for (let x = 0; x < N; x++) { y = clamp(y + (r() < 0.6 ? 0 : r() < 0.5 ? 1 : -1), 0, N - 1); if (r() < 0.8) t.set(x, y, mix(c, vein, 0.6)); }
}

/** Command. Granite: calm dark body with pale and dark specks. */
export function granite(t, c, r) {
  grain(t, r, c, {std: 6});
  specks(t, r, 18, light(c)); specks(t, r, 10, dark(c));
}

/* ---------------------------------------------------------------------------------------------------------- soft goods */

/** Command. Curtain: vertical folds with a tone per fold, a hem at the bottom. */
export function curtain(t, c, r) {
  const sh = tones(c, [-0.5, -0.2, 0.05, 0.3, 0.5], 0.8), n = noise(r, 4, 1);
  t.each((x, y) => {
    const fold = Math.floor(((x + 1) % 4) / 1), base = [3, 2, 1, 2][fold % 4];
    return sh[clamp(base + (n[y * N + x] > 0.8 ? 1 : 0), 0, 4)];
  });
  for (let x = 0; x < N; x++) t.set(x, 15, sh[0]);
}

/** Command. Rug patterns (wrap around: they repeat on every block). `pattern` names one of RUGS below. */
export function rug(t, c, r, pattern, c2, c3) {
  const sh = tones(c, [-0.4, 0, 0.35], 0.8), s2 = tones(c2, [-0.4, 0, 0.35], 0.8), s3 = c3 ? tones(c3, [-0.4, 0, 0.35], 0.8) : s2;
  const fuzz = (x, y) => ((x * 7 + y * 13) % 5 === 0 ? 2 : 1);
  switch (pattern) {
    case "diamond":
      t.each((x, y) => { const d = Math.abs(((x + 8) % 16) - 8) + Math.abs(((y + 8) % 16) - 8); return d < 4 ? s2[fuzz(x, y)] : d < 6 ? s3[0] : d < 9 ? sh[fuzz(x, y)] : sh[0]; });
      break;
    case "stripes":
      t.each((x, y) => { const k = y & 7; return k < 3 ? sh[fuzz(x, y)] : k === 3 || k === 7 ? s3[1] : s2[fuzz(x, y)]; });
      break;
    case "check":
      t.each((x, y) => ((x >> 2) + (y >> 2)) & 1 ? sh[fuzz(x, y)] : s2[fuzz(x, y)]);
      break;
    case "persian":
      t.each((x, y) => {
        const dx = Math.abs(((x + 8) % 16) - 8), dy = Math.abs(((y + 8) % 16) - 8), d = dx + dy, e = Math.max(dx, dy);
        if (d < 3) return s3[2];
        if (d === 3 || d === 4) return s2[1];
        if (e === 6 || e === 7) return (x + y) % 2 ? s2[2] : sh[0];
        return d < 7 ? sh[2] : sh[fuzz(x, y)];
      });
      break;
    case "shag":
      t.each((x, y) => sh[(x * 5 + y * 11 + ((x >> 1) ^ y)) % 7 < 2 ? 2 : (x * 3 + y) % 5 === 0 ? 0 : 1]);
      break;
    case "kids":
      t.each((x, y) => { const k = ((x >> 3) + (y >> 3)) & 3; return [sh, s2, s3, tones(mix(c, c2, 0.5), [-0.4, 0, 0.35], 0.8)][k][((x & 7) === 0 || (y & 7) === 0) ? 0 : fuzz(x, y)]; });
      break;
    case "dots":
      t.each((x, y) => { const d = Math.hypot(((x + 4) % 8) - 4, ((y + 4) % 8) - 4); return d < 2.2 ? s2[2] : sh[fuzz(x, y)]; });
      break;
    default: // "plain": a flat woven rug
      t.each((x, y) => sh[(x + y) % 4 === 0 ? 0 : fuzz(x, y)]);
  }
}

/* ----------------------------------------------------------------------------------------------------------- pictures */

/** Command. Fills the tile with a frame colour, then draws a picture inside the window [x0, y0, x1, y1] (inclusive; the frame is the outer ring plus a mat). */
function frameWindow(t, win, frame, mat, paintInside) {
  const [x0, y0, x1, y1] = win;
  t.fill(frame);
  box(t, x0, y0, x1, y1, shade(frame, 0.2));
  ring(t, x0, y0, x1, y1, shade(frame, -0.35));
  box(t, x0 + 1, y0 + 1, x1 - 1, y1 - 1, mat);
  paintInside(x0 + 2, y0 + 2, x1 - 2, y1 - 2);
}

const HILLS = [1, 2, 14, 13], PORT = [3, 1, 12, 14], SQ = [2, 2, 13, 13];
/** Command. A framed picture; `kind` picks the subject. Window sizes: hills x 1..14, portrait x 3..12, square x 2..13. */
export function picture(t, c, r, kind, frameHex = "#b08a5a") {
  const frame = hex(frameHex), mat = [232, 226, 212];
  const sky = hex("#9fc8e6"), hill1 = hex("#6f9a5c"), hill2 = hex("#4f7a52"), sun = hex("#f2d47a"), sea = hex("#4f86b8"), sand = hex("#e2cf9a");
  if (kind === "hills") frameWindow(t, HILLS, frame, mat, (x0, y0, x1, y1) => {
    box(t, x0, y0, x1, y1, sky); t.ellipse(x1 - 2, y0 + 1.5, 1.6, 1.6, () => sun);
    for (let x = x0; x <= x1; x++) { const h = 3 + Math.round(1.5 * Math.sin(x * 0.7)); box(t, x, y1 - h + 1, x, y1, hill1); if ((x + 1) % 5 < 2) box(t, x, y1 - 1, x, y1, hill2); }
  });
  else if (kind === "sea") frameWindow(t, HILLS, frame, mat, (x0, y0, x1, y1) => {
    box(t, x0, y0, x1, y1, sky); box(t, x0, y0 + 4, x1, y1, sea);
    for (let x = x0; x <= x1; x += 3) t.set(x, y0 + 6 + (x % 2), light(sea)); box(t, x0, y1 - 1, x1, y1, sand);
    t.set(x0 + 4, y0 + 3, [240, 240, 236]); t.set(x0 + 5, y0 + 3, [240, 240, 236]); t.set(x0 + 5, y0 + 2, [240, 240, 236]);
  });
  else if (kind === "abstract") frameWindow(t, HILLS, frame, mat, (x0, y0, x1, y1) => {
    box(t, x0, y0, x1, y1, hex("#efe6d2"));
    box(t, x0, y0 + 2, x0 + 3, y1, hex("#d9694a")); box(t, x0 + 4, y0, x0 + 7, y0 + 4, hex("#2f6f8a")); box(t, x0 + 5, y0 + 5, x1, y1, hex("#e3b64c"));
    t.ellipse(x1 - 1, y0 + 2, 2, 2, () => hex("#6a4c8a")); t.line(x0, y1 - 1, x1, y0 + 1, hex("#3a3a44"));
  });
  else if (kind === "stripes") frameWindow(t, HILLS, frame, mat, (x0, y0, x1, y1) => {
    const cs = ["#d9694a", "#e3b64c", "#6f9a5c", "#2f6f8a", "#6a4c8a"].map(hex);
    for (let x = x0; x <= x1; x++) box(t, x, y0, x, y1, cs[(x - x0) % cs.length]);
  });
  else if (kind === "portrait") frameWindow(t, PORT, frame, mat, (x0, y0, x1, y1) => {
    box(t, x0, y0, x1, y1, hex("#a8b8a0"));
    t.ellipse((x0 + x1 + 1) / 2, y0 + 3.5, 2.4, 2.8, () => hex("#e2b48c"));
    t.ellipse((x0 + x1 + 1) / 2, y0 + 2, 2.6, 1.8, () => hex("#5a3a2a")); t.ellipse((x0 + x1 + 1) / 2, y0 + 3.6, 1.8, 2.0, () => hex("#e2b48c"));
    box(t, x0, y1 - 3, x1, y1, hex("#3f5a8a")); t.set(x0 + 3, y0 + 4, [60, 50, 50]); t.set(x1 - 3, y0 + 4, [60, 50, 50]);
  });
  else if (kind === "flowers") frameWindow(t, PORT, frame, mat, (x0, y0, x1, y1) => {
    box(t, x0, y0, x1, y1, hex("#efe6d2")); box(t, x0 + 3, y1 - 2, x1 - 3, y1, hex("#4f86b8"));
    for (const [dx, dy, cc] of [[2, 1, "#d9694a"], [5, 2, "#e3b64c"], [3, 4, "#d9694a"], [6, 5, "#c76a9a"]]) { t.set(x0 + dx, y0 + dy, hex(cc)); t.set(x0 + dx + 1, y0 + dy, hex(cc)); t.set(x0 + dx, y0 + dy + 1, hex(cc)); }
    for (let y = y0 + 4; y < y1 - 2; y++) t.set(x0 + 4, y, hill2);
  });
  else if (kind === "square") frameWindow(t, SQ, frame, mat, (x0, y0, x1, y1) => {
    box(t, x0, y0, x1, y1, hex("#d9c9a4")); t.ellipse((x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, 3, 3, nd => nd > 0.5 ? hex("#2f6f8a") : hex("#e3b64c"));
  });
  else throw new Error(`furniture/paint.js: unknown picture kind ${kind}`);
}

/** Command. A poster without a frame: a flat colour field with a bold shape, window x 2..13, y 1..14. */
export function poster(t, c, r, kind) {
  t.fill(shade(c, -0.1));
  const bg = c, fg = [mix(c, [250, 240, 220], 0.75), mix(c, [40, 50, 70], 0.55)];
  box(t, 2, 1, 13, 14, bg);
  if (kind === "sun") { t.ellipse(8, 7, 4.2, 4.2, () => fg[0]); box(t, 2, 11, 13, 14, fg[1]); }
  else if (kind === "mountain") { for (let x = 2; x <= 13; x++) box(t, x, 14 - Math.round(7 - Math.abs(x - 7.5)), x, 14, fg[1]); box(t, 6, 5, 8, 6, fg[0]); }
  else { for (let y = 2; y <= 13; y += 3) box(t, 3, y, 12, y, fg[(y / 3) % 2 | 0]); t.ellipse(8, 7, 2.5, 2.5, () => fg[0]); }
  ring(t, 2, 1, 13, 14, shade(bg, -0.4));
}

/** Command. A clock face in the window x 3..12, y 3..12 (round, with hands). `style` "dark" or "light". */
export function clockFace(t, c, r, style) {
  const rim = style === "dark" ? [66, 62, 68] : hex("#c4995f"), face = style === "dark" ? [226, 222, 212] : [236, 232, 222], hand = [50, 50, 58];
  t.fill(rim);
  t.ellipse(8, 8, 5.2, 5.2, nd => nd > 0.78 ? shade(rim, 0.25) : face);
  for (const [x, y] of [[8, 3], [8, 12], [3, 8], [12, 8]]) t.set(x, y, hand);
  t.line(8, 8, 8, 5, hand); t.line(8, 8, 10, 9, hand); t.set(8, 8, [200, 70, 60]);
}

/** Command. A mirror in the window x 2..13, y 1..14: silvery glass with a slanted glint and a frame. */
export function mirror(t, c, r) {
  t.fill(c);
  ring(t, 2, 1, 13, 14, shade(c, -0.45));
  const glass = [178, 204, 216];
  box(t, 3, 2, 12, 13, glass);
  for (let k = 0; k < 4; k++) { t.line(4 + k, 9, 8 + k, 3, lighten(glass, 0.5)); }
  t.line(9, 12, 11, 9, lighten(glass, 0.35));
}

/* --------------------------------------------------------------------------------------------------------- fronts */

/**
 * Command. The front of a cabinet-like block. `kind` doors: two doors with handles; drawers: three drawers; wardrobe: two tall doors with a handle each;
 * bookcase: open shelves with books; cubes: a grid of open cubbies; glass: two doors with a lit pane.
 */
export function front(t, c, r, kind, accent) {
  const sh = tones(c, [-0.7, -0.3, 0, 0.3, 0.55], 0.8), g = grain(t, r, c, {std: 3});
  void g;
  const edge = sh[0], hi = sh[3], handle = accent ? hex(accent) : light(c);
  const panel = (x0, y0, x1, y1) => { ring(t, x0, y0, x1, y1, edge); for (let x = x0 + 1; x < x1; x++) t.set(x, y0 + 1, hi); for (let y = y0 + 1; y < y1; y++) t.set(x0 + 1, y, hi); };
  if (kind === "doors") { panel(0, 2, 7, 15); panel(8, 2, 15, 15); t.rect(6, 4, 1, 3, handle); t.rect(9, 4, 1, 3, handle); }
  else if (kind === "wall") { panel(0, 0, 7, 9); panel(8, 0, 15, 9); t.rect(6, 6, 1, 3, handle); t.rect(9, 6, 1, 3, handle); }
  else if (kind === "drawers") { for (const [y0, y1] of [[2, 6], [7, 10], [11, 15]]) { panel(0, y0, 15, y1); t.rect(6, Math.floor((y0 + y1) / 2), 4, 1, handle); } }
  else if (kind === "wardrobe") { panel(0, 0, 7, 15); panel(8, 0, 15, 15); t.rect(6, 6, 1, 5, handle); t.rect(9, 6, 1, 5, handle); }
  else if (kind === "bookcase") {
    const back = dark(c), books = ["#a65e50", "#667f9c", "#6e8c68", "#c4a462", "#7a6a8e", "#d9d0b8"].map(hex);
    box(t, 0, 0, 15, 15, back);
    for (const [y0, y1] of [[1, 6], [9, 14]]) {
      let x = 1;
      while (x < 15) { const w = 1 + ri(r, 2), cc = books[ri(r, books.length)], top = y0 + (r() < 0.4 ? 1 : 0); for (let dx = 0; dx < w && x + dx < 15; dx++) for (let y = top; y <= y1; y++) t.set(x + dx, y, dx === 0 ? light(cc) : cc); x += w + (r() < 0.12 ? 1 : 0); }
    }
    for (let x = 0; x < N; x++) { for (const y of [0, 7, 8, 15]) t.set(x, y, y === 7 || y === 0 ? hi : sh[1]); }
    for (const y of [0, 7, 8, 15]) { t.set(0, y, hi); t.set(15, y, sh[1]); }
    for (let y = 0; y < N; y++) { t.set(0, y, sh[2]); t.set(15, y, sh[1]); }
  } else if (kind === "cubes") {
    box(t, 0, 0, 15, 15, dark(c));
    for (const [x0, y0] of [[1, 1], [9, 1], [1, 9], [9, 9]]) { box(t, x0, y0, x0 + 5, y0 + 5, shade(c, -0.9)); ring(t, x0, y0, x0 + 5, y0 + 5, sh[1]); }
    for (let i = 0; i < N; i++) for (const k of [0, 7, 8, 15]) { t.set(i, k, sh[3]); t.set(k, i, sh[2]); }
  } else if (kind === "glass") {
    panel(0, 0, 7, 15); panel(8, 0, 15, 15);
    box(t, 2, 2, 5, 13, [214, 226, 214]); box(t, 10, 2, 13, 13, [214, 226, 214]); t.rect(6, 7, 1, 2, handle); t.rect(9, 7, 1, 2, handle);
  } else throw new Error(`furniture/paint.js: unknown front kind ${kind}`);
}

/** Command. A shelving unit front stocked with small goods: three shelves with the items of a theme (mugs, towels, plants, candles, pans, toys). */
export function goods(t, c, r, theme) {
  const frame = shade(c, -0.1), back = dark(c);
  t.fill(frame); box(t, 1, 1, 14, 14, back);
  const PASTELS = ["#e8c4a8", "#a8c8d8", "#c8d8a8", "#e8a8a0", "#d8c8e8", "#f0e0a0"].map(hex);
  for (const [y0, y1] of [[1, 4], [6, 9], [11, 14]]) {
    box(t, 1, y1 + 1, 14, y1 + 1, shade(c, 0.35));
    let x = 2, i = 0;
    while (x < 14) {
      const cc = PASTELS[(i * 5 + y0) % PASTELS.length]; i++;
      if (theme === "mugs") { box(t, x, y1 - 2, x + 2, y1, cc); t.set(x + 3, y1 - 1, shade(cc, -0.3)); x += 5; }
      else if (theme === "towels") { box(t, x, y1 - 2 - (i % 2), x + 3, y1, cc); box(t, x, y1 - 2 - (i % 2), x + 3, y1 - 2 - (i % 2), shade(cc, 0.3)); x += 4; }
      else if (theme === "plants") { box(t, x, y1 - 1, x + 2, y1, [192, 112, 74]); box(t, x - 1, y1 - 4, x + 3, y1 - 2, [84, 142, 78]); t.set(x + 1, y1 - 4, [236, 150, 130]); x += 5; }
      else if (theme === "candles") { box(t, x, y1 - 3 + (i % 2), x + 1, y1, cc); t.set(x, y1 - 4 + (i % 2), [250, 214, 120]); x += 3; }
      else if (theme === "pans") { box(t, x, y1 - 2, x + 3, y1, [158, 164, 174]); box(t, x + 4, y1 - 1, x + 5, y1 - 1, [60, 60, 66]); box(t, x, y1 - 2, x + 3, y1 - 2, [210, 214, 220]); x += 7; }
      else { box(t, x, y1 - 2, x + 2, y1, cc); box(t, x + 1, y1 - 4, x + 2, y1 - 3, shade(cc, 0.2)); x += 4; }
    }
  }
}

/* ------------------------------------------------------------------------------------------------------- appliances */

/** Chrome of appliance handles (the same on a white and on a black fridge), its shadow, and the dark of door gaps and vents. */
const CHROME = [196, 202, 212], CHROME_SHADOW = [74, 78, 88], GAP = [40, 44, 52];

/**
 * Command. Refrigerator front: a freezer door above a tall door, dark gaps round both doors, chrome bar handles with a shadow, and a
 * vent grille in the plinth.
 */
export function fridge(t, c, r) {
  metal(t, c, r);
  const hi = light(c), lo = dark(c);
  t.rect(0, 0, N, 1, GAP); t.rect(0, 0, 1, N, lo); t.rect(N - 1, 0, 1, N, lo); // door edges
  t.rect(0, 5, N, 1, GAP); t.rect(1, 6, N - 2, 1, hi); // gap between the doors, lit lip of the lower door
  t.rect(0, 13, N, 1, GAP); // gap above the plinth
  for (let x = 1; x < N - 1; x++) { t.set(x, 14, x % 2 ? GAP : lo); t.set(x, 15, lo); } // vent grille
  t.rect(2, 1, 1, 3, CHROME); t.rect(3, 1, 1, 3, CHROME_SHADOW); // freezer handle
  t.rect(2, 8, 1, 4, CHROME); t.rect(3, 8, 1, 4, CHROME_SHADOW); // door handle
}

/** Command. Oven front: control strip with knobs, a door with a dark window and a bar handle. */
export function oven(t, c, r) {
  metal(t, c, r);
  const lo = dark(c), hi = light(c);
  for (const x of [2, 5, 10, 13]) t.rect(x, 1, 2, 2, lo);
  for (let x = 0; x < N; x++) t.set(x, 4, lo);
  t.rect(1, 6, 14, 1, hi); box(t, 2, 8, 13, 13, [44, 48, 58]); box(t, 3, 9, 6, 10, [84, 90, 104]);
}

/** Command. Hob top: dark glass with four burner rings. `lit` makes the rings glow. */
export function hob(t, c, r, lit) {
  grain(t, r, c, {std: 3});
  for (const [x, y] of [[4, 4], [11, 4], [4, 11], [11, 11]]) t.ellipse(x, y, 3.2, 3.2, nd => nd > 0.55 ? (lit ? [240, 130, 50] : [92, 92, 100]) : (lit ? [140, 56, 34] : null));
}

/** Command. Sink top: a steel basin sunk in a worktop with a tap. */
export function sinkTop(t, c, r) {
  grain(t, r, c, {std: 3});
  box(t, 3, 4, 12, 12, [150, 158, 168]); box(t, 4, 5, 11, 11, [118, 128, 140]); ring(t, 3, 4, 12, 12, [196, 204, 212]);
  box(t, 7, 1, 8, 2, [196, 204, 212]); t.set(7, 3, [196, 204, 212]);
}

/** Command. Washing machine front: a round door in a white panel. */
export function washer(t, c, r) {
  ceramic(t, c, r);
  box(t, 2, 1, 4, 2, dark(c)); t.set(12, 1, [210, 90, 70]);
  t.ellipse(8, 9, 5.5, 5.5, nd => nd > 0.7 ? [170, 176, 184] : nd > 0.45 ? [84, 100, 124] : [64, 82, 110]);
  t.set(6, 7, [150, 172, 196]); t.set(7, 6, [150, 172, 196]);
}

/** Command. Television screen for a box at y 6..15 (rows 1..9 of the tile), x 1..15. `on` true shows a picture, false is dark glass. */
export function tvScreen(t, c, r, on) {
  t.fill([48, 48, 54]);
  ring(t, 1, 1, 14, 9, [30, 30, 36]);
  if (!on) { box(t, 2, 2, 13, 8, [34, 40, 50]); t.line(3, 7, 6, 3, [58, 66, 80]); return; }
  box(t, 2, 2, 13, 8, [90, 150, 200]); box(t, 2, 2, 13, 4, [120, 176, 220]); box(t, 2, 7, 13, 8, [70, 130, 90]);
  t.ellipse(10, 4.5, 1.2, 1.2, () => [250, 220, 130]); box(t, 4, 6, 6, 7, [220, 220, 210]);
}

/** Command. A computer monitor for a box at y 11..16 (rows 0..4 of the tile), x 3..13: bright document screen in a slim bezel. */
export function monitor(t, c, r) {
  t.fill([52, 52, 58]); ring(t, 3, 0, 12, 4, [32, 32, 38]);
  box(t, 4, 0, 11, 3, [214, 226, 232]);
  for (let y = 1; y <= 3; y += 2) box(t, 5, y, 5 + (y % 3) * 2 + 3, y, [110, 130, 150]);
}

/** Command. Radio or speaker front: cloth grille and a dial. */
export function speaker(t, c, r) {
  grain(t, r, c, {std: 4});
  for (let y = 2; y < 14; y += 2) for (let x = 1; x < 15; x += 2) t.set(x + (y & 2 ? 1 : 0), y, dark(c));
  t.ellipse(8, 8, 3, 3, nd => nd > 0.6 ? dark(c) : light(c));
}

/* ---------------------------------------------------------------------------------------------------------- plants */

const rim = (t, c, c2) => c2 ?? shade(c, -0.7);
/** Command. A cutout leaf: a chain of blobs from (x, y) toward (x2, y2), thicker in the middle, lit on the top left. */
function leaf(t, c, x, y, x2, y2, w = 1.5) {
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const u = i / n, px = x + (x2 - x) * u, py = y + (y2 - y) * u, rad = w * Math.sin(Math.PI * (0.25 + 0.75 * u)) + 0.5;
    t.ellipse(px, py, rad, rad, (nd, dx, dy) => dx + dy < -0.2 ? light(c) : nd > 0.7 ? shade(c, -0.45) : c);
  }
}

/** Command. Bushy leaves (cutout): a canopy with a few holes, so a box of it reads as a small plant. */
export function foliage(t, c, r, style) {
  const sh = tones(c, [-0.6, -0.25, 0, 0.3, 0.55]), f = rankLevels(fbm(r, OCT_FINE), [0.15, 0.25, 0.3, 0.2, 0.1]);
  t.each((x, y) => sh[f[y * N + x]]);
  const holes = style === "airy" ? 22 : 8;
  for (let i = 0; i < holes; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, sh[0], 0); if (style === "airy" && r() < 0.5) t.set(x + 1, y, sh[0], 0); }
  if (style === "ficus") for (let i = 0; i < 10; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, sh[4]); t.set(x + 1, y + 1, sh[1]); }
}

/** Command. Plant sprites on a transparent tile (cutout): "fern", "palm", "monstera", "bamboo", "succulent", "orchid", "snake". */
export function sprite(t, c, r, kind) {
  const cl = c;
  if (kind === "fern") for (let i = 0; i < 7; i++) { const a = -1.1 + i * 0.37; leaf(t, cl, 8, 15, 8 + Math.sin(a) * 9, 15 - Math.cos(a) * 11, 1.2); }
  else if (kind === "palm") { t.line(8, 15, 8, 6, [120, 92, 60]); for (let i = 0; i < 5; i++) { const a = -1.2 + i * 0.6; leaf(t, cl, 8, 6, 8 + Math.sin(a) * 8, 6 - Math.cos(a) * 3 + Math.abs(a) * 2.5, 1.2); } }
  else if (kind === "monstera") { for (const [x, y, x2, y2] of [[8, 15, 3, 8], [8, 15, 12, 7], [8, 14, 8, 2]]) { t.line(x, y, (x + x2) / 2, (y + y2) / 2, shade(cl, -0.4)); leaf(t, cl, (x + x2) / 2, (y + y2) / 2, x2, y2, 2.6); } t.set(4, 7, [0, 0, 0], 0); t.set(11, 6, [0, 0, 0], 0); }
  else if (kind === "bamboo") for (const [x, h] of [[4, 13], [8, 15], [12, 11]]) { for (let y = 15; y > 15 - h; y--) t.set(x, y, y % 4 === 0 ? shade(cl, -0.5) : shade(cl, 0.15)); leaf(t, cl, x, 15 - h + 2, x + 2, 15 - h, 1); leaf(t, cl, x, 15 - h + 4, x - 2, 15 - h + 1, 1); }
  else if (kind === "succulent") for (let i = 0; i < 7; i++) { const a = -1.4 + i * 0.47; leaf(t, cl, 8, 14, 8 + Math.sin(a) * 5.5, 14 - Math.cos(a) * 7, 1.4); }
  else if (kind === "snake") for (const [x, h, lean] of [[4, 11, -0.2], [7, 15, 0], [10, 12, 0.2], [13, 9, 0.35]]) { for (let k = 0; k < h; k++) { const px = x + lean * k * 0.5; t.set(px, 15 - k, k % 4 === 2 ? shade(cl, 0.35) : cl); t.set(px + 1, 15 - k, shade(cl, -0.4)); } }
  else if (kind === "orchid") { t.line(7, 15, 7, 5, shade(cl, -0.2)); for (const [x, y] of [[6, 3], [9, 5], [5, 7]]) t.ellipse(x, y, 1.6, 1.3, () => [236, 200, 224]); leaf(t, cl, 7, 15, 3, 12, 1.4); leaf(t, cl, 7, 15, 11, 12, 1.4); t.set(6, 3, [210, 90, 160]); t.set(9, 5, [210, 90, 160]); }
  else throw new Error(`furniture/paint.js: unknown sprite kind ${kind}`);
}

/** Command. A cluster of blooms (cutout) in colour c on short green stems. */
export function blooms(t, c, r) {
  const stem = [96, 146, 84];
  for (const [x, y] of [[3, 7], [8, 4], [12, 8], [6, 10]]) {
    t.line(x, y + 1, 8, 15, stem);
    t.ellipse(x + 0.5, y + 0.5, 2.1, 2.1, nd => nd < 0.25 ? [240, 214, 110] : c);
  }
}

/** Command. Cactus: round green ribs with a pale spine dot per rib. */
export function cactus(t, c, r) {
  grain(t, r, c, {std: 6, dir: 0.8});
  for (let x = 1; x < N; x += 4) for (let y = 2; y < N; y += 5) t.set(x + (y % 2), y, [230, 226, 196]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x += 4) t.set(x, y, shade(c, -0.5));
}

/** Command. Soil: dark crumbs. */
export function soil(t, c, r) { grain(t, r, c, {std: 6}); specks(t, r, 8, light(c)); }

/** Command. Terracotta or glazed pot side: a rim band at the top. */
export function pot(t, c, r) {
  grain(t, r, c, {std: 4});
  for (let x = 0; x < N; x++) { t.set(x, 0, light(c)); t.set(x, 1, shade(c, 0.2)); t.set(x, 2, shade(c, -0.35)); }
}

/* ----------------------------------------------------------------------------------------------------------- lamps */

/** Command. Lamp shade: warm, bright cloth with fine vertical ribs; reads as lit. */
export function shadeTile(t, c, r) {
  t.each((x, y) => (x & 3) === 0 ? shade(c, -0.18) : shade(c, 0.06 + (y > 11 ? -0.08 : 0)));
}

/** Command. Paper lantern: ribs round a bright body. */
export function paperLantern(t, c, r) {
  t.each((x, y) => (y & 3) === 0 ? shade(c, -0.25) : (x & 7) === 0 ? shade(c, -0.12) : shade(c, 0.12));
}

/** Command. Bare bulb or glow: a bright flat tile (a lit cover). */
export function glow(t, c) { t.each((x, y) => shade(c, (x + y) % 5 === 0 ? 0.05 : 0.15)); }

/* ------------------------------------------------------------------------------------------------------------ store */

const FONT = {
  0: "111101101101111", 1: "010110010010111", 2: "111001111100111", 3: "111001111001111", 4: "101101111001001",
  5: "111100111001111", 6: "111100111101111", 7: "111001010010010", 8: "111101111101111", 9: "111101111001111",
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110",
};
/** Command. Draws a 3 x 5 digit or letter at (x, y) scaled `s` times. */
function glyph(t, ch, x, y, s, c) {
  const rows = FONT[ch];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (rows[j * 3 + i] === "1") box(t, x + i * s, y + j * s, x + i * s + s - 1, y + j * s + s - 1, c);
}

/** Command. A numbered sign face: a plate in colour c with the text in white, big (one glyph) or small (two). */
export function numberSign(t, c, r, text) {
  t.fill(c);
  ring(t, 0, 0, 15, 15, dark(c)); ring(t, 1, 1, 14, 14, light(c));
  const ink = [244, 240, 228];
  if (text.length === 1) glyph(t, text, 5, 3, 2, ink); else { glyph(t, text[0], 3, 5, 2, ink); glyph(t, text[1], 9, 5, 2, ink); }
}

/** Command. A price tag in the window x 1..14, y 3..12: a card with a coral band and big digits. */
export function priceTag(t, c, r, text) {
  t.fill([84, 84, 90]);
  box(t, 1, 3, 14, 12, [244, 240, 228]); box(t, 1, 3, 14, 4, c); ring(t, 1, 3, 14, 12, dark(c));
  const ink = [60, 60, 66];
  if (text.length === 1) glyph(t, text, 6, 6, 1, ink); else { glyph(t, text[0], 4, 6, 1, ink); glyph(t, text[1], 9, 6, 1, ink); }
}

/** Command. A floor arrow (cutout-free: a coral arrow on a cream floor tile) pointing toward facing f (0 north, 1 east, 2 south, 3 west). */
export function floorArrow(t, c, r, f) {
  grain(t, r, [226, 214, 190], {std: 3});
  const up = (x, y) => { // pixel of an arrow that points up, turned f quarter turns clockwise about the tile centre
    let a = x, b = y;
    for (let k = 0; k < f; k++) [a, b] = [15 - b, a];
    t.set(a, b, c);
  };
  for (let y = 7; y <= 13; y++) { up(7, y); up(8, y); }
  for (let k = 0; k < 5; k++) for (let x = 7 - k; x <= 8 + k; x++) up(x, 2 + k);
}

/** Command. Cardboard flat-pack box: a taped lid or a side with a printed label. `kind` top | side | art. */
export function cardboard(t, c, r, kind) {
  grain(t, r, c, {std: 5, dir: -0.5});
  const tape = [226, 206, 150], ink = [58, 70, 76], accent = [224, 118, 82];
  if (kind === "top") { box(t, 7, 0, 8, 15, tape); for (let x = 0; x < N; x++) t.set(x, 0, dark(c)); }
  else if (kind === "side") { box(t, 2, 3, 13, 12, [236, 228, 208]); box(t, 2, 3, 13, 5, accent); box(t, 4, 8, 11, 8, ink); box(t, 4, 10, 8, 10, ink); }
  else { box(t, 2, 2, 13, 13, [236, 228, 208]); box(t, 4, 4, 11, 6, [96, 150, 150]); box(t, 4, 7, 5, 11, [120, 90, 60]); box(t, 10, 7, 11, 11, [120, 90, 60]); box(t, 4, 7, 11, 8, [196, 150, 96]); box(t, 2, 12, 13, 13, accent); }
}

/** Command. Painted steel rack: uprights and a beam, in the store's coral. */
export function rack(t, c, r) {
  grain(t, r, c, {std: 5, dir: 0.8});
  for (let y = 0; y < N; y++) { t.set(0, y, light(c)); t.set(15, y, dark(c)); }
}

/** Command. Pallet: three rows of slats. */
export function pallet(t, c, r) {
  planks(t, c, r);
  for (let x = 0; x < N; x += 5) box(t, x, 6, x + 1, 9, dark(c));
}

/** Command. Wire trolley: steel in a grid (cutout). */
export function wire(t, c) {
  for (let i = 0; i < N; i += 4) for (let j = 0; j < N; j++) { t.set(i, j, c); t.set(j, i, shade(c, -0.25)); }
}

/** Command. Checkout belt top: dark rubber with pale rollers; `kind` screen draws a till screen. */
export function belt(t, c, r) {
  grain(t, r, c, {std: 3, dir: 0.5});
  for (let x = 0; x < N; x += 4) for (let y = 0; y < N; y++) t.set(x, y, shade(c, 0.25));
}
export function till(t, c, r) {
  grain(t, r, c, {std: 4});
  box(t, 2, 2, 13, 6, [40, 44, 52]); box(t, 3, 3, 12, 5, [120, 190, 170]); for (let x = 3; x <= 12; x += 3) box(t, x, 9, x + 1, 10, light(c)); for (let x = 3; x <= 12; x += 3) box(t, x, 12, x + 1, 13, light(c));
}

/** Command. Steel bathtub or sink inside: white enamel with a drain dot. */
export function basin(t, c, r) { ceramic(t, c, r); t.ellipse(8, 8, 1.5, 1.5, () => dark(c)); }

/** Command. A cushion top: a tufted square with a button. */
export function cushionTop(t, c, r) {
  fabric(t, c, r);
  t.set(8, 8, dark(c)); t.set(7, 7, light(c));
}

/** Command. Toy chest and trunk lid: wood with a metal band. */
export function banded(t, c, r) {
  planks(t, c, r);
  box(t, 0, 6, 15, 8, [150, 154, 164]); box(t, 0, 6, 15, 6, [196, 200, 208]);
}

/** Command. Straw / rattan weave for baskets and chairs. */
export function weave(t, c, r) {
  t.each((x, y) => ((x + (y >> 1)) & 3) === 0 ? shade(c, -0.45) : ((x >> 1) + y) & 1 ? shade(c, 0.1) : shade(c, -0.1));
}

/** Command. Glass panel: a very pale constant-alpha pane with a bright frame ring (blend). */
export function pane(t, c) {
  t.fill(c, 70);
  ring(t, 0, 0, 15, 15, [220, 232, 238]); for (let i = 0; i < 6; i++) t.set(2 + i, 2 + i, [236, 244, 248], 150);
}

/** Command. Tub side: white enamel front (plain ceramic with a rim line). */
export function tubSide(t, c, r) { ceramic(t, c, r); for (let x = 0; x < N; x++) t.set(x, 0, light(c)); }

/** Command. Fish tank water seen from the side: bright blue-green with bubbles (blend). */
export function tank(t, c, r) {
  t.fill(c, 120);
  for (let i = 0; i < 5; i++) t.set(1 + ri(r, 14), 1 + ri(r, 14), [224, 244, 250], 200);
  ring(t, 0, 0, 15, 15, [196, 220, 226], 200);
  t.ellipse(5, 9, 1.6, 1.0, () => [240, 150, 60], 255); t.set(7, 9, [240, 150, 60], 255); t.set(5, 9, [40, 40, 40], 255);
  box(t, 0, 14, 15, 15, [196, 176, 128]);
}
