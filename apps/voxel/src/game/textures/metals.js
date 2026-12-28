/**
 * Kinds of metal: what a metal tile is made of, so steel is not flat and gold is not iron. One small table, one lookup by tile name, a few bytes per tile.
 *
 * The existing per-texel material (textures/materials.js) says HOW MUCH metal and smoothness a texel has. A kind adds how the surface is worn and how
 * well it mirrors, and the chunk shader (shaders/material.js metalFinish) turns that into brush streaks, scratches, and a rust, patina or chip mask that
 * is different for every block (a noise field seeded by the block's position), so no two panels look alike. Everything is procedural in the shader:
 * no new tile layers (the tile arrays are full), no new sampler.
 *
 * The four bytes of a tile in row METAL_ROW of the layer info (shaders/layers.js):
 *   R: weather 0..255, how much of the surface the weathering covers (rust on iron, verdigris on copper, bare patches on rusted plate, paint chips)
 *   G: brush (5 bits, high) and weather type (3 bits, low): brush is the strength of the brushed streaks 0..31
 *   B: mirror 0..255, how well the surface reflects its surroundings (chrome 255, brushed steel about a quarter)
 *   A: scratch 0..255, how many fine bright scratches
 * Weather type: 0 rust over bare metal, 1 verdigris over bare metal, 2 tarnish over bare metal, 3 paint chips: the tile is painted and the chips show bare
 * metal (a painted tile is a dielectric where the paint is whole), 4 scrape: the tile is painted rust brown already and the mask shows bare, shiny
 * metal through it (rusty metal with shiny reflective bits).
 *
 * The same lookup serves entities: shaders/mob.js reads a texel's alpha in the skin atlas (skins/atlas.js) with `skinMaterialByte` below, and
 * MeshBasic parts (vehicles, armour) take a kind through shaders/metalbasic.js.
 */

/** Weather types of the shader. */
export const WEATHER = {rust: 0, verdigris: 1, tarnish: 2, chip: 3, scrape: 4};
/** Row of the layer info texture that holds the metal bytes (shaders/layers.js INFO_ROWS counts it). */
export const METAL_ROW = 2;
/** Brush steps in the G byte (5 bits, high) and weather type slots (3 bits, low). */
export const BRUSH_LEVELS = 31, TYPE_SLOTS = 8;

/**
 * Every kind: smooth (0..1, how sharp its highlight is; also its base reflectivity), weather (0..1), type, brush (0..1), mirror (0..1), scratch (0..1),
 * dielectric (true: paint, the base is not a metal where whole). Numbers were picked by looking at the screenshots in agents/reports/metal295/.
 */
export const KINDS = {
  steel: {smooth: 0.55, weather: 0, type: WEATHER.rust, brush: 0.7, mirror: 0.3, scratch: 0.3, label: "Brushed steel"},
  stainless: {smooth: 0.72, weather: 0, type: WEATHER.rust, brush: 0.45, mirror: 0.5, scratch: 0.2, label: "Stainless steel"},
  chrome: {smooth: 1, weather: 0, type: WEATHER.rust, brush: 0, mirror: 1, scratch: 0.05, label: "Chrome"},
  gold: {smooth: 0.7, weather: 0, type: WEATHER.tarnish, brush: 0.1, mirror: 0.55, scratch: 0.1, label: "Gold"},
  silver: {smooth: 0.85, weather: 0.15, type: WEATHER.tarnish, brush: 0.1, mirror: 0.7, scratch: 0.1, label: "Silver"},
  brass: {smooth: 0.62, weather: 0.3, type: WEATHER.tarnish, brush: 0.3, mirror: 0.4, scratch: 0.2, label: "Brass"},
  bronze: {smooth: 0.5, weather: 0.45, type: WEATHER.verdigris, brush: 0.15, mirror: 0.3, scratch: 0.2, label: "Bronze"},
  copper: {smooth: 0.6, weather: 0.1, type: WEATHER.verdigris, brush: 0.2, mirror: 0.4, scratch: 0.15, label: "Copper"},
  copper_aged: {smooth: 0.5, weather: 0.4, type: WEATHER.verdigris, brush: 0.15, mirror: 0.3, scratch: 0.1, label: "Aged copper"},
  verdigris: {smooth: 0.4, weather: 0.8, type: WEATHER.verdigris, brush: 0.1, mirror: 0.2, scratch: 0.05, label: "Green copper"},
  iron: {smooth: 0.3, weather: 0.3, type: WEATHER.rust, brush: 0.2, mirror: 0.12, scratch: 0.35, label: "Iron"},
  rusty: {smooth: 0.45, weather: 0.3, type: WEATHER.scrape, brush: 0, mirror: 0.25, scratch: 0.4, label: "Rusty metal"},
  painted: {smooth: 0.5, weather: 0.22, type: WEATHER.chip, brush: 0, mirror: 0.25, scratch: 0.15, dielectric: true, label: "Painted metal"},
};

