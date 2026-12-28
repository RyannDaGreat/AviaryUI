// Creature skin checks that need no browser: the painter's examples, every creature kind builds with a skin on every lit part, copies
// share their geometry, the atlas stays small, and the penguin avatar is skinned. With an output path it also writes the atlas as raw RGBA
// (width, height in the first 8 bytes) for a look at the pixels.
// Usage: node apps/voxel/tests/skins.mjs [atlas.rgba]   (exit code 1 when a check fails)
import fs from "node:fs";
import {Mob, KINDS} from "../src/game/mobs.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {texels, voxelOf, faceSizes, shadeBy, bandRows, inBand, artOrigin, applyMark, paintBox, hash4} from "../src/game/skins/paint.js";
import {partSkin, partMatch, lookSpec, skinOf, atlasStats, skinnedCount, SKIN_UNIFORM} from "../src/game/skins/index.js";
import {skylineFit, skylineAdd, placeBox, faceHash} from "../src/game/skins/atlas.js";
import {buildPenguin} from "../src/game/net/avatar.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- the painter's examples ---------- */
check("texels: dog head 4", texels(0.28) === 4);
check("texels: thin wing 1", texels(0.02) === 1);
check("texels: scaled model", texels(1, 16 * 1.15) === 18);
check("faceSizes", same(faceSizes(4, 5, 6), [[6, 5], [6, 5], [4, 6], [4, 6], [4, 5], [4, 5]]));
check("voxelOf front top-left", same(voxelOf(5, 0, 0, 4, 5, 6), [3, 4, 0]));
check("voxelOf bottom row 0 is the back", same(voxelOf(3, 0, 0, 4, 5, 6), [0, 0, 5]));
check("voxelOf right column 0 is the back", same(voxelOf(0, 0, 4, 4, 5, 6), [3, 0, 5]));
check("shadeBy 0 keeps the colour", same(shadeBy([120, 90, 60], 0).map(Math.round), [120, 90, 60]));
check("shadeBy darker", shadeBy([120, 90, 60], -0.1)[0] < 120);
check("bandRows", bandRows("auto", 8) === 2 && bandRows("auto", 4) === 1 && bandRows("auto", 2) === 0 && bandRows(3, 8) === 3);
check("inBand", inBand("bottom", 2, [0, 1, 0], [4, 8, 4]) && !inBand("bottom", 2, [0, 5, 0], [4, 8, 4]) && inBand("front", 1, [2, 5, 0], [4, 8, 4]));
check("artOrigin", same(artOrigin(["c", 1], [3, 2], [7, 6]), [2, 1]) && same(artOrigin([-1, -1], [2, 1], [8, 8]), [6, 7]) && same(artOrigin(undefined, [2, 2], [6, 6]), [2, 2]));
const t0 = {ix: 0, iy: 0, iz: 0, nx: 2, ny: 4, nz: 2, face: 0, col: 0, row: 3, fw: 2, fh: 4, seed: 1};
check("applyMark band", applyMark({band: "bottom", rows: 1, c: -0.1}, t0, {rgb: [100, 100, 100], dL: 0, abs: false}).dL === -0.1);
check("applyMark face colour", same(applyMark({face: "top", c: "#ffffff"}, {...t0, iy: 3, face: 2, row: 0, fh: 2}, {rgb: [100, 100, 100], dL: 0.02, abs: false}), {rgb: [255, 255, 255], dL: 0.02, abs: true}));
const flat = paintBox([200, 150, 100], [2, 3, 2], {coat: "flat", amount: 1, marks: []}, 1);
check("paintBox flat", flat.length === 6 && flat[0].w === 2 && flat[0].h === 3 && flat[0].rgba[0] === 200, `${flat[0].rgba[0]}`);
const hoof = paintBox([200, 150, 100], [4, 6, 4], {coat: "flat", amount: 1, marks: [{band: "bottom", rows: 1, c: "#202020"}]}, 1)[1].rgba;
check("paintBox hoof row", same(Array.from(hoof.slice(-4, -1)), [32, 32, 32]), Array.from(hoof.slice(-4, -1)).join(","));
check("hash4 is stable", hash4(1, 2, 3, 4) === hash4(1, 2, 3, 4) && hash4(1, 2, 3, 4) !== hash4(2, 2, 3, 4));
check("skylineFit low spot", same(skylineFit([{x: 0, w: 4, y: 3}, {x: 4, w: 6, y: 1}], 5, 10), {x: 4, y: 1, i: 1}));
check("skylineFit too wide for the low part", same(skylineFit([{x: 0, w: 4, y: 3}, {x: 4, w: 6, y: 1}], 8, 10), {x: 0, y: 3, i: 0}));
check("skylineAdd", same(skylineAdd([{x: 0, w: 10, y: 0}], {x: 0, y: 0, i: 0}, 4, 2), [{x: 0, w: 4, y: 2}, {x: 4, w: 6, y: 0}]));
check("skylineAdd merges equal heights", same(skylineAdd([{x: 0, w: 4, y: 2}, {x: 4, w: 6, y: 0}], {x: 4, y: 0, i: 1}, 6, 2), [{x: 0, w: 10, y: 2}]));
{ // a face painted twice is stored once
  const face = c => ({w: 3, h: 2, rgba: Uint8Array.from({length: 24}, (_, i) => (i % 4 === 3 ? 255 : c))});
  const mark = atlasStats().boxes;
  const [a] = placeBox([face(10)]), [b] = placeBox([face(10)]), [c] = placeBox([face(11)]);
  check("faceHash: same texels same hash, other texels other hash", faceHash(face(10)) === faceHash(face(10)) && faceHash(face(10)) !== faceHash(face(11)));
  check("placeBox: equal faces share one place, different faces do not", same(a, b) && !same(a, c) && atlasStats().boxes === mark + 3);
}
check("partMatch", partMatch("legFL", "leg*") && partMatch("head", "head|snout") && !partMatch("header", "head"));
check("lookSpec", same(lookSpec({coat: "fur", looks: {black: {amount: 0.5}}}, "black"), {coat: "fur", amount: 0.5, parts: {}}));
check("partSkin leg rule", partSkin({coat: "fur"}, "legFL").marks[0].band === "bottom");
check("partSkin eye flat", partSkin({coat: "fur"}, "eyeL").coat === "flat");
check("partSkin kind part wins", partSkin({coat: "fur", parts: {"leg*": {coat: "skin"}}}, "legBR").coat === "skin");
check("partSkin rules off", partSkin({coat: "fur", rules: false}, "legFL").marks.length === 0);
check("skinOf family key", skinOf("buddy_trainer_x").coat === "cloth");

