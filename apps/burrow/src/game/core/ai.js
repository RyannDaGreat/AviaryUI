/**
 * AI archetype library: `ARCHETYPES[key]` is `{physics, init(e, game), update(e, game, dt), onHurt?(game, e, dealt, hit), onDeath?(game, e), damageTaken?(e)}`.
 * Hostile: walker hopper flier swooper burrower caster crawler turret ghost swimmer charger splitter mimic, plus flutter (harmless critters).
 * Friendly: minion_ground minion_fly minion_orbit minion_turret. The implementations live in core/ai/*.js; shared helpers in core/ai/common.js.
 *
 * Every dangerous attack has a telegraph: a pulse (`e.warn`), a pose, a shake and a sound key, for at least `params.windup` seconds.
 * All randomness is `game.rng`, so a seed replays the same behaviour.
 */
import {walker, hopper, charger, mimic} from "./ai/ground.js";
import {flier, swooper, ghost, flutter, swimmer} from "./ai/air.js";
import {burrower, crawler, caster, turret} from "./ai/special.js";
import {minion_ground, minion_fly, minion_orbit, minion_turret} from "./ai/minion.js";

const SPLIT_POP = 120;  // px/s of the sideways and upward kick the pieces get

/**
 * Command (archetype: `update` moves one creature per step). Splitter: moves like its `params.base` archetype; when it dies it bursts into `split.count` smaller copies of itself
 * (each `split.scale` of the size and hit points), until `split.generations` is used up.
 */
const splitter = {
  physics: "ground",
  base: e => ARCHETYPES[e.def.params.base],
  init(e, game) { e.ai.generation = e.ai.generation ?? 0; splitter.base(e).init(e, game); },
  update(e, game, dt) { splitter.base(e).update(e, game, dt); },
  onDeath(game, e) {
    const {split} = e.def.params, generation = e.ai.generation;
    if (generation >= split.generations) return;
    const cx = e.x + e.w / 2, bottom = e.y + e.h;
    for (let i = 0; i < split.count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const child = game.spawnEnemy(e.key, cx + side * e.w * 0.3, bottom, {scale: e.scale * split.scale, generation: generation + 1, hp: Math.max(1, Math.round(e.maxHp * split.scale)), damage: Math.round(e.damage * split.scale)});
      child.vx = side * SPLIT_POP; child.vy = -SPLIT_POP;
    }
  },
};

export const ARCHETYPES = {
  walker, hopper, flier, swooper, burrower, caster, crawler, turret, ghost, swimmer, charger, splitter, mimic, flutter,
  minion_ground, minion_fly, minion_orbit, minion_turret,
};

/**
 * Query. How a stunned or knocked-back creature moves: "ground" (gravity and tiles), "air" (tiles only) or "free" (no tiles).
 *
 * @example physicsOf({ai: {}, def: {ai: "walker", params: {}}}) // "ground"
 */
export function physicsOf(e) {
  const a = ARCHETYPES[e.def.ai];
  return a.physics === "param" ? (e.def.params.fly ? "air" : "ground") : a.physics;
}
