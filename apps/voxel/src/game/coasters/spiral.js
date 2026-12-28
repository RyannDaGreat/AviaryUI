/**
 * The Spiral Hell Coaster (the course, pure; the name is not approved by the owner): the Sky to Hell and Back coaster (hell.js) with its straight plunge turned into spirals. From the tower station it
 * climbs the lift, winds down two turns of a helix over the land (a loop in each), runs low over the land to a mouth in the ground, spirals down through the rock past the Glow Grotto stop (a
 * corkscrew between the turns), spirals down again into the Underworld, runs over the lava with loops and a corkscrew to the forge hall, and goes back up as a boosted helix of a different radius round
 * a different centre, to the station at the foot of the tower. The same marks and zones as hell.js (so its stops, hoops, lamps and Return Gate are the same code), four stops.
 *
 * Which way the spirals turn and how far the low run goes out are chosen by a search: of a few candidates the course that passes through the most different places (surface biomes, deep biomes,
 * deep layers) and fits the land is the one. The search is a pure function of the terrain at the start, so the planner, the chunk columns and the main thread agree.
 */
import {Turtle} from "../rails/turtle.js";
import {Track} from "../rails/track.js";
import {SEA_Y} from "../deep/underworld.js";
import {biomeAt as deepBiomeAt} from "../deep/biomes/index.js";
import {LAYERS} from "../deep/layers.js";
import {STEP, STATION, STATION_RISE} from "./course.js";
import {HELL, HELL_STYLE, APPROACH, SKY_CLEAR, world, yawOf, stationHeight, flyTo, levelAt, loopOf, aheadOf, marker, zonesOf, mouthIndex, hellFits} from "./hell.js";

/** Waypoints on one full turn of a helix: the pilot chases the next one, so its curve stays smooth and inside the pilot's turning circle (radius 32). */
const POINTS_PER_TURN = 16;
/** The spirals: radius of the sky helix, of the two helices in the rock, of the helix back up; turns of the sky helix; the slope of the way up (radians: a boosted climb). */
export const SPIRAL = {sky: 100, deep1: 70, deep2: 90, up: 80, skyTurns: 2, climbSlope: 0.8, skyDrop: 200, low: 14, corkLen: 36};
/** How far the low run out from the sky helix goes (blocks): the candidates of the search. */
export const REACHES = [450, 900, 1350];
/** Blocks one waypoint of the low run is ahead (it follows the ground), and how far the run bends to the side over its length. */
const RUN_STEP = 150, RUN_BEND = 0.25;
/** Samples of the biome count are this many blocks apart along the track. */
const BIOME_EVERY = 24;
/** Blocks under the ground from which a sample counts as inside the rock (the places of the deep). */
const IN_ROCK = 8;

/**
 * Command. Flies `sweep` radians of a helix on from the turtle's pose: a circle of radius `radius` tangent to the heading (turning right when `side` is 1, left when -1) while the height goes from
 * where it is to `y` (but never under `floor` of the point). Ends tangent to the circle, so arcs follow one another and loops or corkscrews can sit between them.
 *
 * @param {Turtle} t @param {{radius: number, side: 1 | -1, sweep: number, y: number, floor?: (x: number, z: number) => number}} o
 */
export function arc(t, {radius, side, sweep, y, floor = () => -Infinity}) {
  const right = [Math.cos(t.yaw), -Math.sin(t.yaw)], forward = [-Math.sin(t.yaw), -Math.cos(t.yaw)];
  const c = [t.pos[0] + side * radius * right[0], t.pos[2] + side * radius * right[1]];
  const a0 = Math.atan2(t.pos[2] - c[1], t.pos[0] - c[0]);
  const spin = (-Math.sin(a0) * forward[0] + Math.cos(a0) * forward[1]) >= 0 ? 1 : -1; // the way round the circle that is ahead
  const n = Math.ceil(sweep / (2 * Math.PI) * POINTS_PER_TURN), y0 = t.pos[1];
  for (let k = 1; k <= n; k++) {
    const a = a0 + spin * k * sweep / n, wp = [c[0] + radius * Math.cos(a), c[1] + radius * Math.sin(a)];
    flyTo(t, wp, Math.max(y0 + (y - y0) * k / n, floor(...wp)), {tol: 2 * STEP});
  }
  return t;
}

