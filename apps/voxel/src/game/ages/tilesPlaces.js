/**
 * Tile art of the seven Ages built after the first three (see `registerAgePlaceBlocks` in ages/blocks.js). Same style as ages/tiles.js:
 * a calm base, a few clumps, one bold detail. Each Age keeps to its own palette so the places do not clash:
 *   Gloam Orchard - night violet and glow teal      Tallow Moor - peat brown, heather mauve, tallow amber
 *   Kilnglass     - sand cream, kiln orange          Hushbell    - slate blue and frost silver
 *   Mirrormere    - violet stone and dawn rose       Saltcellar  - salt white, rose crystal
 * Painters receive (tile, baseColour, rng, name), as in textures/recipes.js.
 */
import {lighten, darken, shade} from "../textures/color.js";

const LAST = 15;
const VIOLET = [58, 44, 96], TEAL = [90, 230, 200], PEAT = [61, 46, 34], HEATHER = [118, 84, 116], TALLOW = [232, 222, 190], FLAME = [255, 196, 90];
const IRON = [58, 50, 48], EMBER = [255, 124, 44], SAND = [226, 209, 150], SLATE = [70, 88, 126], FROST = [214, 226, 244];
const MERE = [90, 74, 112], ROSE = [255, 200, 226], SALT = [236, 232, 224], BRINE = [255, 214, 230];

/** Command. Base colour with soft clumps of a darker and a lighter shade (rng). */
function ground(t, r, c, amp = 0.3) {
  const dark = shade(c, -amp), light = shade(c, amp * 0.8);
  t.each(() => { const v = r(); return v < 0.14 ? dark : v > 0.88 ? light : c; });
}

/** Command. One pixel frame in colour c around the tile. */
function frame(t, c) {
  for (let i = 0; i <= LAST; i++) { t.set(i, 0, c); t.set(0, i, c); t.set(i, LAST, c); t.set(LAST, i, c); }
}

/** Command. A lantern: a dark frame with a pane of colour `glass` and, when lit, a bright core. */
function lantern(t, r, glass, core) {
  ground(t, r, darken(VIOLET, 0.3), 0.15); frame(t, darken(VIOLET, 0.6));
  t.rect(3, 2, 10, 12, darken(VIOLET, 0.5)); t.rect(4, 3, 8, 10, glass);
  if (core) { t.rect(6, 5, 4, 6, core); t.rect(7, 6, 2, 4, lighten(core, 0.6)); }
  t.rect(3, 7, 10, 1, darken(VIOLET, 0.5));
}

/** Command. A bud: a round bulb of colour c on a dark ground, with a few spots of `spot`. */
function bud(t, r, c, spot) {
  ground(t, r, darken(VIOLET, 0.35), 0.2);
  t.ellipse(8, 8, 6.5, 7, () => darken(c, 0.25)); t.ellipse(8, 7.5, 5.2, 5.8, () => c); t.ellipse(6.5, 5.5, 1.6, 1.6, () => lighten(c, 0.4));
  for (let i = 0; i < 6; i++) t.set(4 + ((r() * 8) | 0), 4 + ((r() * 8) | 0), spot);
}

/** Command. A cairn niche with a tallow candle; lit adds the flame and a warm glow on the stones. */
function niche(t, r, lit) {
  ground(t, r, [110, 106, 100], 0.25);
  t.rect(3, 3, 10, 12, lit ? [150, 104, 56] : [44, 40, 38]);
  t.rect(6, 8, 4, 6, TALLOW); t.rect(6, 8, 4, 1, lighten(TALLOW, 0.4)); t.set(7, 7, [30, 26, 24]); t.set(8, 7, [30, 26, 24]);
  if (lit) { t.rect(7, 4, 2, 3, FLAME); t.set(7, 4, lighten(FLAME, 0.6)); t.rect(4, 4, 1, 9, [196, 140, 70]); t.rect(11, 4, 1, 9, [196, 140, 70]); }
}

