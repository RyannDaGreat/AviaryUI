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
/**
 * The numbers of the legs of a spiral course. `lift`: the chain hill, f blocks forward and dy up. `sky`: the helix over the land (radius, turns, how far it descends). `deep1`, `deep2`: the two helices in the
 * rock (radius, sweep in radians of the first and second part, a corkscrew sits between them in the first). `hall`: where the forge hall is in the local frame (f forward, u right of the start). `run`: what
 * is flown over the lava on the way to the hall, in order (`at` the share of the way, `hump` blocks over the cruise height, loop: `flat` levels the track first; screw: `dir` its handedness; `name` its mark; the first must be the
 * loop named loop2, where the hoops start). `up`: the helix back up (radius, slope in radians).
 */
export const CLASSIC = {
  lift: {f: 125, dy: 40},
  sky: {radius: SPIRAL.sky, turns: SPIRAL.skyTurns, drop: SPIRAL.skyDrop},
  deep1: {radius: SPIRAL.deep1, sweep: [2 * Math.PI, 1.5 * Math.PI]},
  deep2: {radius: SPIRAL.deep2, sweep: [2 * Math.PI, Math.PI]},
  hall: [-430, 80],
  run: [{at: 0.3, kind: "loop", hump: 0, flat: true, name: "loop2"}, {at: 0.5, kind: "screw", hump: 12, dir: 1, name: "screw3"}, {at: 0.7, kind: "loop", hump: -4, flat: false, name: "loop3"}],
  up: {radius: SPIRAL.up, slope: SPIRAL.climbSlope},
};

/** The ranges of the designs a random stream makes (designOf): [lowest, highest, step] of each number, in blocks unless said. Not approved by owner: each range was picked so the classic design's own value lies inside it. */
export const DESIGN_RANGES = {
  liftF: [100, 170, 10], liftDy: [30, 70, 10], skyRadius: [80, 130, 10], skyTurns: [1, 3, 1], skyDrop: [160, 260, 20], reach: [300, 1500, 150],
  deepRadius1: [55, 90, 5], deepRadius2: [70, 110, 5], sweep1: [1.5, 3, 0.5], sweep2: [1, 2, 0.5], sweep3: [1.5, 2.5, 0.5], sweep4: [1, 1.5, 0.5], // sweeps in half turns of pi: [first, second part] of each deep helix
  hallF: [-700, -300, 50], hallU: [-200, 200, 50], runLength: [1, 3, 1], upRadius: [60, 100, 5], upSlope: [0.6, 0.9, 0.1],
};
/** The hump heights (blocks over the cruise height) a feature of the lava run may have. */
const HUMPS = [0, 12, -4];

/** Pure function. A number of a range [lo, hi, step] from a random stream. @example pickFrom(() => 0.999, [100, 170, 10]) // 170 @example pickFrom(() => 0, [100, 170, 10]) // 100 */
export const pickFrom = (rnd, [lo, hi, step]) => lo + step * Math.floor(rnd() * (Math.round((hi - lo) / step) + 1));

/**
 * Near-pure function (advances the random stream). A design of a spiral course (what the world seed makes of the coaster): the sky helix (turns, radius, descent), the lift, the length of the low run, the two helices in the rock,
 * the place of the forge hall, the loops and corkscrews over the lava and the helix back up, all drawn from `rnd`. The first thing over the lava is always the loop named loop2.
 *
 * @param {() => number} rnd - random stream, 0..1
 * @returns {{design: typeof CLASSIC, side: 1 | -1, reach: number}}
 * @example designOf(() => 0).design.sky.turns // 1
 * @example designOf(() => 0.999).reach // 1500
 */
