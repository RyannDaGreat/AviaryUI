// The outside of the Tardis (src/game/tardis/box.js, boxes.js, props.js, pixels.js): the pixel rules (every box edge on the 1/16 grid, every texture nearest-filtered and painted a whole pixel at a time, the words in a
// pixel font that fits its board), the large 2 x 2 x 5 multiblock (footprint and the door in all four facings, placing, saving and loading, the old small box still working beside it), and the door portal on it.
// Run: node tests/tardis_box295.mjs     Exit code 1 when a check fails.
import {blocks, ID} from "../src/game/blocks.js";
import "../src/game/summon/register.js";
import * as THREE from "three";
import {kindOf, partsOf, multiblockInfo} from "../src/game/multiblock/define.js";
import {tardisBoxes, tardisBoxesLarge, LARGE, LARGE_SIGN, LARGE_LAMP, TARDIS_SPEC, TARDIS_LARGE_SPEC} from "../src/game/tardis/box.js";
import {textPixels, leafArt, LEAF} from "../src/game/tardis/pixels.js";
import {writeBox, boxesIn, boxDoor, innerDoor, footprint, centreOf, KIND, KIND_LARGE} from "../src/game/tardis/boxes.js";
import {Registry} from "../src/game/tardis/registry.js";
import {Tardis, boxKey} from "../src/game/tardis/manager.js";
import {landingBox} from "../src/game/tardis/landing.js";
import {mapPoint, entersPortal} from "../src/game/portals.js";
import {items} from "../src/game/items.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

// --- the model is on the pixel grid and inside its footprint
for (const [name, boxes, size] of [["small", tardisBoxes(), [16, 48, 16]], ["large", tardisBoxesLarge(), [LARGE.w, LARGE.h, LARGE.w]]]) {
  const bad = boxes.filter(x => !x.b.every(Number.isInteger) || x.b[0] < 0 || x.b[1] < 0 || x.b[2] < 0 || x.b[3] > size[0] || x.b[4] > size[1] || x.b[5] > size[2]);
  check(`${name} box: all ${boxes.length} boxes have whole-sixteenth edges and lie inside the ${size.join(" x ")} footprint`, bad.length === 0, JSON.stringify(bad[0]));
  const solids = boxes.filter(x => !x.noCollide);
  check(`${name} box: it collides as a solid column (plinth, body, ${name === "large" ? "roof slab" : "roof"})`, solids.length >= 2);
}
check("the large kind is 2 x 5 x 2 blocks, 1 : 1 : 2.5 like the real call box, with a lamp on top and a door", kindOf(KIND_LARGE).size.join() === "2,5,2" && LARGE.h / LARGE.w === 2.5 && LARGE_LAMP.prop[4] === LARGE.h);
check("the old small kind is still defined, 1 x 3 x 1, and keeps its key and ids (registry_ids.mjs checks them)", kindOf(KIND).size.join() === "1,3,1" && TARDIS_SPEC.key === "tardis" && TARDIS_LARGE_SPEC.key === "tardis_large");
check("both have an item (the small one named so), the large one is the plain 'Tardis'", items.some(i => i?.key === "tardis" && i.name === "Tardis (small)") && items.some(i => i?.key === "tardis_large" && i.name === "Tardis"));
check("the sign board of the large box lies inside its face and is as wide as its words need (2 lines of up to 4 letters)", LARGE_SIGN.u[0] >= 0 && LARGE_SIGN.u[1] <= LARGE.w && textPixels(["CALL", "BOX"], LARGE_SIGN.u[1] - LARGE_SIGN.u[0], LARGE_SIGN.y[1] - LARGE_SIGN.y[0]).length > 30);
check("the pixel font has no gap in its letters: every letter of the words is drawn", ["CALL", "BOX"].every(w => textPixels([w], 24, 6).length > w.length * 4));
{
  let threw = false; try { textPixels(["CALL BOX"], 24, 12); } catch { threw = true; }
  check("words too wide for their board are an error (no silent clipping)", threw);
  const art = leafArt(true), mirrored = leafArt(false);
  check("a door leaf is 7 x 30 pixels, the two leaves differ only by the handle's side", art.length === LEAF.h && art.every(r => r.length === LEAF.w) && art.join("").length === mirrored.join("").length && art.join("") !== mirrored.join("") && art.map(r => [...r].reverse().join("")).join() === mirrored.join());
}

