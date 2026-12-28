/**
 * Shields. Hold one in your hand and hold right click to raise it: hits from the front are cut by the shield's `guard` share (small hits stop dead, and nothing
 * pushes you), and each block wears the shield. A hit from behind or the side goes through. The left click bashes like a blade. `Guard` is read by game.js
 * `hurtPlayer`. Registered by `registerShieldItems`, called last in items.js.
 */
/** Cosine of the half angle of the front that the shield covers (about 72 degrees to each side). */
const FRONT_COS = 0.3;
/** Closest an attacker can be (blocks) for a direction to mean anything: a blast on your feet is not blocked. */
const MIN_DISTANCE = 0.5;
/** A hit this big (damage) wears the shield one more point. */
const WEAR_PER_DAMAGE = 10;

/** Shields: `guard` is the share of a front hit that is cut; `damage`, `reach` and `cooldown` are the bash. */
export const SHIELDS = {
  riot_shield: {name: "Riot Shield", guard: 0.6, damage: 3, reach: 2.4, cooldown: 0.5, dur: 320, c1: "#3a4a5a", c2: "#b8c4d0", desc: "Hold right click to block. Cuts front hits by 60 percent.", recipe: [[["iron_ingot", 4], ["#plank", 2], ["fiber", 2]], "bench"]},
  tower_shield: {name: "Tower Shield", guard: 0.85, damage: 4, reach: 2.4, cooldown: 0.7, dur: 520, c1: "#5a4a2a", c2: "#8a8e98", desc: "A huge shield. Cuts front hits by 85 percent.", recipe: [[["iron_ingot", 6], ["slag_steel", 2], ["#plank", 2]], "forge"]},
};

/**
 * Pure function. What a hit does when a shield is up: null when it comes from behind or the side (or from too close), else the damage left (whole points, can be 0) and the push left.
 *
 * @param {{guard: number}} shield
 * @param {number[]} facing - [dx, dz] the way the player looks (any length)
 * @param {number[]} toAttacker - [dx, dz] from the player to where the hit came from
 * @param {number} amount - damage
 * @param {number} knock - push
 * @returns {{amount: number, knock: number}|null}
 *
 * @example guardHit({guard: 0.6}, [0, -1], [0, -5], 8, 4) // {amount: 3, knock: 1}  (from the front: 8 x 0.4 = 3.2, down to 3)
 * @example guardHit({guard: 0.6}, [0, -1], [0, 5], 8, 4) // null  (from behind)
 * @example guardHit({guard: 0.85}, [0, -1], [1, -1], 2, 4) // {amount: 0, knock: 1}  (a small hit stops dead)
 */
export function guardHit(shield, facing, toAttacker, amount, knock) {
  const f = Math.hypot(...facing), a = Math.hypot(...toAttacker);
  if (a < MIN_DISTANCE || f === 0 || (facing[0] * toAttacker[0] + facing[1] * toAttacker[1]) / (f * a) < FRONT_COS) return null;
  return {amount: Math.floor(amount * (1 - shield.guard)), knock: knock / 4};
}

export class Guard {
  /** @param {object} game - the Game */
  constructor(game) { this.g = game; }

  /** Query. The shield in the hand, when it is raised (right click held), else null. */
  raised() {
    const g = this.g, held = g.interact.held;
    return held?.guard && g.input.isDown("use") && !g.player.dead ? held : null;
  }

  /**
   * Command. A hit on the player: when a shield is up and the hit comes from the front, wears the shield and returns what is left of the hit, else null.
   * @returns {{amount: number, knock: number}|null}
   */
  absorb(amount, fx, fz, knock) {
    const g = this.g, shield = this.raised();
    if (!shield) return null;
    const p = g.player, dir = p.dir, hit = guardHit(shield, [dir[0], dir[2]], [fx - p.body.x, fz - p.body.z], amount, knock);
    if (!hit) return null;
    g.sound("mil_metal_hit", p.body.x, p.body.y, p.body.z, {volume: 0.7});
    if (g.interact.wearHeld(1 + Math.floor(amount / WEAR_PER_DAMAGE))) g.say("Your shield broke");
    return hit;
  }
}

/** Command. Registers the shields (as melee items with a `guard`). @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export function registerShieldItems(item, R) {
  for (const [key, s] of Object.entries(SHIELDS)) {
    item(key, s.name, "weapon", {damage: s.damage, dur: s.dur, stack: 1, reach: s.reach, cooldown: s.cooldown, guard: s.guard, desc: s.desc, icon: {kind: "wpn_shield", c1: s.c1, c2: s.c2, style: key}});
    R(key, 1, s.recipe[0], s.recipe[1]);
  }
}
