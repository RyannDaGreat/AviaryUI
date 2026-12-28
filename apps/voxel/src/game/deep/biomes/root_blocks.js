/**
 * Blocks of the Root Caverns (deep/biomes/root_caverns.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `root294`).
 *
 *  - Great Root: the bark of the colossal root pillars. Heartwood and Sap Vein: the wall of the Heart; the vein glows.
 *  - Sap: a pool you wade through that closes cuts (`heals`: health per second, deep/biomes/root_watch.js).
 *  - Root Fruit: a glowing fruit that hangs from the roots; it is food.
 *  - Rotten Root: a root that gives way under you (`crumbles`: steps it holds before it falls, `chain`: it drags the rotten root beside it down, deep/biomes/crust.js).
 */

/** Light of the sap pool, of a sap vein and of a root fruit (levels 0 to 15). */
const SAP_LIGHT = 6, VEIN_LIGHT = 9, FRUIT_LIGHT = 8;
/** How much wading in sap slows you (a share of the walking speed; water is 0.5), and how fast it heals (health per second). */
const SAP_SLOW = 0.55, SAP_HEAL = 2;

export const ROOT_BLOCKS = [
  ["root_log", "Great Root", "root_log", {hardness: 2, tool: "axe", sound: "wood", color: "#5a4128", cat: "nature",
    desc: "A root log as wide as a tower. Use an axe."}],
  ["heartwood", "Heartwood", "heartwood", {hardness: 2.5, tool: "axe", sound: "wood", color: "#b07a3c", cat: "build",
    desc: "Hard, pale wood from the heart of a very old tree."}],
  ["sap_vein", "Sap Vein", "sap_vein", {hardness: 2.5, tool: "axe", sound: "wood", color: "#e8a43a", light: VEIN_LIGHT, lightColor: "#ffb347", cat: "light",
    desc: "Heartwood with a seam of sap that glows."}],
  ["sap", "Sap", "sap", {shape: "cube", solid: false, opaque: false, alpha: "blend", lightBlock: 0, light: SAP_LIGHT, lightColor: "#ffb347", hardness: 0, tool: "any", drop: null, sound: "mud",
    color: "#e8a43a", replaceable: true, slow: SAP_SLOW, heals: SAP_HEAL, cat: "nature", desc: "Golden tree sap, thick as honey. Stand in it to heal."}],
  ["root_fruit", "Root Fruit", "root_fruit", {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0.1, tool: "any", sound: "grass", color: "#ffb347", lightColor: "#ffb040", light: FRUIT_LIGHT,
    cat: "plants", attached: "ceiling", replaceable: true, drop: "root_fruit", hideItem: true, boxes: [[4, 2, 4, 12, 16, 12]], desc: "A fruit that glows, hung from a root. Pick it and eat it."}],
  ["rotten_root", "Rotten Root", "rotten_root", {hardness: 0.5, tool: "axe", sound: "wood", color: "#46372a", cat: "nature", crumbles: 0, chain: true,
    desc: "A rotten root. It breaks under you. Roots beside it break too."}],
];
