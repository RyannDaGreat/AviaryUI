/**
 * Blocks of the Hanging Caps (deep/biomes/hanging_caps.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `caps294`):
 *  - Glow Strand: a rope of glowing fibre that hangs from a cap to the floor. You climb it like a rope. Press Sprint on it to leap off along your view (deep/biomes/caps_watch.js reads `strand`).
 */

/** The strand's light (it lights the climb a little; the gills do the rest). */
const STRAND_LIGHT = 6;

export const CAPS_BLOCKS = [
  ["glow_strand", "Glow Strand", "glow_strand", {shape: "rope", solid: false, opaque: false, alpha: "cutout", hardness: 0.1, tool: "any", sound: "cloth", color: "#3fc9b0", light: STRAND_LIGHT, lightColor: "#5ff0d4",
    climb: true, strand: true, cat: "build", boxes: [[6, 0, 6, 10, 16, 10]],
    desc: "A glowing fibre rope. Climb it. Sprint to leap where you look."}],
];
