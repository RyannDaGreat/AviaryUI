/**
 * Tile painters of the deep blocks (deep/blockdefs.js), in the house rules of the texture set (textures.js): one base colour per tile,
 * OKLab ramps, calm grain, tiles wrap at 16 px. `deepTileRecipes()` returns tile name -> painter (tile, colour, rng); recipes.js adds them.
 */
import {N, BANDS_FINE, BANDS_ROCK, BANDS_BARK, OCT_SOFT, cells, fbm, grain, rankLevels, ri, shade, tones} from "../textures/core.js";
import {lighten, mix} from "../textures/color.js";
import {crate} from "../textures/built.js";
import {silkTileRecipes, SILK_CUTOUT} from "./silk_tiles.js";
import {geodeTileRecipes, GEODE_BLEND} from "./biomes/geode_tiles.js";
import {cathedralTileRecipes, CATHEDRAL_CUTOUT, CATHEDRAL_BLEND} from "./cathedral_tiles.js";
import {rootTileRecipes, ROOT_CUTOUT, ROOT_BLEND} from "./root_tiles.js";
import {lavaTileRecipes} from "./biomes/lava_tiles.js";
import {ashTileRecipes} from "./biomes/ash_tiles.js";
import {veinTileRecipes} from "./vein_tiles.js";
import {dripTileRecipes} from "./drip_tiles.js";
import {hallTileRecipes} from "./hall_tiles.js";
import {glowcapTileRecipes, GLOWCAP_BLEND} from "./glowcap_tiles.js";
import {saltTileRecipes, SALT_BLEND} from "./biomes/salt_tiles.js";
import {moonTileRecipes, MOON_CUTOUT, MOON_BLEND, tuft} from "./biomes/moon_tiles.js";
import {clayTileRecipes} from "./biomes/clay_tiles.js";
import {fallsTileRecipes, FALLS_BLEND} from "./biomes/falls_tiles.js";
import {glassTileRecipes, GLASS_BLEND} from "./biomes/glass_tiles.js";
import {sporeTileRecipes, SPORE_BLEND} from "./biomes/spore_tiles.js";
import {fieldTileRecipes} from "./biomes/field_tiles.js";
import {orchardTileRecipes, ORCHARD_CUTOUT} from "./biomes/orchard_tiles.js";
import {gardenTileRecipes} from "./biomes/garden_tiles.js";
import {capsTileRecipes} from "./biomes/caps_tiles.js";
import {sinterTileRecipes} from "./biomes/sinter_tiles.js";
import {ribTileRecipes} from "./biomes/rib_tiles.js";
import {spireTileRecipes} from "./biomes/spire_tiles.js";

/** Cinder glass: facets per tile (k x k Voronoi), the ramp of a facet from its dark middle to its lit rim, and the glints per tile. */
const FACETS = 4, GLASS_D = [-0.5, -0.32, -0.12, 0.18], GLINTS = 3;
/** Violet the lit rims lean toward (volcanic glass shows a cold sheen), and how far. */
const SHEEN = [150, 130, 190], SHEEN_MIX = 0.35;
/** Ash: grain contrast, and the dark and pale flecks per tile. */
const ASH_STD = 5, ASH_DARK = 7, ASH_PALE = 5;

/**
 * Pure function (builds painters). Dark curved facets (conchoidal breaks), each lit toward one rim with a cold violet sheen, and a few glints: cinder glass and obsidian.
 *
 * @param {number} facets - Voronoi cells per tile side @param {number[]} tone - the four tone offsets of a facet, dark middle to lit rim @param {number} glints - glints per tile
 * @returns {Function} painter (tile: import("../textures/core.js").Pixmap, colour: number[], rng: () => number)
 */
const glassPainter = (facets, tone, glints) => (t, c, r) => {
  const cl = cells(r, facets), sh = tones(c, tone).map((col, i) => i >= 2 ? mix(col, SHEEN, SHEEN_MIX) : col);
  const lean = cl.pts.map(() => r() * Math.PI * 2);
  t.each((x, y) => {
    const i = y * N + x, [px, py] = cl.pts[cl.id[i]], a = lean[cl.id[i]];
    const side = ((x + 0.5 - px) * Math.cos(a) + (y + 0.5 - py) * Math.sin(a)) / (N / facets), edge = cl.d2[i] - cl.d1[i];
    if (edge < 0.6) return sh[0];
    return sh[Math.max(0, Math.min(3, Math.floor(1.5 + side * 2.2 + (edge < 1.4 ? 0.8 : 0))))];
  });
  for (let g = 0; g < glints; g++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, lighten(SHEEN, 0.5)); t.set(x + 1, y, sh[3]); }
};
const cinderGlass = glassPainter(FACETS, GLASS_D, GLINTS);