/** Command. Kiln grate: iron bars over the fire box (dark when cold, glowing when hot). */
function grate(t, r, hot) {
  ground(t, r, hot ? EMBER : [34, 26, 24], 0.25);
  if (hot) { t.rect(4, 4, 8, 8, [255, 190, 80]); t.rect(6, 6, 4, 4, [255, 240, 170]); }
  for (let x = 1; x < 16; x += 4) t.rect(x, 0, 2, 16, IRON);
  t.rect(0, 0, 16, 2, IRON); t.rect(0, 14, 16, 2, IRON);
}

/** Command. A shutter: four slats of slate wood, `open` of them open (pale gaps of sky). */
function shutter(t, r, open) {
  ground(t, r, SLATE, 0.18); frame(t, darken(SLATE, 0.45));
  for (let k = 0; k < 4; k++) { const y = 2 + k * 3; t.rect(2, y, 12, 2, k < open ? FROST : darken(SLATE, 0.3)); t.rect(2, y + 2, 12, 1, darken(SLATE, 0.5)); }
}

/** Command. A bell seen from the side on slate: a flared silver shape, a clapper. */
function bell(t, r, body, glow) {
  ground(t, r, glow ?? darken(SLATE, 0.35), 0.15);
  for (let y = 3; y <= 12; y++) { const half = 2 + Math.round((y - 3) * 0.45); t.rect(8 - half, y, half * 2, 1, y === 12 ? darken(body, 0.3) : body); }
  t.rect(7, 1, 2, 2, darken(body, 0.4)); t.rect(7, 13, 2, 2, darken(body, 0.5)); t.rect(5, 5, 1, 5, lighten(body, 0.5));
}

/** Command. A mirror top: a frame with a silver band along one diagonal (`slash` true: "/", false: "\"). */
function mirror(t, r, slash) {
  ground(t, r, MERE, 0.15); frame(t, darken(MERE, 0.5));
  for (let i = 0; i <= LAST; i++) for (let w = -1; w <= 1; w++) {
    const x = i, y = slash ? LAST - i + w : i + w;
    if (y >= 0 && y <= LAST) t.set(x, y, w === 0 ? [250, 246, 255] : [196, 188, 214]);
  }
}

/** Command. A brine channel: a groove in salt stone, its stream dim or lit. */
function channel(t, r, lit) {
  ground(t, r, [150, 142, 140], 0.2);
  t.rect(5, 0, 6, 16, lit ? [200, 140, 160] : [96, 88, 88]); t.rect(6, 0, 4, 16, lit ? BRINE : [120, 112, 112]);
  if (lit) t.rect(7, 0, 2, 16, lighten(BRINE, 0.6));
}

/** Command. A valve wheel with spokes over a salt plate, in colour c. */
function valve(t, r, c) {
  ground(t, r, SALT, 0.12); frame(t, darken(SALT, 0.3));
  t.ellipse(8, 8, 6, 6, () => darken(c, 0.3)); t.ellipse(8, 8, 4.6, 4.6, () => darken(SALT, 0.2));
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; t.line(8, 8, 8 + Math.cos(a) * 5, 8 + Math.sin(a) * 5, c); }
  t.ellipse(8, 8, 1.6, 1.6, () => lighten(c, 0.3));
}

