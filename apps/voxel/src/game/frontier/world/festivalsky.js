/**
 * The fireworks of a festival: on the evening of a fireworks festival the sim records (occasions.js, event kind "festival"), the show goes up when the evening's program says (gathering.js: when it is
 * night and the song is over, the crowd turned to the sky). A shell is lit from the launch spot beside the gathering (life.js eveningOf), climbs with a trail of sparks, then bursts over the crowd in a
 * big ball of coloured sparks with a glitter inside, a burst sound (late by the sound's travel time to the player) and a flash of light on the roofs below that fades.
 * Which shells are due is a function of the clock alone (the program's shell times), so x1 and x100 show the same show and a jump of the clock leaves no shell hanging. The climb and the sparks are
 * drawn in real seconds, so they are put on the clock too (`scaleOf`): at x100 a climb of two seconds takes 0.02 real seconds and the sparks live 0.03 real seconds (a flicker, true to the clock), so no
 * spark outlives the night; a rocket still up when the night ends is gone. Every number is invented and not approved by owner.
 *
 * Glossary: shell = one firework; due = its time of day came since the last frame; rocket = a shell on its way up; burst = the ball of sparks at the top; launch spot = where the shells are lit from.
 */
import {shellAt} from "./occasions.js";
import {shellsBetween, occasionTime} from "./gathering.js";
import {delayFor} from "../../sfx/sky.js";
import {dayPhase} from "../../alive/dayphase.js";

/** The most a time of day may move between two frames, beyond what the clock's own speed moves it (a day is 1), and still count as the clock running: a jump of the clock (a skip, a year jump) would fire the whole show in one frame. */
const MAX_STEP = 0.01;
/** How far from the player (blocks) a festival's shells are made: past it nothing is drawn or heard (the sounds are quiet past the audible radius). */
const SKY_REACH = 160;
/** The colours of the sparks (rgb 0..1). */
const SHELL_COLORS = [[1, 0.3, 0.25], [1, 0.85, 0.3], [0.4, 0.8, 1], [0.6, 1, 0.5], [1, 0.5, 0.9]];
/** The glitter inside every burst: a warm white. */
const GLITTER_COLOR = [1, 0.95, 0.75];
/** The sparks of a burst: count, speed (blocks/s), size (blocks), life (s) and gravity (blocks/s^2, positive pulls down: effects.js). The glitter is a smaller, slower, shorter second ball. */
const SPARKS = {count: 150, speed: 9, size: 0.55, life: 3, gravity: 4};
const GLITTER = {count: 50, speed: 4, size: 0.4, life: 2.2, gravity: 2};
/** The climb: speed (blocks/s) of the rocket, the trail it leaves (a spark every TRAIL_SPACING blocks, each with this size, life and gravity) and the spread of the trail's sparks (blocks/s). */
const RISE_SPEED = 14, TRAIL_SPACING = 0.7, TRAIL = {size: 0.3, life: 0.8, gravity: 2, drift: 0.5};
/** The flash of a burst on the roofs and walls: the light's level (game.dynamicLights: a guard's torch is 11) and the seconds it takes to fade out. */
const FLASH_LEVEL = 30, FLASH_SECONDS = 1.4;
/** Blocks above the ground a shell is lit at. */
const LAUNCH_HEIGHT = 1;
/** Volumes of the launch whoosh and of the burst's bang (the home world's show uses the same: finds/festive/fireworks.js WHOOSH_VOLUME, BANG_VOLUME), and the crackle that follows a burst: seconds after the bang and its level against the bang. */
export const WHOOSH_VOLUME = 0.3, BANG_VOLUME = 0.55, CRACKLE_AFTER = 0.25, CRACKLE_LEVEL = 0.6;

/**
 * Pure function. The heights a rocket's trail leaves a spark at while it climbs from `from` to `to` (exclusive of `from`, inclusive of `to`), a spark every `spacing` blocks.
 *
 * @param {number} from - blocks @param {number} to - blocks, higher than `from` @param {number} spacing - blocks, above 0
 * @returns {number[]} heights, rising
 * @example trailHeights(0, 2, 0.5) // [0.5, 1, 1.5, 2]
 * @example trailHeights(1, 1.2, 0.5) // [] (it did not climb a whole spacing)
 */
