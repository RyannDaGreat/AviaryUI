// Coherence checker, part 6: roller coasters. The track is a spline (themepark/coaster.js) and its supports are blocks; the two must agree.
// Checks: a block inside the clearance volume of the track (a pillar through the rails, or the ground), a pillar that hangs in the air, and a long
// stretch of high track with nothing under it.
import {coasterTrack} from "../../src/game/themepark/coaster.js";
import {supportsOf} from "../../src/game/themepark/plan.js";
import {blocks} from "./world.mjs";

/** Clearance volume of the track around its centre line, in blocks: across (the ties are 1.3 long), under the ties, and over the rails (the cart and rider). */
export const CLEARANCE = {across: [-0.65, -0.33, 0, 0.33, 0.65], under: -0.22, over: 1.2, steps: 4};
/** A track higher than this over the ground wants a pillar within SUPPORT_REACH (horizontal blocks) at least every SPAN_MAX blocks of track. */
const HIGH = 3, SUPPORT_REACH = 2, SPAN_MAX = 14;

/** Pure function. The points (x, y, z) of the clearance volume at one track sample: across the ties and from under them up over the rails (`over` blocks: the cart's by default, more on an inverted coaster, whose rails are over the cart). Tests: cells hit by a straight track at y = 5. @example volumePoints([0, 5, 0], [0, 0, -1], [0, 1, 0], [1, 0, 0]).length // 25 */
export function volumePoints(p, T, U, S, over = CLEARANCE.over) {
  void T;
  const pts = [];
  for (const a of CLEARANCE.across) for (let k = 0; k <= CLEARANCE.steps; k++) {
    const v = CLEARANCE.under + (over - CLEARANCE.under) * k / CLEARANCE.steps;
    pts.push([p[0] + S[0] * a + U[0] * v, p[1] + S[1] * a + U[1] * v, p[2] + S[2] * a + U[2] * v]);
  }
  return pts;
}

/** Pure function. Whether a point (fractions of a cell, 0..1) is inside the solid boxes of a block: a slab fills only its lower half. @example insideBlock(ID.stone, 0.5, 0.9, 0.5) // true */
export function insideBlock(id, fx, fy, fz) {
  const boxes = blocks[id].boxes;
  if (!boxes || blocks[id].shape === "cube") return true;
  return boxes.some(b => fx * 16 >= b[0] && fx * 16 <= b[3] && fy * 16 >= b[1] && fy * 16 <= b[4] && fz * 16 >= b[2] && fz * 16 <= b[5]);
}

/** Query. The blocks inside the track's clearance volume (`over` blocks over the track's points), one entry per cell: Map "x,y,z" -> {id, sample}. */
export function blocksInTrack(world, track, over = CLEARANCE.over) {
  const hit = new Map(), inStation = s => track.zones.some(z => z.kind === "station" && s >= z.from && s <= z.to); // the station track lies on its platform on purpose
  for (let i = 0; i < track.n; i++) {
    if (inStation(i * track.h)) continue;
    const T = track.T[i], U = track.U[i], S = [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]];
    for (const q of volumePoints(track.P[i], T, U, S, over)) {
      const x = Math.floor(q[0]), y = Math.floor(q[1]), z = Math.floor(q[2]), id = world.getBlock(x, y, z), k = `${x},${y},${z}`;
      if (id > 0 && blocks[id].solid && !hit.has(k) && insideBlock(id, q[0] - x, q[1] - y, q[2] - z)) hit.set(k, {id, sample: i});
    }
  }
  return hit;
}

/** Query. Every themepark plan with its coaster judged against the blocks that were generated. */
export function checkCoasters(world, plans, push) {
  for (const p of plans) {
    if (p.name !== "themepark") continue;
    const {origin, L} = p.plan.park, track = coasterTrack(origin), tag = `themepark@${p.plan.rect[0]},${p.plan.rect[1]}`;
    const through = new Map(), ground = new Set();
    for (const [k, h] of blocksInTrack(world, track)) {
      const [x, y, z] = k.split(",").map(Number), key = blocks[h.id].key;
      if (/^(dirt|grass|stone|sand|gravel|snow)/.test(key)) { ground.add(`${x},${z}`); continue; }
      if (!through.has(`${x},${z}`)) through.set(`${x},${z}`, {x, y, z, key, sample: h.sample});
    }
    for (const t of through.values()) push({kind: "coaster.pillar_in_track", x: t.x, y: t.y, z: t.z, plan: tag, note: `${t.key} inside the rail clearance at ${(t.sample * track.h).toFixed(0)} blocks along the track`});
    if (ground.size) { const [x, z] = [...ground][0].split(",").map(Number); push({kind: "coaster.track_in_ground", x, y: 0, z, plan: tag, note: `${ground.size} ground cells inside the rail clearance`}); }
    for (const [x, z, top] of supportsOf(track, L)) {
      const below = world.getBlock(x, L, z);
      if (!(below > 0 && blocks[below].solid)) { push({kind: "coaster.pillar_floating", x, y: L + 1, z, plan: tag, note: `pillar base has ${blocks[below]?.key ?? "air"} under it`}); continue; }
      for (let y = L + 1; y <= top; y++) if (world.getBlock(x, y, z) === 0) { push({kind: "coaster.pillar_broken", x, y, z, plan: tag, note: "a gap in the pillar"}); break; }
    }
    unsupportedSpans(world, track, L, tag, push);
  }
}

/** Query. High track with no pillar close under it for more than SPAN_MAX blocks of track. */
function unsupportedSpans(world, track, L, tag, push) {
  let run = 0, from = null;
  const flush = i => { if (run * track.h > SPAN_MAX) push({kind: "coaster.unsupported_span", x: Math.floor(from[0]), y: Math.floor(from[1]), z: Math.floor(from[2]), plan: tag, note: `${(run * track.h).toFixed(0)} blocks of track more than ${HIGH} up with no pillar under it`}); run = 0; from = null; void i; };
  for (let i = 0; i < track.n; i++) {
    const p = track.P[i], gx = Math.floor(p[0]), gz = Math.floor(p[2]);
    let ground = -1;
    for (let y = Math.floor(p[1]); y >= L; y--) if (blocks[world.getBlock(gx, y, gz)]?.solid) { ground = y; break; }
    const high = p[1] - (Math.max(ground, L) + 1) > HIGH; // over the top face of the ground block
    let held = false;
    for (let dz = -SUPPORT_REACH; dz <= SUPPORT_REACH && high && !held; dz++) for (let dx = -SUPPORT_REACH; dx <= SUPPORT_REACH && !held; dx++) {
      const id = world.getBlock(gx + dx, Math.floor(p[1]) - 1, gz + dz);
      held = id > 0 && blocks[id].solid;
    }
    if (high && !held) { run++; from ??= p; } else flush(i);
  }
  flush(track.n);
}
