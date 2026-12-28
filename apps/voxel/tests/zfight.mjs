// Z-fighting test, no browser. Two faces in the same plane, facing the same way, overlapping and drawn differently get the same depth at every pixel and flicker.
// This builds every model the game draws from boxes and looks for such pairs in the form the game draws them:
//   people     every outfit x presentation x age x build x body template (gnomes and humans), at rest, in a walk (three strides) and with the right arm raised (people/designer.js)
//   creatures  every creature kind, every scenery figure and every storyteller, at rest and in a walk (mobs.js, finds/figures.js, via zfight/separate.js)
//   blocks     the box model of every shaped, furniture and prop block, in every neighbour pattern (mesher.js emitBoxes, shapes/mesh.js, via zfight/lift16.js)
//   guns       every held gun (arsenal/gunsmith.js)
// Each category is counted twice: RAW (the boxes as authored) and DRAWN (what the game gives the GPU after the layer fix). The test fails when any DRAWN pair is left that is not in ALLOW,
// and names the category, the model and both parts. The detector and its limits: src/game/zfight/detect.js.
// Run: node tests/zfight.mjs     Exit code 1 on any failure.
import assert from "node:assert/strict";
import fs from "node:fs";
import {MODELS} from "../src/game/mobs.js";
import {animalVariant, ANIMAL_MODELS} from "../src/game/animals.js";
import {enemyVariant} from "../src/game/enemies/index.js";
import {gnomeParts, robedParts, wagonParts, horseParts, lampPostParts, carryParts, pickParts} from "../src/game/finds/figures.js";
import {dogParts, oxPlowParts} from "../src/game/work/figures.js";
import {humanParts, LOOKS} from "../src/game/vignettes/models.js";
import {k9Parts} from "../src/game/tardis/k9.js";
import {penguinParts} from "../src/game/net/avatar.js";
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance, OUTFITS} from "../src/game/people/index.js";
import {blocks, ID, FACE_TILE, MESH_KIND} from "../src/game/blocks.js";
import {shapeBoxes} from "../src/game/shapes/runtime.js";
import {meshColumn} from "../src/game/mesher.js";
import {RW} from "../src/game/light.js";
import {LEGACY_H} from "../src/game/constants.js";
import {GUN_MODELS} from "../src/game/arsenal/gunsmith.js";
import {ARSENAL_GUNS} from "../src/game/arsenal/models.js";
import {WEAPON_MODELS} from "../src/game/weapons/models.js";
import * as detect from "../src/game/zfight/detect.js";
import * as rig from "../src/game/zfight/rig.js";
import * as separate from "../src/game/zfight/separate.js";
import * as lift16 from "../src/game/zfight/lift16.js";
import {aabb, coplanarFaces} from "../src/game/zfight/detect.js";
import {rigBoxes, walkPoses, armPoses} from "../src/game/zfight/rig.js";
import {separatedModel} from "../src/game/zfight/separate.js";
import {faceLifts, liftedBoxes} from "../src/game/zfight/lift16.js";

/**
 * Overlaps that stay, one per entry, each with the reason. Key: `<category> | <model> | <part a> ~ <part b>` as the failure message prints it. Empty: nothing is excused.
 * A decal that is meant to sit on a surface is not an entry here: it gets a depth offset or a standoff in its own code.
 */
const ALLOW = {};

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** Runs the `@example expr // expected` lines of a module's doc comments; the expected text is read as JS, a trailing "(note)" is dropped. */
function runExamples(path, mod) {
  const src = fs.readFileSync(path, "utf8"), names = Object.keys(mod);
  let count = 0;
  for (const m of src.matchAll(/@example (.+?) \/\/ (.+)$/gm)) {
    const [, expr, rawExpected] = m;
    const expected = rawExpected.replace(/\s*\*\/\s*$/, "").replace(/\s*\([^()]*\)\s*$/, "");
    const got = new Function(...names, `return (${expr});`)(...names.map(k => mod[k]));
    const want = new Function(`return (${expected});`)();
    assert.deepEqual(JSON.parse(JSON.stringify(got)), want, `${expr}  =>  ${JSON.stringify(got)}, doc says ${expected}`);
    count++;
  }
  return count;
}
for (const [file, mod] of [["detect.js", detect], ["rig.js", rig], ["separate.js", separate], ["lift16.js", lift16]]) {
  let n = 0;
  try { n = runExamples(`src/game/zfight/${file}`, mod); check(`${file}: every @example holds`, n >= 2, `${n} examples`); } catch (e) { check(`${file}: every @example holds`, false, e.message); }
}

