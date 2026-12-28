import {test} from "node:test";
import assert from "node:assert/strict";
import {createHistory, commit, undo, redo} from "./history.js";
import {makeDoc, makeRow, nextId, docFromJSON} from "./model.js";

test("typing coalesces into one undo step", () => {
  let h = createHistory({n: 0});
  h = commit(h, {n: 1}, "t", 0); h = commit(h, {n: 2}, "t", 100);
  assert.equal(h.past.length, 1);
  assert.equal(undo(h).present.n, 0);
  assert.equal(redo(undo(h)).present.n, 2);
  h = commit(h, {n: 3}, "t", 5000);
  assert.equal(h.past.length, 2);
});

test("model defaults and file round trip", () => {
  const doc = makeDoc({rows: ["z = x y", {text: "a = 2", slider: {max: "10"}}]});
  assert.equal(doc.rows[1].slider.max, "10");
  assert.equal(doc.rows[1].slider.min, "-5");
  assert.equal(nextId(doc), 3);
  assert.equal(makeRow("q", 9, 1).color, makeRow("q", 1, 1).color);
  const back = docFromJSON(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(back, doc);
  assert.throws(() => docFromJSON({foo: 1}), /Not a Penguin Graph 3D file/);
});
