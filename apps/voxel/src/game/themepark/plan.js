/**
 * Theme park plans (generator side): a fenced square of levelled ground with a gate, walks, lamp posts and strings of lights, the coaster's
 * station and the posts under its track, the Ferris wheel's legs and platform, the carousel's pit, the bumper car arena, three fairground
 * stalls and a ticket booth. The moving parts (wheel, gondolas, carousel, cars), the coaster's rails and the games come from runtime.js, which
 * reads the same plan (`plan.park`).
 *
 * Palette (PALETTE DISCIPLINE): cream and red plaster, a little yellow, teal and blue on the stalls and cars, oak timber, pavers and chalk
 * brick underfoot, warm fairy lights as the one bright thing.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {levelTerrain, growRect, median, rectsOverlap} from "../structures/kit.js";
import {atLeast, ERA_ORGANIC} from "../world/era.js";
import {coasterTrack, undersideAt} from "./coaster.js";
import {HALF, BLEND, CLEAR_ABOVE, GATE, MAIN, CROSS, PLAZA, STATION, WHEEL, CAROUSEL, ARENA, STALLS, BOOTH, ARCADE} from "./layout.js";
import {drawCabinetRow, rowCells} from "../arcade/place.js";
import {lineCells} from "./rides.js";
import {TOWN_CELL} from "../rails/lines.js";
import {GLOW_HEX} from "../structures/finds/festive.js";

const SALT = 7600;
/** Tallest the ground may vary across the sites sampled for a natural park, and the ring radius of the samples. The coaster is 29 high, so a park wants flat ground. */
const PARK_RANGE = 14, SAMPLE_RING = 30;
/** Blocks between the lamp posts of a walk, and the height of a lamp post. */
const LAMP_GAP = 8, LAMP_HEIGHT = 5;
/** Blocks between the posts under the coaster, the lowest track height (above the ground) that gets one, and how near (blocks, sideways) a track body must come to a post's cell to count for it. */
const POST_GAP = 3.5, POST_MIN = 2, POST_CLEAR = 0.7;
/** Track within this many blocks along the track from a post's sample is the same pass over its column; another pass lower than the post's top blocks it. */
const SAME_PASS = 6;
/** Every nth string light is red. */
const RED_EVERY = 3;
/** A string of lights hangs from a hook this far under the lantern on top of its post (blocks); the plaza's middle post holds its hooks this high above the lamp height. */
const HOOK_DROP = 0.25, MIDDLE_HOOK_RISE = 1.75;
/** The colours a park string cycles through: warm, with every RED_EVERY-th bulb red. */
const PARK_COLOURS = [...Array(RED_EVERY - 1).fill(GLOW_HEX.warm), GLOW_HEX.red];

/**
 * Pure function. A `levelTerrain` target for the park: height L inside the fenced square, a smooth blend back to the natural ground over
 * `BLEND` blocks, untouched beyond.
 *
 * @param {number} ox - middle x @param {number} oz - middle z @param {number} L - ground level
 * @param {number} [half] - half size of the square @param {number} [blend] - width of the blend
 * @returns {(x: number, z: number, g: number) => (number|null)}
 *
 * @example squareTarget(0, 0, 50)(10, 10, 60) // 50
 * @example squareTarget(0, 0, 50)(HALF + BLEND / 2, 0, 60) // 55
 * @example squareTarget(0, 0, 50)(HALF + BLEND, 0, 60) // null
 */
export const squareTarget = (ox, oz, L, half = HALF, blend = BLEND) => (x, z, g) => {
  const d = Math.hypot(Math.max(Math.abs(x - ox) - half, 0), Math.max(Math.abs(z - oz) - half, 0));
  if (d <= 0) return L;
  if (d >= blend) return null;
  const t = d / blend, s = t * t * (3 - 2 * t);
  return Math.round(L + (g - L) * s);
};

/**
 * Pure function. The posts under a coaster track: [x, z, top, cap] with the world cell of the post, the highest block it fills and whether a half
 * block cap sits on it. A post stops under the lowest underside of the track near its cell (a slope or a bank is lower at one side than at the
 * sample the post was placed for), so the rails never meet a post; and it is left out where another part of the track passes lower near its cell.
 *
 * @param {import("../rails/track.js").Track} track
 * @param {number} L - ground level (the top ground block)
 * @returns {number[][]}
 * @example supportsOf(coasterTrack([0, 0, 0]), 0).every(([x, z, top]) => top >= 2) // true
 */