/** Obsidian: the same glass in fewer, broader facets, blacker, with two glints (it breaks in big smooth shells). */
const OBSIDIAN_FACETS = 3, OBSIDIAN_D = [-0.62, -0.48, -0.28, 0.08], OBSIDIAN_GLINTS = 2;
const obsidian = glassPainter(OBSIDIAN_FACETS, OBSIDIAN_D, OBSIDIAN_GLINTS);

/**
 * Command. Ash: fine soft grey grain with dark cinder flecks and a few pale ones.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function ash(t, c, r) {
  const g = grain(t, r, c, {bands: BANDS_FINE, std: ASH_STD});
  for (let i = 0; i < ASH_DARK; i++) t.set(ri(r, N), ri(r, N), g.sh[0]);
  for (let i = 0; i < ASH_PALE; i++) t.set(ri(r, N), ri(r, N), g.sh[g.sh.length - 1]);
}

/** Grey ash (Ash Dunes): the ash tile with wind ripples, one every RIPPLE_EVERY rows, a darker line over a paler one. */
const RIPPLE_EVERY = 5;

/**
 * Command. Grey ash: pale ash grain with wind ripples running across the tile.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function greyAsh(t, c, r) {
  ash(t, c, r);
  const dark = tones(c, [-0.35])[0], pale = tones(c, [0.4])[0], phase = ri(r, RIPPLE_EVERY);
  for (let y = phase; y < N; y += RIPPLE_EVERY) for (let x = 0; x < N; x++) {
    const bend = Math.round(Math.sin((x / N) * Math.PI * 2) * 1.2);
    if (r() < 0.75) t.set(x, (y + bend + N) % N, dark);
    if (r() < 0.6) t.set(x, (y + bend + 1 + N) % N, pale);
  }
}

/** Ashbloom: the petal count of its head and the ember dots at its heart. */
const BLOOM_PETALS = 5;

/**
 * Command. Ashbloom (a plant, cutout): a thin grey stem, two small leaves and a head of pale petals round an ember-orange heart.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function ashbloom(t, c, r) {
  const petal = tones(c, [-0.45, -0.15, 0.15, 0.45]), stem = tones([104, 108, 96], [-0.4, 0, 0.3]);
  for (let k = 0; k < 9; k++) { t.set(7, 15 - k, stem[1]); t.set(8, 15 - k, stem[0]); }
  t.line(7, 13, 3, 10, stem[1]); t.line(8, 11, 12, 8, stem[2]);
  for (let k = 0; k < BLOOM_PETALS; k++) {
    const a = (k / BLOOM_PETALS) * Math.PI * 2 - Math.PI / 2, x = 8 + Math.cos(a) * 3.4, y = 5 + Math.sin(a) * 3.4;
    t.ellipse(x, y, 2.4, 2.4, (nd, dx, dy) => nd > 0.7 ? petal[0] : dy < 0 ? petal[3] : petal[2]);
  }
  t.ellipse(8, 5, 1.8, 1.8, nd => nd > 0.5 ? [196, 104, 52] : [244, 168, 84]);
  if (r() < 0.5) t.set(8, 5, [252, 214, 130]);
}

/** Delta slate: seams per tile, the share of a seam that is broken, and the grain contrast. */
const SLATE_SEAMS = 4, SEAM_BROKEN = 0.2, SLATE_STD = 7;

/**
 * Command. Delta slate: black slate in thin horizontal layers, with pale seams between them.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function deltaSlate(t, c, r) {
  const g = grain(t, r, c, {bands: BANDS_ROCK, std: SLATE_STD, dir: -1});
  const seam = tones(c, [0.5])[0], low = g.sh[0];
  for (let k = 0; k < SLATE_SEAMS; k++) {
    const y = Math.floor((k + 0.25 + 0.5 * r()) * (N / SLATE_SEAMS));
    for (let x = 0; x < N; x++) { if (r() < SEAM_BROKEN) continue; t.set(x, y, seam); t.set(x, (y + 1) % N, low); }
  }
}

/** Pearl bed: sand grain with pearls, each a 2 x 2 bead (a pale core, a lit top left, a shaded bottom right). */
const PEARLS = 5, PEARL_WHITE = [238, 234, 240];

