// Block chips by material without a browser: every material of the sound matrix has a look, the counts, the colours and the landing dust.
// Run: node tests/chips.mjs
import assert from "node:assert/strict";
import {chipLook, CHIP_LOOKS, countsFor, lighten, throwChips, landDustCount, landingDust, BREAK_CHIPS} from "../src/game/effects/chips.js";
import {MATERIALS} from "../src/game/sfx/materials.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
/** A particle pool that only records what is added. */
const pool = () => ({list: [], add(p, v, rgb, size, life, gravity) { this.list.push({p, v, rgb, size, life, gravity}); }});

test("every material of the sound matrix has a chip look", () => {
  for (const m of Object.keys(MATERIALS)) assert.ok(CHIP_LOOKS[m], `no look for ${m}`);
  assert.equal(chipLook("nothing"), CHIP_LOOKS.plain);
});

test("the looks differ: metal sparks, sand and snow make clouds, leaves drift, glass is fast", () => {
  assert.equal(countsFor(chipLook("metal"), 12).sparks, 8);
  assert.ok(countsFor(chipLook("sand"), 12).puff > countsFor(chipLook("stone"), 12).puff);
  assert.ok(chipLook("leaves").gravity < chipLook("stone").gravity / 2, "leaves fall slowly");
  assert.ok(chipLook("glass").speed > chipLook("snow").speed * 2, "glass shards fly, snow floats");
  assert.deepEqual(lighten([0.2, 0.4, 0.6], 0.5).map(v => +v.toFixed(2)), [0.6, 0.7, 0.8]);
});

test("a break throws chips, a puff and sparks; a mining tick a few; all inside the block's colour range", () => {
  const rgb = [0.5, 0.5, 0.5];
  for (const [material, count] of [["metal", BREAK_CHIPS], ["sand", BREAK_CHIPS], ["stone", 3], ["glass", BREAK_CHIPS]]) {
    const p = pool();
    throwChips(p, 10, 20, 30, rgb, material, count, 3);
    const n = countsFor(chipLook(material), count);
    assert.equal(p.list.length, n.chips + n.puff + n.sparks, material);
    for (const q of p.list) {
      assert.ok(q.p[0] >= 10 && q.p[0] <= 11 && q.p[1] >= 20 && q.p[1] <= 21 && q.p[2] >= 30 && q.p[2] <= 31, `${material}: starts inside the block`);
      assert.ok(q.life > 0 && q.size > 0 && q.rgb.every(c => c >= 0 && c <= 1.0001), `${material}: ${JSON.stringify(q)}`);
    }
  }
  const sparks = pool(); throwChips(sparks, 0, 0, 0, [0.5, 0.5, 0.5], "metal"); assert.ok(sparks.list.some(q => q.rgb[0] === 1 && q.size < 0.05), "bright sparks");
});

test("landing dust: none for a hop, more for a longer fall and for sand, little for glass", () => {
  assert.equal(landDustCount(0.2, "stone"), 0);
  assert.ok(landDustCount(6, "stone") > landDustCount(2, "stone"));
  assert.ok(landDustCount(4, "sand") > landDustCount(4, "stone"));
  assert.ok(landDustCount(4, "glass") < landDustCount(4, "stone"));
  assert.ok(landDustCount(100, "sand") <= 18, "capped");
  const p = pool(); landingDust(p, 0, 64, 0, [0.5, 0.4, 0.3], "dirt", 5);
  assert.ok(p.list.length > 6 && p.list.every(q => Math.hypot(q.v[0], q.v[2]) > 0.3 && q.p[1] < 64.1), "a ring along the ground");
});

console.log(`${passed} tests passed`);