export function designOf(rnd) {
  const R = DESIGN_RANGES, pick = key => pickFrom(rnd, R[key]), side = rnd() < 0.5 ? -1 : 1;
  const sky = {radius: pick("skyRadius"), turns: pick("skyTurns"), drop: pick("skyDrop")}, lift = {f: pick("liftF"), dy: pick("liftDy")}, reach = pick("reach");
  const deep1 = {radius: pick("deepRadius1"), sweep: [pick("sweep1") * Math.PI, pick("sweep2") * Math.PI]}, deep2 = {radius: pick("deepRadius2"), sweep: [pick("sweep3") * Math.PI, pick("sweep4") * Math.PI]};
  const hall = [pick("hallF"), pick("hallU")], count = pick("runLength") + 1, run = [{at: 0, kind: "loop", hump: 0, flat: true, name: "loop2"}];
  for (let k = 1; k < count; k++) { const hump = HUMPS[Math.floor(rnd() * HUMPS.length)], loop = rnd() < 0.5; run.push(loop ? {at: 0, kind: "loop", hump, flat: false, name: `loop${k + 2}`} : {at: 0, kind: "screw", hump, dir: rnd() < 0.5 ? 1 : -1, name: `screw${k + 2}`}); }
  run.forEach((f, k) => { f.at = (k + 1) / (count + 1); }); // evenly spread over the way to the hall
  return {design: {lift, sky, deep1, deep2, hall, run, up: {radius: pick("upRadius"), slope: pick("upSlope")}}, side, reach};
}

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
 * @param {{x: number, z: number, yaw: number, y: number, ground: (x: number, z: number) => number, side: 1 | -1, reach: number, design?: typeof CLASSIC, early?: (pts: number[][]) => boolean}} o - `early`: asked of the points flown when the course is at its mouth (all of them on the surface), false drops the flight (an error with the "hell:" prefix); `side` 1 turns the sky helix right; `reach` is how far the low run goes out; `design` the numbers of the legs (the classic design by default: the demo coasters and every world before ERA_VARIETY)
 * @returns {{turtle: Turtle, marks: object}}
 */
