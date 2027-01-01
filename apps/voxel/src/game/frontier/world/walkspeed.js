/**
 * The one walking speed of a villager at pace 1 (blocks per second on open ground). life.js (the plan), rounds.js (the rounds), the body layer's callers and the headless harness all read it from here.
 * Two arms, chosen when the page or the test starts (the default is "walk", the player's own walking speed, main's ruling: villagers use the player's mechanics, and a villager going somewhere to do something walks as the player walks):
 *   "sneak": PLAYER.sneak, 1.7 blocks per second (the speed the game ran with before; choose it to compare).
 *   "walk" (default): PLAYER.walk, 4.4 blocks per second, the player's own walking speed. Every walk of a villager (work errands, shopping, fetching, going home, the rounds) is this speed times the person's pace; no state walks slower (there is no separate leisure pace).
 * Choose with the environment variable FRONTIER_WALK=sneak (node) or the page's `?frontierWalk=sneak` (browser). A name that is not an arm throws.
 * Glossary: arm = one setting of an experiment; pace = a person's share of this speed (life.js paceOf: children faster, the old slower).
 */
import {PLAYER, PATH_BONUS} from "../../player.js";

/** The arms: name -> blocks per second. */
export const WALK_ARMS = {sneak: PLAYER.sneak, walk: PLAYER.walk};
/** The arm used when nothing chooses one: the player's walk (before main's ruling of 2026-12-30 it was "sneak"). */
export const DEFAULT_ARM = "walk";

/**
 * Pure function. The speed of an arm by name.
 * @param {string} arm
 * @returns {number} blocks per second
 * @example speedOfArm("sneak") // 1.7
 * @example speedOfArm("walk") // 4.4
 * @example speedOfArm("run") // throws: unknown walk arm "run"
 */
export function speedOfArm(arm) {
  if (!(arm in WALK_ARMS)) throw new Error(`unknown walk arm "${arm}" (arms: ${Object.keys(WALK_ARMS).join(", ")})`);
  return WALK_ARMS[arm];
}

/**
 * Query. The arm the process was started with: FRONTIER_WALK in node, `?frontierWalk=` in the page, else DEFAULT_ARM.
 * @returns {string}
 */
export const chosenArm = () => globalThis.process?.env?.FRONTIER_WALK ?? new URLSearchParams(globalThis.location?.search ?? "").get("frontierWalk") ?? DEFAULT_ARM;

/** The surface rule of the sneak arm: a made path is walked twice as fast (the sim's paths.speed.path, v8/v9 data PATH_SPEED). Not approved by owner. */
export const SNEAK_ARM_PATH_SPEED = 2;

/** A villager's walking speed at pace 1, blocks per second on open ground (fixed when the module loads). */
export const WALK_SPEED = speedOfArm(chosenArm());

/**
 * A villager's relative speed over a made path (1 = open ground; bodies.js pathSpeed). The "walk" arm uses the player's rule (player.js PATH_BONUS: the sprint's pace at a walk's cost, no speed above the player's sprint);
 * the "sneak" arm keeps the sim's 2.
 */
/** The fastest a body ever moves, blocks per second, over any ground: the player's sprint in the "walk" arm (no walker is faster than the player's best); unlimited here in the "sneak" arm, which keeps today's numbers (bodies.js RUN_MAX x the path speed). */
export const SPEED_CEILING = chosenArm() === "walk" ? PLAYER.sprint : Infinity;
export const PATH_SPEED = chosenArm() === "walk" ? PATH_BONUS : SNEAK_ARM_PATH_SPEED;
