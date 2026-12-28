/**
 * Meteor storms at play time (`game.meteors`). The schedule is storm.js (pure, from the world clock, the same for every player). This class:
 *  - warns the player in the chat and as a pill when a storm is about to start within WARN_REACH blocks;
 *  - while a storm falls, draws each meteor as a bright streak coming down a slanted line (particles only: nothing is allocated per frame beyond a few arrays), and at its
 *    landing carves a crater (combat.js `explodeAt`: small blast, small damage), sets what burns alight (weather fires) and may leave Asteroid Chunks (mine them for ore);
 *  - leaves HOT rock (the Hot Meteorite, blockdefs.js) in the craters: it glows, smokes and burns what touches it, then cools into an Asteroid Chunk (heat.js). Some craters are guarded by little Moon Men who climb out of the rock and leave when it cools (guards.js).
 *
 * Online nothing is sent: every player computes the same storm. A block change goes through `world.onEdit` like any other, so the craters and chunks reach everyone;
 * the chunks are only placed by the player who `net.owns` the column, so two players do not both add one. Nothing is saved: a crater is just a changed block.
 * Command `/meteorstorm` starts a storm near you now (solo or online; online it is local to you).
 */
import {CommandError} from "../commands.js";
import {allows, worldIdOf} from "../universe/profiles.js";
import {ID, blocks} from "../blocks.js";
import {items} from "../items.js";
import {HotOre} from "./heat.js";
import {placeGuards} from "./guards.js";
import {stormsNear, impactsBetween, fallPosition, phaseOf, describeWhere, FALL_S, RADIUS, DURATION_S} from "./storm.js";

/** Blocks from the player within which a storm is announced, and within which the player still sees and hears its meteors (the loaded world ends before this). */
const WARN_REACH = 420, SCAN_REACH = WARN_REACH + RADIUS;
/** Seconds a storm stays in the list after it ends (one day), so a late visitor still finds its crater field. */
const LINGER_S = 720;
/** Seconds between scans for storms near the player. */
const SCAN_EVERY_S = 1;
/** Damage of a crater blast to creatures (explodeAt `damage`; the player takes a halved blast because the owner is "player"), and the extra reach (blocks) of fire round a crater. */
const IMPACT_DAMAGE = 2, FIRE_REACH = 1;
/** Trail particles per falling meteor per frame: size, life (s), and the head's colour. */
const TRAIL = {size: 0.28, life: 0.5, head: [1, 0.85, 0.5], tail: [1, 0.45, 0.15]};
/** A storm that the command starts: blocks ahead of the player (they stand at its edge, so craters fall around them, not on their head), and seconds until the first meteor. */
const FORCED_AHEAD = RADIUS + 8, FORCED_LEAD_S = 6;

/**
 * Pure function. The text of the warning line.
 *
 * @param {number} dx @param {number} dz - from the player to the storm centre (blocks)
 * @returns {string}
 * @example warningText(300, 0) // "Meteor storm warning: rocks will fall on the area about 300 blocks east in less than a minute. Stay away from it."
 */
export const warningText = (dx, dz) => `Meteor storm warning: rocks will fall on the area ${describeWhere(dx, dz)} in less than a minute. Stay away from it.`;

export class MeteorStorms {
  /** @param {import("../game.js").Game} game */
  constructor(game) {
    this.g = game;
    this.heat = new HotOre(game, items); // the hot rock of the craters: glow, smoke, burn, warning (heat.js)
    this.reset();
  }

  /** Command. Forgets every storm in view (a new world, or the clock jumped). */
  reset() {
    this.storms = []; this.scanAcc = SCAN_EVERY_S; this.heat.reset();
    this.warned = new Set(); this.seen = new Set(); this.falling = []; this.last = null; this.forced = [];
  }

  /** Query. The world clock in seconds: online the wall clock (every player's day is the same day, net.js), offline the day count and the time of day. */
  clockSeconds() {
    const g = this.g, day = g.net.dayLength;
    return g.net.commons ? Date.now() / 1000 : (g.sundries.days + g.timeOfDay) * day;
  }

  /** Command. Starts a storm near the player now, `FORCED_LEAD_S` seconds from now, with its centre ahead of the player. @returns {object} the storm */
  force() {
    const g = this.g, b = g.player.body, t = this.clockSeconds(), yaw = g.player.yaw;
    const storm = {id: `forced:${Math.round(t)}`, day: -1, x: b.x - Math.sin(yaw) * FORCED_AHEAD, z: b.z - Math.cos(yaw) * FORCED_AHEAD, start: t + FORCED_LEAD_S, end: t + FORCED_LEAD_S + DURATION_S, warn: t - 1};
    this.forced.push(storm); this.storms.push(storm);
    return storm;
  }

  /** Command. One frame: scan for storms near the player, announce, draw the falling meteors and land the ones that arrive. @param {number} dt */
  update(dt) {
    const g = this.g;
    this.heat.update(dt); // hot rock stays hot (and burns) in any world, after any storm
    if (!allows(worldIdOf(g.world), "sky:meteor_storm") || g.space.inSpace) return;
    const t = this.clockSeconds(), last = this.last ?? t;
    this.last = t;
    if (Math.abs(t - last) > DURATION_S) { this.seen.clear(); this.falling.length = 0; return this.rescan(t); } // time jumped (sleeping, a loaded save): no catch-up of the meteors missed
    this.scanAcc += dt;
    if (this.scanAcc >= SCAN_EVERY_S) { this.scanAcc = 0; this.rescan(t); }
    for (const s of this.storms) this.step(s, last, t);
    this.drawFalling(t);
  }