/**
 * Command. Pearl bed: fine pale sand with a few small pearls pressed into it.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function pearlBed(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: ASH_STD});
  const bead = tones(PEARL_WHITE, [-0.3, 0, 0.3]);
  for (let i = 0; i < PEARLS; i++) {
    const x = ri(r, N), y = ri(r, N);
    t.set(x, y, bead[2]); t.set(x + 1, y, bead[1]); t.set(x, y + 1, bead[1]); t.set(x + 1, y + 1, bead[0]);
  }
}

/** Lanternweed: stalks per tile and the bulbs' size (pixels across). */
const WEED_STALKS = 3, BULB_SIZE = 1.9;

/**
 * Command. Lanternweed (a plant, cutout): thin dark green stalks curving up, each tipped with a small glowing bulb.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function lanternweed(t, c, r) {
  const stalk = tones([46, 110, 92], [-0.4, 0, 0.3]), glow = tones(c, [0, 0.4, 0.8]);
  for (let s = 0; s < WEED_STALKS; s++) {
    const x0 = 3 + s * 5 + ri(r, 2), lean = (s - 1) * 2, top = 2 + ri(r, 4);
    for (let y = 15; y > top; y--) { const x = Math.round(x0 + lean * (15 - y) / (15 - top)); t.set(x, y, stalk[1]); t.set(x + 1, y, stalk[0]); }
    const bx = Math.round(x0 + lean);
    t.ellipse(bx + 0.5, top, BULB_SIZE, BULB_SIZE, nd => nd > 0.6 ? glow[0] : nd > 0.25 ? glow[1] : glow[2]);
  }
}

/** Root mat: strands per tile (each a band this many rows tall), and the swing of a strand (pixels). */
const STRAND_ROWS = 4, STRAND_SWING = 1.6;

/**
 * Command. Root mat: four woven bands of brown root, each strand a wave that goes over and under the next.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function rootMat(t, c, r) {
  const g = grain(t, r, c, {bands: BANDS_BARK, std: 8, dir: 1}), lit = tones(c, [0.35])[0], dark = tones(c, [-0.5])[0];
  for (let band = 0; band < N / STRAND_ROWS; band++) {
    const phase = r() * Math.PI * 2, y0 = band * STRAND_ROWS;
    for (let x = 0; x < N; x++) {
      const y = y0 + 1 + Math.round(Math.sin((x / N) * Math.PI * 2 * 2 + phase) * STRAND_SWING * 0.5);
      t.set(x, (y + N) % N, Math.sin((x / N) * Math.PI * 4 + phase) > 0 ? lit : g.sh[1]);
      t.set(x, (y + 1 + N) % N, dark);
    }
  }
}

/** Lodestone: pale magnetite flecks per tile and the length of a vein streak. */
const LODE_FLECKS = 9, LODE_STREAKS = 3;

/**
 * Command. Lodestone: dark blue-grey rock with a few pale magnetite flecks and thin lighter streaks.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function lodestone(t, c, r) {
  const g = grain(t, r, c, {bands: BANDS_ROCK, std: ASH_STD}), fleck = tones(c, [0.7])[0];
  for (let i = 0; i < LODE_FLECKS; i++) t.set(ri(r, N), ri(r, N), fleck);
  for (let s = 0; s < LODE_STREAKS; s++) { const x = ri(r, N), y = ri(r, N), len = 3 + ri(r, 4); for (let k = 0; k < len; k++) t.set(x + k, y + (k >> 1), g.sh[4] ?? fleck); }
}

/** Ore lichen: patches per tile (radius in pixels) and the ore flecks on them. */
const LICHEN_PATCHES = 5, LICHEN_RADIUS = 2.4, LICHEN_FLECKS = 5, ORE_FLECK = [214, 140, 82];

