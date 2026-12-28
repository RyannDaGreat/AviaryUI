// Coherence checker, part 4: structure plans. The generator plans every structure once (a rectangle, parts with rectangles, a kind); this file gathers
// the plans of an area (natural kinds, fixed sites, big structures) and judges how they sit together: overlaps, hanging, roads, bridges, big sites.
import {NATURAL, planAt, cellsAround} from "../../src/game/structures.js";
import {forcedPlan} from "../../src/game/structures/kinds.js";
import {rectsOverlap} from "../../src/game/structures/kit.js";
import {HEADFRAME_REACH} from "../../src/game/biomes2/mine.js";
import {KINDS as VAST_KINDS} from "../../src/game/vast/index.js";
import {stationRect} from "../../src/game/vast/ship/station.js";
import {CS} from "../../src/game/constants.js";
import {SOFT, blocks, columnsOfRect} from "./world.mjs";
import {Walker} from "./walk.mjs";

/** Kinds that draw under the ground, or reshape whole landscapes: never judged against surface structures. */
export const NOT_SURFACE = new Set(["mine", "lattice", "undermere", "landmark", "landmark_mountain"]);
/** Kinds that are meant to cross or touch others: roads run through towns and farms, rail lines start in towns. */
const MEANT_TO_CROSS = new Set(["road"]);
/** Pairs of kinds that may overlap by design (a rail line starts inside a town). */
const MEANT_PAIRS = new Set(["railline+town", "deepline+town", "airport+city"]);
/** Kinds judged for ground contact: a building-like footprint that must stand on the ground. */
export const GROUNDED = new Set(["village", "tower", "ruin", "shrine", "city", "town", "farm", "camp", "homestead", "library", "keep", "wonder", "vault", "works", "army_camp", "police_station", "gun_shop", "checkpoint", "vignette", "secret", "story", "wizard", "testlab", "bandit_camp", "safari", "themepark", "tank_arena", "castle", "doors", "superstore", "wild", "airport"]);
/** A plan overlapping another by at least this share of the smaller one's footprint "cuts it in half". */
const CUT_SHARE = 0.25;
/** A border cell hangs when this many air cells lie between the ground and the solid thing over it; a footprint hangs when this share of its border does. */
const HANG_GAP = 3, HANG_SHARE = 0.25;
/** A footprint is in water when this share of its inside is under water. The footprints bigger than MAX_JUDGED blocks (cities) are not judged here. */
const WATER_SHARE = 0.25, MAX_JUDGED = 160;

/** Pure function. Area of a rectangle [x0, z0, x1, z1] in cells. @example area([0, 0, 9, 9]) // 100 */
const area = r => (r[2] - r[0] + 1) * (r[3] - r[1] + 1);
/** Pure function. The overlap rectangle of two rectangles, or null. @example overlap([0, 0, 5, 5], [4, 4, 9, 9]) // [4, 4, 5, 5] */
const overlap = (a, b) => rectsOverlap(a, b) ? [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])] : null;

/**
 * Query (plans every kind). The plans of a world rectangle: natural ones of every kind, then the fixed sites (forced requests).
 *
 * @param {object} gen - terrain @param {number[]} rect - [x0, z0, x1, z1] @param {object[]} extras - structure requests
 * @returns {Array<{name: string, plan: object, forced: boolean}>}
 */
export function gatherPlans(gen, rect, extras) {
  const out = [];
  for (const k of NATURAL) for (const [ix, iz] of cellsAround(k, rect)) {
    const plan = planAt(gen, k.name, ix, iz);
    if (plan && rectsOverlap(plan.rect, rect)) out.push({name: k.name, plan, forced: false});
  }
  for (const req of extras) {
    if (req.reach !== undefined && !rectsOverlap([req.x - req.reach, req.z - req.reach, req.x + req.reach, req.z + req.reach], rect)) continue;
    let plan;
    try { plan = forcedPlan(gen, req); } catch (e) { throw new Error(`forced plan ${JSON.stringify(req)}: ${e.message}`); }
    if (plan && rectsOverlap(plan.rect, rect)) out.push({name: req.kind, plan, forced: true, req});
  }
  return out;
}

