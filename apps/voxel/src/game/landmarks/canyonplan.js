/**
 * What stands in the canyon: two switchback trails from the rim to the river with cairns, signs and rest landings, a rim lodge and
 * overlooks, a long rope bridge across the rim and a low one over the inner gorge, cliff dwellings on the orange ledge, a river camp
 * with a corral, scrub and cottonwoods, and life (goats on the ledges, deer and horses below).
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {hash3, rng, lerp, rand01} from "../noise.js";
import {planBridge} from "../structures/bridge.js";
import {makeFrame, levelTerrain, discTarget} from "../structures/kit.js";
import {buildTree} from "../trees.js";
import {yawToward, noiseFor, scatter, stampCells, buildPine, carveTrailCell, cellsAlong, drawCairn, drawSignPost} from "./common.js";
import {toWorld} from "./sites.js";
import {canyonConfig, PLATEAU_Y} from "./canyon.js";
import {drawCabin, drawTent, drawPost, drawBench, drawCorral, drawRail, rotForBack, pad, ladderId} from "./lmbuild.js";
import {PLANNERS, VIEWS} from "./plan.js";

/** Blocks the trail drops per block of path (1 in 3). Steps along the path are one block in u. */
const TRAIL_GRADE = 0.32;
/** Trails stop at the river bank height, and start this far below the rim. */
const TRAIL_END_Y = SEA + 2, TRAIL_START_BELOW = 2;
/** The canyon axis stays below this fraction of the plateau half length for trails (the head of the canyon closes). */
const TRAIL_U_LIMIT = 270;
/** A rest landing every this many path cells. */
const LANDING_EVERY = 38;
/** Cells per drawing part of a trail. */
const RUN = 10;
/** Walking trails: [start u, rim side (+1 or -1 of w), cells per leg]. One steep with many hairpins, one with long traverses. */
const TRAILS = [{u0: -150, side: 1, leg: 34, name: "Ridge Trail"}, {u0: 120, side: -1, leg: 72, name: "Gully Trail"}];
/** Look of the stack heights for sign texts: the real height is shown in "feet", one block being 20. */
const FEET_PER_BLOCK = 20;

/** Pure function. A sign text for a height: the distance to the river. @example riverText(60, 34) // "26 above the river" */
const riverText = (y, riverY) => `${Math.max(0, Math.round(y - riverY))} blocks above the river`;

/** Query. Local helpers bound to a site and generator. */
function tools(gen, site) {
  const cfg = canyonConfig(site);
  const worldOf = (u, w) => toWorld(site, u, w);
  const h = (u, w) => { const [x, z] = worldOf(u, w); return gen.profile(x, z).h; };
  const wm = u => cfg.wc(u);
  /** The w where the ground first reaches y walking outward from the river on one side, or null. */
  const rimW = (u, side, y, max = 150) => {
    const c = cfg.wc(u);
    for (let k = 4; k <= max; k++) if (h(u, c + side * k) >= y) return c + side * k;
    return null;
  };
  return {cfg, worldOf, h, wm, rimW};
}

/**
 * Query. A switchback trail from the rim to the river as world points [x, y, z], following the wall at a steady grade: each step moves one
 * block along the canyon, picks the nearest cell of the wall at the trail's height, and lowers the trail by the grade.
 */
function walkTrail(gen, site, T, spec) {
  const {u0, side, leg} = spec, pts = [], hairpins = [];
  let u = u0, dir = 1, y = PLATEAU_Y - TRAIL_START_BELOW, w = T.rimW(u, side, y);
  if (w === null) return {pts, hairpins};
  for (let step = 0, sinceTurn = 0; y > TRAIL_END_Y && step < 2000; step++) {
    u += dir; sinceTurn++;
    if (Math.abs(u) > TRAIL_U_LIMIT) { u -= dir; dir = -dir; sinceTurn = 0; hairpins.push(pts.length); continue; }
    let best = w, bestErr = Infinity;
    for (let dw = -2; dw <= 2; dw++) {
      const err = Math.abs(T.h(u, w + dw) - y) + Math.abs(dw) * 0.05;
      if (err < bestErr) { bestErr = err; best = w + dw; }
    }
    const ds = Math.hypot(1, best - w);
    w = best; y -= TRAIL_GRADE * ds;
    const [x, z] = T.worldOf(u, w);
    pts.push([x, Math.round(y), z]);
    if (sinceTurn >= leg) { dir = -dir; sinceTurn = 0; hairpins.push(pts.length - 1); }
  }
  return {pts, hairpins};
}

