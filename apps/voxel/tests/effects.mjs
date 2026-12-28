// Effects unit test (node, no browser): fall sites, vents, flames, and the fall data the mesher puts on falling water faces.
// Usage: node apps/voxel/tests/effects.mjs   (from the dump root)
import {meshColumn} from "../src/game/mesher.js";
import {unpackVertexLight} from "../src/game/rgblight.js";
import {ID} from "../src/game/blocks.js";
import {RW, RSY} from "../src/game/light.js";
import {CS, LEGACY_H as H} from "../src/game/constants.js";
import {scanSites, fallExtent, SITE, SITE_STRIDE} from "../src/game/effects/sites.js";
import {fallStrength} from "../src/game/effects/ripples.js";
/** Pure function. The mesh span of a 128-layer test region from y = 0, meshing the sections up to yMax + 1 (the 2.1 rule). @example span(20).syHi // 1 */
const span = yMax => ({y0: 0, syLo: 0, syHi: Math.min(H / CS - 1, Math.floor((yMax + 1) / CS)), floorY: 0});

const idx = (x, y, z) => (y * RW + z) * RW + x;
const region = () => new Uint16Array(RW * RW * H);
const skyAll = () => new Uint8Array(RW * RW * H).fill(15), blkAll = () => new Uint16Array(RW * RW * H);
const ok = (name, cond, detail = "") => { console.log(cond ? "ok  " : "FAIL", name, detail); if (!cond) process.exitCode = 1; };
const sitesOf = arr => Array.from({length: arr.length / SITE_STRIDE}, (_, i) => Array.from(arr.slice(i * SITE_STRIDE, (i + 1) * SITE_STRIDE)));

// 1. a six block fall: a source on a ledge, six falling cells (level 7), a stone floor under them
const r = region();
const X = CS + 4, Z = CS + 5, TOP = 20;
r[idx(X, TOP, Z)] = ID.water_8;
for (let y = TOP - 6; y < TOP; y++) r[idx(X, y, Z)] = ID.water_7;
r[idx(X, TOP - 7, Z)] = ID.stone;
const sites = sitesOf(scanSites(r, 0, 1, Math.min(TOP + 1, 126)));
ok("one fall site", sites.length === 1 && sites[0][0] === SITE.FALL, JSON.stringify(sites));
ok("fall site is at the bottom cell, centred, six long", sites[0][1] === 4.5 && sites[0][2] === TOP - 6 && sites[0][3] === 5.5 && sites[0][4] === 6, JSON.stringify(sites));
ok("fallExtent of the middle cell", fallExtent(r, idx(X, TOP - 3, Z)).join() === "2,3", fallExtent(r, idx(X, TOP - 3, Z)).join());
ok("fallStrength of 2 and 10 blocks", Math.abs(fallStrength(2) - 1 / 3) < 1e-9 && fallStrength(10) === 1);

// 2. the mesher marks the side faces of falling water with [sea, total length, cells above, none]
{
  const sections = meshColumn(r, skyAll(), blkAll(), span(TOP + 1));
  const faces = [];
  for (const mesh of sections.map(s => s.bl).filter(l => l)) for (let v = 0; v < mesh.pos.length / 3; v += 4) faces.push([mesh.pos[v * 3 + 1], Array.from(mesh.ed.slice(v * 4, v * 4 + 4))]);
  const falling = faces.filter(([, e]) => e[1] === 6);
  ok("falling faces carry the fall length 6", falling.length >= 6 * 4, `${falling.length} quads of 6 cells x 4 sides expected`);
  ok("cells above run 0..5", [0, 1, 2, 3, 4, 5].every(a => falling.some(([, e]) => e[2] === a)), falling.map(([, e]) => e[2]).join());
  ok("the ledge source and the top face are not falls", faces.some(([, e]) => e[1] !== 6));
}

