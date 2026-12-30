/**
 * Great coasters, the course (pure): a long coaster is planned like a person would lay it out. First a path on the ground (waypoints every STEP
 * blocks that wanders, keeps off water and off other structures), then a height for the rails at each waypoint (a smoothed copy of the ground: it
 * cuts through mountains in tunnels and bridges valleys on supports, plus lift hills, drops and, for the wild style, crests hundreds of blocks
 * high), then a Turtle (rails/turtle.js) flies it: yaw, pitch and bank change smoothly, so the curve is smooth where moves meet. A loop sits at the
 * foot of each big drop. Chain lifts go wherever the cart would be too slow (and on every climb), so a cart that boards at the start reaches the end.
 * Nothing here knows the world's blocks: `tunnels.js` carves and supports the track, `plan.js` makes it a structure kind, `runtime.js` rides it.
 */
import {SEA} from "../constants.js";
import {Turtle} from "../rails/turtle.js";
import {PHYS} from "../rails/cart.js";

/** Blocks between waypoints (the pilot flies one move per waypoint). */
export const STEP = 16;
/** Length of the level station at each end, and the height of its track over the ground's top face (the deck is one block, the ties lie 0.27 under the track). */
export const STATION = 12, STATION_RISE = 1.27;
/** Blocks flown after the last waypoint before the end station (a level run-out that lines the track up with it). */
export const FINISH_RUN = 24;
/** Steps (waypoints) before the end where the track only goes down or stays level (the brake run is there: a brake cannot pull a cart up a slope). */
export const RUN_OUT = 9;
/** Steps (waypoints) of the lead-in and the lead-out that stay level, so the station is flat and the first climb is a real lift. */
export const LEVEL_STEPS = 2;
/**
 * Styles. `turn`: most radians turned per step, `pitch`: steepest slope (radians), `pitchRate`: most the slope changes per step, `hills`: [amplitude of the rolling
 * hills in blocks, steps per hill], `drops`: [how many, lowest, highest in blocks], `rise`: steps of lifting before a drop, `fall`: steps of the drop, `chain`: chain lift speed.
 * `corkscrew` (optional): [length, radius] of a corkscrew flown after each loop (an extreme coaster inverts twice at the foot of a drop).
 * `loopRadius` (optional): without it the style has no loops (a wooden coaster). `zeroG` (optional): blocks of a zero-g roll (a full roll while the track runs level) flown at each crest.
 * `liftOnly` (optional): a chain only where the cart would stall (not on every climb). `level` (optional): steps of level track after the station (default LEVEL_STEPS: a launch coaster
 * needs a long straight). `topHat` (optional): the first drop is flown straight after the level run, and its crest stands at least the drop's height over the station (a launch coaster's top hat, a wooden coaster's lift hill). `ceiling` (optional): the most blocks over the station's rails that the track climbs between the drops (it tunnels through whatever is higher: a launch coaster cannot climb back what the launch gave it). `strict` (optional): a course whose walk stalls on the run-out is dropped (null) instead of ridden with a cut chain. `launch` (optional): {length, accel} of the boost zone
 * that follows the station (no chain lift then).
 */
