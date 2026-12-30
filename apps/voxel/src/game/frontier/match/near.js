/**
 * What "near" means for the Frontier: a villager (or a work place) is embodied (real body, real acts, real block edits, outcomes recorded) when it is within the render distance of the player,
 * and aggregate (the sim alone, on measured rates) when it is not. One definition, so life, crews, wayfarers, roadcrews, farms, pits and works can all ask the same question.
 * Glossary: view columns = the game's world.viewDistance (chunk columns of CS blocks); hysteresis = a body that is embodied stays so until it is a little further than it needed to become so (no flicker at the edge).
 */
import {CS} from "../../constants.js";

/** Share of the near radius a thing must be inside to BECOME embodied (it stays embodied until the full radius). The gap stops flicker at the edge. Today's life.js uses 90 / 110 = 0.82. Not approved by owner. */
export const ENTER_SHARE = 0.9;

/**
 * Pure function. The radius in blocks inside which things are embodied: the render distance of the player.
 * @param {number} viewColumns - world.viewDistance (columns) @returns {number} blocks
 * @example nearRadius(7) // 112 (the default view distance)
 * @example nearRadius(4) // 64 (the phone preset)
 */
export const nearRadius = viewColumns => viewColumns * CS;

/**
 * Pure function. Whether something `distance` blocks from the player is embodied, given whether it was embodied a moment ago (hysteresis).
 * @param {number} distance - blocks (horizontal) @param {number} viewColumns @param {boolean} wasNear
 * @example isNear(100, 7, false) // true (becomes near inside 0.9 x 112 = 100.8)
 * @example isNear(105, 7, false) // false
 * @example isNear(105, 7, true) // true (already embodied: stays until 112)
 */
export const isNear = (distance, viewColumns, wasNear) => distance < nearRadius(viewColumns) * (wasNear ? 1 : ENTER_SHARE);
