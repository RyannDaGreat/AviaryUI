/**
 * Tile painters of the biomes-and-enemies blocks (biomes2/blockdefs.js): the glowing mushroom fen, crystal caves and geodes, the keep,
 * and the underground layers (lush, ice, magma). Same house rules as the rest of the texture set (see textures.js): one base colour per
 * tile, OKLab ramps, calm grain, every tile wraps at 16 px, cutouts are exactly 0 or 255 alpha, crystals use one alpha.
 * `biomes2TileRecipes()` returns tile name -> painter (tile, colour, rng, name); recipes.js adds them to the table.
 */
import {N, BANDS_FINE, BANDS_ROCK, cells, clamp, fbm, grain, noise, ri, surface, tones, wrap, OCT_SOFT, OCT_FINE, ROWS_BLOCK, brickWall} from "../textures/core.js";
import {lighten, mix, shade} from "../textures/color.js";
import {cappedSide, ringTop} from "../textures/ground.js";
import * as gems from "../textures/gems.js";
import {paintBooks} from "../textures/built.js";
/** Spines of the keep's old tomes: darker and more worn than the plain bookshelf. */
const TOME_SPINES = [[150, 54, 60], [62, 88, 148], [60, 124, 92], [188, 150, 70], [110, 72, 140], [112, 84, 66], [170, 160, 130]];
import {depthsTileRecipes, DEPTHS_CUTOUT} from "./depthstiles.js";
import {XTAL_HUES, xtalTile} from "./xtalmodels.js";

/** Tile names that are cutouts (alpha exactly 0 or 255) and tiles that blend (one constant alpha). textures.js adds these to its sets. */
export const B2_CUTOUT = new Set([...DEPTHS_CUTOUT, "sporegrass", "lumbell", "berry_vine", "chain_link", "spike_violet", "spike_azure", "spike_jade"]);
export const B2_BLEND = new Set(["crystal_violet", "crystal_azure", "crystal_jade", ...XTAL_HUES.map(([k]) => xtalTile(k))]);

const CLEAR = 0;
const GLOW_CYAN = [132, 226, 255], GLOW_LILAC = [200, 150, 255], WHITE = [255, 255, 255];
/** Plant ramp: dark, shadow, base, light, highlight. */
const T5 = [-0.55, -0.25, 0.1, 0.4, 0.7];
const ROWS_COURSE = ROWS_BLOCK;

/** Command. Scatters n glowing speckles (two pixels each) of colour col. */
function glowSpecks(t, r, n, col, core = WHITE) {
  for (let i = 0; i < n; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, core); t.set(x + 1, y, col); t.set(x, y + 1, col); }
}

/** Command. Moon turf top: deep blue-violet fine grain with cyan and lilac glowing speckles. */
function moonturfTop(t, c, r) {
  grain(t, r, shade(c, -0.25), {bands: BANDS_FINE, std: 6, dir: 0.2});
  glowSpecks(t, r, 4, GLOW_CYAN); glowSpecks(t, r, 3, GLOW_LILAC, lighten(GLOW_LILAC, 0.6));
}

/** Command. Moon turf side: dirt with a thick blue-violet fringe and a few glowing drips. */
function moonturfSide(t, c, r) {
  cappedSide(t, r, shade(c, -0.25), {depth: 3, drip: 3});
  for (let i = 0; i < 3; i++) { const x = ri(r, N), y = ri(r, 2); t.set(x, y, GLOW_CYAN); t.set(x, y + 1, mix(GLOW_CYAN, c, 0.5)); }
}

/** Command. Glow stem side: pale blue fibres with a faint luminous ring every six rows. */
function lumstemSide(t, c, r) {
  surface(t, r, c, {oct: [[8, 2, 1], [8, 4, 0.5]], amp: 0.8});
  for (let y = 5; y < N; y += 6) for (let x = 0; x < N; x++) t.set(x, y, mix(t.get(x, y).slice(0, 3), GLOW_CYAN, 0.55));
}

/** Command. Glow cap block: soft dome colour with round glowing spots, each with a near-white heart. */
function lumcap(t, c, r) {
  surface(t, r, shade(c, -0.1), {oct: OCT_SOFT, amp: 0.9});
  const spot = lighten(c, 0.62);
  [[3, 3, 1.9], [11, 5, 2.3], [6, 11, 2.2], [14, 13, 1.8], [13, 1, 1.4]].forEach(([x, y, rad]) => t.ellipse(x, y, rad, rad, nd => nd > 0.55 ? mix(spot, c, 0.45) : nd < 0.15 ? WHITE : spot));
}

