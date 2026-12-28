// shapes wave 2 (shapes/columns.js, rows of JOINED and MODELS_OF_OWN in shapes/fixtures.js): columns, jukeboxes, vents and grates, crystals, altars are 3D box models.
// Checks: every @example of the new pure modules; every converted block keeps its id and key, its boxes lie inside the cell with size and six tile layers in range;
// a column line is one shaft (base and capital only where it stops) and the collision boxes are the visible boxes.
// Run: node tests/shapes_wave2.mjs     Exit code 1 on any failure.
import assert from "node:assert/strict";
import fs from "node:fs";
import {blocks, ID, TILES} from "../src/game/blocks.js";
import * as columns from "../src/game/shapes/columns.js";
import * as props from "../src/game/shapes/props.js";
import * as faced from "../src/game/shapes/faced.js";
import {shapeBoxes} from "../src/game/shapes/runtime.js";

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("ok  ", name); };

/** Runs the `@example expr // expected` lines of a module's doc comments; the expected text is read as JS, a trailing "(note)" is dropped. */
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
ok("columns.js examples", () => assert.ok(runExamples("src/game/shapes/columns.js", columns) >= 8));
ok("props.js examples", () => assert.ok(runExamples("src/game/shapes/props.js", props) >= 14));

const KEYS = {
  columns: ["pillar", "pillar_x", "pillar_z", "dg_vine_pillar", "dg_sand_pillar", "dg_crypt_pillar", "dg_anvil_pillar", "dg_wind_pillar", "dg_frost_pillar", "dg_mine_pillar", "dg_fort_pillar", "dg_sewer_pillar", "fluted_column", "papyrus_capital", "smokestack"],
  jukeboxes: ["jukebox", "jukebox_brook", "jukebox_lantern", "jukebox_dune", "jukebox_frost", "jukebox_deep", "jukebox_market", "jukebox_moon", "jukebox_harbour"],
  vents: ["dg_vent", "lt_vent_mouth", "geyser_vent", "spire_vent", "boiler_vent", "lim_vent_n", "lim_vent_e", "lim_vent_s", "lim_vent_w"],
  gratings: ["iron_grating", "lab_grate"],
  crystals: ["rime_crystal", "cn_ember_crystal", "halite_crystal"],
  altars: ["cult_altar", "bone_throne", "glyph_sun", "glyph_eye", "glyph_snake", "glyph_feather", "fo_mount"],
};
const ALL = Object.values(KEYS).flat();

ok("every converted block keeps its id and key, is solid and is no longer a cube", () => {
  for (const key of ALL) { const d = blocks[ID[key]]; assert.equal(d.key, key); assert.ok(d.solid, key); assert.notEqual(d.shape, "cube", key); assert.equal(d.opaque, false, key); }
});
/** Every box a block can show, whatever its neighbours: the fixed list, or what the dynamic kinds give for a set of neighbourhoods. */
const shapesOf = d => {
  if (d.dyn !== "joined") return [shapeBoxes(d, () => 0).visual];
  const out = [];
  for (let mask = 0; mask < 64; mask++) {
    const ids = [ID.pillar, ID.pillar_x, ID.pillar_z, ID.smokestack, ID.fluted_column, ID.papyrus_capital, ID.dg_sewer_pillar, ID.stone];
    const at = (dx, dy, dz) => { const i = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].findIndex(v => v[0] === dx && v[1] === dy && v[2] === dz); return i < 0 ? 0 : mask >> i & 1 ? ids[(i + mask) % ids.length] : 0; };
    out.push(shapeBoxes(d, at).visual);
  }
  return out;
};
ok("boxes are inside the cell, have size and six tile layers (every neighbour pattern)", () => {
  for (const key of ALL) for (const boxes of shapesOf(blocks[ID[key]])) for (const [x0, y0, z0, x1, y1, z1, layers] of boxes) {
    assert.ok(x0 >= 0 && y0 >= 0 && z0 >= 0 && x1 <= 16 && y1 <= 16 && z1 <= 16, `${key} outside the cell`);
    assert.ok(x1 > x0 && y1 > y0 && z1 > z0, `${key} empty box`);
    assert.equal(layers.length, 6, key);
    for (const l of layers) assert.ok(Number.isInteger(l) && l >= 0 && l < TILES.length, `${key} tile ${l}`);
  }
});
const column = (key, ys) => { // a line of one block along y: boxes of the block at height h of a line from 0 to ys-1
  const id = ID[key];
  return h => shapeBoxes(blocks[id], (dx, dy, dz) => dx === 0 && dz === 0 && h + dy >= 0 && h + dy < ys && dy !== 0 ? id : 0);
};
ok("a line of pillars is one shaft: base on the lowest, capital on the highest, plain shaft between", () => {
  const at = column("pillar", 3), top = b => Math.max(...b.map(x => x[4])), low = b => Math.min(...b.map(x => x[1]));
  const [a, b, c] = [0, 1, 2].map(h => at(h).visual);
  assert.equal(a.length, 8); assert.equal(b.length, 6); assert.equal(c.length, 8);
  assert.ok(b.every(x => x[1] === 0 && x[4] === 16), "the middle one is shaft from floor to ceiling");
  assert.ok(a.some(x => x[0] === 1 && x[4] === 2), "base"); assert.ok(c.some(x => x[0] === 1 && x[1] === 14 && x[4] === 16), "capital");
  assert.equal(low(a), 0); assert.equal(top(c), 16);
});
ok("collision boxes are the visible boxes (a column is solid where you see it)", () => {
  for (const key of ALL) { const s = shapeBoxes(blocks[ID[key]], () => 0); assert.deepEqual(s.collide.map(b => b.slice(0, 6)), s.visual.map(b => b.slice(0, 6)), key); }
});
ok("a pillar lying along x runs end to end along x and joins its own kind only", () => {
  const d = blocks[ID.pillar_x], id = ID.pillar_x;
  const both = shapeBoxes(d, (dx, dy, dz) => dy === 0 && dz === 0 && dx !== 0 ? id : 0).visual;
  assert.ok(both.every(b => b[0] === 0 && b[3] === 16 || b[3] - b[0] < 16), "no ends");
  assert.ok(both.some(b => b[0] === 0 && b[3] === 16), "shaft runs through");
  const up = shapeBoxes(d, (dx, dy) => dy === 1 && dx === 0 ? id : 0).visual;
  assert.ok(!up.some(b => b[0] === 0 && b[3] === 16), "a pillar above does not join it");
});
ok("a lotus capital sits on a pillar: neck joins down, flare and abacus on top", () => {
  const d = blocks[ID.papyrus_capital], s = shapeBoxes(d, (dx, dy, dz) => dy === -1 && !dx && !dz ? ID.pillar : 0).visual;
  assert.ok(s.some(b => b[1] === 0) && s.some(b => b[0] === 0 && b[3] === 16 && b[1] === 13 && b[4] === 16));
});
ok("a smokestack has a lip only at the top of its line", () => {
  const d = blocks[ID.smokestack], above = shapeBoxes(d, (dx, dy, dz) => dy === 1 && !dx && !dz ? ID.smokestack : 0).visual, alone = shapeBoxes(d, () => 0).visual;
  assert.equal(above.length, 2); assert.equal(alone.length, 3); assert.ok(alone.some(b => b[0] === 1 && b[4] === 16));
});
console.log(`\n${n} tests passed`);