export function trailHeights(from, to, spacing) {
  const out = [];
  for (let h = Math.floor(from / spacing + 1e-9) + 1; h * spacing <= to + 1e-9; h++) out.push(h * spacing);
  return out;
}

/**
 * Pure function. The strength 0..1 of a burst's flash `age` seconds after it burst: full at once, gone after FLASH_SECONDS.
 *
 * @param {number} age - seconds @returns {number}
 * @example flashStrength(0) // 1
 * @example flashStrength(FLASH_SECONDS / 2) // 0.5
 * @example flashStrength(FLASH_SECONDS * 2) // 0
 */
export const flashStrength = age => Math.max(0, 1 - age / FLASH_SECONDS);

/**
 * Pure function. Where a rocket is when it has climbed to height `y`: on the straight line from the launch spot at the ground to the burst at the top (the shell is lit beside the crowd and bursts over it).
 *
 * @param {{x0: number, z0: number, y0: number, x1: number, z1: number, top: number}} r - launch point (x0, z0, y0) and burst point (x1, z1, top) @param {number} y - height of the rocket
 * @returns {{x: number, z: number}}
 * @example rocketAt({x0: 0, z0: 0, y0: 10, x1: 8, z1: -4, top: 30}, 20) // {x: 4, z: -2} (half way up, half way across)
 */
export function rocketAt(r, y) {
  const k = (y - r.y0) / (r.top - r.y0);
  return {x: r.x0 + (r.x1 - r.x0) * k, z: r.z0 + (r.z1 - r.z0) * k};
}

/**
 * Pure function. How the real-time numbers of an effect (spark life in seconds, spark speed in blocks per second, gravity in blocks per second squared) change so that it plays on the clock at `speed`
 * (game seconds per real second): the same shape in 1/speed of the real time. The distance a spark flies stays the same: speed times speed, life over speed, gravity times speed squared.
 *
 * @param {number} speed - game seconds per real second, above 0
 * @returns {{life: number, speed: number, gravity: number}} factors
 * @example scaleOf(1) // {life: 1, speed: 1, gravity: 1}
 * @example scaleOf(100) // {life: 0.01, speed: 100, gravity: 10000} (a 3 s spark lives 0.03 real seconds)
 */
export const scaleOf = speed => ({life: 1 / speed, speed, gravity: speed * speed});

/**
 * Pure function. Whether a time of day is night, when the shells may be seen (alive/dayphase.js: the same night the program waits for).
 *
 * @param {number} tod - time of day 0..1 @returns {boolean}
 * @example isNight(0.73) // true
 * @example isNight(0.2) // false
 */
export const isNight = tod => dayPhase(tod) === "night";

export class FestivalSky {
  /** @param {object} rt - the FrontierRuntime (g, plan, ground) @param {(town: object) => object|null} eveningOf - Avatars.eveningOf */
  constructor(rt, eveningOf) { this.rt = rt; this.g = rt.g; this.eveningOf = eveningOf; this.last = null; this.rockets = []; this.flashes = []; this.tod = 0; this.speed = 1; }

  /**
   * Command. One frame: sends up the shells due since the last frame over each festival town near the player, climbs the rockets (a trail of sparks), bursts the ones that arrived and fades the flashes.
   * Mutates `rockets` and `flashes`.
   *
   * @param {number} tod - time of day 0..1 @param {{x: number, z: number}} player - the player's body @param {number} dt - real seconds since the last frame
   * @param {(town: object) => object|null} occasionOf - the town's occasion today (cheap), asked before the evening's program is built
   * @param {number} [speed] - the clock's speed (game seconds per real second); the climb and the sparks play on the clock (scaleOf)
   */
  update(tod, player, dt, occasionOf, speed = 1) {
    this.tod = tod; this.speed = speed;
    this.climb(dt, player);
    this.flashes = this.flashes.filter(f => (f.age += dt * speed) < FLASH_SECONDS); // the flash fades on the clock too
    const last = this.last, running = speed * dt / this.g.ages.daySeconds; // how far the clock moved in this frame by its own speed
    this.last = tod;
    if (last === null || tod < last || tod - last > running + MAX_STEP) return; // the first frame, a new day or a jump of the clock
    for (const town of this.rt.plan.towns) {
      const occasion = occasionOf(town);
      if (occasion?.kind !== "festival" || Math.hypot(player.x - occasion.site.spot[0], player.z - occasion.site.spot[1]) > SKY_REACH) continue;
      const evening = this.eveningOf(town);
      if (evening.launch) for (const k of shellsBetween(evening.program.shellTimes, occasionTime(last), occasionTime(tod))) this.launch(evening, k, player);
    }
  }