const painters = {
  age_gloam_lamp_off: (t, c, r) => lantern(t, r, [70, 60, 110], null),
  age_gloam_lamp_on: (t, c, r) => lantern(t, r, [80, 200, 180], [190, 255, 240]),
  age_gloam_bud: (t, c, r) => bud(t, r, [96, 76, 156], [120, 140, 170]),
  age_gloam_bud_swell: (t, c, r) => bud(t, r, TEAL, [230, 255, 250]),
  age_gloam_bud_scorch: (t, c, r) => bud(t, r, [92, 60, 46], [170, 84, 40]),
  age_gloam_cap_dark: (t, c, r) => { ground(t, r, VIOLET, 0.2); for (let i = 0; i < 7; i++) t.ellipse(2 + r() * 12, 2 + r() * 12, 1.2, 1.2, () => [104, 88, 150]); },
  age_heather_top: (t, c, r) => t.each(() => { const v = r(); return v < 0.35 ? HEATHER : v < 0.55 ? [92, 72, 62] : v < 0.8 ? [84, 92, 72] : lighten(HEATHER, 0.25); }),
  age_heather_side: (t, c, r) => { ground(t, r, PEAT, 0.25); for (let x = 0; x < 16; x++) { const d = 2 + ((r() * 3) | 0); t.rect(x, 0, 1, d, r() < 0.5 ? HEATHER : [84, 92, 72]); } },
  age_tallow_off: (t, c, r) => niche(t, r, false),
  age_tallow_on: (t, c, r) => niche(t, r, true),
  age_kiln_cold: (t, c, r) => grate(t, r, false),
  age_kiln_hot: (t, c, r) => grate(t, r, true),
  age_kiln_spot: (t, c, r) => { ground(t, r, SAND, 0.15); t.ellipse(8, 8, 7.5, 7.5, () => [255, 226, 150]); t.ellipse(8, 8, 5, 5, () => [255, 244, 196]); t.ellipse(8, 8, 2.5, 2.5, () => [255, 255, 236]); },
  age_bell: (t, c, r) => bell(t, r, [196, 204, 220]),
  age_bell_lit: (t, c, r) => bell(t, r, [244, 250, 255], [120, 160, 230]),
  age_horn: (t, c, r) => { ground(t, r, darken(SLATE, 0.2), 0.15); t.ellipse(8, 8, 6.5, 6.5, () => [184, 196, 216]); t.ellipse(8, 8, 4.5, 4.5, () => [120, 132, 156]); t.ellipse(8, 8, 2.5, 2.5, () => [40, 46, 64]); },
  age_mirror_a: (t, c, r) => mirror(t, r, true),
  age_mirror_b: (t, c, r) => mirror(t, r, false),
  age_mirror_frame: (t, c, r) => { ground(t, r, MERE, 0.15); frame(t, darken(MERE, 0.5)); t.rect(2, 7, 12, 2, [196, 188, 214]); },
  age_beam: (t, c, r) => { t.each(() => [255, 176, 214]); t.rect(0, 5, 16, 6, ROSE); t.rect(0, 7, 16, 2, [255, 244, 250]); },
  age_mere_sun: (t, c, r) => { ground(t, r, [255, 196, 120], 0.1); t.ellipse(8, 8, 6.5, 6.5, () => [255, 226, 160]); t.ellipse(8, 8, 4, 4, () => [255, 248, 220]); },
  age_mere_lock_off: (t, c, r) => { ground(t, r, MERE, 0.18); t.ellipse(8, 8, 6, 6, () => darken(MERE, 0.4)); t.ellipse(8, 8, 3.5, 3.5, () => [40, 30, 52]); },
  age_mere_lock_on: (t, c, r) => { ground(t, r, MERE, 0.18); t.ellipse(8, 8, 6, 6, () => [255, 160, 200]); t.ellipse(8, 8, 3.5, 3.5, () => [255, 236, 246]); },
  age_valve_shut: (t, c, r) => valve(t, r, [150, 80, 100]),
  age_valve_open: (t, c, r) => valve(t, r, [255, 150, 190]),
  age_brine_dim: (t, c, r) => channel(t, r, false),
  age_brine_lit: (t, c, r) => channel(t, r, true),
};
for (let k = 0; k < 4; k++) painters[`age_shutter_${k}`] = (t, c, r) => shutter(t, r, k + 1);

/**
 * Pure function (returns painters). The recipe table of the place Age tiles: name to painter.
 *
 * @example Object.keys(placeTileRecipes()).includes("age_mirror_a") // true
 */
export function placeTileRecipes() { return painters; }
