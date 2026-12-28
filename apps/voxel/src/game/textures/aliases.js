/**
 * Tile aliases: tile names whose painted pixels (colour and material) are byte for byte the same as another tile's share that tile's
 * layer of the tile array. A layer is a hard limit (the tile array may not pass 2048 layers, the common GPU maximum), so a copy costs
 * real capacity. Only exact copies belong here: tests/tile_alias.mjs paints both names and fails when they differ, and when a copy is
 * missing from the list. blocks.js `registerTile` reads this table, so a block keeps its tile name and its look; only its layer moves.
 */

/** Alias tile name -> the tile name whose layer it uses. */
export const TILE_ALIAS = {
  beam_filter_amber_top: "beam_filter_red_top", beam_filter_green_top: "beam_filter_red_top", beam_filter_teal_top: "beam_filter_red_top",
  beam_filter_blue_top: "beam_filter_red_top", beam_filter_violet_top: "beam_filter_red_top",
  art_portrait_m: "art_portrait", art_square_m: "art_square", art_poster_sun_m: "art_poster_sun", art_poster_lines_m: "art_poster_lines",
  st_sign_2_m: "st_sign_5", st_sign_2: "st_sign_5_m", st_sign_8_m: "st_sign_8", st_bin_2: "st_bin_5_m", st_bin_2_m: "st_bin_5", st_bin_8: "st_bin_8_m",
  sig_plate_stone_top: "sig_button_stone_top", sig_plate_wood_top: "sig_button_wood_top",
};

/**
 * Pure function. The tile name whose layer a tile name uses (itself for most).
 *
 * @example layerName("st_bin_2") // "st_bin_5_m"
 * @example layerName("stone") // "stone"
 */
export const layerName = name => TILE_ALIAS[name] ?? name;
