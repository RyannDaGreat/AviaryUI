/**
 * The Sky to Hell and Back coaster, the blocks (hell.js is the course): what the world must hold for it. One `scene` per course (`hellScene`) holds every decision, made once from the Track and the
 * ground so that every chunk column and every deep slab agrees: the rails' bore (the usual carve of tunnels.js, then sealed against water and lava), the posts of the sky part and of the
 * Underworld part, the Skygate tower, the arch at the mouth in the ground, the Glow Grotto stop (a chamber in the rock), the Emberdeep forge hall with its Return Gate, and the arrivals station.
 * Every draw function takes a column writer `b` (structures/kit.js makeBuilder for the surface rows, or the vast/ writer for the deep rows) and writes only its own column, so the same code draws both.
 * The scene's plain data (`data`) is what the page needs (residents, the gate, where the stops are): it rides in the plan card.
 */
import {ID, blocks} from "../blocks.js";
import {MIN_Y} from "../constants.js";
import {SEA_Y} from "../deep/underworld.js";
import {RING_CELLS, cellOf} from "../gates/frame.js";
import {undersideAt} from "../themepark/coaster.js";
import {STATION} from "./course.js";
import {postsOf, drawPosts, carve, drawStation, DECK_HALF} from "./tunnels.js";
import {APPROACH} from "./hell.js";
import {lightBore, drawHoops} from "./glow.js";
import {LAYERS} from "../deep/layers.js";

/** The rows the deep writer draws: up to y 0 (the surface rows are the structure writer's). */
export const DEEP_TOP = 0;
/** Radius of the bore (tunnels.js BORE.radius) and the thickness of the lining beyond it: the sealing pass clears liquids inside and lines them in the ring outside. */
const BORE_R = 2.4, LINING = 1.2;
/** Blocks from a bore lamp (in the roof, 4 over the rails) down to the rider's eye (1.6 over the rails): 3 to be safe (glow.js lampSpacing). */
const LAMP_DROP = 3;
/** The lamp of each deep layer (a colour to go with the place: cool white in the flooded deep, gold in the crystal depths, green in the glowcaps, orange in the basalt and the underworld); above the ground, cool white. */
export const LAMP_OF_LAYER = {flooded: ID.moonlamp, crystal: ID.lumen, glowcap: ID.cap_glow, basalt: ID.emberlamp, underworld: ID.emberlamp};
export const lampAt = y => y >= 0 ? ID.moonlamp : LAMP_OF_LAYER[LAYERS.find(l => y >= l.bottom && y < l.top)?.id ?? "underworld"];
/** The hoops of the lava cavern (R276: rings of glowing blocks the cart rides through): 30 rings 10 blocks apart, radius 4 (the rail cars are under 2 wide), the colour running ember, gold, ember, white, from this many blocks after the second loop (the run out of the loop is straight). */
export const HOOPS_AFTER_LOOP = 60, HELL_HOOPS = {count: 30, gap: 10, radius: 4, blocks: [ID.emberlamp, ID.lumen, ID.emberlamp, ID.moonlamp]};
/** Underworld posts: blocks of track between two posts, and how far over the lava sea's surface the track must be for a post (under it the track is in the rock or in the roof). */
const UNDER_GAP = 12, UNDER_BELOW = SEA_Y + 20;
/** A post of the Underworld stands down to this height (the sea bed: deep/underworld.js keeps bedrock up to a few blocks over MIN_Y). */
const BED = MIN_Y + 4;
/** Tower: half the width of the platform, the corner leg (3 x 3), the blocks between two rings, the height of the fence. */
const TOWER = {half: 7, leg: 3, ring: 28, fence: 1};
/** Mouth arch: blocks between its pillars (inside), the height of the lintel over the track and how far it stands before the track enters the ground. */
const MOUTH = {span: 4, over: 8, before: 3};
/** Grotto chamber: half the width, the height (floor to ceiling), the blocks between two ceiling lights. */
const GROTTO = {half: 12, height: 9, lamp: 6};
/** Forge hall: half the width of the platform, the pillar spacing, and the blocks from the middle to the Return Gate. */
const HALL = {half: 14, pillar: 9, gate: 11};
/** Blocks of lead beyond the first and the last sample a stop's frame is looked up at (the middle of the station zone). */
const STOP_AT = STATION / 2;

