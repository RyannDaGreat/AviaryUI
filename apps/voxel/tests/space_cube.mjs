// Cube world geometry (src/game/space/cube.js): the chart, edge crossing, re-centring, corners. No browser.
// Run: node tests/space_cube.mjs     Exit code 1 when a check fails.
import {walk, makeChart, develop, surfacePoint, faceCell, locate, place, recentre, moveBetween, cornerDistance, neighbours, canonFrame,
  chartToExtra, chartFromExtras, rotOf, cross, NORMALS, toChartDir, fromChartDir} from "../src/game/space/cube.js";

let failed = 0, passed = 0;
const check = (name, ok, info = "") => { if (!ok) { console.log("FAIL", name, info); failed++; } else passed++; };
const log = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; else passed++; };
const N = 64;
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Seeded random numbers (mulberry32) so a failure repeats. */
const rnd = (() => { let s = 12345; return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();

// canonical frames are right-handed: B = A x n, and the six faces' frames are all distinct axes
for (let f = 0; f < 6; f++) { const {n, A, B} = canonFrame(f); check(`canon frame ${f} B = A x n`, cross(A, n).every((c, i) => c === B[i])); check(`canon frame ${f} A, B tangent`, A.every((c, i) => !(c && n[i])) && B.every((c, i) => !(c && n[i]))); }
log("canonical frames", true);

// a belt of four faces closes: walking 4 N along A or B comes back to the same face, frame and spot
for (let f = 0; f < 6; f++) for (const axis of ["a", "b"]) {
  const {n, A, B} = canonFrame(f), s0 = {n, A, B, a: 10.5, b: 20.25}, s = walk(s0, axis, 4 * N, N);
  check(`belt closes face ${f} axis ${axis}`, s.a === s0.a && s.b === s0.b && [s.n, s.A, s.B].every((v, k) => v.every((c, i) => c === [n, A, B][k][i])));
  const back = walk(walk(s0, axis, 37.5, N), axis, -37.5, N);
  check(`walk back face ${f} axis ${axis}`, Math.abs(back.a - s0.a) < 1e-9 && Math.abs(back.b - s0.b) < 1e-9 && back.n.every((c, i) => c === n[i]));
}
log("belts close and walks reverse", true);

// every crossing keeps the frame right-handed and lands on the cube surface
for (let k = 0; k < 2000; k++) {
  const f = Math.floor(rnd() * 6), {n, A, B} = canonFrame(f);
  const s = walk(walk({n, A, B, a: rnd() * N, b: rnd() * N}, "a", (rnd() - 0.5) * 10 * N, N), "b", (rnd() - 0.5) * 10 * N, N);
  check("frame stays right-handed", cross(s.A, s.n).every((c, i) => c === s.B[i]));
  const P = surfacePoint(s, N);
  check("point on the surface", Math.abs(Math.max(...P.map(Math.abs)) - N / 2) < 1e-9, P.join());
}
log("crossings keep frames right-handed and on the cube", true);

// the chart is a true development: neighbouring chart cells are neighbours on the cube, except along the cut rays from corners
const chart = makeChart(N, 2, 0, 0);
/** Query (pure). Whether a chart point is near a cut: inside the corner disc or near a diagonal of a corner quadrant. */
function nearCut(x, z, c, margin) {
  const a = x - c.ox, b = z - c.oz;
  for (const cu of [0, N]) for (const cv of [0, N]) if (Math.max(Math.abs(a - cu), Math.abs(b - cv)) < margin) return true;
  const ia = Math.floor(a / N), ib = Math.floor(b / N);
  if (ia === 0 || ib === 0) return false;
  const da = Math.abs(a - (a < 0 ? 0 : N)), db = Math.abs(b - (b < 0 ? 0 : N));
  if (Math.abs(da - db) < margin) return true;
  // the far faces of a belt also have corners: off the belt, their edge lines run on as cuts (x = kN in the half walked along A first, z = kN in the other)
  const off = v => Math.abs(v - Math.round(v / N) * N) < margin;
  return da >= db ? off(a) : off(b);
}
let bad = 0, tried = 0;
for (let k = 0; k < 20000; k++) {
  const x = (rnd() - 0.5) * 6 * N, z = (rnd() - 0.5) * 6 * N;
  if (nearCut(x, z, chart, 2)) continue;
  tried++;
  const p = surfacePoint(develop(chart, x, z), N);
  for (const [dx, dz] of [[0.5, 0], [0, 0.5]]) {
    if (nearCut(x + dx, z + dz, chart, 2)) continue;
    const q = surfacePoint(develop(chart, x + dx, z + dz), N);
    if (dist3(p, q) > 0.5 + 1e-9) bad++; // a straight half block step is at most half a block in 3D (less when it folds over an edge)
  }
}
log("neighbouring chart points are neighbours on the cube", bad === 0, `${tried} points, ${bad} broken`);

// the surface is laid flat: walking along a strip, the 3D path length equals the chart length (no stretching)
{
  let len = 0, prev = surfacePoint(develop(chart, -3.3 * N, 10.5), N);
  for (let x = -3.3 * N + 0.25; x <= 3.3 * N; x += 0.25) { const p = surfacePoint(develop(chart, x, 10.5), N); len += dist3(p, prev); prev = p; }
  log("strip walk keeps length (no stretch except at folds)", len <= 6.6 * N + 1e-6 && len > 6.6 * N - 2, `chart ${(6.6 * N).toFixed(1)} 3D ${len.toFixed(1)}`);
}

// place is the inverse of locate on the primary squares
let worst = 0;
for (let k = 0; k < 4000; k++) {
  const sq = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0]][k % 6];
  const x = (sq[0] + rnd()) * N, z = (sq[1] + rnd()) * N, c = locate(chart, x, z), p = place(chart, c.face, c.u, c.v);
  worst = Math.max(worst, Math.abs(p.x - x), Math.abs(p.z - z));
  check("place rot equals locate rot", p.rot === c.rot);
}
log("place inverts locate on the primary squares", worst < 1e-9, `worst ${worst}`);