/** Query. The big structures (vast/) of a rectangle: [{name, site, foot}] where foot is the ground footprint [x0, z0, x1, z1] or null for a site that stays off the surface. */
export function gatherVast(gen, rect) {
  const out = [];
  for (const k of VAST_KINDS) for (let iz = Math.floor(rect[1] / k.cell); iz <= Math.floor(rect[3] / k.cell); iz++) for (let ix = Math.floor(rect[0] / k.cell); ix <= Math.floor(rect[2] / k.cell); ix++) {
    const site = gen.vast.site(k.name, ix, iz);
    if (!site) continue;
    const foot = k.name === "ship" ? stationRect(site.station) : null; // the ship hangs in the sky: only its station stands on the ground; the other big sites (undermere, silo, dungeons) are under the ground
    out.push({name: k.name, site, foot});
  }
  return out;
}

/** Pure function. The smallest plan of a list whose rectangle holds (x, z), as a label "kind@x0,z0", or "-". */
export function attribute(plans, x, z) {
  let best = null;
  for (const p of plans) {
    const r = p.plan.rect;
    if (x < r[0] || x > r[2] || z < r[1] || z > r[3] || NOT_SURFACE.has(p.name) && p.name.startsWith("landmark")) continue;
    if (!best || area(r) < area(best.plan.rect)) best = p;
  }
  return best ? `${best.name}@${best.plan.rect[0]},${best.plan.rect[1]}` : "-";
}

/** Pure function. Overlap area (cells) of the parts of two plans: sum over part pairs, at most the smaller plan's footprint. */
function partsOverlap(a, b) {
  let sum = 0, first = null;
  for (const p of a.parts) for (const q of b.parts) { const o = overlap(p.rect, q.rect); if (o) { sum += area(o); first ??= o; } }
  return {sum, first};
}

/** Query. Structures that overlap: two plans whose drawing parts meet. Judged by kind pair; a heavy overlap is "cuts". */
export function checkOverlaps(plans, push) {
  const list = plans.filter(p => p.plan.parts?.length && !NOT_SURFACE.has(p.name) && !MEANT_TO_CROSS.has(p.name));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (a.plan === b.plan || !rectsOverlap(a.plan.rect, b.plan.rect)) continue;
    const pair = [a.name, b.name].sort().join("+");
    if (MEANT_PAIRS.has(pair)) continue;
    const {sum, first} = partsOverlap(a.plan, b.plan);
    if (!first) continue;
    const small = Math.min(area(a.plan.rect), area(b.plan.rect)), cuts = Math.min(sum, small) / small >= CUT_SHARE;
    push({kind: cuts ? "structures.cut_through" : "structures.overlap", x: first[0], y: 0, z: first[1], note: `${a.name}@${a.plan.rect[0]},${a.plan.rect[1]} x ${b.name}@${b.plan.rect[0]},${b.plan.rect[1]}: ${sum} cells (${Math.round(100 * Math.min(sum, small) / small)}% of the smaller)`, pair});
  }
}

/** Kinds that dig rooms under the ground: two of them may not share ground, or one's walls cut the other's galleries (a test facility ended a mine's rails in a wall). */
const DIGGERS = new Set(["mine", "lattice", "testlab", "keep"]);

/**
 * Query. Underground and shaft-mouth rules. (1) structures.underground_overlap: two plans of the DIGGERS kinds whose footprints meet. (2) structures.headframe_blocked:
 * a surface plan part (a rail line, a deep line, a building) that reaches the headframe over a mine's shaft mouth (HEADFRAME_REACH round the plan's centre).
 */
