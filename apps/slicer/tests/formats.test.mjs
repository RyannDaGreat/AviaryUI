import test from "node:test";
import assert from "node:assert/strict";
import {zipSync, strToU8} from "fflate";
import {
  bounds, volume, isClosed, weld, transformTriangles, dropToBed, centerXY, flipWinding, mergeTriangles, meshReport, surfaceArea,
  matTranslation, matScale, matRotationX, matRotationZ, matMultiply, matRotationBetween, lowestFaceFlatRotation, faceNormal,
} from "../src/formats/mesh.js";
import {parseStl, writeStl, writeStlAscii, isBinaryStl} from "../src/formats/stl.js";
import {parseObj} from "../src/formats/obj.js";
import {parseThreeMf, writeThreeMf, parseXml, parseThreeMfTransform} from "../src/formats/threemf.js";
import {loadModelFile} from "../src/formats/load.js";
import {extrudePolygonWithHoles, rectPolygon} from "../src/demos/solids.js";

/** Axis-aligned box with its lower corner at (x, y, z), 12 triangles. */
const box = (sx, sy, sz, x = 0, y = 0, z = 0) => extrudePolygonWithHoles(rectPolygon(x, y, x + sx, y + sy), [], z, z + sz);
const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`);

// ---- mesh helpers ----

test("box: 12 triangles, volume, bounds, closed", () => {
  const b = box(10, 10, 10);
  assert.equal(b.length / 9, 12);
  near(volume(b), 1000);
  assert.deepEqual(bounds(b).size, [10, 10, 10]);
  assert.ok(isClosed(b));
});

test("isClosed fails for an open mesh, a flipped triangle and a duplicated triangle", () => {
  const b = box(5, 5, 5);
  assert.equal(isClosed(b.slice(9)), false); // one triangle missing
  const flipped = b.slice();
  [flipped[3], flipped[6]] = [flipped[6], flipped[3]];
  [flipped[4], flipped[7]] = [flipped[7], flipped[4]];
  [flipped[5], flipped[8]] = [flipped[8], flipped[5]];
  assert.equal(isClosed(flipped), false);
  assert.ok(meshReport(flipped).inconsistentEdges > 0);
  assert.equal(isClosed(mergeTriangles([b, b.slice(0, 9)])), false); // an edge used three times
  assert.equal(isClosed(new Float32Array(0)), false);
});

test("weld merges coincident vertices: a box has 8", () => {
  const w = weld(box(1, 2, 3));
  assert.equal(w.vertices.length, 8 * 3);
  assert.equal(w.indices.length, 36);
});

test("flipWinding makes the volume negative; a mirror transform keeps it positive", () => {
  const b = box(10, 20, 30);
  near(volume(flipWinding(b)), -6000);
  const mirrored = transformTriangles(b, matScale(-1, 1, 1));
  near(volume(mirrored), 6000);
  assert.ok(isClosed(mirrored));
});

test("transform, dropToBed, centerXY", () => {
  const b = box(10, 10, 10, 30, 40, 5);
  const dropped = dropToBed(b);
  assert.equal(bounds(dropped).minZ, 0);
  const centred = centerXY(dropped);
  near(bounds(centred).minX, -5);
  near(bounds(centred).maxY, 5);
  const rot = transformTriangles(box(10, 10, 10), matRotationZ(Math.PI / 2));
  near(bounds(rot).minX, -10);
  near(bounds(rot).maxX, 0);
  near(volume(rot), 1000);
  const composed = matMultiply(matTranslation(1, 2, 3), matScale(2, 2, 2));
  near(bounds(transformTriangles(box(1, 1, 1), composed)).maxX, 3);
});

test("lowestFaceFlatRotation puts the chosen face on the bed", () => {
  const tilted = transformTriangles(box(20, 10, 5), matRotationX(0.7));
  for (const face of [0, 5, 11]) {
    const flat = dropToBed(transformTriangles(tilted, lowestFaceFlatRotation(tilted, face)));
    const n = faceNormal(flat, face);
    near(n[2], -1, 1e-5);
    // every vertex of that face is on z = 0
    for (let k = 0; k < 3; k++) near(flat[face * 9 + k * 3 + 2], 0, 1e-4);
    near(volume(flat), 1000, 0.5);
  }
  const m = matRotationBetween([0, 0, 1], [0, 0, -1]);
  near(m[10], -1, 1e-9);
  near(surfaceArea(box(1, 2, 3)), 2 * (2 + 3 + 6));
});

// ---- STL ----

test("binary STL round trip is exact and detected by size", () => {
  const b = box(7, 8, 9, 1, 2, 3);
  const buf = writeStl(b);
  assert.equal(buf.byteLength, 84 + 50 * 12);
  assert.ok(isBinaryStl(buf));
  assert.deepEqual(parseStl(buf), b);
});

test("ASCII STL round trip is exact", () => {
  const b = box(7.123, 8.456, 9.789, 0.1, 0.2, 0.3);
  const text = writeStlAscii(b, "demo");
  assert.ok(text.startsWith("solid demo"));
  assert.deepEqual(parseStl(new TextEncoder().encode(text).buffer), b);
});

test("a binary STL whose header starts with 'solid' is still read as binary", () => {
  const b = box(3, 3, 3);
  const buf = writeStl(b);
  new Uint8Array(buf).set(new TextEncoder().encode("solid exported by something"));
  assert.ok(isBinaryStl(buf));
  assert.deepEqual(parseStl(buf), b);
});

test("STL errors are loud", () => {
  assert.throws(() => parseStl(new ArrayBuffer(10)), /not an STL/);
  assert.throws(() => parseStl(new TextEncoder().encode("solid x\nendsolid x\n").buffer), /no triangles/);
  assert.throws(() => parseStl(new TextEncoder().encode("solid x\nvertex 0 0 0\nvertex 1 0 0\n").buffer), /not a multiple of 3/);
  assert.throws(() => parseStl(new TextEncoder().encode("solid x\nvertex a b c\nvertex 1 0 0\nvertex 0 1 0").buffer), /bad STL vertex/);
  assert.throws(() => writeStl(new Float32Array(10)), /multiple of 9/);
});

// ---- OBJ ----

test("OBJ: quad and pentagon become fans, comments and extra tokens are ignored", () => {
  const obj = [
    "# a comment", "mtllib x.mtl", "o thing",
    "v 0 0 0", "v 10 0 0", "v 10 10 0", "v 0 10 0", "v 5 15 0 1.0", // optional w
    "vt 0 0", "vn 0 0 1",
    "f 1/1/1 2/1/1 3/1/1 4/1/1 5/1/1", // pentagon -> 3 triangles
    "f 1//1 2//1 3//1 4//1", // quad -> 2 triangles
  ].join("\n");
  const tri = parseObj(obj);
  assert.equal(tri.length / 9, 5);
  assert.deepEqual([...tri.slice(0, 9)], [0, 0, 0, 10, 0, 0, 10, 10, 0]);
  assert.deepEqual([...tri.slice(9, 18)], [0, 0, 0, 10, 10, 0, 0, 10, 0]);
});

test("OBJ: negative indices count from the last vertex defined so far", () => {
  const tri = parseObj("v 0 0 0\nv 1 0 0\nv 0 1 0\nf -3 -2 -1\nv 5 5 5\nf -1 -2 -3\r\n");
  assert.equal(tri.length / 9, 2);
  assert.deepEqual([...tri.slice(0, 9)], [0, 0, 0, 1, 0, 0, 0, 1, 0]);
  assert.deepEqual([...tri.slice(9, 18)], [5, 5, 5, 0, 1, 0, 1, 0, 0]);
});

test("OBJ: a box written with n-gon quads is closed", () => {
  const verts = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const quads = [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5], [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]];
  const text = [...verts.map(v => `v ${v.join(" ")}`), ...quads.map(q => `f ${q.join(" ")}`)].join("\n");
  const tri = parseObj(text);
  assert.equal(tri.length / 9, 12);
  assert.ok(isClosed(tri));
  near(volume(tri), 1);
});

test("OBJ errors are loud", () => {
  assert.throws(() => parseObj("v 0 0 0\nf 1 2 3\n"), /out of range/);
  assert.throws(() => parseObj("v 0 0 0\nv 1 0 0\nf 1 2\n"), /at least 3/);
  assert.throws(() => parseObj("v 0 0\n"), /3 coordinates/);
  assert.throws(() => parseObj("v 0 0 0\n"), /no faces/);
  assert.throws(() => parseObj("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 0 1 2"), /bad vertex index/);
});

// ---- 3MF ----

const CORE = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02";
/** A unit cube mesh object element (vertices 0..1) with the given id. */
const unitCubeObject = (id, extra = "") => `<object id="${id}" type="model" ${extra}><mesh><vertices>
<vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="1" y="1" z="0"/><vertex x="0" y="1" z="0"/>
<vertex x="0" y="0" z="1"/><vertex x="1" y="0" z="1"/><vertex x="1" y="1" z="1"/><vertex x="0" y="1" z="1"/></vertices><triangles>
<triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="3" v3="2"/><triangle v1="4" v2="5" v3="6"/><triangle v1="4" v2="6" v3="7"/>
<triangle v1="0" v2="1" v3="5"/><triangle v1="0" v2="5" v3="4"/><triangle v1="1" v2="2" v3="6"/><triangle v1="1" v2="6" v3="5"/>
<triangle v1="2" v2="3" v3="7"/><triangle v1="2" v2="7" v3="6"/><triangle v1="3" v2="0" v3="4"/><triangle v1="3" v2="4" v3="7"/></triangles></mesh></object>`;

/** Zips a model XML as a 3MF archive. */
const zipModel = (modelXml, extraFiles = {}) => zipSync({
  "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
  "_rels/.rels": strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
  "3D/3dmodel.model": strToU8(modelXml),
  ...extraFiles,
});

test("3MF write then parse round trip", () => {
  const a = box(10, 20, 30, 1, 2, 3), b = box(5, 5, 5, 50, 60, 0);
  const bytes = writeThreeMf([{name: "first & <one>", triangles: a}, {name: "second", triangles: b}]);
  const objects = parseThreeMf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.equal(objects.length, 2);
  assert.equal(objects[0].triangles.length, a.length);
  near(volume(objects[0].triangles), 6000);
  assert.deepEqual(bounds(objects[1].triangles).min, [50, 60, 0]);
  assert.ok(isClosed(objects[0].triangles));
  assert.equal(objects[0].name, "first & <one>");
  assert.equal(objects[1].name, "second");
});

test("3MF: build item transform with translation and rotation", () => {
  const xml = `<?xml version="1.0"?><model unit="millimeter" xmlns="${CORE}"><resources>${unitCubeObject(1)}</resources>
