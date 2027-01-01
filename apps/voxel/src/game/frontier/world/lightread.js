/**
 * The one way a villager reads light (main's ruling 12-30, not approved by the owner). The page lights a section in a mesh job; until a job has lit it, World.getLight answers the "unlit rule"
 * (sky 15 over the column's opaque top, sky 0 under a roof, no block light), which says "pitch dark" about a lit house. A villager must not act on that lie: a section nobody has lit reads UNKNOWN (null).
 * Glossary: unknown = no job has lit the section yet (World.isLit false); the villager keeps doing what he was doing, gets no "dark" interrupt, starts no new light-gated act (bodies.js watchLight, day/emergent.js judgeEvening,
 * pitdig.js lightSteps), and the seconds he spends in unknown are counted (bodies.unknownSeconds).
 * A world that cannot say which sections are lit (a test stand-in with no `isLit`) is lit everywhere, as before.
 */

/**
 * Query. The light at a cell as {sky, block, r, g, b}, or null when the section holds no light yet (unknown).
 * @param {{getLight: Function, isLit?: Function}} world
 * @param {number} x @param {number} y @param {number} z - block cell
 * @returns {{sky: number, block: number}|null}
 * @example readLight({getLight: () => ({sky: 15, block: 0}), isLit: () => true}, 0, 41, 0) // {sky: 15, block: 0}
 * @example readLight({getLight: () => ({sky: 0, block: 0}), isLit: () => false}, 0, 41, 0) // null (not lit yet: not "dark")
 * @example readLight({getLight: () => ({sky: 15, block: 0})}, 0, 41, 0) // {sky: 15, block: 0} (a world with no isLit)
 */
export function readLight(world, x, y, z) {
  return world.isLit && !world.isLit(x, y, z) ? null : world.getLight(x, y, z);
}

/**
 * Query. The light a body sees by at a cell, 0..15: the brighter of block light and sky light times the game's sky scale (bodies.js lightLevel), or null when the cell's light is unknown.
 * @param {{getLight: Function, isLit?: Function}} world @param {number} skyScale - 0.15 at night to 1 at noon @param {number} x @param {number} y @param {number} z
 * @returns {number|null}
 * @example levelAt({getLight: () => ({sky: 15, block: 9}), isLit: () => true}, 0.15, 0, 41, 0) // 9
 * @example levelAt({getLight: () => ({sky: 15, block: 0}), isLit: () => false}, 1, 0, 41, 0) // null
 */
export function levelAt(world, skyScale, x, y, z) {
  const l = readLight(world, x, y, z);
  return l ? Math.max(l.block, l.sky * skyScale) : null;
}
