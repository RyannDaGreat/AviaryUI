/**
 * Blocks of the Spore Maze (deep/biomes/spore_maze.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `spore294`):
 *  - Spore Hedge: the maze's walls, a dense clipped wall of fungus. An axe cuts through it.
 *  - Spore Haze: a drifting violet cloud. You walk through it, slower, and your head swims (deep/biomes/spore_watch.js reads the `daze` flag).
 *  - Spore Cache: a woven basket in a dead end of the maze, with a few things in it.
 */

/** A haze slows the player to this share of the walking speed. */
const HAZE_SLOW = 0.7;
/** Light levels: the haze gives a faint violet glow (a thick bank of cells would flood the maze at more). */
const HAZE_LIGHT = 2;
/** Slots of a cache. */
const CACHE_SLOTS = 9;

export const SPORE_BLOCKS = [
  ["spore_hedge", "Spore Hedge", "spore_hedge", {hardness: 0.7, tool: "axe", sound: "grass", color: "#2c7f6a", cat: "nature",
    desc: "A clipped wall of dense fungus. An axe cuts through it."}],
  ["spore_haze", "Spore Haze", "spore_haze", {shape: "cube", solid: false, opaque: false, alpha: "blend", lightBlock: 0, light: HAZE_LIGHT, lightColor: "#b48cff", hardness: 0, tool: "any", drop: null,
    sound: "cloth", color: "#a67cf0", replaceable: true, slow: HAZE_SLOW, daze: true, cat: "nature",
    desc: "A thick violet spore cloud. It slows you and sways your view."}],
  ["spore_cache", "Spore Cache", {top: "spore_cache_top", bottom: "spore_cache_top", side: "spore_cache_side"}, {hardness: 1, tool: "axe", sound: "wood", color: "#7a6a4a", cat: "function", container: CACHE_SLOTS, loot: "maze_cache",
    desc: "A basket of dry fungus fibre, left in a maze dead end."}],
];