  /** Query. Whether the sky should show a meteor shower: a storm near the player is warning or falling (the far meteors of the shader are the sky cue for the warning). */
  skyActive() {
    return this.last !== null && this.storms.some(s => { const phase = phaseOf(s, this.last); return phase === "warning" || phase === "falling"; });
  }

  /** Command. Rebuilds the list of storms near the player for the days around now. */
  rescan(t) {
    const g = this.g, b = g.player.body, day = g.net.dayLength, today = Math.floor(t / day);
    const found = [...this.forced.filter(s => t < s.end + LINGER_S)];
    for (const d of [today - 1, today]) for (const s of stormsNear(b.x, b.z, d, day, SCAN_REACH)) found.push(s);
    this.storms = found.filter(s => t < s.end + LINGER_S);
    this.forced = this.forced.filter(s => t < s.end + LINGER_S);
  }

  /** Command. What one storm does between the last frame and this one: its warning, the meteors that start to fall, the ones that land. */
  step(s, from, to) {
    const g = this.g, b = g.player.body, phase = phaseOf(s, to);
    if (phase === "warning" && !this.warned.has(s.id) && Math.hypot(s.x - b.x, s.z - b.z) <= WARN_REACH) {
      this.warned.add(s.id);
      const text = warningText(s.x - b.x, s.z - b.z);
      g.say(text); g.chat.post(text, {kind: "info"});
    }
    if (to < s.start - FALL_S || from > s.end) return;
    for (const i of impactsBetween(s, from, to + FALL_S)) {
      const key = `${s.id}:${i.k}`;
      if (this.seen.has(key)) continue;
      this.seen.add(key);
      const y = g.world.topY(i.x, i.z);
      if (y < 0) continue; // an unloaded column: too far away to see or hear
      this.falling.push({i, y, land: i.t});
      g.sound("ars_seeker", i.x + 0.5, y + FALL_S * 20, i.z + 0.5, {volume: 0.5});
    }
    if (to > s.end + FALL_S) for (const key of [...this.seen]) if (key.startsWith(`${s.id}:`)) this.seen.delete(key);
  }

  /** Command. Draws every falling meteor as a streak of particles and lands the ones whose time has come. @param {number} t - seconds */
  drawFalling(t) {
    const g = this.g, rest = [];
    for (const f of this.falling) {
      const left = f.land - t;
      if (left <= 0) { this.land(f.i, f.y); continue; }
      const p = fallPosition(f.i, f.y, left);
      g.particles.add(p, [0, 0, 0], TRAIL.head, TRAIL.size, TRAIL.life, 0);
      g.particles.add(p.map((v, k) => v + (Math.random() - 0.5) * 0.4 + (k === 1 ? 0.6 : 0)), [0, 1, 0], TRAIL.tail, TRAIL.size * 0.7, TRAIL.life, -1);
      rest.push(f);
    }
    this.falling = rest;
  }

  /**
   * Command. A meteor lands: a crater (explodeAt), fire on what burns round it and, for some impacts, Asteroid Chunks on the crater floor (only when this player owns the column online).
   * @param {object} i - storm.js impactOf record @param {number} y - the top of the column when the meteor started to fall
   */
  land(i, y) {
    const g = this.g, id = ID.mt_hot; // fresh rock is hot; it cools into ID.mt_asteroid by itself (sim.js, heat.js)
    g.explode(i.x + 0.5, y + 0.5, i.z + 0.5, i.crater, {damage: IMPACT_DAMAGE, owner: "player"});
    const reach = Math.ceil(i.crater) + FIRE_REACH, fires = g.weather.fires;
    for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
      const x = i.x + dx, z = i.z + dz, top = g.world.topY(x, z);
      if (top >= 0 && dx * dx + dz * dz <= reach * reach) for (let dy = 0; dy >= -1; dy--) fires.ignite(x, top + dy, z);
    }
    if (!i.chunks || !g.net.owns(i.x, i.z)) return;
    for (let k = 0; k < i.chunks; k++) {
      const x = i.x + (k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) : 0), top = g.world.topY(x, i.z);
      if (top >= 0 && g.world.getBlock(x, top + 1, i.z) === 0 && !blocks[g.world.getBlock(x, top, i.z)].liquid) g.sim.set(x, top + 1, i.z, id);
    }
    placeGuards(g, i); // the crater's guards climb out of the hot rock (guards.js: only here, only with this rock)
  }

}

/**
 * Command. Registers the `/meteorstorm` chat command (called from game.js with the chat registry).
 * @param {import("../commands.js").CommandRegistry} registry
 */
export function registerMeteorCommands(registry) {
  registry.register({name: "meteorstorm", usage: "/meteorstorm", help: "Start a meteor storm near you in a few seconds (testing; online it only happens for you).", run: game => {
    if (!game.meteors) throw new CommandError("No world is running.");
    const s = game.meteors.force();
    return `A meteor storm starts in ${Math.round(s.start - game.meteors.clockSeconds())} seconds ahead of you, about ${Math.round(Math.hypot(s.x - game.player.body.x, s.z - game.player.body.z))} blocks away.`;
  }});
}

