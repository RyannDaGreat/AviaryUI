/**
 * Great coasters (generator side): a roller coaster hundreds to thousands of blocks long, with a station at each end. The `ridge` style runs the
 * land: through mountains in tunnels, over valleys on posts, up lift hills and down drops with a loop at the foot of the big ones. The `wild` style
 * climbs crests of a hundred to three hundred blocks and falls from them. The `sky` style runs from one floating island to the next (sky.js): on tall posts over
 * the sea and the land, over some islands and through others in lined tunnels. The `wooden` style is a timber twister on a trestle (no loops), the `inverted` style hangs the cart under rails held by
 * gantries (loops, corkscrews, a zero-g roll over each crest) and the `launch` style has magnets (a boost zone) instead of a chain lift, then a top hat and a loop (course.js STYLES, supports.js, mesh.js). One kind, `greatcoaster`, on a grid of 2048 blocks, rare, with a Places row.
 *
 * The plan holds the whole course cut into segments of SEGMENT blocks: each segment is a part of the plan (it draws the posts and the tunnel of its own stretch only) and
 * runtime.js loads the rails of a segment only while the player is near it. The course the plan keeps for run time is packed plain data (packCourse), so the plan has a card
 * (structures/cards.js) and the page reads it from the planner worker instead of planning it itself (the scan took a second on the page's thread). The course is a pure
 * function of the seed and the cell (course.js), so every chunk column and the main thread agree.
 */
import {SEA} from "../constants.js";
import {ID} from "../blocks.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {Track} from "../rails/track.js";
import {rectsOverlap} from "../structures/kit.js";
import {STEP, STATION, LEVEL_STEPS, STYLES, BRAKE, routeWaypoints, profileOf, fly, chainZones, varyStyle} from "./course.js";
import {SKY, pickChain, skyCourse, flyPath, varySky} from "./sky.js";
import {carve, drawStation, stationZones} from "./tunnels.js";
import {drawHoops} from "./glow.js";
import {CROSSABLE, collides, boreReach, sealBuildings, inExemptStrip} from "./fit.js";
import {PLATEAU, BLEND, planCity} from "../structures/city.js";
import {atLeast, ERA_COASTER_FIT, ERA_HELL, ERA_SPIRAL, ERA_VARIETY} from "../world/era.js";
import {supportsFor} from "./supports.js";
import {bodyUp} from "./body.js";
import {hellCourseOf} from "./hell.js";
import {spiralCourseOf} from "./spiral.js";
import {rideCheck, HELL_CLEAR} from "./ridecheck.js"; // a cycle with this file (ridecheck.js uses segmentData): both only call each other's functions after loading
import {hellScene, setSceneOf} from "./hell_draw.js";
import {returnGatesOf, drawReturnGate, gateRect, RETURN_TOP} from "./returns.js";

/** The grid of the kind: cell size, the margin the course keeps from the cell edge (the course may stray up to STRAY past the margin), chance of a coaster in a cell, tries at a start, hash salt. */
export const GRID = {cell: 2048, margin: 300, chance: 0.9, tries: 8, salt: 8300};
const STRAY = 200;
/** A course through a city (owner R234): the rails run this many blocks over the district's level L (the road's air is cleared ROAD_CLEAR = 6 blocks high, and a cart with its rider and the rails need room over that), no loop comes within this many waypoints of the corridor (a loop is 14 to 24 blocks wide, a street 5), and a share of the cells with a city in reach route through it. */
const CITY_CLEAR = 9, CITY_LOOP_CLEAR = 3, CITY_SHARE = 0.5, CITY_SALT = 29, CITY_TRIES = 12;
/** Waypoints over which the rails climb to the street's height before the corridor and come down after it (a climb of 15 blocks at the style's pitch limit). */
const CITY_RAMP = 6;
/** A city course starts this many steps (waypoints) before the district's levelled disc, and runs on this many beyond it (so the walk that follows starts clear of the district, as KEEP_CLEAR needs). */
const CITY_LEAD_STEPS = 6, CITY_EXIT_STEPS = 2;
/** Tries at a start in a world with the fit rule (era 14): a course that would touch a structure is dropped, and measured over nine natural coasters only one in nine kept clear of everything in 8 tries, so the rule needs more tries to keep coasters about as common. */
const FIT_TRIES = 40;
/** Pure function. The tries at a start for a world. @example triesFor({era: 1}) // 8 */
const triesFor = gen => atLeast(gen, ERA_COASTER_FIT) ? FIT_TRIES : GRID.tries;
/** Samples per segment (a segment is SEGMENT = SEGMENT_SAMPLES * 0.25 = 64 blocks of track), and the room (blocks) around a segment's samples that its part claims (the bore is 2.4 wide, a ground column is a block). */
export const SEGMENT_SAMPLES = 256, REACH = 5;
/** How many steps (waypoints) a course has, by style: [fewest, most]; and the share of coasters that are wild (the tall ones). */
const STEPS = {ridge: [45, 110], wild: [50, 80], hyper: [50, 80], extreme: [60, 100], wooden: [60, 100], inverted: [55, 90], launch: [45, 70]}, WILD_SHARE = 0.3;
/** Shares of the natural ground coasters that are hypercoasters and extreme coasters (an own hash of the try, so the others stay as they were), and its salt offset. */
const HYPER_SHARE = 0.12, EXTREME_SHARE = 0.12, STYLE_SALT = 41;
/** Of the natural coasters that would be ridge ones: the shares that are wooden, inverted and launch coasters (an own hash of the try, so every other coaster stays as it was), and its salt offset. */
const VARIANT_SHARE = {wooden: 0.15, inverted: 0.15, launch: 0.15}, VARIANT_SALT = 53;
/** A waypoint keeps this far (blocks) from every other structure (their parts, as in structuresIn), and from a town the farther `TOWN_CLEAR` (a theme park lies within 240 blocks of its town, and is not tested itself: too slow to plan). */
const KEEP_CLEAR = 14, TOWN_CLEAR = 240;
/** What a waypoint over a landmark mountain costs, as a share of a blocked one (course.js COST.blocked). */
const LANDMARK_COST = 0.05;
/** The start must be level: the ground over a strip of this many samples along the first station and across, may vary at most FLAT_RANGE. */
const FLAT_RANGE = 4;
/** A forced sky coaster looks this far (blocks) around its request for islands. */
const FORCED_REACH = 1500;
/** Blocks over the highest track point that a column must hold (the gate's lantern and the post of the very top). */
const TOP_ROOM = 12;
/** Share of the cells with floating islands (at least three of them within reach) whose coaster is a sky coaster, and the hash salt of its own random stream. */
const SKY_SHARE = 0.5, SKY_SALT = 17;
/** The Sky to Hell and Back coaster (hell.js): share of the cells whose coaster it is (it is rare), the hash salt of its own random stream, the half width of the level ground its tower wants (blocks) and how much that ground may vary (blocks), and the blocks between two samples checked against the structures. */
const HELL_SHARE = 0.06, HELL_SALT = 31, TOWER_REACH = 10, HELL_FLAT = 6;
/** In a world of ERA_VARIETY (era.js): the share of the cells whose coaster is a hell coaster (it was HELL_SHARE: one cell in 17 had one, so a player found the same few; now about one in five. Not approved by owner), and the hash salt of the stream a design is drawn from. */
const HELL_SHARE_VARIETY = 0.2, DESIGN_SALT = 67, VARY_SALT = 71;