export function supportsOf(track, L) {
  const posts = new Map(), step = Math.max(1, Math.round(POST_GAP / track.h)), under = track.P.map((_, i) => undersideAt(track, i));
  const near = (i, x, z) => { // does sample i's body reach the column of cell (x, z)?
    const q = track.P[i], dx = Math.max(x - q[0], 0, q[0] - (x + 1)), dz = Math.max(z - q[2], 0, q[2] - (z + 1));
    return Math.hypot(dx, dz) < POST_CLEAR;
  };
  for (let i = 0; i < track.n; i += step) {
    const x = Math.floor(track.P[i][0]), z = Math.floor(track.P[i][2]), key = `${x},${z}`;
    if (posts.has(key)) continue;
    let low = Infinity, other = Infinity;
    for (let j = 0; j < track.n; j++) {
      if (!near(j, x, z)) continue;
      if (Math.abs(j - i) * track.h <= SAME_PASS) low = Math.min(low, under[j]); else other = Math.min(other, under[j]);
    }
    const top = Math.floor(low) - 1, cap = low - Math.floor(low) >= 0.5, face = top + 1 + (cap ? 0.5 : 0);
    if (top - L >= POST_MIN && other >= face) posts.set(key, [x, z, top, cap]);
  }
  return [...posts.values()];
}

/** Pure function. A builder that writes local park cells (x east, z south, y up from the ground top) into a column builder. */
export const frameOf = (b, O) => ({
  set: (x, y, z, id) => b.set(O[0] + x, O[1] + y, O[2] + z, id),
  fill: (x0, y0, z0, x1, y1, z1, id, only) => b.fill(O[0] + x0, O[1] + y0, O[2] + z0, O[0] + x1, O[1] + y1, O[2] + z1, id, only),
  get: (x, y, z) => b.get(O[0] + x, O[1] + y, O[2] + z),
});

/** Command. A walk: pavers over the top ground block of a rectangle of local cells. */
const walk = (f, x0, z0, x1, z1) => f.fill(x0, 0, z0, x1, 0, z1, ID.pavers);

/** Command. The ground, the fence, the walks and the plaza. */
function drawGround(b, O, L) {
  levelTerrain(b, squareTarget(O[0], O[2], L), CLEAR_ABOVE);
  const f = frameOf(b, O);
  for (let z = Math.max(b.z0, O[2] - HALF); z <= Math.min(b.z1, O[2] + HALF); z++) for (let x = Math.max(b.x0, O[0] - HALF); x <= Math.min(b.x1, O[0] + HALF); x++) b.set(x, L, z, ID.grass); // one lawn whatever the land was
  for (const [x0, z0, x1, z1] of [[MAIN.x - MAIN.half, MAIN.north, MAIN.x + MAIN.half, MAIN.south], ...CROSS.map(c => [c.from, c.z - 1, c.to, c.z + 1]), [2, 40, ARENA.x0, 42]]) walk(f, x0, z0, x1, z1);
  for (let z = -PLAZA.half; z <= PLAZA.half; z++) for (let x = -PLAZA.half; x <= PLAZA.half; x++) f.set(x, 0, z, (x + z) & 1 ? ID.chalk_brick : ID.pavers);
  for (let t = -HALF; t <= HALF; t++) { // the fence round the park, open at the gate
    f.set(t, 1, -HALF, ID.fence); f.set(-HALF, 1, t, ID.fence); f.set(HALF, 1, t, ID.fence);
    if (Math.abs(t) > GATE.half) f.set(t, 1, HALF, ID.fence);
  }
}

/** Command. The gate: two striped towers and a bar with a sign board and lights over the walk. */
function drawGate(b, O) {
  const f = frameOf(b, O), top = GATE.height;
  for (const side of [-1, 1]) {
    const x0 = side * GATE.half - 1, x1 = side * GATE.half + 1;
    for (let y = 1; y <= top; y++) f.fill(Math.min(x0, x1), y, GATE.z - 1, Math.max(x0, x1), y, GATE.z + 1, y & 2 ? ID.plaster_red : ID.plaster_white);
    f.fill(Math.min(x0, x1), top + 1, GATE.z - 1, Math.max(x0, x1), top + 1, GATE.z + 1, ID.plaster_red_slab);
    f.set(side * GATE.half, top + 2, GATE.z, ID.lantern);
  }
  f.fill(-GATE.half + 1, top - 2, GATE.z, GATE.half - 1, top, GATE.z, ID.plaster_yellow); // the sign board over the walk
  f.fill(-GATE.half + 1, top - 3, GATE.z, GATE.half - 1, top - 3, GATE.z, ID.fairy_warm);
  for (let x = -GATE.half + 2; x <= GATE.half - 2; x += 2) f.set(x, top - 1, GATE.z, ID.plaster_red);
}