/**
 * Command. Ore lichen (a plant, cutout): flat grey-green patches low on the tile, flecked with copper.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function oreLichen(t, c, r) {
  const body = tones(c, [-0.4, 0, 0.35]);
  for (let i = 0; i < LICHEN_PATCHES; i++) {
    const x = 2 + ri(r, 12), y = 9 + ri(r, 6);
    t.ellipse(x, y, LICHEN_RADIUS, LICHEN_RADIUS * 0.7, nd => nd > 0.65 ? body[0] : nd > 0.3 ? body[1] : body[2]);
  }
  for (let i = 0; i < LICHEN_FLECKS; i++) { const x = 2 + ri(r, 12), y = 9 + ri(r, 6); if (t.get(x, y)[3] !== 0) t.set(x, y, ORE_FLECK); }
}

/** Thin salt crust: cracks per tile and the share of the tile that is a darker grey patch. */
const CRUST_CRACKS = 5;

/**
 * Command. Thin salt crust: salt grain in a dull pink-grey (darker than solid salt), with a net of fine cracks, so the patch reads as hollow.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function saltCrust(t, c, r) {
  const g = grain(t, r, c, {bands: BANDS_FINE, std: ASH_STD}), crack = tones(c, [-0.7])[0];
  for (let i = 0; i < CRUST_CRACKS; i++) { let x = ri(r, N), y = ri(r, N); for (let k = 0; k < 7 + ri(r, 5); k++) { t.set(x, y, k % 3 ? crack : g.sh[1]); x += ri(r, 3) - 1; y += ri(r, 2); } }
}

/** Ash soil: ember specks per tile and their colour. */
const SOIL_EMBERS = 6, EMBER = [214, 110, 54];

/**
 * Command. Ash soil: fine dark grey-brown soil with a few warm ember specks.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function ashsoil(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: ASH_STD});
  for (let i = 0; i < SOIL_EMBERS; i++) t.set(ri(r, N), ri(r, N), mix(EMBER, c, 0.25 + 0.5 * r()));
}

/** Hex stone: crack lines per tile (vertical, as a column's faces are) and the share of the width between them. */
const HEX_CRACKS = 3;

/**
 * Command. Hex stone: dark basalt grain with thin vertical cracks (the faces of a column), a lighter strip beside each.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function hexstone(t, c, r) {
  const g = grain(t, r, c, {bands: BANDS_ROCK, std: ASH_STD, dir: 1}), dark = tones(c, [-0.7])[0], lit = tones(c, [0.3])[0];
  for (let i = 0; i < HEX_CRACKS; i++) { const x = (i * 5 + ri(r, 3)) % N; for (let y = 0; y < N; y++) { t.set(x, y, y % 5 === 4 ? g.sh[1] : dark); t.set(x + 1, y, lit); } }
}

/** Glowworm thread: strands per tile, the rows between beads, and the shade steps of a strand (dark silk to the lit bead). */
const THREAD_STRANDS = 2, THREAD_BEAD_EVERY = 4, THREAD_SILK = [-0.9, -0.7], THREAD_BEAD = [0.4, 1];

/**
 * Command. Glowworm thread (a hanging block, cutout): a few thin strands of dark silk from the top edge, each one beaded with a single glowing dot every few rows.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - the glow colour @param {() => number} r
 */
function glowThread(t, c, r) {
  const silk = tones(c, THREAD_SILK), bead = tones(c, THREAD_BEAD);
  for (let s = 0; s < THREAD_STRANDS; s++) {
    const x = 3 + s * 8 + ri(r, 3), length = 10 + ri(r, 5), phase = ri(r, THREAD_BEAD_EVERY);
    for (let y = 0; y < length; y++) {
      const beaded = (y + phase) % THREAD_BEAD_EVERY === THREAD_BEAD_EVERY - 1 || y === length - 1;
      t.set(x, y, beaded ? bead[1] : silk[y % 2]);
    }
    t.set(x, length, bead[0]); // a faint halo under the last bead
  }
}

/** Flowstone: wet bands per tile, how far a band waves across the tile (rows), and the share of the tile's pixels that are a darker pit. */
const FLOW_BANDS = 4, FLOW_WAVE = 2.2, FLOW_PITS = 0.012;

/**
 * Command. Flowstone: pale limestone grain with soft wavy bands running across it (water laid it down in sheets), a dark seam on the lower edge of each band, and a few pits.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - base colour (cream) @param {() => number} r
 */
