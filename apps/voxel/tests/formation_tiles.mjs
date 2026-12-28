// Formation tile and dripfang pose tests (node): which end of a tip tile sits on the point, and which way a crawling dripfang leads.
// Run: node tests/formation_tiles.mjs
import assert from "node:assert/strict";
import * as THREE from "three";
import {blocks, ID, TILES} from "../src/game/blocks.js";
import {paintTiles} from "../src/game/textures.js";
import {meshColumn} from "../src/game/mesher.js";
import {RW} from "../src/game/light.js";
import {CS, LEGACY_H as H} from "../src/game/constants.js";
import {formationPieces, pieceKey} from "../src/game/formations/shapes.js";
import {CAVE_ENEMIES} from "../src/game/enemies/caves.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

paintTiles();
const MID = 16 + 6, FLOOR_Y = 0, STACK_LEN = 4, STACK_ROOT = 12, CEILING_Y = 10;
const at = (x, y, z) => ((y * RW) + (MID + z)) * RW + MID + x;

/**
 * Query. Meshes a stack of one kind standing alone between a bedrock floor and ceiling and returns, for every vertex on a tip tile, its height and its tile v.
 *
 * @param {string} kind - stalac, stalag, icicle or icemound
 * @returns {{y: number, v: number}[]}
 */
function tipVertices(kind) {
  const down = kind === "stalac" || kind === "icicle";
  const region = new Uint16Array(RW * RW * H), sky = new Uint8Array(RW * RW * H).fill(15), blk = new Uint8Array(RW * RW * H);
  for (let x = -3; x <= 6; x++) for (let z = -3; z <= 3; z++) { region[at(x, FLOOR_Y, z)] = ID.bedrock; region[at(x, CEILING_Y, z)] = ID.bedrock; }
  formationPieces(STACK_LEN, STACK_ROOT).forEach(([root, tip], i) => { region[at(0, down ? CEILING_Y - 1 - i : FLOOR_Y + 1 + i, 0)] = ID[pieceKey(kind, root, tip)]; });
  const out = [];
  for (const section of meshColumn(region, sky, blk, {y0: 0, syLo: 0, syHi: 0, floorY: 0})) for (const pass of ["op", "bl"]) {
    const m = section[pass];
    if (!m) continue;
    for (let i = 0; i < m.pos.length / 3; i++) if (TILES[Math.round(m.uvw[i * 3 + 2])].endsWith("_tip")) out.push({y: m.pos[i * 3 + 1], v: m.uvw[i * 3 + 1]});
  }
  return out;
}

/** Pure function. Whether v grows with height (+1), shrinks with it (-1) or is unrelated (0) over a set of vertices. @example trend([{y: 0, v: 1}, {y: 1, v: 0}]) // -1 */
const trend = verts => {
  const lo = Math.min(...verts.map(p => p.y)), hi = Math.max(...verts.map(p => p.y));
  const vAt = y => verts.filter(p => p.y === y).map(p => p.v);
  const [a, b] = [vAt(lo), vAt(hi)].map(vs => vs.reduce((s, v) => s + v, 0) / vs.length);
  return Math.sign(b - a);
};

test("tip tiles: the drop end of the tile (v = 1) is on the point, hanging or rising, stone or ice", () => {
  for (const kind of ["stalac", "icicle"]) assert.equal(trend(tipVertices(kind)), -1, `${kind}: the drop end must be the low end`);
  for (const kind of ["stalag", "icemound"]) assert.equal(trend(tipVertices(kind)), 1, `${kind}: the drop end must be the high end`);
});

test("dripfang: crawling, the eyed end leads (-z), the face looks up and the tip trails; hanging, the tip is down", () => {
  const body = new THREE.Object3D(), root = new THREE.Object3D();
  root.add(body); body.position.set(0, 0.6, 0);
  const anim = state => { CAVE_ENEMIES.dripfang.anim({state}, {P: {body}, g: {position: {y: 0}}, swing: 0}); root.updateMatrixWorld(true); };
  const head = new THREE.Vector3(0, 1, 0), face = new THREE.Vector3(0, 0, -1); // body-local: the wide end with the eyes, and where the eyes look
  const world = v => v.clone().transformDirection(body.matrixWorld);
  anim("crawl");
  const forward = world(head), looks = world(face);
  assert.ok(forward.z < -0.99, `the head end must lead (-z), got ${forward.toArray()}`);
  assert.ok(looks.y > 0.99, `the eyes must look up, got ${looks.toArray()}`);
  anim("hang");
  assert.ok(world(head).y > 0.99 && world(face).z < -0.99, "hanging: the wide end up, the face to the front");
});

console.log(`${passed} formation tile tests passed`);