/** Command. The ticket booth beside the gate: teal walls, a window toward the walk, a red roof, hollow inside. */
function drawBooth(b, O) {
  const f = frameOf(b, O), [bx, bz] = [BOOTH.x, BOOTH.z];
  f.fill(bx - 1, 1, bz - 1, bx + 1, 3, bz + 1, ID.plaster_teal);
  f.fill(bx - 1, 4, bz - 1, bx + 1, 4, bz + 1, ID.plaster_red_slab);
  f.fill(bx + 1, 2, bz, bx + 1, 2, bz, ID.glass);
  f.fill(bx, 1, bz, bx, 3, bz, 0);
}

/**
 * Pure function. Where the walk's lamp posts stand and the strings of lights between them, in local park cells: posts in pairs either side of the
 * main walk every LAMP_GAP blocks (none on the plaza), four at the plaza's corners and a tall one in its middle. A string runs across the walk at
 * each pair, along each side between neighbouring posts, and from the middle post out to each plaza corner. Hooks are [x, y, z] at the middle of a
 * post (y above the ground top).
 *
 * @returns {{posts: number[][], strings: Array<{from: number[], to: number[]}>}} posts: [x, z] of the walk and corner posts (the middle post is apart)
 *
 * @example parkStrings().strings.length > 0 // true
 * @example parkStrings().strings.every(s => s.from[1] >= 4) // true: every hook is up on a post
 */
export function parkStrings() {
  const hook = (x, z, rise = 0) => [x + 0.5, LAMP_HEIGHT - HOOK_DROP + rise, z + 0.5], posts = [], strings = [];
  let last = null;
  for (let z = MAIN.south - LAMP_GAP; z >= MAIN.north; z -= LAMP_GAP) {
    if (Math.abs(z) <= PLAZA.half + 1) { last = null; continue; }
    posts.push([-2, z], [2, z]);
    strings.push({from: hook(-2, z), to: hook(2, z)});
    if (last !== null) for (const x of [-2, 2]) strings.push({from: hook(x, last), to: hook(x, z)});
    last = z;
  }
  for (const [x, z] of [[-PLAZA.half, -PLAZA.half], [PLAZA.half, -PLAZA.half], [-PLAZA.half, PLAZA.half], [PLAZA.half, PLAZA.half]]) {
    posts.push([x, z]);
    strings.push({from: hook(0, 0, MIDDLE_HOOK_RISE), to: hook(x, z)});
  }
  return {posts, strings};
}

/** Command. Lamp posts along the main walk and round the plaza, and the strings of lights on cords between them (garland props, finds/garland.js). */
function drawLights(b, O) {
  const f = frameOf(b, O), {posts, strings} = parkStrings();
  for (const [x, z] of posts) { f.fill(x, 1, z, x, LAMP_HEIGHT - 1, z, ID.fence); f.set(x, LAMP_HEIGHT, z, ID.lantern); }
  f.fill(0, 1, 0, 0, LAMP_HEIGHT + 2, 0, ID.oak_log); // a tall post in the middle of the plaza with lights out to its corners
  f.set(0, LAMP_HEIGHT + 3, 0, ID.lantern);
  strings.forEach(({from, to}, i) => {
    const a = [O[0] + from[0], O[1] + from[1], O[2] + from[2]], z = [O[0] + to[0], O[1] + to[1], O[2] + to[2]];
    b.prop("garland", Math.floor((a[0] + z[0]) / 2), Math.floor((a[1] + z[1]) / 2), Math.floor((a[2] + z[2]) / 2), {a, b: z, style: "bulbs", colours: PARK_COLOURS, phase: i * RED_EVERY});
  });
}

