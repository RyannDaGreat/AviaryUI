/**
 * The plan of a civil airport (natural kind `airport`, new worlds only: ERA_AIRPORT). Two ways it comes to be:
 *   - beside a city: a city cell holds an airport with a chance, on flat land 260 to 310 blocks from the city's middle, turned so its forecourt faces the city, with an access road
 *     (the spur) straight from the car park to the end of one of the city's streets;
 *   - alone: a cell with no city holds one, rarely, on flat land (a road-less airfield with its own forecourt lane).
 * A site is judged on the ground it will really stand on: every sample over the pad must be dry land, no bay, canyon, island or landmark, within SITE_RANGE of one another, and the
 * ground round the pad must be within what the skirt (a slope of SKIRT.slope per block over SKIRT.reach) can join; it must not touch a claim of an earlier kind (structures/claims.js),
 * a fixed site or a road. The pad is levelled to the median of the samples, filled to solid ground below, and joined to the land by the skirt (layout.js SKIRT), so nothing hovers and
 * nothing is bulldozed. A pure function of the seed and the cell, as every plan.
 */
import {BIOME} from "../biomes.js";
import {SEA} from "../constants.js";
import {hash3, rng} from "../noise.js";
import {atLeast, ERA_AIRPORT} from "../world/era.js";
import {median, growRect, rotateOffset, makeFrame, levelTerrain, localRect, Y_MAX} from "../structures/kit.js";
import {gradeTarget} from "../structures/grade.js";
import {claimedBy, footprintOf} from "../structures/claims.js";
import {touchesFixedSiteIn} from "../universe/fixedboxes.js";
import {B} from "./blocks.js";
import {PAD, RUNWAY, SKIRT, APPROACH, ARRIVAL, runwayNumbers, padDistance} from "./layout.js";
import {airportName, inspectLine} from "./lore.js";
import {drawRunway, drawRunwayLights, drawTaxiways, drawApron, drawForecourt, drawShuttle, drawWindsock, drawApproach, drawSigns} from "./draw.js";
import {drawTerminal} from "./terminal.js";
import {drawHangars, drawTower, drawFuel, drawApronLife} from "./buildings.js";

/** The grid: the same 600 block cell as the cities (so a city cell finds its city with `at`), the chance a city has an airport beside it, and the chance a cell with no city holds one alone. Salt of the rolls. */
export const GRID = {cell: 600, cityChance: 0.6,  aloneChance: 0.12, salt: 7961};
/** Tries per cell; how far a plan reaches out of its cell (blocks): the anchor is up to SPUR_D.max from a city that stands inside the cell, and the plan is up to 152 wide round it; the margin an airport alone keeps from its cell's edge (the plan reaches at most 152 from the anchor: the pad's back edge and its skirt). */
const TRIES = {city: 1500, alone: 200},  REACH = 320, ALONE_MARGIN = 160;
/** The most the ground may differ over the pad (blocks): a gentle slope is cut and filled; more is a hill the site would have to carve. */
const SITE_SPREAD = 14, SITE_RANGE = 40, SPREAD_LOW = 0.1, SPREAD_HIGH = 0.9; // the middle 80% of the pad samples within SITE_SPREAD, all within SITE_RANGE: the rest is cut or filled by the levelling
/** Samples over the pad: spacing along u and along v. Samples on the skirt: spacing along the ring. */
const SAMPLE_U = 12, SAMPLE_V = 14, RING_STEP = 10;
/** The most extra height the natural ground may keep over the skirt's slope at a ring sample (blocks): what the join may still step. */
const JOIN_SLACK = 5;
/** Biomes an airport never stands in. */
const AVOID = [BIOME.PEAKS, BIOME.BAY]; // micro biomes (sinkhole, crater, oasis) are left to the range check: a pad over a pit fails it
/** The pad's lowest and highest level: it needs SEA + 2 of dry ground, and the tower and its mast must fit under the world's lid. */
const L_MIN = SEA + 2, L_MAX = Y_MAX - 32;
/** Blocks cleared above the levelled ground: over the pad (the tower is 32 high), and over the spur's corridor (a road needs a free lane). */
const CLEAR_ABOVE = 40, CLEAR_SPUR = 6;
/** The access road (spur) to a city: the distance from the airport's middle to the city's middle (a range), where it ends (distance from the city's middle: just past the outer street, 77), the lines it may follow (offsets from the city's middle along the street grid, city.js PITCH). */
const SPUR_D = {min: 262, max: 400}, SPUR_END = 80, STREET_LINES = [-77, -55, -33, -11, 11, 33, 55, 77];
/** Half width of the spur's road and of its graded verge, and the reach of its embankment (the same grade as the skirt, steeper: 0.5). */
const SPUR = {half: 2, verge: 3, reach: 10, slope: 0.5, lampEvery: 18, sampleEvery: 8, maxOff: 10, grade: 1 / 3};
/** Blocks round the pad that a road of the world may not touch (a road through the runway). */
const ROAD_CLEAR = 10;
/** The wall check (wallMadeBy): the sample spacing and the step between samples that counts as a wall (a walker climbs 1 block and jumps 1.25: over 4 blocks of ground a step of 6 is a cliff). */
const WALL_STRIDE = 4, WALL_STEP = 6;

