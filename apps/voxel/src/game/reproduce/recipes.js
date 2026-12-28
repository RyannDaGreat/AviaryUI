/**
 * Recipes that let the player make what the world is built from (owner msg 247: everything in the world must be reproducible by the player).
 * items.js calls `registerReproRecipes(R)` at its very end, after every other recipe, so any item key is a valid ingredient.
 * Recipes only: no block or item is registered here.
 *
 * Cost rules, so the families agree with each other:
 *  - plain building blocks come 4 to 8 per craft at the workbench, for about one raw block per block made (like stone_brick);
 *  - fired things (tile, terracotta) go through the kiln, metal plates through the forge, hand-made fittings at the workbench;
 *  - a recolour costs one dye per batch and never returns the base block, so no chain of recipes makes more than it eats;
 *  - gold has no ore in this world: sunstone stands in for it (gold_plate, gilded trim), copper stands in for brass.
 */

const WOODS = ["oak", "pine", "cloud", "bog"];
const FAIRY_COLOURS = ["red", "green", "blue"];
const PAPER_COLOURS = ["red", "green", "blue"];

// A row of every table below: [output key, output count, ingredients, station]. An ingredient is [key or #tag, count].

// plaster over a wood frame; the brace is a crossed stick pair on a cream panel
const HALF_TIMBER = [
  ["halftimber_white", 4, [["plaster_white", 2], ["#plank", 1]], "bench"],
  ["halftimber_cream", 4, [["plaster_white", 2], ["#plank", 1], ["dye_yellow", 1]], "bench"],
  ["halftimber_ochre", 4, [["plaster_yellow", 2], ["#plank", 1]], "bench"],
  ["halftimber_brace", 4, [["halftimber_cream", 4], ["stick", 2]], "bench"],
];

// earth and rough stone: dried, not fired, so no kiln; cobble is cheap on purpose (two rubble make four)
const EARTH_AND_STONE = [
  ["adobe", 4, [["clay", 2], ["sand", 2]], "bench"],
  ["adobe_white", 4, [["adobe", 4], ["chalk", 1]], "bench"],
  ["cobble", 4, [["pebble", 8]], "bench"],
  ["sandstone", 4, [["sand", 4]], "bench"],
  ["sandstone_brick", 4, [["sandstone", 4]], "bench"],
  ["flagstone", 4, [["stone", 4]], "bench"],
  ["pavers", 4, [["stone", 2], ["gravel", 2]], "bench"],
  ["pavers_sand", 4, [["sandstone", 2], ["gravel", 2]], "bench"],
  ["marble_dark", 4, [["basalt", 4], ["chalk", 1]], "bench"], // black stone with chalk veins; the real marble only exists in the Ages
  ["bone_block", 2, [["bone", 4]], "bench"], // bone is a mob drop, so four per two blocks
  ["crumble_tile", 4, [["stone_brick", 4], ["pebble", 2]], "bench"], // a floor tile that gives way under weight; players can build trap floors with it
  ["keep_trim", 4, [["stone_brick", 4], ["sunstone", 1]], "bench"], // gilded edge: one sunstone gilds four
];

// cement mix: sand, pebbles and chalk as the lime; one batch of eight, like the powder batch
const CONCRETE = [
  ["concrete", 8, [["sand", 4], ["pebble", 4], ["chalk", 2]], "bench"],
  ["concrete_dark", 4, [["concrete", 4], ["dye_black", 1]], "bench"],
  ["concrete_panel", 4, [["concrete", 4]], "bench"],
  ["helipad_pad", 4, [["concrete", 4], ["chalk", 1]], "bench"], // chalk is the white paint of the H
  ["terrazzo", 4, [["concrete", 4], ["pebble", 4]], "bench"], // stone chips set in cement
];

// fired ceramic: clay goes through the kiln, recolours and patterns are done after
const TILES = [
  ["tile_white", 4, [["clay", 2], ["chalk", 2]], "kiln"],
  ["tile_terracotta", 4, [["clay", 4]], "kiln"],
  ["tile_blue", 4, [["tile_white", 4], ["dye_blue", 1]], "bench"],
  ["tile_checker", 4, [["tile_white", 2], ["slate_tile", 2]], "bench"],
];

// wood walls and floors: a log makes two log walls' worth of stock, planks make panelling and parquet
const WOOD_WALLS = [
  ...WOODS.flatMap(w => [
    [`logwall_${w}`, 4, [[`${w}_log`, 2]], "bench"],
    [`panelled_${w}`, 4, [[`${w}_planks`, 4], ["stick", 2]], "bench"],
  ]),
  ["parquet_oak", 4, [["oak_planks", 4]], "bench"],
  ["parquet_dark", 4, [["bog_planks", 4]], "bench"], // bogwood is the dark plank
];

// glass in a metal frame: the same one iron ingot per four panes as ship_glass; tint costs one dye
const CURTAIN_GLASS = [
  ["curtain_glass", 4, [["glass", 4], ["iron_ingot", 1]], "bench"],
  ["curtain_glass_dark", 4, [["curtain_glass", 4], ["dye_black", 1]], "bench"],
  ["glass_tower", 4, [["curtain_glass", 4], ["dye_blue", 1]], "bench"],
  ["window_lit", 2, [["glass_amber", 2], ["glow_dust", 1]], "bench"], // a glass pane with glow dust behind it
];