// --- the props paint pixel by pixel with nearest filtering (a fake canvas records every draw call)
{
  const draws = [];
  globalThis.document = {createElement: () => ({width: 0, height: 0, getContext: () => ({set fillStyle(v) {}, fillRect: (...a) => draws.push(a)})})}; // no font, no stroke, no arc: any of them would throw
  const {makeTardisBox, makeDoorLeaves, signQuads} = await import("../src/game/tardis/props.js");
  for (const kind of ["tardis", "tardis_large"]) {
    draws.length = 0;
    const prop = makeTardisBox({x: 0, y: 64, z: 0, f: 0, kind, centre: centreOf({x: 0, y: 64, z: 0, f: 0, kind}), door: {angle: 0}}), maps = [];
    const gather = () => prop.group.traverse(o => { for (const m of [o.material].flat().filter(Boolean)) if (m.map && !maps.includes(m.map)) maps.push(m.map); });
    gather(); prop.update(0); gather(); prop.update(0.7); gather(); // the lamp shows each of its two textures in turn
    check(`${kind}: every texture of the box (words, lamp, door leaves: ${maps.length}) is nearest-neighbour, with no mipmaps`, maps.length === 5 && maps.every(t => t.magFilter === THREE.NearestFilter && t.minFilter === THREE.NearestFilter && t.generateMipmaps === false));
    check(`${kind}: every draw is a whole-pixel fillRect (${draws.length} draws)`, draws.length > 50 && draws.every(d => d.every(Number.isInteger)));
    const pos = [], p = prop.group.children[0].geometry.getAttribute("position");
    for (let i = 0; i < p.count * 3; i++) pos.push(p.array[i]);
    check(`${kind}: the quads of the words have every corner on the pixel grid`, pos.every(v => Math.abs(v * 16 - Math.round(v * 16)) < 1e-4));
    const lamp = prop.group.children[1], on = lamp.material;
    prop.update(0.1); const a = lamp.material; prop.update(0.7); const b = lamp.material;
    check(`${kind}: the lamp flashes between two textures with a hard step (no opacity, no blend)`, a !== b && !a.transparent && !b.transparent && a.opacity === 1 && b.opacity === 1);
    const leaf = makeDoorLeaves({angle: 0}); let leafBoxes = 0; leaf.group.traverse(o => { if (o.geometry?.parameters?.width) { const g = o.geometry.parameters; leafBoxes++; if (!(Number.isInteger(g.width * 16) && Number.isInteger(g.height * 16) && Number.isInteger(g.depth * 16))) throw new Error("leaf not on grid"); } });
    check(`${kind}: the door leaves are boxes of whole pixels (${leafBoxes} leaves)`, leafBoxes === 2);
  }
  check("signQuads of an unknown look is an error", (() => { try { signQuads(undefined); return false; } catch { return true; } })());
}

// --- footprint, door and placing in all four facings, for both kinds
for (const kind of [KIND, KIND_LARGE]) for (let f = 0; f < 4; f++) {
  const box = {x: 10, y: 64, z: 20, f, kind}, p = footprint(kind, f), parts = partsOf(kind, box.x, box.y, box.z, f), door = boxDoor(box), c = centreOf(box);
  const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][f], w = kind === KIND ? 1 : 2, h = kind === KIND ? 3 : 5;
  const cells = new Set(parts.map(q => `${q[0]},${q[2]}`));
  check(`${kind} facing ${f}: ${w}x${w} cells, ${h} tall, the anchor is one of them`, cells.size === w * w && parts.length === w * w * h && cells.has("10,20") && p.h === h);
  const front = (door.c[0] - c.x) * n[0] + (door.c[2] - c.z) * n[1], side = (door.c[0] - c.x) * -n[1] + (door.c[2] - c.z) * n[0];
  check(`${kind} facing ${f}: the door is in the middle of the front face, on its plane, facing out`, Math.abs(front - w / 2) < 1e-9 && Math.abs(side) < 1e-9 && door.n[0] === n[0] && door.n[2] === n[1]);
  const frontCells = parts.filter(q => q[1] === box.y).map(q => (q[0] + 0.5 - c.x) * n[0] + (q[2] + 0.5 - c.z) * n[1]);
  check(`${kind} facing ${f}: the door plane touches the box (the cells nearest it are half a cell behind it)`, Math.abs(Math.max(...frontCells) + 0.5 - front) < 1e-9);
  const k = new Registry().idOf(box), inn = innerDoor(k), before = [door.c[0] + n[0] * 1.2, door.c[1], door.c[2] + n[1] * 1.2], after = mapPoint(door, inn, before), back = mapPoint(inn, door, after);
  check(`${kind} facing ${f}: a point in front of the box door maps through to the room and back to the same point`, back.every((v, i) => Math.abs(v - before[i]) < 1e-9));
  const walk = entersPortal(door, [door.c[0] + n[0] * 0.3, door.c[1], door.c[2] + n[1] * 0.3], [door.c[0] - n[0] * 0.1, door.c[1], door.c[2] - n[1] * 0.1]);
  check(`${kind} facing ${f}: walking into the door plane enters the portal (arrival is at the door, under 4 blocks from the box)`, !!walk && Math.hypot(door.c[0] - c.x, door.c[2] - c.z) <= 4);
}

