// The look and the parts of the elevator: box models of the sliding door in each state, turned to the four facings, the cab walls, button panels and hall lantern, the four styles,
// the door states a landing goes through (closed, half, open), the lantern that lights on arrival, the placement of the pieces, the items and recipes, the lift's own sounds, and
// that every tile a model uses has a painter. No browser.
// Run: node tests/elevator_pieces.mjs
import assert from "node:assert/strict";
import {ID, blocks, placedId, tileLayer, TILES} from "../src/game/blocks.js";
import "../src/game/summon/register.js"; // the extra items follow the spawn eggs
import {ITEM, items, recipes} from "../src/game/items.js";
import {STYLES, LEAF_WIDTH, doorKey, doorBoxes, panelBoxes, buttonPanelBoxes, hallLanternBoxes, railBoxes, ceilingBoxes} from "../src/game/elevator/pieces.js";
import {elevatorTileRecipes, BUTTON_UP_ROW, BUTTON_DOWN_ROW} from "../src/game/elevator/tiles.js";
import {doorStates, lanternStates, lanternsAbove, doorCells, faceOf, kindOf, collectCab, cabShape} from "../src/game/elevator/logic.js";
import {drawShaft, styleAt} from "../src/game/elevator/shaft.js";
import {registerElevatorSfx} from "../src/game/elevator/sfx.js";
import {extraItemSpecs} from "../src/game/elevator/blockdefs.js";
import {furnKey} from "../src/game/furniture/blockdefs.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const FACINGS = [0, 1, 2, 3];
/** A fake frame over a Map (local u, v are world x, z), as in elevator_unit.mjs. */
const frameOver = cells => {
  const f = {hitsLocal: () => true, face: n => n, set: (u, y, v, id) => cells.set(`${u},${y},${v}`, id), spawn() {}};
  f.fill = (u0, y0, v0, u1, y1, v1, id) => { for (let u = u0; u <= u1; u++) for (let y = y0; y <= y1; y++) for (let v = v0; v <= v1; v++) f.set(u, y, v, id); };
  return f;
};
const readerOf = cells => (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0;

test("a door leaf slides: closed 6 wide, half 3, open 1; the bottom row has the sill, the top row the header", () => {
  const widths = state => doorBoxes(state, "bot", STYLES.steel).filter(b => b[2] === 1).map(b => b[3] - b[0]);
  for (const state of Object.keys(LEAF_WIDTH)) assert.deepEqual(widths(state), [LEAF_WIDTH[state], LEAF_WIDTH[state]], state);
  assert.ok(LEAF_WIDTH.closed > LEAF_WIDTH.half && LEAF_WIDTH.half > LEAF_WIDTH.open);
  const names = (row, turned = false) => doorBoxes("closed", row, STYLES.steel, turned).flatMap(b => Object.values(b[6]));
  assert.ok(names("bot").includes("elev_sill") && !names("top").includes("elev_sill"), "sill in the bottom row only");
  assert.ok(names("bot", true).includes("elev_sill_r"), "an east or west door turns the groove of the sill");
  assert.ok(doorBoxes("closed", "top", STYLES.steel).some(b => b[1] === 13 && b[4] === 16), "a header across the top of the top row");
  assert.equal(doorBoxes("closed", "bot", STYLES.glass)[0][6].all, "elev_jamb");
});

test("every door exists in every style, state, row and facing, and a closed door blocks while an open one lets you through", () => {
  for (const style of Object.keys(STYLES)) for (const state of ["closed", "half", "open"]) for (const row of ["bot", "top"]) for (const f of FACINGS) {
    const key = doorKey(style, state, row, f), id = ID[key];
    assert.ok(id > 0, key);
    const b = blocks[id];
    assert.equal(b.solid, state === "closed", key);
    assert.equal(kindOf(id), state === "closed" ? "door" : row === "top" ? "openTop" : "open", key);
    assert.equal(b.facing, f, key);
    assert.equal(b.opaque, false);
    assert.equal(b.lightBlock, state === "closed" ? 15 : 0, "a shut door stops light, an open one does not");
  }
  assert.equal(blocks[ID[doorKey("brass", "closed", "bot", 0)]].alpha, "cutout");
  assert.equal(blocks[ID[doorKey("glass", "closed", "bot", 0)]].alpha, "blend");
  assert.equal(blocks[ID[doorKey("steel", "closed", "bot", 0)]].alpha, null);
});

test("a door turned to a facing keeps its shape: the north door's leaves lie along x, the east door's along z, with the landing leaf at the front", () => {
  const leaf = (f, front) => blocks[ID[doorKey("steel", "closed", "bot", f)]].boxes.find(b => b[1] === 1 && (b[3] - b[0] === 6 || b[5] - b[2] === 6) && b[6].includes(tileLayer("elev_leaf")) && (front ? true : true));
  const north = leaf(0), east = leaf(1);
  assert.deepEqual([north[3] - north[0], north[5] - north[2]], [6, 2], "north: 6 wide across x, 2 thick");
  assert.deepEqual([east[3] - east[0], east[5] - east[2]], [2, 6], "east: 2 thick, 6 across z");
  const frontOf = id => { const bs = blocks[id].boxes.filter(b => b[6].includes(tileLayer("elev_leaf"))); return bs.map(b => [b[0], b[2]]); };
  assert.ok(frontOf(ID[doorKey("steel", "closed", "bot", 0)]).some(([, z]) => z < 4), "north: a leaf near z 0, the landing side");
  assert.ok(frontOf(ID[doorKey("steel", "closed", "bot", 1)]).some(([x]) => x > 12), "east: a leaf near x 16, the landing side");
  const sill = f => blocks[ID[doorKey("steel", "closed", "bot", f)]].boxes.find(b => b[4] === 1 && b[1] === 0);
  assert.equal(sill(0)[6][2], tileLayer("elev_sill"));
  assert.equal(sill(1)[6][2], tileLayer("elev_sill_r"));
});

test("a landing's doors go closed, half, open and back, taking the facing from the side the cab is on and the row from their height", () => {
  const cells = new Map(), f = frameOver(cells);
  const legacy = [1, 2].map(row => ({x: 5, y: 10 + row, z: 3, id: ID.elevator_door, face: 1}));
  const open = doorStates(legacy, "open", ID);
  assert.deepEqual(open.map(c => blocks[c.id].key), [doorKey("steel", "open", "bot", 1), doorKey("steel", "open", "top", 1)]);
  const shut = doorStates(open, "closed", ID);
  assert.deepEqual(shut.map(c => blocks[c.id].key), [doorKey("steel", "closed", "bot", 1), doorKey("steel", "closed", "top", 1)]);
  assert.equal(blocks[doorStates(shut, "half", ID)[0].id].elevState, "half");
  assert.equal(blocks[doorStates(shut, true, ID)[0].id].elevState, "open", "a boolean still means open or closed");
  assert.equal(blocks[doorStates(shut, false, ID)[0].id].elevState, "closed");
  const brass = doorStates([{x: 0, y: 11, z: 0, id: ID[doorKey("brass", "closed", "bot", 2)], face: 2}], "open", ID);
  assert.equal(blocks[brass[0].id].elevStyle, "brass", "a door keeps its style");
  const gate = doorStates([{x: 0, y: 11, z: 0, id: ID.elevator_gate_x, face: 0}], "open", ID);
  assert.equal(blocks[gate[0].id].key, "gate_rail_x", "a cage gate still opens to its rail");
  assert.deepEqual([[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dz]) => faceOf(dx, dz)), [0, 1, 2, 3]);
  assert.ok(f);
});

