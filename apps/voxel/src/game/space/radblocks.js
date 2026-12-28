/**
 * What stops the Moon's radiation (radrules.js): the Radiation Shield block, a lead-grey plate that counts as three blocks of cover by itself, and
 * the Shield Visor, a worn head piece that keeps most of a flare off. Both are registered after every older block and item (blocks.js and
 * items.js call these last), so no saved id moves; the block is `late` and `noItem` and gets its item here, like the Moon's other late blocks.
 * Tile art is here too: `radiationTileRecipes()` plugs into textures/recipes.js.
 */
import {SHIELD_BLOCK_COVER, VISOR_SHIELD} from "./radrules.js";
import {mix, lighten, darken} from "../textures/color.js";

/** Plain colours of the shield plate (RGB): the lead-grey metal, the hazard yellow of its mark, and the black of its centre. */
const PLATE = [104, 108, 118], HAZARD = [236, 196, 48], BLACK = [24, 24, 28];

const painters = {
  // a heavy grey plate: a dark rim, four rivets, and a yellow square with a black dot (the hazard mark, drawn square)
  rad_shield: (t, c, r) => {
    t.each(() => mix(PLATE, darken(PLATE, 0.2), r() * 0.5));
    t.rect(0, 0, 16, 1, darken(PLATE, 0.35)); t.rect(0, 15, 16, 1, darken(PLATE, 0.35)); t.rect(0, 0, 1, 16, darken(PLATE, 0.35)); t.rect(15, 0, 1, 16, darken(PLATE, 0.35));
    t.rect(1, 1, 14, 1, lighten(PLATE, 0.2)); t.rect(1, 1, 1, 14, lighten(PLATE, 0.2));
    for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) { t.rect(x, y, 2, 2, lighten(PLATE, 0.3)); t.rect(x + 1, y + 1, 1, 1, darken(PLATE, 0.4)); }
    t.rect(5, 5, 6, 6, HAZARD); t.rect(5, 10, 6, 1, darken(HAZARD, 0.3)); t.rect(7, 7, 2, 2, BLACK);
  },
};

/** Pure function. The tile painters of this file, for textures/recipes.js. @example Object.keys(radiationTileRecipes()) // ["rad_shield"] */
export const radiationTileRecipes = () => ({...painters});

/**
 * Command. Registers the Radiation Shield block.
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerRadiationBlocks(def) {
  def("radiation_shield", "Radiation Shield", "rad_shield", {late: true, noItem: true, hardness: 3, tool: "pick", sound: "metal", color: "#6c707a", cat: "build", shield: SHIELD_BLOCK_COVER,
    desc: "Heavy lead-grey plate. One over your head stops a solar flare."});
}

/**
 * Command. Registers the Radiation Shield item, the Shield Visor and their recipes (iron and stone, iron and glass: nothing the Moon cannot be
 * supplied with from home).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, inputs, station)`
 * @param {object[]} blocks - the block registry
 */
export function registerRadiationItems(item, R, blocks) {
  const plate = blocks.find(b => b.key === "radiation_shield");
  if (!plate) throw new Error("radiation: the radiation_shield block is not registered");
  item("radiation_shield", plate.name, "block", {block: plate.id, cat: plate.cat, desc: plate.desc});
  item("shield_visor", "Shield Visor", "armor", {slot: "head", defense: 2, dur: 200, stack: 1, shield: VISOR_SHIELD, icon: {kind: "helmet", c1: "#6c707a", c2: "#9fd8f0"},
    desc: "Iron helmet with a glass face. Keeps most flare radiation off."});
  R("radiation_shield", 2, [["iron_ingot", 3], ["stone", 3]], "bench");
  R("shield_visor", 1, [["iron_ingot", 3], ["glass", 2], ["copper_ingot", 1]], "bench");
}
