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
import {SPAWN_SEARCH} from "../spawn.js";
import {ID} from "../blocks.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {Track} from "../rails/track.js";
import {rectsOverlap, growRect} from "../structures/kit.js";
import {STEP, STATION, LEVEL_STEPS, STYLES, BRAKE, routeWaypoints, profileOf, fly, chainZones, varyStyle} from "./course.js";
import {SKY, pickChain, skyCourse, flyPath, varySky} from "./sky.js";
import {carve, drawStation, stationZones, postsOf, roofOver} from "./tunnels.js";
import {drawHoops} from "./glow.js";
import {CROSSABLE, collides, boreReach, sealBuildings, inExemptStrip} from "./fit.js";
import {PLATEAU, BLEND, planCity} from "../structures/city.js";
import {atLeast, ERA_COASTER_FIT, ERA_HELL, ERA_SPIRAL, ERA_VARIETY, ERA_UNDERWORLD} from "../world/era.js";
import {supportsFor} from "./supports.js";
import {bodyUp} from "./body.js";
import {hellCourseOf, HELL} from "./hell.js";
import {spiralCourseOf, DESIGN_RANGES} from "./spiral.js";
import {rideCheck, HELL_CLEAR} from "./ridecheck.js"; // a cycle with this file (ridecheck.js uses segmentData): both only call each other's functions after loading
import {hellScene, setSceneOf} from "./hell_draw.js";
import {returnGatesOf, drawReturnGate, gateRect, RETURN_TOP, RETURN_SIDE, PAD_HALF} from "./returns.js";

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
/** Where the deep samples of `surfaceOnly` go: nowhere (NaN). A far point was tried first (1e9) and it was a bug: structures are everywhere, a village stood at 1e9, so every course with a deep sample hit it. */
const DEEP = NaN;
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
export function courseOf(gen, {x, z, heading, style, steps, box, blocked, salt, chain, islands, lead, city, spiral, variant, accept, designs, fits, early, only}) {
  if (style === "hell") return spiral ? spiralCourseOf(gen, {x, z, heading, variant, accept, designs, fits, early, only}) : hellCourseOf(gen, {x, z, heading}); // spiral: the Spiral Hell Coaster (spiral.js), new worlds only // the Sky to Hell and Back coaster flies its own legs (hell.js)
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
export function rectOf(track, a, b) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = a; i <= b; i++) { const p = track.P[i]; x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[2]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[2]); }
  return [Math.floor(x0 - REACH), Math.floor(z0 - REACH), Math.ceil(x1 + REACH), Math.ceil(z1 + REACH)];
}

/** The hoops of a coaster that has them (glow.js drawHoops; `{hoops: true}` in a forced request): where along the course (a share of its length), how many rings, the blocks between them, their radius, and the blocks the colour runs through. */
export const HOOPS_RUN = {at: 0.35, count: 16, gap: 10, radius: 4, blocks: [ID.moonlamp, ID.lumen, ID.cap_glow]};