export function checkUnderground(plans, push) {
  const diggers = plans.filter(p => DIGGERS.has(p.name) && !p.forced);
  for (let i = 0; i < diggers.length; i++) for (let j = i + 1; j < diggers.length; j++) {
    const a = diggers[i], b = diggers[j], o = a.name !== b.name && overlap(a.plan.rect, b.plan.rect);
    if (o) push({kind: "structures.underground_overlap", x: o[0], y: 0, z: o[1], note: `${a.name}@${a.plan.rect[0]},${a.plan.rect[1]} x ${b.name}@${b.plan.rect[0]},${b.plan.rect[1]}: ${area(o)} cells under the same ground`});
  }
  for (const mine of plans.filter(p => p.name === "mine")) {
    const [cx, cz] = mine.plan.centre, mouth = [cx - HEADFRAME_REACH, cz - HEADFRAME_REACH, cx + HEADFRAME_REACH, cz + HEADFRAME_REACH];
    for (const p of plans) {
      if (p === mine || NOT_SURFACE.has(p.name) || p.name === "road" || !p.plan.parts?.length) continue;
      if (p.plan.parts.some(q => rectsOverlap(q.rect, mouth))) push({kind: "structures.headframe_blocked", x: cx, y: 0, z: cz, note: `${p.name}@${p.plan.rect[0]},${p.plan.rect[1]} reaches the headframe of mine@${mine.plan.rect[0]},${mine.plan.rect[1]}`});
    }
  }
}

/** Query. Big structures (vast/) standing on the ground over a surface structure. */
export function checkVast(vast, plans, push) {
  for (const v of vast) {
    if (!v.foot) continue;
    for (const p of plans) {
      if (NOT_SURFACE.has(p.name) || p.name === "road" || !p.plan.parts?.length) continue;
      if (!rectsOverlap(v.foot, p.plan.rect)) continue;
      const hit = p.plan.parts.find(q => rectsOverlap(q.rect, v.foot));
      if (hit) push({kind: `structures.${v.name}_over_${p.name}`, x: v.site.x, y: 0, z: v.site.z, note: `the ${v.name} site at ${v.site.x},${v.site.z} stands on ${p.name}@${p.plan.rect[0]},${p.plan.rect[1]}`});
    }
  }
}

/**
 * Query (generates columns). Ground contact of a footprint, read along its border: a border cell hangs when something solid stands over it with
 * at least HANG_GAP air between that and the ground below (ground = solid from the world's floor up). Inside, how much of it is water.
 *
 * @returns {{hanging: number, water: number, border: number}} shares 0..1
 */
export function footprintStats(world, rect) {
  let border = 0, hanging = 0, cells = 0, water = 0;
  for (let z = rect[1]; z <= rect[3]; z += 2) for (let x = rect[0]; x <= rect[2]; x += 2) {
    const edge = x <= rect[0] + 1 || x >= rect[2] - 1 || z <= rect[1] + 1 || z >= rect[3] - 1;
    if (!edge) { cells++; if (isWater(world.getBlock(x, world.topY(x, z), z))) water++; continue; }
    border++;
    if (overhangGap(world, x, z) >= HANG_GAP) hanging++;
  }
  return {hanging: border ? hanging / border : 0, water: cells ? water / cells : 0, border};
}

/**
 * Query. How far the lowest solid thing of a column hangs over the air under it: from the highest solid block, down through everything non-soft, to the
 * first air or soft cell; the air below that counts as hanging only when it lies above the natural ground (a cave under the ground is not a hang).
 * 0 when something stands on the ground.
 */
function overhangGap(world, x, z) {
  let y = world.topY(x, z);
  while (y >= 0 && SOFT[world.getBlock(x, y, z)]) y--; // above the highest solid block
  while (y >= 0 && !SOFT[world.getBlock(x, y, z)]) y--; // through the solid mass
  if (y < 0) return 0;
  const natural = world.terrain.surfaceY(x, z);
  let gap = 0;
  for (let yy = y; yy >= 0 && yy > natural && SOFT[world.getBlock(x, yy, z)]; yy--) gap++;
  return y > natural ? gap : 0;
}