/** Query. Whether the cart rides a hell course to its end station without a stall, derail or leaving the rails, and its rails keep HELL_CLEAR from each other (ridecheck.js): the check a generator asks before it builds a course. */
const ridable = course => rideCheck(packCourse(course.track, course.zones), {style: course.style, selfClear: HELL_CLEAR}).ok;

/** Query. Whether a natural course may be built in this world: in a world of ERA_VARIETY the cart must ride it (ridecheck.js, about 20 to 100 ms a course); older worlds keep every course they ever had. */
const rides = (gen, course) => !atLeast(gen, ERA_VARIETY) || rideCheck(packCourse(course.track, course.zones), {style: course.style}).ok;

/** A bore this many blocks under the ground (or deeper) is clear of every foundation, a tunnel's lining and a house's cellar included (the deepest cellar of the planner's kinds is under 12). */
const SURFACE_BAND = 12;
/** Where the deep samples of `surfaceOnly` go: far from every structure (blocks). */
const FAR = 1e9;
/** Blocks a shrine island's footprint is kept clear by the islands a sky coaster stops at. */
const SHRINE_CLEAR = 6;
/** Where the visitor stands at a Places visit, blocks behind the start of the first station: on a ridge course, and on a sky course (the island under the station is small). */
const VIEW_BACK = {ground: 9, sky: 2};

/**
 * Pure function. The style of a coaster that would be a ridge one, by a hashed number q in 0..1: wooden, inverted or launch for their shares, else ridge.
 * @example ridgeVariant(0.05) // "wooden"
 * @example ridgeVariant(0.2) // "inverted"
 * @example ridgeVariant(0.9) // "ridge"
 */
export function ridgeVariant(q) {
  let from = 0;
  for (const [style, share] of Object.entries(VARIANT_SHARE)) { from += share; if (q < from) return style; }
  return "ridge";
}

/** Pure function. Whether a plan has a part inside a rectangle (a plan without parts counts as its whole rectangle). */
const standsIn = (plan, rect) => !plan.parts?.length || plan.parts.some(part => !part.rect || rectsOverlap(part.rect, rect));

/** Query. The top ground block of a column: the terrain, or a floating island over it. */
const columnTop = (gen, x, z) => Math.max(gen.surfaceY(x, z), gen.islandAt(x, z)?.top ?? -Infinity);

/** Query. The top ground block under a point at height y: the terrain, or the floating island between the two when the point is over it (a post stands on it). */
const groundUnder = (gen, x, z, y) => { const ground = gen.surfaceY(x, z), isl = gen.islandAt(x, z); return isl && isl.top < y && isl.top > ground ? isl.top : ground; };

/** Query. Waypoints, rail heights and loops of a ground course (ridge or wild): a path on the ground and the smoothed ground under it. Null when no path was found. */
function groundCourse(gen, {x, z, heading, s, steps, rnd, box, blocked, lead, city}) {
  const way = routeWaypoints(gen, {x, z, heading, steps, rnd, box, blocked, max: s.turn, lead});
  if (!way) return null;
  const onPlateau = ([wx, wz]) => city && Math.hypot(wx - city.centre[0], wz - city.centre[1]) <= PLATEAU, inCity = way.map(([wx, wz]) => city && wx >= city.corridor.x0 - STEP / 2 && wx <= city.corridor.x1 + STEP / 2);
  const ground = way.map(p => onPlateau(p) ? city.L + 1 : gen.surfaceY(Math.round(p[0]), Math.round(p[1])) + 1), {y, loops, crests} = profileOf(ground, s, rnd); // the district's ground is levelled to its level L
  if (city && loops.some(k => inCity.slice(Math.max(0, k - CITY_LOOP_CLEAR), k + CITY_LOOP_CLEAR + 1).some(Boolean))) return null; // a loop does not fit in a street
  if (city) { // the rails climb over CITY_RAMP waypoints to CITY_CLEAR over the district's level (the cleared air of the road, the signs and the awnings), stay there along the street and come down as far again
    const first = inCity.indexOf(true), last = inCity.lastIndexOf(true);
    way.forEach((_, i) => { const t = Math.min(1, Math.max(0, Math.min(i - (first - CITY_RAMP), last + CITY_RAMP - i) / CITY_RAMP)); if (i > LEVEL_STEPS && t > 0) y[i] += Math.max(0, city.L + CITY_CLEAR - y[i]) * t * t * (3 - 2 * t); });
  }
  return {way, y, loops, crests};
}

