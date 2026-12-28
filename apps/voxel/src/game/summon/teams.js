/**
 * Teams of summoned creatures. A creature has `m.team`: "friendly", "neutral", or undefined (the default: the kind behaves as it always did, so a hostile kind comes for you).
 *
 * friendly: a hostile kind guards where it stands. It fights the nearest default-team hostile creature in sight, and stands down when none is near. It never goes for you, and marines do not shoot it.
 * neutral: a hostile kind leaves you and everyone alone until it has lost health, and then fights as a default one.
 * Default-team hostile creatures go for a friendly creature that is nearer to them than you are.
 * Kinds that are not hostile (animals) behave the same on every team: a team changes only who a fighter fights.
 *
 * It rides on the one hook the creature loop already has for "think about this target instead of the player" (`mobs.hooks.stand`, buddies/runtime.js): this module wraps it and
 * answers only when the Buddy code has no target. Blows between creatures are carried out by the Buddy code's wrapped `hurtPlayer` and `shoot` hooks, and a creature that is hit turns on its attacker there.
 */
import {standIn} from "../buddies/ai.js";

/** The team names `/summon` takes; "enemy" is the default team and sets no flag. */
export const TEAMS = ["enemy", "friendly", "neutral"];
/** Blocks: how far a friendly guard sees a foe, and how far a default-team fighter looks for a friendly creature. */
const SIGHT = 32;
/** Blocks: where the target of a creature that stands down is put (beyond any attack range), so its own AI sees nothing to fight and wanders. */
const FAR_AWAY = 4096;
/** Seconds between two looks for whether any friendly creature is alive (the default team's search is skipped while none is). */
const RECOUNT_PERIOD = 1;

/** Pure function. Whether a creature is a fighter of the default team: hostile, alive, and not marked friendly or neutral. */
const isEnemyFighter = o => !!o.def.hostile && !o.team && !o.friend && !o.buddy && !o.trainer && o.health > 0 && o.state !== "dormant";
/** Pure function. Whether a creature is a friendly one that a default-team fighter may go for. */
const isFriendlyTarget = o => o.team === "friendly" && o.health > 0;

/**
 * Query. The stand-in target of a creature, or null to leave the creature to its own AI (it thinks about the player). A creature that is told to stand down gets a stand-in that is
 * dead and far away.
 *
 * @param {object} mobs - the Mobs manager
 * @param {object} m - the creature
 * @param {boolean} friendlyAlive - whether any friendly creature may be alive
 * @param {{x: number, z: number}} player - the player nearest to the creature
 * @returns {object|null}
 */
function targetOf(mobs, m, friendlyAlive, player) {
  if (!m.def.hostile) return null;
  const b = m.body;
  if (m.team === "friendly") {
    const foe = mobs.grid.nearest(b.x, b.z, SIGHT, isEnemyFighter, m);
    return foe ? standIn(foe, m) : {...standIn(m, m), x: b.x + FAR_AWAY, dead: true, mob: null};
  }
  if (m.team === "neutral") return m.health < m.def.health ? null : {...standIn(m, m), x: b.x + FAR_AWAY, dead: true, mob: null};
  if (!friendlyAlive || !isEnemyFighter(m)) return null;
  const target = mobs.grid.nearest(b.x, b.z, SIGHT, isFriendlyTarget, m);
  if (!target) return null;
  return Math.hypot(target.body.x - b.x, target.body.z - b.z) < Math.hypot(player.x - b.x, player.z - b.z) ? standIn(target, m) : null;
}

/**
 * Command. Wraps the creature loop's `stand` hook so teams take effect. Safe to call again: it wraps once. Run it after the Buddies runtime is made (it installs the hook it wraps).
 *
 * @param {object} game
 * @returns {{friendlyAlive: boolean, noteFriendly: () => void, update: (dt: number) => void}} `noteFriendly` after a friendly creature is made; `update` once a frame
 */
export function installTeams(game) {
  const hooks = game.mobs.hooks, wrapped = hooks.stand;
  const state = {friendlyAlive: false, clock: 0, noteFriendly() { state.friendlyAlive = true; }, update(dt) {
    state.clock += dt;
    if (state.clock < RECOUNT_PERIOD) return;
    state.clock = 0;
    state.friendlyAlive = game.mobs.list.some(isFriendlyTarget);
  }};
  if (wrapped?.teams) return wrapped.teams;
  const stand = m => wrapped?.(m) ?? targetOf(game.mobs, m, state.friendlyAlive, game.mobs.ctx?.player ?? game.player.body);
  stand.teams = state;
  hooks.stand = stand;
  return state;
}
