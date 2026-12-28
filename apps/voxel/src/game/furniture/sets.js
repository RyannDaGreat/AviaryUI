/**
 * Furniture sets by material (shared by the superstore rooms and house interiors): the piece keys of a "wood" (oak, birch, walnut, white, black), so a room template names pieces once and a palette
 * picks the look. Also the room palettes.
 */

/** Piece keys per wood. Every key exists in furniture/catalog.js (put.js throws when one does not). */
const SETS = {
  oak: {dining: "table_dining_oak", chair: "chair_oak", dresser: "dresser_oak", wardrobe: "wardrobe_oak", bookcase: "bookcase_oak", coffee: "table_coffee_oak", side: "table_side_oak", desk: "desk_pc_oak", night: "nightstand_oak", tv: "tv_unit_oak", cubes: "shelf_cubes_oak", counter: "counter_oak", drawers: "counter_drawers_oak", cab: "cabinet_wall_oak", shelf: "shelf_wall_oak", glass: "cabinet_glass_oak"},
  birch: {dining: "table_dining_birch", chair: "chair_pine", dresser: "dresser_birch", wardrobe: "wardrobe_pine", bookcase: "bookcase_birch", coffee: "table_coffee_oak", side: "table_side_birch", desk: "desk_pc_oak", night: "nightstand_oak", tv: "tv_unit_oak", cubes: "shelf_cubes_birch", counter: "counter_white", drawers: "counter_drawers_birch", cab: "cabinet_wall_birch", shelf: "shelf_wall_oak", glass: "cabinet_glass_oak"},
  walnut: {dining: "table_dining_walnut", chair: "chair_dining_rattan", dresser: "dresser_black", wardrobe: "wardrobe_black", bookcase: "bookcase_black", coffee: "table_coffee_walnut", side: "table_side_black", desk: "desk_pc_oak", night: "nightstand_oak", tv: "tv_unit_oak", cubes: "shelf_cubes_black", counter: "counter_black", drawers: "counter_drawers_oak", cab: "cabinet_wall_black", shelf: "shelf_wall_oak", glass: "cabinet_glass_oak"},
  white: {dining: "table_dining_white", chair: "chair_white", dresser: "dresser_white", wardrobe: "wardrobe_white", bookcase: "bookcase_white", coffee: "table_coffee_white", side: "table_side_white", desk: "desk_pc_white", night: "nightstand_white", tv: "tv_unit_white", cubes: "shelf_cubes_white", counter: "counter_white", drawers: "counter_drawers_white", cab: "cabinet_wall_white", shelf: "shelf_wall_white", glass: "cabinet_glass_white"},
  black: {dining: "table_dining_black", chair: "chair_black", dresser: "dresser_black", wardrobe: "wardrobe_black", bookcase: "bookcase_black", coffee: "table_coffee_glass", side: "table_side_black", desk: "desk_pc_white", night: "nightstand_white", tv: "tv_unit_white", cubes: "shelf_cubes_black", counter: "counter_black", drawers: "counter_drawers_white", cab: "cabinet_wall_black", shelf: "shelf_wall_white", glass: "cabinet_glass_white"},
};

/** Pure function. Piece keys of a wood. @example setOf("birch").dresser // "dresser_birch" */
export const setOf = wood => {
  const s = SETS[wood];
  if (!s) throw new Error(`superstore: unknown wood "${wood}"`);
  return s;
};

/**
 * Room palettes: wood set, wall block colour, floor block, sofa / bed / curtain colours, floor rug piece and the kitchen counter colour.
 * Colours are those the pieces exist in (catalog.js): sofas blue gray green red cream yellow; single beds blue red green yellow pink teal; double beds
 * blue red gray green; curtains white red blue green yellow gray; armchairs add teal.
 */
export const PALETTES = [
  {name: "nordic", wood: "birch", wall: "plaster_white", floor: "pine_planks", sofa: "gray", arm: "gray", bed: "blue", bedD: "blue", curtain: "white", rug: "rug_cream", counter: "counter_white", accent: "plaster_blue", art: ["picture_sea", "picture_hills", "poster_mountain"]},
  {name: "warm", wood: "oak", wall: "plaster_yellow", floor: "oak_planks", sofa: "cream", arm: "yellow", bed: "yellow", bedD: "red", curtain: "red", rug: "rug_persian", counter: "counter_oak", accent: "plaster_orange", art: ["picture_flowers", "picture_hills", "poster_sun"]},
  {name: "walnut", wood: "walnut", wall: "plaster_gray", floor: "oak_planks", sofa: "blue", arm: "teal", bed: "teal", bedD: "gray", curtain: "gray", rug: "rug_gray", counter: "counter_black", accent: "plaster_teal", art: ["picture_abstract", "picture_stripes", "picture_portrait"]},
  {name: "modern", wood: "black", wall: "plaster_white", floor: "polished", sofa: "gray", arm: "cream", bed: "green", bedD: "gray", curtain: "gray", rug: "rug_check", counter: "counter_black", accent: "plaster_gray", art: ["picture_square", "poster_lines", "picture_abstract"]},
  {name: "nookery", wood: "white", wall: "plaster_white", floor: "chalk_brick", sofa: "blue", arm: "teal", bed: "teal", bedD: "blue", curtain: "blue", rug: "rug_dots", counter: "counter_teal", accent: "plaster_teal", art: ["picture_square", "picture_flowers", "poster_sun"]},
  {name: "garden", wood: "oak", wall: "plaster_green", floor: "pine_planks", sofa: "green", arm: "cream", bed: "green", bedD: "green", curtain: "green", rug: "rug_green", counter: "counter_green", accent: "plaster_white", art: ["picture_flowers", "picture_hills", "poster_mountain"]},
  {name: "sunny", wood: "birch", wall: "plaster_pink", floor: "pine_planks", sofa: "yellow", arm: "yellow", bed: "pink", bedD: "red", curtain: "yellow", rug: "rug_stripe", counter: "counter_coral", accent: "plaster_orange", art: ["poster_sun", "picture_sea", "picture_flowers"]},
  {name: "classic", wood: "oak", wall: "plaster_white", floor: "oak_planks", sofa: "red", arm: "red", bed: "red", bedD: "red", curtain: "red", rug: "rug_red", counter: "counter_white", accent: "plaster_red", art: ["picture_portrait", "picture_hills", "picture_stripes"]},
];

/** Pure function. A palette by index, wrapping. @example paletteAt(8).name // "nordic" */
export const paletteAt = i => PALETTES[((i % PALETTES.length) + PALETTES.length) % PALETTES.length];