export const STYLES = {
  ridge: {turn: 0.55, pitch: 0.95, pitchRate: 0.4, hills: [4, 9], drops: [2, 20, 46], rise: 6, fall: 3, chain: 10, loopRadius: 7},
  wild: {turn: 0.8, pitch: 1.3, pitchRate: 0.6, hills: [6, 7], drops: [2, 110, 300], rise: 13, fall: 7, chain: 14, loopRadius: 12},
  hyper: {turn: 0.6, pitch: 1.25, pitchRate: 0.5, hills: [9, 6], drops: [1, 150, 260], rise: 16, fall: 8, chain: 16, loopRadius: 14}, // one very tall drop, then airtime hills: no inversion over a hundred blocks up
  extreme: {turn: 0.8, pitch: 1.3, pitchRate: 0.6, hills: [5, 6], drops: [4, 26, 60], rise: 7, fall: 4, chain: 14, loopRadius: 9, corkscrew: [26, 3.5]}, // many short drops, a loop and a corkscrew at the foot of each
  wooden: {turn: 0.5, pitch: 0.85, pitchRate: 0.35, hills: [6, 5], drops: [1, 50, 70], rise: 8, fall: 5, chain: 10, level: 2, topHat: true, liftOnly: true, ceiling: 0, strict: true}, // a timber twister: a chain lift hill of 40 to 70 blocks first, then rolling hills and airtime on what the drop gave (no loops)
  inverted: {turn: 0.8, pitch: 1.3, pitchRate: 0.6, hills: [5, 6], drops: [4, 28, 56], rise: 7, fall: 4, chain: 14, loopRadius: 9, corkscrew: [26, 3.5], zeroG: 36, strict: true}, // the cart hangs under the rails (mesh.js, supports.js): loops, corkscrews and a zero-g roll on each crest
  launch: {turn: 0.6, pitch: 1.2, pitchRate: 0.5, hills: [3, 6], drops: [2, 48, 60], rise: 3, fall: 3, chain: 12, loopRadius: 10, level: 7, topHat: true, liftOnly: true, ceiling: 4, strict: true, launch: {length: 80, accel: 16}}, // no chain lift: a boost zone throws the cart out of the station into a top hat
  sky: {turn: 0.7, pitch: 1.2, pitchRate: 0.5, chain: 14, loopRadius: 12}, // islands to islands (sky.js lays the heights itself, so no hills or drops)
  hell: {turn: 0.5, pitch: 1.4, pitchRate: 0.3, chain: 14, loopRadius: 20, corkscrew: [30, 3.5]}, // sky to the Underworld and back (hell.js lays the legs itself): slopes of up to 80 degrees, pull-outs of a 53 block radius
};
/**
 * How a world of ERA_VARIETY varies a style's numbers (varyStyle): the drops of a course are `count` plus a whole number in `extraDrops` ([fewest, most]), their heights are scaled by a factor in `dropScale`, the amplitude of the rolling hills by
 * `hillScale` and the steps per hill by `hillSteps`. Not approved by owner: ranges chosen so the shipped value lies inside each.
 */
export const VARIATION = {extraDrops: [-1, 2], dropScale: [0.7, 1.4], hillScale: [0.5, 2], hillSteps: [0.8, 1.5]};

/**
 * Near-pure function (advances the random stream). A style with its numbers drawn from a random stream (the seed): the count and the heights of the drops, the hills' amplitude and length. A style that is built on one exact shape (`strict`:
 * wooden, inverted and launch coasters, whose cart must clear what the drop gave it) or has no drops (sky, hell) comes back as it is.
 *
 * @param {object} style - one of STYLES @param {() => number} rnd
 * @returns {object}
 * @example varyStyle(STYLES.ridge, () => 0).drops // [1, 14, 32.2] (one drop fewer, the lowest scale of the heights)
 * @example varyStyle(STYLES.wooden, () => 0) === STYLES.wooden // true
 */
export function varyStyle(style, rnd) {
  if (style.strict || !style.drops) return style;
  const V = VARIATION, between = ([lo, hi]) => lo + (hi - lo) * rnd(), [count, lo, hi] = style.drops, scale = between(V.dropScale), extra = Math.floor(between([V.extraDrops[0], V.extraDrops[1] + 1]));
  return {...style, drops: [Math.max(1, count + extra), lo * scale, hi * scale], hills: [style.hills[0] * between(V.hillScale), Math.max(2, Math.round(style.hills[1] * between(V.hillSteps)))]};
}

/**
 * The end of the course: a brake run `length` blocks (a cart at the top speed of 52 blocks a second needs about 95 to slow to 8 at 14 blocks per second squared)
 * down to `speed`, then `tail` blocks of chain at `crawl` (a brake never pulls, so a cart that slowed on the level would stop short), then the station.
 */
export const BRAKE = {length: 100, speed: 8, tail: 20, crawl: 6};
/** Smoothing passes of the ground profile (each pass is [1 2 1] / 4: 10 passes blur about 36 blocks, so the rails cut through ridges and bridge ravines). */
const SMOOTH_PASSES = 10;
/** Headings tried at each step, as turns from the current heading, and what each costs: a turn costs `turn` per radian squared off the wandering heading (`wander` radians per step at most: a heading swing of about 35 degrees over some 30 steps); water, a blocked cell, leaving the area. */
const TURNS = [0, 0.2, -0.2, 0.45, -0.45, 0.8, -0.8, 1.2, -1.2];
const COST = {turn: 30, water: 60, blocked: 400, outside: 150, wander: 0.12};
/** Bank (radians): the rails lean into a turn by atan(BANK_K * turn rate), at most BANK_MAX. A cart at about 25 blocks per second on a radius R wants atan(625 / (20 R)). */
const BANK_K = 31, BANK_MAX = 1.1;
/** Loops: sideways drift (radians) that keeps the exit off the entry, and the step after a drop's foot where one is flown. */
export const LOOP_DRIFT = 0.1;
/** Energy walk (see chainZones): spacing in blocks, the speed a cart is dispatched at, the speed under which a chain takes over, and the speed it holds. */
const WALK = {ds: 1, dispatch: 3.5, stall: 8, gravity: 20, friction: 0.35, drag: 0.012};
/** Climbs steeper than this (tangent y) get a chain. */
const CLIMB = 0.05;
/** A zero-g roll is flown only where the track is this near level (radians), after levelling out over ZERO_G_LEVEL blocks. */
const ZERO_G_PITCH = 0.5, ZERO_G_LEVEL = 8;