/** Command. Levels the track at about where it is (a loop wants level track under it). */
const flatten = t => levelAt(t, t.pos[1] - 6);

/**
 * Command. Flies the legs of the spiral course (marks as flyHell's, plus `hoops` none: the hoops of hell_draw start after `loop2`).
 *
 * @param {{x: number, z: number, yaw: number, y: number, ground: (x: number, z: number) => number, side: 1 | -1, reach: number}} o - `side` 1 turns the sky helix right; `reach` is how far the low run goes out
 * @returns {{turtle: Turtle, marks: object}}
 */
export function flySpiral({x, z, yaw, y, ground, side, reach}) {
  const t = new Turtle([x, y, z], {yaw}), cruise = SEA_Y + HELL.cruise, {marks, mark} = marker(t);
  const local = (f, u) => world(x, z, yaw, f, u);
  const over = clear => (px, pz) => ground(px, pz) + clear;
  const skyFloor = over(SKY_CLEAR + SPIRAL.low), toAhead = (dist, right, ay) => flyTo(t, aheadOf(t, dist, right), ay);
  const stop = (name, ay) => { levelAt(t, ay); t.straight(APPROACH); mark(name); t.straight(STATION); t.straight(HELL.leave); };
  const turn = (radius, s, sweep, ay, floor) => arc(t, {radius, side: s, sweep, y: ay, floor});

  mark("station");
  t.straight(STATION); t.straight(HELL.leave); mark("lift");
  flyTo(t, local(125, 0), y + 40); mark("crest");                                     // the lift hill (a chain)
  const low = y + 40 - SPIRAL.skyDrop;
  turn(SPIRAL.sky, side, 2 * Math.PI, (y + 40 + low) / 2, skyFloor); mark("drop");    // the sky helix: the first turn, a loop, the second turn
  flatten(t); loopOf(t, HELL_STYLE.loopRadius); mark("loop");
  turn(SPIRAL.sky, side, 2 * Math.PI, low, skyFloor);
  for (let k = 0; k * RUN_STEP < reach; k++) {                                         // the low run over the land, bending to the side
    const wp = aheadOf(t, RUN_STEP, side * RUN_STEP * RUN_BEND);
    flyTo(t, wp, skyFloor(...wp));
  }
  mark("swoop");
  const mouth = aheadOf(t, 150, 0);
  toAhead(150, 0, ground(...mouth) + HELL.mouthRoof * 3); mark("mouth");
  turn(SPIRAL.deep1, -side, 2 * Math.PI, -250);                                        // the first helix in the rock, a corkscrew, the rest of it to the Glow Grotto
  t.corkscrew(SPIRAL.corkLen, HELL_STYLE.corkscrew[1], 1); mark("screw1");
  turn(SPIRAL.deep1, -side, 1.5 * Math.PI, HELL.grotto + 60); stop("grotto", HELL.grotto);
  turn(SPIRAL.deep2, side, 2 * Math.PI, (HELL.grotto + cruise) / 2 + 60);              // the second helix, into the Underworld
  t.corkscrew(SPIRAL.corkLen, HELL_STYLE.corkscrew[1], -1); mark("screw2");
  turn(SPIRAL.deep2, side, Math.PI, cruise + 60);
  toAhead(60, 0, cruise); levelAt(t, cruise); mark("cavern");
  const hall = local(-430, 80), from = [...t.pos];
  const along = k => [from[0] + (hall[0] - from[0]) * k, from[2] + (hall[1] - from[2]) * k];
  flyTo(t, along(0.3), cruise); flatten(t); loopOf(t, HELL_STYLE.loopRadius); mark("loop2");  // over the lava: a loop, a corkscrew, hills, a loop again
  flyTo(t, along(0.5), cruise + 12); levelAt(t, cruise); t.corkscrew(...HELL_STYLE.corkscrew, 1); mark("screw3");
  flyTo(t, along(0.7), cruise - 4); levelAt(t, cruise); loopOf(t, HELL_STYLE.loopRadius); mark("loop3");
  flyTo(t, hall, cruise, {tol: 2 * STEP}); levelAt(t, cruise); t.straight(APPROACH); mark("terminal"); t.straight(STATION); t.straight(HELL.leave); // the forge hall
  mark("launch");
  const exit = local(...HELL.exit), exitGround = ground(...exit), top = exitGround - HELL.climbTop;
  const turns = Math.ceil((top - t.pos[1]) / (2 * Math.PI * SPIRAL.up * Math.sin(SPIRAL.climbSlope))), from0 = t.pos[1], rise = top - from0;
  for (let k = 1; k <= turns; k++) {                                                   // the way back up: a boosted helix of another radius, a corkscrew each turn
    turn(SPIRAL.up, -side, 2 * Math.PI, from0 + rise * k / turns);
    if (k < turns) t.corkscrew(SPIRAL.corkLen, HELL_STYLE.corkscrew[1], k % 2 ? 1 : -1);
  }
  flyTo(t, exit, top, {tol: STEP * 2, max: 400}); mark("climb");
  levelAt(t, exitGround + STATION_RISE); mark("arrive");
  t.straight(APPROACH); mark("end"); t.straight(STATION + 2);
  return {turtle: t, marks};
}

