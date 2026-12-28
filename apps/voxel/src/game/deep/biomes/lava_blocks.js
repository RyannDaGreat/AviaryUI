/**
 * Blocks of the lava areas (owner msg 301: Cinder Shoals, Lava Delta, Magma Field), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `lava294`).
 *
 *  - Ember Vent: the mouth of a geyser in the Cinder Shoals, a low mound with a glowing slit. It goes off on a timer (deep/biomes/vents.js): steam first, then fire.
 *  - Lava Crust: a thin skin that cooled over lava (the cooling plain of the Lava Delta, the plates of the Magma Field). It gives way a moment after you stand on it
 *    (`crumbles: 0`, deep/biomes/crust.js), so a run across it works and a stroll does not.
 */

/** Light of a vent mound and of crust (levels 0 to 15): enough to see the slit and the cracks from a few blocks, not enough to light the cavern. */
const VENT_LIGHT = 7, CRUST_LIGHT = 3;
/** Height of the vent mound in sixteenths of a block: low enough to step onto. */
const VENT_HEIGHT = 8;

export const LAVA_BLOCKS = [
  ["ember_vent", "Ember Vent", {top: "ember_vent_top", bottom: "ember_vent_side", side: "ember_vent_side"}, {shape: "box", boxes: [[0, 0, 0, 16, VENT_HEIGHT, 16]], opaque: false, lightBlock: 0, hardness: 2.5, tool: "pick",
    sound: "stone", color: "#2c1d18", light: VENT_LIGHT, lightColor: "#ff7a22", cat: "stone",
    desc: "A cinder mound with a glowing slit. It steams, then throws fire."}],
  ["lava_crust", "Lava Crust", "lava_crust", {hardness: 0.6, tool: "any", sound: "stone", color: "#41312c", light: CRUST_LIGHT, lightColor: "#ff6a22", cat: "nature", crumbles: 0, drop: null,
    desc: "Black plates over lava. It breaks soon after you step on it."}],
];