/** Query. Whether both stations of a flown sky course stand on island rock: the ends and the middle of each. */
function stationsOnIslands(gen, track) {
  const at = s => track.P[Math.min(track.n - 1, Math.round(s / track.h))], on = s => gen.islandAt(Math.round(at(s)[0]), Math.round(at(s)[2])) !== null;
  return [0, STATION / 2, STATION, track.length - STATION - 2, track.length - STATION / 2, track.length].every(on);
}

/**
 * Query. Whether the flown rails of a sky course keep clear: over the ground, and out of the rock of every island but the stations' and the bored ones (every block of track).
 * The pilot cannot follow every arch exactly, so the course is judged as flown.
 */
function flightClear(gen, track, exempt) {
  for (let i = 0; i < track.n; i += Math.round(1 / track.h)) {
    const [x, y, z] = track.P[i], cx = Math.round(x), cz = Math.round(z), isl = gen.islandAt(cx, cz);
    if (y < gen.surfaceY(cx, cz) + SKY.clear) return false;
    if (isl && !exempt.has(isl.isl.id) && y > isl.bot - SKY.clear && y < isl.top + SKY.clear) return false;
  }
  return true;
}

/**
 * Query. Builds the course of a coaster from a start: waypoints, heights, the flown Track with its zones. Null when no path was found. A sky course starts on
 * the first island of `chain` instead of walking from (x, z) (`heading`, `steps` and `box` are for the ground styles).
 *
 * @param {object} gen @param {{x: number, z: number, heading: number, style: string, steps: number, box: number[], blocked: Function, salt: number, chain?: object[], islands?: object[]}} o
 * @returns {{track: Track, style: string, length: number, zones: object[], way: number[][]}|null}
 */
export function courseOf(gen, {x, z, heading, style, steps, box, blocked, salt, chain, islands, lead, city, spiral, variant, accept}) {
  if (style === "hell") return spiral ? spiralCourseOf(gen, {x, z, heading, variant, accept}) : hellCourseOf(gen, {x, z, heading}); // spiral: the Spiral Hell Coaster (spiral.js), new worlds only // the Sky to Hell and Back coaster flies its own legs (hell.js)
  const rnd = rng(hash3(gen.seed, x, z, salt)), s = atLeast(gen, ERA_VARIETY) && style !== "sky" ? varyStyle(STYLES[style], rng(hash3(gen.seed, x, z, salt + VARY_SALT))) : STYLES[style]; // a world of ERA_VARIETY draws the style's numbers from the seed (own stream: the walk and the profile keep theirs)
  const sky = atLeast(gen, ERA_VARIETY) ? varySky(rng(hash3(gen.seed, x, z, salt + VARY_SALT))) : SKY; // a sky coaster of ERA_VARIETY draws its arches, lifts, crazy legs, loops and tunnels from the seed
  const shape = style === "sky" ? skyCourse(gen, chain, islands, rnd, blocked, sky) : groundCourse(gen, {x, z, heading, s, steps, rnd, box, blocked, lead, city});
  if (!shape) return null;
  const turtle = style === "sky" ? flyPath(shape, s) : fly(shape.way, shape.y, shape.loops, s, shape.crests);
  if (!turtle) return null;
  const way = shape.way ?? shape.xz, track = new Track({pts: turtle.pts, ups: turtle.ups, id: `greatcoaster@${x},${z}`, flags: {coaster: true, great: true}});
  if (style === "sky" && !(stationsOnIslands(gen, track) && flightClear(gen, track, shape.exempt))) return null;
  const endStation = track.length - STATION - 2, brakeFrom = endStation - BRAKE.length;
  const launch = s.launch ? {kind: "boost", from: STATION, to: STATION + s.launch.length, accel: s.launch.accel, sign: 1} : null; // a launch coaster's magnets take the chain's place
  const walked = chainZones(track.P, s.chain, {liftOnly: s.liftOnly, boosts: launch ? [launch] : []});
  if (s.strict && walked.some(c => c.to > brakeFrom)) return null; // the cart would stall on the run-out, where no chain pulls: this course cannot be ridden
  const chains = walked.map(c => ({from: Math.max(c.from, STATION), to: Math.min(c.to, brakeFrom)})).filter(c => c.to - c.from > 0.5);
  if (chains.length && !launch) chains[0].from = STATION; // the cart leaves the station at a crawl: the first chain runs on from the station to the first climb, or a gentle rise before it stalls the cart (extreme style)
  const zones = [ // the first zone that covers a point rules it: the stations and the brake run come before the chains
    {kind: "station", park: true, from: 0, to: STATION, stop: STATION / 2},
    {kind: "station", from: endStation, to: track.length, dwell: 1e9, stop: track.length - STATION / 2},
    {kind: "brake", from: brakeFrom, to: endStation - BRAKE.tail, speed: BRAKE.speed},
    {kind: "chain", from: endStation - BRAKE.tail, to: endStation, speed: BRAKE.crawl},
    ...(launch ? [launch] : []),
    ...chains.map(c => ({kind: "chain", speed: s.chain, ...c})),
  ];
  return {track, style, length: track.length, zones, way, loops: shape.loops.length, city};
}

/** Pure function. The sample ranges [[a, b], ...] of the segments of a track of n samples (neighbours share their end sample). @example segmentRanges(600, 256) // [[0, 256], [256, 512], [512, 599]] */
export function segmentRanges(n, size = SEGMENT_SAMPLES) {
  const out = [];
  for (let a = 0; a < n - 1; a += size) out.push([a, Math.min(n - 1, a + size)]);
  return out;
}