/** Command. The coaster station: a raised platform with steps, a roof and its posts, and the posts under the track. */
function drawCoaster(b, O, posts) {
  const f = frameOf(b, O), {x0, x1, z0, z1, top, stepsX, stepsZ} = STATION;
  f.fill(x0, 1, z0, x1, top - 1, z1, ID.oak_planks);
  stepsX.forEach((x, i) => f.fill(x, 1, stepsZ - 1, x, top - 1 - i, stepsZ + 1, ID.oak_planks)); // three steps up, each one block
  f.fill(x1, top, z0, x1, top, z1, ID.fence); // a rail along the platform's back edge, open at the steps
  f.fill(x1, top, stepsZ - 1, x1, top, stepsZ + 1, 0);
  for (const z of [z0, z1]) f.fill(x1, top, z, x1, top + 3, z, ID.oak_log);
  f.fill(x0, top + 4, z0, x1, top + 4, z1, ID.plaster_red_slab);
  for (let z = z0 + 1; z < z1; z += 2) f.set(x1, top + 3, z, ID.fairy_warm);
  for (const [x, z, y, cap] of posts) {
    f.fill(x - O[0], 1, z - O[2], x - O[0], y - O[1], z - O[2], ID.oak_log);
    if (cap) f.set(x - O[0], y - O[1] + 1, z - O[2], ID.oak_planks_slab); // a half block cap: the post ends under the ties, never in them
  }
}

/** Command. The Ferris wheel's two A-frame legs and its boarding platform. */
function drawWheel(b, O) {
  const f = frameOf(b, O), hub = [WHEEL.x, WHEEL.y], reach = 9, p = WHEEL.platform;
  for (const z of [WHEEL.z - 3, WHEEL.z + 3]) for (const side of [-1, 1]) {
    for (const [x, y] of lineCells([hub[0] - 0.5, hub[1] - 0.5], [hub[0] + side * reach + 0.5, 1.5])) { f.set(x, y, z, ID.oak_log); f.set(x + side, y, z, ID.oak_log); }
  }
  f.fill(p.x0, 1, p.z0, p.x1, 1, p.z1, ID.oak_planks);
  f.fill(p.x0, 2, p.z1, p.x1, 2, p.z1, ID.fence); // fences on the east, south and (but for the walk) west sides; the north side meets the gondolas
  f.fill(p.x1, 2, p.z0, p.x1, 2, p.z1, ID.fence);
  f.fill(p.x0, 2, p.z0, p.x0, 2, p.z1, ID.fence);
  f.fill(p.x0, 2, CROSS[0].z - 1, p.x0, 2, CROSS[0].z, 0);
}

/** Command. The carousel's pit: the ground is dug under the turning floor so that its top lies level with the walks. */
function drawCarousel(b, O) {
  const f = frameOf(b, O), {x, z} = CAROUSEL;
  f.fill(x - 6, 0, z - 6, x + 5, 0, z + 5, 0);
  f.fill(x - 6, -1, z - 6, x + 5, -1, z + 5, ID.basalt_brick);
  for (const [cx, cz] of [[-8, -8], [7, -8], [-8, 7], [7, 7]]) { f.fill(x + cx, 1, z + cz, x + cx, LAMP_HEIGHT - 1, z + cz, ID.fence); f.set(x + cx, LAMP_HEIGHT, z + cz, ID.lantern); }
}

/** Command. The bumper car arena: a flagstone floor, red walls with a gap, posts and a roof of beams with lights under it. */
function drawArena(b, O) {
  const f = frameOf(b, O), {x0, x1, z0, z1, gate} = ARENA;
  f.fill(x0, 0, z0, x1, 0, z1, ID.flagstone);
  for (let x = x0 + 1; x < x1; x++) f.set(x, 0, (z0 + z1) >> 1, ID.chalk_brick);
  for (let t = x0; t <= x1; t++) for (const z of [z0, z1]) { f.fill(t, 1, z, t, 2, z, ID.plaster_red); f.set(t, 3, z, ID.plaster_white_slab); }
  for (let t = z0; t <= z1; t++) for (const x of [x0, x1]) if (x !== x0 || t < gate.z0 || t > gate.z1) { f.fill(x, 1, t, x, 2, t, ID.plaster_red); f.set(x, 3, t, ID.plaster_white_slab); }
  for (const x of [x0, (x0 + x1) >> 1, x1]) for (const z of [z0, z1]) f.fill(x, 4, z, x, 7, z, ID.oak_log);
  f.fill(x0, 8, z0, x1, 8, z0, ID.oak_planks); f.fill(x0, 8, z1, x1, 8, z1, ID.oak_planks);
  for (let x = x0 + 3; x < x1; x += 4) { f.fill(x, 8, z0, x, 8, z1, ID.oak_planks); for (let z = z0 + 2; z < z1; z += 2) f.set(x, 7, z, ID.fairy_warm); }
}

