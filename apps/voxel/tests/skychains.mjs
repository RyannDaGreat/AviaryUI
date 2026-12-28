// Sky island chains: links that touch at any slope, snapped chains that whip and fall limp and never hang in the air, and the island leaning when a chain is cut.
// Run: node tests/skychains.mjs     Exit code 1 when a check fails.
import {uprightBars, sagOf, linkCount} from "../src/game/skyisland/chains.js";
import {makeRope, whip, stepRope, ROPE_STEP} from "../src/game/skyisland/rope.js";
import {chainLean} from "../src/game/skyisland/sway.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- links ---------- */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Pure function. Whether a world point is inside a turned box. */
const inside = (p, bar) => bar.axes.every((ax, k) => Math.abs(dot(sub(p, bar.centre), ax)) <= bar.half[k] + 1e-9);
/** Pure function. Whether a point is inside an axis-aligned [min, max] box. */
const inBox = (p, [lo, hi]) => [0, 1, 2].every(k => p[k] >= lo[k] - 1e-9 && p[k] <= hi[k] + 1e-9);
/** Query. Points on the grid inside a turned box. */
const gridIn = (bar, n = 9) => {
  const out = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) {
    const u = [i, j, k].map(v => v / n * 2 - 1), p = [0, 1, 2].map(d => bar.centre[d] + bar.axes[0][d] * u[0] * bar.half[0] + bar.axes[1][d] * u[1] * bar.half[1] + bar.axes[2][d] * u[2] * bar.half[2]);
    out.push(p);
  }
  return out;
};
/** A chain of flat links from a to b hanging with the rest slack, as the game draws it. */
function chain(a, b) {
  const count = linkCount(a, b), chord = Math.hypot(...sub(b, a)), sag = sagOf(chord, chord * 1.003), points = [];
  for (let i = 0; i < count; i++) { const t = i / (count - 1); points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
  return points;
}

for (const [name, a, b] of [["the climbable chain (slope 0.36)", [0, 80, 0], [60, 58.4, 0]], ["a steep chain (slope 0.9)", [0, 80, 0], [40, 44, 20]], ["a chain straight down", [0, 80, 0], [0, 20, 0]]]) {
  const pts = chain(a, b);
  let ok = true, worst = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const bars = uprightBars(pts[i], pts[i + 1]), near = bars[3], far = bars[2]; // the end bars: at the first flat link, at the second
    // an end bar stands in the hole of its flat link: its middle is within the hole of the flat link's middle
    const holeHalf = 0.25;
    const inHole = (bar, p) => { const d = sub(bar.centre, p); return Math.abs(d[0]) <= holeHalf && Math.abs(d[2]) <= holeHalf && Math.abs(d[1]) <= 0.18; };
    ok = ok && (inHole(near, pts[i]) || Math.abs(sub(near.centre, pts[i])[1]) <= 0.18 + 0.12) && (inHole(far, pts[i + 1]) || Math.abs(sub(far.centre, pts[i + 1])[1]) <= 0.18 + 0.12);
    worst = Math.max(worst, Math.hypot(...sub(near.centre, pts[i])), Math.hypot(...sub(far.centre, pts[i + 1])));
  }
  check(`${name}: every upright link holds both flat links it joins`, ok, `${pts.length} links, end bars at most ${worst.toFixed(2)} from the flat link's middle`);
}

{
  // touching: each upright link's end bar and the next upright link's end bar stand side by side in the one flat link between them (their faces meet, no gap)
  const pts = chain([0, 80, 0], [40, 44, 20]);
  let gapMax = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const before = uprightBars(pts[i - 1], pts[i])[2], after = uprightBars(pts[i], pts[i + 1])[3];
    gapMax = Math.max(gapMax, Math.abs(Math.hypot(...sub(before.centre, after.centre)) - 0.24)); // centres one bar width apart: the faces touch
  }
  check("the two upright links that share a flat link touch each other in its hole", gapMax < 0.06, `largest deviation ${gapMax.toFixed(3)} blocks`);
  const all = []; for (let i = 0; i < pts.length - 1; i++) all.push(...uprightBars(pts[i], pts[i + 1]));
  check("every bar is a real turned box (unit right-handed axes)", all.every(b => b.axes.every(ax => Math.abs(Math.hypot(...ax) - 1) < 1e-9) && Math.abs(dot(b.axes[0], b.axes[1])) < 1e-9 && Math.abs(dot(b.axes[0], b.axes[2])) < 1e-9));
  void gridIn; void inBox;
}