/** Pure function. The world rectangle of a local rectangle of a plan placed at (x, z) turned rot. */
const worldRect = (x, z, rot, [u0, v0, u1, v1]) => localRect(x, z, rot, u0, v0, u1, v1);
/** Pure function. The local (u, v) of a world cell of a frame at (x, z) turned `rot` quarter turns. */
const toLocal = (x, z, rot, wx, wz) => rotateOffset(wx - x, wz - z, (4 - rot) & 3);

/**
 * Pure function. The world position of the local point (u, v) of a plan.
 * @example localToWorld({x: 100, z: 50, rot: 0}, 3, -4) // [103, 46]
 * @example localToWorld({x: 100, z: 50, rot: 1}, 3, -4) // [104, 53]
 */
export const localToWorld = (plan, u, v) => { const [dx, dz] = rotateOffset(u, v, plan.rot); return [plan.x + dx, plan.z + dz]; };

/**
 * Pure function. The `levelTerrain` target of the airport: the pad's level L inside the pad, then the natural ground held within SKIRT.slope per block of distance from L (so it joins the land
 * gently), and the spur's corridor when there is one. Null where the ground stays as it is.
 *
 * @param {{x: number, z: number, rot: number, L: number, spur: object|null}} p
 * @returns {(x: number, z: number, g: number) => (number|null)}
 */
export function airportTarget(p) {
  return (wx, wz, g) => {
    const [u, v] = toLocal(p.x, p.z, p.rot, wx, wz), d = padDistance(u, v);
    if (d === 0) return p.L;
    const road = p.spur ? spurTarget(p.spur, u, v, g) : null; // the spur's corridor wins where it crosses the skirt: the road must be level
    const t = road ?? (d <= SKIRT.reach ? gradeTarget(p.L, g, d, SKIRT.slope) : g);
    return t === g ? null : t;
  };
}

/** Pure function. The `levelTerrain` target of the spur's corridor alone (the part that levels the stretch outside the pad's skirt). */
export const spurOnlyTarget = p => (wx, wz, g) => {
  const [u, v] = toLocal(p.x, p.z, p.rot, wx, wz), t = spurTarget(p.spur, u, v, g);
  return t === null || t === g ? null : t;
};

/**
 * Pure function. The spur's graded height at local (u, v), or null when the cell is not in its corridor: the road level in the verge, graded to the natural ground over the embankment.
 * The road's level runs straight from the pad's level at the car park to the city's level at the end.
 *
 * @param {{L: number, endLevel: number, vEnd: number}} s - spur: pad level, level at the far end, and the local v of the far end (negative)
 * @returns {number|null}
 */
export function spurTarget(s, u, v, g) {
  if (v >= PAD.v0 || v < s.vEnd) return null;
  const across = Math.abs(u);
  if (across > SPUR.verge + SPUR.reach) return null;
  const level = spurLevel(s, v);
  return across <= SPUR.verge ? level : gradeTarget(level, g, across - SPUR.verge, SPUR.slope);
}

/**
 * Pure function. The road's level at local v along the spur: the levels of `s.levels` (one per SPUR.sampleEvery blocks from the pad's edge), joined by straight runs; a straight line
 * from the pad's level to the far end's level when the spur has no levels.
 * @example spurLevel({L: 60, endLevel: 64, vEnd: -212}, PAD.v0) // 60
 * @example spurLevel({L: 60, endLevel: 64, vEnd: -212}, -212) // 64
 * @example spurLevel({L: 60, endLevel: 64, vEnd: -212, levels: [60, 62, 62, 64]}, PAD.v0 - 1 - SPUR.sampleEvery) // 62
 */