/** Query. The drawing parts of a trail: runs of cells carved with rails, cairns, landings and signs. */
function trailParts(spec, walked, riverY) {
  const parts = [], cells = cellsAlong(walked.pts);
  const dirAt = i => { const a = cells[Math.max(0, i - 1)], c = cells[Math.min(cells.length - 1, i + 1)]; return [c[0] - a[0], c[2] - a[2]]; };
  const landingSet = new Set(walked.hairpins.map(k => k).concat(Array.from({length: Math.floor(cells.length / LANDING_EVERY)}, (_, k) => (k + 1) * LANDING_EVERY)));
  for (let i = 0; i < cells.length; i += RUN) {
    const run = cells.slice(i, i + RUN + 1);
    const xs = run.map(c => c[0]), zs = run.map(c => c[2]), rect = [Math.min(...xs) - 6, Math.min(...zs) - 6, Math.max(...xs) + 6, Math.max(...zs) + 6];
    parts.push({rect, draw: b => {
      for (let k = 0; k < run.length; k++) {
        const [x, y, z] = run[k], idx = i + k;
        carveTrailCell(b, x, y, z, {floor: ID.gravel, dir: dirAt(idx), post: idx % 6 === 0});
        if (idx % 22 === 11) { const d = dirAt(idx), len = Math.hypot(d[0], d[1]) || 1; drawCairn(b, x + Math.round(-d[1] / len * 3), y + 1, z + Math.round(d[0] / len * 3), 2 + (idx % 3)); }
      }
      for (let k = 0; k < run.length; k++) {
        const idx = i + k;
        if (!landingSet.has(idx)) continue;
        const [x, y, z] = run[k];
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dz * dz <= 5 && b.inside(x + dx, z + dz)) { b.set(x + dx, y, z + dz, ID.polished); b.fill(x + dx, y + 1, z + dz, x + dx, y + 4, z + dz, 0, id => id !== 0); }
        const d = dirAt(idx), len = Math.hypot(d[0], d[1]) || 1, ox = Math.round(-d[1] / len * 2), oz = Math.round(d[0] / len * 2);
        if (b.inside(x + ox, z + oz)) { b.set(x + ox, y + 1, z + oz, ID.oak_planks_stair_n); b.fill(x - ox, y + 1, z - oz, x - ox, y + 3, z - oz, ID.fence); b.set(x - ox, y + 4, z - oz, ID.lantern); }
        if (idx % 2 === 0) drawSignPost(b, x + ox, y + 1, z + oz, 0, riverText(y, riverY), "sign", 4, 1.2);
      }
    }});
  }
  return parts;
}

/** Query. A rope bridge across the canyon at local u: from the first ground at y on one side to the other. Returns the bridge plan or null. */
function bridgeAt(gen, site, T, u, y, width = 3, sag = 3) {
  const wl = T.rimW(u, -1, y), wr = T.rimW(u, 1, y);
  if (wl === null || wr === null) return null;
  const A = T.worldOf(u, wl), B = T.worldOf(u, wr), axis = site.rot % 2 === 0 ? 0 : 1;
  const c = axis === 0 ? A[1] : A[0], s0 = axis === 0 ? A[0] : A[1], s1 = axis === 0 ? B[0] : B[1];
  const a = Math.min(s0, s1) - 2, b = Math.max(s0, s1) + 2, at = s => axis === 0 ? [s, c] : [c, s];
  const hA = gen.surfaceY(...at(a)), hB = gen.surfaceY(...at(b));
  return planBridge(gen, {axis, c, a, b, hA, hB, width, sag, broken: null, gap: b - a});
}