/** The scene of each plan (a plan holds plain data only, so its draw closures live here): set by plan.js, read by the vast/ kind that draws the rows under y 1. */
const SCENES = new WeakMap();
/** Command. Remembers the scene of a plan. */
export const setSceneOf = (plan, scene) => SCENES.set(plan, scene);
/** Query. The scene of a plan, or undefined. */
export const sceneOf = plan => SCENES.get(plan);

/** Pure function. The cell of a world point. @example cellOf3([1.9, 5.2, -0.1]) // [1, 5, -1] */
export const cellOf3 = p => p.map(Math.floor);

/** Pure function. The facing letter ("n", "e", "s", "w") that a horizontal direction points to. @example facingOf(0, -1) // "n" @example facingOf(-3, 1) // "w" */
export const facingOf = (dx, dz) => Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? "e" : "w") : (dz > 0 ? "s" : "n");

/**
 * Pure function. Where a station stands: the cell of the middle of its zone, the deck's height (one block under the ties: tunnels.js drawStation) and the horizontal unit direction of the rails.
 *
 * @param {{P: number[][], T: number[][], h: number}} track @param {number} s - blocks along the track where the station starts
 * @returns {{cx: number, cz: number, L: number, tx: number, tz: number, yaw: number}}
 * @example stopFrame({P: [[0.5, 10, 0.5], [0.5, 10, -0.5]], T: [[0, 0, -1], [0, 0, -1]], h: 1}, 0).L // 8
 */
export function stopFrame(track, s) {
  const i = Math.min(track.n ?? track.P.length - 1, Math.round((s + STOP_AT) / track.h)), p = track.P[i], T = track.T[i], l = Math.hypot(T[0], T[2]) || 1;
  return {cx: Math.floor(p[0]), cz: Math.floor(p[2]), L: Math.floor(p[1] - 0.25) - 1, tx: T[0] / l, tz: T[2] / l, yaw: Math.atan2(-T[0], -T[2])};
}

/**
 * Command. The sealing pass after a bore is cut (tunnels.js carve leaves water and lava, so a tunnel never drains a lake): every liquid cell inside the bore becomes air and every liquid cell in
 * the lining ring becomes stone brick, so the tube is dry and nothing flows into it. A hole through the sea or a lava lake is a sealed pipe.
 *
 * @param {object} b - column builder @param {import("../rails/track.js").Track} track - a stretch of the course
 */
export function sealBore(b, track) {
  const R2 = BORE_R + LINING, every = Math.max(1, Math.round(0.5 / track.h));
  for (const inBore of [true, false]) { // the bore first, then the ring: a ring cell that another sample's bore holds was dry air by then (one pass would line it before that sample cleared it)
    for (let i = 0; i < track.n; i += every) {
      const p = track.P[i];
      if (p[0] + R2 < b.x0 || p[0] - R2 > b.x1 + 1 || p[2] + R2 < b.z0 || p[2] - R2 > b.z1 + 1) continue;
      const y0 = Math.floor(undersideAt(track, i)) - 1, y1 = Math.floor(p[1] + 3.2) + 1;
      for (let z = Math.max(b.z0, Math.floor(p[2] - R2)); z <= Math.min(b.z1, Math.floor(p[2] + R2)); z++) for (let x = Math.max(b.x0, Math.floor(p[0] - R2)); x <= Math.min(b.x1, Math.floor(p[0] + R2)); x++) {
        const d2 = (x + 0.5 - p[0]) ** 2 + (z + 0.5 - p[2]) ** 2;
        if (d2 > R2 * R2) continue;
        const bore = d2 <= BORE_R * BORE_R;
        for (let y = y0; y <= y1; y++) {
          const id = b.get(x, y, z);
          if (!(id > 0 && blocks[id].liquid)) continue;
          const dry = bore && y > y0 && y < y1; // the cells of the tube itself; the floor and roof cells of it, and the ring, are lined
          if (inBore && dry) b.set(x, y, z, 0);
          else if (!inBore && !dry) b.set(x, y, z, ID.stone_brick);
        }
      }
    }
  }
}