/* ---------- coat strength: the base stays subtle ---------- */
{
  const grey = [128, 128, 128];
  for (const coat of ["grain", "fur", "hide", "wool", "feather", "scale", "skin", "wrinkle", "horn", "shell", "stone", "chitin", "metal", "crystal", "cloth", "knit", "leather", "wood", "leaf", "cap", "jelly", "smooth"]) {
    const faces = paintBox(grey, [8, 8, 8], {coat, amount: 1, marks: []}, 7), vals = faces.flatMap(f => Array.from({length: f.w * f.h}, (_, i) => f.rgba[i * 4]));
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length, sd = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length);
    check(`coat ${coat}: value spread ${(100 * sd / mean).toFixed(1)}% (subtle: under 10%)`, sd / mean < 0.1 && sd > 0);
  }
}

/* ---------- every kind builds with skins ---------- */
let parts = 0, skinned = 0;
const bare = [];
for (const kind of Object.keys(KINDS)) {
  let m;
  try { m = new Mob(kind, 0, 0, 0); } catch (e) { check(`kind ${kind} builds`, false, e.message); continue; }
  m.model.group.traverse(o => {
    if (!o.isMesh || o.material !== m.model.lit) return;
    parts++;
    if (o.geometry.getAttribute("skin")) skinned++; // a designer person (people/designer.js) carries the tint skin of skins/tint.js
    else bare.push(`${kind}`);
  });
}
check(`every lit creature part is skinned (${skinned} of ${parts})`, skinned === parts, [...new Set(bare)].join(" "));
{
  const a = new Mob("sheep", 0, 0, 0, {variant: {look: "white"}}), b = new Mob("sheep", 5, 0, 0, {variant: {look: "white"}});
  const ga = [], gb = [];
  a.model.group.traverse(o => o.isMesh && ga.push(o.geometry)); b.model.group.traverse(o => o.isMesh && gb.push(o.geometry));
  check("two sheep of one look share every geometry", ga.length === gb.length && ga.every((g, i) => g === gb[i]));
}
{ // a rotted animal wears the living animal's skin: the plague tint is a colour multiplier, so it must add no atlas texels
  const lit = m => { const out = []; m.model.group.traverse(o => o.isMesh && o.material === m.model.lit && out.push(o.geometry)); return out; };
  const living = new Mob("sheep", 0, 0, 0, {variant: {look: "white"}}), boxes = atlasStats().boxes, rotted = new Mob("rot_sheep", 0, 0, 0, {variant: {look: "white", hue: "white"}});
  const gl = lit(living), gr = lit(rotted);
  check("a rotted sheep shares the living sheep's skin geometry and adds no atlas boxes", gl.length > 0 && gl.length === gr.length && gl.every((g, i) => g === gr[i]) && atlasStats().boxes === boxes);
}
const pen = buildPenguin("#d04a3a");
let penParts = 0, penSkinned = 0;
pen.group.traverse(o => { if (o.isMesh && o.material === pen.material) { penParts++; if (o.geometry.getAttribute("skin")) penSkinned++; } });
check(`penguin avatar skinned (${penSkinned} of ${penParts})`, penParts > 0 && penSkinned === penParts);
const st = atlasStats();
check(`atlas: ${st.width} x ${st.height}, ${st.boxes} boxes, ${(st.bytes / 1048576).toFixed(1)} MB, ${skinnedCount()} geometries, ${Object.keys(KINDS).length} kinds`, st.bytes <= 8 * 1048576);

const out = process.argv[2];
if (out) {
  const img = SKIN_UNIFORM.value.image, head = Buffer.alloc(8);
  head.writeUInt32LE(img.width, 0); head.writeUInt32LE(img.height, 4);
  fs.writeFileSync(out, Buffer.concat([head, Buffer.from(img.data.buffer)]));
  console.log("atlas written to", out);
}

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
