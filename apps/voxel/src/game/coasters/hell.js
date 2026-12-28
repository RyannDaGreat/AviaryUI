/**
 * The Sky to Hell and Back coaster (the course, pure): one track from a tower station above the clouds, down a first drop and a loop in the sky, a long swoop to a mouth in the
 * ground, a plunge of about a thousand blocks through the cave layers (with a stop half way down), over the lava sea of the Underworld with loops and corkscrews, to a forge
 * hall at the bottom, and back up a launch shaft to a station at the foot of the tower. It is flown with the Turtle (rails/turtle.js) and steered by the same pilot as every
 * other great coaster (course.js steer); where the rails go through ground they are bored and lined by hell_draw.js. A pure function of the terrain at the start, so every chunk
 * column, the planner and the main thread agree. The stops (destinations: the Glow Grotto stop and the Emberdeep terminal) are plain data (`marks`).
 *
 * LOCAL FRAME of the sky part: `f` blocks forward along the start's heading and `u` to the right of it, from the start station. Heights of the sky part are relative to the station,
 * heights of the deep part are absolute (the layers of the deep band are at fixed heights: deep/layers.js). The deep part steers by offsets from where the track is (`ahead`).
 */
import {Turtle} from "../rails/turtle.js";
import {Track} from "../rails/track.js";
import {SEA} from "../constants.js";
import {SEA_Y} from "../deep/underworld.js";
import {CLOUD_BASE_Y} from "../clouds/cells.js";
import {STEP, STATION, STATION_RISE, BRAKE, STYLES, steer, chainZones, LOOP_DRIFT} from "./course.js";

/**
 * The numbers of the course (blocks unless said). `tower`: least height of the station over the ground at the start. `aboveClouds`: how far over the cloud base the station stands.
 * `cruise`: height of the rails over the lava sea (the cavern is about 90 over the sea, the islands rise up to 36 over it). `grotto`: height of the half way stop (the Glowcap Deep, y -384 to -608).
 * `leave`: the level run after a stop. `launchAccel`: boost of the climb out (blocks per second squared). `mouthRoof`: how far over the ground the rails are where the mouth arch stands.
 * `exit`: where the climb comes out of the ground in the local frame (f, u): west of the start, where the course runs back toward the tower. `climbTop`: how far under the exit's ground the climb ends and pulls out.
 */
export const HELL = {tower: 150, aboveClouds: 44, cruise: 36, grotto: -470, leave: 30, launchAccel: 30, mouthRoof: 6, exit: [-30, -40], climbTop: 60};
/** The style of the pilot: gentle pull-outs (0.3 radians of slope change per move: a 53 block radius, under 3 G at the top speed of 52) and slopes of up to 80 degrees. */
export const HELL_STYLE = STYLES.hell;
/** The level run before a stop: the brake run, the crawl of its tail (course.js BRAKE) and the station. */
export const APPROACH = BRAKE.length + BRAKE.tail;

/** Pure function. Rotates a local (f, u) offset by the heading of the start into a world (x, z) point. yaw 0 looks toward -z, positive turns left. @example world(0, 0, 0, 10, 0) // [0, -10] (ten blocks forward of a start that looks north) */
export const world = (x0, z0, yaw, f, u) => [x0 - Math.sin(yaw) * f + Math.cos(yaw) * u + 0, z0 - Math.cos(yaw) * f - Math.sin(yaw) * u + 0];

/** Pure function. The yaw of a heading given like the other coasters' requests (radians, atan2(dz, dx)). @example yawOf(0) // -0 (east of a start that looks north is the right: yaw -PI/2 for heading 0; see the test) */
export const yawOf = heading => Math.atan2(-Math.cos(heading), -Math.sin(heading));

/** Pure function. The height of the first station: `tower` over the ground and `aboveClouds` over the cloud base, whichever is higher. @example stationHeight(70) // 268 @example stationHeight(150) // 300 */
export const stationHeight = ground => Math.max(ground + HELL.tower, CLOUD_BASE_Y + HELL.aboveClouds);