/**
 * Pure function. The samples of a course as plain data: the points and the up vectors packed as x, y, z triples in two Float64Arrays, and the zones. A packed course holds no
 * class instance and no function, so it travels in a plan card (structures/cards.js) from the planner worker to the page, and is the only form of the course a plan keeps.
 *
 * @param {Track} track @param {object[]} zones
 * @returns {{n: number, h: number, P: Float64Array, U: Float64Array, zones: object[]}} n samples h blocks apart; P and U hold 3 * n numbers (x, y, z of a point, x, y, z of an up vector)
 *
 * @example packCourse(new Track({pts: [[0, 0, 0], [0, 0, -1]]}), []).P.length // 15 (five samples)
 */
export function packCourse(track, zones) {
  const P = new Float64Array(track.n * 3), U = new Float64Array(track.n * 3);
  for (let i = 0; i < track.n; i++) { P.set(track.P[i], i * 3); U.set(track.U[i], i * 3); }
  return {n: track.n, h: track.h, P, U, zones};
}

/** Pure function. Samples a to b (included) of a packed array as [x, y, z] arrays. @example samplesOf(new Float64Array([1, 2, 3, 4, 5, 6]), 1, 1) // [[4, 5, 6]] */
export const samplesOf = (packed, a, b) => Array.from({length: b - a + 1}, (_, i) => [packed[(a + i) * 3], packed[(a + i) * 3 + 1], packed[(a + i) * 3 + 2]]);

/**
 * Pure function. The data a segment needs to become a Track at run time: its points and ups (copies), and the zones clipped to it, in blocks from its start.
 *
 * @param {ReturnType<typeof packCourse>} course @param {number} a - first sample @param {number} b - last sample
 * @returns {{pts: number[][], ups: number[][], zones: object[], from: number}}
 */
export function segmentData({h, zones, P, U}, a, b) {
  const from = a * h, to = b * h, clipped = [];
  for (const z of zones) {
    const lo = Math.max(z.from, from), hi = Math.min(z.to, to);
    if (hi - lo < 0.01) continue;
    clipped.push({...z, from: lo - from, to: hi - from, ...(z.stop !== undefined ? {stop: z.stop - from} : {})});
  }
  return {pts: samplesOf(P, a, b), ups: samplesOf(U, a, b), zones: clipped, from};
}

/** Pure function. The bounding rectangle [x0, z0, x1, z1] of samples a..b of a track, grown by REACH. */
function rectOf(track, a, b) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = a; i <= b; i++) { const p = track.P[i]; x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[2]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[2]); }
  return [Math.floor(x0 - REACH), Math.floor(z0 - REACH), Math.ceil(x1 + REACH), Math.ceil(z1 + REACH)];
}

/** The hoops of a coaster that has them (glow.js drawHoops; `{hoops: true}` in a forced request): where along the course (a share of its length), how many rings, the blocks between them, their radius, and the blocks the colour runs through. */
export const HOOPS_RUN = {at: 0.35, count: 16, gap: 10, radius: 4, blocks: [ID.moonlamp, ID.lumen, ID.cap_glow]};

/**
 * Query. The plan of a course: its segments as parts that draw their own stretch, the Places view at the start station, and the run time data.
 *
 * @param {object} gen @param {ReturnType<typeof courseOf>} course @param {{hoops?: boolean, gates?: boolean}} [opts] - hoops: a run of glowing rings along the course (a forced request asks for them); gates: the return gates (returns.js), also in a world older than ERA_SPIRAL (a forced coaster, a demo)
 * @returns {object} {kind, rect, centre, parts, coaster: {course, segments, id, style, length}, view}
 */
