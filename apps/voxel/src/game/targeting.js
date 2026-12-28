/**
 * Who a hostile thing may target. One rule for every system that picks the player as a target (creature AI, enemy crews, raids, traps, shots, scares):
 * only a living survival player can be targeted. A creative or spectator player is untargetable: hostiles do not aim at them, chase them, spawn for them
 * or fire at them, and drop any aggro the moment the mode changes. (Damage is blocked separately and for the same reason: player.js `hurt`.)
 */
import {SPECTATOR} from "./spectator.js";

/** The mode a player must be in to be a target. */
export const TARGET_MODE = "survival";

/**
 * Pure function. Whether hostile things may target a player.
 *
 * @param {{dead: boolean, mode: string}} player - a Player (player.js)
 * @returns {boolean}
 *
 * @example isTargetable({dead: false, mode: "survival"}) // true
 * @example isTargetable({dead: false, mode: "creative"}) // false
 * @example isTargetable({dead: false, mode: "spectator"}) // false
 * @example isTargetable({dead: true, mode: "survival"}) // false
 */
export const isTargetable = player => !player.dead && player.mode === TARGET_MODE;

/**
 * Pure function. The player as the creature manager (mobs.js `update`, `ctx.player`) sees them.
 * `dead` is what hostile creature code reads (`!ctx.player.dead` guards every attack, sight check and chase): it is true for anyone who is not a valid
 * target, so a new hostile kind that checks `dead` is right without knowing about modes. `gone` is true only when no body is there (dead or spectator):
 * friendly code (greetings, pets that follow, creatures that keep out of the body) reads it, so a creative player is still greeted and still has a cat.
 *
 * @param {{body: {x: number, y: number, z: number, w: number, h: number}, yaw: number, dead: boolean, mode: string}} player
 * @returns {{x: number, y: number, z: number, w: number, h: number, yaw: number, dead: boolean, gone: boolean, vampire: boolean}} vampire: the player is cursed (vampire/curse.js): the vampires of the castle leave them alone
 *
 * @example mobPlayerView({body: {x: 1, y: 2, z: 3, w: 0.6, h: 1.8}, yaw: 0, dead: false, mode: "creative"}) // {x: 1, y: 2, z: 3, w: 0.6, h: 1.8, yaw: 0, dead: true, gone: false}
 * @example mobPlayerView({body: {x: 0, y: 0, z: 0, w: 0.6, h: 1.8}, yaw: 0, dead: false, mode: "survival"}).dead // false
 */
export function mobPlayerView(player) {
  const b = player.body;
  return {x: b.x, y: b.y, z: b.z, w: b.w, h: b.h, yaw: player.yaw, dead: !isTargetable(player), gone: player.dead || player.mode === SPECTATOR, vampire: !!player.vampire};
}

/**
 * Pure function. Whether a creature manager player (`mobPlayerView`) has a body in the world that friendly code may react to: greetings, pets that follow,
 * creatures that keep out of the body. True for a creative player (untargetable but there). A hand-made view without `gone` counts as present unless `dead`.
 *
 * @param {{dead?: boolean, gone?: boolean}} view
 * @returns {boolean}
 *
 * @example isPresent({dead: true, gone: false}) // true (a creative player)
 * @example isPresent({dead: true, gone: true}) // false (a spectator or a dead player)
 * @example isPresent({dead: false}) // true
 * @example isPresent({dead: true}) // false (a hand-made view: `dead` alone means nobody is there)
 */
export const isPresent = view => !(view.gone ?? view.dead);