// --- save and load
{
  const edits = new Map(), small = {x: 5, y: 70, z: -9, f: 2, kind: KIND}, large = {x: 100, y: 64, z: 50, f: 1, kind: KIND_LARGE};
  writeBox(edits, small, true); writeBox(edits, large, true);
  const saved = JSON.parse(JSON.stringify([...edits].map(([k, m]) => [k, [...m]]))), loaded = new Map(saved.map(([k, m]) => [k, new Map(m)]));
  const found = boxesIn(loaded).sort((a, b) => a.x - b.x);
  check("a world with an old small box and a new large one saves and loads both, each with its kind and facing", JSON.stringify(found) === JSON.stringify([small, large]), JSON.stringify(found));
  const game = {seed: "penguin", loading: false, ages: {}, world: {edits: loaded, on() {}, pin() {}, unpin() {}}, portals: {list: [null, null], far: [null, null]}, portalGun: {shots: []}, mobs: {list: []}, player: {body: {x: 0, y: 0, z: 0}}, finds: {props: null}, sound() {}, say() {}};
  const t = new Tardis(game);
  check("the manager finds both boxes from the saved edits", t.boxes.size === 2 && t.boxes.get(boxKey(large)).kind === KIND_LARGE && t.boxes.get(boxKey(small)).kind === KIND);
  const cell = partsOf(KIND_LARGE, large.x, large.y, large.z, large.f).find(q => q[0] !== large.x || q[1] !== large.y || q[2] !== large.z), top = partsOf(KIND_LARGE, large.x, large.y, large.z, large.f).find(q => q[1] === large.y + 4);
  check("boxAt finds the large box from any of its cells (the far corner, the top row) and not from beside it", t.boxAt(cell[0], cell[1], cell[2]) === t.boxes.get(boxKey(large)) && t.boxAt(top[0], top[1], top[2]) === t.boxes.get(boxKey(large)) && t.boxAt(large.x + 5, large.y, large.z) === null && t.boxAt(large.x, large.y + 5, large.z) === null);
  check("boxAt finds the small one over its three cells only", t.boxAt(5, 72, -9) === t.boxes.get(boxKey(small)) && t.boxAt(5, 73, -9) === null);
  check("isAnchor is true for the anchor of either kind and for no other part", [KIND, KIND_LARGE].every(kind => { const parts = partsOf(kind, 0, 64, 0, 0); return parts.filter(q => Tardis.isAnchor(q[3])).length === 1 && Tardis.isAnchor(parts[0][3]); }) && !Tardis.isAnchor(ID.stone));
  const ia = new Registry(t.toJSON()), a = ia.idOf(small), b = ia.idOf(large);
  check("each box has its own interior, kept through a save and a load of the registry", a !== b && new Registry(JSON.parse(JSON.stringify(t.toJSON()))).idOf(large) === b);
}

// --- landing: the large box stands on the highest ground under it, door to the lowest ground
{
  const terrain = {surfaceY: (x, z) => z < 4 ? 72 : 70};
  check("a large box lands on the highest ground under its 2 x 2, a small one on its own cell", landingBox(terrain, 3.5, 4.5, 2).y === 73 && landingBox(terrain, 3.5, 4.5, 1).y === 71);
  check("its door faces the lowest ground (open air, not a hillside)", landingBox({surfaceY: (x, z) => z > 4 ? 60 : 70}, 3, 3, 2).f === 2);
}

console.log(failed ? `tardis_box295: ${failed} check(s) FAILED` : "tardis_box295: all checks passed");
process.exit(failed ? 1 : 0);
