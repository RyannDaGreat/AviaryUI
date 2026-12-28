/**
 * Smashing: a vehicle that is stopped by a light barrier (a plank fence, a wooden door or gate, a glass wall) at speed goes through it instead of bouncing off. The heavier and faster
 * it is, the harder a barrier it breaks; the barrier takes some of its speed. Stone, bricks and terrain are never smashed: they stop a vehicle as before.
 */

/** Momentum (mass x speed, blocks per second) it takes to break one point of block hardness. A jeep at top speed (15 x 8) breaks a plank fence (hardness 1); a tank breaks a stone wall. */
export const MOMENTUM_PER_HARDNESS = 80;
/** Slower than this (blocks per second) a vehicle only bumps a barrier. */
export const SMASH_SPEED = 4;
/** Shapes (blocks.js `shape`) that are light barriers, and the key part that marks a glass wall. */
const BARRIER_SHAPES = new Set(["fence", "door"]), GLASS = /glass/;

/**
 * Pure function. Whether a block is a light barrier a vehicle can smash: a fence, door or gate shape, or a glass cube, that can be broken (hardness 0 or more).
 *
 * @param {{key: string, shape: string, hardness: number}|undefined} block
 * @returns {boolean}
 *
 * @example isBarrier({key: "fence", shape: "fence", hardness: 1}) // true
 * @example isBarrier({key: "glass", shape: "cube", hardness: 0.3}) // true
 * @example isBarrier({key: "stone", shape: "cube", hardness: 1.5}) // false
 * @example isBarrier({key: "iron_gate", shape: "cube", hardness: -1}) // false (unbreakable)
 */
export const isBarrier = block => !!block && block.hardness >= 0 && (BARRIER_SHAPES.has(block.shape) || (block.shape === "cube" && GLASS.test(block.key)));

/**
 * Pure function. Whether a vehicle of a mass at a speed breaks a block of a hardness.
 *
 * @param {number} mass @param {number} speed - blocks per second @param {number} hardness
 * @returns {boolean}
 *
 * @example breaks(8, 12, 1) // true (a jeep through a plank fence)
 * @example breaks(8, 12, 1.8) // false (a jeep stops at a stone wall)
 * @example breaks(60, 3, 1.8) // false (too slow: a tank only bumps)
 * @example breaks(60, 5, 1.8) // true
 */
export const breaks = (mass, speed, hardness) => Math.abs(speed) >= SMASH_SPEED && mass * Math.abs(speed) >= hardness * MOMENTUM_PER_HARDNESS;

/**
 * Pure function. The share of its speed a vehicle keeps after breaking blocks of the given hardnesses: what it spent (hardness x MOMENTUM_PER_HARDNESS) out of its momentum.
 *
 * @param {number} mass @param {number} speed @param {number[]} hardnesses
 * @returns {number} 0..1
 *
 * @example keptSpeed(8, 12, [1]).toFixed(2) // "0.17"
 * @example keptSpeed(60, 5, [1, 1]).toFixed(2) // "0.47"
 * @example keptSpeed(60, 5, []) // 1
 */
export const keptSpeed = (mass, speed, hardnesses) => Math.max(0, 1 - hardnesses.reduce((s, h) => s + h * MOMENTUM_PER_HARDNESS, 0) / (mass * Math.abs(speed)));
