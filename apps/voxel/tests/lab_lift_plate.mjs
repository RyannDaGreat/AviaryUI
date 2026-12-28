// The test facility's lift plate must be a full cell: the plate's top is the floor of the stop it serves, and a rider standing on it counts as on the plate (Lift.update).
// A box model of 12/16 (shapewave3, 2.3.22) left riders 0.25 under the floor and out of standsOn, so no lift ever left. No browser. Run: node tests/lab_lift_plate.mjs
import assert from "node:assert/strict";
import {ID, collisionBoxes} from "../src/game/blocks.js";
import {standsOn} from "../src/game/testlab/lifts.js";

const CELL = 16, SIDE = 3, PLATE_Y = 47, PLATE_ORIGIN = [380, PLATE_Y, 198];
const boxes = collisionBoxes(ID.lab_lift);
const top = Math.max(...boxes.map(b => b[4])) / CELL;
assert.equal(top, 1, "the lift plate's top is the cell's top (flush with the floor of its stops)");
const feet = [PLATE_ORIGIN[0] + SIDE / 2, PLATE_Y + top, PLATE_ORIGIN[2] + SIDE / 2];
assert.ok(standsOn(PLATE_ORIGIN, SIDE, feet), "a rider on the plate's walking surface stands on it");
console.log("lab lift plate: ok");
