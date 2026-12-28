// shapes wave 1 (shapes/faced.js, shapes/models.js, rows of MODELS_OF_OWN in shapes/fixtures.js): the containers, shelves and workshop blocks are 3D box models.
// Checks: every @example of the two pure modules; the front of a faced block follows the wall behind it; every box of every converted block lies inside the cell, has
// positive size and six tile layers in range; keys are kept (tests/registry_ids.mjs guards the ids); collision, ray cast and outline use the same boxes (shapeBoxes).
// Run: node tests/shapes_wave1.mjs     Exit code 1 on any failure.
import assert from "node:assert/strict";
import fs from "node:fs";
import {blocks, ID, TILES} from "../src/game/blocks.js";
import * as faced from "../src/game/shapes/faced.js";
import * as models from "../src/game/shapes/models.js";
import {shapeBoxes} from "../src/game/shapes/runtime.js";

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("ok  ", name); };

/** Runs the `@example expr // expected` lines of a module's doc comments; the expected text is read as JSON (or JS), a trailing "(note)" is dropped. */
function runExamples(path, mod) {
  const src = fs.readFileSync(path, "utf8"), names = Object.keys(mod);
  let count = 0;
  for (const m of src.matchAll(/@example (.+?) \/\/ (.+)$/gm)) {
    const [, expr, rawExpected] = m;
    const expected = rawExpected.replace(/\s*\*\/\s*$/, "").replace(/\s*\([^()]*\)\s*$/, "");
    const got = new Function(...names, `return (${expr});`)(...names.map(k => mod[k]));
    const want = new Function(`return (${expected});`)();
    assert.deepEqual(got, want, `${expr}  =>  ${JSON.stringify(got)}, doc says ${expected}`);
    count++;
  }
  return count;
}
ok("faced.js examples", () => assert.ok(runExamples("src/game/shapes/faced.js", faced) >= 9));
ok("models.js examples", () => assert.ok(runExamples("src/game/shapes/models.js", models) >= 10));

const KEYS = {
  chests: ["crate", "vault_chest", "keep_chest", "hoard_chest", "footlocker", "moon_cache", "bandit_strongbox", "smuggler_cache", "spore_cache"],
  vessels: ["barrel", "old_urn", "big_pot", "mall_planter", "picnic_hamper", "compost_bin"],
  shelves: ["bookshelf", "tome_shelf", "story_shelf"],
  stations: ["workbench", "tinker_table", "fletch_bench", "map_table", "gunsmith_bench", "loom", "forge", "glider_rack", "gun_rack"],
};
const ALL = Object.values(KEYS).flat();

ok("every converted block keeps its id and is a solid box model", () => {
  for (const key of ALL) {
    const d = blocks[ID[key]];
    assert.equal(d.key, key); assert.equal(d.shape, "box", key); assert.ok(d.shaped && d.solid, key);
    assert.equal(d.opaque, false, key);
  }
});
ok("boxes are inside the cell, have size and six tile layers", () => {
  for (const key of ALL) for (const [x0, y0, z0, x1, y1, z1, layers] of blocks[ID[key]].boxes) {
    assert.ok(x0 >= 0 && y0 >= 0 && z0 >= 0 && x1 <= 16 && y1 <= 16 && z1 <= 16, `${key} outside the cell`);
    assert.ok(x1 > x0 && y1 > y0 && z1 > z0, `${key} empty box`);
    assert.equal(layers.length, 6, key);
    for (const l of layers) assert.ok(Number.isInteger(l) && l >= 0 && l < TILES.length, `${key} tile ${l}`);
  }
});
ok("a faced block keeps its shape in every facing and the collision boxes are the visible boxes", () => {
  for (const key of ALL.filter(k => blocks[ID[k]].dyn === "faced")) {
    const d = blocks[ID[key]];
    for (let t = 0; t < 4; t++) {
      const {visual, collide} = faced.facedShape(d.faced, t);
      assert.equal(visual.length, d.boxes.length, key); assert.deepEqual(collide, visual.map(b => b.slice(0, 6)), key);
      for (const b of visual) assert.ok(b[0] >= 0 && b[2] >= 0 && b[3] <= 16 && b[5] <= 16 && b[3] > b[0] && b[5] > b[2], `${key} turn ${t}`);
    }
  }
});
ok("shapeBoxes: the front looks away from a solid wall (chest against +z, +x, -z, -x)", () => {
  const d = blocks[ID.crate], stone = ID.stone, walls = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]];
  walls.forEach(([wx, wy, wz], turns) => {
    const got = shapeBoxes(d, (dx, dy, dz) => dx === wx && dy === wy && dz === wz ? stone : 0);
    assert.deepEqual(got.visual, faced.facedShape(d.faced, turns).visual, `wall at ${wx},${wz}`);
  });
  assert.deepEqual(shapeBoxes(d, () => 0).visual, faced.facedShape(d.faced, 0).visual);
});
ok("the lock of a chest sits on the front: -z with no wall, +z with a wall at -z", () => {
  const d = blocks[ID.crate], lock = boxes => boxes.find(b => b[0] === 7 && b[3] === 9 && b[1] === 7);
  assert.equal(lock(shapeBoxes(d, () => 0).visual)[2], 0);
  assert.equal(lock(shapeBoxes(d, (dx, dy, dz) => dz === -1 && !dx && !dy ? ID.stone : 0).visual)[5], 16);
});
ok("the icon and the dropped item show the front on +z (d.boxes is the model turned twice)", () => {
  const d = blocks[ID.crate], lock = d.boxes.at(-1); assert.equal(lock[5], 16);
  assert.deepEqual(d.boxes, faced.turnModel(d.faced.boxes, 2));
});
ok("a bookshelf is a wall for light, a chest is not", () => { assert.equal(blocks[ID.bookshelf].lightBlock, 15); assert.equal(blocks[ID.crate].lightBlock, 0); });
ok("a thin part sticks out of the body by at least a pixel (the lock, the books)", () => {
  const base = blocks[ID.crate].faced.boxes, body = base[0], lock = base.at(-1); assert.ok(lock[2] < body[2]);
  const shelf = blocks[ID.bookshelf].faced.boxes; assert.ok(shelf.some(b => b[2] === 1 && b[5] === 12) && shelf.some(b => b[2] === 0 && b[5] === 13));
});
console.log(`\n${n} tests passed`);