<build><item objectid="1" transform="0 1 0 -1 0 0 0 0 1 100 50 5"/></build></model>`;
  const [o] = parseThreeMf(zipModel(xml));
  const b = bounds(o.triangles);
  // 90 degree rotation about Z: x' = -y, y' = x, then translate (100, 50, 5)
  near(b.minX, 99); near(b.maxX, 100); near(b.minY, 50); near(b.maxY, 51); near(b.minZ, 5); near(b.maxZ, 6);
  near(volume(o.triangles), 1);
  assert.ok(isClosed(o.triangles));
});

test("3MF: components (nested, with transforms), unit conversion, mirrored item, support objects skipped", () => {
  const xml = `<?xml version="1.0"?><model unit="centimeter" xmlns="${CORE}"><resources>
${unitCubeObject(1, 'name="cube"')}
<object id="2" type="model" name="pair"><components>
 <component objectid="1"/>
 <component objectid="1" transform="1 0 0 0 1 0 0 0 1 2 0 0"/>
</components></object>
<object id="3" type="model" name="pair of pairs"><components>
 <component objectid="2" transform="1 0 0 0 1 0 0 0 1 0 3 0"/>
</components></object>
${unitCubeObject(4, 'type="support"')}
</resources><build>
<item objectid="3" transform="1 0 0 0 1 0 0 0 1 10 0 0"/>
<item objectid="1" transform="-1 0 0 0 1 0 0 0 1 0 0 0" partnumber="mirrored"/>
<item objectid="4"/>
</build></model>`;
  const objects = parseThreeMf(zipModel(xml));
  assert.equal(objects.length, 2);
  const [pairs, mirrored] = objects;
  // centimetres -> mm: cube edge 10 mm; second cube 20 mm to the right; group shifted 30 mm in y and 100 mm in x
  near(volume(pairs.triangles), 2000, 0.5);
  const b = bounds(pairs.triangles);
  near(b.minX, 100); near(b.maxX, 130); near(b.minY, 30); near(b.maxY, 40);
  assert.equal(pairs.name, "pair of pairs");
  assert.equal(mirrored.name, "mirrored");
  near(volume(mirrored.triangles), 1000, 0.5);
  assert.ok(isClosed(mirrored.triangles));
  near(bounds(mirrored.triangles).minX, -10);
});

test("3MF: component from a second model part (production extension path)", () => {
  const part = `<?xml version="1.0"?><model unit="millimeter" xmlns="${CORE}"><resources>${unitCubeObject(7)}</resources><build/></model>`;
  const main = `<?xml version="1.0"?><model unit="millimeter" xmlns="${CORE}" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06"><resources>
