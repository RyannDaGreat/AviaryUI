/**
 * Blocks of the Salt Bed (deep/biomes/salt_bed.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `salt294`):
 *  - Grey Salt: the rock of the mine itself. Cut it with a pick and it gives rock salt.
 *  - Carved Salt: smooth cream salt of the piers, statues, ribs and altar of the cathedral.
 *  - Halite Crystal: clear cubic crystal that grows in the grotto and on the shore of the brine hall; a chandelier's pendants are made of it.
 *  - Salt Crystal Lamp: a crystal that holds a flame's worth of warm light, the lights of the chandeliers.
 * All four are matt: no speck, no sparkle (salt_tiles.js).
 */

/** Light of a halite crystal (a faint glow, level 0 to 15) and of a crystal lamp. */
const HALITE_LIGHT = 2, LAMP_LIGHT = 14;
/** Rock salt dropped by a halite crystal: [least, most]. */
const HALITE_SALT = [2, 4];

export const SALT_BLOCKS = [
  ["grey_salt", "Grey Salt", "grey_salt", {hardness: 1.1, tool: "pick", sound: "stone", color: "#9d9a92", cat: "stone", drop: "rock_salt",
    desc: "Layered grey salt rock. A pick cuts it into rock salt."}],
  ["carved_salt", "Carved Salt", "carved_salt", {hardness: 1.3, tool: "pick", sound: "stone", color: "#ebdfd2", cat: "build",
    desc: "Smooth cream salt, cut in panels. Miners made whole cathedrals of it."}],
  ["halite_crystal", "Halite Crystal", "halite_crystal", {hardness: 1.4, tool: "pick", sound: "crystal", color: "#cfe7ee", lightColor: "#d8eef5", light: HALITE_LIGHT, opaque: false, alpha: "blend", lightBlock: 1,
    cat: "nature", drop: "rock_salt", dropMin: HALITE_SALT[0], dropMax: HALITE_SALT[1], desc: "A clear cube of salt crystal. Light goes through it."}],
  ["salt_crystal_lamp", "Salt Crystal Lamp", "salt_crystal_lamp", {hardness: 0.8, tool: "pick", sound: "crystal", color: "#ffd9a0", lightColor: "#ffd9a0", light: LAMP_LIGHT, opaque: false, alpha: "blend", lightBlock: 1,
    cat: "light", desc: "A salt crystal with a flame inside. Miners hung them in rings."}],
];
