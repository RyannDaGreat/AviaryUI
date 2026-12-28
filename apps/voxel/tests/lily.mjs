// Node checks (no browser) for the lily pads: game/lilypads.js (turn, nudge, size, an upward-facing quad) and the pad's collision sheet.
// Usage (from apps/voxel):  node tests/lily.mjs
import {cellHash, padPose, padQuad, PAD_NUDGE, PAD_SCALE} from "../src/game/lilypads.js";
import {ID, collisionBoxes} from "../src/game/blocks.js";
// ---- lily pads
{
const ok = (c, label) => { if (!c) throw new Error("FAILED " + label); console.log("ok", label); };
ok(cellHash(3, 4) === cellHash(3, 4) && cellHash(3, 4) !== cellHash(4, 3) && cellHash(3, 4, 1) !== cellHash(3, 4, 2), "hash");
const angles = new Set(), quarter = new Set();
for (let x = -50; x < 50; x++) for (let z = -50; z < 50; z++) {
  const p = padPose(x, z);
  ok0(p.angle >= 0 && p.angle < 2 * Math.PI && Math.abs(p.dx) <= PAD_NUDGE && Math.abs(p.dz) <= PAD_NUDGE && p.scale >= PAD_SCALE[0] && p.scale <= PAD_SCALE[1]);
  angles.add(Math.floor(p.angle / (Math.PI / 12))); quarter.add(Math.floor(p.angle / (Math.PI / 2)));
}
function ok0(c) { if (!c) throw new Error("pose out of range"); }
ok(angles.size === 24 && quarter.size === 4, `turns spread over all 24 bins and 4 quadrants (${angles.size}, ${quarter.size})`);
const q = padQuad(0.5, 0, 0.5, {angle: 0, scale: 1, dx: 0, dz: 0, dy: 0});
ok(JSON.stringify(q.pts[0]) === "[0,0,0]", "no turn corner");
const h = padQuad(0.5, 0, 0.5, {angle: Math.PI, scale: 1, dx: 0, dz: 0, dy: 0});
ok(h.pts[0].map(v => Math.round(v * 100) / 100).join() === "1,0,1", "half turn corner");
// facing up: (p1-p0) x (p2-p0) has +y
const e = (a, b) => a.map((v, i) => v - b[i]), cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
for (const ang of [0, 1, 2, 3, 4, 5, 6]) { const {pts} = padQuad(0.5, 0, 0.5, {angle: ang, scale: 0.9, dx: 0.05, dz: -0.05, dy: 0}); ok(cr(e(pts[1], pts[0]), e(pts[2], pts[0]))[1] > 0, `faces up at angle ${ang}`); }
const box = collisionBoxes(ID.lily_pad);
ok(box && box[0][4] > 0 && box[0][4] < 1, `lily pad collision sheet ${JSON.stringify(box)}`);

}