// neighbours across canonical edges agree with walking
for (let f = 0; f < 6; f++) {
  const {n, A, B} = canonFrame(f), nb = neighbours(f);
  const across = [walk({n, A, B, a: 0.5, b: N / 2}, "a", -1, N), walk({n, A, B, a: N - 0.5, b: N / 2}, "a", 1, N), walk({n, A, B, a: N / 2, b: 0.5}, "b", -1, N), walk({n, A, B, a: N / 2, b: N - 0.5}, "b", 1, N)];
  check(`neighbours of ${f}`, across.every((s, i) => NORMALS[nb[i]].every((c, j) => c === s.n[j])));
}
log("neighbours table matches walks", true);

// re-centring keeps the land around the walker: a player who steps over an edge sees nothing move within a big radius
{
  let changed = 0, samples = 0;
  for (const [px, pz] of [[N + 1, N / 2], [-1, N / 2], [N / 2, -1], [N / 2, N + 1]]) {
    const next = recentre(chart, px, pz);
    check("recentre moves the centre face", next !== chart);
    check("recentre centre face holds the player", (() => { const s = develop(next, px, pz); return s.ia === 0 && s.ib === 0; })());
    for (let k = 0; k < 3000; k++) {
      const x = px + (rnd() - 0.5) * N * 0.8, z = pz + (rnd() - 0.5) * N * 0.8;
      if (nearCut(x, z, chart, 3) || nearCut(x, z, next, 3)) continue;
      samples++;
      const a = locate(chart, x, z), b = locate(next, x, z);
      if (a.face !== b.face || Math.abs(a.u - b.u) > 1e-9 || Math.abs(a.v - b.v) > 1e-9 || a.rot !== b.rot) changed++;
    }
  }
  log("re-centring keeps the land near the player", changed === 0, `${samples} samples, ${changed} moved`);
}

// a long walk east round the belt: re-centre at every edge; the walker comes back to the start face after four faces
{
  let c = chart, faces = [];
  for (let x = N / 2; x <= N / 2 + 4 * N; x += 8) { c = recentre(c, x, N / 2); faces.push(locate(c, x, N / 2).face); }
  const order = faces.filter((f, i) => i === 0 || f !== faces[i - 1]);
  log("walk round the belt visits four faces and returns", order.length === 5 && order[0] === order[4] && new Set(order).size === 4, order.join(" "));
}

