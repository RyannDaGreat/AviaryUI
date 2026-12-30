// Quads of shaped blocks that lie side by side merge into one (shapes/merge.js, mesher.js MESH_OPTIONS.mergeShapes). Checks: the pure merge rules, and that real meshes of stair roofs,
// slabs, fences and stairs beside a wall are drawn the same merged and not (every 1/16 block sample of every face has the same tile coordinates, light and soft edge band) with fewer triangles.
import {mergeQuads, farOf, edgesOf} from "../src/game/shapes/merge.js";
import {GROUND, set, meshOf, trisOf, samplesOf} from "./meshsamples.mjs";

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) { failed++; console.log("FAIL", name, detail); } else console.log("ok  ", name, detail); };

// --- the pure rules
const q = (u0, over = {}) => ({axis: 1, positive: true, d: 4, u0, u1: u0 + 1, v0: 0, v1: 1, layer: 7, words: [5, 5, 5, 5], shade: 1, edges: 0, turn: false, ...over});
const noTurn = () => false;
check("three quads in a row merge into one", mergeQuads([q(0), q(1), q(2)], noTurn).length === 1);
check("the merged quad spans all three", (([m]) => m.u0 === 0 && m.u1 === 3)(mergeQuads([q(2), q(0), q(1)], noTurn)));
check("a gap stops the merge", mergeQuads([q(0), q(2)], noTurn).length === 2);
check("a different tile stops the merge", mergeQuads([q(0), q(1, {layer: 8})], noTurn).length === 2);
check("a different plane stops the merge", mergeQuads([q(0), q(1, {d: 5})], noTurn).length === 2);
check("light that differs between the quads stops the merge", mergeQuads([q(0), q(1, {words: [6, 6, 5, 5]})], noTurn).length === 2);
check("light that changes along u stops the merge", mergeQuads([q(0, {words: [5, 6, 5, 6]}), q(1, {words: [5, 6, 5, 6]})], noTurn).length === 2);
check("two rows side by side merge along v", mergeQuads([q(0), q(0, {v0: 1, v1: 2})], noTurn).length === 1);
check("a 2 x 2 block of quads becomes one", mergeQuads([q(0), q(1), q(0, {v0: 1, v1: 2}), q(1, {v0: 1, v1: 2})], noTurn).length === 1);
check("light that changes along v stops the v merge", mergeQuads([q(0, {words: [5, 5, 6, 6]}), q(0, {v0: 1, v1: 2, words: [5, 5, 6, 6]})], noTurn).length === 2);
check("a tile turned differently by the merged size stays apart", mergeQuads([q(0), q(1)], (axis, layer, u0, u1) => u1 - u0 > 1).length === 2);
const soft = (mU, pU) => edgesOf([mU, pU, 255, 255]);
check("a soft edge where they meet stops the merge", mergeQuads([q(0, {edges: soft(255, 1)}), q(1)], noTurn).length === 2);
const merged = mergeQuads([q(0, {edges: soft(1, 255)}), q(1), q(2, {edges: soft(255, 1)})], noTurn);
check("soft outer ends are kept, the distance grows with the length", merged.length === 1 && JSON.stringify(farOf(merged[0])) === JSON.stringify([3, 3, 255, 255]), JSON.stringify(farOf(merged[0])));

// --- real meshes
function same(name, place, fewer = true) {
  const off = meshOf(place, {mergeShapes: false}), on = meshOf(place, {mergeShapes: true}), [a, b] = [samplesOf(off), samplesOf(on)];
  let diff = 0, first = "";
  for (const [k, v] of a) if (b.get(k) !== v) { diff++; first ||= `${k}: ${v} != ${b.get(k)}`; }
  check(`${name}: drawn the same merged and not`, diff === 0 && a.size === b.size, `${a.size} samples, ${diff} differ ${first}`);
  check(`${name}: ${fewer ? "fewer" : "not more"} triangles`, fewer ? trisOf(on) < trisOf(off) : trisOf(on) <= trisOf(off), `${trisOf(off)} -> ${trisOf(on)}`);
}
same("stair roof", r => { for (let a = 0; a < 7; a++) { for (let c = 0; c < 4; c++) { set(r, 2 + a, GROUND + 1 + c, 2 + c, "oak_planks_stair_n"); set(r, 2 + a, GROUND + 1 + c, 11 - c, "oak_planks_stair_s"); } set(r, 2 + a, GROUND + 5, 6, "oak_planks"); } });
same("thatch roof", r => { for (let a = 0; a < 5; a++) for (let c = 0; c < 3; c++) { set(r, 2 + a, GROUND + 1 + c, 2 + c, "thatch_stair_n"); set(r, 2 + a, GROUND + 1 + c, 9 - c, "thatch_stair_s"); } });
same("row of slabs", r => { for (let a = 0; a < 6; a++) set(r, 2 + a, GROUND + 1, 4, "oak_planks_slab"); });
same("fence row", r => { for (let a = 0; a < 6; a++) set(r, 2 + a, GROUND + 1, 4, "fence"); }, false);
same("a lane of path blocks", r => { for (let a = 0; a < 8; a++) for (let b = 0; b < 3; b++) set(r, 2 + a, GROUND, 5 + b, "path"); });
same("a row of tables", r => { for (let a = 0; a < 6; a++) set(r, 2 + a, GROUND + 1, 5, "table_dining_oak"); }, false);
same("stairs with a wall beside", r => { for (let a = 0; a < 6; a++) set(r, 2 + a, GROUND + 1, 4, "oak_planks_stair_e"); set(r, 8, GROUND + 1, 4, "stone"); set(r, 1, GROUND + 2, 4, "stone"); });

if (failed) { console.log(failed, "checks failed"); process.exit(1); }
console.log("all shape merge checks passed");