/** Pure function. An angle wrapped to -PI..PI. @example wrapAngle(3 * Math.PI) // about PI */
export const wrapAngle = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** Pure function. Value limited to [-m, m]. @example clamp(5, 2) // 2 */
export const clamp = (v, m) => Math.max(-m, Math.min(m, v));
/** Pure function. Yaw of the turtle for a horizontal direction (0 looks toward -z, positive turns left). @example yawToward(0, -1) // 0 */
export const yawToward = (dx, dz) => Math.atan2(-dx, -dz);

/**
 * Pure function. Smooths a list with `passes` passes of [1 2 1] / 4 (the ends stay).
 * @param {number[]} a @param {number} passes
 * @returns {number[]}
 * @example smooth([0, 0, 8, 0, 0], 1) // [0, 2, 4, 2, 0]
 */
export function smooth(a, passes) {
  let cur = [...a];
  for (let k = 0; k < passes; k++) cur = cur.map((v, i) => i === 0 || i === cur.length - 1 ? v : (cur[i - 1] + 2 * v + cur[i + 1]) / 4);
  return cur;
}

/**
 * Query. The waypoints [[x, z], ...] of a path from a start: every step tries the headings in TURNS and keeps the cheapest, where a heading costs for
 * leaving a slowly wandering course, for water ahead (the cell and the one after), for a blocked cell (`blocked` gives 0..1, 1 = a structure stands there) and for leaving the allowed box.
 *
 * @param {object} gen - terrain (surfaceY)
 * @param {{x: number, z: number, heading: number, steps: number, rnd: () => number, box: number[], blocked: (x: number, z: number) => number, max: number, lead?: number[][]}} o
 *   heading: radians, atan2(dz, dx); box: [x0, z0, x1, z1] the path stays in; max: most radians turned per step; lead: waypoints that follow the start before the walk (the walk then takes `steps` steps more)
 * @returns {number[][]|null} null when the path had to cross water or a blocked cell
 */
export function routeWaypoints(gen, {x, z, heading, steps, rnd, box, blocked, max, lead = []}) {
  const pts = [[x, z], ...lead], wanderPhase = rnd() * 6.28, wanderRate = 0.12 + rnd() * 0.1;
  let h = lead.length ? Math.atan2(pts.at(-1)[1] - pts.at(-2)[1], pts.at(-1)[0] - pts.at(-2)[0]) : heading; // forced waypoints (a city's corridor, plan.js) come first: the walk goes on from the last one in its direction
  const costOf = (nx, nz, dh, want) => {
    let cost = COST.turn * (dh - want) ** 2;
    if (gen.surfaceY(Math.round(nx), Math.round(nz)) < SEA + 1) cost += COST.water;
    if (gen.surfaceY(Math.round(nx + Math.cos(h + dh) * STEP), Math.round(nz + Math.sin(h + dh) * STEP)) < SEA + 1) cost += COST.water;
    cost += COST.blocked * blocked(Math.round(nx), Math.round(nz));
    if (nx < box[0] || nx > box[2] || nz < box[1] || nz > box[3]) cost += COST.outside;
    return cost;
  };
  for (let i = lead.length + 1; i <= lead.length + steps; i++) {
    const [px, pz] = pts[i - 1], want = COST.wander * Math.sin(i * wanderRate + wanderPhase), cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2;
    const home = wrapAngle(Math.atan2(cz - pz, cx - px) - h), pull = Math.hypot(px - cx, pz - cz) > Math.min(box[2] - box[0], box[3] - box[1]) * 0.4 ? clamp(home, max) : 0; // far from the middle: lean home
    let best = null;
    for (const t of TURNS) {
      const dh = clamp(t, max), nx = px + Math.cos(h + dh) * STEP, nz = pz + Math.sin(h + dh) * STEP, cost = costOf(nx, nz, dh, clamp(want + pull * 0.5, max));
      if (!best || cost < best.cost) best = {cost, dh, nx, nz};
    }
    if (best.cost >= COST.blocked) return null;
    h += best.dh; pts.push([best.nx, best.nz]);
  }
  return pts;
}

