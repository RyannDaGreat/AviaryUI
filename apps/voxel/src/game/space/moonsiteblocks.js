/**
 * The blocks of the Moon's hardware sites (space/moonsites.js): crinkled gold foil, a matte lander panel, a black radiator panel, a thin solar cell
 * plate, the worn hull of an old probe and the sample capsule's hatch. They are registered apart from space/blocks.js and moonblocks.js because the registries only ever grow at their
 * ends (blocks.js and items.js call `registerSiteBlocks` and `registerSiteItems` at their very end). Every block is `late` and `noItem`: the items are
 * made in `registerSiteItems`, never by the block-item loop. The 16 x 16 tile painters plug into textures/recipes.js through `siteTileRecipes`.
 * Everything else on a site is an older block (hull_plate, iron_plate, glass, lantern, ladders, fence, fluff, regolith_dark).
 */
import {mix, lighten, darken} from "../textures/color.js";

/** Colours: gold foil, lander panel (matte white), radiator (near black), solar cell (deep blue), capsule hatch (scorched metal). */
const FOIL = [201, 162, 74], PANEL = [214, 215, 217], RADIATOR = [34, 36, 42], CELL = [30, 48, 104], HATCH = [88, 76, 70], BAR = [150, 160, 175];
/** An old probe's hull: its brown, and how many flakes of gold and patches of rust a tile shows. */
const OLD = [96, 78, 52], OLD_FLAKES = 14, OLD_RUST = 3;
/** Foil: creases drawn on a tile (count) and the longest one (pixels). Panel: the pixel row and column of the seams. */
const CREASES = 16, CREASE_LONGEST = 5, SEAM = 8;
/** Solar cell: pixels between two bus bars. Radiator: pixels between two louvres. */
const BAR_GAP = 4, LOUVRE_GAP = 2;
/** The solar plate is this many sixteenths thick (a thin plate: a row of them steps up in a tilt). */
const CELL_THICK = 3;
/** Loot table of the sample capsule's hatch (space/moonloot.js). */
const HATCH_LOOT = "moon_sample";

const painters = {
  site_gold_foil: (t, c, r) => {
    t.each(() => mix(FOIL, lighten(FOIL, 0.25), r() * 0.6));
    for (let k = 0; k < CREASES; k++) { // crumpled creases: short diagonal strokes, a bright edge and a dark one beside it
      let x = (r() * 16) | 0, y = (r() * 16) | 0;
      const len = 2 + ((r() * (CREASE_LONGEST - 1)) | 0), dx = r() < 0.5 ? 1 : -1;
      for (let s = 0; s < len; s++) { t.set((x + 16) % 16, (y + 16) % 16, lighten(FOIL, 0.45)); t.set((x + 17) % 16, (y + 16) % 16, darken(FOIL, 0.3)); x += dx; y += 1; }
    }
  },
  site_lander_panel: (t, c, r) => {
    t.each(() => mix(PANEL, darken(PANEL, 0.08), r() * 0.5));
    t.rect(0, SEAM, 16, 1, darken(PANEL, 0.3)); t.rect(SEAM, 0, 1, 16, darken(PANEL, 0.3));
    for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14], [1, SEAM + 1], [14, SEAM + 1], [SEAM + 1, 1], [SEAM + 1, 14]]) t.set(x, y, darken(PANEL, 0.45));
    t.rect(0, 0, 16, 1, lighten(PANEL, 0.4)); t.rect(0, 0, 1, 16, lighten(PANEL, 0.4)); // a lit edge on two sides, so a wall of panels reads as plates
  },
  site_radiator: (t, c, r) => {
    t.each((x, y) => (y % LOUVRE_GAP === 0 ? lighten(RADIATOR, 0.12 + 0.05 * r()) : mix(RADIATOR, darken(RADIATOR, 0.3), r() * 0.5)));
    t.rect(0, 0, 16, 1, lighten(RADIATOR, 0.3)); t.rect(0, 15, 16, 1, darken(RADIATOR, 0.4));
  },
  site_solar_cell: (t, c, r) => {
    t.each((x, y) => (x % BAR_GAP === 0 || y % BAR_GAP === 0 ? mix(CELL, [190, 200, 215], 0.45) : mix(CELL, lighten(CELL, 0.25), (x + y) / 40 + r() * 0.1)));
    t.rect(0, 0, 16, 1, BAR); t.rect(0, 15, 16, 1, BAR); t.rect(0, 0, 1, 16, BAR); t.rect(15, 0, 1, 16, BAR);
  },
  site_old_hull: (t, c, r) => { // foil gone dark and brittle: brown, with flakes of gold left and rust-coloured patches
    t.each(() => mix(OLD, darken(OLD, 0.35), r() * 0.8));
    for (let k = 0; k < OLD_FLAKES; k++) t.rect((r() * 14) | 0, (r() * 14) | 0, 1 + ((r() * 2) | 0), 1, mix(FOIL, OLD, 0.5));
    for (let k = 0; k < OLD_RUST; k++) t.rect((r() * 13) | 0, (r() * 13) | 0, 2 + ((r() * 3) | 0), 2, [112, 62, 36]);
    t.rect(0, 0, 16, 1, darken(OLD, 0.4)); t.rect(0, 0, 1, 16, darken(OLD, 0.4));
  },
  site_hatch: (t, c, r) => {
    t.each(() => mix(HATCH, darken(HATCH, 0.4), r() * 0.7)); // scorched: soot patches over the metal
    t.rect(1, 1, 14, 14, darken(HATCH, 0.2)); t.rect(2, 2, 12, 12, HATCH);
    t.rect(5, 5, 6, 6, darken(HATCH, 0.35)); t.rect(6, 6, 4, 4, lighten(HATCH, 0.3)); t.rect(7, 7, 2, 2, darken(HATCH, 0.5)); // the round handle, drawn square like everything else
    t.rect(2, 2, 2, 1, lighten(HATCH, 0.4));
  },
};