export function spurLevel(s, v) {
  if (!s.levels) return Math.round(s.L + (s.endLevel - s.L) * Math.min(1, Math.max(0, (PAD.v0 - v) / (PAD.v0 - s.vEnd))));
  const t = Math.min(s.levels.length - 1, Math.max(0, (PAD.v0 - 1 - v) / SPUR.sampleEvery)), i = Math.min(s.levels.length - 2, Math.floor(t));
  return Math.round(s.levels[i] + (s.levels[i + 1] - s.levels[i]) * (t - i));
}

/**
 * Pure function. The road's levels along a spur: the ground heights `raw` (one per SPUR.sampleEvery blocks from the pad's level `start` to the city's level `end`), held to a grade of
 * SPUR.grade per block and to the band from which both ends can still be reached.
 * @returns {number[]|null} null when the two ends are too far apart in height for the length
 * @example roadLevels([50, 50, 50, 50, 50], 50, 50) // [50, 50, 50, 50, 50]
 * @example roadLevels([60, 60], 60, 200) // null (140 blocks of height in 8 blocks of road)
 */
export function roadLevels(raw, start, end) {
  const n = raw.length - 1, reach = SPUR.grade * SPUR.sampleEvery;
  if (Math.abs(start - end) > reach * n) return null;
  const out = [start];
  for (let i = 1; i <= n; i++) {
    const lo = Math.max(start - reach * i, end - reach * (n - i)), hi = Math.min(start + reach * i, end + reach * (n - i));
    const stepped = Math.min(out[i - 1] + reach, Math.max(out[i - 1] - reach, raw[i]));
    out.push(Math.min(hi, Math.max(lo, stepped)));
  }
  return out;
}

/** Command. The access road: black paving 5 wide with a white dash down the middle, a lamp post every few blocks, on the graded levels. */
function drawSpur(b, f, s) {
  const x0 = f.wx(-SPUR.verge, s.vEnd), z0 = f.wz(-SPUR.verge, s.vEnd);
  if (!b.hits([Math.min(x0, f.wx(SPUR.verge, PAD.v0)) - 1, Math.min(z0, f.wz(SPUR.verge, PAD.v0)) - 1, Math.max(x0, f.wx(SPUR.verge, PAD.v0)) + 1, Math.max(z0, f.wz(SPUR.verge, PAD.v0)) + 1])) return;
  for (let v = PAD.v0 - 1; v >= s.vEnd; v--) {
    const y = spurLevel(s, v);
    for (let u = -SPUR.half; u <= SPUR.half; u++) f.set(u, y, v, B.concrete_black);
    if ((PAD.v0 - v) % 8 < 4) f.set(0, y, v, B.tile_white);
    if ((PAD.v0 - v) % SPUR.lampEvery === 0) { f.fill(SPUR.half + 1, y + 1, v, SPUR.half + 1, y + 3, v, B.lamp_post); f.fill(-SPUR.half - 1, y + 1, v, -SPUR.half - 1, y + 3, v, B.lamp_post); }
  }
}

/**
 * Pure function. The values from a to b in steps of s, ending exactly at b.
 * @example steps(0, 10, 4) // [0, 4, 8, 10]
 * @example steps(0, 8, 4) // [0, 4, 8]
 */
export const steps = (a, b, s) => { const out = []; for (let t = a; t < b; t += s) out.push(t); out.push(b); return out; };