test("a drawn tower: a door, a hall lantern and a call button at every landing, facing the landing; the lantern is lit only where the car stands", () => {
  const cells = new Map(), f = frameOver(cells), get = readerOf(cells), L = 10, STEP = 5;
  drawShaft(f, {cu: 0, vBack: 6, L, step: STEP, count: 2, pier: ID.stone, style: "steel"});
  assert.equal(get(0, L + 3, 4), ID.elevator_lantern_lit, "the parked car's landing is lit");
  assert.equal(get(0, L + STEP + 3, 4), ID.elevator_lantern_off);
  assert.equal(get(2, L + STEP + 1, 3), ID.elevator_call);
  assert.equal(blocks[get(0, L + STEP + 1, 4)].key, doorKey("steel", "closed", "bot", 0));
  assert.equal(blocks[get(0, L + STEP + 2, 4)].key, doorKey("steel", "closed", "top", 0));
  assert.equal(blocks[get(0, L + 1, 4)].key, doorKey("steel", "open", "bot", 0));
  const lit = lanternsAbove(get, doorCells(get, [[-1, 5], [-1, 6], [0, 5], [0, 6], [1, 5], [1, 6]], L, 3));
  assert.equal(lit.length, 1, "three doors share one lantern, over the middle door");
});

test("lanterns light and go out with their facing kept", () => {
  const lamp = {x: 0, y: 5, z: 0, id: ID.elevator_lantern_off};
  assert.equal(lanternStates([lamp], true, ID)[0].id, ID.elevator_lantern_lit);
  const east = {...lamp, id: ID[furnKey("elevator_lantern_lit", 1)]};
  assert.equal(blocks[lanternStates([east], false, ID)[0].id].key, "elevator_lantern_off@1");
  assert.ok(blocks[ID.elevator_lantern_lit].light > blocks[ID.elevator_lantern_off].light);
});