/**
 * Query. The plan of a course: its segments as parts that draw their own stretch, the Places view at the start station, and the run time data.
 *
 * @param {object} gen @param {ReturnType<typeof courseOf>} course @param {{hoops?: boolean, gates?: boolean, claim?: number[][]}} [opts] - hoops: a run of glowing rings along the course (a forced request asks for them); gates: the return gates (returns.js), also in a world older than ERA_SPIRAL (a forced coaster, a demo); claim: the rectangles the plan claims (structures/claims.js), when not every part (the Underworld course claims its surface part)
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
    ...(opts.claim ? {claim: opts.claim} : {}),
  };
  if (hell) setSceneOf(plan, hell); // the vast/ kind that draws the rows under y 1 finds the scene by the plan (a card holds only plain data)
  return plan;
}

/** Query. Whether the ground at a start is dry, level and ordinary: a strip of the first station (and across it) varies at most FLAT_RANGE. */
export function startFits(gen, x, z, heading) {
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
export function keepsClear(gen, track, near, fitKinds) {
  if (!atLeast(gen, ERA_COASTER_FIT)) return true;
  const kinds = fitKinds().filter(kind => !CROSSABLE.has(kind)), reach = Math.ceil(boreReach(track)), tiles = new Map();
  const partsAt = (x, z) => {
    if (Number.isNaN(x)) return []; // a sample surfaceOnly took out (deep in the ground): no structure to hit
    const tx = Math.floor(x / 16), tz = Math.floor(z / 16), key = `${tx},${tz}`;
    if (!tiles.has(key)) {
      const rect = [tx * 16 - reach, tz * 16 - reach, tx * 16 + 16 + reach, tz * 16 + 16 + reach];
      tiles.set(key, kinds.flatMap(kind => near(kind, rect)).flatMap(plan => (plan.parts?.length ? plan.parts.map(part => part.rect) : [plan.rect]).filter(r => r && rectsOverlap(r, rect)).map(r => ({r, corridor: plan.corridor}))));
    }
    return tiles.get(key).filter(e => !(e.corridor && inExemptStrip(e.corridor, x, z))).map(e => e.r); // a city's own corridor is no trespass (a district's plan lists its corridor)
  };
  return collides(track, partsAt).length === 0;
}

/** How tall a standing structure of a kind is over its ground (blocks), used only when its plan or part carries no `top` (surveyed on seed 1: only shrine, library and testlab plans carry one; no kind publishes a depth or a floor). Every number here is INVENTED, not approved by the owner. */
export const STANDING_HEIGHT = {village: 45, town: 80, city: 250, tower: 70, library: 50, bridge: 40, ruin: 30, farm: 6, camp: 12, homestead: 20, pier: 12, shrine: 25, keep: 70, bandit_camp: 15, army_camp: 15, pirate_cove: 30, gun_shop: 20, police_station: 25, testlab: 30, wonder: 60, works: 40, gate_ruin: 30, secret: 15, vignette: 15, story: 15, wizard: 30, portal_shrine: 30, dragon_crag: 60, beacon: 60, stormwork: 30, dinoland: 40, safari: 15, giantland: 80, luckymile: 40, airport: 30, checkpoint: 12, kyoto: 100, tokyo: 250, themepark: 60, funfair: 50};
/** The kinds whose plans cost seconds over a zone (measured, cold, seed 1 cell 0,0: gate_ruin 17 s, themepark 16 s, pier 10 s, funfair 7 s, library 5 s, bandit_camp 4 s; most hold no plan there). A candidate is checked against them last, only when it passed every other check, so a failing candidate never pays for their plans. */
export const COSTLY_KINDS = ["gate_ruin", "themepark", "funfair", "pier", "library", "bandit_camp"];
/** The kinds an Underworld design keeps its tube and posts clear of: all of STANDING_HEIGHT. */
export const STANDING_KINDS = Object.keys(STANDING_HEIGHT);
const QUICK_KINDS = STANDING_KINDS.filter(kind => !COSTLY_KINDS.includes(kind));
/** The height for a kind not in the table. INVENTED, not approved by the owner. */
const STANDING_HEIGHT_OTHER = 40;
/** Blocks added on every side of a structure's footprint and over its top before the track's tube or a post may touch it. INVENTED, not approved by the owner. */
const STANDING_MARGIN = 2;
/** How far under the rails the clearance tube reaches (the cart's body and the ties). INVENTED, not approved by the owner. */
const TUBE_BELOW = 3;

/**
 * Query. The 3D check of a coaster against standing structures (the ruling: a track high over a farm or a ruin is fine; its tube or a post cutting the volume is not). Per 16-block tile the plans
 * of `kinds` are looked up once (plan-view cull). A structure's volume is its footprint grown by STANDING_MARGIN, from the lowest ground of the footprint minus the margin up to its `top` (parts of tall kinds)
 * or its highest ground plus STANDING_HEIGHT plus the margin. The tube of a sample is the bore reach round it, from TUBE_BELOW under the rails to roofOver over them; a post is a column [x, z, bottom..top] (tunnels.js postsOf).
 * Underground rooms (mines, vaults, lattices) are NOT tested: plans hold no depth for them, and testing the deep samples against their footprints rejected nearly every candidate (measured, seed 1 and 2: 3 of 4 cells found no course).
 *
 * Query. (untested apart from the audits in tests/underworld.mjs)
 * @param {object} gen @param {import("../rails/track.js").Track} track - the whole course @param {Function} near - (kind, rect) => plans @param {string[]} kinds @param {Map} [tiles] - the plans per tile, shared between calls of one design (the volumes depend on the land, not on the track) @param {boolean} [first] - stop at the first conflict (a yes-or-no check)
 * @returns {{conflicts: {kind: string, what: "tube"|"post"}[], over: string[]}} the conflicts (empty = clear) and the kinds the track passes over (its tube stays above the volume)
 * @example clearanceIn3d(gen, trackAt60BlocksOverAFarm, near, ["farm"]) // {conflicts: [], over: ["farm"]} (the farm is 6 blocks tall: the tube passes over it)
 * @example clearanceIn3d(gen, trackThroughAVillage, near, ["village"]).conflicts[0] // {kind: "village", what: "tube"} (untested: needs a world, covered by tests/underworld.mjs and the 20-seed audit)
 */
export function clearanceIn3d(gen, track, near, kinds, tiles = new Map(), first = false) {
  const reach = Math.ceil(boreReach(track)), roof = roofOver(track), seen = new Set(), over = new Set(), conflicts = [];
  const volume = (kind, part, rect, plan) => {
    const g = [[rect[0], rect[1]], [rect[2], rect[1]], [rect[0], rect[3]], [rect[2], rect[3]], [(rect[0] + rect[2]) >> 1, (rect[1] + rect[3]) >> 1]].map(([x, z]) => gen.surfaceY(x, z));
    return {kind, rect: [rect[0] - STANDING_MARGIN, rect[1] - STANDING_MARGIN, rect[2] + 1 + STANDING_MARGIN, rect[3] + 1 + STANDING_MARGIN], low: Math.min(...g) - STANDING_MARGIN, high: part.top || plan.top || Math.max(...g) + (STANDING_HEIGHT[kind] ?? STANDING_HEIGHT_OTHER) + STANDING_MARGIN};
  };
  const volumesAt = (x, z) => {
    const tx = Math.floor(x / 16), tz = Math.floor(z / 16), key = `${tx},${tz}`;
    if (!tiles.has(key)) {
      const area = [tx * 16 - reach, tz * 16 - reach, tx * 16 + 16 + reach, tz * 16 + 16 + reach];
      tiles.set(key, kinds.flatMap(kind => near(kind, area).flatMap(plan => (plan.parts?.length ? plan.parts : [plan]).filter(p => p.rect && rectsOverlap(p.rect, area)).map(p => ({p, kind, plan})))).map(({p, kind, plan}) => ({...volume(kind, p, p.rect, plan), corridor: plan.corridor})));
    }
    return tiles.get(key);
  };
  for (let i = 0; i < track.n; i += Math.max(1, Math.round(2 / track.h))) {
    if (first && conflicts.length) return {conflicts, over: []};
    const [x, y, z] = track.P[i];
    if (y < gen.surfaceY(Math.floor(x), Math.floor(z)) - SURFACE_BAND) continue; // in the ground: no standing structure is there (rooms under the ground are not tested, see above)
    for (const v of volumesAt(x, z)) {
      if (v.corridor && inExemptStrip(v.corridor, x, z)) continue;
      if (x + reach < v.rect[0] || x - reach > v.rect[2] || z + reach < v.rect[1] || z - reach > v.rect[3]) continue;
      if (y + roof >= v.low && y - TUBE_BELOW <= v.high) conflicts.push({kind: v.kind, what: "tube"}); else seen.add(v.kind);
    }
  }
  if (first && conflicts.length) return {conflicts, over: []};
  for (const [x, z, top, bottom] of postsOf(track, (px, pz) => gen.surfaceY(px, pz))) {
    for (const v of volumesAt(x, z)) if (x >= v.rect[0] && x <= v.rect[2] && z >= v.rect[1] && z <= v.rect[3] && top >= v.low && bottom <= v.high) conflicts.push({kind: v.kind, what: "post"});
  }
  for (const k of seen) over.add(k);
  return {conflicts, over: [...over]};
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

/** The version of the designer: bump it with every change that makes a recipe (x, z, k, design) fly another course (UNDERWORLD numbers, the search, spiral.js designOf/flySpiral, the ranking of designs), so a recipe a page saved (world/designstore.js) is never replayed by a designer that would fly it differently. */
export const DESIGN_VERSION = 1;

/**
 * The Underworld grid (a world of ERA_UNDERWORLD): its own natural kind "underworld", one coaster to a cell of 8192 blocks (four coaster cells; not approved by the owner).
 * RESERVE FIRST, DESIGN LATER. Each cell holds a ZONE (a square of `zone` blocks) and, inside it, a STATION SQUARE of `station` blocks. Where they lie is a pure function of the seed and the cell (underworldZone: no terrain, no flight), and that is all the world has
 * to know at its start. The station square is the ground the tower, the two stations and the return gates of the course will stand on, so every other kind gives way to the station square as a plain known rectangle (structures/claims.js CLAIM_RANK_FIRST), which keeps their "blocked"
 * test the cheap one. The whole course (surface and rock) will lie inside the zone, so no chunk column whose rectangle misses the zone ever asks for the cell's plan (structures.js cellsAround, vast/index.js sitesOfColumn read `kind.zoneAt` first). The COURSE is designed later, only when a
 * chunk column touching the zone is generated or Places asks (planUnderworldCoaster): a Spiral Hell Coaster from the first tower site in the station square and heading that fits the land, whose tube and posts keep clear of the standing volume (3D, clearanceIn3d: a track high over a farm is fine) of every structure of STANDING_KINDS the other kinds planned there (the
 * kinds ask only for the station square, never for the course, so the course is a function of the seed, the terrain and those plans, and every asker gets the same one, whoever asks first) and that the cart rides. What lies in the rock claims nothing and is not tested (no depth data).
 * A zone whose search finds no course stays empty ground and is no Places row.
 * `step`: blocks between two tower sites the search tries (two tower reaches: the station square holds about 190 sites, and a flat dry patch is not common). `headings`: the directions tried at a site. `salt`: the hash salt of its random streams.
 * `zone`: the side of the zone, blocks. The whole course must lie inside, and the designs are up to 2700 blocks across (measured over 25 designs), so a design that does not fit is skipped and the search takes another.
 * `station`: the side of the station square, blocks (see STATION_REACH for what stands in it). `lead`: blocks between the zone's edge on the sides toward the origin and the station square: the course is designed when a column touches the zone, so the player is about `lead` blocks from the tower then.
 * `scatter`: the most blocks a seeded push moves a zone from the corner of its cell nearest the world origin, on each axis. `keep`: blocks round the origin that no zone enters (the settlement the player starts beside stands there: measured, in 20 of 20 seeds the nearest settlement part is
 * within 170 blocks of the origin and the spawn search goes out to SPAWN_SEARCH), and the first chunks of a world are generated there, so no design starts at the world's start. None of these numbers is approved by the owner.
 * `budget`: the most candidate courses that pass the quick 3D check and are then ride-checked (about 0.2 s of CPU each, measured) a cell tries before it stays empty ground. Technical reason: the design runs in the page's design worker (planner.js PlanScout designs: the cells the player can reach are designed ahead; the chunk workers replay the recipe, replayUnderworldCoaster), so the budget bounds how long a cell takes and how far ahead the player must be; the flights (0.3 s a candidate) and the one-time planning of the places along the course (20 to 25 s) come on top (measured: a cell that spends the budget costs 70 s of CPU median, 212 s at most); a count and not a clock, so every machine gives the same answer. INVENTED, not approved by the owner.
 */
export const UNDERWORLD = {budget: 100, cell: 4 * GRID.cell, step: 2 * TOWER_REACH, headings: 8, salt: GRID.salt + 73, zone: 3000, station: 400, lead: 700, scatter: 500, keep: SPAWN_SEARCH + 200};

/**
 * Pure function. The zone and the station square of the Underworld cell (ix, iz): the zone is a square of `zone` blocks at the corner of the cell nearest the world origin, moved inward on each axis, on one axis (chosen by `pick`) by `keep` plus 0 to `scatter`
 * blocks, on the other by 0 to `scatter`; the station square (`station` blocks) lies `lead` blocks inside the zone's corner that is nearest the origin. So the zone of a cell beside the origin lies outside the square of half-side `keep` round the origin, and its place differs by seed.
 *
 * @param {number} ix @param {number} iz - the cell @param {{cell: number, zone: number, station: number, lead: number, keep: number, scatter: number}} o @param {number[]} f - [fKeep, fOther, pick], each 0..1 (seeded)
 * @returns {{rect: number[], square: number[]}} rect: the zone [x0, z0, x1, z1]; square: the station square
 * @example underworldZone(0, 0, {cell: 8192, zone: 3000, station: 400, lead: 300, keep: 600, scatter: 500}, [0, 0, 0]) // {rect: [600, 0, 3599, 2999], square: [900, 300, 1299, 699]} (the keep on the x axis)
 * @example underworldZone(0, 0, {cell: 8192, zone: 3000, station: 400, lead: 300, keep: 600, scatter: 500}, [1, 1, 1]).rect // [500, 1100, 3499, 4099] (the keep on the z axis)
 * @example underworldZone(-1, -1, {cell: 8192, zone: 3000, station: 400, lead: 300, keep: 600, scatter: 500}, [0, 0, 0]) // {rect: [-3600, -3000, -601, -1], square: [-1300, -700, -901, -301]} (the cell west and north: inward is negative)
 */
export function underworldZone(ix, iz, {cell, zone, station, lead, keep, scatter}, [fKeep, fOther, pick]) {
  const keepOff = Math.round(keep + fKeep * scatter), otherOff = Math.round(fOther * scatter), [ox, oz] = pick < 0.5 ? [keepOff, otherOff] : [otherOff, keepOff];
  const axis = (i, off) => { const lo = i >= 0 ? i * cell + off : (i + 1) * cell - off - zone; return [[lo, lo + zone - 1], i >= 0 ? [lo + lead, lo + lead + station - 1] : [lo + zone - lead - station, lo + zone - 1 - lead]]; };
  const [[xa, xb], [xc, xd]] = axis(ix, ox), [[za, zb], [zc, zd]] = axis(iz, oz);
  return {rect: [xa, za, xb, zb], square: [xc, zc, xd, zd]};
}

/**
 * Pure function. The sites [[x, z], ...] of a square lattice of `step` blocks through `middle` that lie in a rectangle, the nearest to the middle first.
 *
 * @param {number[]} middle - [x, z] @param {number[]} rect - [x0, z0, x1, z1] @param {number} step
 * @example sitesByDistance([0, 0], [-10, -10, 10, 10], 10).slice(0, 3) // [[0, 0], [-10, 0], [0, -10]] (the middle, then the neighbours)
 * @example sitesByDistance([0, 0], [-10, -10, 10, 10], 10).length // 9
 */
export function sitesByDistance([mx, mz], [x0, z0, x1, z1], step) {
  const sites = [];
  for (let x = mx - Math.floor((mx - x0) / step) * step; x <= x1; x += step) for (let z = mz - Math.floor((mz - z0) / step) * step; z <= z1; z += step) sites.push([x, z]);
  return sites.sort((a, b) => Math.hypot(a[0] - mx, a[1] - mz) - Math.hypot(b[0] - mx, b[1] - mz));
}

/** The zones of each generator (underworldZoneAt), cell key to {rect, square, claim} or null. */
const zoneMemo = new WeakMap();

/**
 * Query (memoized per generator and cell; a pure function of the seed, no terrain read). The zone of an Underworld cell: {rect, square, claim: [square]} (underworldZone), or null before ERA_UNDERWORLD (older worlds keep their ground).
 * `claim` is the station square, what every other kind gives way to; the same object each time (footprintOf memoizes by it). It exists whether or not a course can be designed in the zone (then it stays empty ground).
 *
 * @param {object} gen - needs seed and era @param {number} ix @param {number} iz
 * @returns {{rect: number[], square: number[], claim: number[][]}|null}
 */
export function underworldZoneAt(gen, ix, iz) {
  if (!atLeast(gen, ERA_UNDERWORLD)) return null;
  const memo = zoneMemo.get(gen) ?? zoneMemo.set(gen, new Map()).get(gen), key = `${ix},${iz}`;
  if (!memo.has(key)) {
    const r = rng(hash3(gen.seed, ix, iz, UNDERWORLD.salt + 2)), {rect, square} = underworldZone(ix, iz, UNDERWORLD, [r(), r(), r()]);
    memo.set(key, {rect, square, claim: [square]});
  }
  return memo.get(key);
}

/** Pure function. Whether rectangle `inner` lies wholly inside `outer`. @example within([1, 1, 5, 5], [0, 0, 9, 9]) // true @example within([1, 1, 10, 5], [0, 0, 9, 9]) // false */
export const within = (inner, outer) => inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3];

/** Pure function. A rectangle [x0, z0, x1, z1] moved in by `by` blocks on every side. @example shrink([0, 0, 99, 49], 10) // [10, 10, 89, 39] */
export const shrink = (r, by) => [r[0] + by, r[1] + by, r[2] - by, r[3] - by];

/** Pure function. The bounding rectangle [x0, z0, x1, z1] of the points [x, y, z], grown by REACH (as rectOf does for a track). @example boundsOf([[0, 9, 0], [10, 9, 4]]) // [-5, -5, 15, 9] */
export const boundsOf = pts => {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; // a loop: a course has tens of thousands of points, too many to spread into Math.min
  for (const [x, , z] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  return [Math.floor(x0 - REACH), Math.floor(z0 - REACH), Math.ceil(x1 + REACH), Math.ceil(z1 + REACH)];
};

/**
 * Pure function. `count` headings (radians) round the circle, the first one `toward` and then alternately to either side of it, so the ones that point inward come first.
 *
 * @param {number} toward - radians @param {number} count
 * @example headingsToward(0, 4).map(h => Math.round(h * 180 / Math.PI)) // [0, 90, -90, 180]
 */
export const headingsToward = (toward, count) => Array.from({length: count}, (_, k) => toward + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2 * Math.PI / count);

/** Blocks round a tower site that the station square must hold, so the ground the start of the course stands on is claimed: the tower (TOWER_REACH), the station, the straight that leaves it, the return gate beside the deck and its pad, and two blocks of room. The END station is not here: it lies up to 280 blocks from the tower (measured over 17 designs, agents/.scratchpad/coaster5/sweep2.mjs), so the design keeps it clear of the settlements as it does the rest of the surface part. */
export const STATION_REACH = TOWER_REACH + STATION + HELL.leave + RETURN_SIDE + PAD_HALF + 2;


/**
 * Query. STAGE TWO, the design: the Underworld coaster of a cell as a plan, or null (never before ERA_UNDERWORLD). Looks for a tower site on the lattice of `step` blocks inside the station square, the ones nearest a seeded corner of it first, at each of `headings`
 * directions, the ones toward the middle of the zone first; the first course (spiral.js: the designs drawn from the seed and the site) whose whole lies inside the zone, that fits the land, that the cart rides (ridecheck.js) and whose surface part keeps clear of every standing structure
 * of the other kinds (clearanceIn3d: `near` asks their plans, which ask the claims, that is the station square, never the course) is the plan, and it claims the station square. Costs seconds (flights, ride checks, the plans of the zone): the generator calls it only for a chunk column or a Places search that touches the zone.
 *
 * @param {object} gen @param {number} ix @param {number} iz @param {(kind: string, rect: number[]) => object[]} near - the plans of a kind that overlap a rectangle
 */
export function planUnderworldCoaster(gen, ix, iz, near) {
  const zone = underworldZoneAt(gen, ix, iz), root = rootOf(gen), table = designTables.get(root), key = `${ix},${iz}`;
  if (!zone) return null;
  if (table?.has(key)) return replayUnderworldCoaster(gen, ix, iz, table.get(key)); // designed ahead (the planner's design worker handed the recipe over): no search
  if (!table) return designUnderworldCoaster(gen, ix, iz, near);
  if (neverDesigns.has(root)) {
    neverDesigns.get(root)?.(ix, iz); // the planner's design worker is asked for the cell now: the next frame that asks finds it designed (about a design's time later)
    throw new Error(`underworld: the cell ${key} is not designed yet, and this generator (the page's thread) never designs; asked from ${callerOf(new Error().stack)}. The design worker has been asked for it: it answers in about a design's time, and the same question works then`);
  }
  const t0 = performance.now(), plan = designUnderworldCoaster(gen, ix, iz, near); // a worker that holds a table was asked for a cell the page did not design ahead: it designs here, and says so (designedHere)
  designedHere.ms += performance.now() - t0; designedHere.cells.push(key);
  return plan;
}

/**
 * Pure function. The generator at the end of a prototype chain. A wrapper made with Object.create(terrain) (tardis/sites.js withInteriors, which createTerrain applies to every world)
 * is a different object from the `terrain` its own closures use (the vast sites, the structure plans of a column), so the design table is kept on the root: the wrapper and
 * the inside then share it.
 *
 * @param {object} gen
 * @example const inner = {}; rootOf(Object.create(inner)) === inner // true
 * @example rootOf({}) // the same object
 */
export const rootOf = gen => { let g = gen; for (let p = Object.getPrototypeOf(g); p && p !== Object.prototype; p = Object.getPrototypeOf(g)) g = p; return g; };

/** The recipes of the courses designed ahead, per generator: cell key "ix,iz" to a recipe or null (the cell stays empty ground). Set by setUnderworldDesigns. */
const designTables = new WeakMap();

/** What a worker that holds a design table designed itself because the table lacked the cell: {ms, cells}. Zero in a world that designs ahead well; the page adds it up (world.js stats). */
export const designedHere = {ms: 0, cells: []};

/**
 * Command (resets the counter). What this thread designed itself since the last call, for the reply of a worker job: {ms, cells}, or null when nothing.
 *
 * @example takeDesignedHere() // null (a thread that never designed in place)
 */
export function takeDesignedHere() {
  if (!designedHere.cells.length) return null;
  const taken = {ms: Math.round(designedHere.ms), cells: designedHere.cells.splice(0)};
  designedHere.ms = 0;
  return taken;
}

/** The generators that must never design a course (the page's: a design takes seconds and would freeze the frame). A cell missing from their table is an error, not a search. */
const neverDesigns = new WeakMap(); // generator -> the function called with (ix, iz) for a cell it was asked for and lacks

/**
 * Pure function. The first line of a stack that is not in this file or planAt's memo: who asked.
 *
 * @param {string} stack - an Error's stack
 * @returns {string} e.g. "siteAt (vast/index.js:120:20)"
 * @example callerOf("Error\n    at planUnderworldCoaster (coasters/plan.js:1:1)\n    at planAt (structures.js:113:5)\n    at siteAt (vast/index.js:120:20)") // "siteAt (vast/index.js:120:20)"
 */
export function callerOf(stack) {
  const lines = stack.split("\n").slice(1).map(l => l.trim().replace(/^at /, ""));
  return lines.find(l => !/coasters\/plan\.js|\bplanAt\b|structures\.js|structures\/kinds\.js|callerOf/.test(l)) ?? "an unknown caller";
}

/**
 * Command (gives the generator an empty table and marks it). From now on the generator replays the courses of its table and throws for a cell the table lacks,
 * where without this call it would design the cell itself (planUnderworldCoaster). For the generator of the page's thread, which asks the planner's design worker instead.
 *
 * @param {object} gen
 * @param {(ix: number, iz: number) => void} [ask] - called for each cell asked and missing, to have the design worker design it
 * @example neverDesignHere(gen); planAt(gen, "underworld", 0, 0) // throws "underworld: the cell 0,0 is not designed yet ..." unless a recipe for "0,0" was set
 */
export function neverDesignHere(gen, ask) {
  const root = rootOf(gen);
  neverDesigns.set(root, ask);
  if (!designTables.has(root)) designTables.set(root, new Map());
}

/**
 * Command (adds to the generator's table; a generator with a table never searches, it replays). Hands a generator the recipes of finished designs.
 *
 * @param {object} gen @param {{[cell: string]: {x: number, z: number, k: number, design: number}|null}} designs - cell key "ix,iz" to its recipe (plan.recipe of the designing thread), or null for a cell that stays empty
 * @example setUnderworldDesigns(gen, {"0,0": null}) // planAt(gen, "underworld", 0, 0) is then null without a search
 */
export function setUnderworldDesigns(gen, designs) {
  const root = rootOf(gen), table = designTables.get(root) ?? designTables.set(root, new Map()).get(root);
  for (const [key, recipe] of Object.entries(designs)) table.set(key, recipe);
}

/**
 * Pure function (of the seed, the cell and the site; no terrain read). The arguments of courseOf for the course the Underworld cell (ix, iz) flies from the tower site (x, z) at the k-th heading: the one place both the search and the replay take them from.
 *
 * @param {object} gen - needs seed @param {{rect: number[]}} zone @param {number} ix @param {number} iz @param {number} x @param {number} z @param {number} k - index in headingsToward
 */
function underworldCourseArgs(gen, zone, ix, iz, x, z, k) {
  const {rect} = zone, middle = [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2], whole = pts => within(boundsOf(pts), rect);
  const heading = headingsToward(Math.atan2(middle[1] - z, middle[0] - x), UNDERWORLD.headings)[k];
  return {x, z, heading, style: "hell", salt: hash3(ix, iz, k, GRID.salt), spiral: true, variant: rng(hash3(gen.seed, x, z, UNDERWORLD.salt + 1 + k)), fits: whole, early: whole};
}

/**
 * Query. The plan of a designed Underworld course made again from its recipe: the same flight (spiral.js `only`), with no search, no ride check, no clearance check and no ranking of the places along it (the seconds a design costs), so a chunk worker has the plan in a fraction of a second.
 * Equal to the designed plan (same rects, same parts) because the flight is a function of the seed, the site, the heading and the design; tests/underworld_ahead.mjs.
 *
 * @param {object} gen @param {number} ix @param {number} iz @param {{x: number, z: number, k: number, design: number}|null} recipe - plan.recipe; null: the cell stays empty
 * @returns {object|null}
 */
export function replayUnderworldCoaster(gen, ix, iz, recipe) {
  if (!recipe) return null;
  const zone = underworldZoneAt(gen, ix, iz), course = courseOf(gen, {...underworldCourseArgs(gen, zone, ix, iz, recipe.x, recipe.z, recipe.k), only: recipe.design});
  if (!course) throw new Error(`replayUnderworldCoaster: the recipe of cell ${ix},${iz} no longer flies (${JSON.stringify(recipe)})`);
  const plan = planOfCourse(gen, course, {claim: zone.claim});
  plan.recipe = recipe;
  return plan;
}

/** Query. The design itself (the search of the doc comment of planUnderworldCoaster), always from nothing. A plan carries its `recipe`. */
function designUnderworldCoaster(gen, ix, iz, near) {
  const zone = underworldZoneAt(gen, ix, iz);
  const {square} = zone, pick = rng(hash3(gen.seed, ix, iz, UNDERWORLD.salt + 3)), corner = [pick() < 0.5 ? square[0] : square[2], pick() < 0.5 ? square[1] : square[3]];
  let tried = 0;
  const quickTiles = new Map(), costlyTiles = new Map();
  const clearOf = (course, kinds, tiles) => clearanceIn3d(gen, course.track, near, kinds, tiles, true).conflicts.length === 0;
  // cheapest check first, the ride check (about 0.2 s) second, the kinds whose plans cost seconds last: a count, not a clock, so the same cell gives the same answer on every machine
  const accept = course => tried < UNDERWORLD.budget && clearOf(course, QUICK_KINDS, quickTiles) && (tried++, ridable(course)) && clearOf(course, COSTLY_KINDS, costlyTiles);
  for (const [x, z] of sitesByDistance(corner, shrink(square, STATION_REACH), UNDERWORLD.step)) {
    if (!towerFits(gen, x, z)) continue;
    for (let k = 0; k < UNDERWORLD.headings; k++) {
      const args = underworldCourseArgs(gen, zone, ix, iz, x, z, k);
      if (!startFits(gen, x, z, args.heading)) continue;
      const course = courseOf(gen, {...args, accept});
      if (course) {
        const plan = planOfCourse(gen, course, {claim: zone.claim});
        plan.recipe = {x, z, k, design: course.design}; // plain data: the other threads replay the plan from it (replayUnderworldCoaster)
        return plan;
      }
      if (tried >= UNDERWORLD.budget) return null; // the budget is spent: the cell stays empty ground
    }
  }
  return null;
}

/** Query. Whether the ground under a tower's footprint (the square round the start) is level within HELL_FLAT and dry. */
export function towerFits(gen, x, z) {
  const ys = [];
  for (let dx = -TOWER_REACH; dx <= TOWER_REACH; dx += 5) for (let dz = -TOWER_REACH; dz <= TOWER_REACH; dz += 5) ys.push(gen.surfaceY(x + dx, z + dz));
  return Math.min(...ys) >= SEA + 2 && Math.max(...ys) - Math.min(...ys) <= HELL_FLAT;
}

/**
 * Pure function. The track of a course as the building check should see it: the samples in the ground deeper than SURFACE_BAND are moved nowhere (x and z NaN, which keepsClear skips), so only the part in the air (its posts stand on the
 * ground under it) and the part near the surface (its bore runs under a foundation) can collide. A bore deep under a town harms nothing.
 *
 * @param {{n: number, h: number, P: number[][], flags?: object}} track @param {(x: number, z: number) => number} surfaceY
 * @returns {{n: number, h: number, P: number[][], flags?: object}}
 * @example surfaceOnly({n: 2, h: 1, P: [[0, 50, 0], [1, -300, 0]], flags: {}}, () => 40).P[1][0] // NaN (the second sample is deep)
 */
export const surfaceOnly = (track, surfaceY) => ({...track, P: track.P.map(p => p[1] < surfaceY(Math.floor(p[0]), Math.floor(p[2])) - SURFACE_BAND ? [DEEP, p[1], DEEP] : p)});

/**
 * Query (memoized per 16 block tile). The `blocked(x, z)` lookup of a planner: 1 where a structure of the `steer` kinds stands (a town with TOWN_CLEAR round it, any other with KEEP_CLEAR), LANDMARK_COST of that over a landmark mountain (a tunnel through one is fine), else 0.
 *
 * @param {object} gen @param {Function} near - (kind, rect) => plans @param {string[]} steer - kind names
 * @returns {(x: number, z: number) => number}
 */
function blockedLookup(gen, near, steer) {
  const memo = new Map();
  return (x, z) => {
    const key = `${x >> 4},${z >> 4}`;
    if (!memo.has(key)) {
      const room = kind => kind === "town" ? TOWN_CLEAR : KEEP_CLEAR, rectFor = kind => [(x >> 4) * 16 - room(kind), (z >> 4) * 16 - room(kind), (x >> 4) * 16 + 16 + room(kind), (z >> 4) * 16 + 16 + room(kind)];
      memo.set(key, steer.some(kind => near(kind, rectFor(kind)).some(plan => standsIn(plan, rectFor(kind)))) ? 1 : gen.profile(x, z).lm ? LANDMARK_COST : 0);
    }
    return memo.get(key);
  };
}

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
  const blocked = blockedLookup(gen, near, atLeast(gen, ERA_COASTER_FIT) ? fitKinds().filter(kind => !CROSSABLE.has(kind)) : blockers); // era 14: the walk steers round every structure the finished course must not touch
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
export const coasterKinds = (blockers, fitKinds) => [
  {name: "greatcoaster", cell: GRID.cell, tall: true, plan: (gen, ix, iz, near) => planNaturalCoaster(gen, ix, iz, near, blockers, fitKinds)},
  {name: "underworld", cell: UNDERWORLD.cell, tall: true, plan: (gen, ix, iz, near) => planUnderworldCoaster(gen, ix, iz, near), zoneAt: underworldZoneAt}, // its own grid, after the other coasters: no older plan moves (ERA_UNDERWORLD)
];