/**
 * Pure function. The height of the rails at each waypoint. The ground is smoothed (so the rails cut through ridges and bridge ravines), the lead-in
 * and lead-out are level at the station height, rolling hills are added, and a few drops: a lift of `rise` steps up to the crest, then a fall of `fall`
 * steps back to the smoothed line. Returns also the steps where a loop sits (the foot of every drop of 24 or more blocks).
 *
 * @param {number[]} ground - ground top face (y) at each waypoint
 * @param {object} style - one of STYLES @param {() => number} rnd
 * @returns {{y: number[], loops: number[], crests: number[]}}
 * @example profileOf(Array(40).fill(70), {...STYLES.ridge, drops: [0, 0, 0], hills: [0, 9]}, () => 0.5).y[10] // 70 (flat ground, no hills, no drops)
 */
export function profileOf(ground, style, rnd) {
  const n = ground.length, base = smooth(ground, SMOOTH_PASSES), y = [...base], loops = [], crests = [];
  const [amp, per] = style.hills, phase = rnd() * 6.28, phase2 = rnd() * 6.28;
  for (let i = 0; i < n; i++) y[i] += amp * (Math.sin(i * 6.28 / per + phase) + 0.5 * Math.sin(i * 6.28 / (per * 2.3) + phase2));
  if (style.ceiling !== undefined) for (let i = 0; i < n; i++) y[i] = Math.min(y[i], ground[0] + STATION_RISE + style.ceiling);
  const [count, lo, hi] = style.drops, span = style.rise + style.fall + 4, lead = style.level ?? LEVEL_STEPS;
  for (let d = 0; d < count; d++) {
    const kRandom = lead + style.rise + 1 + Math.floor(rnd() * Math.max(1, n - 2 * LEVEL_STEPS - span - style.rise)), k = d === 0 && style.topHat ? lead + style.rise + 1 : kRandom, H0 = lo + (hi - lo) * rnd(), H = d === 0 && style.topHat ? H0 + Math.max(0, ground[0] + STATION_RISE - y[k]) : H0; // a top hat stands H0 over the station's level, however far the ground fell since
    if (k + style.fall + 2 >= n - LEVEL_STEPS || crests.some(c => Math.abs(c - k) < span)) continue;
    for (let i = k - style.rise; i < k + style.fall; i++) {
      const j = i - k, up = j < 0 ? (j + style.rise) / style.rise : 1 - j / style.fall; // a lift that eases up to the crest, then a fall that eases down
      y[i] += H * (up * up * (3 - 2 * up));
    }
    crests.push(k); if (H >= 24 && style.loopRadius) loops.push(k + style.fall + 1);
  }
  const floor = SEA + 6;
  for (let i = 0; i < n; i++) y[i] = Math.max(y[i], floor);
  for (let i = 0; i < lead; i++) y[i] = ground[0] + STATION_RISE;
  for (let i = 0; i < LEVEL_STEPS; i++) y[n - 1 - i] = ground[n - 1] + STATION_RISE;
  for (let i = n - 2 - LEVEL_STEPS; i >= n - RUN_OUT; i--) y[i] = Math.max(y[i], y[i + 1]); // the run-out never climbs, so the brake run slows the cart and nothing has to pull it
  return {y, loops, crests};
}

/**
 * Command. One move of a course flown by a pilot: the turtle turns toward `aim`, climbs toward the height `yFar` at the point `far` (limited by the style's turn, slope and
 * slope change), banks into the turn and flies STEP blocks.
 *
 * @param {Turtle} t @param {object} style - one of STYLES @param {number[]} aim - [x, z] the point to turn toward @param {number[]} far - [x, z] the point the height is wanted at @param {number} yFar
 */
export function steer(t, style, aim, far, yFar) {
  const dx = aim[0] + 0.5 - t.pos[0], dz = aim[1] + 0.5 - t.pos[2];
  const right = clamp(wrapAngle(t.yaw - yawToward(dx, dz)), style.turn);
  const run = Math.max(STEP, Math.hypot(far[0] + 0.5 - t.pos[0], far[1] + 0.5 - t.pos[2]));
  const want = clamp(Math.atan2(yFar - t.pos[1], run), style.pitch), climb = clamp(want - t.pitch, style.pitchRate);
  const bank = clamp(Math.atan(BANK_K * right / STEP), BANK_MAX);
  t.move(STEP, {right, climb, roll: bank - t.roll});
}