// a walk that goes round a corner region and back gives the same land (consistency of recentre along a closed path that avoids corners)
{
  let c = chart, start = locate(c, N / 2, N / 2);
  const path = []; for (let t = 0; t <= 1; t += 1 / 400) path.push([N / 2 + 1.4 * N * Math.sin(t * Math.PI * 2), N / 2 - 1.4 * N * (1 - Math.cos(t * Math.PI * 2)) / 2]);
  for (const [x, z] of path) c = recentre(c, x, z);
  const end = locate(c, N / 2, N / 2);
  log("closed walk comes back to the same face point", end.face === start.face && Math.abs(end.u - start.u) < 1e-6 && Math.abs(end.v - start.v) < 1e-6, JSON.stringify(end));
}

// corners: the square distance to the corner is the same in every chart quadrant, so a pillar is whole however you look at it
{
  let bad2 = 0;
  for (const [cx, cz] of [[0, 0], [N, 0], [0, N], [N, N]]) for (let k = 0; k < 2000; k++) {
    const dx = (rnd() - 0.5) * 30, dz = (rnd() - 0.5) * 30, c = locate(chart, cx + dx, cz + dz), d = cornerDistance(c.face, c.u, c.v, N);
    if (Math.abs(d.r - Math.max(Math.abs(dx), Math.abs(dz))) > 1e-9 || Math.abs(d.s - Math.min(Math.abs(dx), Math.abs(dz))) > 1e-9) bad2++;
  }
  log("square distance to a corner is the same in all four quadrants", bad2 === 0, `${bad2} bad`);
  const corners = new Set();
  for (let f = 0; f < 6; f++) for (const [u, v] of [[1, 1], [N - 1, 1], [1, N - 1], [N - 1, N - 1]]) corners.add(cornerDistance(f, u, v, N).corner);
  log("eight corners, each on three faces", corners.size === 8);
}

// moving points between charts: the same cube place
{
  const other = recentre(recentre(chart, N + 3, N / 2), N + 3, -5);
  let worstMove = 0;
  for (let k = 0; k < 500; k++) {
    const x = rnd() * N, z = rnd() * N, m = moveBetween(chart, other, x, z, 0.3), a = locate(chart, x, z), b = locate(other, m.x, m.z);
    worstMove = Math.max(worstMove, Math.abs(a.u - b.u) + Math.abs(a.v - b.v) + (a.face === b.face ? 0 : 99));
  }
  log("moveBetween keeps the cube place", worstMove < 1e-9, `worst ${worstMove}`);
  // heading: a step forward along the moved yaw lands on the same cube point as a step forward in the old chart
  let worstYaw = 0;
  for (let k = 0; k < 300; k++) {
    const x = 5 + rnd() * (N - 10), z = 5 + rnd() * (N - 10), yaw = rnd() * 6.28, m = moveBetween(chart, other, x, z, yaw);
    const step = 0.5, a = locate(chart, x - Math.sin(yaw) * step, z - Math.cos(yaw) * step), b = locate(other, m.x - Math.sin(m.yaw) * step, m.z - Math.cos(m.yaw) * step);
    worstYaw = Math.max(worstYaw, Math.abs(a.u - b.u) + Math.abs(a.v - b.v));
  }
  log("moveBetween turns the heading with the chart", worstYaw < 1e-6, `worst ${worstYaw}`);
}

// chart directions and extras
{
  const f = {n: [0, 0, 1], A: [1, 0, 0], B: cross([1, 0, 0], [0, 0, 1])};
  log("chart directions invert", fromChartDir(toChartDir([0.3, 0.4, 0.5], f), f).every((c, i) => Math.abs(c - [0.3, 0.4, 0.5][i]) < 1e-12));
  const c2 = recentre(chart, N + 1, 3), back = chartFromExtras([{kind: "other"}, chartToExtra(c2)]);
  log("chart survives the extras", back.ox === c2.ox && back.oz === c2.oz && back.B.every((v, i) => v === c2.B[i]) && chartFromExtras([]) === null);
  log("rotOf of canonical axes", rotOf(canonFrame(3).A, 3) === 0 && rotOf(canonFrame(3).B, 3) === 1);
  log("faceCell example", JSON.stringify(faceCell({n: [0, 1, 0], A: [0, 0, 1], B: [-1, 0, 0], a: 1, b: 2}, 8)) === JSON.stringify({face: 2, u: 6, v: 1, rot: 1}));
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