/** Command. One stall: a floor, a back wall, two side walls, a roof, a counter, and what its game needs on the shelf. */
function drawStall(b, O, stall) {
  const f = frameOf(b, O), {game, x, z, half, back} = stall, wall = {rings: ID.plaster_red, gallery: ID.plaster_teal, mole: ID.plaster_yellow}[game];
  f.fill(back, 0, z - half, x, 0, z + half, ID.oak_planks);
  f.fill(back, 1, z - half, back, 4, z + half, wall);
  for (const s of [z - half, z + half]) f.fill(back, 1, s, x, 4, s, wall);
  f.fill(back, 5, z - half, x, 5, z + half, ID.plaster_red_slab);
  f.fill(x, 1, z - half + 1, x, 1, z + half - 1, ID.oak_planks); // the counter
  for (let s = z - half; s <= z + half; s += 2) f.set(x, 4, s, ID.fairy_warm);
  if (game === "rings") { f.fill(back + 2, 1, z - 2, back + 2, 1, z + 2, ID.oak_planks); for (let k = -2; k <= 2; k++) f.fill(back + 2, 2, z + k, back + 2, 3, z + k, ID.glass_green); }
  if (game === "gallery") f.fill(back + 1, 4, z - half + 1, back + 1, 4, z + half - 1, ID.oak_planks);
  if (game === "mole") for (const dz of [-1, 0, 1]) for (const dx of [2, 3, 4]) f.set(back + dx, 1, z + dz, (dx + dz) & 1 ? ID.basalt_brick : ID.plaster_yellow); // a yellow table with nine dark holes
}

/** Cabinets in the arcade stall (a cell between each), the height of its walls above the floor, and the multiplier that turns the park's position into the seed of its row. */
const ARCADE_CABINETS = 3, ARCADE_WALL = 4, ARCADE_SEED_STEP = 31;

/**
 * Command. The arcade stall: an oak floor, a blue back wall and two side walls, a roof, a string of lights along the open front and a row of cabinets
 * against the back wall with their screens to the walk. The games differ from park to park (the seed is the park's middle).
 */
function drawArcade(b, O) {
  const {x, z, half, back} = ARCADE, wall = ID.plaster_blue, f = {...frameOf(b, O), face: facing => facing};
  f.fill(x, 0, z - half, back, 0, z + half, ID.oak_planks);
  f.fill(back, 1, z - half, back, ARCADE_WALL, z + half, wall);
  for (const s of [z - half, z + half]) f.fill(x, 1, s, back, ARCADE_WALL, s, wall);
  f.fill(x, ARCADE_WALL + 1, z - half, back, ARCADE_WALL + 1, z + half, ID.plaster_red_slab);
  for (let s = z - half; s <= z + half; s += 2) f.set(x, ARCADE_WALL, s, ID.fairy_warm);
  drawCabinetRow(f, 1, rowCells([back - 1, z - 2], [0, 1], ARCADE_CABINETS, 2), 3, O[0] * ARCADE_SEED_STEP + O[2]);
}

/**
 * Pure function. The parts of the park around its local origin: [rectangle (local), draw order key]. Used by `planThemePark` and tests.
 * Every part draws only the columns its rectangle touches.
 */
const PART_RECTS = {
  ground: [-HALF - BLEND, -HALF - BLEND, HALF + BLEND, HALF + BLEND],
  gate: [-GATE.half - 3, GATE.z - 2, GATE.half + 3, GATE.z + 2],
  booth: [BOOTH.x - 2, BOOTH.z - 2, BOOTH.x + 2, BOOTH.z + 2],
  lights: [-PLAZA.half, MAIN.north, PLAZA.half, MAIN.south], // the walk posts at x -2 and 2, and the plaza corner posts
  coaster: [-46, -42, -14, HALF],
  wheel: [WHEEL.x - 12, WHEEL.z - 5, WHEEL.x + 12, WHEEL.z + 8],
  carousel: [CAROUSEL.x - 9, CAROUSEL.z - 9, CAROUSEL.x + 9, CAROUSEL.z + 9],
  arena: [ARENA.x0, ARENA.z0, ARENA.x1, ARENA.z1],
  arcade: [ARCADE.x - 1, ARCADE.z - ARCADE.half - 1, ARCADE.back + 1, ARCADE.z + ARCADE.half + 1],
};
const shift = (r, O) => [r[0] + O[0], r[1] + O[2], r[2] + O[0], r[3] + O[2]];