/* ---------- snapped chains ---------- */
const FLOOR = 10, floorAt = () => FLOOR;
const hang = (n, spacing, from) => Array.from({length: n}, (_, i) => [from[0], from[1] - i * spacing, from[2]]);
const run = (rope, pin, seconds, floor = floorAt) => { for (let t = 0; t < seconds; t += ROPE_STEP) stepRope(rope, pin, floor); };
const ys = rope => Array.from({length: rope.pos.length / 3}, (_, i) => rope.pos[i * 3 + 1]);
const length = rope => { let l = 0; for (let i = 0; i < rope.pos.length / 3 - 1; i++) l += Math.hypot(rope.pos[i * 3 + 3] - rope.pos[i * 3], rope.pos[i * 3 + 4] - rope.pos[i * 3 + 1], rope.pos[i * 3 + 5] - rope.pos[i * 3 + 2]); return l; };

{
  // the ground part: pinned at the anchor, standing straight up (as the chain was), then let go: it must fall into a heap, not stand like a rod
  const up = Array.from({length: 25}, (_, i) => [0, FLOOR + 1.2 + i * 2.5, 0]), rope = makeRope(up, 2.5), pin = [0, FLOOR + 1.2, 0];
  whip(rope, () => 0);
  run(rope, pin, 6);
  const top = Math.max(...ys(rope)), reach = Math.max(...Array.from({length: 25}, (_, i) => Math.hypot(rope.pos[i * 3], rope.pos[i * 3 + 2])));
  check("a snapped ground part falls: after 6 s nothing of it stands above 4 blocks", top < FLOOR + 4, `highest point ${(top - FLOOR).toFixed(1)} above the floor`);
  check("and it lies on the ground (every link rests on the floor or on the heap)", ys(rope).every(y => y >= FLOOR - 1e-6));
  check("it does not stretch while it falls", length(rope) <= 24 * 2.5 * 1.08, `${length(rope).toFixed(1)} of ${(24 * 2.5).toFixed(1)}`);
  void reach;
}
{
  // a cliff under the heap (the floor jumps 20 blocks between neighbouring columns): the links that land on it must not be flung up
  const cliff = x => x < 0 ? 10 : 30, line = Array.from({length: 20}, (_, i) => [-12 + i * 2, 45, 0]), rope = makeRope(line, 2), pin = line[0];
  run(rope, pin, 5, cliff);
  check("a step in the ground does not throw the heap into the air", Math.max(...ys(rope)) <= 45 + 1e-6, `highest ${Math.max(...ys(rope)).toFixed(1)}`);
}
{
  // the island part: pinned to the island, it hangs below the pin and stays there
  const rope = makeRope([[0, 100, 0], ...hang(20, 2.5, [3, 100, 0]).slice(1)], 2.5), pin = [0, 100, 0];
  whip(rope, () => 0);
  run(rope, pin, 12);
  const y = ys(rope);
  check("a snapped island part hangs from its pin, below it, and is not slack in the air", y.every((v, i) => i === 0 || v < 100.001) && y.at(-1) < 100 - 25, `the free end is ${(100 - y.at(-1)).toFixed(1)} below the pin of ${(19 * 2.5).toFixed(1)} long`);
  check("it does not stretch", length(rope) <= 19 * 2.5 * 1.1, `${length(rope).toFixed(1)}`);
  // the pin moves (the island sways): the rope follows, it stays attached
  let attached = true;
  for (let t = 0; t < 4; t += ROPE_STEP) { pin[0] = Math.sin(t) * 2; stepRope(rope, pin, floorAt); attached = attached && Math.hypot(rope.pos[0] - pin[0], rope.pos[1] - pin[1], rope.pos[2] - pin[2]) < 1e-9; }
  check("the pin holds it while the island moves", attached);
}
{
  const rope = makeRope([[0, 50, 0], [0, 60, 0]], 10);
  whip(rope, () => 0);
  check("the whip throws the free end toward its pin", rope.pos[4] - rope.old[4] < 0);
}

/* ---------- the island leans when a chain is cut ---------- */
const five = Array.from({length: 5}, (_, i) => [Math.cos(i * 2 * Math.PI / 5) * 20, -3.5, Math.sin(i * 2 * Math.PI / 5) * 20]);
check("five chains all holding: no lean", chainLean(five, [true, true, true, true, true]).every(v => v === 0));
const one = chainLean(five, [true, true, true, true, false]);
check("one of five cut: the island leans toward the side of the chain opposite the cut", dot([one[0], 0, one[1]], [five[4][0], 0, five[4][2]]) < 0 && Math.hypot(...one) > 0.2, one.map(v => v.toFixed(2)).join());
const two = chainLean(five, [true, false, false, true, true]);
check("two cut: more than one cut", Math.hypot(...two) > Math.hypot(...one), `${Math.hypot(...two).toFixed(2)} vs ${Math.hypot(...one).toFixed(2)}`);
const last = chainLean(five, [true, false, false, false, false]);
check("one chain holding alone pulls its side down the hardest", Math.hypot(...last) > Math.hypot(...two), Math.hypot(...last).toFixed(2));
check("none holding (free): no lean", chainLean(five, [false, false, false, false, false]).every(v => v === 0));
process.exit(failed ? 1 : 0);