/** Query. The ground over a site: every sample of the pad and of the rings round it, or null when a sample is not fit. @returns {{pad: number[], rings: {y: number, d: number}[], sky: number[]}|null} */
function surveyGround(gen, x, z, rot, spur) {
  const pad = [], rings = [], sky = [], fit = (u, v, dry) => {
    const [dx, dz] = rotateOffset(u, v, rot), wx = x + dx, wz = z + dz, p = gen.profile(wx, wz);
    if (p.lm || (dry && AVOID.includes(p.biome))) return null;
    const y = gen.surfaceY(wx, wz);
    if (p.isl) sky.push(p.isl.bot); // judged against the pad level: an island in the cleared air is a conflict, a higher one is left alone
    return dry && y < SEA + 2 ? null : y; // only the pad must be dry: the skirt may run down into water, where it builds a shore
  };
  for (const u of steps(PAD.u0, PAD.u1, SAMPLE_U)) for (const v of steps(PAD.v0, PAD.v1, SAMPLE_V)) { const y = fit(u, v, true); if (y === null) return null; pad.push(y); }
  const sorted = [...pad].sort((a, b) => a - b), at = q => sorted[Math.floor(q * (sorted.length - 1))];
  if (sorted.at(-1) - sorted[0] > SITE_RANGE || at(SPREAD_HIGH) - at(SPREAD_LOW) > SITE_SPREAD) return null;
  for (const d of [SKIRT.reach / 2, SKIRT.reach]) {
    const [u0, v0, u1, v1] = [PAD.u0 - d, PAD.v0 - d, PAD.u1 + d, PAD.v1 + d];
    for (const u of steps(u0, u1, RING_STEP)) for (const v of [v0, v1]) { const y = fit(u, v); if (y === null) return null; rings.push({y, d}); }
    for (const v of steps(v0, v1, RING_STEP)) for (const u of [u0, u1]) { const y = fit(u, v); if (y === null) return null; rings.push({y, d}); }
  }
  return {pad, rings, sky};
}

/** Query. Whether a road of the world runs through the pad (a sample every 4 blocks along each of its lines, within ROAD_CLEAR of the pad rectangle). */
function roadThrough(near, padRect) {
  const wide = growRect(padRect, ROAD_CLEAR);
  for (const plan of near("road", wide)) for (const line of plan.lines) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
    for (let k = 0; k <= n; k++) { const px = ax + (bx - ax) * k / n, pz = az + (bz - az) * k / n; if (px >= wide[0] && px <= wide[2] && pz >= wide[1] && pz <= wide[3]) return true; }
  }
  return false;
}

/**
 * Query. The plan of an airport whose runway middle is (x, z), turned `rot`, with its pad at level L. The parts: levelling, paving, lights, the terminal, hangars, tower, fuel depot, apron life,
 * signs and, outside the pad, the approach lights and the spur.
 *
 * @param {object} gen @param {{x: number, z: number, rot: number, L: number, city?: boolean, spur?: object|null}} o
 */
export function planAirport(gen, {x, z, rot, L, city = false, spur = null}) {
  const name = airportName(gen.seed, x, z), numbers = runwayNumbers(rot), p = {x, z, rot, L, spur};
  const padRect = worldRect(x, z, rot, [PAD.u0, PAD.v0, PAD.u1, PAD.v1]), claim = worldRect(x, z, rot, [PAD.u0 - SKIRT.reach, PAD.v0 - SKIRT.reach, PAD.u1 + SKIRT.reach, PAD.v1 + SKIRT.reach]);
  const strip = dir => worldRect(x, z, rot, dir < 0 ? [RUNWAY.u0 - APPROACH.count * APPROACH.spacing - 3, -APPROACH.bar - 1, RUNWAY.u0, APPROACH.bar + 1] : [RUNWAY.u1, -APPROACH.bar - 1, RUNWAY.u1 + APPROACH.count * APPROACH.spacing + 3, APPROACH.bar + 1]);
  const frame = b => makeFrame(b, x, z, rot), local = (u0, v0, u1, v1) => worldRect(x, z, rot, [u0, v0, u1, v1]);
  const part = (rect, draw) => ({rect, draw});
  const parts = [
    part(claim, b => levelTerrain(b, airportTarget(p), CLEAR_ABOVE)),
    part(padRect, b => { const f = frame(b); drawRunway(f, L); drawTaxiways(f, L); drawApron(f, L); drawForecourt(f, L); drawWindsock(f, L); }),
    part(padRect, b => { const f = frame(b); drawRunwayLights(f, L); drawShuttle(f, L, city); drawSigns(f, L, name); }),
    part(local(-48, -86, 48, -42), b => drawTerminal(frame(b), L, hash3(gen.seed, x, z, GRID.salt))),
    part(local(-92, -56, 92, -28), b => { const f = frame(b); drawHangars(f, L); drawApronLife(f, L); }),
    part(local(46, -84, 92, -56), b => { const f = frame(b); drawTower(f, L); drawFuel(f, L); }),
    part(strip(-1), b => drawApproach(b, frame(b), -1)), part(strip(1), b => drawApproach(b, frame(b), 1)),
  ];
  let rect = growRect(claim, 0);
  for (const r of [strip(-1), strip(1)]) rect = [Math.min(rect[0], r[0]), Math.min(rect[1], r[1]), Math.max(rect[2], r[2]), Math.max(rect[3], r[3])];
  if (spur) {
    const r = worldRect(x, z, rot, [-SPUR.verge - SPUR.reach, spur.vEnd, SPUR.verge + SPUR.reach, PAD.v0 - 1]);
    parts.push(part(r, b => levelTerrain(b, spurOnlyTarget(p), CLEAR_SPUR)), part(r, b => drawSpur(b, frame(b), spur)));
    rect = [Math.min(rect[0], r[0]), Math.min(rect[1], r[1]), Math.max(rect[2], r[2]), Math.max(rect[3], r[3])];
  }
  const [ax, az] = localToWorld(p, ARRIVAL.u, ARRIVAL.v), [fx, fz] = rotateOffset(0, 1, rot); // the visitor looks along +v: into the terminal and out to the runway
  const view = {x: ax + 0.5, y: L + 1, z: az + 0.5, yaw: Math.atan2(-fx, -fz), pitch: 0.05};
  return {kind: "airport", type: "airport", name, x, z, rot, L, centre: [x, z], rect, view, pad: padRect, numbers, city, spur, inspect: inspectLine(name, numbers), parts};
}