/**
 * Command. Flies the course with a Turtle: a level station, then one move per waypoint that turns toward the next waypoint and climbs toward the height
 * two waypoints on, limited by the style's turn, slope and slope change; the track banks into turns; loops at their steps; and a level station at the end.
 *
 * @param {number[][]} way - [[x, z], ...] @param {number[]} y - rail height per waypoint @param {number[]} loops - steps with a loop
 * @param {object} style - one of STYLES @param {number[]} [crests] - steps of the crests (a style with `zeroG` rolls once over each)
 * @returns {Turtle}
 */
export function fly(way, y, loops, style, crests = []) {
  const n = way.length, [x0, z0] = way[0], [x1, z1] = way[1];
  const t = new Turtle([x0 + 0.5, y[0], z0 + 0.5], {yaw: yawToward(x1 - x0, z1 - z0)});
  t.straight(STATION);
  const loopAt = new Set(loops), crestAt = new Set(style.zeroG ? crests : []);
  for (let i = 1; i < n; i++) {
    const j = Math.min(n - 1, i + 2);
    steer(t, style, way[i], way[j], y[j]);
    if (crestAt.has(i) && Math.abs(t.pitch) < ZERO_G_PITCH) { t.move(ZERO_G_LEVEL, {climb: -t.pitch, roll: -t.roll}).move(style.zeroG, {roll: 2 * Math.PI, rollProfile: "even"}); t.roll -= 2 * Math.PI; } // a zero-g roll: one full turn about the direction of travel
    if (loopAt.has(i) && Math.abs(t.pitch) < 0.3) { t.move(8, {climb: -t.pitch, roll: -t.roll}); t.loop(style.loopRadius, LOOP_DRIFT); if (style.corkscrew) t.move(6, {climb: -t.pitch}).corkscrew(...style.corkscrew, i & 1 ? 1 : -1); }
  }
  t.move(FINISH_RUN, {climb: -t.pitch, roll: -t.roll}).straight(STATION + 2);
  return t;
}

/**
 * Pure function. The chain zones of a flown course: [{from, to}] in blocks along it. A chain wherever the track climbs, and wherever a walk of the
 * cart's speed (gravity along the slope, friction, drag; the chains already placed hold it up to `chain`) falls under `stall`. The chain only pulls a
 * cart that is slower than its speed, so a cart arriving fast is not slowed by it.
 *
 * With `liftOnly` the walk also loses speed to drag as the cart does (d(v^2)/ds = -2 drag v; the older walk loses 2 drag v^2, which is cautious at speed), and a chain goes only where the walk would stall (not on every climb), and once it pulls it keeps pulling for as long as the track climbs (so a lift
 * hill is one zone). A boost zone in `boosts` ({from, to, accel}, blocks along the track) adds `accel` to the speed there and never pulls.
 *
 * @param {number[][]} pts - points of the track (evenly spaced is not needed) @param {number} chain - chain speed
 * @param {{liftOnly?: boolean, boosts?: {from: number, to: number, accel: number}[]}} [o]
 * @returns {{from: number, to: number}[]}
 * @example chainZones([[0, 0, 0], [0, 0, -50], [0, 30, -100]], 10).length // 1 (the climb)
 * @example chainZones([[0, 0, 0], [0, 0, -100]], 10, {liftOnly: true, boosts: [{from: 0, to: 40, accel: 16}]}).length // 0 (the boost gets the cart going)
 */
export function chainZones(pts, chain, {liftOnly = false, boosts = []} = {}) {
  const cum = [0], zones = [];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  let v = WALK.dispatch, open = null;
  for (let i = 1; i < pts.length; i++) {
    const ds = cum[i] - cum[i - 1];
    if (ds === 0) continue;
    const slope = (pts[i][1] - pts[i - 1][1]) / ds, boost = boosts.find(b => cum[i - 1] >= b.from && cum[i] <= b.to);
    v = Math.sqrt(Math.max(0.01, v * v - 2 * WALK.gravity * slope * ds - 2 * WALK.friction * ds - 2 * WALK.drag * v * (liftOnly ? 1 : v) * ds + (boost ? 2 * boost.accel * ds : 0)));
    if (boosts.length) v = Math.min(v, PHYS.maxSpline); // the cart tops out (the other courses never did in this walk: kept as it was)
    const pull = !boost && (liftOnly ? v < WALK.stall || (open && slope > CLIMB) : slope > CLIMB || v < WALK.stall);
    if (pull) { v = Math.max(v, chain); if (!open) open = {from: cum[i - 1]}; } else if (open) { open.to = cum[i]; zones.push(open); open = null; }
  }
  if (open) { open.to = cum[cum.length - 1]; zones.push(open); }
  return zones;
}
