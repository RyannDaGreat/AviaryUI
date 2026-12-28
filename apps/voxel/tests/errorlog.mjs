// Error log (game/errorlog.js): distinct errors with counts, first-seen time, stack, size 20, storage round trip. No browser.
// Run: node tests/errorlog.mjs
import assert from "node:assert/strict";
import {recordError, errorText, errorsReport, logError, loadErrors, ERROR_LOG_SIZE} from "../src/game/errorlog.js";

let log = recordError([], {message: "a", stack: "S1"}, "t1");
log = recordError(log, {message: "b", stack: "S2"}, "t2");
log = recordError(log, {message: "a", stack: "S1x"}, "t3");
assert.deepEqual(log.map(e => [e.message, e.count, e.first, e.last, e.stack]), [["b", 1, "t2", "t2", "S2"], ["a", 2, "t1", "t3", "S1"]]);
assert.equal(errorText(log[1]), "a\nfirst seen t1, last seen t3, 2 times\nS1");
assert.match(errorsReport(log), /^Recent errors \(newest first\)\n\na\n.*\n\nb\n/s);
assert.equal(errorsReport([]), "");
let many = [];
for (let i = 0; i < ERROR_LOG_SIZE + 5; i++) many = recordError(many, {message: `e${i}`}, "t");
assert.equal(many.length, ERROR_LOG_SIZE);
assert.equal(many[0].message, "e5");
assert.equal(many[0].stack, "(no stack)");

const store = new Map();
globalThis.localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v)};
assert.deepEqual(loadErrors(), []);
logError(new Error("kept")); const e = logError(new Error("kept"));
assert.equal(e.count, 2);
assert.equal(loadErrors().length, 1);
assert.match(loadErrors()[0].stack, /errorlog\.mjs/);
console.log("errorlog: ok");