/* ---------- the detector itself ---------- */
{
  const body = aabb("body", [0, 0, 0], [2, 2, 2], "red");
  check("detector: a belt as wide as the body fights on four sides", coplanarFaces([body, aabb("belt", [0, 0, 0], [2, 0.5, 2], "brown")]).length === 4);
  check("detector: a belt 0.02 wider does not", coplanarFaces([body, aabb("belt", [0, 0, 0], [2.02, 0.5, 2.02], "brown")]).length === 0);
  check("detector: faces drawn alike do not fight", coplanarFaces([body, aabb("belt", [0, 0, 0], [2, 0.5, 2], "red")]).length === 0);
  check("detector: a hat on a head (opposite faces touching) is not a fight", coplanarFaces([body, aabb("hat", [0, 1.25, 0], [1, 0.5, 1], "blue")]).length === 0);
  check("detector: a face hidden inside a third box is not a fight", coplanarFaces([body, aabb("plate", [0, 0, 0], [2, 0.5, 2], "brown"), aabb("cover", [0, 0, 0], [2.4, 0.9, 2.4], "grey")]).length === 0);
  const tilted = aabb("plate", [0, 0, 0], [1.8, 0.5, 2], "brown"), s = Math.sin(0.3), c = Math.cos(0.3);
  tilted.axes = [[1, 0, 0], [0, c, s], [0, -s, c]];
  check("detector: a plate tilted 17 degrees crosses the body and is not coplanar", coplanarFaces([body, tilted]).length === 0);
}

/** Pure-ish. Fight records of a part list over poses, keyed by their part names. @returns {string[]} sorted unique "a ~ b faces" */
function fights(parts, poses) {
  const names = new Set(), by = Object.fromEntries(parts.map(p => [p.name, p]));
  const label = p => p.deco ? `${p.src ?? "deco"}@${p.parent}` : p.name;
  for (const pose of poses) for (const r of coplanarFaces(rigBoxes(parts, pose))) names.add(`${[label(by[r.a]), label(by[r.b])].sort().join(" ~ ")} ${r.faceA}${r.faceB}`);
  return [...names].sort();
}
const posesOf = parts => [{}, ...walkPoses(parts), ...armPoses(parts)];

/** Collects per category: subjects, subjects with a fight and pairs, raw and drawn; drawn pairs not in ALLOW become failures. */
const tally = {}, usedAllow = new Set();
function record(category, subject, raw, drawn) {
  const t = tally[category] ??= {subjects: 0, rawSubjects: 0, rawPairs: 0, drawnSubjects: 0, drawnPairs: 0, leftovers: []};
  t.subjects++;
  if (raw.length) { t.rawSubjects++; t.rawPairs += raw.length; }
  const left = drawn.filter(pair => { const key = `${category} | ${subject} | ${pair}`; if (key in ALLOW) usedAllow.add(key); return !(key in ALLOW); });
  if (left.length) { t.drawnSubjects++; t.drawnPairs += left.length; t.leftovers.push(...left.map(pair => `${category} | ${subject} | ${pair}`)); }
}

/* ---------- people ---------- */
{
  const seen = new Set();
  for (const o of OUTFITS) for (const presentation of ["feminine", "masculine"]) for (const age of ["child", "adult", "elder"]) for (const build of ["lean", "average", "stout"]) for (const template of ["gnome", "human"]) {
    const a = makeAppearance({seed: `${o.id}1`, outfit: o.id, presentation, age, build, template});
    if (seen.has(a.key)) continue;
    seen.add(a.key);
    const raw = designParts(a, {apart: false}), drawn = designParts(a);
    record("people", `${o.id} ${presentation} ${age} ${build} ${template}`, fights(raw, posesOf(raw)), fights(drawn, posesOf(drawn)));
  }
}