export function flySpiral({x, z, yaw, y, ground, side, reach, design = CLASSIC, early = () => true}) {
  const t = new Turtle([x, y, z], {yaw}), cruise = SEA_Y + HELL.cruise, {marks, mark} = marker(t);
  const local = (f, u) => world(x, z, yaw, f, u);
  const over = clear => (px, pz) => ground(px, pz) + clear;
  const skyFloor = over(SKY_CLEAR + SPIRAL.low), toAhead = (dist, right, ay) => flyTo(t, aheadOf(t, dist, right), ay);
  const stop = (name, ay) => { levelAt(t, ay); t.straight(APPROACH); mark(name); t.straight(STATION); t.straight(HELL.leave); };
  const turn = (radius, s, sweep, ay, floor) => arc(t, {radius, side: s, sweep, y: ay, floor});

  const d = design;
  mark("station");
  t.straight(STATION); t.straight(HELL.leave); mark("lift");
  flyTo(t, local(d.lift.f, 0), y + d.lift.dy); mark("crest");                         // the lift hill (a chain)
  const crest = y + d.lift.dy, low = crest - d.sky.drop;
  for (let k = 1; k <= d.sky.turns; k++) {                                             // the sky helix: a turn, a loop, a turn (the classic one: two turns and a loop between)
    turn(d.sky.radius, side, 2 * Math.PI, k === d.sky.turns ? low : crest + (low - crest) * k / d.sky.turns, skyFloor);
    if (k === 1) mark("drop");
    if (k < d.sky.turns) { flatten(t); loopOf(t, HELL_STYLE.loopRadius); if (k === 1) mark("loop"); }
  }
  for (let k = 0; k * RUN_STEP < reach; k++) {                                         // the low run over the land, bending to the side
    const wp = aheadOf(t, RUN_STEP, side * RUN_STEP * RUN_BEND);
    flyTo(t, wp, skyFloor(...wp));
  }
  mark("swoop");
  const mouth = aheadOf(t, 150, 0);
  toAhead(150, 0, ground(...mouth) + HELL.mouthRoof * 3); mark("mouth");
  if (!early(t.pts)) throw new Error("hell: the surface part leaves its square"); // the rest is in the rock: a caller that needs the surface part inside a square (plan.js UNDERWORLD) drops the flight here, before the costly turns
  turn(d.deep1.radius, -side, d.deep1.sweep[0], -250);                                 // the first helix in the rock, a corkscrew, the rest of it to the Glow Grotto
  t.corkscrew(SPIRAL.corkLen, HELL_STYLE.corkscrew[1], 1); mark("screw1");
  turn(d.deep1.radius, -side, d.deep1.sweep[1], HELL.grotto + 60); stop("grotto", HELL.grotto);
  turn(d.deep2.radius, side, d.deep2.sweep[0], (HELL.grotto + cruise) / 2 + 60);       // the second helix, into the Underworld
  t.corkscrew(SPIRAL.corkLen, HELL_STYLE.corkscrew[1], -1); mark("screw2");
  turn(d.deep2.radius, side, d.deep2.sweep[1], cruise + 60);
  toAhead(60, 0, cruise); levelAt(t, cruise); mark("cavern");
  const hall = local(...d.hall), from = [...t.pos];
  const along = k => [from[0] + (hall[0] - from[0]) * k, from[2] + (hall[1] - from[2]) * k];
  for (const f of d.run) {                                                             // over the lava: loops and corkscrews at their places along the way to the hall (the classic run: a loop, a corkscrew, a loop)
    flyTo(t, along(f.at), cruise + f.hump);
    if (f.kind === "loop") { if (f.flat) flatten(t); else levelAt(t, cruise); loopOf(t, HELL_STYLE.loopRadius); } else { levelAt(t, cruise); t.corkscrew(...HELL_STYLE.corkscrew, f.dir); }
    mark(f.name);
  }
  flyTo(t, hall, cruise, {tol: 2 * STEP}); levelAt(t, cruise); t.straight(APPROACH); mark("terminal"); t.straight(STATION); t.straight(HELL.leave); // the forge hall
  mark("launch");
  const exit = local(...HELL.exit), exitGround = ground(...exit), top = exitGround - HELL.climbTop;
  const turns = Math.ceil((top - t.pos[1]) / (2 * Math.PI * d.up.radius * Math.sin(d.up.slope))), from0 = t.pos[1], rise = top - from0;
  for (let k = 1; k <= turns; k++) {                                                   // the way back up: a boosted helix of another radius, a corkscrew each turn
    turn(d.up.radius, -side, 2 * Math.PI, from0 + rise * k / turns);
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


/** The designs a world of ERA_VARIETY flies for one start (each is a flight of about 30 ms; the best that fits the land and rides is built). */
export const DESIGN_CANDIDATES = 6;

/**
 * Query. The Spiral Hell Coaster from a station at (x, z): the candidates are flown, ranked by how many different places they go through, and the best that fits the land (`hellFits`) and that `accept` takes is built.
 * Without `variant` the candidates are the classic design both ways round at each of REACHES (the demo coaster and every world before ERA_VARIETY); with `variant` (a random stream) they are DESIGN_CANDIDATES designs of designOf.
 * Null when none does.
 *
 * @param {object} gen - terrain @param {{x: number, z: number, heading: number, variant?: () => number, accept?: (course: object) => boolean}} o - heading as the other coasters' requests: radians, atan2(dz, dx); accept: the ride check (plan.js), asked of each course that fits; designs: how many designs of `variant` are flown; fits: a test of the flown points [[x, y, z], ...], asked before the places are counted (a flight that fails it is dropped: the Underworld zone, plan.js); early: flySpiral's test of the surface part
 * @returns {{track: Track, style: string, length: number, zones: object[], way: number[][], loops: number, marks: object, mouth: number, spiral: true, places: string[]}|null}
 */
export function spiralCourseOf(gen, {x, z, heading, variant, accept = () => true, designs = DESIGN_CANDIDATES, fits = () => true, early, only}) {
  const yaw = yawOf(heading), ground = (px, pz) => gen.surfaceY(Math.round(px), Math.round(pz)), y = stationHeight(ground(x, z));
  const flown = [], candidates = variant ? Array.from({length: designs}, () => designOf(variant)) : [1, -1].flatMap(side => REACHES.map(reach => ({design: CLASSIC, side, reach})));
  for (const [index, {design, side, reach}] of candidates.entries()) {
    if (only !== undefined && index !== only) continue; // a replay (plan.js replayUnderworldCoaster): the one design that was built, flown again, without the places ranking
    try { const {turtle, marks} = flySpiral({x: x + 0.5, z: z + 0.5, yaw, y, ground, side, reach, design, early}); if (!fits(turtle.pts)) continue; flown.push({turtle, marks, index, places: only === undefined ? placesAlong(gen, turtle.pts) : new Set()}); }
    catch (e) { if (!isFlightFailure(e)) throw e; }
  }
  for (const {turtle, marks, places, index} of flown.sort((a, b) => b.places.size - a.places.size)) {
    const track = new Track({pts: turtle.pts, ups: turtle.ups, id: `greatcoaster@${x},${z}`, flags: {coaster: true, great: true}});
    let mouth;
    try { mouth = mouthIndex(track, ground, marks, 3); } catch (e) { if (!isFlightFailure(e)) throw e; continue; }
    if (!hellFits(gen, track, marks, mouth)) continue;
    const course = {track, style: "hell", length: track.length, zones: zonesOf(track.P.map(p => p), track.h, track.length, marks), way: [], loops: 3 + 1, marks, mouth, spiral: true, places: [...places], design: index};
    if (accept(course)) return course;
  }
  return null;
}
