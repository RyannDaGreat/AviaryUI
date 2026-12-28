/**
 * What stands on the giant mountain: a base camp village in the foothills, a marked trail with switchbacks, cairns, flag poles and signs
 * all the way to the summit, three camps (treeline, shelter, high camp), forest that shrinks with altitude, goats and deer, and a summit
 * marker with a flag on a tall pole (flags/). The terrain itself is in mountain.js.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {rng, lerp, smoothstep, clamp, hash3} from "../noise.js";
import {drawFlagpole, pickFlag} from "../flags/blocks.js";
import {makeFrame, levelTerrain, discTarget} from "../structures/kit.js";
import {FACE_STEP, yawToward, scatter, stampCells, buildPine, buildShrub, carveTrailCell, cellsAlong, drawCairn, drawSignPost, drawFlagString, FLAG_COLOURS} from "./common.js";
import {mountainConfig, angleDiff, shapeMountain, CORE_RADIUS, SUMMIT_FLAT, BELTS, PLAIN_RADIUS} from "./mountain.js";
import {MOUNTAIN_BASE_Y, MOUNTAIN_SUMMIT_Y, MOUNTAIN_RELIEF} from "./params.js";
import {drawCabin, drawTent, drawBench, drawCorral, rotForBack, pad} from "./lmbuild.js";
import {PLANNERS, VIEWS} from "./plan.js";
import {steepestFace, launchPlan, drawLaunchRamp} from "./summit.js";

/** Blocks the trail climbs per block of path, and the widest it may wander from the ridge it follows (radians). */
const TRAIL_GRADE = 0.2, TRAIL_SWING = 0.7;
/** Radial moves (blocks, negative is inward) the trail may make with each sideways step: enough to keep up with the steepest slope. */
const RADIAL_OFFSETS = [-1.5, -1, -0.5, 0, 0.5, 1];
/** Shortest and longest leg of a switchback (blocks), and the share of the distance to the summit a leg is long. */
const LEG_MIN = 18, LEG_MAX = 70, LEG_SHARE = 0.4;
/** Trail cells per drawing part, a cairn every this many cells, a flag pole, a sign. */
const RUN = 10, CAIRN_EVERY = 14, FLAG_EVERY = 31, SIGN_EVERY = 41;
/** A milestone (a stone post with a lantern and a plaque) stands where the trail climbs past every this many blocks of height. */
const MILESTONE_EVERY = 250;
/** Base camp sits this share of the core radius out; its pad has this radius and blend (blocks). */
const CAMP_OUT = 1.2, CAMP_PAD = 26, CAMP_BLEND = 10;
/** The camps up the trail: share of the relief at which each stands, and its name. */
const TRAIL_CAMPS = [{a: 0.22, name: "CAMP ONE", note: "LAST BIG TREES"}, {a: 0.48, name: "CAMP TWO", note: "STONE HUT. SHELTER."}, {a: 0.74, name: "HIGH CAMP", note: "SNOW FROM HERE"}];
/** Block count of tree attempts per column and the cover heights: trunk height at the foothills and at the treeline. */
const COVER_ATTEMPTS = 16, PINE_BASE = 17, PINE_TOP = 3;
/** Chance (0..1) per column that an animal is placed. */
const LIFE_CHANCE = 0.3;

/** Pure function. Facing vector of the dominant axis of a world vector, as a unit step. @example axisStep(5, -2) // [1, 0] */
export const axisStep = (dx, dz) => Math.abs(dx) >= Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];

/**
 * Pure function. What grows at a share `a` of the relief: a pine whose height shrinks toward the treeline, then low blobs, then flowers.
 *
 * @param {number} a - share of the relief
 * @param {number} roll - random 0..1 (does something grow here)
 * @param {number} pick - random 0..1 (which one)
 * @returns {{kind: "pine"|"shrub"|"plant", height?: number}|null}
 *
 * @example coverAt(0.02, 0.1, 0.5).kind // "pine"
 * @example coverAt(0.02, 0.1, 0.5).height > coverAt(0.3, 0.05, 0.5).height // true (trees shrink with height)
 * @example coverAt(0.9, 0.01, 0.5) // null
 */