/**
 * Pure function. The posts of the Underworld part of a course: [[x, z, top, bottom]] every UNDER_GAP blocks of track where the rails are over the lava sea's reach, from the sea bed up to just
 * under the ties. A post is drawn only into air and liquid (`drawUnder`), so on an island it starts at the island's top and never replaces rock.
 *
 * @param {{P: number[][], h: number, n: number}} track
 * @returns {number[][]}
 * @example underPosts({P: [[3.5, SEA_Y + 36, 4.5], [20.5, SEA_Y + 36, 4.5]], h: 17, n: 2}).length // 1
 */
export function underPosts(track) {
  const out = new Map();
  for (let s = 0, i = 0; i < track.n; s += UNDER_GAP, i = Math.round(s / track.h)) {
    const p = track.P[i];
    if (p[1] > UNDER_BELOW) continue;
    const key = `${Math.floor(p[0])},${Math.floor(p[2])}`;
    if (!out.has(key)) out.set(key, [Math.floor(p[0]), Math.floor(p[2]), Math.floor(undersideAt(track, i)) - 1, BED]);
  }
  return [...out.values()];
}

/** Command. Draws the posts of the Underworld (see `underPosts`) that stand in this column: basalt brick pillars into air and liquid only. */
export function drawUnder(b, posts) {
  for (const [x, z, top, bottom] of posts) if (b.inside(x, z)) b.fill(x, bottom, z, x, top, z, ID.pillar_basalt_brick, id => id === 0 || blocks[id].liquid);
}

/** Command. A solid box of one block: fills cells of the box [x0..x1] x [y0..y1] x [z0..z1] with `id` where `only` holds (the box is clipped by the writer). */
const box = (b, x0, y0, z0, x1, y1, z1, id, only) => b.fill(x0, y0, z0, x1, y1, z1, id, only);

/** Command. The hollow shell of a box: stone brick on the six faces of the box one cell out from [x0..x1] x [y0..y1] x [z0..z1], where there is anything (rock, water or lava), so nothing flows in. */
function shell(b, x0, y0, z0, x1, y1, z1, id = ID.stone_brick) {
  const solid = c => c !== 0;
  box(b, x0 - 1, y0 - 1, z0 - 1, x1 + 1, y0 - 1, z1 + 1, id, solid); box(b, x0 - 1, y1 + 1, z0 - 1, x1 + 1, y1 + 1, z1 + 1, id, solid);
  box(b, x0 - 1, y0, z0 - 1, x0 - 1, y1, z1 + 1, id, solid); box(b, x1 + 1, y0, z0 - 1, x1 + 1, y1, z1 + 1, id, solid);
  box(b, x0, y0, z0 - 1, x1, y1, z0 - 1, id, solid); box(b, x0, y0, z1 + 1, x1, y1, z1 + 1, id, solid);
}

/** Command. The ladder up a face of a leg: `facing` is the way the ladder looks (away from the wall it is on), from y0 to y1 at (x, z). */
function ladder(b, x, z, y0, y1, facing) { for (let y = y0; y <= y1; y++) b.set(x, y, z, ID[`ladder_${facing}`]); }

/**
 * Command. The Skygate tower: a square platform (planks) at the station's deck height on four chalk brick legs that stand on the ground (each from 3 blocks under it), rings of brick between
 * the legs every TOWER.ring blocks, a fence round the platform (open where the rails leave and at the ladder), a lantern post at each corner, and a ladder up the west face of the south-west leg.
 *
 * @param {object} b @param {{cx: number, cz: number, L: number}} f - the station's frame (stopFrame) @param {(x: number, z: number) => boolean} railNear - whether the rails pass near a cell
 */