export function planOfCourse(gen, course, opts = {}) {
  const {track, city} = course, levelled = (x, z) => city && Math.hypot(x - city.centre[0], z - city.centre[1]) <= PLATEAU, // a district's ground is levelled to L (its plan draws that; the terrain does not know)
    topOf = (x, z) => levelled(x, z) ? city.L : columnTop(gen, x, z), under = (x, z, y) => levelled(x, z) ? city.L : groundUnder(gen, x, z, y);
  const ranges = segmentRanges(track.n), whole = rectOf(track, 0, track.n - 1), packed = packCourse(track, course.zones);
  let supports = null;
  const stations = stationZones(track.length);
  const supportsHere = () => supports ??= supportsFor(course.style, track, under, course.zones);
  const standing = new Map(); // a segment's standing structures (fit.js), looked up by the first column that draws it
  const stretch = new Map(); // a segment's own Track, made when a chunk first draws it
  const trackOf = (k, [a, b]) => { if (!stretch.has(k)) { const d = segmentData(packed, a, b); stretch.set(k, new Track({pts: d.pts, ups: d.ups, zones: [], id: `seg${k}`, flags: {bodyUp: bodyUp(course.style)}})); } return stretch.get(k); };
  const gates = opts.gates || atLeast(gen, ERA_SPIRAL) ? returnGatesOf(i => track.P[Math.min(i, track.n - 1)], track.h, track.length) : []; // the way back from the end station to the start (returns.js): new worlds only
  const hell = course.style === "hell" ? hellScene(gen, course, ranges, k => trackOf(k, ranges[k])) : null; // the Sky to Hell and Back coaster draws its own stops (hell_draw.js)
  const parts = ranges.map(([a, b], k) => {
    let top = -Infinity, rect = rectOf(track, a, b);
    for (let i = a; i <= b; i++) top = Math.max(top, track.P[i][1]);
    const mine = gates.filter(g => g.s >= a * track.h && g.s <= b * track.h);
    for (const g of mine) { const r = gateRect(g); rect = [Math.min(rect[0], r[0]), Math.min(rect[1], r[1]), Math.max(rect[2], r[2]), Math.max(rect[3], r[3])]; top = Math.max(top, g.origin[1] + RETURN_TOP - TOP_ROOM); }
    for (const e of hell?.extras ?? []) if (e.s >= a * track.h && e.s <= b * track.h) { rect = [Math.min(rect[0], e.rect[0]), Math.min(rect[1], e.rect[1]), Math.max(rect[2], e.rect[2]), Math.max(rect[3], e.rect[3])]; top = Math.max(top, e.top - TOP_ROOM); } // a stop beside the rails is part of the segment that holds it
    return {
      rect, top: Math.ceil(top) + TOP_ROOM,
      draw: bld => {
        for (const g of mine) drawReturnGate(bld, g); // before the rest: the stations' own deck and the bore are drawn over it where they meet
        if (hell) hell.drawSegment(bld, k); // its own stops, the bore, the seal of the bore in water and lava and the posts (hell_draw.js)
        const seal = bld.era >= ERA_COASTER_FIT && bld.standing ? sealBuildings(bld, track, a, b, standing.get(k) ?? standing.set(k, bld.standing(rectOf(track, a, b))).get(k)) : null; // where the bore meets a building, its wall closes round the tunnel: read before the carve, which removes a tower's roof in the bore
        if (!hell) carve(bld, trackOf(k, [a, b]), topOf);
        seal?.();
        if (hell) return;
        if (opts.hoops) drawHoops(bld, track, {...HOOPS_RUN, from: HOOPS_RUN.at * track.length}); // a forced request that asks for them (R276); natural coasters have none, so no world changes
        supportsHere().draw(bld);
        for (const [n, zone] of stations.entries()) if (zone.to >= a * track.h && zone.from <= b * track.h) drawStation(bld, track, zone, n === 0);
      },
    };
  });
  const p = track.P[0], T = track.T[0], sky = course.style === "sky" || course.style === "hell", yaw = Math.atan2(-T[0], -T[2]), back = sky ? VIEW_BACK.sky : VIEW_BACK.ground;
  const view = {x: p[0] - T[0] * back, y: sky ? Math.floor(p[1] - 0.25) : gen.surfaceY(Math.floor(p[0]), Math.floor(p[2])) + 2, z: p[2] - T[2] * back, yaw, pitch: 0.1}; // a sky course starts on an island: the deck is the ground
  const plan = {
    kind: "greatcoaster", rect: whole, centre: [Math.floor(p[0]), Math.floor(p[2])], parts, view,
    coaster: {course: packed, ranges, id: track.id, style: course.style, spiral: !!course.spiral, length: Math.round(track.length), gates},
    ...(hell ? {hell: hell.data} : {}),
  };
  if (hell) setSceneOf(plan, hell); // the vast/ kind that draws the rows under y 1 finds the scene by the plan (a card holds only plain data)
  return plan;
}

/** Query. Whether the ground at a start is dry, level and ordinary: a strip of the first station (and across it) varies at most FLAT_RANGE. */
function startFits(gen, x, z, heading) {
  const ys = [];
  for (let a = -3; a <= STATION + 3; a += 5) for (let w = -3; w <= 3; w += 3) {
    const sx = Math.round(x + Math.cos(heading) * a - Math.sin(heading) * w), sz = Math.round(z + Math.sin(heading) * a + Math.cos(heading) * w), p = gen.profile(sx, sz);
    if (p.biome === BIOME.BAY || p.canF > 0 || p.lm) return false;
    ys.push(gen.surfaceY(sx, sz));
  }
  return Math.min(...ys) >= SEA + 2 && Math.max(...ys) - Math.min(...ys) <= FLAT_RANGE;
}

/**
 * Query. Whether a course keeps clear of every standing structure of the blocker kinds (era 14 and later; older worlds keep their coasters): no sample's bore touches the footprint of a part
 * (coasters/fit.js collides), so no building is bored and no post is set in one. The parts near each 16-block tile of the course are looked up once.
 *
 * @param {object} gen @param {import("../rails/track.js").Track} track @param {Function} near - (kind, rect) => plans @param {() => string[]} fitKinds
 */
function keepsClear(gen, track, near, fitKinds) {
  if (!atLeast(gen, ERA_COASTER_FIT)) return true;
  const kinds = fitKinds().filter(kind => !CROSSABLE.has(kind)), reach = Math.ceil(boreReach(track)), tiles = new Map();
  const partsAt = (x, z) => {
    const tx = Math.floor(x / 16), tz = Math.floor(z / 16), key = `${tx},${tz}`;
    if (!tiles.has(key)) {
      const rect = [tx * 16 - reach, tz * 16 - reach, tx * 16 + 16 + reach, tz * 16 + 16 + reach];
      tiles.set(key, kinds.flatMap(kind => near(kind, rect)).flatMap(plan => (plan.parts?.length ? plan.parts.map(part => part.rect) : [plan.rect]).filter(r => r && rectsOverlap(r, rect)).map(r => ({r, corridor: plan.corridor}))));
    }
    return tiles.get(key).filter(e => !(e.corridor && inExemptStrip(e.corridor, x, z))).map(e => e.r); // a city's own corridor is no trespass (a district's plan lists its corridor)
  };
  return collides(track, partsAt).length === 0;
}

/**
 * Query. A coaster through a city (owner R234): the course runs along the city's corridor (structures/city.js coasterCorridor, the east-west street south of the middle), lifted over the
 * road, from a start before the district's levelled disc to a waypoint clear of it, then walks on as any ridge course. Null when no course fits (the ground at the start, the walk beyond, a loop in the street).
 *
 * @param {object} gen @param {object} city - the district's plan (centre, level, corridor) @param {1|-1} dir - 1 runs east along the corridor, -1 west
 * @param {{near: Function, fitKinds: Function, blocked: Function, box: number[], salt: number, u: number}} o - the planner's lookups, the cell's box, the random salt and a number in 0..1 for the walk's length
 */