function flowstone(t, c, r) {
  const g = grain(t, r, c, {bands: BANDS_FINE, std: ASH_STD}), [seam, glaze] = tones(c, [-0.4, 0.3]), phase = r() * Math.PI * 2, wave = Math.PI * 2 / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const s = Math.sin((y + FLOW_WAVE * Math.sin(x * wave * 2 + phase)) * wave * FLOW_BANDS);
    if (s > 0.92) t.set(x, y, seam); else if (s > 0.55) t.set(x, y, glaze);
    else if (r() < FLOW_PITS) t.set(x, y, g.sh[0]);
  }
}

/** Snare line: strands per tile, rows between the glue beads, the tone offsets of the silk and of the bead (dark, lit). */
const SNARE_STRANDS = 3, SNARE_BEAD_EVERY = 3, SNARE_SILK = [-0.6, -0.4], SNARE_BEAD = [0.5, 1];

/**
 * Command. Snare line (a hanging block, cutout): three strands of pale silk from the top edge, each beaded with a glossy drop of glue every few rows (a two pixel bead on the thread).
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - the line's colour @param {() => number} r
 */
function glowSnare(t, c, r) {
  const silk = tones(c, SNARE_SILK), bead = tones(c, SNARE_BEAD);
  for (let s = 0; s < SNARE_STRANDS; s++) {
    const x = 1 + s * 5 + ri(r, 3), phase = ri(r, SNARE_BEAD_EVERY);
    for (let y = 0; y < N; y++) {
      const beaded = (y + phase) % SNARE_BEAD_EVERY === SNARE_BEAD_EVERY - 1;
      t.set(x, y, beaded ? bead[1] : silk[y % 2]);
      if (beaded) t.set(x + 1, y, bead[0]);
    }
  }
}

/** Glacier ice: one alpha (translucent, like every ice), the tone offsets of its three levels, and the alpha. */
const GLACIER_D = [-0.16, 0, 0.14], GLACIER_ALPHA = 200, GLACIER_CELLS = 3, GLACIER_CRACK = 0.82;

/**
 * Command. Glacier ice: deep blue, a soft cloudy fill with faint cracks between large cells, one alpha, no bright dots (Lake Ice uses the same tile in a paler colour).
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - base colour @param {() => number} r - rng
 */
function glacierIce(t, c, r) {
  const cl = cells(r, GLACIER_CELLS), f = fbm(r, OCT_SOFT), lv = rankLevels(f, [0.25, 0.55, 0.2]), sh = tones(c, GLACIER_D);
  t.each((x, y) => {
    const i = y * N + x, crack = cl.d2[i] - cl.d1[i] < 0.7 && f[i] > 0.3;
    return [...(crack ? shade(c, GLACIER_CRACK) : sh[lv[i]]), GLACIER_ALPHA];
  });
}

/** Frozen waterfall: the alpha, and the tone offsets of a strand from dark to bright (a strand wraps over the tile edge, so tiles stack). */
const FALL_ALPHA = 176, FALL_D = [-0.2, 0, 0.2, 0.4];

/**
 * Command. Frozen waterfall: vertical strands of pale ice, each column its own tone and with bright beads that run down it, as water streaks when it freezes mid-fall.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function frozenFall(t, c, r) {
  const sh = tones(c, FALL_D), tone = Array.from({length: N}, () => Math.min(2, ri(r, 3)));
  for (let x = 1; x < N; x++) if (r() < 0.35) tone[x] = tone[x - 1]; // neighbouring columns often share a tone: strands are two or three wide
  t.each((x, y) => [...sh[tone[x]], FALL_ALPHA]);
  for (let x = 0; x < N; x++) if (r() < 0.45) { const y0 = ri(r, N), len = 2 + ri(r, 5); for (let k = 0; k < len; k++) t.set(x, (y0 + k) % N, sh[3], FALL_ALPHA); }
}

/** Frozen fur: strokes per tile, their length range (pixels), and the share of strokes that are frost (white) rather than lit or dark hair. */
const FUR_STROKES = 70, FUR_LENGTH = [2, 4], FUR_FROST = 0.1;

