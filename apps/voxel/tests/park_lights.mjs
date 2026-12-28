// The theme park's strings of lights hang on cords (owner: "carnival fairy lights hover with no cords"): every string runs between two posts, its
// cord sags below its hooks like a hanging cord, and the strings sway more in a stronger wind. Run: node tests/park_lights.mjs
import assert from "node:assert/strict";
import {parkStrings} from "../src/game/themepark/plan.js";
import {buildString} from "../src/game/finds/garlandmesh.js";
import {windSway} from "../src/game/finds/garland.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const {posts, strings} = parkStrings();
const onPost = h => posts.some(([x, z]) => Math.abs(h[0] - (x + 0.5)) < 1e-9 && Math.abs(h[2] - (z + 0.5)) < 1e-9) || (h[0] === 0.5 && h[2] === 0.5); // or the plaza's middle post

test("every string runs between two posts (across the walk, along it, and out from the plaza's middle post)", () => {
  assert.ok(strings.length >= 20, `${strings.length} strings`);
  for (const s of strings) assert.ok(onPost(s.from) && onPost(s.to), JSON.stringify(s));
  assert.equal(strings.filter(s => s.from[0] === 0.5 && s.from[2] === 0.5).length, 4, "four from the middle post to the corners");
});

test("each cord sags below its hooks and the bulbs hang from it", () => {
  for (const s of strings) {
    const d = buildString({a: s.from, b: s.to, style: "bulbs", colours: ["#ffd78a", "#ff6a5a"], phase: 3});
    const ys = []; for (let i = 1; i < d.position.length; i += 3) ys.push(d.position[i]);
    const low = Math.min(...ys), hookLow = Math.min(s.from[1], s.to[1]);
    assert.ok(low < hookLow - 0.1, `cord hangs below the hooks: lowest ${low.toFixed(2)} vs ${hookLow}`);
    assert.ok(d.lights.length > 0 && d.glows.length > 0, "bulbs on the string");
  }
});

test("the sway grows with the weather's wind", () => {
  assert.ok(windSway(0) > 0 && windSway(0.5) > windSway(0) && windSway(1) > windSway(0.5));
  assert.equal(windSway(2), windSway(1), "a wind beyond a gale counts as a gale");
});

console.log(`${passed} park light tests passed`);