/** Query. The plan of an airport at a candidate anchor, or null when the site does not fit (see the header). `spur` is {endLevel, vEnd} or null. */
function tryAnchor(gen, near, x, z, rot, spur) {
  const ground = surveyGround(gen, x, z, rot, spur);
  if (!ground) return null;
  const L = median(ground.pad);
  if (L < L_MIN || L > L_MAX || ground.sky.some(bot => bot <= L + CLEAR_ABOVE)) return null;
  if (ground.rings.some(r => Math.abs(r.y - L) > r.d * SKIRT.slope + JOIN_SLACK)) return null; // the skirt could not join the land
  const withSpur = spur && spurFits(gen, x, z, rot, L, spur);
  if (spur && !withSpur) return null;
  const plan = planAirport(gen, {x, z, rot, L, city: !!spur, spur: withSpur ?? null}), wide = growRect(plan.rect, 3);
  if (near("city", growRect(plan.pad, SKIRT.reach)).length) return null; // the spur may run into the city's streets (airport+city is exempt in claims.js), the pad may not stand in it
  if (footprintOf(plan).some(r => roadThrough(near, r)) || touchesFixedSiteIn(gen.seed, wide)) return null;
  if (claimedBy(gen, "airport", footprintOf(plan)).length) return null;
  return wallMadeBy(gen, plan) ? null : plan;
}

/**
 * Query. Whether the levelling makes a wall: over the footprint's levelled ground, two samples WALL_STRIDE apart whose graded heights differ by more than WALL_STEP and by more than the natural
 * ground does (a cut through a natural cliff leaves one). The rings of the survey are too far apart to see it.
 */
function wallMadeBy(gen, plan) {
  const target = airportTarget(plan), at = (x, z) => { const g = gen.surfaceY(x, z); return [target(x, z, g) ?? g, g]; };
  const [x0, z0, x1, z1] = growRect(plan.parts[0].rect, WALL_STRIDE * 3); // the levelling part (the pad and its skirt) and the land just outside it, where the skirt ends
  for (let z = z0; z + WALL_STRIDE <= z1; z += WALL_STRIDE) for (let x = x0; x + WALL_STRIDE <= x1; x += WALL_STRIDE) {
    const [t, g] = at(x, z);
    for (const [nx, nz] of [[x + WALL_STRIDE, z], [x, z + WALL_STRIDE]]) {
      const [tn, gn] = at(nx, nz);
      if (Math.abs(t - tn) > WALL_STEP && Math.abs(t - tn) > Math.abs(g - gn) + WALL_STEP / 2) return true;
    }
  }
  return false;
}

