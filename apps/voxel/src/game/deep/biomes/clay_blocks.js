/**
 * Blocks of the Clay Beds (deep/biomes/clay_beds.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `clay294`):
 *  - four soft clays (Red, Ochre, White, Blue): the banks, dug with a spade; each drops itself, and a kiln fires four of one colour into a hard tile;
 *  - four fired blocks (Terracotta, Ochre Tile, Porcelain, Blue Glaze Tile): hard, for building;
 *  - the Big Pot: a pot with a wide mouth that holds things (the potters' yard has a few; they hold the potters' own small stock).
 */

/** Hardness of soft clay and of a fired block (the spade digs clay as fast as it digs the plain clay block). */
const CLAY_HARDNESS = 0.7, FIRED_HARDNESS = 1.5;
/** Slots of the Big Pot. */
const POT_SLOTS = 9;
const CLAY = {hardness: CLAY_HARDNESS, tool: "spade", sound: "mud", cat: "nature"};
const FIRED = {hardness: FIRED_HARDNESS, tool: "pick", sound: "stone", cat: "building"};

export const CLAY_BLOCKS = [
  ["red_clay", "Red Clay", "red_clay", {...CLAY, color: "#b4573c", desc: "Soft red clay. Four in a furnace make terracotta."}],
  ["ochre_clay", "Ochre Clay", "ochre_clay", {...CLAY, color: "#c99a45", desc: "Soft yellow-brown clay. Four in a furnace make ochre tile."}],
  ["white_clay", "White Clay", "white_clay", {...CLAY, color: "#dcd6c8", desc: "Fine white clay from the banks. Four in a furnace make porcelain."}],
  ["blue_clay", "Blue Clay", "blue_clay", {...CLAY, color: "#6f86a6", desc: "Cold blue-grey clay. Four in a furnace make blue glaze tile."}],
  ["terracotta", "Terracotta", "terracotta", {...FIRED, color: "#c0663f", desc: "Fired red clay. Hard, warm and plain."}],
  ["ochre_tile", "Ochre Tile", "ochre_tile", {...FIRED, color: "#d4a24e", desc: "Fired ochre clay, laid in squares."}],
  ["porcelain", "Porcelain", "porcelain", {...FIRED, color: "#ece6d8", desc: "Fired white clay: smooth, pale and hard."}],
  ["blue_glaze", "Blue Glaze Tile", "blue_glaze", {...FIRED, color: "#4d7fb0", desc: "Fired blue clay with a glassy glaze."}],
  ["big_pot", "Big Pot", {top: "big_pot_top", bottom: "terracotta", side: "big_pot_side"}, {...FIRED, hardness: 0.6, cat: "function", color: "#b8583a", container: POT_SLOTS, loot: "potter_pot",
    desc: "A wide red pot with a dark mouth. It holds things."}],
];
