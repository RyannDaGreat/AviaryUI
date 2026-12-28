/**
 * Tokyo: the blocks every Tokyo drawer shares. No new block is made: everything is an existing block (the tile layers are used up), looked up by name so a missing one
 * throws at once instead of drawing air. The neon signs are the glowing coloured blocks the game already has (crystals, siren lenses, the lumen block). The Kyoto
 * palette (kyoto/palette.js) supplies the shrine's vermilion, timber and lantern blocks, and `roll`, the hash of the small variety.
 */
import {ID} from "../blocks.js";
import {blockOf, P as KYOTO, roll} from "../kyoto/palette.js";
import {stairId} from "../structures/kit.js";

export {roll};

/** The palette: asphalt, paving, concrete and glass of the towers, the shopfront blocks, the rail line and the lattice tower's red and white. */
export const T = Object.fromEntries(Object.entries({
  asphalt: "concrete_dark", paving: "concrete", white: "concrete", black: "concrete_black", grey: "concrete_panel", line: "plaster_white", yellow: "concrete_yellow", red: "concrete_red",
  orange: "concrete_orange", teal: "concrete_teal", blue: "concrete_blue", green: "concrete_green", purple: "concrete_purple", pink: "concrete_pink",
  plaster: "plaster_white", chalk: "chalk_brick", basalt: "basalt_brick", polished: "polished", terrazzo: "terrazzo", steel: "iron_plate", grating: "iron_grating", fence: "iron_fence",
  glass: "glass_tower", pane: "glass", lit: "window_lit", scaffold: "scaffold", lamp: "lamp_post", lampHead: "lamp_post_head", signal: "sig_lamp_on", trash: "trash_bin",
  lumen: "lumen", sirenRed: "siren_red", sirenBlue: "siren_blue", crystalRose: "crystal_rose", crystalTeal: "crystal_teal", crystalViolet: "crystal_violet", crystalAzure: "crystal_azure",
  crystalJade: "crystal_jade", crystalAmber: "crystal_amber", track: "track_x", counter: "counter_white", counterDark: "counter_black", shelf: "shelf_cubes_white", fridge: "fridge",
  mugs: "goods_mugs", plants: "goods_plants", toys: "goods_toys", stool: "stool_bar_steel", chair: "chair_office_blue", ceiling: "lim_fluoro", leaves: "leaves_amber", log: "oak_log",
  grass: "grass", dirt: "dirt", stone: "stone_brick", flag: "flagstone", gravel: "gravel", lantern: "lantern_paper_red", violet: "flower_violet", bench: "bench_oak",
}).map(([k, v]) => [k, blockOf(v)]));

/** The neon colours of the signs, in the order a roll picks them: rose, teal, violet, azure, jade, amber, red, blue and white lights. */
export const NEON = [T.crystalRose, T.crystalTeal, T.crystalViolet, T.crystalAzure, T.crystalJade, T.crystalAmber, T.sirenRed, T.sirenBlue, T.lumen];

/** The shop and apartment wall blocks of a lot, by a roll: plain concrete, dark concrete, panelled concrete, plaster, tiled and brightly painted walls. */
export const WALLS = [T.white, T.grey, T.grey, T.plaster, T.chalk, T.basalt, T.black, T.teal, T.blue, T.orange];

/** Pure function. The block of a world facing 0 (north) .. 3 (west) of a stair family. @example stair("polished", 2) === ID.polished_stair_s // true */
export const stair = (family, facing) => stairId(family, facing);

/** Pure function. A vending machine half ("lo" or "hi") whose front looks out toward a world facing. @example vending("lo", 0) === ID.lim_vending_lo_n // true */
export const vending = (half, facing) => blockOf(`lim_vending_${half}_${"nesw"[facing]}`);

/** Pure function. A ladder whose face looks toward a world facing (the wall it climbs is behind it). @example ladder(2) === ID.ladder_s // true */
export const ladder = facing => ID[`ladder_${"nesw"[facing]}`];

/** The Kyoto blocks the shrine and the alley reuse (vermilion posts and beams, black lintel, timber, red paper lanterns, stone, moss, tile). */
export const K = KYOTO;
