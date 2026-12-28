/**
 * Tile painters of the underground biome blocks (biomes2/depthsdefs.js): the old mine (rails, ore cart) and the lattice station
 * (graphite hull, one cyan accent). Same house rules as biomes2/tiles.js: one base colour per tile, calm grain, every tile wraps at 16 px,
 * cutouts (rails) are exactly 0 or 255 alpha. `depthsTileRecipes()` returns tile name -> painter (tile, colour, rng, name).
 */
import {N, BANDS_FINE, grain, noise, ri, tones, surface, OCT_SOFT} from "../textures/core.js";
import {lighten, mix, shade} from "../textures/color.js";

/** Tile names that are cutouts: rails are two iron lines and sleepers on nothing. */
export const DEPTHS_CUTOUT = new Set(["mine_rail_x", "mine_rail_z"]);

/** The one accent of the lattice station, as [r, g, b], and its hot white core. */
const ACCENT = [120, 224, 255], ACCENT_HOT = [232, 252, 255];
/** Dark frame colour round the light strips. */
const FRAME = [34, 42, 56];
/** Sleeper colour of the mine rails (dark oak) and the iron of the rails. */
const SLEEPER = [92, 64, 38], IRON = [150, 152, 162];

/** Command. Mine rail running along x (cutout): iron rails on dark sleepers; `along` false turns it to run along z. */
function mineRail(along) {
  return (t) => {
    const put = (u, v, col) => along ? t.set(u, v, col) : t.set(v, u, col);
    const sleeper = tones(SLEEPER, [-0.4, 0, 0.3]), iron = tones(IRON, [-0.5, 0, 0.6]);
    for (let u = 0; u < N; u++) {
      if (u % 4 < 2) for (let v = 2; v < N - 2; v++) put(u, v, sleeper[(u + v) % 3 === 0 ? 2 : u % 4]);
      for (const v of [4, 11]) { put(u, v, iron[2]); put(u, v + 1, iron[1]); }
    }
  };
}

/** Command. Ore cart top: a heap of dark ore with metal glints inside an iron rim. */
function cartTop(t, c, r) {
  const ore = tones([58, 56, 62], [-0.4, 0, 0.35, 0.8]), rim = tones(IRON, [-0.6, 0, 0.5]), f = noise(r, 6);
  t.each((x, y) => {
    if (x < 2 || y < 2 || x > N - 3 || y > N - 3) return rim[x < 1 || y < 1 || x > N - 2 || y > N - 2 ? 0 : 2];
    const v = f[y * N + x];
    return ore[v > 0.86 ? 3 : v > 0.55 ? 1 : v < 0.2 ? 0 : 2];
  });
  for (let i = 0; i < 4; i++) t.set(3 + ri(r, 10), 3 + ri(r, 10), [214, 160, 80]);
}

/** Command. Ore cart side: riveted iron plates with a dark band. */
function cartSide(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: 0.7});
  const sh = tones(c, [-0.6, -0.2, 0.3, 0.7]);
  for (let x = 0; x < N; x++) { t.set(x, 3, sh[0]); t.set(x, 4, sh[3]); t.set(x, 12, sh[0]); t.set(x, 13, sh[3]); }
  for (const [x, y] of [[2, 8], [7, 8], [12, 8]]) { t.set(x, y, sh[3]); t.set(x + 1, y + 1, sh[0]); }
}

/** Command. Hull plate: steel panels with dark seams every 8 pixels and rivets in the corners. */
function hullPlate(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: 4});
  const seam = shade(c, -0.7), edge = lighten(c, 0.22), rivet = lighten(c, 0.45);
  for (let i = 0; i < N; i++) {
    t.set(i, 0, seam); t.set(i, 8, seam); t.set(0, i, seam); t.set(8, i, seam);
    t.set(i, 1, edge); t.set(i, 9, edge);
  }
  for (const [x, y] of [[2, 3], [6, 3], [10, 3], [14, 3], [2, 11], [6, 11], [10, 11], [14, 11]]) t.set(x, y, rivet);
}

/** Command. Dark hull: graphite with a deep vertical groove and a cyan indicator light. */
function hullDark(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: 3});
  const groove = shade(c, -0.8), edge = lighten(c, 0.2);
  for (let y = 0; y < N; y++) { t.set(0, y, groove); t.set(15, y, groove); t.set(1, y, edge); }
  for (let x = 0; x < N; x++) t.set(x, 7, groove);
  t.set(11, 5, ACCENT); t.set(12, 5, mix(ACCENT, c, 0.5));
}

/** Command. Hull floor: a grid plate of crossed diagonal ribs. */
function hullFloor(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: 3});
  const dark = shade(c, -0.6), light = lighten(c, 0.3);
  t.each((x, y) => { const d = (x + y) % 8; return d === 0 ? dark : d === 1 ? light : (x - y + 16) % 8 === 0 ? dark : null; });
}

/** Command. Hull light strip: a bright cyan-white tube in a dark frame (the lattice station's light). */
function hullLit(t, c, r) {
  grain(t, r, FRAME, {bands: BANDS_FINE, std: 3});
  const glow = tones(ACCENT, [-0.2, 0.2, 0.55]);
  for (let y = 4; y < 12; y++) for (let x = 1; x < N - 1; x++) t.set(x, y, y === 7 || y === 8 ? ACCENT_HOT : y === 4 || y === 11 ? glow[0] : glow[y < 7 ? 1 : 2]);
}

/** Command. Hull panel: three ribbed grooves and a bank of small cyan lamps. */
function hullPanel(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: 4});
  const groove = shade(c, -0.75), edge = lighten(c, 0.25);
  for (const y of [3, 8, 13]) for (let x = 0; x < N; x++) { t.set(x, y, groove); t.set(x, y + 1, edge); }
  for (const x of [3, 6, 9, 12]) t.set(x, 5, ri(r, 3) ? ACCENT : mix(ACCENT, c, 0.7));
}

/** Command. Control console: a dark body with a cyan screen of text lines and a row of keys. */
function hullConsole(t, c, r) {
  grain(t, r, shade(c, -0.45), {bands: BANDS_FINE, std: 3});
  t.rect(2, 2, 12, 8, [14, 22, 30]);
  for (let y = 3; y < 9; y += 2) for (let x = 3; x < 3 + 5 + ri(r, 5); x++) t.set(x, y, y === 3 ? ACCENT_HOT : ACCENT);
  for (let x = 2; x < 14; x += 2) t.set(x, 12, x % 4 ? ACCENT : lighten(c, 0.5));
}

/** Command. Reactor core: a radial glow from a white heart through cyan to deep blue, with noise ripples. */
function coreGlow(t, c, r) {
  const f = noise(r, 6), ramp = [[10, 40, 70], [24, 110, 170], ACCENT, ACCENT_HOT];
  t.each((x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5) / 10.6 + (f[y * N + x] - 0.5) * 0.35, k = d < 0.28 ? 3 : d < 0.55 ? 2 : d < 0.85 ? 1 : 0;
    return ramp[k];
  });
}

/** Pure function. Tile name -> painter for every depths block. */
export function depthsTileRecipes() {
  return {
    mine_rail_x: mineRail(true), mine_rail_z: mineRail(false), mine_cart_top: cartTop, mine_cart_side: cartSide,
    hull_plate: hullPlate, hull_dark: hullDark, hull_floor: hullFloor, hull_lit: hullLit, hull_panel: hullPanel, hull_console: hullConsole, core_glow: coreGlow,
  };
}
