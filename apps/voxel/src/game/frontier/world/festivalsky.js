/**
 * The fireworks of a festival: on the evening of a fireworks festival the sim records (occasions.js, event kind "festival"), shells go up over the town's gathering place, each with a launch
 * sound, a burst of coloured sparks and a burst sound. Which shells are due is a function of the clock alone (occasions.js shellsDue), so x1 and x100 show the same show.
 *
 * Glossary: shell = one firework; due = its time of day came since the last frame.
 */
import {shellsDue, shellAt} from "./occasions.js";

/** The most a time of day may move between two frames and still count as the clock running (a day is 1): a jump of the clock (a x100 speed or a skip) would fire the whole show in one frame. */
const MAX_STEP = 0.01;
/** How far from the player (blocks) a festival's shells are made: past it nothing is drawn or heard (the sparks are small and the sounds are quiet past the audible radius). */
const SKY_REACH = 160;
/** The colours of the sparks (rgb 0..1). Invented, not approved by owner. */
const SHELL_COLORS = [[1, 0.3, 0.25], [1, 0.85, 0.3], [0.4, 0.8, 1], [0.6, 1, 0.5], [1, 0.5, 0.9]];
/** The sparks of one shell: count, speed (blocks/s), size (blocks), life (s) and gravity (blocks/s^2, negative = falls). Invented, not approved by owner. */
const SPARKS = {count: 60, speed: 6, size: 0.25, life: 1.6, gravity: -3};
/** Blocks above the ground a shell is launched from, and the volume of its sounds. */
const LAUNCH_HEIGHT = 1, SOUND_VOLUME = 1;

export class FestivalSky {
  /** @param {object} rt - the FrontierRuntime (g, plan, ground) @param {(town: object) => object|null} occasionOf - Avatars.occasionOf */
  constructor(rt, occasionOf) { this.rt = rt; this.g = rt.g; this.occasionOf = occasionOf; this.last = null; }

  /**
   * Command. One frame: sends up the shells due since the last frame over each festival town near the player (spark bursts and sounds).
   *
   * @param {number} tod - time of day 0..1 @param {{x: number, z: number}} player - the player's body
   */
  update(tod, player) {
    const last = this.last;
    this.last = tod;
    if (last === null || tod < last || tod - last > MAX_STEP) return; // the first frame, a new day or a jump of the clock
    for (const town of this.rt.plan.towns) {
      const occasion = this.occasionOf(town);
      if (occasion?.kind !== "festival" || Math.hypot(player.x - occasion.site.spot[0], player.z - occasion.site.spot[1]) > SKY_REACH) continue;
      for (const k of shellsDue(last, tod)) this.launch(occasion, k);
    }
  }

  /** Command. One shell: its launch sound at the ground, then its sparks and burst sound up in the air. */
  launch(occasion, k) {
    const {x, z, up} = shellAt(occasion.site.spot, occasion.id, k), ground = this.rt.ground.heightAt(Math.floor(x), Math.floor(z)) + LAUNCH_HEIGHT;
    const rgb = SHELL_COLORS[k % SHELL_COLORS.length];
    this.g.sound("firework_launch", x, ground, z, {volume: SOUND_VOLUME});
    this.g.sound("firework_burst", x, ground + up, z, {volume: SOUND_VOLUME});
    this.g.particles.burst([x, ground + up, z], rgb, SPARKS.count, SPARKS.speed, SPARKS.size, SPARKS.life, SPARKS.gravity);
  }
}