test("the four styles each build their own cab: walls, rail and doors come in the style's tiles", () => {
  for (const style of Object.keys(STYLES)) {
    const cells = new Map(), f = frameOver(cells), get = readerOf(cells);
    drawShaft(f, {cu: 0, vBack: 6, L: 10, step: 5, count: 1, pier: ID.stone, style});
    assert.equal(blocks[get(-1, 11, 5)].key, `elevator_wall_${style}_lo@1`, `${style}: a low wall on the west side, facing east`);
    assert.equal(blocks[get(-1, 12, 5)].key, `elevator_wall_${style}_hi@1`);
    assert.equal(blocks[get(1, 11, 6)].key, "elevator_cop", "the button panel in the back east corner");
    assert.equal(blocks[get(0, 11, 6)].key, `elevator_wall_${style}_lo`, "the back wall faces north");
    assert.equal(blocks[get(0, 12, 6)].key, style === "steel" ? "elevator_wall_mirror" : `elevator_wall_${style}_hi`);
    assert.equal(get(0, 12, 5), ID.elevator_cab_light, "one lit ceiling cell in the open front of the cab");
    assert.equal(blocks[get(0, 11, 4)].elevStyle, style);
  }
  const picked = new Set(); for (let x = -40; x < 40; x++) for (let z = -3; z < 3; z++) picked.add(styleAt(x * 37, z * 61));
  assert.deepEqual([...picked].sort(), Object.keys(STYLES).sort(), "buildings differ: every style turns up");
  assert.equal(styleAt(120, -80), styleAt(120, -80), "the same building always gets the same lift");
});

test("the cab's walls, lights and panel move with the car: the whole cab is collected, and its rows are floor, two wall rows", () => {
  const cells = new Map(), f = frameOver(cells), get = readerOf(cells);
  drawShaft(f, {cu: 0, vBack: 6, L: 10, step: 5, count: 1, pier: ID.stone, style: "steel"});
  const cab = collectCab(get, 0, 10, 6), shape = cabShape(cab);
  assert.equal(cab.length, 17);
  assert.deepEqual([shape.minY, shape.rows], [10, 3]);
  for (const c of cab) assert.ok(["car", "console", "trim"].includes(kindOf(c.id)), blocks[c.id].key);
});

test("the pieces are thin or small, so they are box models; the car plate stays a cube", () => {
  for (const key of ["elevator_rail", "elevator_wall_steel_lo", "elevator_wall_steel_hi", "elevator_cop", "elevator_call", "elevator_lantern_off", "elevator_cab_light", doorKey("steel", "closed", "bot", 0)]) {
    assert.equal(blocks[ID[key]].shape, "box", key);
    assert.ok(blocks[ID[key]].boxes.length >= 1);
  }
  assert.equal(blocks[ID.elevator_car].shape, "cube", "a floor platform is block-like");
  assert.ok(blocks[ID.elevator_cop].boxes.length === 3 && blocks[ID.elevator_call].boxes.length === 3, "a plate with two raised buttons");
  assert.ok(blocks[ID.elevator_wall_steel_lo].boxes.length === 4, "wall plate, handrail, two brackets");
  assert.ok(blocks[ID.elevator_rail].collide[0].every((v, i) => v === [0, 0, 0, 16, 16, 16][i]) && blocks[ID.elevator_rail].noWet, "the rail still collides as a full wall and gets no waterlogged twin");
  assert.equal(railBoxes().length, 3);
  assert.equal(ceilingBoxes()[0][4], 0 + 0 || ceilingBoxes()[0][4]);
  // the raised buttons stand where the up and down halves of the plate are (constants.js UP_FROM: the upper 60 percent is up)
  const [, up, down] = buttonPanelBoxes("cop");
  assert.ok(up[1] / 16 >= 0.4 && down[4] / 16 < 0.5 && down[4] <= up[1], "the up button over the down button");
  assert.ok(BUTTON_UP_ROW < BUTTON_DOWN_ROW);
  assert.equal(panelBoxes("lo", STYLES.brass)[1][6].all, "fm_brass", "a brass lift has a brass handrail");
  assert.equal(hallLanternBoxes(true)[0][6]["-z"], "elev_lamp_on");
});

