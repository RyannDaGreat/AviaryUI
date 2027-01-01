/**
 * What the player sees when someone casts a line, for an actor that fishes: the same red and white bobber on the same arc, the same bob and dip, the same plop, bite splash and rings
 * (gaps/fishing/runtime.js and view.js, whose rules and constants this reads), seen by everyone near. The actor's job knows the whole cast at its start (where the bobber lands, how long the
 * flight, the wait and the reaction last), so the picture is a pure function of the clock since the cast: `castFrame`. `CastShows` keeps one bobber per fishing actor and draws it each frame.
 */
import {ARC_SHARE, arcPoint, bobberOffset} from "../gaps/fishing/rules.js";
import {BobberView, FLOAT_HEIGHT} from "../gaps/fishing/view.js";
import {LAND_SPLASH, BITE_SPLASH, CATCH_SPLASH, LAND_RING, BITE_RING, DROPLETS} from "../gaps/fishing/runtime.js";

/** The light of a cell, as the player's bobber is lit: each of sky and block light is out of this many levels. */
const LIGHT_LEVELS = 15;

/**
 * Pure function. Where the bobber is, and what phase the line is in, `clock` seconds after the cast.
 *
 * @param {{tip: number[], x: number, z: number, surface: number, flight: number, wait: number}} cast - tip: [x, y, z] where the line leaves the rod; x, z, surface: where it lands (surface = the water's height there)
 * @param {number} clock - seconds since the cast
 * @returns {{at: number[], phase: "flight"|"wait"|"bite"}} at: [x, y, z] the middle of the bobber
 *
 * @example castFrame({tip: [0, 2, 0], x: 8, z: 0, surface: 1, flight: 0.45, wait: 6}, 0).phase // "flight"
 * @example castFrame({tip: [0, 2, 0], x: 8, z: 0, surface: 1, flight: 0.45, wait: 6}, 7).phase // "bite"
 */
export function castFrame(cast, clock) {
  const rest = [cast.x, cast.surface + FLOAT_HEIGHT, cast.z];
  if (clock < cast.flight) return {at: arcPoint(cast.tip, rest, clock / cast.flight, Math.hypot(rest[0] - cast.tip[0], rest[2] - cast.tip[2]) * ARC_SHARE), phase: "flight"};
  const phase = clock >= cast.flight + cast.wait ? "bite" : "wait";
  return {at: [rest[0], rest[1] + bobberOffset(phase, clock), rest[2]], phase};
}

/** One bobber per fishing actor. */
export class CastShows {
  /**
   * @param {object} g - the game: renderer.scene, world, fx.water, fx.ripples, particles, sound()
   * @param {(scene: object) => {show: Function, dispose: Function}} [makeView] - a stand-in view for tests
   */
  constructor(g, makeView = scene => new BobberView(scene)) { this.g = g; this.makeView = makeView; this.casts = new Map(); }

  /** Command. A line goes out for `who` (an actor): see `castFrame` for the cast. The old line of the same actor is taken in. */
  start(who, cast) {
    this.end(who);
    this.casts.set(who, {...cast, who, clock: 0, landed: false, bitten: false, view: this.makeView(this.g.renderer.scene)});
    this.g.sound("rod_cast", cast.tip[0], cast.tip[1], cast.tip[2]);
  }

  /** Command. The line of `who` comes in (reeled in, or the job was refused): the bobber goes. A fish that came up splashes where the bobber was (`caught`). */
  end(who, caught = false) {
    const c = this.casts.get(who);
    if (!c) return;
    const g = this.g;
    if (caught) {
      g.sound("fish_catch", c.x, c.surface, c.z);
      g.fx.water.splash(c.x, c.surface, c.z, CATCH_SPLASH);
      g.particles.burst([c.x, c.surface, c.z], DROPLETS.rgb, DROPLETS.n, DROPLETS.speed, DROPLETS.size, DROPLETS.life, DROPLETS.gravity);
    }
    c.view.dispose();
    this.casts.delete(who);
  }

  /** Command. One frame: every bobber flies, lands (plop, splash, ring), bobs, bites (sound, splash, ring) and is drawn. */
  update(dt) {
    const g = this.g;
    for (const c of [...this.casts.values()]) {
      if (c.who.job?.verb !== "fish") { this.end(c.who); continue; } // the job is gone (refused, replaced): the line comes in
      c.clock += dt;
      const {at, phase} = castFrame(c, c.clock);
      if (phase !== "flight" && !c.landed) { c.landed = true; g.sound("bobber_land", c.x, c.surface, c.z); g.fx.water.splash(c.x, c.surface, c.z, LAND_SPLASH); g.fx.ripples.ring([c.x, c.surface, c.z], LAND_RING); }
      if (phase === "bite" && !c.bitten) { c.bitten = true; g.sound("bobber_bite", c.x, c.surface, c.z); g.fx.water.splash(c.x, c.surface, c.z, BITE_SPLASH); g.fx.ripples.ring([c.x, c.surface, c.z], BITE_RING); }
      const cell = g.world.getLight(Math.floor(at[0]), Math.floor(at[1]), Math.floor(at[2]));
      c.view.show(c.tip, at, {sky: (cell?.sky ?? LIGHT_LEVELS) / LIGHT_LEVELS, block: (cell?.block ?? 0) / LIGHT_LEVELS});
    }
  }
}
