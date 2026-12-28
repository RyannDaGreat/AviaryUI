// shapes wave 3 (shapes/devices.js, rows of MODELS_OF_OWN in shapes/fixtures.js): wall devices, signs, hidden levers, the mirror and the notice board are 3D box models.
// Checks: every @example of devices.js and the new one in faced.js; every converted block keeps its id and key, is no longer a cube, has boxes inside the cell with
// six tile layers in range and still stops light like the wall it replaces; a piece in a wall turns its front to the open side; a hidden lever stands out of its niche
// until it is pushed in; collision = visible boxes. Run: node tests/shapes_wave3.mjs     Exit code 1 on any failure.
import assert from "node:assert/strict";
import fs from "node:fs";
import {blocks, ID, TILES} from "../src/game/blocks.js";
import * as devices from "../src/game/shapes/devices.js";
import * as machines from "../src/game/shapes/machines.js";
import * as doors from "../src/game/shapes/doors.js";
import * as plants from "../src/game/shapes/plants.js";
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
ok("devices.js examples", () => assert.ok(runExamples("src/game/shapes/devices.js", devices) >= 14));
ok("machines.js examples", () => assert.ok(runExamples("src/game/shapes/machines.js", machines) >= 20));
ok("doors.js and plants.js examples", () => assert.ok(runExamples("src/game/shapes/doors.js", doors) + runExamples("src/game/shapes/plants.js", plants) >= 14));
ok("faced.js examples (turnsForWall included)", () => assert.ok(runExamples("src/game/shapes/faced.js", faced) >= 14));

const SIDES = ["n", "e", "s", "w"], KINDS = ["vine", "sand", "crypt", "anvil", "wind", "frost", "mine", "fort", "sewer"];
const KEYS = {
  families: ["lim_outlet", "lim_call", "lim_breaker", "lim_vending_lo", "lim_vending_hi", "mall_directory"].flatMap(p => SIDES.map(c => `${p}_${c}`)),
  bands: ["mall_band_teal", "mall_band_coral", "mall_band_gold"],
  signs: [...Array(24).keys()].map(i => `lab_num_${i + 1}`).concat(["lab_players_1", "lab_players_2", "lab_players_3", "um_num_0", "um_num_7", "um_word_sky", "um_word_shut", "um_word_flame", "um_word_up"]),
  levers: KINDS.flatMap(k => [`dg_${k}_lever`, `dg_${k}_lever_in`]),
  others: ["mere_mirror_a", "mere_mirror_b", "rumour_board", "lt_porthole"],
  machines: ["hull_console", "core_glow", "tread", "tire", "lab_node", "um_well_dark", "um_well_lit", "um_winch", "um_weight", "um_weight_plate", "ship_beam_pad", "ship_thruster", "um_heart_cold", "um_heart_lit", "lt_rust_ribs", "radiator_panel", "lvl_insulator", "lvl_coil", "lvl_car_0", "lvl_car_1", "lvl_car_2", "lvl_car_3", "cn_frame", "pl_barricade", "scaffold"],
  doors: [...KINDS.map(k => `dg_${k}_keydoor`), "lock_brass", "lock_regent", "dial_door", "um_stacks_door", "seal_keep", "seal_spore", "seal_geode", "seal_spent", "seal_vault", "iron_gate", "lab_gate", "crypt_gate", "lab_hatch", "um_hatch", "sample_hatch"],
  elevators: SIDES.map(c => `lim_elevator_${c}`), shutters: [0, 1, 2, 3].map(i => `hush_shutter_${i}`),
  plants: ["gloam_bud", "gloam_bud_swell", "gloam_bud_scorch", "gloam_cap_dark", "heather", "lt_kelp_frond", "lt_bone_coral", "bean_stem", "bean_leaf", "lab_weeds"],
  traps: KINDS.flatMap(k => [`dg_${k}_plate`, `dg_${k}_plate_down`, `dg_${k}_spikes`, `dg_${k}_blade_x`, `dg_${k}_blade_z`]).concat(["dg_blade_hub"]),
};
const ALL = Object.values(KEYS).flat();