/* ---------- creatures, scenery figures, storytellers ---------- */
{
  const subjects = {};
  for (const kind of Object.keys(MODELS)) { if (kind === "gnome") continue; subjects[`creature ${kind}`] = MODELS[kind](ANIMAL_MODELS[kind] ? animalVariant(kind) : enemyVariant(kind)); }
  Object.assign(subjects, {"figure gnome": gnomeParts({tunic: "#7a8a3a"}), "figure robed": robedParts(), "figure wagon": wagonParts(), "figure horse": horseParts("chestnut"), "figure lamp": lampPostParts(),
    "figure carry": [...gnomeParts(), ...carryParts()], "figure pick": [...gnomeParts(), ...pickParts()], "figure dog": dogParts("tan"), "figure ox": oxPlowParts("b"), "creature k9": k9Parts(), "creature penguin avatar": penguinParts("#d04a3a"),
    ...Object.fromEntries(Object.entries(LOOKS).map(([n, l]) => [`figure story ${n}`, humanParts(l)]))});
  for (const [name, list] of Object.entries(subjects)) {
    const raw = list.map(p => ({...p, hidden: false})), drawn = separatedModel(raw); // a hidden part is shown by some poses: both counted as shown
    const [category, ...rest] = name.split(" ");
    record(category, rest.join(" "), fights(raw, posesOf(raw)), fights(drawn, posesOf(drawn)));
  }
}

/* ---------- block box models ---------- */
const rawBlocks = [];
{
  const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  /** The quads the mesher draws for a list of boxes (16ths): each box with its faces' tiles, and, when `lift`, each face's drawn plane moved by its lift. */
  const quads = (id, list, lift) => {
    const lifts = lift ? faceLifts(list, (b, f) => b[6]?.[f] ?? FACE_TILE[id * 6 + f]) : null;
    return list.map((b, k) => {
      const [x0, y0, z0, x1, y1, z1, layers] = b;
      const box = aabb(`box${k}`, [(x0 + x1) / 32, (y0 + y1) / 32, (z0 + z1) / 32], [(x1 - x0) / 16, (y1 - y0) / 16, (z1 - z0) / 16], "b", {faceLooks: [0, 1, 2, 3, 4, 5].map(f => String(layers ? layers[f] : FACE_TILE[id * 6 + f]))});
      if (lifts) box.lifts = lifts[k].map(v => v / 16);
      return box;
    });
  };
  for (const d of blocks) {
    if (!d || d.id <= 0 || MESH_KIND[d.id] !== 2) continue;
    const lists = [];
    if (d.shaped && !d.dyn) lists.push(shapeBoxes(d, () => 0).visual);
    else if (d.shaped) { // every pattern of joined neighbours and of one solid neighbour that holds it up
      const seen = new Set();
      for (let mask = 0; mask < 64; mask++) for (let support = -1; support < 6; support++) {
        const at = (dx, dy, dz) => { const k = DIRS.findIndex(([a, b, c]) => a === dx && b === dy && c === dz); return k < 0 ? 0 : mask >> k & 1 ? d.id : k === support ? ID.stone : 0; };
        const visual = shapeBoxes(d, at).visual, key = JSON.stringify(visual);
        if (!seen.has(key)) { seen.add(key); lists.push(visual); }
      }
    } else if (d.boxes) lists.push(d.boxes);
    if (!lists.length) continue;
    const names = list => [...new Set(coplanarFaces(quads(d.id, list, false)).map(r => `${r.a} ~ ${r.b} ${r.faceA}${r.faceB}`))];
    const namesDrawn = list => [...new Set(coplanarFaces(quads(d.id, list, true)).map(r => `${r.a} ~ ${r.b} ${r.faceA}${r.faceB}`))];
    const raw = new Set(), drawn = new Set();
    for (const list of lists) { for (const n of names(list)) raw.add(n); for (const n of namesDrawn(list)) drawn.add(n); }
    record("blocks", d.key, [...raw], [...drawn]);
    if (raw.size) rawBlocks.push(d);
  }
}