/** Command. Glow gills: bright vertical lamellae, the brightest near the middle of the tile. */
function lumgill(t, c, r) {
  const f = noise(r, 8), sh = tones(c, [-0.35, 0, 0.35, 0.7, 1]);
  t.each((x, y) => {
    const stripe = x % 2 ? 1 : 3, fade = Math.abs(y - 7.5) < 3.5 ? 1 : 0;
    return sh[clamp(stripe + fade + (f[y * N + x] > 0.7 ? 1 : 0) - (f[y * N + x] < 0.2 ? 1 : 0), 0, 4)];
  });
}

/** Command. Spore grass (cutout): blades of blue-violet with luminous cyan tips. */
function sporegrass(t, c, r) {
  const sh = tones(c, T5);
  for (let i = 0; i < 7; i++) {
    const x0 = 1.5 + i * 2 + (r() - 0.5), h = 6 + ri(r, 7), dir = (r() - 0.5) * 0.9;
    for (let k = 0; k < h; k++) { const u = k / h, x = x0 + dir * k * 0.5 + dir * u * u * 3; t.set(x, 15 - k, sh[u < 0.35 ? 1 : u < 0.75 ? 2 : 3]); }
    t.set(x0 + dir * h * 0.5 + dir * 3, 15 - h, GLOW_CYAN);
  }
}

/** Command. Glow bell (cutout): a stalk with three drooping bell flowers that glow from inside. */
function lumbell(t, c, r) {
  const stem = tones([86, 98, 150], [-0.4, 0.1, 0.4]), sh = tones(c, T5);
  t.line(7, 15, 7, 6, stem[1]); t.line(8, 15, 8, 7, stem[0]);
  for (const [x, y, rad] of [[7, 3, 2.6], [3, 8, 2.2], [11, 7, 2.2]]) {
    t.line(x < 7 ? x + 2 : x > 7 ? x - 2 : x, y + 2, 7, Math.max(y + 4, 8), stem[2]);
    t.ellipse(x + 0.5, y, rad, rad * 0.9, (nd, dx, dy) => dy > 1.4 ? sh[1] : nd > 0.6 ? sh[2] : nd < 0.2 ? WHITE : sh[4]);
    t.set(x, y + 2, sh[0]);
  }
}

/** Command. Geode shell: banded agate, rings of lilac, grey and cream bent by noise. */
function geodeShell(t, c, r) {
  const f = fbm(r, OCT_SOFT), sh = tones(c, [-0.5, -0.1, 0.3, 0.7]);
  t.each((x, y) => {
    const d = Math.hypot(wrap(x + 8) - 7.5, wrap(y + 8) - 7.5);
    return sh[Math.floor(d * 0.9 + f[y * N + x] * 4) & 3];
  });
}

/** Command. Keep bricks: cold indigo-grey courses with pale lit edges. */
function keepBrick(t, c, r) { brickWall(t, r, c, {rows: ROWS_COURSE, mortar: shade(c, -0.8), amp: 0.62, rough: 0.5, tone: 0.3}); }

/** Command. Keep floor tile: a chequer of two tones with a dark joint. */
function keepTile(t, c, r) {
  const a = tones(c, [-0.5, -0.15, 0.2]), b = tones(shade(c, -0.35), [-0.5, -0.15, 0.2]), f = noise(r, 4);
  t.each((x, y) => {
    if (x % 8 === 7 || y % 8 === 7) return a[0];
    const dark = (x >> 3) + (y >> 3) & 1, v = f[y * N + x] > 0.65 ? 2 : f[y * N + x] < 0.3 ? 0 : 1;
    return (dark ? b : a)[v];
  });
}

/** Command. Gilded trim: warm metal bands with rivets. */
function keepTrim(t, c) {
  const sh = tones(c, [-0.55, -0.2, 0.2, 0.55, 0.9]);
  t.each((x, y) => sh[y % 8 === 0 ? 0 : y % 8 === 1 ? 4 : y % 8 < 4 ? 3 : y % 8 < 7 ? 2 : 1]);
  for (const [x, y] of [[2, 4], [10, 4], [6, 12], [14, 12]]) { t.set(x, y, sh[4]); t.set(x + 1, y + 1, sh[0]); }
}

/** Command. Chain (cutout): vertical links, one seen flat and the next on edge. */
function chainLink(t, c) {
  const sh = tones(c, [-0.55, -0.15, 0.25, 0.7]);
  for (let y = 0; y < N; y++) {
    const flat = (y >> 2) % 2 === 0, x0 = flat ? 6 : 7;
    for (let x = x0; x < x0 + (flat ? 4 : 2); x++) {
      const edge = x === x0 || x === x0 + (flat ? 3 : 1) || y % 4 === 0 || y % 4 === 3;
      if (flat && !edge) continue;
      t.set(x, y, y % 4 === 0 ? sh[3] : x === x0 ? sh[2] : sh[0]);
    }
  }
}

