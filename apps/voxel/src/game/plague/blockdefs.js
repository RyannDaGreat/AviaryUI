/**
 * Blocks and tiles of the blight (blight.js): Blighted Soil, the Blight Heart and Cleansed Stone. blocks.js calls `registerBlightBlocks(def)` and items.js `registerBlightItems`
 * at their very end so no older id moves (tests/registry_ids.mjs). Every key starts with `pl_`.
 */
import {shade, lighten, darken} from "../textures/color.js";

/** Hardness of the heart: it is not meant to be dug out. A mined heart leaves a hole and the patch would wake again, so only the Antidote ends a patch cleanly (tier 3: a diamond pick). */
const HEART_HARDNESS = 14, HEART_TIER = 3;
/** Light (0..15) of the heart and of Cleansed Stone. */
const HEART_LIGHT = 5, CLEAN_LIGHT = 4;

/**
 * Command. Registers the three blocks late and without automatic items (the items come from `registerBlightItems`).
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerBlightBlocks(def) {
  def("pl_blight", "Blighted Soil", {top: "pl_blight", bottom: "dirt", side: "pl_blight"}, {late: true, noItem: true, plItem: true, hardness: 0.6, tool: "spade", sound: "dirt", color: "#4a3a52", drop: "dirt", cat: "nature",
    desc: "Sick ground that spreads the plague. A Plague Cure cleans it."});
  def("pl_heart", "Blight Heart", "pl_heart", {late: true, noItem: true, plItem: true, hardness: HEART_HARDNESS, tier: HEART_TIER, sound: "stone", color: "#5a2f6e", light: HEART_LIGHT, shiny: true, cat: "nature", drop: null,
    desc: "The source of a blight patch. A Plague Cure ends it."});
  def("pl_cleansed", "Cleansed Stone", "pl_cleansed", {late: true, noItem: true, plItem: true, hardness: 1.5, tier: 0, sound: "stone", color: "#c4e2be", light: CLEAN_LIGHT, cat: "nature",
    desc: "Where a blight heart was cleansed. The blight never returns."});
}

const SOIL = [64, 46, 74], SICK = [92, 112, 58], PIT = [26, 16, 34];
const HEART = [44, 24, 62], PULSE = [160, 235, 90], CLEAN = [190, 222, 186];

const painters = {
  pl_blight: (t, c, r) => {
    const sick = shade(SOIL, 0.12), dark = shade(SOIL, -0.25);
    t.each(() => { const v = r(); return v < 0.18 ? dark : v > 0.82 ? sick : SOIL; });
    for (let k = 0; k < 5; k++) { const x = (r() * 13) | 0, y = (r() * 14) | 0; t.rect(x, y, 3, 2, SICK); t.set(x + 1, y, lighten(SICK, 0.25)); }
    for (let k = 0; k < 4; k++) t.set((r() * 16) | 0, (r() * 16) | 0, PIT);
  },
  pl_heart: (t, c, r) => {
    t.each(() => (r() < 0.25 ? shade(HEART, -0.3) : HEART));
    for (let i = 0; i < 16; i++) { t.set(i, 0, darken(HEART, 0.3)); t.set(i, 15, darken(HEART, 0.4)); t.set(0, i, darken(HEART, 0.3)); t.set(15, i, darken(HEART, 0.3)); }
    for (let k = 0; k < 4; k++) { const y = 3 + k * 3 + ((r() * 2) | 0); t.rect(2, y, 12, 1, darken(PULSE, 0.45)); t.rect(4 + ((r() * 4) | 0), y, 4, 1, PULSE); }
    t.rect(6, 6, 4, 4, PULSE); t.rect(7, 7, 2, 2, lighten(PULSE, 0.5));
  },
  pl_barricade: (t, c, r) => {
    const PLANK = [150, 112, 66], STRIPE = [232, 200, 60], DARK = [40, 36, 32];
    t.each(() => (r() < 0.2 ? shade(PLANK, -0.15) : PLANK));
    for (let i = 0; i < 16; i++) { t.set(i, 0, darken(PLANK, 0.3)); t.set(i, 15, darken(PLANK, 0.3)); }
    for (let y = 0; y < 16; y += 4) t.rect(0, y + 1, 16, 1, darken(PLANK, 0.35)); // the gaps between the boards
    for (let y = 5; y < 11; y++) for (let x = 0; x < 16; x++) t.set(x, y, ((x + y) >> 2) % 2 === 0 ? STRIPE : DARK); // warning stripes across the middle board
  },
  pl_cleansed: (t, c, r) => {
    const l = lighten(CLEAN, 0.1), d = darken(CLEAN, 0.12);
    t.each(() => { const v = r(); return v < 0.2 ? d : v > 0.8 ? l : CLEAN; });
    for (let k = 0; k < 6; k++) t.set((r() * 16) | 0, (r() * 16) | 0, [255, 240, 170]);
    for (let i = 0; i < 16; i++) { t.set(i, 0, lighten(CLEAN, 0.2)); t.set(i, 15, darken(CLEAN, 0.25)); }
  },
};

/** Pure function (builds painters). Every tile painter of the blight. @example Object.keys(blightTileRecipes()) // ["pl_blight", "pl_heart", "pl_barricade", "pl_cleansed"] */
export const blightTileRecipes = () => ({...painters});

/**
 * Command. Registers the items of the three blocks (late, so no older item id moves).
 *
 * @param {Function} item - items.js item(key, name, kind, options)
 * @param {object[]} blocks - the block registry
 */
export function registerBlightItems(item, blocks) {
  for (const b of blocks) if (b.plItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
}