/**
 * Query. The spur with its road levels when its corridor fits the land: dry, a road within SPUR.grade that stays within SPUR.maxOff of the ground at every sample. Null when it does not.
 * @returns {{L: number, endLevel: number, vEnd: number, levels: number[]}|null}
 */
function spurFits(gen, x, z, rot, L, spur) {
  const raw = [];
  for (let v = PAD.v0 - 1; v > spur.vEnd - SPUR.sampleEvery; v -= SPUR.sampleEvery) {
    const gs = [-SPUR.verge, 0, SPUR.verge].map(u => {
      const [dx, dz] = rotateOffset(u, v, rot), wx = x + dx, wz = z + dz;
      return gen.profile(wx, wz).lm ? null : gen.surfaceY(wx, wz);
    });
    if (gs.some(g => g === null || g < SEA + 2)) return null;
    raw.push(median(gs));
  }
  const levels = roadLevels(raw, L, spur.endLevel);
  if (!levels || levels.some((y, i) => Math.abs(y - raw[i]) > SPUR.maxOff)) return null;
  return {L, endLevel: spur.endLevel, vEnd: spur.vEnd, levels};
}

/** Query. The airport of a grid cell: beside the cell's city, or alone, or null. */
function planNaturalAirport(gen, ix, iz, near, at) {
  if (!atLeast(gen, ERA_AIRPORT)) return null;
  const rnd = rng(hash3(gen.seed, ix, iz, GRID.salt)), city = at("city", ix, iz);
  if (rnd() >= (city ? GRID.cityChance : GRID.aloneChance)) return null;
  for (let t = 0; t < (city ? TRIES.city : TRIES.alone); t++) {
    if (city) {
      const rot = Math.floor(rnd() * 4), d = SPUR_D.min + Math.floor(rnd() * (SPUR_D.max - SPUR_D.min + 1)), line = STREET_LINES[Math.floor(rnd() * STREET_LINES.length)];
      const [toX, toZ] = rotateOffset(0, -1, rot), [cx, cz] = city.centre; // the way the forecourt faces: toward the city
      const x = toX === 0 ? cx + line : cx - toX * d, z = toZ === 0 ? cz + line : cz - toZ * d;
      const plan = tryAnchor(gen, near, x, z, rot, {endLevel: city.level, vEnd: -(d - SPUR_END)});
      if (plan) return plan;
    } else {
      const span = GRID.cell - 2 * ALONE_MARGIN, x = ix * GRID.cell + ALONE_MARGIN + Math.floor(rnd() * (span + 1)), z = iz * GRID.cell + ALONE_MARGIN + Math.floor(rnd() * (span + 1));
      const plan = tryAnchor(gen, near, x, z, Math.floor(rnd() * 4), null);
      if (plan) return plan;
    }
  }
  return null;
}

/** The natural kind (structures/kinds.js). */
export const AIRPORT_KIND = {name: "airport", cell: GRID.cell, reach: REACH, plan: planNaturalAirport};

/**
 * Query. The plan of a forced `airport` request {x, z, rot?, L?, city?: {x, z, level}}: the pad is levelled to `L` (the median ground under it by default) and joined to the land by the
 * skirt. With `city` (its middle and level) the access road runs straight from the car park toward that point and ends 80 blocks short of it.
 */
export function forcedAirport(gen, req) {
  const rot = req.rot ?? 0, ys = [];
  for (const u of steps(PAD.u0, PAD.u1, SAMPLE_U)) for (const v of steps(PAD.v0, PAD.v1, SAMPLE_V)) { const [dx, dz] = rotateOffset(u, v, rot); ys.push(Math.max(SEA + 1, gen.surfaceY(req.x + dx, req.z + dz))); }
  const L = req.L ?? Math.max(L_MIN, median(ys));
  const spur = req.city ? {L, endLevel: req.city.level, vEnd: -(Math.round(Math.hypot(req.city.x - req.x, req.city.z - req.z)) - SPUR_END)} : null;
  return planAirport(gen, {x: req.x, z: req.z, rot, L, city: !!req.city, spur});
}

/** Pure function. Whether a world cell lies within the pad of a plan. @example inPlan({x: 0, z: 0, rot: 0}, 10, -50) // true */
export const inPlan = (plan, wx, wz) => { const [u, v] = toLocal(plan.x, plan.z, plan.rot, wx, wz); return padDistance(u, v) === 0; };
