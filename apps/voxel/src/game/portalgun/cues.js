/**
 * The cue table of the portals: opening, closing, fizzling, and the player walking in and coming out. Each plays its sound and makes its sparks together
 * (effects/cues.js): a ring of light round the opening, flying out when a portal opens or you come out, falling in when it closes or you go in, and a
 * small kick of the view's field of view. The portal gun, portals.js and the ring gates call `portalCue(game, name, at, options)`;
 * tests/lab_cues.mjs calls every cue and checks that it made a sound that exists. Every cue is a Command.
 */
import {hear, ringBurst, makeCue} from "../effects/cues.js";

/** A portal's colour is given by the caller (0..1 each); it is drawn this much brighter than it is on the wall so the sparks glow (above 1 blooms). */
const GLOW_BOOST = 2.5;
/** Sparks (count, speed in blocks per second) where a portal opens, closes (and where a wall closes one), and where a shot fizzles. */
const OPEN_SPARKS = 26, CLOSE_SPARKS = 18, FIZZLE_SPARKS = 18, SPARK_SPEED = 2.2, CLOSE_SPARK_SPEED = 2.6;
/** The ring is a little wider and taller than the opening (blocks), and sits this far in front of the wall. */
const RING_MARGIN = 0.15, RING_LIFT = 0.1;
/** Ring particles: how many, how long they live (seconds) and how fast they fly along the normal (blocks per second). */
const RING_COUNT = 30, OPEN_LIFE = 0.55, CLOSE_LIFE = 0.35, ALONG_SPEED = 1.6;
/** The field of view widens by this many degrees as you go in, and again as you come out (game.js kickFov). */
const ENTER_KICK = 3, EXIT_KICK = 5;
/** Seconds after the walk-in sound that the come-out sound starts (the two read as two events). */
const EXIT_DELAY = 0.05;

/**
 * Pure function. The ring of an opening in its own plane: the point in front of the wall, the half sizes with the margin and the axes.
 *
 * @param {{c: number[], n: number[], u: number[], r: number[], w: number, h: number}} P - a portal frame (portals.js)
 * @returns {{c: number[], ax: number[], bx: number[], n: number[], a: number, b: number}}
 *
 * @example ringOf({c: [0, 2, 0], n: [0, 0, 1], u: [0, 1, 0], r: [1, 0, 0], w: 1, h: 2}).b // 1.15
 */
export const ringOf = P => ({c: P.c.map((v, i) => v + P.n[i] * RING_LIFT), ax: P.r, bx: P.u, n: P.n, a: P.w / 2 + RING_MARGIN, b: P.h / 2 + RING_MARGIN});

/** Command. Sparks in the portal's colour, and a ring flying out (`radial` > 0) or falling in (< 0). */
function ring(g, P, rgb, radial, life, count = RING_COUNT) {
  const glow = rgb.map(c => c * GLOW_BOOST), r = ringOf(P);
  ringBurst(g, {...r, rgb: glow, radial, along: radial > 0 ? ALONG_SPEED : -ALONG_SPEED * 0.5, count, size: 0.06, life});
}

/** Cue name -> run. `at` is where the sound is (null: not placed); `o` is {P: the portal frame, rgb: its colour}, except where said. */
export const PORTAL_CUES = {
  /** A portal opens (P null: a far portal, on another world, only sounds). */
  portal_open(g, at, {P, rgb}) {
    hear(g, "pgun_open", at);
    if (!P) return;
    g.particles.burst(ringOf(P).c, rgb.map(c => c * GLOW_BOOST), OPEN_SPARKS, SPARK_SPEED, 0.06, 0.45, 0);
    ring(g, P, rgb, 0.9, OPEN_LIFE);
  },
  /** A portal closes: the opening falls in on itself. */
  portal_close(g, at, {P, rgb}) {
    hear(g, "pgun_close", at);
    g.particles.burst(ringOf(P).c, rgb.map(c => c * GLOW_BOOST), CLOSE_SPARKS, CLOSE_SPARK_SPEED, 0.06, 0.4, 8);
    ring(g, P, rgb, -1 / CLOSE_LIFE, CLOSE_LIFE, RING_COUNT / 2);
  },
  /** A shot finds a wall that takes no portal. o: {rgb}. */
  portal_fizzle(g, at, {rgb}) {
    hear(g, "pgun_fizzle", at);
    g.particles.burst(at, rgb.map(c => c * 2), FIZZLE_SPARKS, SPARK_SPEED, 0.06, 0.4, 8);
  },
  /** The player goes into a portal: the air is pulled in. */
  portal_enter(g, at, {P, rgb}) {
    hear(g, "pgun_enter", at, {occlude: false});
    ring(g, P, rgb, -1 / CLOSE_LIFE, CLOSE_LIFE);
    g.kickFov(ENTER_KICK);
  },
  /** The player comes out of a portal: a pop and a ring flying out. */
  portal_exit(g, at, {P, rgb}) {
    hear(g, "pgun_exit", at, {occlude: false, delay: EXIT_DELAY});
    ring(g, P, rgb, 1.2, OPEN_LIFE);
    g.particles.burst(ringOf(P).c, rgb.map(c => c * GLOW_BOOST), OPEN_SPARKS / 2, SPARK_SPEED, 0.05, 0.4, 0);
    g.kickFov(EXIT_KICK);
  },
};

/** Command. Runs a portal cue: `portalCue(game, "portal_enter", P.c, {P, rgb})`. Throws for an unknown name. */
export const portalCue = makeCue(PORTAL_CUES, "portal cue");