const isWater = id => id > 0 && blocks[id].liquid === "water";

/** Query (generates columns). Ground contact of every grounded plan: hanging footprints and structures standing in water. */
export function checkGrounding(world, plans, push) {
  for (const p of plans) {
    if (!GROUNDED.has(p.name)) continue;
    const r = p.plan.rect, size = Math.max(r[2] - r[0], r[3] - r[1]);
    if (size > MAX_JUDGED) continue;
    const s = footprintStats(world, r), at = {x: Math.round((r[0] + r[2]) / 2), y: 0, z: Math.round((r[1] + r[3]) / 2)}, tag = `${p.name}@${r[0]},${r[1]}`;
    if (s.hanging >= HANG_SHARE) push({kind: "structures.hanging", ...at, note: `${tag}: something solid stands over air along ${Math.round(100 * s.hanging)}% of its edge`});
    // a coastal wild place (lighthouse, stilt huts, sea stacks...) stands in the sea by design, so the water share is not a defect for it
    if (s.water >= WATER_SHARE && !p.plan.coastal) push({kind: "structures.in_water", ...at, note: `${tag}: ${Math.round(100 * s.water)}% of its footprint is under water`});
  }
}

/** Query. Roads: every segment of a road line that is not drawn must be inside a town (its streets carry the road); a gap anywhere else is a broken road. */
export function checkRoads(plans, push) {
  const towns = plans.filter(p => p.name === "town" || p.name === "city").map(p => p.plan);
  const inTown = (x, z) => towns.some(t => Math.hypot(x - t.centre[0], z - t.centre[1]) < t.radius);
  for (const road of plans.filter(p => p.name === "road")) {
    const drawn = new Set(road.plan.parts.map(q => q.rect.join()));
    for (const line of road.plan.lines) for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1], pad = 4; // LAMP_OFFSET rounded up + 2 (structures/roads.js)
      const rect = [Math.min(ax, bx) - pad, Math.min(az, bz) - pad, Math.max(ax, bx) + pad, Math.max(az, bz) + pad];
      if (road.plan.parts.some(q => rectsOverlap(q.rect, rect) && Math.abs(q.rect[0] - rect[0]) <= 2 && Math.abs(q.rect[1] - rect[1]) <= 2)) continue;
      void drawn;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (inTown(mx, mz)) continue;
      push({kind: "roads.gap", x: Math.round(mx), y: 0, z: Math.round(mz), note: `road segment ${i} of ${line.length - 1} is not drawn (a structure is in the way)`});
    }
  }
}

/** Query. Bridges: both ends must stand on ground a player can reach, and the deck joins them. */
export function checkBridges(world, plans, push) {
  for (const p of plans.filter(q => q.name === "bridge" && q.plan.spec && !q.plan.spec.broken)) { // a broken bridge is broken on purpose
    const s = p.plan.spec, at = t => s.axis === 0 ? [t, s.c] : [s.c, t], r = p.plan.rect, grown = [r[0] - 8, r[1] - 8, r[2] + 8, r[3] + 8];
    const walker = new Walker(world), ends = [s.a - 2, s.b + 2].map(t => { const [x, z] = at(t); return walker.stand(x, world.topY(x, z) + 1, z, 0, 4); });
    const [x0, z0] = at(s.a), tag = `bridge@${r[0]},${r[1]}`;
    if (ends.some(e => !e)) { push({kind: "bridges.end_not_on_ground", x: x0, y: 0, z: z0, note: `${tag}: no standing place two blocks past ${ends[0] ? "the far" : "the near"} end`}); continue; }
    const a = walker.component(...ends[0], grown), b = walker.component(...ends[1], grown);
    if (a !== b && !(a?.open && b?.open)) push({kind: "bridges.disconnected", x: x0, y: 0, z: z0, note: `${tag}: walking from one end does not reach the other`});
  }
}

export {CS, columnsOfRect};