export function coverAt(a, roll, pick) {
  if (a >= BELTS.meadow) return null;
  const treeShare = smoothstep(0.02, BELTS.smallPine, a);
  if (a < BELTS.smallPine && roll < lerp(0.36, 0.11, treeShare)) return {kind: "pine", height: Math.round(lerp(PINE_BASE, PINE_TOP, treeShare) + pick * 3)};
  if (a < BELTS.shrub) return roll < 0.5 ? {kind: "shrub"} : null;
  return roll < 0.4 ? {kind: "plant"} : null;
}

/** Query. Trees, shrubs and flowers over the mountain by altitude. */
function drawCover(b, gen, seed) {
  const nearX = x => x >= b.x0 - 4 && x <= b.x1 + 4, nearZ = z => z >= b.z0 - 4 && z <= b.z1 + 4;
  scatter(b, seed, 8921, COVER_ATTEMPTS, (x, z, r) => {
    const roll = r(), pick = r(), treeSeed = Math.floor(r() * 4294967296), flower = r();
    if (!nearX(x) || !nearZ(z)) return;
    const p = gen.profile(x, z);
    if (!p.lm?.noTrees || p.lm.glacier > 0.1) return;
    const cover = coverAt(p.lm.a + (pick - 0.5) * 0.04, roll, pick);
    if (!cover) return;
    const y = b.inside(x, z) ? b.groundAt(x, z) : gen.surfaceY(x, z);
    if (y <= SEA) return;
    const rnd = rng(treeSeed);
    if (cover.kind === "pine") stampCells(b, buildPine(cover.height, rnd), x, y + 1, z);
    else if (cover.kind === "shrub") stampCells(b, buildShrub(pick < 0.5 ? 1 : 0, ID.pine_leaves), x, y + 1, z);
    else if (b.inside(x, z)) b.set(x, y + 1, z, flower < 0.4 ? ID.flower_bluebell : flower < 0.7 ? ID.flower_frostbloom : ID.tallgrass);
  });
}

/** Command. One animal per chance: deer in the forest, goats on the rock. */
function drawLife(b, gen, seed) {
  const r = rng(b.x0 * 7919 + b.z0 * 104729 + seed);
  if (r() > LIFE_CHANCE) return;
  const x = b.x0 + Math.floor(r() * 16), z = b.z0 + Math.floor(r() * 16), p = gen.profile(x, z);
  if (!p.lm?.noTrees || p.lm.glacier > 0.2) return;
  const y = b.groundAt(x, z), a = p.lm.a, pick = r();
  if (y <= SEA || a > 0.85) return;
  const kind = a < BELTS.pine ? "deer" : a < BELTS.rock ? (pick < 0.5 ? "deer" : "goat") : "goat";
  b.spawn(kind, x + 0.5, y + 1, z + 0.5);
}

/**
 * Query. The smooth slope at a cell (no crags, no glacier), which is what the trail follows; the carving cuts through the crags. Inside the
 * foothill plain the shape alone gives it (no natural height needed), which keeps the walk of a real-size trail (tens of thousands of steps) fast.
 */
const trendAt = (gen, site, x, z) => {
  if (Math.hypot(x - site.x, z - site.z) < PLAIN_RADIUS) return shapeMountain(site, gen.seed, x, z, MOUNTAIN_BASE_Y).trend;
  const p = gen.profile(x, z);
  return p.lm?.trend ?? p.h;
};

/**
 * Query. The route up: world cells [x, y, z] from the base camp to the summit, climbing at a steady grade in switchbacks along one ridge arm.
 * Each step moves one block sideways along the slope, then picks the nearest radial offset whose smooth slope is at the trail's height.
 * The trail height is the grade times the path length, whatever the crags do: the carving cuts through bumps and bridges dips.
 *
 * @returns {{pts: number[][], turns: number[]}} the cells, and the indices where the trail turns back
 */
