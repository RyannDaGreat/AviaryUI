/**
 * The blocks, tile painters and clear tiles of every level beyond the Yellow Rooms, kept apart from the generators (registry.js) so the block
 * registry and the texture atlas can load them without loading the level generators (which need the registry in turn). One row per level, in the
 * order of the levels; new levels are appended.
 */
import {chasmBlocks, chasmTiles} from "./chasm/blockdefs.js";
import {hotelBlocks, hotelTiles} from "./hotel/blockdefs.js";
import {utilityBlocks, utilityTiles} from "./utility/blockdefs.js";

export const ASSETS = [
  {blocks: chasmBlocks, tiles: chasmTiles, cutout: []},
  {blocks: hotelBlocks, tiles: hotelTiles, cutout: ["lvl_cardgame"], tail: true}, // tail: its blocks register last in blocks.js (see liminal/levels/blocks.js)
  {blocks: utilityBlocks, tiles: utilityTiles, cutout: [], tail: true}, // tail: appended after the hotel's, so no saved block id moves
];
