// Transparency tests (node, no browser). Every block has one render class and the game must draw it that way:
//   cutout      holes you can see through: tile alpha exactly 0 or 255, drawn in the opaque pass with alpha test, never hides its neighbours' faces
//   translucent tinted see-through (glass, ice, water, crystal): one constant alpha per material, drawn in the blend pass, two of them cull their shared face
//   opaque      solid, alpha 255 everywhere
// RULE: new blocks must declare their render class: `alpha: "cutout"` or `alpha: "blend"`, a tile painted to match (add a cutout tile to the CUTOUT set in
// textures.js, a blend tile to BLEND), `opaque: false`. Add a pattern to transparency_rules.mjs when the key is not covered by one yet.
// Run: node tests/transparency.mjs
import assert from "node:assert/strict";
import {blocks, ID, TILES, OPAQUE} from "../src/game/blocks.js";
import {paintTiles} from "../src/game/textures.js";
import {meshColumn} from "../src/game/mesher.js";
import {RW} from "../src/game/light.js";
import {CS, LEGACY_H as H} from "../src/game/constants.js";
import {auditBlocks, tileStats} from "./transparency_audit.mjs";
import {expectedClass, RULES} from "./transparency_rules.mjs";
/** Pure function. The mesh span of a 128-layer test region from y = 0, meshing the sections up to yMax + 1 (the 2.1 rule). @example span(20).syHi // 1 */
const span = yMax => ({y0: 0, syLo: 0, syHi: Math.min(H / CS - 1, Math.floor((yMax + 1) / CS)), floorY: 0});

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const TILE_PIXELS = 16 * 16;
/** A blend tile has at most this many different alpha values: the material alpha, a solid frame, a few highlights. */
const MAX_BLEND_ALPHAS = 3;
/** Blend tiles that are soft clouds on purpose: a gradient of many alphas (the Glowcap forest's spore cloud, a haze that thins toward its edge). */
const SOFT_BLEND = new Set(["spore_cloud"]);
// KNOWN DEFECT (not fixed here): the lvl_car boxes (shapes/machines.js carBoxes) use the blend tile lab_glass for windows but a model block meshes in the opaque pass, so the windows are not blended. Fix needs per-face routing in mesher.js.
// KNOWN DEFECT (not fixed here, other agent's blocks): these tiles have holes but the block does not declare alpha: "cutout".
const KNOWN_UNDECLARED_CUTOUT = new Set(["cult_altar", "bone_throne"]);
const KNOWN_OPAQUE_GLASS = /^lvl_car_\d$/;
/** Area of one block face. A tapered piece's face is smaller; used as an upper bound for one cap. */
const FACE_AREA = 1;

const data = paintTiles(), stats = tileStats(data), rows = auditBlocks();
const isPart = key => key.includes(":"); // multiblock parts (a revolving door's casing is opaque while the door is glass): judged as a family

test("tiles: cutout alpha is exactly 0 or 255, blend tiles keep few alphas, opaque tiles are 255", () => {
  stats.forEach((s, layer) => {
    if (s.kind === "cutout") assert.equal(s.partial, 0, `${s.name}: cutout tile with partial alpha ${s.lo}..${s.hi}`);
    if (s.kind === "blend") {
      assert.equal(s.clear, 0, `${s.name}: blend tile with clear pixels`);
      const alphas = new Set(Array.from({length: TILE_PIXELS}, (_, i) => data[layer * TILE_PIXELS * 4 + i * 4 + 3]));
      assert.ok(alphas.size <= MAX_BLEND_ALPHAS || SOFT_BLEND.has(s.name), `${s.name}: blend tile with ${alphas.size} alpha values`);
    }
  });
});

test("passes: no translucent tile is drawn in the opaque pass, nothing with holes is flagged opaque", () => {
  for (const flag of ["blend-tile-in-opaque-pass", "opaque-flag-with-holes", "declared-blend-in-opaque-pass"]) {
    const bad = rows.filter(r => r.flags.includes(flag) && !KNOWN_OPAQUE_GLASS.test(r.key)).map(r => r.key);
    assert.deepEqual(bad, [], `${flag}: ${bad.slice(0, 10).join(", ")}`);
  }
});

test("declaration: a block with cutout holes declares alpha cutout", () => {
  const bad = rows.filter(r => r.flags.includes("undeclared-cutout") && !KNOWN_UNDECLARED_CUTOUT.has(r.key)).map(r => r.key);
  assert.deepEqual(bad, [], `declare alpha: "cutout" on: ${bad.slice(0, 20).join(", ")}`);
});

test("blend pass: a block that draws in the blend pass has a blend or cutout tile there (water twins of waterlogged blocks use the water tile)", () => {
  const bad = rows.filter(r => r.flags.includes("blend-pass-all-opaque") && !isPart(r.key)).map(r => r.key);
  assert.deepEqual(bad, [], bad.join(", "));
});

test("expected class: every block is drawn in the class its key says", () => {
  // A plant that stands in water (seaweed, kelp, coral fans, anemone, lanternweed: `liquid: "water"` on a non-liquid shape) draws its own cutout in the
  // opaque pass AND the water around it in the blend pass. That water layer is the block's water, not its own class, so it does not make the plant translucent.
  const kindOf = new Map(stats.map(s => [s.name, s.kind]));
  const ownBlKinds = r => blocks[r.id].liquid && blocks[r.id].shape !== "liquid" ? r.bl.filter(n => n !== "water").map(n => kindOf.get(n)) : r.blKinds;
  const actual = r => ownBlKinds(r).includes("blend") ? "translucent" : r.opKinds.includes("cutout") || ownBlKinds(r).includes("cutout") ? "cutout" : "opaque";
  const bad = rows.filter(r => r.passes !== "none" && !KNOWN_UNDECLARED_CUTOUT.has(r.key) && !r.key.includes("~wet") && !isPart(r.key) && expectedClass(r.key) !== actual(r)).map(r => `${r.key}: expected ${expectedClass(r.key)}, drawn ${actual(r)}`);
  assert.deepEqual(bad, []);
});

