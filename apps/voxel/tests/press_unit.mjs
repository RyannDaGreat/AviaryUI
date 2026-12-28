// The mechanical press: a station that a shaft turns; it beats iron ingots into plates, crushes berries and spores into dye and packs snow into ice, and its items
// exist in the game. Run: node tests/press_unit.mjs   (no browser)
import assert from "node:assert/strict";
import {LightNet} from "../src/game/light/net.js";
import {PARTS} from "../src/game/light/parts.js";
import {recipeOf} from "../src/game/light/machines.js";
import {machinePieces} from "../src/game/light/machine-views.js";
import {STEAM_GLYPHS} from "../src/game/light/steam-tiles.js";
import {ID} from "../src/game/blocks.js";
import {ITEM, recipes} from "../src/game/items.js";

const FLOOR = 40, EAST = 2, NORTH = 0;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("recipes: plates, dyes, ice; nothing else", () => {
  assert.deepEqual(recipeOf("press", "iron_ingot"), {out: [["iron_plate", 1]], work: 50});
  assert.deepEqual(recipeOf("press", "spore").out, [["dye_purple", 1]]);
  assert.deepEqual(recipeOf("press", "snow").out, [["ice", 1]]);
  assert.deepEqual(recipeOf("press", "berries").out, [["dye_red", 1]]);
  assert.deepEqual(recipeOf("press", "blueberries").out, [["dye_blue", 1]]);
  assert.equal(recipeOf("press", "grain"), null);
});

test("every item the press takes or makes exists, and the press has a block and a bench recipe", () => {
  for (const key of ["iron_ingot", "berries", "blueberries", "spore", "snow"]) {
    assert.ok(ITEM[key] !== undefined, key);
    for (const [out] of recipeOf("press", key).out) assert.ok(ITEM[out] !== undefined, out);
  }
  assert.ok(ID[PARTS.get("press").block] > 0);
  assert.ok(recipes.some(r => r.out === "beam_press" && r.station === "bench"));
});

test("falling water turns a wheel, the wheel turns the press; it presses an ingot into a plate and pushes it out the front", () => {
  const y = FLOOR + 3, w = {};
  for (let dy = -2; dy <= 1; dy++) w[`0,${y + dy},-2`] = dy === 1 ? ID.water_3 : ID.water_7; // water falling past the wheel's north side
  const net = new LightNet({getBlock: (x, yy, z) => w[`${x},${yy},${z}`] ?? (yy < FLOOR ? ID.stone : 0), minY: 0});
  net.addPart("great_water_wheel", 0, y, 0, EAST);
  net.addPart("shaft", 1, y, 0, EAST);
  const press = net.addPart("press", 2, y, 0, EAST);
  press.inv = {in: [{key: "iron_ingot", n: 1}], out: []};
  for (let i = 0; i < 2000 && !net.dropped.length; i++) net.tick();
  assert.notEqual(net.speedOf(press), 0, "the press turns");
  assert.deepEqual(press.inv, {in: [], out: []});
  assert.deepEqual(net.dropped.map(d => [d.key, d.n, d.x]), [["iron_plate", 1, 3.5]], "one plate, dropped east of the press (its front)");
});

test("the press has a model within the per-part piece budget, and its ram moves with the turn", () => {
  const ctx = a => ({angle: a, belt: 0, time: 0, power: 0, speed: 8, alpha: 0, colorOf: () => "#fff"});
  const up = machinePieces({kind: "press", facing: NORTH}, ctx(0)), down = machinePieces({kind: "press", facing: NORTH}, ctx(Math.PI));
  assert.ok(up.length <= 32 && up.length > 5);
  const ramY = pieces => pieces.find(p => p.color === "#c9a24a" && p.s[0] === 0.42).c[1];
  assert.ok(ramY(down) < ramY(up), "the ram comes down half a turn later");
});

test("the press tile paints only inside its 16 x 16 tile", () => {
  const SIZE = 16, painted = new Set(), inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
  const t = {
    each: fn => { for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) fn(x, y); },
    set: (x, y, c) => { assert.ok(inside(x, y) && c, `set ${x},${y}`); painted.add(`${x},${y}`); },
    rect: (x, y, w, h, c) => { assert.ok(inside(x, y) && inside(x + w - 1, y + h - 1) && c, `rect ${x},${y} ${w}x${h}`); painted.add(`${x},${y}`); },
  };
  STEAM_GLYPHS.press(t);
  assert.ok(painted.size > 4);
});

console.log(`${passed} press tests passed`);