/** Pure function (builds painters). Every tile painter of the hardware sites. */
export const siteTileRecipes = () => ({...painters});

/**
 * Command. Registers the blocks of the Moon's hardware sites (appends to the registry).
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerSiteBlocks(def) {
  const own = {late: true, noItem: true, siteItem: true, tool: "pick", sound: "metal", cat: "build"};
  def("gold_foil", "Gold Foil", "site_gold_foil", {...own, hardness: 1.2, color: "#c9a24a", shiny: true, desc: "Crinkled gold foil, the wrapping of a lander. It keeps heat out."});
  def("lander_panel", "Lander Panel", "site_lander_panel", {...own, hardness: 1.5, color: "#d6d7d9", desc: "A matte white panel with riveted seams, the skin of a lander."});
  def("radiator_panel", "Radiator Panel", "site_radiator", {...own, hardness: 1.5, color: "#22242a", desc: "A black panel with fine louvres. It sheds heat into the dark."});
  def("solar_cell", "Solar Cell Plate", {top: "site_solar_cell", bottom: "hull_dark", side: "hull_dark"}, {...own, shape: "box", boxes: [[0, 0, 0, 16, CELL_THICK, 16]], opaque: false, lightBlock: 0, hardness: 0.8, color: "#1e3068", desc: "A thin plate of blue cells. Tilt it toward the sun."});
  def("old_probe_hull", "Worn Probe Hull", "site_old_hull", {...own, hardness: 1.4, color: "#604e34", desc: "Foil and metal gone dark and brittle on the Moon."});
  def("sample_hatch", "Sample Hatch", {top: "site_hatch", bottom: "hull_dark", side: "hull_dark"}, {late: true, noItem: true, tool: "pick", sound: "metal", cat: "function", hardness: 2.5, drop: null, color: "#584c46", container: 27, loot: HATCH_LOOT, desc: "The hatch of a sample capsule. Something is still inside."});
}

/**
 * Command. Registers the items of the hardware sites: one per block flagged `siteItem`.
 *
 * @param {Function} item - the registry's item(key, name, kind, options)
 * @param {object[]} blocks - the block registry
 */
export function registerSiteItems(item, blocks) {
  for (const b of blocks) if (b.siteItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
}