export function cityCourse(gen, city, dir, {near, fitKinds, blocked, box, salt, u}) {
  const c = city.corridor, full = PLATEAU + BLEND, startX = Math.round(city.centre[0] - dir * (full + CITY_LEAD_STEPS * STEP)), endX = city.centre[0] + dir * (full + CITY_EXIT_STEPS * STEP + KEEP_CLEAR), z = c.z, heading = dir > 0 ? 0 : Math.PI; // the centre line itself (not a whole block)
  if (!startFits(gen, startX, Math.floor(z), heading) || blocked(startX, Math.floor(z)) > 0) return null;
  const lead = [];
  for (let x = startX + dir * STEP; dir * (x - endX) < 0; x += dir * STEP) lead.push([x, z]);
  lead.push([endX, z]);
  const [lo, hi] = STEPS.ridge, course = courseOf(gen, {x: startX, z, heading, style: "ridge", steps: lo + Math.floor(u * (hi - lo + 1)), box, blocked, salt, lead, city: {L: city.level, centre: city.centre, corridor: c}});
  return course && keepsClear(gen, course.track, near, fitKinds) ? course : null;
}

/**
 * Query. The coaster of a grid cell that runs through a city of the cell's reach, or null (era 14 and later): with a hashed chance of CITY_SHARE (own random stream) the cities near the box are tried in turn,
 * each eastward and westward, until a course through its corridor fits and stays near the box.
 */
function planCityCoaster(gen, ix, iz, near, blocked, box, fitKinds) {
  if (!atLeast(gen, ERA_COASTER_FIT)) return null;
  const rnd = rng(hash3(gen.seed, ix, iz, GRID.salt + CITY_SALT));
  if (rnd() >= CITY_SHARE) return null;
  for (const city of near("city", [box[0] - STRAY, box[1] - STRAY, box[2] + STRAY, box[3] + STRAY]).filter(plan => plan.corridor)) for (const dir of rnd() < 0.5 ? [1, -1] : [-1, 1]) for (let t = 0; t < CITY_TRIES; t++) {
    const course = cityCourse(gen, city, dir, {near, fitKinds, blocked, box, salt: hash3(ix, iz, dir + 2 * t, GRID.salt + CITY_SALT), u: rnd()});
    if (!course || !rides(gen, course)) continue;
    const r = rectOf(course.track, 0, course.track.n - 1);
    if (r[0] < box[0] - STRAY || r[1] < box[1] - STRAY || r[2] > box[2] + STRAY || r[3] > box[3] + STRAY) continue;
    return planOfCourse(gen, course);
  }
  return null;
}

/**
 * Query. The sky coaster of a grid cell, or null: with a hashed chance (own random stream, so the ground coasters of other cells stay where they were), a chain of floating
 * islands of the cell's box (the islands without a shrine) is picked from a random start and flown; the first course that ends on an island and stays near the box is the plan.
 *
 * @param {object} gen @param {number} ix @param {number} iz @param {Function} near - (kind, rect) => plans @param {(x: number, z: number) => number} blocked @param {number[]} box @param {() => string[]} fitKinds
 */
function planSkyCoaster(gen, ix, iz, near, blocked, box, fitKinds) {
  const rnd = rng(hash3(gen.seed, ix, iz, GRID.salt + SKY_SALT));
  if (rnd() >= SKY_SHARE) return null;
  const islands = gen.islandsIn?.([box[0] - STRAY, box[1] - STRAY, box[2] + STRAY, box[3] + STRAY]) ?? []; // a world without floating islands has no sky coasters
  const usable = islands.filter(i => i.R >= SKY.stationRadius && !near("shrine", [i.x - i.R - SHRINE_CLEAR, i.z - i.R - SHRINE_CLEAR, i.x + i.R + SHRINE_CLEAR, i.z + i.R + SHRINE_CLEAR]).length);
  if (usable.length < SKY.hops[0]) return null;
  for (let t = 0; t < triesFor(gen); t++) {
    const start = usable[Math.floor(rnd() * usable.length)], hops = SKY.hops[0] + Math.floor(rnd() * (SKY.hops[1] - SKY.hops[0] + 1)), chain = pickChain(usable, start, rnd, hops);
    if (chain.length < SKY.hops[0]) continue;
    const course = courseOf(gen, {x: Math.round(start.x), z: Math.round(start.z), style: "sky", box, blocked, salt: hash3(ix, iz, t, GRID.salt), chain, islands});
    if (!course || !keepsClear(gen, course.track, near, fitKinds) || !rides(gen, course)) continue;
    const r = rectOf(course.track, 0, course.track.n - 1);
    if (r[0] < box[0] - STRAY || r[1] < box[1] - STRAY || r[2] > box[2] + STRAY || r[3] > box[3] + STRAY) continue;
    return planOfCourse(gen, course);
  }
  return null;
}

/**
 * Query. The Sky to Hell and Back coaster of a grid cell, or null: only in a world of era ERA_HELL or later, with a hashed chance of its own (own random stream, so no other cell changes), a start that
 * is level, dry and clear of every structure (`blocked`), a tower's footprint that is level, and a course that fits the land and keeps clear of every standing building (fit.js: the part in the air and the part near the surface; the deep bore may pass under a town).
 *
 * @param {object} gen @param {number} ix @param {number} iz @param {Function} near - (kind, rect) => plans @param {(x: number, z: number) => number} blocked @param {number[]} box @param {() => string[]} fitKinds
 */