export function walkTrail(gen, site, start) {
  const cfg = mountainConfig(site), pts = [], turns = [];
  let [x, z] = start, dir = 1, y = gen.surfaceY(Math.round(x), Math.round(z)), arc = 0, inward = false;
  const reach = MOUNTAIN_SUMMIT_Y - 3, maxSteps = Math.ceil(2 * (MOUNTAIN_RELIEF / TRAIL_GRADE + CORE_RADIUS * 2));
  for (let step = 0; step <= maxSteps; step++) {
    const rx = x - site.x, rz = z - site.z, d = Math.hypot(rx, rz);
    if (d < SUMMIT_FLAT + 2) return {pts, turns};
    const ur = [rx / d, rz / d], ut = [-ur[1], ur[0]];
    y += inward ? 0 : TRAIL_GRADE;
    if (y >= reach) { inward = true; y = reach; }
    const moves = inward ? [[-ur[0], -ur[1]]] : RADIAL_OFFSETS.map(k => [dir * ut[0] + k * ur[0], dir * ut[1] + k * ur[1]]);
    let best = null, bestErr = Infinity;
    moves.forEach(([mx, mz], k) => {
      const err = Math.abs(trendAt(gen, site, Math.round(x + mx), Math.round(z + mz)) - y) + (RADIAL_OFFSETS.length - 1 - k) * 0.01;
      if (err < bestErr) { bestErr = err; best = [x + mx, z + mz]; }
    });
    [x, z] = best;
    pts.push([Math.round(x), Math.round(y), Math.round(z)]);
    arc++;
    const leg = clamp(d * LEG_SHARE, LEG_MIN, LEG_MAX), off = Math.abs(angleDiff(Math.atan2(rz, rx), cfg.trailAngle));
    if (!inward && (arc >= leg || off > TRAIL_SWING)) { dir = -dir; arc = 0; turns.push(pts.length - 1); }
  }
  throw new Error(`mountain trail of ${site.name} did not reach the summit in ${maxSteps} steps`);
}

/** Pure function. Sign text for a trail height. @example altitudeText(60, 32) // "28 BLOCKS ABOVE THE SEA" */
export const altitudeText = (y, sea) => `${Math.max(0, Math.round(y - sea))} BLOCKS ABOVE THE SEA`;

/**
 * Pure function. The milestone height passed between two trail cells, or null: the trail climbs past a multiple of `every` blocks above the sea.
 * @example milestoneBetween(1240, 1251, 32, 250) // 1250
 * @example milestoneBetween(1251, 1260, 32, 250) // null
 */
export const milestoneBetween = (y0, y1, sea, every) => {
  const a = Math.floor((y0 - sea) / every), b = Math.floor((y1 - sea) / every);
  return b > a && b > 0 ? b * every : null;
};

/** Pure function. Milestone plaque text. @example milestoneText(1250, 8848) // "1250 BLOCKS UP\n7598 TO THE SUMMIT" */
export const milestoneText = (height, summit) => `${height} BLOCKS UP\n${summit - height} TO THE SUMMIT`;