/**
 * Command. Flies the turtle toward a world point until it is within `tol` blocks (flat), steering the height toward `y`. Throws when it cannot get there in `max` moves (a point inside the turning
 * circle: the course is badly designed, not a case to skip).
 *
 * @param {Turtle} t @param {number[]} to - [x, z] @param {number} y @param {{tol?: number, max?: number}} [o]
 */
export function flyTo(t, to, y, {tol = STEP, max = 200} = {}) {
  for (let k = 0; Math.hypot(to[0] - t.pos[0], to[1] - t.pos[2]) > tol; k++) {
    if (k > max) throw new Error(`hell: no way to (${to.map(v => v.toFixed(0))}, y ${y.toFixed(0)}) from ${t.pos.map(v => v.toFixed(0))} yaw ${t.yaw.toFixed(2)}`);
    steer(t, HELL_STYLE, [to[0] - 0.5, to[1] - 0.5], [to[0] - 0.5, to[1] - 0.5], y);
  }
  return t;
}

/** Slope changes (radians) one move of a pull-out takes at most, the moves it may take, and how near (blocks) to the height it ends. */
/** Blocks of chain that start a leg when no climb is near: enough to roll a cart out of a stop at the chain speed (zonesOf). */
const LEAVE_CHAIN = 30;
const PULL = {rate: HELL_STYLE.pitchRate, max: 120, near: 4};
/**
 * Command. Pulls out of a climb or a dive straight ahead (no turn) to level track at the height `y`: each move steers the slope toward the line to a point 3 moves ahead at that height, at most
 * `rate` radians of slope change a move. Ends when the track is level (under 0.02 radians) within `near` blocks of `y`. Throws when it cannot (the course is badly designed).
 *
 * @param {Turtle} t @param {number} y
 */
export function levelAt(t, y) {
  for (let k = 0; k < PULL.max; k++) {
    if (Math.abs(t.pitch) < 0.02 && Math.abs(t.pos[1] - y) < PULL.near) return t.move(STEP, {climb: -t.pitch, roll: -t.roll});
    const want = Math.atan2(y - t.pos[1], 3 * STEP), climb = Math.max(-PULL.rate, Math.min(PULL.rate, want - t.pitch));
    t.move(STEP, {climb, roll: -t.roll});
  }
  throw new Error(`hell: no pull-out to y ${y.toFixed(0)} from ${t.pos.map(v => v.toFixed(0))} pitch ${t.pitch.toFixed(2)}`);
}

/** Command. A vertical loop of the given radius from level track (a short straight first, then one full turn that drifts sideways by LOOP_DRIFT so the exit misses the entry). */
export function loopOf(t, radius) { t.move(8, {roll: -t.roll}); return t.loop(radius, LOOP_DRIFT); }

/** Pure function. The world point `dist` blocks ahead (flat) of the turtle and `right` to its right. @example aheadOf({pos: [0, 0, 0], yaw: 0}, 10, 5) // [5, -10] */
export const aheadOf = (t, dist, right) => [t.pos[0] - Math.sin(t.yaw) * dist + Math.cos(t.yaw) * right, t.pos[2] - Math.cos(t.yaw) * dist - Math.sin(t.yaw) * right];

/**
 * Command (on the closure it makes). A recorder of named places along a Turtle's track: `mark(name)` stores where along the track (blocks, measured on the polyline so far), where in the world and which way.
 *
 * @param {Turtle} t
 * @returns {{marks: Record<string, {s: number, p: number[], yaw: number, pitch: number}>, mark: (name: string) => void}}
 */
