/**
 * The soldiers' hand grenades (owner msg 295: soldiers should "throw grenades at cover"). A soldier who has lost sight of you behind a wall lobs one over it: it arcs, bounces, lies
 * there fizzing for a second (you can run, or throw it back with a shield, or stay behind something thick) and goes off. A wall between the blast and you cuts its damage hard.
 * Not a world-eater: it carves no blocks (the Front's walls are the cover).
 */
import {aim, say} from "../enemies/kit.js";
import {muzzleOf, unit} from "../bestiary/outlaws.js";
import {blastLook} from "../combat.js";

/** The throw: launch speed (blocks per second), gravity of its arc, the seconds it lies still before it goes off, and the red of its fuse sparks. */
export const THROW = {speed: 15, gravity: 20, lie: 1.1, fizz: [1, 0.35, 0.2]};
/** The blast: radius (blocks), damage at the centre (before the mission's power), the share a wall in between lets through, and the knock on the player. */
export const BLAST = {radius: 4.5, damage: 9, covered: 0.2, knock: 5};

/**
 * Pure function. The share of a grenade's damage that reaches a target.
 * @param {number} dist - blocks from the blast @param {boolean} covered - a wall stands between @returns {number} 0..1
 * @example damageShare(0, false) // 1
 * @example damageShare(2.25, false) // 0.5
 * @example damageShare(2.25, true) // 0.1
 * @example damageShare(5, false) // 0 (outside the radius)
 */
export const damageShare = (dist, covered) => Math.max(0, 1 - dist / BLAST.radius) * (covered ? BLAST.covered : 1);

/**
 * Command. The blast: the look of it (flash, shake, smoke, sound), then the player hurt by distance and pushed, less behind a wall.
 * @param {object} game - needs player, world, sound, particles, hurtPlayer @param {number[]} at - [x, y, z] @param {number} power - the thrower's `power`
 */
export function grenadeBlast(game, at, power) {
  const p = game.player, b = p.body, chest = [b.x, b.y + 1, b.z], d = [chest[0] - at[0], chest[1] - at[1], chest[2] - at[2]], dist = Math.hypot(...d);
  game.sound("explosion_small", at[0], at[1], at[2]);
  blastLook(game, at[0], at[1], at[2], BLAST.radius / 2);
  if (p.dead || dist >= BLAST.radius) return;
  const covered = dist > 0.5 && !!game.world.raycast(at, unit(d), dist - 0.3), share = damageShare(dist, covered);
  game.hurtPlayer(BLAST.damage * power * share, at[0], at[2], BLAST.knock * share, "grenade");
}

/**
 * Command. Throws a grenade at the player: an arc that lands at his feet, a fuse that runs out `THROW.lie` seconds after it should have landed.
 * @param {object} a - AI step (the thrower is `a.m`)
 */
export function throwGrenade(a) {
  const {m, mobs, ctx} = a, p = ctx.player, from = muzzleOf(m), to = [p.x, p.y + 0.2, p.z], len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const v = aim(from, to, THROW.speed, THROW.gravity), power = m.bst.power ?? 1;
  mobs.hooks.shoot({x: from[0], y: from[1], z: from[2], vx: v[0], vy: v[1], vz: v[2], damage: 0, kind: "grenade", gravity: THROW.gravity, by: m.kind,
    extra: {fuse: len / THROW.speed + THROW.lie, fizz: THROW.fizz, onFuse: at => mobs.hooks.grenadeBlast(at, power), onPlayer: at => mobs.hooks.grenadeBlast(at, power)}});
  say(a, "ars_toss", 0.8);
  mobs.hooks.say("Grenade!");
}