/** Query. The drawing parts of the trail: carved runs with cairns, flag poles, signs and landings at the turns. */
function trailParts(site, walked) {
  const parts = [], cells = cellsAlong(walked.pts), turnSet = new Set(walked.turns);
  const dirAt = i => { const a = cells[Math.max(0, i - 1)], c = cells[Math.min(cells.length - 1, i + 1)]; return [c[0] - a[0], c[2] - a[2]]; };
  const sideOf = i => { const [dx, dz] = dirAt(i), n = Math.hypot(dx, dz) || 1; return [Math.round(-dz / n * 3), Math.round(dx / n * 3)]; };
  for (let i = 0; i < cells.length; i += RUN) {
    const run = cells.slice(i, i + RUN + 1), xs = run.map(c => c[0]), zs = run.map(c => c[2]);
    const rect = [Math.min(...xs) - 7, Math.min(...zs) - 7, Math.max(...xs) + 7, Math.max(...zs) + 7];
    parts.push({rect, draw: b => {
      for (let k = 0; k < run.length; k++) {
        const [x, y, z] = run[k], idx = i + k, a = (y - MOUNTAIN_BASE_Y) / MOUNTAIN_RELIEF;
        carveTrailCell(b, x, y, z, {floor: a > 0.7 ? ID.packedsnow : ID.gravel, dir: dirAt(idx), post: idx % 6 === 0});
        const [sx, sz] = sideOf(idx);
        if (idx % CAIRN_EVERY === 7) drawCairn(b, x + sx, y + 1, z + sz, 2 + (idx % 3));
        if (idx % FLAG_EVERY === 19) {
          const colour = FLAG_COLOURS[(idx / FLAG_EVERY | 0) % FLAG_COLOURS.length];
          b.fill(x - sx, y + 1, z - sz, x - sx, y + 3, z - sz, ID.fence); b.set(x - sx, y + 4, z - sz, ID[`fluff_${colour}`]); b.set(x - sx + 1, y + 4, z - sz, ID[`fluff_${colour}`]);
        }
        if (idx % SIGN_EVERY === 27) drawSignPost(b, x + sx, y + 1, z + sz, 0, `${altitudeText(y, SEA)}\nSUMMIT STAYS UP`, "sign", 4.2, 1.3);
        const mile = idx > 0 ? milestoneBetween(cells[idx - 1][1], y, SEA, MILESTONE_EVERY) : null;
        if (mile !== null) { // a stone post with a lantern on top and the plaque beside it, across the path from the cairns
          b.fill(x - sx, y + 1, z - sz, x - sx, y + 3, z - sz, ID.stone_wall); b.set(x - sx, y + 4, z - sz, ID.lantern);
          drawSignPost(b, x - sx + Math.sign(sz), y + 1, z - sz - Math.sign(sx), 0, milestoneText(mile, MOUNTAIN_SUMMIT_Y - SEA), "plaque", 4, 1.4);
        }
        if (turnSet.has(idx)) {
          for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dz * dz <= 5 && b.inside(x + dx, z + dz)) { b.set(x + dx, y, z + dz, ID.polished); b.fill(x + dx, y + 1, z + dz, x + dx, y + 4, z + dz, 0, id => id !== 0); }
          if (b.inside(x - sx, z - sz)) { b.set(x - sx, y + 1, z - sz, ID.oak_planks_stair_n); b.set(x + sx, y + 1, z + sz, ID.lantern); }
        }
      }
    }});
  }
  return parts;
}

/** Command. A small camp: tents and a fire (and a hut when `hut`), levelled into the slope at a spot, with a sign. */
function drawCamp(b, camp) {
  const {x, z, L, rot} = camp, f = makeFrame(b, x, z, rot);
  levelTerrain(b, discTarget(x, z, L, 6, 5), 10);
  pad(b, f, -6, -5, 6, 5, L, ID.gravel, 8);
  drawTent(f, L, "orange", 5, 2);
  drawTent(makeFrame(b, f.wx(-5, 0), f.wz(-5, 0), f.rot), L, "blue", 5, 2);
  if (camp.hut) drawCabin(makeFrame(b, f.wx(6, -2), f.wz(6, -2), f.rot), L, {hw: 2, d: 5, wall: "stone_bricks", roof: "shingle_green", beam: "pine_log", wallH: 3});
  else drawTent(makeFrame(b, f.wx(5, 0), f.wz(5, 0), f.rot), L, "yellow", 5, 2);
  f.set(0, L + 1, 4, ID.campfire); f.set(-1, L + 1, 4, ID.stone_wall); f.set(1, L + 1, 4, ID.stone_wall);
  drawBench(f, -3, L, 6, 0);
  drawFlagpole((pu, py, pv, id) => f.set(pu, py, pv, id), ID, 3, L + 1, 5, CAMP_POLE, pickFlag(hash3(FLAG_SALT, x, L, z)));
  drawSignPost(b, f.wx(-1, 9), L + 1, f.wz(-1, 9), f.face(0), `${camp.name}\n${camp.note}`, "sign", 4, 1.6);
}

/** Query. A camp spot beside the trail cell index i: aside by 9 blocks toward the lower slope; front toward the trail. */
function campBeside(gen, site, cells, i) {
  const [x, y, z] = cells[i], rx = x - site.x, rz = z - site.z, d = Math.hypot(rx, rz) || 1;
  const cx = Math.round(x + rx / d * 9), cz = Math.round(z + rz / d * 9), [sx, sz] = axisStep(rx / d, rz / d);
  return {x: cx, z: cz, L: y, rot: rotForBack(sx, sz)};
}