/**
 * Query. The plan of a park whose middle is (x, z) on ground level L.
 *
 * @param {object} gen - terrain
 * @param {{x: number, z: number, L: number}} o
 * @returns {{kind: string, rect: number[], centre: number[], parts: object[], park: {origin: number[], L: number}, view: object}}
 */
export function planThemePark(gen, {x, z, L}) {
  void gen;
  const O = [x, L, z], track = coasterTrack(O), posts = supportsOf(track, L);
  const parts = [
    {rect: shift(PART_RECTS.ground, O), draw: b => drawGround(b, O, L)},
    {rect: shift(PART_RECTS.lights, O), draw: b => drawLights(b, O)},
    {rect: shift(PART_RECTS.gate, O), draw: b => drawGate(b, O)},
    {rect: shift(PART_RECTS.booth, O), draw: b => drawBooth(b, O)},
    {rect: shift(PART_RECTS.coaster, O), draw: b => drawCoaster(b, O, posts)},
    {rect: shift(PART_RECTS.wheel, O), draw: b => drawWheel(b, O)},
    {rect: shift(PART_RECTS.carousel, O), draw: b => drawCarousel(b, O)},
    {rect: shift(PART_RECTS.arena, O), draw: b => drawArena(b, O)},
    {rect: shift(PART_RECTS.arcade, O), draw: b => drawArcade(b, O)},
    ...STALLS.map(s => ({rect: shift([s.back - 1, s.z - s.half - 1, s.x + 1, s.z + s.half + 1], O), draw: b => drawStall(b, O, s)})),
  ];
  const view = {x: x + 0.5, y: L + 2, z: z + HALF + 9.5, yaw: 0, pitch: 0.05};
  return {kind: "themepark", rect: [x - HALF - BLEND, z - HALF - BLEND, x + HALF + BLEND, z + HALF + BLEND], centre: [x, z], parts, park: {origin: O, L}, view};
}

/**
 * Query. A forced park at (x, z): the ground level is the ground there.
 *
 * @param {object} gen @param {{x: number, z: number}} req @param {number} L
 */
export const forcedThemePark = (gen, req, L) => planThemePark(gen, {x: req.x, z: req.z, L});

/**
 * Cells either way that hold a park of the same kind which can reach this cell's park: a park lies within PARK_REACH of its cell's middle and is at most a few hundred blocks wide,
 * so two parks that touch come from cells at most two cells apart.
 */
const SAME_KIND_CELLS = 2;

/**
 * Query. Whether the plan of an EARLIER cell (earlier = smaller cell row, then smaller column) of the same kind touches a rectangle. Only earlier cells are asked, so two cells never ask each other
 * (a loop): the later cell tries its other directions and distances, or gives up. The kinds in `blockers` cannot hold the kind itself: it would ask its own plans while it is planned.
 *
 * @param {Function} at - (kind, ix, iz) => plan @param {string} kind - the park kind @param {number} ix @param {number} iz - this cell @param {number[]} rect - [x0, z0, x1, z1]
 */
function touchesEarlierPark(at, kind, ix, iz, rect) {
  for (let jz = iz - SAME_KIND_CELLS; jz <= iz; jz++) for (let jx = ix - SAME_KIND_CELLS; jx <= ix + SAME_KIND_CELLS; jx++) {
    if (jz === iz && jx >= ix) break;
    const plan = at(kind, jx, jz);
    if (plan && rectsOverlap(plan.rect, rect)) return true;
  }
  return false;
}

/**
 * Query. The natural park of a town cell, or null. The park lies outside the town in one of eight directions (tried in a hashed order) on flat, dry
 * land clear of the kinds in `blockers`.
 *
 * @param {object} gen @param {number} ix @param {number} iz
 * @param {Function} near - (kind, rect) => plans
 * @param {Function} at - (kind, ix, iz) => plan
 * @param {string[]} blockers - kinds the park must not touch
 * @param {{name: string, salt: number, half: number, chance: number, make: Function}} [kit] - what is made: the kind's name, the hash salt, half size, chance per town, and (gen, {x, z, L}) => plan (the funfairs use their own)
 */