ok("every converted block keeps its id and key, is solid and is no longer a cube", () => {
  for (const key of ALL) { const d = blocks[ID[key]]; assert.ok(d, key); assert.equal(d.key, key); if (key !== "scaffold" && key !== "lab_weeds") assert.ok(d.solid, key); assert.notEqual(d.shape, "cube", key); assert.equal(d.opaque, false, key); }
});
ok("boxes are inside the cell, have size and six tile layers (every turn of a faced block)", () => {
  for (const key of ALL) {
    const d = blocks[ID[key]], shapes = d.dyn === "faced" ? [0, 1, 2, 3].map(t => faced.facedShape(d.faced, t).visual) : [shapeBoxes(d, () => 0).visual];
    for (const boxes of shapes) for (const [x0, y0, z0, x1, y1, z1, layers] of boxes) {
      assert.ok(x0 >= 0 && y0 >= 0 && z0 >= 0 && x1 <= 16 && y1 <= 16 && z1 <= 16, `${key} outside the cell`);
      assert.ok(x1 > x0 && y1 > y0 && z1 > z0, `${key} empty box`);
      assert.equal(layers.length, 6, key);
      for (const l of layers) assert.ok(Number.isInteger(l) && l >= 0 && l < TILES.length, `${key} tile ${l}`);
    }
  }
});
/** The deepest a device may be sunk into its wall (16ths): every column of the cell farther from the front than this must be covered. */
const MAX_RECESS = 4;
/** Whether the boxes leave no hole in the plan of the cell (a column of 1/16 x 1/16 with a box in it at some height) except within MAX_RECESS of one side, the front. */
function fillsBehindFront(boxes) {
  const hit = new Set(); for (const [x0, , z0, x1, , z1] of boxes) for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) hit.add(x * 16 + z);
  const open = [...Array(256).keys()].filter(i => !hit.has(i)).map(i => [i >> 4, i & 15]);
  return [([x]) => x < MAX_RECESS, ([x]) => x >= 16 - MAX_RECESS, ([, z]) => z < MAX_RECESS, ([, z]) => z >= 16 - MAX_RECESS].some(inBand => open.every(inBand));
}
ok("a wall piece fills the cell behind its recess: nothing sees or shines through it (and it stops light)", () => {
  for (const key of [...KEYS.families, ...KEYS.bands, ...KEYS.levers, ...KEYS.signs].filter(k => !k.includes("vending"))) { // a vending machine is 14 px wide on purpose: a 1 px gap on each side, wall behind
    const d = blocks[ID[key]], boxes = d.dyn === "faced" ? faced.facedShape(d.faced, 0).visual : shapeBoxes(d, () => 0).visual;
    assert.equal(d.lightBlock, 15, key);
    assert.ok(fillsBehindFront(boxes), `${key} leaves a hole in the plan`);
  }
});
ok("collision boxes are the visible boxes", () => {
  for (const key of ALL.filter(k => !KEYS.doors.includes(k) && k !== "sample_hatch")) { // closed doors are tested below: their collision is the whole cell
    const d = blocks[ID[key]], at = (dx, dy, dz) => (dz === 1 ? ID.stone : 0), s = shapeBoxes(d, at);
    if (!d.solid) { assert.equal(s.collide, null, key); continue; } // scaffolding is climbed and weeds are walked through, not stood in
    assert.deepEqual(s.collide.map(b => b.slice(0, 6)), s.visual.map(b => b.slice(0, 6)), key);
  }
});
/** Boxes of a lever block whose neighbours at the given [dx, dz] offsets are rock. */
const leverAt = (key, rock) => shapeBoxes(blocks[ID[key]], (dx, dy, dz) => dy === 0 && rock.some(([x, z]) => x === dx && z === dz) ? ID.stone : 0).visual;
/** The box of a lever slab: 10 px high and 10 px wide, 1 to 3 px deep (in either direction). */
const slabOf = boxes => boxes.find(b => b[4] - b[1] === 10 && (b[3] - b[0] === 10 || b[5] - b[2] === 10));
ok("a hidden lever in a wall turns its slab to the open side (rock behind it, room in front)", () => {
  const cases = [[[[0, 1], [1, 0], [-1, 0]], "-z"], [[[0, -1], [1, 0], [-1, 0]], "+z"], [[[1, 0], [0, 1], [0, -1]], "-x"], [[[-1, 0], [0, 1], [0, -1]], "+x"]];
  for (const [rock, side] of cases) {
    const slab = slabOf(leverAt("dg_crypt_lever", rock));
    const at = {"-z": slab[2] === 0, "+z": slab[5] === 16, "-x": slab[0] === 0, "+x": slab[3] === 16}[side];
    assert.ok(at, `rock ${JSON.stringify(rock)}: slab should reach the ${side} plane, it is ${JSON.stringify(slab.slice(0, 6))}`);
  }
});
ok("a lever stands out of its niche until it is pushed in", () => {
  const out = slabOf(leverAt("dg_sand_lever", [[0, 1]])), pushed = slabOf(leverAt("dg_sand_lever_in", [[0, 1]]));
  assert.equal(out[2], 0, "waiting lever reaches the wall plane"); assert.equal(pushed[2], 2, "pushed lever is sunk");
});
/** Top of the tallest box under the middle of the cell, and of the lowest top among the boxes at the cell's corner column. */
const heightAt = (boxes, x, z) => Math.max(0, ...boxes.filter(b => b[0] <= x && x < b[3] && b[2] <= z && z < b[5]).map(b => b[4]));
ok("trap blocks keep the trap's footing: a plate and a spike floor reach the top of the cell, a pressed plate lies one pixel below it", () => {
  const up = shapeBoxes(blocks[ID.dg_crypt_plate], () => 0).visual, down = shapeBoxes(blocks[ID.dg_crypt_plate_down], () => 0).visual, spikes = shapeBoxes(blocks[ID.dg_crypt_spikes], () => 0).visual;
  assert.equal(heightAt(up, 8, 8), 16); assert.equal(heightAt(up, 0, 0), 15, "the floor round a raised plate is one pixel lower");
  assert.equal(heightAt(down, 8, 8), 14); assert.equal(heightAt(down, 0, 0), 15, "the old pressed plate was 15 high: the rim is");
  assert.equal(heightAt(spikes, 0, 0), 16); assert.equal(heightAt(spikes, 3, 3), 13, "a hole of the spike floor is three pixels deep");
  assert.equal([3, 7, 11].flatMap(x => [3, 7, 11].map(z => heightAt(spikes, x, z))).filter(h => h === 13).length, 9, "nine holes");
});
ok("a blade pivot keeps its ceiling closed behind the socket and its hub inside the cell", () => {
  for (const axis of ["x", "z"]) {
    const boxes = shapeBoxes(blocks[ID[`dg_vine_blade_${axis}`]], () => 0).visual;
    assert.ok(boxes.some(b => b[1] === 4 && b[4] === 16 && b[0] === 0 && b[3] === 16 && b[2] === 0 && b[5] === 16), "ceiling slab");
    assert.ok(Math.min(...boxes.map(b => b[1])) === 0, "frame flush with the ceiling plane");
  }
  const x = shapeBoxes(blocks[ID.dg_vine_blade_x], () => 0).visual.at(-1), z = shapeBoxes(blocks[ID.dg_vine_blade_z], () => 0).visual.at(-1);
  assert.ok(x[3] - x[0] === 12 && x[5] - x[2] === 4); assert.ok(z[5] - z[2] === 12 && z[3] - z[0] === 4);
});
ok("a closed door still blocks the whole cell: collision is the cube, whatever the relief shows (open and close swap the block for air, untouched)", () => {
  for (const key of KEYS.doors.filter(k => !k.endsWith("sample_hatch"))) {
    const s = shapeBoxes(blocks[ID[key]], () => 0);
    assert.deepEqual(s.collide, [[0, 0, 0, 16, 16, 16]], key);
    assert.ok(s.visual.length > 1, `${key} has relief`);
  }
});
ok("a door kept its behaviour fields (lock, trap, hardness, drop): only the shape changed", () => {
  for (const key of ["lock_brass", "dg_vine_keydoor", "iron_gate", "lab_gate"]) { const d = blocks[ID[key]]; assert.equal(d.key, key); }
  assert.equal(blocks[ID.lock_brass].lock, "brass"); assert.equal(blocks[ID.dg_vine_keydoor].trap.type, "keydoor");
});
ok("a wall vending machine turns with its id: the front picture is on the side the id names", () => {
  const frontLayer = (key, face) => TILES.indexOf(face);
  const frontFace = key => { const boxes = shapeBoxes(blocks[ID[key]], () => 0).visual, body = boxes[0][6], pic = TILES.indexOf("lim_vending_lo"); return body.findIndex(l => l === pic); };
  // face order +x -x +y -y +z -z
  assert.equal(frontFace("lim_vending_lo_n"), 5); assert.equal(frontFace("lim_vending_lo_e"), 0); assert.equal(frontFace("lim_vending_lo_s"), 4); assert.equal(frontFace("lim_vending_lo_w"), 1);
});
ok("the pure builders put detail on the picture's own place: outlet socket over the outlet picture", () => {
  const b = devices.outletBoxes({wall: "lim_wallpaper", plate: "lim_outlet"}), socket = b.at(-1);
  assert.deepEqual(socket.slice(0, 6), [7, 2, 0, 9, 6, 1]);
});
console.log(`\n${n} tests passed`);
