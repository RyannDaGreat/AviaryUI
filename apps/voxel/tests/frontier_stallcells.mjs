// The pure parts of the line at a stall (world/stallline.js): the examples of their docs.
import assert from "node:assert/strict";
import {cellsAround, customerSide, nearestFirst, firstFree, hasTurn} from "../src/game/frontier/world/stallline.js";

assert.deepEqual(cellsAround([0.5, 0.5], 1), [[0.5, 0.5], [0.5, -0.5], [-0.5, 0.5], [1.5, 0.5], [0.5, 1.5]]);
const place = {spot: [10.5, 20.5], target: [10.5, 19.5]};
assert.equal(customerSide([10.5, 18.5], place), true, "across the counter");
assert.equal(customerSide([11.5, 19.5], place), true, "level with the counter, beside it");
assert.equal(customerSide([10.5, 21.5], place), false, "behind the keeper");
assert.deepEqual(nearestFirst([[3.5, 0.5], [1.5, 0.5]], [0.5, 0.5]), [[1.5, 0.5], [3.5, 0.5]]);
assert.deepEqual(nearestFirst([[1.5, 1.5], [1.5, 0.5]], [0.5, 0.5]), [[1.5, 0.5], [1.5, 1.5]].sort((a, b) => Math.hypot(a[0] - 0.5, a[1] - 0.5) - Math.hypot(b[0] - 0.5, b[1] - 0.5)));
assert.deepEqual(firstFree([[1.5, 0.5], [2.5, 0.5]], [[1.5, 0.5]]), [2.5, 0.5]);
assert.equal(firstFree([[1.5, 0.5]], [[1.5, 0.5]]), null);
assert.equal(hasTurn([{buyer: 1, arrived: 5}, {buyer: 2, arrived: 3}], 2), true, "he came first");
assert.equal(hasTurn([{buyer: 1, arrived: 5}, {buyer: 2, arrived: 3}], 1), false);
assert.equal(hasTurn([{buyer: 1}, {buyer: 2, arrived: 3}], 2), true, "buyer 1 has not got there");
assert.equal(hasTurn([{buyer: 1, arrived: 3}, {buyer: 2, arrived: 3}], 2), false, "a tie: the earlier claim");
assert.equal(hasTurn([{buyer: 1, arrived: 3}], 9), true, "no claim: no line");
console.log("frontier_stallcells ok");
