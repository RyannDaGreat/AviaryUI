/**
 * Which blocks are a made path (the block `path` and its looks on other ground: `path_sand`, ...), the one rule behind the walking bonus of every walker: the player (player.js), the villagers (frontier/world/bodies.js).
 */

/**
 * Pure function. Whether a block key is a made path: `path` or a key that starts with `path_`.
 * @param {string|undefined} key - blocks[id].key
 * @returns {boolean}
 * @example isPathKey("path") // true
 * @example isPathKey("path_sand") // true
 * @example isPathKey("pathfinder_stone") // false
 * @example isPathKey(undefined) // false
 */
export const isPathKey = key => /^path(_|$)/.test(key ?? "");