export function planHellCoaster(gen, ix, iz, near, blocked, box, fitKinds) {
  const rnd = rng(hash3(gen.seed, ix, iz, GRID.salt + HELL_SALT)), varied = atLeast(gen, ERA_VARIETY);
  if (rnd() >= (varied ? HELL_SHARE_VARIETY : HELL_SHARE)) return null;
  for (let t = 0; t < (varied ? triesFor(gen) : GRID.tries); t++) {
    const x = Math.round(box[0] + rnd() * (box[2] - box[0])), z = Math.round(box[1] + rnd() * (box[3] - box[1])), heading = rnd() * 2 * Math.PI;
    if (!startFits(gen, x, z, heading) || !towerFits(gen, x, z) || blocked(x, z) > 0) continue;
    const variant = varied ? rng(hash3(ix, iz, t, GRID.salt + DESIGN_SALT)) : undefined, accept = varied ? ridable : undefined; // a world of ERA_VARIETY: a design drawn from the seed and the cell, and only one the cart rides
    const course = courseOf(gen, {x, z, heading, style: "hell", box, blocked, salt: hash3(ix, iz, t, GRID.salt), spiral: atLeast(gen, ERA_SPIRAL), variant, accept});
    if (!course) continue;
    const r = rectOf(course.track, 0, course.track.n - 1);
    if (r[0] < box[0] - STRAY || r[1] < box[1] - STRAY || r[2] > box[2] + STRAY || r[3] > box[3] + STRAY) continue;
    if (!keepsClear(gen, surfaceOnly(course.track, (x, z) => gen.surfaceY(x, z)), near, fitKinds)) continue; // coasterfit's check (fit.js): no building is bored, no post stands in one
    return planOfCourse(gen, course);
  }
  return null;
}

/** Query. Whether the ground under a tower's footprint (the square round the start) is level within HELL_FLAT and dry. */
function towerFits(gen, x, z) {
  const ys = [];
  for (let dx = -TOWER_REACH; dx <= TOWER_REACH; dx += 5) for (let dz = -TOWER_REACH; dz <= TOWER_REACH; dz += 5) ys.push(gen.surfaceY(x + dx, z + dz));
  return Math.min(...ys) >= SEA + 2 && Math.max(...ys) - Math.min(...ys) <= HELL_FLAT;
}

/**
 * Pure function. The track of a course as the building check should see it: the samples in the ground deeper than SURFACE_BAND are moved far away, so only the part in the air (its posts stand on the
 * ground under it) and the part near the surface (its bore runs under a foundation) can collide. A bore deep under a town harms nothing.
 *
 * @param {{n: number, h: number, P: number[][], flags?: object}} track @param {(x: number, z: number) => number} surfaceY
 * @returns {{n: number, h: number, P: number[][], flags?: object}}
 * @example surfaceOnly({n: 2, h: 1, P: [[0, 50, 0], [1, -300, 0]], flags: {}}, () => 40).P[1][0] // 1e9 (the second sample is deep)
 */
export const surfaceOnly = (track, surfaceY) => ({...track, P: track.P.map(p => p[1] < surfaceY(Math.floor(p[0]), Math.floor(p[2])) - SURFACE_BAND ? [FAR, p[1], FAR] : p)});

/**
 * Query. The natural coaster plan of a grid cell, or null: a hashed chance, then tries of a start, a heading and a style until a course fits (the path
 * stays dry and clear of every blocker kind and within STRAY of the cell's box).
 *
 * @param {object} gen @param {number} ix @param {number} iz
 * @param {Function} near - (kind, rect) => plans @param {string[]} blockers - kinds the course steers clear of (cheap plans) @param {() => string[]} [fitKinds] - the kinds a finished course must not touch (era 14: every natural kind but those it may cross, fit.js)
 */
export function planNaturalCoaster(gen, ix, iz, near, blockers, fitKinds = () => blockers) {
  const rnd = rng(hash3(gen.seed, ix, iz, GRID.salt));
  if (rnd() >= GRID.chance) return null;
  const x0 = ix * GRID.cell + GRID.margin, z0 = iz * GRID.cell + GRID.margin, span = GRID.cell - 2 * GRID.margin, box = [x0, z0, x0 + span, z0 + span];
  const memo = new Map(), steer = atLeast(gen, ERA_COASTER_FIT) ? fitKinds().filter(kind => !CROSSABLE.has(kind)) : blockers; // era 14: the walk steers round every structure the finished course must not touch
  const blocked = (x, z) => { // 1 where a structure stands, LANDMARK_COST of that over a landmark mountain (a tunnel through one is fine), else 0

    const key = `${x >> 4},${z >> 4}`;
    if (!memo.has(key)) {
      const room = kind => kind === "town" ? TOWN_CLEAR : KEEP_CLEAR, rectFor = kind => [(x >> 4) * 16 - room(kind), (z >> 4) * 16 - room(kind), (x >> 4) * 16 + 16 + room(kind), (z >> 4) * 16 + 16 + room(kind)];
      memo.set(key, steer.some(kind => near(kind, rectFor(kind)).some(plan => standsIn(plan, rectFor(kind)))) ? 1 : gen.profile(x, z).lm ? LANDMARK_COST : 0);
    }
    return memo.get(key);
  };
  if (atLeast(gen, ERA_HELL)) { const hell = planHellCoaster(gen, ix, iz, near, blocked, box, fitKinds); if (hell) return hell; } // new worlds only (world/era.js)
  const sky = planSkyCoaster(gen, ix, iz, near, blocked, box, fitKinds);
  if (sky) return sky;
  const city = planCityCoaster(gen, ix, iz, near, blocked, box, fitKinds);
  if (city) return city;
  for (let t = 0; t < triesFor(gen); t++) {
    const x = Math.round(x0 + rnd() * span), z = Math.round(z0 + rnd() * span), heading = rnd() * 2 * Math.PI, base = rnd() < WILD_SHARE ? "wild" : "ridge", pick = rng(hash3(ix, iz, t, GRID.salt + STYLE_SALT))();
    const variant = base === "ridge" ? ridgeVariant(rng(hash3(ix, iz, t, GRID.salt + VARIANT_SALT))()) : base, first = pick < HYPER_SHARE ? "hyper" : pick < HYPER_SHARE + EXTREME_SHARE ? "extreme" : variant;
    const u = rnd(), salt = hash3(ix, iz, t, GRID.salt);
    if (!startFits(gen, x, z, heading) || blocked(x, z) > 0) continue;
    for (const style of first in VARIANT_SHARE ? [first, base] : [first]) { // a new style whose course cannot be flown or does not fit leaves the coaster that cell always had
      const [lo, hi] = STEPS[style], course = courseOf(gen, {x, z, heading, style, steps: lo + Math.floor(u * (hi - lo + 1)), box, blocked, salt});
      if (!course || !keepsClear(gen, course.track, near, fitKinds) || !rides(gen, course)) continue;
      const r = rectOf(course.track, 0, course.track.n - 1);
      if (r[0] < box[0] - STRAY || r[1] < box[1] - STRAY || r[2] > box[2] + STRAY || r[3] > box[3] + STRAY) continue;
      return planOfCourse(gen, course);
    }
  }
  return null;
}

