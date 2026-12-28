/**
 * Blocks of the Ash Plains (owner msg 301), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `ash294`).
 *
 *  - Petrified Log: a trunk of the old forest that turned to grey stone. The whole plain is full of them (deep/biomes/plains_geom.js).
 *  - Rusted Plate: iron armour plate gone orange-brown. The war machines of the battlefield and the Iron Colossus are built of it.
 */
export const ASH_BLOCKS = [
  ["petrified_log", "Petrified Log", {top: "petrified_log_top", bottom: "petrified_log_top", side: "petrified_log_side"}, {hardness: 1.8, tool: "pick", sound: "stone", color: "#6f6a62", cat: "stone",
    desc: "A tree trunk turned to grey stone. Its rings still show."}],
  ["rusted_plate", "Rusted Plate", "rusted_plate", {hardness: 2.2, tool: "pick", sound: "stone", color: "#7a4a30", cat: "stone",
    desc: "A plate of old iron, rusted brown. Riveted at the edges."}],
];