/**
 * Command. Frozen fur: a dark brown base, long vertical hair strokes in lit and dark browns, and a few white flecks of frost.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function frozenFur(t, c, r) {
  grain(t, r, c, {bands: BANDS_BARK, std: 4, dir: 1});
  const lit = tones(c, [0.3, 0.55]), dark = tones(c, [-0.4, -0.6]);
  for (let i = 0; i < FUR_STROKES; i++) {
    const x = ri(r, N), y = ri(r, N), len = FUR_LENGTH[0] + ri(r, FUR_LENGTH[1] - FUR_LENGTH[0] + 1), roll = r(), col = roll < FUR_FROST ? [226, 238, 248] : roll < 0.55 ? lit[ri(r, 2)] : dark[ri(r, 2)];
    for (let k = 0; k < len; k++) t.set(x, (y + k) % N, col);
  }
}

/** Fossil stone: the shell's radius in pixels, and the ribs of it (rings per shell). */
const FOSSIL_RADIUS = 5.5;

/**
 * Command. Fossil stone: grey rock grain with the print of a shell: a lighter spiral of rings round a dark middle, and a few chips.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function fossilStone(t, c, r) {
  const g = grain(t, r, c, {bands: BANDS_ROCK, std: ASH_STD}), rib = tones(c, [0.55, -0.55]);
  const x = 5 + ri(r, 6), y = 5 + ri(r, 6);
  t.ellipse(x, y, FOSSIL_RADIUS, FOSSIL_RADIUS * 0.85, nd => nd > 0.85 ? rib[1] : nd > 0.7 ? rib[0] : nd > 0.55 ? g.sh[1] : nd > 0.4 ? rib[0] : nd > 0.25 ? g.sh[1] : rib[1]);
}

/** Hoard chest: the gold of its lock and bands, and the two tone offsets of the gold (shade, lit). */
const HOARD_GOLD = [214, 170, 60], HOARD_GOLD_TONES = [-0.45, 0.25];

/**
 * Command. Hoard chest side: a dark braced crate with a gold lock plate in the middle (a dark keyhole in it).
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - base colour (dark wood) @param {() => number} r
 */
function hoardSide(t, c, r) {
  crate(t, c, r, true);
  const [shade, lit] = tones(HOARD_GOLD, HOARD_GOLD_TONES);
  t.rect(6, 5, 4, 5, shade); t.rect(6, 5, 4, 1, lit); t.rect(7, 6, 2, 3, mix(shade, [0, 0, 0], 0.6));
}

/** Command. Hoard chest top: the dark lid with a gold band across it. @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function hoardTop(t, c, r) {
  crate(t, c, r, false);
  const [shade, lit] = tones(HOARD_GOLD, HOARD_GOLD_TONES);
  t.rect(6, 2, 4, 12, shade); t.rect(6, 2, 1, 12, lit);
}

/** Light shaft: the alpha of its edge and of its middle (0..255), and the pixels a streak is across (the shaft is a faint column, brighter in the middle, with soft vertical streaks). */
const SHAFT_ALPHA = [34, 96], SHAFT_STREAK = 1.7;
/** The shaft's alpha comes in this many steps: a blend tile keeps at most 3 alpha values (tests/transparency.mjs MAX_BLEND_ALPHAS). */
const SHAFT_STEPS = 3;

/**
 * Command. Light shaft: a pale column, clearer at the edges, with a few vertical streaks.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - base colour @param {() => number} r
 */
function lightShaft(t, c) {
  t.each(x => {
    const centre = 1 - Math.abs(x - (N - 1) / 2) / (N / 2), streak = (Math.sin(x * SHAFT_STREAK) + 1) / 2;
    const step = Math.min(SHAFT_STEPS - 1, Math.floor(centre * (0.6 + 0.4 * streak) * SHAFT_STEPS)); // 0 .. SHAFT_STEPS - 1
    return [...c, Math.round(SHAFT_ALPHA[0] + (SHAFT_ALPHA[1] - SHAFT_ALPHA[0]) * step / (SHAFT_STEPS - 1))];
  });
}

/** The metal of the Bandit Strongbox (iron grey) and of the Smuggler Cache (teal), as colours; both use HOARD_GOLD_TONES for their shade and lit offsets. */
const STRONGBOX_METAL = [150, 156, 166], CACHE_METAL = [70, 170, 170];

/**
 * Pure function (builds painters). A banded chest face: the hoard chest's lock plate in another metal. `top` gives the lid with its band.
 *
 * @param {number[]} metal - rgb of the lock and bands @param {boolean} top
 * @returns {Function} painter (tile, colour, rng)
 */