/**
 * Tile name patterns, first match wins. Kept in one list so a new tile family gets a kind by adding one line; a tile that matches none is not a metal.
 * (The elevator and machine families are named after what the real object is made of: an elevator is brushed and stainless steel.)
 */
const RULES = [
  [/^door_glass_alu_edge$/, "silver"], // the aluminium frame of a glass door (its glass leaves are not metal)
  [/_ore$|leaves|(^|_)litter|spike|glass|_lit$|console|screen|_glow|lumen|^lantern|lamp_glow|sign|^lab_num|^lab_players|^lab_light|^lab_field|^siren|^elev_(lamp|btn|pan|pad|wood|glass_pan)/, null],
  [/^elev_mirror$|(^|_)chrome(_|$)|^mat_chrome|^organ_pipe$/, "chrome"],
  [/^elev_(leaf_brass)$|(^|_)brass(_|$)|^fm_brass$|^lt_brass$|^lock_brass$|^bell_brass$|^age_pipe(_hot)?$/, "brass"],
  [/(^|_)gold(_|$)|^dg_gold$|^harp_gold$|^site_gold_foil$|^mall_band_gold$/, "gold"],
  [/(^|_)silver(_|$)|^alu|_alu_|(^|_)tin(_|$)/, "silver"],
  [/^copper_verdigris$/, "verdigris"],
  [/^copper_(weathered|dulled)$/, "copper_aged"],
  [/^copper_fresh$|^age_hull$|(^|_)copper(_|$)/, "copper"],
  [/(^|_)bronze(_|$)|^age_bell|^bell_/, "bronze"],
  [/^(lt_rust_|lvl_(pipe_)?rust$|rusted_)/, "rusty"],
  [/^elev_(door|jamb|sill|sill_r|leaf|cop|call|ceiling)$|^fm_steel$|^mall_steel$|^fm_steel$|^stainless|^lim_kitchen|^lab_(hatch|gate|grate|case|node|lift|cube)|^door_vault_[01]_/, "stainless"],
  [/^elev_(plate|rail|floor|guide)$|^hull_(plate|panel|floor|dark)$|^hull_plate$|(^|_)steel(_|$)|^age_(rail_?|grate|turntable|vent|crank|wheel|dial|lever)|^sig_(lever|piston|conduit|servo|hopper|dropper|dispenser|sorter|rail)|^beam_(lantern|mirror|splitter|shutter|lamp|rotor|piston|lift|shaft|cog|big_cog|gearbox|clutch|drive|saw)_|^rail_|^amt_rail|^lim_(rail|pipe|grille|dark_metal)|^lamp_post|^anvil|^cauldron|^saw_|^forge_|^spring_|^cage_bars|^iron_fence|^space_thruster|^beam_(conveyor|hopper|mixer|press|filter_[a-z]+)_|^mine_cart|^sig_(relay|inverter|observer|reader|plate_weighted|tripwire|note)_|^age_(kiln|valve|horn)|^gate_(ring|dialer)|^amt_(pan|hoop|flip|board|hook|peg)|^fire_bowl|^brazier|^spire_vent|^crypt_gate|^door_portcullis/, "steel"],
  [/^hull_plate_|^police_|^lvl_car_|^cab_side_|^lab_(panel|floor|ceiling|hazard)|^site_(lander|radiator|old_hull|hatch|solar)|^rad_shield|^lt_(hull|cabin|porthole)|^door_(vault|jail)_edge|^door_iron_edge|^lock_regent|^keep_trim|^armoury_|^tread|^tire|^dg_(iron|blade|grinder|vent)|^lim_(elevator|vending|stop)|^door_garage/, "painted"],
  [/^rail_t_/, "steel"], // the track pieces (rails/tiles.js): their steel texels are masked by the painter, the sleepers stay matt
  [/(^|_)(iron|pipe|chain|rail)(_|$)|^lvl_(coil|pipe)|^razor_wire|^um_/, "iron"],
];

/**
 * Pure function. The kind of metal a tile is made of, from its name; null for anything that is not a metal.
 *
 * @param {string} name - tile name
 * @returns {string|null} a key of KINDS
 *
 * @example metalKindOf("elev_plate") // "steel"
 * @example metalKindOf("age_gold") // "gold"
 * @example metalKindOf("lt_rust_plate") // "rusty"
 * @example metalKindOf("copper_verdigris") // "verdigris"
 * @example metalKindOf("age_iron") // "iron"
 * @example metalKindOf("rail_t_straight") // "steel"
 * @example metalKindOf("iron_ore") // null (an ore paints its own flecks)
 * @example metalKindOf("hay_side") // null
 */