/** Query. A cliff dwelling plan on the orange ledge around local u, or null when no flat ledge is found near it. */
function dwellingAt(gen, site, T, u0, side, seedKey) {
  for (const du of [0, 14, -14, 28, -28, 42, -42]) {
    const u = u0 + du, w = T.cfg.wc(u) + side * 38.5 * 1.0;
    const sl = (T.cfg.wc(u + 6) - T.cfg.wc(u - 6)) / 12;
    if (Math.abs(sl) > 0.3) continue;
    const [x, z] = T.worldOf(u, w), L = gen.surfaceY(x, z);
    if (Math.abs(L - 68) > 4) continue;
    const [bx, bz] = T.worldOf(u, w + side), back = [bx - x, bz - z], rot = rotForBack(back[0], back[1]);
    return {x, z, L, rot, key: seedKey};
  }
  return null;
}

/** Command. Draws one cliff dwelling: two tiers of adobe rooms backed against the wall, a ladder, pots and a doorway on every room. */
function drawDwelling(b, d) {
  const f = makeFrame(b, d.x, d.z, d.rot), L = d.L;
  pad(b, f, -7, -2, 7, 5, L, ID.mesa_cream, 10);
  const room = (u0, u1, v0, v1, y0, tall) => {
    f.fill(u0, y0 + 1, v0, u1, y0 + tall, v1, ID.mesa_cream);
    f.fill(u0 + 1, y0 + 1, v0 + 1, u1 - 1, y0 + tall - 1, v1 - 1, 0);
    f.fill(u0, y0 + tall + 1, v0, u1, y0 + tall + 1, v1, ID.mesa_orange);
    for (let u = u0; u <= u1; u += 1) if ((u - u0) % 2 === 0) f.set(u, y0 + tall + 1, v0 - 1, ID.pine_log);
    const mid = Math.floor((u0 + u1) / 2);
    f.fill(mid, y0 + 1, v0, mid, y0 + 2, v0, 0);
  };
  room(-7, -3, 0, 3, L, 3); room(-2, 2, 0, 3, L, 3); room(3, 7, 0, 3, L, 3);
  room(-7, -3, 1, 3, L + 4, 3); room(3, 7, 1, 3, L + 4, 3);
  f.set(-5, L + 1, 2, ID.old_urn); f.set(5, L + 1, 2, ID.barrel); f.set(0, L + 1, 2, ID.old_urn);
  f.set(5, L + 5, 2, ID.old_urn);
  f.fill(8, L + 1, 1, 8, L + 7, 1, ladderId(f.face(1)));
  f.set(-4, L + 3, 0, ID.glass); f.set(4, L + 3, 0, ID.glass);
  f.set(-5, L + 2, 2, ID.lantern);
  f.spawn("goat", 0, L + 1, -2);
}

/** Command. Scrub, junipers, cottonwoods and cactus over the canyon, by where the ground is. */
function drawFlora(b, gen, seed) {
  scatter(b, seed, 8811, 10, (x, z, r) => {
    const roll = r(), pickR = r(), treeSeed = Math.floor(r() * 4294967296);
    if (!b.inside(x, z) && !(Math.abs(x - (b.x0 + 8)) < 24 && Math.abs(z - (b.z0 + 8)) < 24)) return;
    const p = gen.profile(x, z);
    if (!p.lm?.noTrees || p.biome === 0) return;
    const y = gen.surfaceY(x, z);
    if (y <= SEA) return;
    const ground = b.inside(x, z) ? b.get(x, y, z) : -1;
    const rnd = rng(treeSeed);
    if (y <= SEA + 7 && p.lm.s < 20) { if (roll < 0.55) stampCells(b, buildTree(pickR < 0.7 ? "oak" : "cloud", rnd), x, y + 1, z); else if (b.inside(x, z) && roll < 0.8) b.set(x, y + 1, z, ID.reed); return; }
    if (y >= PLATEAU_Y - 4) { if (roll < 0.35) stampCells(b, buildPine(3 + Math.floor(rnd() * 3), rnd), x, y + 1, z); else if (b.inside(x, z) && roll < 0.5) b.set(x, y + 1, z, ID.dry_brush); return; }
    if (roll < 0.1) stampCells(b, buildPine(2 + Math.floor(rnd() * 2), rnd), x, y + 1, z);
    else if (b.inside(x, z) && roll < 0.16 && ground > 0) b.set(x, y + 1, z, pickR < 0.5 ? ID.spikepost : ID.dry_brush);
  });
}