export function drawTower(b, f, railNear) {
  const {half, leg, ring, fence} = TOWER, {cx, cz, L} = f, x0 = cx - half, x1 = cx + half, z0 = cz - half, z1 = cz + half;
  if (b.hits?.([x0 - 2, z0 - 2, x1 + 2, z1 + 2]) === false) return;
  box(b, x0, L, z0, x1, L, z1, ID.oak_planks);
  const legs = [[x0, z0], [x1 - leg + 1, z0], [x0, z1 - leg + 1], [x1 - leg + 1, z1 - leg + 1]];
  for (const [lx, lz] of legs) for (let z = lz; z < lz + leg; z++) for (let x = lx; x < lx + leg; x++) if (b.inside(x, z)) b.fill(x, b.groundAt(x, z) - 3, z, x, L - 1, z, ID.chalk_brick);
  for (let y = L - ring; y > Math.min(...legs.map(([lx, lz]) => b.groundAt(lx + 1, lz + 1))) + 4; y -= ring) { // the rings of brick between the legs
    box(b, x0, y, z0, x1, y, z0, ID.chalk_brick); box(b, x0, y, z1, x1, y, z1, ID.chalk_brick); box(b, x0, y, z0, x0, y, z1, ID.chalk_brick); box(b, x1, y, z0, x1, y, z1, ID.chalk_brick);
  }
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { // the fence on the edge, not where the rails pass and not at the ladder
    if (x !== x0 && x !== x1 && z !== z0 && z !== z1) continue;
    if (railNear(x, z) || (x === x0 && z <= z0 + leg)) continue;
    b.fill(x, L + 1, z, x, L + fence, z, ID.fence);
  }
  for (const [lx, lz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { b.fill(lx, L + 1, lz, lx, L + 3, lz, ID.chalk_brick); b.set(lx, L + 4, lz, ID.lantern); }
  if (b.inside(x0 - 1, z0 + 1)) ladder(b, x0 - 1, z0 + 1, b.groundAt(x0 - 1, z0 + 1) + 1, L + 1, "w");
  if (b.inside(x0 - 1, z0 + 1)) b.set(x0 - 1, L, z0 + 1, ID.chalk_brick);
}

/**
 * Command. The arch at the mouth: two basalt pillars and a lintel across the track where it goes into the ground, with a lantern on each pillar, and a footing round each pillar's foot.
 *
 * @param {object} b @param {{x: number, y: number, z: number, nx: number, nz: number, top: number}} m - the point of the rails at the mouth, the horizontal unit direction across the track (nx, nz), the lintel's height
 */
export function drawMouth(b, m) {
  const {span, over} = MOUTH, ends = [-1, 1].map(k => [Math.floor(m.x + m.nx * (span / 2 + 1) * k), Math.floor(m.z + m.nz * (span / 2 + 1) * k)]);
  for (const [x, z] of ends) for (let dz = 0; dz < 2; dz++) for (let dx = 0; dx < 2; dx++) if (b.inside(x + dx, z + dz)) b.fill(x + dx, b.groundAt(x + dx, z + dz) - 2, z + dz, x + dx, m.top + over - 1, z + dz, ID.pillar_basalt_brick);
  const [[ax, az], [bx, bz]] = ends, n = Math.max(Math.abs(bx - ax), Math.abs(bz - az));
  for (let k = 0; k <= n + 1; k++) { const x = Math.round(ax + (bx - ax) * k / n), z = Math.round(az + (bz - az) * k / n); box(b, x, m.top + over, z, x + 1, m.top + over + 1, z + 1, ID.obsidian); }
  for (const [x, z] of ends) if (b.inside(x, z)) b.set(x, m.top + over + 2, z, ID.lantern);
}

/**
 * Command. A chamber in the rock for the Glow Grotto stop: the cells of a box round the station (GROTTO.half either side, GROTTO.height tall) cleared even of water and lava, walled with stone brick
 * where there was anything, floored with polished stone, lit by warm lights on the ceiling, with glowing mushrooms in the corners, a bench, stools, and a chest for the riders.
 * The bore of the rails is cut through the walls afterwards (`drawSegment`).
 *
 * @param {object} b @param {{cx: number, cz: number, L: number}} f
 */
export function drawGrotto(b, f) {
  const {half, height, lamp} = GROTTO, {cx, cz, L} = f, x0 = cx - half, x1 = cx + half, z0 = cz - half, z1 = cz + half;
  if (!b.hits?.([x0 - 1, z0 - 1, x1 + 1, z1 + 1])) return;
  shell(b, x0, L, z0, x1, L + height, z1);
  box(b, x0, L + 1, z0, x1, L + height, z1, 0);
  box(b, x0, L, z0, x1, L, z1, ID.polished);
  for (let x = x0 + 3; x <= x1 - 3; x += lamp) for (let z = z0 + 3; z <= z1 - 3; z += lamp) b.set(x, L + height, z, ID.fairy_warm);
  for (const [mx, mz, id] of [[x0 + 1, z0 + 1, ID.lumcap_blue], [x1 - 1, z0 + 1, ID.lumcap_pink], [x0 + 1, z1 - 1, ID.lumcap_pink], [x1 - 1, z1 - 1, ID.lumcap_blue]]) box(b, mx, L + 1, mz, mx, L + 2, mz, id);
  b.set(cx + 4, L + 1, cz + 9, ID.vault_chest); box(b, cx - 3, L + 1, cz + 9, cx - 1, L + 1, cz + 9, ID.bench_oak); b.set(cx + 1, L + 1, cz + 8, ID.stool_oak); b.set(cx - 5, L + 1, cz + 8, ID.stool_oak);
}

/**
 * Command. The platform of the Emberdeep forge hall in the lava cavern: a basalt brick floor (HALL.half either side of the station) edged with obsidian, with a forge, a kiln and an anvil along one side,
 * a chest, ember lamps at the corners, and the pillars that carry it down to the sea bed (into air and liquid only). The Return Gate stands at its far edge (`drawGate`).
 *
 * @param {object} b @param {{cx: number, cz: number, L: number}} f
 */
export function drawHall(b, f) {
  const {half, pillar} = HALL, {cx, cz, L} = f, x0 = cx - half, x1 = cx + half, z0 = cz - half, z1 = cz + half;
  if (!b.hits?.([x0 - 1, z0 - 1, x1 + 1, z1 + 1])) return;
  box(b, x0, L, z0, x1, L, z1, ID.basalt_brick);
  for (let x = x0; x <= x1; x++) { b.set(x, L, z0, ID.obsidian); b.set(x, L, z1, ID.obsidian); }
  for (let z = z0; z <= z1; z++) { b.set(x0, L, z, ID.obsidian); b.set(x1, L, z, ID.obsidian); }
  box(b, x0 + 1, L + 1, z0 + 1, x1 - 1, L + 12, z1 - 1, 0, id => id !== 0 && !blocks[id].liquid); // an island's rock or a spire that stands where the platform is
  for (let x = x0; x <= x1; x += pillar) for (let z = z0; z <= z1; z += pillar) b.fill(x, BED, z, x, L - 1, z, ID.pillar_basalt_brick, id => id === 0 || blocks[id].liquid);
  for (const [lx, lz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { b.fill(lx, L + 1, lz, lx, L + 2, lz, ID.pillar_basalt_brick); b.set(lx, L + 3, lz, ID.emberlamp); }
  b.set(cx - 6, L + 1, cz - 11, ID.forge); b.set(cx - 4, L + 1, cz - 11, ID.anvil); b.set(cx - 2, L + 1, cz - 11, ID.kiln); b.set(cx + 5, L + 1, cz - 11, ID.vault_chest);
  b.set(cx + 2, L + 1, cz - 11, ID.fire_bowl); b.set(cx - 8, L + 1, cz - 11, ID.fire_bowl);
}

/**
 * Pure function. The Return Gate of the forge hall: a ring gate (gates/frame.js: 13 gate ring blocks round a 3 by 5 opening) on the hall's floor, HALL.gate blocks from the middle toward the east or the west
 * side (whichever way the rails do not run), its opening facing the middle of the hall.
 *
 * @param {{cx: number, cz: number, L: number, tx: number, tz: number}} f - the hall's frame
 * @returns {{axis: string, origin: number[], face: number[]}} axis "z" spans z and faces +x or -x; origin: the middle cell of the floor row; face: the way a walker leaves the opening [x, z]
 * @example hallGate({cx: 0, cz: 0, L: 10, tx: 0, tz: -1}) // {axis: "z", origin: [11, 10, 0], face: [-1, 0]}
 */
export function hallGate({cx, cz, L, tx, tz}) {
  const alongZ = Math.abs(tz) >= Math.abs(tx), side = alongZ ? [HALL.gate, 0] : [0, HALL.gate];
  return {axis: alongZ ? "z" : "x", origin: [cx + side[0], L, cz + side[1]], face: alongZ ? [-1, 0] : [0, -1]};
}

/** Command. Stamps the ring of a gate (`hallGate`) into a column. */
export function drawGate(b, gate) {
  for (const [a, row] of RING_CELLS) { const [x, y, z] = cellOf(gate, a, row); b.set(x, y, z, ID.gate_ring); }
}

/**
 * Pure function. The residents of the stops (vast/residents.js): who stands where and what they say. A resident is plain data. `spot` is the feet of the resident (the cell over the deck).
 *
 * @param {Record<string, {cx: number, cz: number, L: number}>} frames - by stop: tower, grotto, hall, arrivals
 * @returns {object[]}
 */
export function residentsOf(frames) {
  const at = (f, dx, dz) => [f.cx + dx, f.L + 1, f.cz + dz], mk = (id, name, job, tunic, spot, lines) => ({id, name, job, tunic, spots: {home: spot}, routine: [], lines: {any: lines}});
  return [
    mk("hell_tower", "Pip Ladderson", "Skygate guide", "#4a7ab0", at(frames.tower, 2, 3), ["Mind the clouds. The track goes right through them.", "Right click the rails or the car to get in. Shift gets you out.", "The deep end is a forge. Smoke, sparks, a lot of lava. All nice and fenced.", "Sit tight at the first drop. It is longer than it looks."]),
    mk("hell_grotto", "Moss Maple", "Grotto keeper", "#5a8a5a", at(frames.grotto, 5, 7), ["Welcome to the Glow Grotto. Half way down, and the mushrooms are free to look at.", "Stay in the car and it rolls on. Climb out and it waits for you here.", "The chest is for riders. Take a little, leave a little.", "Below us the rock runs out and the lava begins."]),
    mk("hell_smith", "Cinder Quill", "Emberdeep smith", "#b0452a", at(frames.hall, -5, -9), ["Forge, kiln, anvil. Warm work down here, and the lava never goes out.", "Brave of you to ride all the way down. Take a look in the chest.", "I made the rails myself. Mostly. A launch shaft carries the cars back up.", "The ride goes on if you stay seated. Or take the Return Gate."]),
    mk("hell_gate", "Warden Tallow", "Gate keeper", "#7a4a8a", at(frames.hall, 8, 4), ["The Return Gate takes you to the top of Skygate in one step. Right click it.", "Ride the rest, or step through. Both are fine.", "Do not drop anything into the lava. It does not give things back."]),
    mk("hell_arrivals", "Wren Waybill", "Arrivals clerk", "#c0a040", at(frames.arrivals, 3, 3), ["Back above ground. Hope the loops were kind.", "The tower is a short walk from here. Or a long walk, depending on you.", "Once more? The station is right there."]),
  ];
}

/**
 * Query. The scene of a course: every decision made once, and the draw functions.
 *
 * @param {object} gen - terrain (surfaceY, islandAt) @param {{track: import("../rails/track.js").Track, zones: object[], marks: Record<string, {s: number}>}} course
 * @param {(k: number) => import("../rails/track.js").Track} trackOf - the Track of segment k @param {number[][]} ranges - the sample ranges of the segments
 * @returns {{data: object, parts: object[], drawSegment: Function, drawDeepSite: Function}}
 */
export function hellScene(gen, course, ranges, trackOf) {
  const {track, marks} = course, top = p => gen.surfaceY(Math.floor(p[0]), Math.floor(p[2]));
  const ground = (x, z, y) => { const g = gen.surfaceY(x, z), isl = gen.islandAt(x, z); return isl && isl.top < y && isl.top > g ? isl.top : g; };
  const frames = {tower: stopFrame(track, 0), grotto: stopFrame(track, marks.grotto.s), hall: stopFrame(track, marks.terminal.s), arrivals: stopFrame(track, marks.end.s)};
  const mouthAt = (() => { for (let i = 0; i < track.n; i++) if (track.P[i][1] < top(track.P[i]) + MOUTH.before && track.P[i][1] < marks.crest.p[1] - 10 && i * track.h > marks.crest.s) return i; throw new Error("hell: the rails never go into the ground"); })();
  const mp = track.P[mouthAt], mt = track.T[mouthAt], ml = Math.hypot(mt[0], mt[2]) || 1, mouth = {x: mp[0], y: mp[1], z: mp[2], nx: -mt[2] / ml, nz: mt[0] / ml, top: Math.ceil(mp[1]), s: mouthAt * track.h};
  const gate = hallGate(frames.hall);
  const posts = postsOf(track, ground), under = underPosts(track);
  const railCells = new Set(); for (let i = 0; i * track.h < marks.lift.s + 40; i++) railCells.add(`${Math.floor(track.P[i][0])},${Math.floor(track.P[i][2])}`);
  const railNear = (x, z) => { for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (railCells.has(`${x + dx},${z + dz}`)) return true; return false; };
  const extras = [ // [rect, top (blocks over the highest row), draw]: the pieces that stand beside the rails, drawn by the segment that holds `s`
    {s: 0, rect: [frames.tower.cx - TOWER.half - 2, frames.tower.cz - TOWER.half - 2, frames.tower.cx + TOWER.half + 2, frames.tower.cz + TOWER.half + 2], top: frames.tower.L + 6, draw: b => { drawTower(b, frames.tower, railNear); drawStation(b, track, {from: 0, to: STATION}, true); }},
    {s: mouth.s, rect: [Math.floor(mouth.x - 8), Math.floor(mouth.z - 8), Math.ceil(mouth.x + 8), Math.ceil(mouth.z + 8)], top: mouth.top + MOUTH.over + 4, draw: b => drawMouth(b, mouth)},
    {s: marks.end.s, rect: [frames.arrivals.cx - 8, frames.arrivals.cz - 8, frames.arrivals.cx + 8, frames.arrivals.cz + 8], top: frames.arrivals.L + 6, draw: b => { drawStation(b, track, {from: marks.end.s, to: track.length}, true); }},
  ];
  const deepExtras = [
    {s: marks.grotto.s, draw: b => drawGrotto(b, frames.grotto)},
    {s: marks.terminal.s, draw: b => { drawHall(b, frames.hall); drawGate(b, gate); }},
  ];
  const inRange = (s, k) => s >= ranges[k][0] * track.h - 20 && s <= ranges[k][1] * track.h + 20;
  /** Command. Draws one segment of the course into a column: the stops that stand in it, then the bore, sealed, then the posts. */
  const drawSegment = (b, k, rows) => {
    for (const e of [...extras, ...deepExtras]) if (inRange(e.s, k)) e.draw(b);
    const seg = trackOf(k);
    carve(b, seg, (x, z) => Math.max(gen.surfaceY(x, z), gen.islandAt(x, z)?.top ?? -Infinity));
    sealBore(b, seg);
    drawPosts(b, posts.filter(p => p[0] >= b.x0 && p[0] <= b.x1 && p[1] >= b.z0 && p[1] <= b.z1));
    drawUnder(b, under);
    lightBore(b, seg, lampAt, LAMP_DROP, 0, track); // the rails in rock or in the dark hall were pitch black (the light along the ride was measured, tests/coaster_stream295.mjs)
    drawHoops(b, track, {...HELL_HOOPS, from: marks.loop2.s + HOOPS_AFTER_LOOP});
  };
  const data = {
    frames, mouth, gate, residents: residentsOf(frames),
    sky: {x: frames.tower.cx + 0.5, y: frames.tower.L + 1, z: frames.tower.cz + 0.5, yaw: frames.tower.yaw},
  };
  return {data, extras, drawSegment, ranges};
}