  /** Command. One shell goes up: its whoosh at the launch spot, and a rocket that climbs from there to the height and place the shell bursts at over the crowd. */
  launch({launch, middle, occasion}, k, player) {
    const burst = shellAt(middle, occasion.id, k), ground = this.rt.ground.heightAt(Math.floor(launch[0]), Math.floor(launch[1])) + LAUNCH_HEIGHT;
    this.g.sound("firework_launch", launch[0], ground, launch[1], {volume: WHOOSH_VOLUME});
    this.rockets.push({x0: launch[0], z0: launch[1], y0: ground, x1: burst.x, z1: burst.z, x: launch[0], z: launch[1], y: ground, top: this.rt.ground.heightAt(Math.floor(burst.x), Math.floor(burst.z)) + burst.up, rgb: SHELL_COLORS[k % SHELL_COLORS.length]});
  }

  /**
   * Command. Climbs every rocket by dt real seconds on the clock (dt times the clock's speed game seconds), leaving its trail; one that reached its height bursts, one still up when the night ends is gone
   * (no spark in daylight at any speed). A paused clock (speed 0) climbs nothing. Mutates `rockets`.
   */
  climb(dt, player) {
    if (!(this.speed > 0)) return;
    const particles = this.g.particles, k = scaleOf(this.speed), drift = TRAIL.drift * k.speed;
    this.rockets = this.rockets.filter(r => {
      if (!isNight(this.tod)) return false;
      const y1 = Math.min(r.top, r.y + RISE_SPEED * dt * this.speed);
      for (const h of trailHeights(r.y, y1, TRAIL_SPACING)) { const at = rocketAt(r, h); particles.add([at.x, h, at.z], [(Math.random() - 0.5) * drift, 0, (Math.random() - 0.5) * drift], GLITTER_COLOR, TRAIL.size, TRAIL.life * k.life, TRAIL.gravity * k.gravity); }
      r.y = y1;
      if (y1 < r.top) return true;
      this.burst(r, player);
      return false;
    });
  }

  /** Command. A rocket bursts at its top: the ball of coloured sparks, the glitter, the bang and the crackle (late by the sound's travel to the player) and the flash of light. Adds to `flashes`. */
  burst(r, player) {
    const k = scaleOf(this.speed), at = [r.x1, r.top, r.z1], p = this.g.particles, away = Math.hypot(player.x - r.x1, (player.y ?? r.top) - r.top, player.z - r.z1), delay = delayFor(away) * k.life;
    p.burst(at, r.rgb, SPARKS.count, SPARKS.speed * k.speed, SPARKS.size, SPARKS.life * k.life, SPARKS.gravity * k.gravity);
    p.burst(at, GLITTER_COLOR, GLITTER.count, GLITTER.speed * k.speed, GLITTER.size, GLITTER.life * k.life, GLITTER.gravity * k.gravity);
    this.g.sound("firework_burst", r.x1, r.top, r.z1, {volume: BANG_VOLUME, delay});
    this.g.sound("firework_crackle", r.x1, r.top, r.z1, {volume: BANG_VOLUME * CRACKLE_LEVEL, delay: delay + CRACKLE_AFTER * k.life});
    this.flashes.push({x: r.x1, y: r.top, z: r.z1, age: 0});
  }

  /** Query. The dynamic lights of the bursts that are still fading: [[x, y, z, level]], the format of game.dynamicLights. @returns {number[][]} */
  lights() { return this.flashes.map(f => [f.x, f.y, f.z, FLASH_LEVEL * flashStrength(f.age)]); }
}