/**
 * Query. A forced coaster at (x, z): `heading` (radians, atan2(dz, dx)), `style` ("ridge", "wild", "hyper", "extreme", "wooden", "inverted", "launch" or "sky") and `steps` come from the request or default; it keeps
 * to no box and clear of nothing (a demo or a test asks where it wants it). A "sky" one starts on the floating island nearest to (x, z) within `reach` (default 1500 blocks)
 * and goes on through up to `hops` islands (default the most a natural one has); null when there is no island chain.
 *
 * @param {object} gen @param {{x: number, z: number, heading?: number, style?: string, steps?: number, reach?: number, hops?: number}} req
 */
export function forcedCoaster(gen, req) {
  if (req.style === "sky") return forcedSkyCoaster(gen, req);
  if (req.city) return forcedCityCoaster(gen, req);
  if (req.style === "hell") { const course = (req.spiral ? spiralCourseOf : hellCourseOf)(gen, {x: req.x, z: req.z, heading: req.heading ?? 0}); return course ? planOfCourse(gen, course, {gates: true}) : null; } // the Sky to Hell and Back coaster: no steps, no box (hell.js)
  const style = req.style ?? "ridge", steps = req.steps ?? STEPS[style][0];
  const course = courseOf(gen, {x: req.x, z: req.z, heading: req.heading ?? 0, style, steps, box: [req.x - steps * STEP, req.z - steps * STEP, req.x + steps * STEP, req.z + steps * STEP], blocked: () => 0, salt: hash3(req.x, req.z, 1, GRID.salt)});
  return course ? planOfCourse(gen, course, {hoops: req.hoops, gates: true}) : null;
}

/**
 * Query. A forced coaster through a city (`{kind: "greatcoaster", city: [x, z], dir?, u?, try?}`: the district a forced request {kind: "city", x, z} draws, 1 east or -1 west along its corridor; u in 0..1 sets the length of the walk after it, try is another random stream for the same ask).
 * Null when the course does not fit. A demo or a test asks for it; it keeps clear of nothing but the district.
 */
function forcedCityCoaster(gen, req) {
  const [x, z] = req.city, city = planCity(gen, {x, z, L: Math.max(SEA + 1, gen.surfaceY(x, z)), store: false}), reach = 600;
  const course = cityCourse(gen, city, req.dir ?? 1, {near: kind => kind === "city" ? [city] : [], fitKinds: () => ["city"], blocked: () => 0, box: [x - reach, z - reach, x + reach, z + reach], salt: hash3(x, z, req.dir ?? 1, GRID.salt + CITY_SALT + (req.try ?? 0)), u: req.u ?? 0.5});
  return course ? planOfCourse(gen, course, {gates: true}) : null;
}

/** Query. A forced sky coaster: the chain starts on the island nearest to the request (see forcedCoaster). */
function forcedSkyCoaster(gen, req) {
  const reach = req.reach ?? FORCED_REACH, islands = gen.islandsIn([req.x - reach, req.z - reach, req.x + reach, req.z + reach]);
  const start = islands.reduce((best, i) => !best || Math.hypot(i.x - req.x, i.z - req.z) < Math.hypot(best.x - req.x, best.z - req.z) ? i : best, null);
  if (!start) return null;
  const rnd = rng(hash3(gen.seed, req.x, req.z, GRID.salt + SKY_SALT));
  for (let t = 0; t < GRID.tries; t++) { // a chain the pilot cannot fly, or one that ends off an island, is tried again with another pick
    const chain = pickChain(islands, start, rnd, req.hops ?? SKY.hops[1]);
    if (chain.length < 2) return null;
    const course = courseOf(gen, {x: Math.round(start.x), z: Math.round(start.z), style: "sky", box: null, blocked: () => 0, salt: hash3(req.x, req.z, t, GRID.salt), chain, islands});
    if (course) return planOfCourse(gen, course, {gates: true});
  }
  return null;
}

/** Query. The natural kind of the coasters, for structures/kinds.js. @param {string[]} blockers - kinds the course steers clear of @param {() => string[]} fitKinds - the names of all natural kinds (a function: the list is not built yet when this is called) */
export const coasterKinds = (blockers, fitKinds) => [{name: "greatcoaster", cell: GRID.cell, tall: true, plan: (gen, ix, iz, near) => planNaturalCoaster(gen, ix, iz, near, blockers, fitKinds)}];
