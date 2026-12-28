// The light of a cube world changes a little at a time as a walker crosses an edge (owner msg 293), not by a quarter turn: space/rounded.js.
// Run: node tests/space_rounded.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {roundedNormal, smoothFrame, faceStops, EDGE_BLEND} from "../src/game/space/rounded.js";
import {makeChart} from "../src/game/space/cube.js";
import {groundFrame} from "../src/game/space/belt.js";
import {CUBE_WORLDS} from "../src/game/space/worlds.js";
import {len, sub, vdot} from "../src/game/space/belt.js";
import {makeBodyMesh, faceShade, pillarShade} from "../src/game/space/view.js";

const ok = name => console.log("ok", name);
const near = (a, b, eps, what) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= eps), `${what}: ${a.map(v => v.toFixed(4))} vs ${b.map(v => v.toFixed(4))}`);

// the middle of a face keeps its normal; an edge is the mean of two, a corner of three; everything is unit length
{
  near(roundedNormal([0, 8, 0], 8), [0, 1, 0], 1e-12, "face middle");
  near(roundedNormal([8, 0, -2], 8), [1, 0, 0], 1e-12, "inside the flat middle");
  near(roundedNormal([8, 8, 0], 8), [Math.SQRT1_2, Math.SQRT1_2, 0], 1e-12, "edge");
  near(roundedNormal([-8, 8, 8], 8), [-1, 1, 1].map(v => v / Math.sqrt(3)), 1e-12, "corner");
  for (let i = 0; i < 500; i++) {
    const u = [Math.random() * 2 - 1, Math.random() * 2 - 1], f = i % 3, p = [0, 0, 0]; p[f] = (i & 1 ? 1 : -1) * 8; p[(f + 1) % 3] = u[0] * 8; p[(f + 2) % 3] = u[1] * 8;
    assert.ok(Math.abs(len(roundedNormal(p, 8)) - 1) < 1e-12);
  }
  ok("rounded normal: face middle, edge, corner, unit length");
}

// continuous over the surface: a tiny step across any edge changes the normal by about the step
{
  for (let i = 0; i < 300; i++) {
    const t = Math.random() * 2 - 1, d = 1e-6, a = [8, 8 - d, t * 8], b = [8 - d, 8, t * 8];
    assert.ok(len(sub(roundedNormal(a, 8), roundedNormal(b, 8))) < 1e-4, "across an edge");
  }
  ok("rounded normal is continuous across edges");
}

// a walker's frame: walking over an edge of every cube world turns it through the band, a little each block
{
  const STEP = 1, MAX_TURN = 0.02; // per block; the band turns a quarter turn over EDGE_BLEND * half blocks each side: 1.57 / 360 is 0.0044 rad per block, at most 1.5 times that
  for (const W of CUBE_WORLDS) {
    const chart = makeChart(W.N, 2), half = W.N / 2;
    for (const along of ["x", "z"]) {
      let prev = null, worstTrue = 0, worstSmooth = 0, turned = 0;
      for (let s = -half * EDGE_BLEND * 1.2; s <= half * EDGE_BLEND * 1.2; s += STEP) {
        const x = along === "x" ? half - 1 + s : 0, z = along === "z" ? half - 1 + s : 0, g = groundFrame({N: W.N}, chart, x, z, null), f = smoothFrame(g.frame, g.P, W.N);
        for (const [k, v] of Object.entries(f)) assert.ok(Math.abs(len(v) - 1) < 1e-9, `${W.id} ${k} is a unit vector`);
        assert.ok(Math.abs(vdot(f.n, f.A)) < 1e-9 && Math.abs(vdot(f.n, f.B)) < 1e-9, `${W.id} frame is orthogonal`);
        if (prev) { worstTrue = Math.max(worstTrue, len(sub(g.frame.n, prev.n))); for (const k of ["n", "A", "B"]) worstSmooth = Math.max(worstSmooth, len(sub(f[k], prev.f[k]))); }
        prev = {n: g.frame.n, f};
        turned = Math.acos(Math.max(-1, Math.min(1, vdot(f.n, [0, 1, 0]))));
      }
      assert.ok(worstTrue > 1, `${W.id} ${along}: the true frame jumps at the edge (${worstTrue.toFixed(2)})`);
      assert.ok(worstSmooth <= MAX_TURN, `${W.id} ${along}: the smooth frame turns at most ${MAX_TURN} per block, got ${worstSmooth.toFixed(4)}`);
      assert.ok(Math.abs(turned - Math.PI / 2) < 0.2, `${W.id} ${along}: it ends on the next face (up turned ${turned.toFixed(2)})`);
    }
  }
  ok("a walk over an edge turns the frame smoothly, on every cube world");
}