<object id="1"><components><component objectid="7" p:path="/3D/Objects/part.model" transform="2 0 0 0 2 0 0 0 2 0 0 0"/></components></object></resources><build><item objectid="1"/></build></model>`;
  const [o] = parseThreeMf(zipModel(main, {"3D/Objects/part.model": strToU8(part)}));
  near(volume(o.triangles), 8);
});

test("3MF errors are loud", () => {
  assert.throws(() => parseThreeMf(new Uint8Array([1, 2, 3, 4]).buffer));
  assert.throws(() => parseThreeMf(zipModel(`<model><resources/><build/></model>`)), /no printable/);
  assert.throws(() => parseThreeMf(zipModel(`<model unit="parsec"><resources/></model>`)), /unknown unit/);
  assert.throws(() => parseThreeMf(zipModel(`<model><resources>${unitCubeObject(1)}</resources><build><item objectid="9"/></build></model>`)), /missing object/);
  const cycle = `<model><resources><object id="1"><components><component objectid="1"/></components></object></resources><build><item objectid="1"/></build></model>`;
  assert.throws(() => parseThreeMf(zipModel(cycle)), /nested too deeply/);
  assert.throws(() => parseThreeMfTransform("1 2 3"), /bad transform/);
  assert.throws(() => parseXml("<a><b></a>"), /unexpected closing/);
  assert.throws(() => writeThreeMf([]), /no objects/);
});

test("tiny XML reader: attributes, entities, comments, CDATA, self-closing", () => {
  const root = parseXml(`<?xml version="1.0"?><!-- c --><a x="1" y='2 &amp; 3'><b/><![CDATA[ <ignored> ]]><c z="&#65;"></c></a>`);
  assert.equal(root.name, "a");
  assert.equal(root.attrs.y, "2 & 3");
  assert.deepEqual(root.children.map(c => c.name), ["b", "c"]);
  assert.equal(root.children[1].attrs.z, "A");
});

// ---- loader ----

test("loadModelFile dispatches by extension (case-insensitive) and names the object", () => {
  const b = box(4, 5, 6);
  const stl = loadModelFile("My Part.STL", writeStl(b));
  assert.equal(stl[0].name, "My Part");
  assert.deepEqual(stl[0].triangles, b);
  const objText = new TextEncoder().encode("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n");
  assert.equal(loadModelFile("dir/tri.obj", objText.buffer)[0].triangles.length, 9);
  const bytes = writeThreeMf([{name: "x", triangles: b}]);
  assert.equal(loadModelFile("a.3mf", bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)).length, 1);
  assert.throws(() => loadModelFile("a.step", new ArrayBuffer(8)), /Unsupported/);
});