/** Command. A locked door: iron-banded dark planks with a keyhole plate of the lock's colour. */
function lockDoor(plate) {
  return (t, c, r) => {
    const sh = tones(c, [-0.5, -0.1, 0.25]), band = tones([88, 90, 104], [-0.5, 0, 0.5]), f = noise(r, 4);
    t.each((x, y) => sh[(x % 4 === 3 ? 0 : 1) + (f[y * N + x] > 0.7 ? 1 : 0)]);
    for (const by of [2, 12]) for (let x = 0; x < N; x++) { t.set(x, by, band[2]); t.set(x, by + 1, band[1]); t.set(x, by + 2, band[0]); }
    t.rect(5, 5, 6, 6, band[0]); t.rect(6, 6, 4, 4, plate[1]); t.rect(6, 6, 4, 1, plate[2]); t.rect(6, 6, 1, 4, plate[2]);
    t.rect(7, 7, 2, 2, [18, 14, 22]); t.rect(7, 9, 2, 1, [18, 14, 22]); t.set(7, 7, plate[0]);
    for (const [x, y] of [[1, 6], [14, 6], [1, 9], [14, 9]]) t.set(x, y, band[2]);
  };
}

/** Command. Spike plate: dark metal with rows of pale pointed teeth. */
function spikePlate(t, c) {
  const sh = tones(c, [-0.6, -0.2, 0.3, 0.8]);
  t.fill(sh[0]);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    const cx = col * 4 + 2 + (row & 1) * 0, base = row * 4 + 3;
    t.set(cx, base - 2, sh[3]); t.set(cx, base - 1, sh[2]); t.set(cx - 1, base, sh[1]); t.set(cx, base, sh[2]); t.set(cx + 1, base, sh[1]);
  }
}

/** Command. Boss seal: a dark slab with a glowing ring and four rune strokes in the seal's colour. */
function seal(t, c) {
  const sh = tones(c, [-0.8, -0.3, 0.3, 0.8]);
  t.each((x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5), a = Math.atan2(y - 7.5, x - 7.5);
    if (d > 4.5 && d < 5.7) return sh[3];
    if (d > 3.8 && d < 4.5) return sh[2];
    if (d < 2.2 && ((x + y) & 1) === 0) return sh[3];
    const spoke = Math.abs(Math.sin(a * 2)) < 0.12 && d > 5.7 && d < 7.6;
    return spoke ? sh[2] : sh[x % 8 === 0 || y % 8 === 0 ? 0 : 1];
  });
  t.set(7, 7, WHITE); t.set(8, 8, WHITE);
}

/** Command. Tome shelf: dark frame, two boards of book spines in moody colours. */
function tomeShelf(t, c, r) {
  const wood = tones(c, [-0.55, -0.1, 0.3]), back = shade(c, -0.5);
  t.each((x, y) => y < 2 || (y > 6 && y < 9) || y > 13 ? wood[y === 0 || y === 7 || y === 8 || y === 15 ? 0 : 2] : back);
  for (const [y0, y1] of [[2, 6], [9, 13]]) paintBooks(t, r, y0, y1, TOME_SPINES, null); // the same rows the shelf model shows (shapes/models.js bookshelfBoxes)
}

/** Command. Keep chest: dark planks, gold straps and a lock plate (side) or a plain lid (top). */
function keepChest(isSide) {
  return (t, c, r) => {
    const sh = tones(c, [-0.55, -0.1, 0.3]), gold = tones([212, 170, 70], [-0.55, 0, 0.5]), f = noise(r, 4);
    t.each((x, y) => sh[(y % 5 === 4 ? 0 : 1) + (f[y * N + x] > 0.72 ? 1 : 0)]);
    for (const sx of [2, 12]) for (let y = 0; y < N; y++) { t.set(sx, y, gold[2]); t.set(sx + 1, y, gold[0]); }
    if (isSide) { t.rect(6, 6, 4, 5, gold[1]); t.rect(6, 6, 4, 1, gold[2]); t.rect(7, 8, 2, 2, [24, 18, 14]); } else t.rect(0, 0, N, 1, gold[1]);
  };
}

/** Command. Lush moss: bright green grain with paler flecks. */
function lushMoss(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: 7, dir: 0.1});
  for (let i = 0; i < 6; i++) t.set(ri(r, N), ri(r, N), lighten(c, 0.45));
}

/** Command. Berry vine (cutout): hanging strands with glowing amber berries. */
function berryVine(t, c, r) {
  const cord = tones([62, 120, 70], [-0.4, 0.1, 0.4]), berry = tones([255, 180, 60], [-0.5, 0, 0.5, 0.9]);
  [[3, 11], [7, 15], [11, 9], [14, 13]].forEach(([x, len], i) => {
    for (let y = 0; y < len - 2; y++) t.set(x + (y % 6 > 2 ? 1 : 0), y, cord[y % 4 ? 0 : 1]);
    const bx = x + ((len - 3) % 6 > 2 ? 1 : 0);
    t.ellipse(bx + 0.5, len - 2, 2.1, 2.3, nd => nd > 0.65 ? berry[1] : nd < 0.12 ? berry[3] : berry[2]);
    if (i % 2) t.set(bx, 4, berry[2]);
  });
  void c; void r;
}