export function metalKindOf(name) {
  for (const [pattern, kind] of RULES) if (pattern.test(name)) return kind;
  return null;
}

/** Item keys by what they are made of (tools, armour, weapons in the hand): first match wins. */
const ITEM_RULES = [
  [/(^|_)chrome(_|$)/, "chrome"], [/(^|_)(gold|golden)(_|$)/, "gold"], [/(^|_)silver(_|$)/, "silver"], [/(^|_)brass(_|$)/, "brass"], [/(^|_)bronze(_|$)/, "bronze"],
  [/(^|_)copper(_|$)/, "copper"], [/(^|_)(steel|titanium)(_|$)/, "steel"], [/(^|_)(iron|slag)(_|$)/, "iron"],
];

/**
 * Pure function. The kind of metal an item is made of, from its key; null when it is not a metal item.
 *
 * @param {string} key - item key
 * @returns {string|null} a key of KINDS
 *
 * @example metalKindOfItem("iron_pickaxe") // "iron"
 * @example metalKindOfItem("gold_cap") // "gold"
 * @example metalKindOfItem("steel_sword") // "steel"
 * @example metalKindOfItem("iron_ingot") // "iron"
 * @example metalKindOfItem("wooden_pickaxe") // null
 * @example metalKindOfItem("goldfish") // null
 */
export function metalKindOfItem(key) {
  for (const [pattern, kind] of ITEM_RULES) if (pattern.test(key)) return kind;
  return null;
}

const BYTE = 255;

/**
 * Pure function. The four layer info bytes of a kind (see the file header): [weather, brush << 2 | type, mirror, scratch].
 *
 * @param {string|null} kind - a key of KINDS, or null
 * @returns {number[]} four bytes; zeros for null
 *
 * @example metalBytes("chrome") // [0, 0, 255, 13]
 * @example metalBytes("iron") // [77, 48, 31, 89]
 * @example metalBytes(null) // [0, 0, 0, 0]
 */
export function metalBytes(kind) {
  const k = KINDS[kind];
  if (!k) return [0, 0, 0, 0];
  return [Math.round(k.weather * BYTE), Math.round(k.brush * BRUSH_LEVELS) * TYPE_SLOTS + k.type, Math.round(k.mirror * BYTE), Math.round(k.scratch * BYTE)];
}

/**
 * Pure function. The inverse of metalBytes, as the shader reads it.
 *
 * @param {number[]} bytes - the four bytes
 * @returns {{weather: number, brush: number, type: number, mirror: number, scratch: number}} each 0..1 except type (0..7)
 *
 * @example unpackMetal(metalBytes("chrome")).mirror // 1
 * @example unpackMetal(metalBytes("rusty")).weather.toFixed(2) // "0.30"
 * @example unpackMetal(metalBytes("verdigris")).type // 1
 * @example unpackMetal(metalBytes("steel")).brush.toFixed(2) // "0.71"
 */
export function unpackMetal([weather, brushType, mirror, scratch]) {
  return {weather: weather / BYTE, brush: Math.floor(brushType / TYPE_SLOTS) / BRUSH_LEVELS, type: brushType % TYPE_SLOTS, mirror: mirror / BYTE, scratch: scratch / BYTE};
}

/**
 * Pure function. The (metal, smooth) material of a whole tile of a kind: a painted kind reads as metal only through its chips, so it is flagged
 * metal (the shader needs the flag to run the finish) with its paint smoothness.
 *
 * @param {string|null} kind
 * @returns {[number, number]} [metal, smooth]; [0, 0] for null
 *
 * @example kindMaterial("gold") // [1, 0.7]
 * @example kindMaterial("painted") // [1, 0.5]
 * @example kindMaterial(null) // [0, 0]
 */
export const kindMaterial = kind => KINDS[kind] ? [1, KINDS[kind].smooth] : [0, 0];

/**
 * Pure function. Whether a block shows metal: some face tile of it has a kind. Blocks with `sound: "metal"` must pass this (tests/metals.mjs), except
 * the documented ones.
 *
 * @param {string[]} tileNames - the tile names of the block's faces
 * @returns {boolean}
 *
 * @example showsMetal(["age_iron", "age_rail_x"]) // true
 * @example showsMetal(["oak_planks"]) // false
 */
export const showsMetal = tileNames => tileNames.some(name => metalKindOf(name) !== null);