/** Command. The base camp village: a mess hall, cabins, tents round a fire, a goat pen, supplies, flags and a trailhead arch. */
function drawBaseCamp(b, camp, site) {
  const {x, z, L, rot} = camp, f = makeFrame(b, x, z, rot), at = (u, v) => makeFrame(b, f.wx(u, v), f.wz(u, v), f.rot);
  levelTerrain(b, discTarget(x, z, L, CAMP_PAD, CAMP_BLEND), 14);
  pad(b, f, -8, -6, 8, 6, L, ID.gravel, 8);
  drawCabin(at(0, 12), L, {hw: 6, d: 9, wall: "pine_planks", roof: "shingle_green", beam: "pine_log", wallH: 4, floor: "oak_planks"});
  for (const [u, v] of [[-15, 9], [15, 9], [-15, 18], [15, 18]]) drawCabin(at(u, v), L, {hw: 3, d: 6, wall: "oak_planks", roof: "shingle_green", beam: "pine_log"});
  [["orange", -14, -8], ["blue", -7, -11], ["yellow", 7, -11], ["red", 14, -8]].forEach(([c, u, v]) => drawTent(at(u, v), L, c, 5, 2));
  f.set(0, L + 1, 0, ID.campfire); for (const [u, v] of [[-1, 0], [1, 0], [0, -1]]) f.set(u, L + 1, v, ID.stone_wall);
  drawBench(f, -4, L, -2, 0); drawBench(f, 3, L, -2, 0); drawBench(f, -4, L, 3, 2); drawBench(f, 3, L, 3, 2);
  drawCorral(at(-22, 4), L, 4, 6, "goat");
  for (const [u, v, id] of [[8, 4, ID.crate], [9, 4, ID.barrel], [8, 5, ID.barrel], [9, 5, ID.crate]]) f.set(u, L + 1, v, id);
  // prayer flags between the cabin roofs and two poles
  drawFlagString(b, [f.wx(-20, -2), L, f.wz(-20, -2)], [f.wx(20, -2), L, f.wz(20, -2)], 7);
  drawFlagString(b, [f.wx(-12, 14), L + 5, f.wz(-12, 14)], [f.wx(12, 14), L + 5, f.wz(12, 14)], 3);
  // trailhead arch: two posts, a crossbeam and the sign
  for (const u of [-3, 3]) f.fill(u, L + 1, -8, u, L + 5, -8, ID.pine_log);
  f.fill(-3, L + 6, -8, 3, L + 6, -8, ID.pine_log);
  [["us", -5], ["rainbow", 5]].forEach(([design, u]) => drawFlagpole((pu, py, pv, id) => f.set(pu, py, pv, id), ID, u, L + 1, -6, TRAILHEAD_POLE, design)); // flags each side of the arch
  drawSignPost(b, f.wx(0, -9), L + 1, f.wz(0, -9), f.face(0), `${site.name.toUpperCase()}\nBASE CAMP\nSUMMIT ${MOUNTAIN_SUMMIT_Y - SEA} BLOCKS ABOVE THE SEA`, "sign", 6.6, 2.8);
  f.spawn("gnome", 0, L + 1, 4); f.spawn("gnome", -8, L + 1, 10); f.spawn("gnome", 8, L + 1, 12);
}

/** Flagpoles (cells, the flag top included): the summit, the base camp's trailhead, the camps up the trail; salt of the summit's flag pick. */
const SUMMIT_POLE = 9, TRAILHEAD_POLE = 7, CAMP_POLE = 6, FLAG_SALT = 4409;

/** Command. The summit: a stone dais, a cairn ring (open on the side of the launch ramp, `rampFace`), a tall flag pole and the summit sign. */
function drawSummit(b, site, rampFace) {
  const x = site.x, z = site.z, y = MOUNTAIN_SUMMIT_Y;
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dz * dz <= 12 && b.inside(x + dx, z + dz)) {
    b.set(x + dx, y, z + dz, ID.polished); b.fill(x + dx, y + 1, z + dz, x + dx, y + 6, z + dz, 0, id => id !== 0);
  }
  drawFlagpole((px, py, pz, id) => b.set(px, py, pz, id), ID, x, y + 1, z, SUMMIT_POLE, pickFlag(hash3(FLAG_SALT, x, y, z)));
  for (const [dx, dz] of [[-3, 0], [3, 0], [0, 3], [0, -3]]) if (dx !== FACE_STEP[rampFace][0] * 3 || dz !== FACE_STEP[rampFace][1] * 3) drawCairn(b, x + dx, y + 1, z + dz, 3);
  drawSignPost(b, x - 2, y + 1, z + 2, 0, `SUMMIT\n${site.name.toUpperCase()}\n${y - SEA} BLOCKS ABOVE THE SEA`, "plaque", 7.4, 2.6);
  b.prop("poi", x + 0.5, y + 1, z + 0.5, {type: "wonder", name: `${site.name} summit`});
}