/**
 * Query (reads the terrain and the deep biome noise). The places a flown path goes through: the surface biome under it, and in the rock the deep biome and the deep layer it is in.
 *
 * @param {object} gen - terrain (seed, biomeAt, surfaceY) @param {number[][]} pts - the polyline [[x, y, z], ...]
 * @returns {Set<string>} keys "s:name", "u:code", "l:layer"
 */
export function placesAlong(gen, pts) {
  const places = new Set();
  for (let i = 0, carry = 0; i < pts.length - 1; i++) {
    carry += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]);
    if (carry < BIOME_EVERY) continue;
    carry = 0;
    const [px, py, pz] = pts[i + 1], gx = Math.round(px), gz = Math.round(pz), ground = gen.surfaceY(gx, gz);
    places.add(`s:${gen.biomeAt(gx, gz)}`);
    if (py < ground - IN_ROCK) {
      const deep = deepBiomeAt(gen.seed, gx, Math.floor(py), gz);
      if (deep) places.add(`u:${deep.code}`);
      const layer = LAYERS.find(l => py <= l.top && py > l.bottom); // a hill above y 0 is no layer
      if (layer) places.add(`l:${layer.id}`);
    }
  }
  return places;
}

/** Pure function. A course that did not fit or could not be flown reports why with this prefix (flyTo's and levelAt's errors); the search skips only those. @example isFlightFailure(new Error("hell: no way to (1, 2)")) // true */
export const isFlightFailure = e => e instanceof Error && e.message.startsWith("hell:");

/**
 * Query. The Spiral Hell Coaster from a station at (x, z): the candidates (both ways round, each reach) are flown, ranked by how many different places they go through, and the best that fits the land
 * (`hellFits`) is built. Null when none does.
 *
 * @param {object} gen - terrain @param {{x: number, z: number, heading: number}} o - heading as the other coasters' requests: radians, atan2(dz, dx)
 * @returns {{track: Track, style: string, length: number, zones: object[], way: number[][], loops: number, marks: object, mouth: number, spiral: true, places: string[]}|null}
 */
export function spiralCourseOf(gen, {x, z, heading}) {
  const yaw = yawOf(heading), ground = (px, pz) => gen.surfaceY(Math.round(px), Math.round(pz)), y = stationHeight(ground(x, z));
  const flown = [];
  for (const side of [1, -1]) for (const reach of REACHES) {
    try { const {turtle, marks} = flySpiral({x: x + 0.5, z: z + 0.5, yaw, y, ground, side, reach}); flown.push({turtle, marks, places: placesAlong(gen, turtle.pts)}); }
    catch (e) { if (!isFlightFailure(e)) throw e; }
  }
  for (const {turtle, marks, places} of flown.sort((a, b) => b.places.size - a.places.size)) {
    const track = new Track({pts: turtle.pts, ups: turtle.ups, id: `greatcoaster@${x},${z}`, flags: {coaster: true, great: true}});
    let mouth;
    try { mouth = mouthIndex(track, ground, marks, 3); } catch (e) { if (!isFlightFailure(e)) throw e; continue; }
    if (!hellFits(gen, track, marks, mouth)) continue;
    return {track, style: "hell", length: track.length, zones: zonesOf(track.P.map(p => p), track.h, track.length, marks), way: [], loops: 3 + 1, marks, mouth, spiral: true, places: [...places]};
  }
  return null;
}