test("rails: every rail piece is a cutout in the opaque pass with a tile that has clear pixels", () => {
  const rails = rows.filter(r => /^(track_|mine_rail|rail_[xz]$)/.test(r.key));
  assert.ok(rails.length > 20, `only ${rails.length} rail pieces`);
  for (const r of rails) {
    assert.ok(r.opKinds.includes("cutout"), `${r.key} draws ${r.op.join(",")} (${r.opKinds}), not a cutout`);
    assert.equal(blocks[r.id].opaque, false, `${r.key} is flagged opaque`);
  }
});

test("rules: expectedClass examples", () => {
  assert.equal(expectedClass("track_x"), "cutout");
  assert.equal(expectedClass("glass_red"), "translucent");
  assert.equal(expectedClass("icicle_12_8"), "translucent");
  assert.equal(expectedClass("stalac_12_8"), "opaque");
  assert.equal(expectedClass("stone"), "opaque");
  assert.ok(RULES.length > 10);
});

/** Pure function. Area of the quad whose four corners start at vertex v of a position array (x, y, z per vertex). */
function quadArea(pos, v) {
  const p = k => pos.subarray((v + k) * 3, (v + k) * 3 + 3), a = p(0), b = p(1), c = p(3);
  const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]);
}

/** Query. Surface area per tile that meshColumn emits for the given cells {x, y, z, id}, one table per pass (greedy meshing merges neighbouring faces, so area, not quads, is the stable count). Cells sit in the middle of the region on a bedrock floor. */
function quads(cells) {
  const region = new Uint16Array(RW * RW * H), sky = new Uint8Array(RW * RW * H).fill(15), blk = new Uint8Array(RW * RW * H), mid = 16 + 6;
  const at = (x, y, z) => ((y * RW) + (mid + z)) * RW + mid + x;
  for (let x = -3; x <= 6; x++) for (let z = -3; z <= 3; z++) region[at(x, 0, z)] = ID.bedrock;
  for (const c of cells) region[at(c.x, 1 + c.y, c.z)] = c.id;
  const out = {op: {}, bl: {}};
  for (const section of meshColumn(region, sky, blk, span(2))) for (const pass of ["op", "bl"]) {
    const m = section[pass];
    if (!m) continue;
    for (let v = 0; v < m.pos.length / 3; v += 4) { const name = TILES[Math.round(m.uvw[v * 3 + 2])]; out[pass][name] = (out[pass][name] ?? 0) + quadArea(m.pos, v); }
  }
  return out;
}

test("culling: stone keeps its face next to a cutout; two glass blocks cull their shared face", () => {
  const stoneAlone = quads([{x: 0, y: 0, z: 0, id: ID.stone}]).op.stone;
  const beside = quads([{x: 0, y: 0, z: 0, id: ID.stone}, {x: 1, y: 0, z: 0, id: ID.oak_leaves}]).op.stone;
  assert.equal(beside, stoneAlone, "stone lost a face next to leaves");
  const track = quads([{x: 0, y: 0, z: 0, id: ID.stone}, {x: 1, y: 0, z: 0, id: ID.track_x}]).op.stone;
  assert.equal(track, stoneAlone, "stone lost a face next to a rail");
  const one = quads([{x: 0, y: 0, z: 0, id: ID.glass}]).bl.glass, two = quads([{x: 0, y: 0, z: 0, id: ID.glass}, {x: 1, y: 0, z: 0, id: ID.glass}]).bl.glass;
  assert.equal(two, 2 * one - 2, `two glass blocks drew ${two} faces, one draws ${one}`);
  const iceOne = quads([{x: 0, y: 0, z: 0, id: ID.ice}]).bl.ice, iceTwo = quads([{x: 0, y: 0, z: 0, id: ID.ice}, {x: 1, y: 0, z: 0, id: ID.ice}]).bl.ice;
  assert.equal(iceTwo, 2 * iceOne - 2, "two ice blocks keep their shared face");
  assert.ok(OPAQUE[ID.stone] === 1 && OPAQUE[ID.glass] === 0 && OPAQUE[ID.oak_leaves] === 0 && OPAQUE[ID.track_x] === 0);
});

test("formations: stacks join without end caps inside, icicles are translucent, stalactites opaque", () => {
  const stack = quads([{x: 0, y: 1, z: 0, id: ID.icicle_12_8}, {x: 0, y: 0, z: 0, id: ID.icicle_8_4}]);
  const single = quads([{x: 0, y: 0, z: 0, id: ID.icicle_8_4}]);
  const iceIn = q => Object.keys(q.op).filter(n => n.startsWith("icicle"));
  assert.deepEqual([...iceIn(stack), ...iceIn(single)], [], "an icicle was drawn in the opaque pass");
  const total = q => Object.values(q.bl).reduce((s, v) => s + v, 0);
  assert.ok(total(stack) < total(single) * 2 + FACE_AREA, "an end cap shows inside a stack");
  const stalac = quads([{x: 0, y: 0, z: 0, id: ID.stalac_8_4}]);
  assert.ok(stalac.op.stalactite_tip > 0 || stalac.op.stalactite > 0, "a stalactite is drawn in the opaque pass");
  assert.equal(Object.keys(stalac.bl).length, 0);
});

console.log(`${passed} transparency tests passed`);