export function marker(t) {
  const marks = {};
  let measured = 0, walked = 0; // blocks of polyline up to the sample `walked`
  const mark = name => {
    for (; walked < t.pts.length - 1; walked++) measured += Math.hypot(t.pts[walked + 1][0] - t.pts[walked][0], t.pts[walked + 1][1] - t.pts[walked][1], t.pts[walked + 1][2] - t.pts[walked][2]);
    marks[name] = {s: measured, p: [...t.pos], yaw: t.yaw, pitch: t.pitch};
  };
  return {marks, mark};
}

/**
 * Command. Flies the legs of the course. `mark(name)` records where along the track (blocks, measured on the polyline so far), where in the world and which way a named place is.
 *
 * @param {{x: number, z: number, yaw: number, y: number, ground: (x: number, z: number) => number}} o - the first station (x, z, rail height y, heading) and the ground height at a world point
 * @returns {{turtle: Turtle, marks: Record<string, {s: number, p: number[], yaw: number, pitch: number}>}}
 */
export function flyHell({x, z, yaw, y, ground}) {
  const t = new Turtle([x, y, z], {yaw}), cruise = SEA_Y + HELL.cruise, {marks, mark} = marker(t);
  const local = (f, u) => world(x, z, yaw, f, u);
  const toLocal = (f, u, dy) => flyTo(t, local(f, u), y + dy);
  const toAhead = (dist, right, ay) => flyTo(t, aheadOf(t, dist, right), ay);
  const stop = (name, ay) => { levelAt(t, ay); t.straight(APPROACH); mark(name); t.straight(STATION); t.straight(HELL.leave); };

  mark("station");
  t.straight(STATION); t.straight(HELL.leave);
  mark("lift");
  toLocal(125, 0, 40); mark("crest");                          // the lift hill (a chain)
  toLocal(235, 20, -150); levelAt(t, y - 150); mark("drop");  // the first drop through the clouds
  loopOf(t, HELL_STYLE.loopRadius); mark("loop");             // a loop at the foot of it
  toLocal(400, 110, -105); toLocal(380, 230, -140);           // airtime hills over the land
  toLocal(250, 290, -135); toLocal(130, 260, -130);           // the swoop round toward the mouth
  mark("swoop");
  const mouth = aheadOf(t, 150, 0);
  toAhead(150, 0, ground(...mouth) + HELL.mouthRoof * 3); mark("mouth");
  toAhead(110, 0, -250); t.corkscrew(...HELL_STYLE.corkscrew, 1); mark("screw1");   // the plunge, and a corkscrew in the rock
  toAhead(100, 20, HELL.grotto + 60); stop("grotto", HELL.grotto);
  toAhead(110, 0, cruise + 120); t.corkscrew(...HELL_STYLE.corkscrew, -1); mark("screw2");   // the second plunge into the Underworld
  toAhead(60, 0, cruise); levelAt(t, cruise); mark("cavern");
  toLocal(-840, -150, cruise - y); loopOf(t, HELL_STYLE.loopRadius); mark("loop2");        // over the lava: a loop, a U-turn back toward the tower, a corkscrew, hills and a loop again
  toLocal(-900, -30, cruise - y + 12); toLocal(-860, 90, cruise - y); toLocal(-760, 130, cruise - y); levelAt(t, cruise);
  t.corkscrew(...HELL_STYLE.corkscrew, 1); mark("screw3");
  toLocal(-630, 150, cruise - y + 12); toLocal(-540, 110, cruise - y - 4); levelAt(t, cruise); loopOf(t, HELL_STYLE.loopRadius); mark("loop3");
  toLocal(-430, 80, cruise - y); levelAt(t, cruise); t.straight(APPROACH); mark("terminal"); t.straight(STATION); t.straight(HELL.leave);   // the forge hall
  mark("launch");
  const exit = local(...HELL.exit), exitGround = ground(...exit);
  flyTo(t, exit, exitGround - HELL.climbTop, {tol: STEP * 2, max: 400}); mark("climb");  // the climb out, up the launch shaft
  levelAt(t, exitGround + STATION_RISE); mark("arrive");
  t.straight(APPROACH); mark("end"); t.straight(STATION + 2);
  return {turtle: t, marks};
}