/** Query. The mountain plan: {parts}. */
export function planMountain(gen, site) {
  const parts = [], seed = gen.seed, cfg = mountainConfig(site);
  const footprint = [site.x - site.radius, site.z - site.radius, site.x + site.radius, site.z + site.radius];
  parts.push({rect: footprint, draw: b => { drawCover(b, gen, seed); drawLife(b, gen, seed); }});
  // base camp
  const campX = Math.round(site.x + Math.cos(cfg.trailAngle) * CORE_RADIUS * CAMP_OUT), campZ = Math.round(site.z + Math.sin(cfg.trailAngle) * CORE_RADIUS * CAMP_OUT);
  const campL = gen.surfaceY(campX, campZ), [bx, bz] = axisStep(campX - site.x, campZ - site.z), camp = {x: campX, z: campZ, L: campL, rot: rotForBack(bx, bz)};
  const reach = CAMP_PAD + CAMP_BLEND + 14;
  parts.push({rect: [campX - reach, campZ - reach, campX + reach, campZ + reach], draw: b => drawBaseCamp(b, camp, site)});
  // the trail starts at the arch, 10 blocks in front of the camp
  const start = [campX - bx * 10, campZ - bz * 10], walked = walkTrail(gen, site, start), cells = cellsAlong(walked.pts);
  parts.push(...trailParts(site, walked));
  // camps up the trail
  for (const spec of TRAIL_CAMPS) {
    const i = cells.findIndex(c => (c[1] - MOUNTAIN_BASE_Y) / MOUNTAIN_RELIEF >= spec.a);
    if (i < 0) continue;
    const spot = campBeside(gen, site, cells, i), r = 18;
    spot.name = spec.name; spot.note = spec.note; spot.hut = spec.a > 0.4 && spec.a < 0.6;
    parts.push({rect: [spot.x - r, spot.z - r, spot.x + r, spot.z + r], draw: b => drawCamp(b, spot)});
  }
  // summit, and the launch ramp down its steepest side (not where the trail comes up)
  const top = walked.pts[walked.pts.length - 1], [ax, az] = axisStep(top[0] - site.x, top[2] - site.z), arrival = FACE_STEP.findIndex(([dx, dz]) => dx === ax && dz === az);
  const groundAt = (x, z) => gen.surfaceY(Math.round(x), Math.round(z)), rampFace = steepestFace(groundAt, site.x, site.z, [arrival]), ramp = launchPlan(site.x, site.z, MOUNTAIN_SUMMIT_Y, rampFace, groundAt);
  parts.push({rect: [site.x - 8, site.z - 8, site.x + 8, site.z + 8], draw: b => drawSummit(b, site, rampFace)});
  parts.push({rect: ramp.rect, draw: b => drawLaunchRamp(b, ramp, MOUNTAIN_SUMMIT_Y)});
  return {parts};
}

PLANNERS.mountain = planMountain;
/** The base camp trail head, looking up at the summit. */
VIEWS.mountain = (gen, site) => {
  const cfg = mountainConfig(site), x = Math.round(site.x + Math.cos(cfg.trailAngle) * CORE_RADIUS * (CAMP_OUT - 0.18)), z = Math.round(site.z + Math.sin(cfg.trailAngle) * CORE_RADIUS * (CAMP_OUT - 0.18));
  return {x: x + 0.5, y: gen.surfaceY(x, z) + 1, z: z + 0.5, yaw: yawToward(site.x - x, site.z - z), pitch: 0.35, exact: true};
};