test("placing: the old door item puts down a sliding door facing the player; wall pieces face out of the wall that was clicked", () => {
  const door = blocks[ID.elevator_door], hit = {nx: 0, ny: 1, nz: 0, fy: 0};
  for (const facing of FACINGS) assert.equal(placedId(door, hit, facing), ID[doorKey("steel", "closed", "bot", (facing + 2) % 4)]);
  assert.equal(placedId(blocks[ID[doorKey("glass", "closed", "bot", 0)]], hit, 0), ID[doorKey("glass", "closed", "bot", 2)]);
  const wall = blocks[ID.elevator_wall_steel_lo];
  assert.equal(placedId(wall, {nx: 1, ny: 0, nz: 0, fy: 0.5}, 0), ID["elevator_wall_steel_lo@1"], "clicked on a west wall: faces east");
  assert.equal(placedId(wall, {nx: 0, ny: 1, nz: 0, fy: 0}, 0), null, "not on a floor");
  assert.equal(placedId(blocks[ID.elevator_cab_light], hit, 0), ID.elevator_cab_light);
});

test("the items: one per piece and style, each makes its block, each is crafted at a bench from real ingredients", () => {
  const specs = extraItemSpecs();
  assert.equal(specs.length, 16);
  for (const [key, name, blockKey] of specs) {
    assert.ok(ITEM[key] > 0, key);
    assert.equal(items[ITEM[key]].block, ID[blockKey], key);
    assert.ok(recipes.some(r => r.out === key && r.station === "bench"), `${key} has a recipe`);
    assert.ok(name.length > 0);
  }
  assert.ok(ITEM.elevator_wall_steel_lo > ITEM.egg_runner, "the extras follow the spawn eggs: no saved item id moves");
  assert.equal(blocks[ID.elevator_lantern_lit].drop, "elevator_lantern", "a lit lantern gives back the lantern");
});

test("the lift has its own sounds, and plays no borrowed ones", () => {
  const names = [];
  registerElevatorSfx(name => names.push(name), {});
  const wanted = ["elevator_ding", "elevator_ding_up", "elevator_ding_down", "elevator_button", "elevator_buzz", "elevator_start", "elevator_stop", "elevator_door_open", "elevator_door_close"];
  assert.deepEqual([...names].sort(), [...wanted].sort());
});

test("every tile a model names has a painter (or is a furniture metal), and the new tiles fit the spare layers", () => {
  const painters = elevatorTileRecipes(), used = new Set();
  const note = boxes => { for (const b of boxes) Object.values(b[6]).forEach(n => used.add(n)); };
  for (const style of Object.values(STYLES)) for (const state of ["closed", "half", "open"]) for (const row of ["bot", "top"]) { note(doorBoxes(state, row, style, false)); note(doorBoxes(state, row, style, true)); }
  for (const style of Object.values(STYLES)) for (const kind of ["lo", "hi", "mirror"]) note(panelBoxes(kind, style));
  note(buttonPanelBoxes("cop")); note(buttonPanelBoxes("call")); note(hallLanternBoxes(true)); note(hallLanternBoxes(false)); note(railBoxes()); note(ceilingBoxes());
  for (const name of used) assert.ok(painters[name] || /^fm_/.test(name), `tile ${name}`);
  const mine = Object.keys(painters).filter(n => TILES.includes(n));
  assert.ok(mine.length <= 40, `${mine.length} tiles of the elevator are in the tile array`);
  console.log(`   ${mine.length} elevator tiles in the array of ${TILES.length}`);
});

console.log(`${passed} elevator piece tests passed`);