/**
 * Pure function. The zones of a stop at `s` blocks along the track: the station (the cart waits for a rider when `park`, else `dwell` seconds), the brake run before it and the crawl of the chain tail.
 *
 * @param {number} s - where the station starts @param {object} [o] - extra fields of the station zone
 * @returns {object[]}
 * @example stopZones(500, {park: true}).map(z => z.kind) // ["station", "brake", "chain"]
 */
export const stopZones = (s, o = {}) => [
  {kind: "station", from: s, to: s + STATION, stop: s + STATION / 2, ...o},
  {kind: "brake", from: s - APPROACH, to: s - BRAKE.tail, speed: BRAKE.speed},
  {kind: "chain", from: s - BRAKE.tail, to: s, speed: BRAKE.crawl},
];

/**
 * Pure function. The chain zones of a stretch of the track, found by the walk of course.js chainZones over its samples and moved back to distances along the whole track.
 *
 * @param {number[][]} P - samples of the whole track, `h` blocks apart @param {number} h @param {number} from @param {number} to - the stretch (blocks) @param {{from: number, to: number, accel: number}[]} [boosts] - along the whole track
 * @returns {{from: number, to: number}[]}
 */
export function chainsOf(P, h, from, to, boosts = []) {
  const a = Math.round(from / h), b = Math.min(P.length - 1, Math.round(to / h)), off = a * h;
  return chainZones(P.slice(a, b + 1), HELL_STYLE.chain, {liftOnly: false, boosts: boosts.map(z => ({...z, from: z.from - off, to: z.to - off}))}).map(c => ({from: c.from + off, to: c.to + off}));
}

/**
 * Pure function. All the zones of the course (the first that covers a point rules it): the stations and their brake runs, then the launch boost and the chains. The chain walk starts again at each stop
 * (a cart leaves a stop at a crawl).
 *
 * @param {number[][]} P - samples @param {number} h @param {number} length - of the track @param {Record<string, {s: number}>} marks
 * @returns {object[]}
 */
export function zonesOf(P, h, length, marks) {
  const {grotto, terminal, launch, climb} = marks, end = length - STATION - 2;
  const dwell = {grotto: 12, terminal: 20}; // seconds a cart waits when its rider stays seated; a rider who gets out leaves it waiting (park)
  const boost = {kind: "boost", from: launch.s, to: climb.s, accel: HELL.launchAccel, sign: 1};
  const legs = [[0, grotto.s - APPROACH], [grotto.s + STATION, terminal.s - APPROACH], [terminal.s + STATION, end - APPROACH]];
  const found = legs.map(([a, b], k) => chainsOf(P, h, a, b, k === 2 ? [boost] : []).map(c => ({kind: "chain", speed: HELL_STYLE.chain, from: Math.max(c.from, a), to: Math.min(c.to, b)})).filter(c => c.to - c.from > 0.5));
  const chains = found.flatMap((list, k) => { // a cart leaves a stop at a crawl and the walk's friction is gentler than the cart's: every leg starts with a chain that runs on to the first climb (or a short one when the climb is far)
    const a = k === 0 ? STATION : legs[k][0], first = list[0];
    return first && first.from < a + LEAVE_CHAIN ? [{...first, from: a}, ...list.slice(1)] : [{kind: "chain", speed: HELL_STYLE.chain, from: a, to: a + LEAVE_CHAIN}, ...list];
  });
  return [
    {kind: "station", park: true, from: 0, to: STATION, stop: STATION / 2},
    ...stopZones(grotto.s, {park: true, dwell: dwell.grotto, name: "grotto"}),
    ...stopZones(terminal.s, {park: true, dwell: dwell.terminal, name: "terminal"}),
    ...stopZones(end, {dwell: 1e9}), // the arrivals station: the cart stays (the end of the circuit)
    boost, ...chains,
  ];
}