// 3. one block drips are not sites; vents need water above hot rock; flames and lava surfaces are found
{
  const q = region();
  q[idx(X, 10, Z)] = ID.water_8; q[idx(X, 9, Z)] = ID.water_7; q[idx(X, 8, Z)] = ID.stone;
  q[idx(X + 3, 5, Z)] = ID.magmarock; q[idx(X + 3, 6, Z)] = ID.water_8;
  q[idx(X, 3, Z + 4)] = ID.campfire;
  const found = sitesOf(scanSites(q, 0, 1, Math.min(12 + 1, 126))).map(s => s[0]).sort();
  ok("only the vent and the flame (a one block fall is no site)", found.join() === [SITE.VENT, SITE.FIRE].sort().join(), found.join());
}

// 4. liquids slope: three rows of a staircase 8,7,6,5 (water) and 8,6,4,2 (lava) on a stone floor; tops fall toward +x and the flow points that way
{
  const floorY = 9, row = [[ID.water_8, ID.water_7, ID.water_6, ID.water_5], [ID.lava_8, ID.lava_6, ID.lava_4, ID.lava_2]];
  for (const [name, ids] of [["water", row[0]], ["lava", row[1]]]) {
    const q = region();
    for (let x = 18; x < 30; x++) for (let z = 18; z < 26; z++) q[idx(x, floorY, z)] = ID.stone;
    for (let k = 0; k < 4; k++) for (let z = 20; z < 24; z++) q[idx(22 + k, floorY + 1, z)] = ids[k];
    const sections = meshColumn(q, skyAll(), blkAll(), span(floorY + 2));
    const layers = sections.flatMap(sec => name === "water" ? [sec.bl] : [sec.op, sec.bl]).filter(l => l);
    const tops = []; // per quad: [[x, y, z, ed2, ed3] x4]
    for (const mesh of layers) for (let v = 0; v < mesh.pos.length / 3; v += 4) {
      const pts = [0, 1, 2, 3].map(k => [mesh.pos[(v + k) * 3], mesh.pos[(v + k) * 3 + 1], mesh.pos[(v + k) * 3 + 2], mesh.ed[(v + k) * 4 + 2], mesh.ed[(v + k) * 4 + 3]]);
      if (pts.every(p => p[1] > floorY + 1 - 0.01 && p[1] < floorY + 2 + 0.01) && new Set(pts.map(p => p[1].toFixed(3))).size >= 1 && pts.some(p => p[1] > floorY + 1.05) && pts.every(p => Math.abs(p[0] - Math.round(p[0])) < 1e-6)) tops.push(pts);
    }
    const heightAt = (x, z) => { for (const t of tops) for (const p of t) if (p[0] === x - CS && p[2] === z - CS) return p[1] - floorY - 1; return NaN; };
    const h = [23, 24, 25].map(x => heightAt(x, 21));
    ok(`${name} surface slopes down along the steps (heights ${h.map(v => v.toFixed(2)).join(" ")})`, h.every((v, k) => k === 0 || v < h[k - 1]));
    ok(`${name} top is lower than a full block`, h.every(v => v > 0 && v < 1));
    const edge = tops.flat().filter(p => p[0] === 24 - CS && p[2] === 21 - CS)[0];
    ok(`${name} flow points toward the lower cells (+x)`, edge && edge[3] > 128 + 10, edge && edge.join());
  }
}
// 5. foam comes from the flow data (water 2.3.2): white water (churn, the occlusion bits of a water top's light: rgblight.js) only where a fall lands,
// fading with the distance; still water has no churn and no flow; water spreading on flat ground is slow
{
  /** Pure function. Water top corners of a meshed region: [x, z (column-local), churn level 0..3, flow x, flow z (bytes)]. */
  const waterTops = (q, yTop) => {
    const out = [];
    for (const mesh of meshColumn(q, skyAll(), blkAll(), span(yTop + 1)).map(s => s.bl).filter(l => l)) for (let v = 0; v < mesh.pos.length / 3; v++) {
      const y = mesh.pos[v * 3 + 1];
      const l = unpackVertexLight(mesh.lt, v * 4);
      if (y > yTop - 0.2 && y < yTop + 1.01 && l.shade === 1) out.push([mesh.pos[v * 3], mesh.pos[v * 3 + 2], l.ao, mesh.ed[v * 4 + 2], mesh.ed[v * 4 + 3]]);
    }
    return out;
  };
  const pool = (fall) => {
    const q = region(), y = 20;
    for (let x = 18; x <= 33; x++) for (let z = 18; z <= 24; z++) { q[idx(x, y - 2, z)] = ID.stone; q[idx(x, y - 1, z)] = ID.water_8; }
    for (let x = 17; x <= 34; x++) for (const z of [17, 25]) q[idx(x, y - 1, z)] = ID.stone;
    for (const x of [17, 34]) for (let z = 17; z <= 25; z++) q[idx(x, y - 1, z)] = ID.stone;
    if (fall) { for (let yy = y; yy < y + fall; yy++) q[idx(19, yy, 21)] = ID.water_7; q[idx(19, y + fall, 21)] = ID.water_8; }
    return waterTops(q, y - 1);
  };
  const still = pool(0);
  ok("a still pool has no churn and no flow", still.length > 0 && still.every(t => t[2] === 0 && t[3] === 128 && t[4] === 128), `${still.length} corners`);
  const fallen = pool(12);
  const churnAt = dx => Math.max(...fallen.filter(t => Math.abs(t[0] - (19 - CS + dx)) < 0.01).map(t => t[2]));
  const profile = [1, 3, 5, 8, 12].map(churnAt);
  ok(`a 12 block fall makes white water that fades with distance (churn by distance ${profile.join(" ")})`, profile[0] >= 2 && profile.every((c, k) => k === 0 || c <= profile[k - 1]) && profile[4] === 0);
  const q = region(), y = 20; // water spreading from a source over flat stone: slow, so no churn and small flow
  for (let x = 18; x <= 30; x++) for (let z = 18; z <= 24; z++) q[idx(x, y - 1, z)] = ID.stone;
  for (let k = 0; k < 8; k++) for (let z = 20; z <= 22; z++) q[idx(19 + k, y, z)] = ID[`water_${8 - k}`];
  const slow = waterTops(q, y).filter(t => t[1] === 21 - CS && t[0] > 20 - CS && t[0] < 25 - CS);
  ok("water spreading on flat ground is slow and churns nothing", slow.length > 0 && slow.every(t => t[2] === 0 && t[3] > 128 && t[3] < 128 + 26), slow.map(t => t[3]).join());
}
// 6. particle motion blur (effects/blur.js): per-particle values reach all four corners; the last frame's view follows the camera, and a
// camera cut (a jump of more than CUT_DISTANCE blocks) starts the frame without streaks
{
  const {spreadToCorners, particleQuads, MotionFrame, CUT_DISTANCE} = await import("../src/game/effects/blur.js");
  const THREE = await import("three");
  ok("spreadToCorners copies a particle's value to its 4 corners", spreadToCorners(new Float32Array([7, 8]), 1, new Float32Array(8), 0, 2).join() === "7,7,7,7,8,8,8,8");
  const quads = particleQuads(3);
  ok("particleQuads: 4 corners and 6 indices per particle, nothing drawn yet", quads.getAttribute("position").count === 12 && quads.index.count === 18 && quads.drawRange.count === 0);
  const uniforms = {}, frame = new MotionFrame(uniforms), cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 500);
  const place = (x, yaw) => { cam.position.set(x, 0, 0); cam.rotation.set(0, yaw, 0); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); };
  place(0, 0); frame.begin(cam, 960, 540); frame.end(cam);
  place(0.5, 0.1); frame.begin(cam, 960, 540);
  const moved = !uniforms.uPrevViewProj.value.equals(frame.now);
  frame.end(cam); place(0.5 + CUT_DISTANCE + 1, 0.1); frame.begin(cam, 960, 540);
  ok("the previous view is last frame's camera; a camera cut drops it", moved && uniforms.uPrevViewProj.value.equals(frame.now) && uniforms.uViewPx.value.x === 960);
}
// 7. sky streaks (stars, sun, moon): the turn between two frames and how many samples the sky shader takes along it
{
  const {rotationAngle, skyStreak, MotionFrame, SKY_STREAK_MAX_STEPS} = await import("../src/game/effects/blur.js");
  const THREE = await import("three");
  ok("rotationAngle: none, and a quarter turn", rotationAngle([1, 0, 0, 0, 1, 0, 0, 0, 1]) === 0 && Math.abs(rotationAngle([0, 0, -1, 0, 1, 0, 1, 0, 0]) - Math.PI / 2) < 1e-9);
  ok("skyStreak: still is one sample, a slow turn is a short streak, a fast turn is cut", skyStreak(0, 0.0013).join() === "1,0" && skyStreak(0.01, 0.0013).join() === "4,1" && skyStreak(0.2, 0.0013)[1] < 0.2);
  ok("skyStreak never takes more samples than the cap", skyStreak(3, 0.01)[0] === SKY_STREAK_MAX_STEPS);
  const uniforms = {}, frame = new MotionFrame(uniforms), cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 500);
  const yaw = a => { cam.rotation.set(0, a, 0); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); };
  yaw(0); frame.begin(cam, 960, 540); frame.end(cam);
  yaw(0.02); frame.begin(cam, 960, 540);
  const turn = new THREE.Vector3(0, 0, -1).applyMatrix3(uniforms.uSkyTurn.value);
  ok("a yaw of 0.02 is one streak of that angle: the turn moves a direction by 0.02 and the sky takes samples", Math.abs(Math.acos(turn.z * -1) - 0.02) < 1e-6 && uniforms.uSkyStreak.value.x > 1);
  frame.setEnabled(false); frame.begin(cam, 960, 540);
  ok("with the setting off the sky takes one sample", uniforms.uSkyStreak.value.x === 1 && uniforms.uStreakOn.value === 0);
}
// 8. shot streaks (effects/blur.js sweepSpan, military/guns.js ricochetEnd): a flight is a box from where the shot was to where it is; a ricochet leaves along the mirror line
{
  const {sweepSpan, SWEEP_MAX, SWEEP_CUT} = await import("../src/game/effects/blur.js");
  const {ricochetEnd} = await import("../src/game/military/guns.js");
  const {streakLeg} = await import("../src/game/effects/blur.js");
  ok("streakLeg: the longer leg of a bounce is the streak", streakLeg([0, 0, 0], [0, -3, 0], [1, -3, 0]).join() === "0,0,0" && streakLeg([0, 0, 0], [0, -1, 0], [2, 0, 0]).join() === "0,-1,0" && streakLeg([0, 0, 0], null, [2, 0, 0]).join() === "0,0,0");
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  const span = sweepSpan([0, 0, 0], [0, 0, -1], 0.1);
  ok("sweepSpan: a 1 block flight centres half a block behind the head and stretches the box 11 times", near(span.center, [0, 0, -0.5]) && Math.abs(span.scale - 11) < 1e-9, JSON.stringify(span));
  ok("sweepSpan: slower than its own length is no streak, a longer flight is cut to SWEEP_MAX, a placement draws none", sweepSpan([0, 0, 0], [0, 0, -0.05], 0.1) === null && Math.abs(sweepSpan([0, 0, 0], [0, 0, -4], 0.1).scale - (0.1 + SWEEP_MAX) / 0.1) < 1e-9 && sweepSpan([0, 0, 0], [SWEEP_CUT + 1, 0, 0], 0.1) === null);
  const end = ricochetEnd([0, 0, 0], [Math.SQRT1_2, -Math.SQRT1_2, 0], [0, 1, 0], [0, 0, 0]);
  ok("ricochetEnd: a bullet skimming a floor leaves upward and on, 3 blocks long", near(end.map(v => +v.toFixed(6)), [2.12132, 2.12132, 0]) && Math.abs(Math.hypot(...end) - 3) < 1e-9, end.join());
}
console.log(process.exitCode ? "FAILED" : "all effects checks passed");
