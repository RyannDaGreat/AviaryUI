/**
 * Blocks of the Crystal Geode Hall (deep/biomes/geode_hall.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `geode294`):
 *  - Great Crystals (six hues): the solid, glowing crystal of the spears and the tree's branches. Striking one plays its note (deep/biomes/geode_ring.js).
 *  - Heart Crystal: the glassy trunk and crown of the tree; striking it makes the heart sing its song.
 *  - Prism Beams (six hues): thin coloured light the crown throws across the hall. Nothing to hold; they have no item.
 *  - Resonant Seal: the cage of the vault. No tool breaks it; the heart's song opens it.
 * Crystal is matt and never sparkles (geode_tiles.js).
 */

/** The six hues: [key, name, colour]. Their order is geode_geom.js HUES (a hue index counts in it) and the order of the notes (geode_geom.js PITCH). */
export const GEODE_HUES = [["amber", "Amber", "#ecb24e"], ["teal", "Teal", "#52cdb9"], ["rose", "Rose", "#e283ad"], ["violet", "Violet", "#9a5cf0"], ["azure", "Azure", "#4a8cff"], ["jade", "Jade", "#5ae08a"]];
/** Light level of a great crystal, of the heart, of a beam and of the seal. */
const GREAT_LIGHT = 11, HEART_LIGHT = 14, BEAM_LIGHT = 7, SEAL_LIGHT = 7;
/** Hardness (so how long a strike must last to break one) of a great crystal and of the heart: a right-click makes a note, only a long hold of the left button breaks one. */
const GREAT_HARDNESS = 5, HEART_HARDNESS = 8;
/** Shards a great crystal and the heart drop: [least, most]. */
const GREAT_SHARDS = [2, 4], HEART_SHARDS = [3, 6];

export const GEODE_BLOCKS = [
  ...GEODE_HUES.map(([k, n, c], hue) => [`giant_crystal_${k}`, `Great ${n} Crystal`, `giant_crystal_${k}`, {
    hardness: GREAT_HARDNESS, tool: "pick", tier: 1, sound: "crystal", color: c, lightColor: c, light: GREAT_LIGHT, opaque: false, alpha: "blend", lightBlock: 1, cat: "light",
    drop: `shard_${k}`, dropMin: GREAT_SHARDS[0], dropMax: GREAT_SHARDS[1], note: hue, desc: `A huge ${n.toLowerCase()} crystal that glows. Right-click it and it rings.`}]),
  ["heart_crystal", "Heart Crystal", "heart_crystal", {
    hardness: HEART_HARDNESS, tool: "pick", tier: 2, sound: "crystal", color: "#cfc4ff", lightColor: "#ece6ff", light: HEART_LIGHT, opaque: false, alpha: "blend", lightBlock: 1, cat: "light",
    drop: "shard_violet", dropMin: HEART_SHARDS[0], dropMax: HEART_SHARDS[1], heart: true, desc: "Clear crystal that splits light into colours. Right-click for a tune."}],
  ...GEODE_HUES.map(([k, n, c]) => [`prism_beam_${k}`, `${n} Prism Beam`, `prism_beam_${k}`, {
    shape: "cube", solid: false, opaque: false, alpha: "blend", lightBlock: 0, light: BEAM_LIGHT, lightColor: c, hardness: 0, tool: "any", drop: null, sound: "glass", color: c, replaceable: true, cat: "nature", hideItem: true,
    desc: `A beam of ${n.toLowerCase()} light from the heart crystal. Nothing to hold.`}]),
  ["resonant_seal", "Resonant Seal", "resonant_seal", {
    hardness: -1, sound: "crystal", color: "#b9a2ff", lightColor: "#b9a2ff", light: SEAL_LIGHT, opaque: false, alpha: "blend", lightBlock: 0, cat: "function", hideItem: true, seal: true,
    desc: "A cage of humming crystal. No tool breaks it. Play the heart's song and it opens."}],
];
