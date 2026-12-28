/**
 * Throwables at play time: throwing a snowball (right click with one in hand), scooping one out of snow (right click on snow with an empty
 * hand, or sneaking with a snowball), what a snowball does where it lands (a push, harm to fire creatures, a puff of snow, a fire put out),
 * and the snowballs other players throw online (they fly here as well and push you when they hit).
 *
 * Online message `throw` {k: "snowball", p: [x, y, z], v: [vx, vy, vz]}: a player threw something (net/online.js routes it to onRemote).
 */
import {blocks, ID} from "../blocks.js";
import {ITEM} from "../items.js";
import {FULL_SNOW, THROW_SPEED, THROW_GRAVITY, HIT_KNOCK, PLAYER_PUSH, PLAYER_LIFT, scoopSnow, snowballDamage} from "./snowball.js";

/** Where a thrown snowball leaves, relative to the eye: blocks forward and down (the throwing hand, just below the view). */
const THROW_FROM = {forward: 0.5, down: 0.15};
/** Snow puff where a snowball lands: colour, particle count, speed (blocks per second), size (blocks), life (seconds), gravity. */
const PUFF = {rgb: [0.95, 0.97, 1], n: 10, speed: 2.2, size: 0.09, life: 0.5, gravity: 9};
/** Kinds a remote throw may be; anything else in a message is an error. */
const REMOTE_KINDS = new Set(["snowball"]);
/** Decimals kept for positions and speeds in a throw message. */
const NET_DECIMALS = 100;

/**
 * Pure function. Eighths of snow in a block definition: FULL_SNOW for a snow block, the layer's level for a snow layer, 0 for anything else.
 *
 * @param {{key: string, snowLevel?: number}} def
 * @returns {number}
 *
 * @example snowEighths({key: "snow"}) // 8
 * @example snowEighths({key: "snow_layer_3", snowLevel: 3}) // 3
 * @example snowEighths({key: "stone"}) // 0
 */
export const snowEighths = def => def.key === "snow" ? FULL_SNOW : def.snowLevel ?? 0;

/**
 * Pure function. The block key that holds `eighths` of snow: air (null) for 0, a layer for 1..7, the snow block for a full one.
 *
 * @param {number} eighths
 * @returns {string|null}
 *
 * @example snowKeyOf(6) // "snow_layer_6"
 * @example snowKeyOf(0) // null
 * @example snowKeyOf(8) // "snow"
 */
export const snowKeyOf = eighths => eighths <= 0 ? null : eighths >= FULL_SNOW ? "snow" : `snow_layer_${eighths}`;

const rounded = a => a.map(v => Math.round(v * NET_DECIMALS) / NET_DECIMALS);

export class Throwables {
  /** @param {object} game - needs player, inventory, projectiles, particles, sim, world, mobs, weather.fires, sound(), drop(), hand, net */
  constructor(game) { this.g = game; }

  /**
   * Command. Right click: scoop snow (empty hand, or sneaking with a snowball, aimed at snow) or throw the snowball in hand.
   *
   * @param {{x: number, y: number, z: number, id: number}|null} target - the block aimed at
   * @param {object|null} held - item definition in hand
   * @param {boolean} sneaking
   * @param {boolean} aimingAtCreature - a creature is under the crosshair (an empty hand then talks to it instead)
   * @returns {boolean} whether this handled the click
   */
  use(target, held, sneaking, aimingAtCreature) {
    const snowHere = target && snowEighths(blocks[target.id]) > 0;
    if (!held && snowHere && !aimingAtCreature) return this.scoop(target);
    if (held?.throwable !== "snowball") return false;
    if (sneaking && snowHere) return this.scoop(target);
    this.throwSnowball();
    return true;
  }

