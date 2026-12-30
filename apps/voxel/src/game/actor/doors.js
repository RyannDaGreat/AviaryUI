/**
 * What an actor needs of the game's doors and gates (multiblock/manager.js): find the construct at a cell, open or close it, and plan and write a new one.
 * The actor places and uses doors with the same manager functions the player's clicks use (`planFor`, `commit`, `toggle`).
 */
import {facingOfYaw} from "../blocks.js";
import {KINDS} from "../multiblock/define.js";

/**
 * Query (reads the manager at each call). The door interface of an actor's realm over a game (or anything with `mb`: a MultiBlocks).
 *
 * @param {{mb: import("../multiblock/manager.js").MultiBlocks}} g
 * @returns {{constructAt: Function, toggle: Function, plan: Function, commit: Function}}
 */
export const doorsOfGame = g => ({
  constructAt: (x, y, z) => g.mb.constructAt(x, y, z),
  toggle: c => g.mb.toggle(c),
  plan: (kindKey, t, yaw, point) => g.mb.planFor(KINDS.get(kindKey), t, facingOfYaw(yaw), point),
  commit: (kindKey, plan) => g.mb.commit(KINDS.get(kindKey), plan),
});