// metal plates: two ingots make four plates at the forge; copper is the cheap metal, brass is copper with coal, gold is copper gilded with sunstone
const PLATES = [
  ["iron_plate", 4, [["iron_ingot", 2]], "forge"],
  ["copper_hull", 4, [["copper_ingot", 2]], "forge"],
  ["brass_plate", 4, [["copper_ingot", 2], ["coal", 1]], "forge"],
  ["gold_plate", 4, [["copper_ingot", 2], ["sunstone", 1]], "forge"],
  ["brass_pipe", 4, [["brass_plate", 2]], "bench"],
  ["iron_grating", 4, [["iron_ingot", 2]], "bench"],
];

// armour plate: thicker than iron plate (three ingots for four); paint, rivets and cut-outs are bench work on top
const HULLS = [
  ["hull_plate", 4, [["iron_ingot", 3]], "forge"],
  ["hull_dark", 4, [["hull_plate", 4], ["dye_black", 1]], "bench"],
  ["hull_olive", 4, [["hull_plate", 4], ["dye_green", 1]], "bench"],
  ["hull_tan", 4, [["hull_plate", 4], ["dye_yellow", 1]], "bench"],
  ["hull_snow", 4, [["hull_plate", 4], ["chalk", 1]], "bench"],
  ["hull_panel", 4, [["hull_plate", 4], ["iron_ingot", 1]], "bench"], // riveted: one ingot of rivets
  ["hull_floor", 4, [["hull_plate", 2], ["iron_grating", 2]], "bench"],
  ["hull_console", 1, [["hull_plate", 2], ["copper_ingot", 2], ["lumen", 1]], "bench"],
  ["police_white", 4, [["iron_plate", 4], ["chalk", 1]], "bench"], // car body sheet, painted
  ["police_blue", 4, [["iron_plate", 4], ["dye_blue", 1]], "bench"],
];

// vehicles: the cart is about five ingots like other games; tyres are wrapped hide on an iron rim; the ship parts reuse hull and console recipes
const VEHICLES = [
  ["mine_cart", 1, [["iron_ingot", 5]], "bench"],
  ["tread", 4, [["iron_plate", 4], ["rope", 2]], "bench"],
  ["tire", 2, [["hide", 4], ["iron_ingot", 1]], "bench"],
  ["vehicle_seat", 1, [["#fluff", 2], ["hide", 1], ["#plank", 1]], "bench"],
  ["driver_console", 1, [["iron_ingot", 3], ["copper_ingot", 2], ["glass", 1]], "bench"],
  ["ship_helm", 1, [["#plank", 6], ["iron_ingot", 2], ["rope", 2]], "bench"], // a wooden wheel
  ["pilot_seat", 1, [["hull_console", 1], ["vehicle_seat", 1]], "bench"],
  ["ship_thruster", 1, [["hull_plate", 4], ["slag_steel", 2], ["sunstone", 2]], "forge"], // slag steel takes the heat, sunstone is the fuel
];

// lights: a small lit part costs one glow dust or one torch; colours are a dye on the warm version
const LIGHTS = [
  ["fairy_warm", 4, [["glow_dust", 1], ["rope", 1]], "bench"],
  ...FAIRY_COLOURS.map(c => [`fairy_${c}`, 4, [["fairy_warm", 4], [`dye_${c}`, 1]], "bench"]),
  ["lantern_brass", 1, [["copper_ingot", 2], ["torch", 1], ["glass", 1]], "bench"], // lantern with copper in place of iron
  ["lantern_chained", 1, [["lantern", 1], ["iron_ingot", 1]], "bench"], // the ingot is the chain
  ["lantern_brass_chained", 1, [["lantern_brass", 1], ["iron_ingot", 1]], "bench"],
  ["hang_lantern", 1, [["copper_ingot", 1], ["torch", 1], ["glass", 1], ["rope", 1]], "bench"],
  ["lantern_paper_warm", 2, [["fiber", 3], ["stick", 1], ["torch", 1]], "bench"], // fibre paper over a stick frame
  ...PAPER_COLOURS.map(c => [`lantern_paper_${c}`, 2, [["lantern_paper_warm", 2], [`dye_${c}`, 1]], "bench"]),
];

// functions: moving stairs are an iron frame, plates for the steps and copper wiring; the board is a plank with a post
const FUNCTION_BLOCKS = [
  ["escup_stair", 2, [["iron_plate", 4], ["iron_grating", 2], ["copper_ingot", 2]], "bench"],
  ["escdown_stair", 2, [["iron_plate", 4], ["iron_grating", 2], ["copper_ingot", 2]], "bench"],
  ["rumour_board", 1, [["#plank", 4], ["stick", 2]], "bench"],
  ["tome_shelf", 1, [["bookshelf", 1], ["hide", 1]], "bench"], // a bookshelf with leather-bound spines
];

// found by tests/reproducible.mjs after the families above: farm and ship fittings the world builds with
const FITTINGS = [
  ["hay_bale", 1, [["wheat", 9]], "bench"], // nine wheat bound into one, the genre's ratio
  ["chain", 3, [["iron_ingot", 1]], "bench"], // one ingot of links makes three blocks of chain
  ["hull_lit", 4, [["hull_plate", 4], ["glow_dust", 1]], "bench"], // a hull plate with a glow strip set in
];

const TABLES = [HALF_TIMBER, EARTH_AND_STONE, CONCRETE, TILES, WOOD_WALLS, CURTAIN_GLASS, PLATES, HULLS, VEHICLES, LIGHTS, FUNCTION_BLOCKS, FITTINGS];

/**
 * Command. Adds the recipes.
 *
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerReproRecipes(R) {
  for (const table of TABLES) for (const [out, n, ins, station] of table) R(out, n, ins, station);
}