/* ---------- the same blocks through the real mesher: no two triangles of one block face the same way in one plane with different tiles ---------- */
{
  const MESH_EPS = 0.004, MESH_MIN_AREA = 1 / 256; // the detector's EPS and MIN_AREA (one texel): both triangles of a quad have the quad as their bounds
  /** Pure function. Number of pairs of same-facing, same-plane, overlapping triangles drawn with different tiles in one mesh buffer ({pos, idx, uvw}). */
  const meshFights = ({pos, idx, uvw}) => {
    const tris = [];
    for (let t = 0; t < idx.length; t += 3) {
      const p = [0, 1, 2].map(k => [pos[idx[t + k] * 3], pos[idx[t + k] * 3 + 1], pos[idx[t + k] * 3 + 2]]);
      const u = p[1].map((v, i) => v - p[0][i]), w = p[2].map((v, i) => v - p[0][i]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], len = Math.hypot(...n);
      const axis = len < 1e-9 ? undefined : [0, 1, 2].find(a => Math.abs(n[a]) / len > 0.999); // slanted and empty triangles are not flat faces
      if (axis === undefined) continue;
      tris.push({axis, sign: Math.sign(n[axis]), plane: p[0][axis], lo: [0, 1, 2].map(a => Math.min(...p.map(q => q[a]))), hi: [0, 1, 2].map(a => Math.max(...p.map(q => q[a]))), tile: Math.round(uvw[idx[t] * 3 + 2])});
    }
    let count = 0;
    for (let i = 0; i < tris.length; i++) for (let j = i + 1; j < tris.length; j++) {
      const a = tris[i], b = tris[j];
      if (a.axis !== b.axis || a.sign !== b.sign || a.tile === b.tile || Math.abs(a.plane - b.plane) > MESH_EPS) continue;
      const [u, v] = [0, 1, 2].filter(k => k !== a.axis);
      if (Math.min(a.hi[u], b.hi[u]) - Math.max(a.lo[u], b.lo[u]) > 0 && Math.min(a.hi[v], b.hi[v]) - Math.max(a.lo[v], b.lo[v]) > 0 && (Math.min(a.hi[u], b.hi[u]) - Math.max(a.lo[u], b.lo[u])) * (Math.min(a.hi[v], b.hi[v]) - Math.max(a.lo[v], b.lo[v])) >= MESH_MIN_AREA) count++;
    }
    return count;
  };
  const bad = [];
  for (const d of rawBlocks) {
    const region = new Uint16Array(RW * RW * LEGACY_H), sky = new Uint8Array(RW * RW * LEGACY_H).fill(15), blk = new Uint8Array(RW * RW * LEGACY_H), mid = 16 + 6;
    const at = (x, y, z) => ((y * RW) + (mid + z)) * RW + mid + x;
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) region[at(x, 0, z)] = ID.bedrock;
    region[at(0, 1, 0)] = d.id;
    let n = 0;
    for (const sec of meshColumn(region, sky, blk, {y0: 0, syLo: 0, syHi: 0, floorY: 0})) for (const layer of [sec.op, sec.bl]) if (layer) n += meshFights(layer);
    if (n) bad.push(`${d.key} (${n})`);
  }
  check(`mesher: ${rawBlocks.length} blocks that fought as authored are meshed with no same-plane triangles left (the real mesher, one block alone)`, bad.length === 0, bad.slice(0, 20).join(", "));
}

/* ---------- held guns ---------- */
{
  const grid = (list, boxes) => boxes.map(([x0, y0, z0, x1, y1, z1, color], i) => aabb(`box${i}`, [(x0 + x1) / 32, (y0 + y1) / 32, (z0 + z1) / 32], [(x1 - x0) / 16, (y1 - y0) / 16, (z1 - z0) / 16], String(color)));
  const nameList = boxes => [...new Set(coplanarFaces(grid(null, boxes)).map(r => `${r.a} ~ ${r.b} ${r.faceA}${r.faceB}`))];
  for (const [key, m] of Object.entries({...GUN_MODELS, ...ARSENAL_GUNS, ...WEAPON_MODELS})) if (m.boxes) record("guns", key, nameList(m.boxes), nameList(liftedBoxes(m.boxes, b => b[6])));
}

/* ---------- report ---------- */
console.log("\ncategory   models   RAW: models with a fight / pairs   DRAWN: models with a fight / pairs");
for (const [category, t] of Object.entries(tally)) console.log(`${category.padEnd(10)} ${String(t.subjects).padStart(6)}   ${String(t.rawSubjects).padStart(8)} / ${String(t.rawPairs).padEnd(14)}   ${String(t.drawnSubjects).padStart(8)} / ${t.drawnPairs}`);
for (const [category, t] of Object.entries(tally)) {
  const shown = t.leftovers.slice(0, 20);
  check(`${category}: no coplanar overlap left in what the game draws (${t.subjects} models)`, t.leftovers.length === 0, shown.length ? `\n      ${shown.join("\n      ")}${t.leftovers.length > shown.length ? `\n      ... and ${t.leftovers.length - shown.length} more` : ""}` : "");
}
check("every ALLOW entry still excuses a real overlap (a stale entry is deleted)", Object.keys(ALLOW).every(k => usedAllow.has(k)), Object.keys(ALLOW).filter(k => !usedAllow.has(k)).join("; "));
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