  /** Command. Takes a snowball out of the snow aimed at: the snow there sinks by two eighths. */
  scoop(t) {
    const g = this.g, {left, chance} = scoopSnow(snowEighths(blocks[t.id])), key = snowKeyOf(left);
    g.sim.set(t.x, t.y, t.z, key ? ID[key] : 0);
    g.sound("snowball_scoop", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    g.particles.chips(t.x, t.y, t.z, PUFF.rgb, PUFF.n / 2, PUFF.speed / 2);
    g.hand.swingNow();
    if (Math.random() < chance) {
      const leftover = g.inventory.add(ITEM.snowball, 1);
      if (leftover) g.drop("snowball", leftover, t.x + 0.5, t.y + 1, t.z + 0.5);
    }
    return true;
  }

  /** Command. Throws one snowball from the hand along the view (survival uses it up) and tells the other players. */
  throwSnowball() {
    const g = this.g, p = g.player, d = p.dir, e = p.eye;
    const pos = [e[0] + d[0] * THROW_FROM.forward, e[1] - THROW_FROM.down, e[2] + d[2] * THROW_FROM.forward], vel = d.map(v => v * THROW_SPEED);
    this.launch(pos, vel, "player");
    g.sound("snowball_throw");
    g.hand.swingNow();
    if (p.mode !== "creative") g.inventory.takeOne(g.inventory.selected);
    if (g.net?.online && g.net.transport) g.net.online.broadcast("throw", {k: "snowball", p: rounded(pos), v: rounded(vel)});
  }

  /**
   * Command. Puts one snowball in the air.
   *
   * @param {number[]} pos @param {number[]} vel - blocks and blocks per second
   * @param {"player"|"ghost"} owner - "player": this player threw it and it hits creatures; "ghost": another player's, it can hit this player
   */
  launch(pos, vel, owner) {
    this.g.projectiles.fire({pos, vel, gravity: THROW_GRAVITY, damage: 0, owner, look: "snowball",
      extra: {onMob: (m, shot) => this.hitCreature(m, shot.pos), onBlock: (at, block) => this.land(at, block), onPlayer: at => this.hitPlayer(at)}});
  }

  /** Command. A snowball hits a creature: a push for all, harm for fire creatures. */
  hitCreature(m, from) {
    const g = this.g, c = m.centre ?? [m.body.x, m.body.y + m.body.h / 2, m.body.z];
    g.damageMob(m, snowballDamage(m.def, m.kind), from, HIT_KNOCK);
    this.puff(c);
  }

  /** Command. Another player's snowball hits you: a little push away from where it came, no harm. */
  hitPlayer(at) {
    const g = this.g, b = g.player.body, dx = b.x - at[0], dz = b.z - at[2], d = Math.hypot(dx, dz) || 1;
    g.player.push(dx / d * PLAYER_PUSH, PLAYER_LIFT, dz / d * PLAYER_PUSH);
    this.puff([b.x, b.y + b.h * 0.7, b.z]);
  }

  /** Command. A snowball lands on a block: a puff of snow, and a fire on that block (or on the block in front of the face) goes out. */
  land(at, block) {
    this.puff(at);
    if (!block) return;
    const fires = this.g.weather?.fires;
    if (!fires) return;
    for (const [x, y, z] of [[block.x, block.y, block.z], [block.x + block.nx, block.y + block.ny, block.z + block.nz]]) {
      const key = `${x},${y},${z}`, f = fires.map.get(key);
      if (f) fires.putOut(f, key);
    }
  }

  /** Command. The burst of snow and the crunch where a snowball ends. */
  puff(at) {
    this.g.particles.burst(at, PUFF.rgb, PUFF.n, PUFF.speed, PUFF.size, PUFF.life, PUFF.gravity);
    this.g.sound("snowball_hit", at[0], at[1], at[2]);
  }

  /** Command. Another player threw something: it flies here too, with its sound. Throws on a bad message. */
  onRemote(m) {
    if (!REMOTE_KINDS.has(m?.k) || m.p?.length !== 3 || m.v?.length !== 3 || ![...m.p, ...m.v].every(Number.isFinite)) throw new Error(`bad throw message: ${JSON.stringify(m)}`);
    this.launch(m.p, m.v, "ghost");
    this.g.sound("snowball_throw", m.p[0], m.p[1], m.p[2]);
  }
}