const bandedChest = (metal, top) => (t, c, r) => {
  crate(t, c, r, !top);
  const [shade, lit] = tones(metal, HOARD_GOLD_TONES);
  if (top) { t.rect(6, 2, 4, 12, shade); t.rect(6, 2, 1, 12, lit); return; }
  t.rect(6, 5, 4, 5, shade); t.rect(6, 5, 4, 1, lit); t.rect(7, 6, 2, 3, mix(shade, [0, 0, 0], 0.6));
};

/** The red of the Cult Altar's mark, and its two tone offsets (shade, lit). */
const ALTAR_RED = [170, 40, 56], ALTAR_TONES = [-0.3, 0.25];
/** The altar's mark on its side: a cross of bars (width, length) with a darker middle; on its top, a ring (inner and outer radius in pixels). */
const MARK = {bar: 2, length: 8, ringIn: 4.5, ringOut: 6};

/** Command. Altar side: black stone with a red cross-shaped mark. @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function altarSide(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: ASH_STD});
  const [shade, lit] = tones(ALTAR_RED, ALTAR_TONES), at = (N - MARK.bar) / 2, from = (N - MARK.length) / 2;
  t.rect(at, from, MARK.bar, MARK.length, lit); t.rect(from, at, MARK.length, MARK.bar, lit); t.rect(at, at, MARK.bar, MARK.bar, shade);
}

/** Command. Altar top: black stone with a red ring. @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function altarTop(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: ASH_STD});
  const [, lit] = tones(ALTAR_RED, ALTAR_TONES);
  t.each((x, y) => { const d = Math.hypot(x - (N - 1) / 2, y - (N - 1) / 2); return d > MARK.ringIn && d < MARK.ringOut ? lit : null; });
}

/** Skull wall: a skull is SKULL_W x SKULL_H pixels, one per SKULL_CELL pixels with a gap of dark earth, the second row shifted by half a cell (like bricks); the eye sockets are black. */
const SKULL_W = 7, SKULL_CELL = 8, SOCKET = [14, 12, 10];
/** The skull drawn as rows of text: # bone, o socket, . left alone (the earth shows). */
const SKULL = [".#####.", "#######", "#oo#oo#", "#oo#oo#", "###.###", ".#####.", "..#.#.."];
/** Shade offsets of the three thirds of a skull (top lit, middle, bottom shaded) and of the packed earth between skulls. */
const SKULL_TONES = [0.2, 0, -0.25], EARTH_TONE = -0.7;

/**
 * Command. Skull wall: two rows of skulls stacked like bricks over dark earth, each skull a little lighter or darker than the next.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - base colour (bone) @param {() => number} r
 */
function skullWall(t, c, r) {
  t.rect(0, 0, N, N, tones(c, [EARTH_TONE])[0]);
  for (let row = 0; row < N / SKULL_CELL; row++) for (let col = 0; col < N / SKULL_CELL; col++) {
    const x0 = col * SKULL_CELL + (row % 2 ? SKULL_CELL / 2 : 0), y0 = row * SKULL_CELL, shades = tones(c, SKULL_TONES, 0.6 + r() * 0.8);
    SKULL.forEach((line, y) => [...line].forEach((ch, x) => { if (ch !== ".") t.set(x0 + x, y0 + y, ch === "o" ? SOCKET : shades[y < 2 ? 0 : y < 5 ? 1 : 2]); }));
  }
}

/** Bone throne: the cushion red, its gold trim, and the carved side (bone with a dark rib line every RIB_EVERY rows). */
const CUSHION_RED = [120, 24, 40], THRONE_GOLD = [214, 170, 60], RIB_EVERY = 4;

/** Command. Bone throne top: a deep red cushion with a gold border. @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function throneTop(t, c, r) {
  const [shade, lit] = tones(CUSHION_RED, [-0.3, 0.2]), [, gold] = tones(THRONE_GOLD, HOARD_GOLD_TONES);
  t.each(() => (r() < 0.5 ? shade : CUSHION_RED));
  for (let i = 0; i < N; i++) { t.set(i, 0, gold); t.set(i, N - 1, gold); t.set(0, i, gold); t.set(N - 1, i, gold); }
  t.set(N / 2, N / 2, lit); t.set(N / 2 - 1, N / 2 - 1, lit);
}

/** Command. Bone throne side: pale bone with dark rib lines and a gold stud at each corner. @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function throneSide(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: ASH_STD});
  const dark = tones(c, [-0.5])[0], [, gold] = tones(THRONE_GOLD, HOARD_GOLD_TONES);
  for (let y = 1; y < N; y += RIB_EVERY) for (let x = 0; x < N; x++) if (x % 8 !== 3) t.set(x, y, dark);
  for (const [x, y] of [[1, 1], [N - 2, 1], [1, N - 2], [N - 2, N - 2]]) t.set(x, y, gold);
}

/** Soul brazier: the iron of the bowl, the fire colour, and the glow that fills the top. */
const BRAZIER_IRON = [48, 52, 60], SOUL_FIRE = [96, 240, 200];