export function planNaturalThemePark(gen, ix, iz, near, at, blockers, kit = {name: "themepark", salt: SALT, half: HALF, chance: PARK_CHANCE, make: planThemePark}) {
  const town = at("town", ix, iz);
  if (!town) return null;
  const r = rng(hash3(gen.seed, ix, iz, kit.salt));
  if (r() >= kit.chance) return null;
  const [tx, tz] = town.centre, townReach = Math.max(town.rect[2] - town.rect[0], town.rect[3] - town.rect[1]) / 2, start = Math.floor(r() * 8);
  for (let k = 0; k < 8 * PARK_DISTANCES; k++) {
    const angle = (start + k) * Math.PI / 4, dist = townReach + kit.half + BLEND + PARK_GAP + Math.floor(k / 8) * PARK_STEP;
    const x = Math.round(tx + Math.cos(angle) * dist), z = Math.round(tz + Math.sin(angle) * dist), L = parkLevel(gen, x, z);
    if (L === null) continue;
    const rect = [x - kit.half - BLEND, z - kit.half - BLEND, x + kit.half + BLEND, z + kit.half + BLEND];
    if (blockers.some(kind => near(kind, growRect(rect, PARK_MARGIN)).length)) continue;
    if (atLeast(gen, ERA_ORGANIC) && touchesEarlierPark(at, kit.name, ix, iz, growRect(rect, PARK_MARGIN))) continue;
    return kit.make(gen, {x, z, L});
  }
  return null;
}

/**
 * Query. The ground level a park at (x, z) would be built on, or null when the land is not fit: too steep over the sites sampled, a canyon, a
 * landmark or an island under it, or more than `WET_SAMPLES` of the samples in water (a few damp corners are filled in by the levelling).
 *
 * @param {object} gen @param {number} x @param {number} z
 * @returns {number|null}
 */
export function parkLevel(gen, x, z) {
  const ys = []; let wet = 0;
  for (const [sx, sz] of sampleSites(x, z)) {
    const p = gen.profile(sx, sz);
    if (p.canF > 0 || p.isl || p.lm) return null;
    const y = gen.surfaceY(sx, sz);
    if (p.biome === BIOME.BAY || y < SEA + DRY_MARGIN) { if (++wet > WET_SAMPLES) return null; } else ys.push(y);
  }
  if (!ys.length || Math.max(...ys) - Math.min(...ys) > PARK_RANGE) return null;
  return Math.max(median(ys), SEA + DRY_MARGIN);
}

/** Pure function. The sample sites of a park: its middle, a ring half way out and the ring at the fence, eight each. @example sampleSites(0, 0).length // 17 */
export const sampleSites = (x, z) => [[x, z], ...[SAMPLE_RING, HALF].flatMap(r => Array.from({length: 8}, (_, i) => [Math.round(x + Math.cos(i * Math.PI / 4) * r), Math.round(z + Math.sin(i * Math.PI / 4) * r)]))];
/** Samples allowed in water, and the dry margin above the sea a site needs (the same as the other structures, structures/kinds.js). */
const WET_SAMPLES = 3, DRY_MARGIN = 2;
/** Chance that a town has a park, blocks between the town's edge and the park's blend, blocks kept clear around the park. */
const PARK_CHANCE = 0.25, PARK_GAP = 14, PARK_MARGIN = 6;
/** The park is tried at this many distances from the town, this many blocks further out each time. */
const PARK_DISTANCES = 3, PARK_STEP = 40;

/** How far from the middle of its town cell a park's plan may reach: the town's edge, the gap and the park itself, from a town near the cell edge. The tries reach out to two steps past the first distance. */
export const PARK_REACH = 300;

/**
 * Query. The natural kind of the parks, for structures/kinds.js.
 *
 * @param {string[]} blockers - kinds a park keeps clear of
 */
export const parkKinds = blockers => [
  {name: "themepark", cell: TOWN_CELL, reach: PARK_REACH, plan: (gen, ix, iz, near, at) => planNaturalThemePark(gen, ix, iz, near, at, blockers)},
];