// the shading grid of a face: ascending stops from 0 to 1, symmetric, close together only where the normal changes
{
  assert.deepEqual(faceStops(0.4, 2).map(v => +v.toFixed(6)), [0, 0.1, 0.2, 0.5, 0.8, 0.9, 1]);
  const stops = faceStops();
  assert.equal(stops[0], 0); assert.equal(stops.at(-1), 1);
  stops.forEach((t, i) => { if (i) assert.ok(t > stops[i - 1]); assert.ok(Math.abs(t + stops[stops.length - 1 - i] - 1) < 1e-12); });
  assert.ok(faceStops(1.0, 4).length > 4 && faceStops(1.0, 4).every(t => t >= 0 && t <= 1));
  ok("face shading grid");
}

// the drawn cube is shaded by the same function: a vertex shared by two faces (on an edge) gets the same light from both, the face turned to the sun is lit, the far one dark
{
  const N = 64, mesh = makeBodyMesh({N, colour: "#808080"}, null), sun = [0.3, 0.8, 0.52].map((v, _, a) => v / Math.hypot(...a)), seen = new Map();
  mesh.faces.forEach((face, fi) => {
    const pos = face.geometry.attributes.position.array, shade = faceShade(pos, N / 2, sun, new Float32Array(pos.length));
    for (let i = 0; i < pos.length / 3; i++) {
      const key = [...pos.slice(i * 3, i * 3 + 3)].map(v => v.toFixed(3)).join();
      if (seen.has(key)) assert.ok(Math.abs(seen.get(key) - shade[i * 3]) < 1e-6, `face ${fi} shares ${key} with another face`);
      seen.set(key, shade[i * 3]);
    }
  });
  const middle = fi => { const g = mesh.faces[fi].geometry.attributes.position.array, c = new Float32Array(g.length); faceShade(g, N / 2, sun, c); const k = Math.floor(g.length / 3 / 2); return c[k * 3]; };
  assert.ok(middle(2) > 0.8 && middle(3) < 0.2, "the +y face is lit and the -y face is dark");
  assert.ok(seen.size < mesh.faces.length * mesh.faces[0].geometry.attributes.position.count, "faces share their edge vertices");
  ok("the drawn cube is shaded smoothly, the same on both sides of an edge");
}

// the world pillars: six meshes, one per face, every arm of a face's mesh lies beyond that face's plane (so the arms can be drawn before the cube when the face is turned away and
// the cube covers them: the bright lines seen through the Moon); each is lit by its own normal
{
  const W = CUBE_WORLDS[0], N = 64, h = N / 2, mesh = makeBodyMesh({N, colour: "#808080"}, W);
  assert.equal(mesh.pillars.length, 6);
  mesh.pillars.forEach(({mesh: m, face}) => {
    const k = face >> 1, out = face & 1 ? -1 : 1, pos = m.geometry.attributes.position.array;
    for (let i = 0; i < pos.length / 3; i++) assert.ok(out * pos[i * 3 + k] >= h - 1e-6, `arm of face ${face} starts at the face`);
    assert.equal(m.geometry.attributes.color.count, m.geometry.attributes.position.count);
  });
  const sun = [0, 1, 0], c = pillarShade(new Float32Array([0, 1, 0, 0, -1, 0, 1, 0, 0]), sun, new Float32Array(9));
  assert.ok(c[0] > 1 && c[3] < 0.2 && Math.abs(c[6] - c[3]) < 1e-6, "lit top, dark underside and side");
  ok("pillar arms stand outside their face and are lit by their normals");
}

console.log("space rounded checks pass");