/** Command. Soul brazier side: dark iron with a few rivets. @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function brazierSide(t, c, r) {
  grain(t, r, BRAZIER_IRON, {bands: BANDS_FINE, std: ASH_STD});
  const [, hi] = tones(BRAZIER_IRON, [-0.2, 0.4]);
  for (let x = 1; x < N; x += 4) t.set(x, 2, hi);
}

/** Command. Soul brazier top: a bed of teal fire, brighter in the middle. @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function brazierTop(t, c, r) {
  t.each((x, y) => { const d = Math.hypot(x - (N - 1) / 2, y - (N - 1) / 2) / (N / 2); return tones(SOUL_FIRE, [-0.45, -0.2, 0.1, 0.4])[Math.max(0, Math.min(3, Math.floor((1 - d) * 3 + r() * 1.4)))]; });
}

/** The deep tiles that are cutouts (alpha exactly 0 or 255; textures.js adds them to its CUTOUT set): plants. */
export const DEEP_CUTOUT = ["ashbloom", "lanternweed", "ore_lichen", "silverblade", "glow_thread", "glow_snare", ...MOON_CUTOUT, ...SILK_CUTOUT, ...CATHEDRAL_CUTOUT, ...ROOT_CUTOUT, ...ORCHARD_CUTOUT];
/** The deep tiles that are alpha-blended (textures.js adds them to its BLEND set): the light shaft, glacier ice and the frozen fall. */
export const DEEP_BLEND = ["light_shaft", "glacier_ice", "frozen_fall", "lake_ice", ...GEODE_BLEND, ...CATHEDRAL_BLEND, ...ROOT_BLEND, ...GLOWCAP_BLEND, ...MOON_BLEND, ...SALT_BLEND, ...FALLS_BLEND, ...GLASS_BLEND, ...SPORE_BLEND];

/**
 * Query. Tile name to painter for every tile of the deep blocks.
 *
 * @returns {Record<string, Function>}
 */
export function deepTileRecipes() {
  return {cinder_glass: cinderGlass, ash, grey_ash: greyAsh, ashbloom, delta_slate: deltaSlate, pearl_bed: pearlBed, lanternweed, root_mat: rootMat, lodestone, ore_lichen: oreLichen, salt_crust: saltCrust, silverblade: tuft, ashsoil, hexstone, glow_thread: glowThread, glow_snare: glowSnare, flowstone, fossil_stone: fossilStone, glacier_ice: glacierIce, lake_ice: glacierIce, frozen_fall: frozenFall, frozen_fur: frozenFur, obsidian, hoard_chest_side: hoardSide, hoard_chest_top: hoardTop, light_shaft: lightShaft,
    strongbox_side: bandedChest(STRONGBOX_METAL, false), strongbox_top: bandedChest(STRONGBOX_METAL, true), cache_side: bandedChest(CACHE_METAL, false), cache_top: bandedChest(CACHE_METAL, true),
    altar_side: altarSide, altar_top: altarTop,
    skull_wall: skullWall, throne_top: throneTop, throne_side: throneSide, brazier_side: brazierSide, brazier_top: brazierTop, ...silkTileRecipes(), ...geodeTileRecipes(), ...cathedralTileRecipes(), ...rootTileRecipes(), ...lavaTileRecipes(), ...veinTileRecipes(), ...dripTileRecipes(), ...hallTileRecipes(), ...glowcapTileRecipes(), ...saltTileRecipes(), ...fallsTileRecipes(), ...glassTileRecipes(), ...sporeTileRecipes(), ...capsTileRecipes(), ...fieldTileRecipes(), ...orchardTileRecipes(), ...gardenTileRecipes(), ...sinterTileRecipes(), ...ashTileRecipes(), ...ribTileRecipes(), ...moonTileRecipes(), ...clayTileRecipes(), ...spireTileRecipes()};
}