/** Command. Magma rock: dark basalt cells whose borders glow orange. */
function magmaRock(t, c, r) {
  const cl = cells(r, 4), rock = tones([64, 54, 58], [-0.4, 0, 0.3]), glow = tones(c, [-0.3, 0.2, 0.6]);
  t.each((x, y) => {
    const i = y * N + x, edge = cl.d2[i] - cl.d1[i];
    if (edge < 0.7) return glow[2];
    if (edge < 1.3) return glow[0];
    return rock[(cl.id[i] + x + y) % 7 === 0 ? 2 : cl.id[i] % 2];
  });
}

/** Command. Frost rock: pale blue-grey stone laced with white frost veins. */
function frostRock(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: 8});
  const cl = cells(r, 3), f = fbm(r, OCT_FINE);
  t.each((x, y) => { const i = y * N + x; return cl.d2[i] - cl.d1[i] < 0.8 && f[i] > 0.3 ? lighten(c, 0.75) : null; });
}

/** Alpha of a crystal formation tile (one value everywhere, like the other translucent materials; water is 176). */
const XTAL_ALPHA = 176;
/** Widths (px) of the vertical facet bands of a crystal tile, left to right; they add up to the tile width. */
const XTAL_BANDS = [4, 3, 5, 4];
/** Ramp of a crystal tile: deep body, mid body, lit facet edge, shadow edge, vein. Only the vein is bright enough to glow (the shader's glow mask starts at a low luminance). */
const XTAL_D = [-0.62, -0.42, -0.2, 0.28, 0.92];

/**
 * Command. Crystal formation tile: tall translucent facets (a lit left edge, a dark right edge, a deep body) and bright veins in two of the
 * bands. The veins are the only bright texels, so they are the only part that glows. One alpha everywhere.
 */
function xtalFacets(t, c, r) {
  const [body, bodyAlt, edge, , vein] = tones(c, XTAL_D), shadow = tones(c, [-0.78])[0];
  const starts = XTAL_BANDS.map((_, i) => XTAL_BANDS.slice(0, i).reduce((a, w) => a + w, 0));
  const veinBand = 1 + ri(r, 2), gap = 5 + ri(r, 3); // the main vein runs the full height (so stacked blocks continue it) with a two row gap
  t.each((x, y) => {
    const band = starts.findLastIndex(s0 => x >= s0), local = x - starts[band], width = XTAL_BANDS[band];
    if (local === width - 1) return [...shadow, XTAL_ALPHA];
    if (local === 0) return [...edge, XTAL_ALPHA];
    const onVein = (band === veinBand && local === Math.floor(width / 2) && y !== gap && y !== gap + 1) || (band === (veinBand + 2) % XTAL_BANDS.length && local === 1 && y >= 3 && y <= 7);
    return [...(onVein ? vein : band % 2 ? bodyAlt : body), XTAL_ALPHA];
  });
}

/**
 * Query. Tile name to painter for every tile of the biomes-and-enemies blocks.
 *
 * @returns {Record<string, Function>}
 */
export function biomes2TileRecipes() {
  const R = {
    moonturf_top: moonturfTop, moonturf_side: moonturfSide, lumstem_side: lumstemSide, lumstem_top: (t, c, r) => ringTop(t, r, c, shade(c, -0.4)),
    lumgill, sporegrass, lumbell, geode_shell: geodeShell,
    keep_brick: keepBrick, keep_tile: keepTile, keep_trim: keepTrim, chain_link: chainLink, spike_plate: spikePlate,
    lock_brass: lockDoor([[255, 236, 160], [216, 172, 72], [252, 214, 120]]), lock_regent: lockDoor([[236, 200, 255], [150, 92, 214], [200, 150, 255]]),
    seal_keep: seal, seal_spore: seal, seal_geode: seal, seal_spent: seal,
    tome_shelf: tomeShelf, keep_chest_side: keepChest(true), keep_chest_top: keepChest(false),
    lushmoss: lushMoss, berry_vine: berryVine, magmarock: magmaRock, frostrock: frostRock,
  };
  for (const k of ["pink", "violet", "blue"]) R[`lumcap_${k}`] = lumcap;
  for (const k of ["violet", "azure", "jade"]) { R[`crystal_${k}`] = gems.crystal; R[`spike_${k}`] = gems.spike; }
  for (const [k] of XTAL_HUES) R[xtalTile(k)] = xtalFacets;
  return {...R, ...depthsTileRecipes()};
}