/**
 * Pure function. The sample where the rails go into the ground at the mouth: the first sample after the crest of the lift hill that is no higher than `before` blocks over the ground and under the
 * crest by 10, so the tower's own station (high) and the first drop (also high) are not taken for it.
 *
 * @param {{P: number[][], h: number, n: number}} track @param {(x: number, z: number) => number} ground @param {{crest: {s: number, p: number[]}}} marks @param {number} before
 * @returns {number} the index of the sample
 * @example mouthIndex({P: [[0, 90, 0], [0, 60, -9], [0, 40, -18]], h: 9, n: 3}, () => 50, {crest: {s: 0, p: [0, 100, 0]}}, 3) // 2
 */
export function mouthIndex(track, ground, marks, before) {
  for (let i = Math.ceil(marks.crest.s / track.h) + 1; i < track.n; i++) {
    const p = track.P[i];
    if (p[1] < ground(Math.floor(p[0]), Math.floor(p[2])) + before && p[1] < marks.crest.p[1] - 10) return i;
  }
  throw new Error("hell: the rails never go into the ground");
}

/** Blocks over the ground (and over a floating island) that the rails of the sky part keep at least; the sea's edge: the least ground height at the mouth and at the arrivals (dry land). */
export const SKY_CLEAR = 10, DRY = SEA + 2;
/** Blocks of the rails' flight (from the first station) that are in the air: the sky part ends 20 blocks before the mouth. */
const MOUTH_LEAD = 20;

/**
 * Query. Whether the flown course fits the land: the sky part (up to the mouth) stays SKY_CLEAR over the ground and out of every floating island, the mouth and the arrivals are on dry land.
 *
 * @param {object} gen - terrain (surfaceY, islandAt) @param {Track} track @param {object} marks @param {number} mouth - index of the mouth sample
 * @returns {boolean}
 */
export function hellFits(gen, track, marks, mouth) {
  const top = (x, z) => gen.surfaceY(x, z);
  for (let i = 0; i < mouth - Math.round(MOUTH_LEAD / track.h); i += Math.round(1 / track.h)) {
    const [x, y, z] = track.P[i], cx = Math.round(x), cz = Math.round(z), isl = gen.islandAt(cx, cz);
    if (y < top(cx, cz) + SKY_CLEAR) return false;
    if (isl && y > isl.bot - SKY_CLEAR && y < isl.top + SKY_CLEAR) return false;
  }
  const dry = i => top(Math.round(track.P[i][0]), Math.round(track.P[i][2])) >= DRY;
  return dry(mouth) && [marks.arrive.s, marks.end.s, track.length].every(s => dry(Math.min(track.n - 1, Math.round(s / track.h))));
}

/**
 * Query. The course of the Sky to Hell and Back coaster from a station at (x, z): flown from the tower's height, with its zones and marks, or null when it does not fit the land (`hellFits`).
 *
 * @param {object} gen - terrain @param {{x: number, z: number, heading: number}} o - heading as the other coasters' requests: radians, atan2(dz, dx)
 * @returns {{track: Track, style: string, length: number, zones: object[], way: number[][], loops: number, marks: object, mouth: number}|null}
 */
export function hellCourseOf(gen, {x, z, heading}) {
  const yaw = yawOf(heading), ground = (px, pz) => gen.surfaceY(Math.round(px), Math.round(pz)), y = stationHeight(ground(x, z));
  const {turtle, marks} = flyHell({x: x + 0.5, z: z + 0.5, yaw, y, ground});
  const track = new Track({pts: turtle.pts, ups: turtle.ups, id: `greatcoaster@${x},${z}`, flags: {coaster: true, great: true}});
  const mouth = mouthIndex(track, ground, marks, 3);
  if (!hellFits(gen, track, marks, mouth)) return null;
  return {track, style: "hell", length: track.length, zones: zonesOf(track.P.map(p => p), track.h, track.length, marks), way: [], loops: 3 + 1, marks, mouth};
}