/** Command. Life of the canyon: goats on the rock, deer and horses by the river. One chance per column. */
function drawLife(b, gen, seed) {
  const r = rng(hash3(seed, b.x0, b.z0, 8812));
  if (r() > 0.22) return;
  const x = b.x0 + Math.floor(r() * 16), z = b.z0 + Math.floor(r() * 16), p = gen.profile(x, z);
  if (!p.lm?.strata) return;
  const y = b.groundAt(x, z);
  if (y <= SEA + 1) return;
  const kind = y > PLATEAU_Y - 6 ? (r() < 0.5 ? "deer" : "finch") : y > 60 ? "goat" : y > SEA + 8 ? (r() < 0.5 ? "goat" : "deer") : (r() < 0.6 ? "deer" : "horse");
  b.spawn(kind, x + 0.5, y + 1, z + 0.5);
}

/** Query. The canyon plan: {parts, notes}. */
export function planCanyon(gen, site) {
  const T = tools(gen, site), parts = [], seed = gen.seed, riverY = SEA;
  parts.push({rect: [site.x - site.radius, site.z - site.radius, site.x + site.radius, site.z + site.radius], draw: b => { drawFlora(b, gen, seed); drawLife(b, gen, seed); }});
  // trails
  for (const spec of TRAILS) {
    const walked = walkTrail(gen, site, T, spec);
    if (walked.pts.length > 10) parts.push(...trailParts(spec, walked, riverY));
    // trailhead lodge and overlook beside the start of each trail, on the rim
    const start = walked.pts[0];
    if (start) {
      const [sx, sy, sz] = start, rot = rotForBack(...(() => { const [ax, az] = T.worldOf(0, 1), [cx, cz] = T.worldOf(0, 0); return [(ax - cx) * -spec.side, (az - cz) * -spec.side]; })());
      parts.push({rect: [sx - 16, sz - 16, sx + 16, sz + 16], draw: b => {
        const f = makeFrame(b, sx, sz, rot), L = sy;
        pad(b, f, -4, -3, 4, 2, L, ID.mesa_cream, 6);
        drawRail(f, -4, 4, L, -3); drawBench(f, -3, L, 0, 0); drawPost(f, 4, L, -3, 4); drawPost(f, -4, L, -3, 4);
        drawSignPost(b, f.wx(0, 1), L + 1, f.wz(0, 1), f.face(0), spec.name === "Ridge Trail" ? "RIDGE TRAIL\nRIVER 70 DOWN\nSTEEP. NO SHADE." : "GULLY TRAIL\nLONG WAY, GENTLE\nWATER AT THE BOTTOM", "sign", 5, 2);
      }});
    }
  }
  // lodge on the rim near the ridge trail
  const lodgeSpot = (() => { const u = -118, w = T.rimW(u, 1, PLATEAU_Y - 2); if (w === null) return null; const [x, z] = T.worldOf(u, w + 16); return {x, z, y: gen.surfaceY(x, z)}; })();
  if (lodgeSpot) {
    const rot = rotForBack(...(() => { const [ax, az] = T.worldOf(0, 1), [cx, cz] = T.worldOf(0, 0); return [ax - cx, az - cz]; })());
    parts.push({rect: [lodgeSpot.x - 22, lodgeSpot.z - 22, lodgeSpot.x + 22, lodgeSpot.z + 22], draw: b => {
      const L = lodgeSpot.y, f = makeFrame(b, lodgeSpot.x, lodgeSpot.z, rot);
      levelTerrain(b, discTarget(lodgeSpot.x, lodgeSpot.z, L, 14, 8), 12);
      pad(b, f, -9, -4, 9, 12, L, ID.polished, 12);
      drawCabin(f, L, {hw: 7, d: 9, wall: "pine_planks", roof: "shingle_green", beam: "pine_log", wallH: 4, floor: "oak_planks"});
      for (const u of [-5, 5]) drawCabin(makeFrame(b, f.wx(u * 2.4, 11), f.wz(u * 2.4, 11), f.rot), L, {hw: 2, d: 5, wall: "oak_planks", roof: "shingle_red"});
      drawRail(f, -8, 8, L, -2); drawBench(f, -6, L, -1, 0); drawBench(f, 4, L, -1, 0);
      drawSignPost(b, f.wx(0, -4), L + 1, f.wz(0, -4), f.face(0), "RIM LODGE\nWARM FOOD, COLD WATER\nTRAILS AT BOTH ENDS", "sign", 6.5, 2.6);
      f.spawn("gnome", 0, L + 1, 5); f.spawn("horse", -6, L + 1, 14);
    }});
  }
  // bridges
  const high = bridgeAt(gen, site, T, 40, PLATEAU_Y - 3, 3, 3);
  if (high) parts.push(...high.parts);
  const low = bridgeAt(gen, site, T, -60, 42, 2, 0);
  if (low) parts.push(...low.parts);
  // cliff dwellings
  [[-200, 1], [60, -1], [180, 1]].forEach(([u, side], i) => {
    const d = dwellingAt(gen, site, T, u, side, i);
    if (d) parts.push({rect: [d.x - 12, d.z - 12, d.x + 12, d.z + 12], draw: b => drawDwelling(b, d)});
  });
  // river camp on the brown bench
  const camp = (() => { for (const u of [20, -30, 70, -90, 110]) { const [x, z] = T.worldOf(u, T.cfg.wc(u) + 20); const L = gen.surfaceY(x, z); if (Math.abs(L - 45) <= 3) return {x, z, L}; } return null; })();
  if (camp) {
    const rot = rotForBack(...(() => { const [ax, az] = T.worldOf(0, 1), [cx, cz] = T.worldOf(0, 0); return [ax - cx, az - cz]; })());
    parts.push({rect: [camp.x - 16, camp.z - 16, camp.x + 16, camp.z + 16], draw: b => {
      const f = makeFrame(b, camp.x, camp.z, rot), L = camp.L;
      pad(b, f, -10, -8, 10, 8, L, ID.sand, 6);
      drawTent(f, L, "orange", 5, 2); drawTent(makeFrame(b, f.wx(-6, 0), f.wz(-6, 0), f.rot), L, "blue", 5, 2); drawTent(makeFrame(b, f.wx(6, 0), f.wz(6, 0), f.rot), L, "yellow", 5, 2);
      f.set(0, L + 1, -4, ID.campfire); f.set(-1, L + 1, -4, ID.stone_wall); f.set(1, L + 1, -4, ID.stone_wall);
      drawBench(f, -3, L, -5, 0); drawBench(f, 2, L, -5, 0);
      drawCorral(makeFrame(b, f.wx(0, 8), f.wz(0, 8), f.rot), L, 5, 6, "horse");
      drawSignPost(b, f.wx(8, -6), L + 1, f.wz(8, -6), f.face(0), "RIVER CAMP\nWATER FROM THE SPRING\nMULES AT THE FENCE", "sign", 6.5, 2.6);
      f.spawn("gnome", 3, L + 1, -3);
    }});
  }
  // the poi: the point where the river meets the middle of the canyon
  const [px, pz] = T.worldOf(0, T.cfg.wc(0));
  parts.push({rect: [px, pz, px, pz], draw: b => b.prop("poi", px + 0.5, SEA + 1, pz + 0.5, {type: "wonder", name: site.name})});
  return {parts};
}

PLANNERS.canyon = planCanyon;
/** The rim at the head of the Ridge Trail, looking across the canyon at the far wall. */
VIEWS.canyon = (gen, site) => {
  const T = tools(gen, site), u = TRAILS[0].u0, w = T.rimW(u, TRAILS[0].side, PLATEAU_Y - 2);
  const [x, z] = T.worldOf(u, w + TRAILS[0].side * 6), [tx, tz] = T.worldOf(u, T.cfg.wc(u) - TRAILS[0].side * 40);
  return {x: x + 0.5, y: gen.surfaceY(x, z) + 1, z: z + 0.5, yaw: yawToward(tx - x, tz - z), pitch: -0.2, exact: true};
};
