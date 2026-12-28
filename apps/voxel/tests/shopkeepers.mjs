// Shopkeeper job animations (owner msg 278), without a browser: shops/acts.js.
//   - every shop kind has an act, every act is a loop of several beats that starts and ends at rest, moves the arms, and never leaves a finite pose
//   - the sounds that land on the beats exist in the game's sound list
//   - the sound beats of a stretch of time are found once, also across the end of a loop
// Run: node tests/shopkeepers.mjs        (exit code 1 on a failure)
import fs from "node:fs";
import {KINDS} from "../src/game/shops/kinds.js";
import {ACTS, REST, poseAt, roundLength, beatsBetween} from "../src/game/shops/acts.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const MIN_KEYS = 5, MIN_SWING = 0.4, SAMPLES = 400, FRAME = 1 / 60;
const sfxText = ["ui", "items", "world", "machines"].map(f => fs.readFileSync(new URL(`../src/game/sfx/${f}.js`, import.meta.url), "utf8")).join("\n");

const unknown = KINDS.filter(k => !ACTS[k.act]).map(k => `${k.key}:${k.act}`);
check(!unknown.length, "every shop kind has an act", unknown.join(" "));
check(new Set(KINDS.map(k => k.act)).size >= 15, "the keepers do at least 15 different jobs", String(new Set(KINDS.map(k => k.act)).size));
for (const [name, a] of Object.entries(ACTS)) {
  const keys = a.keys, len = roundLength(name);
  const same = (p, q) => Object.keys(REST).every(j => p[j].every((v, i) => Math.abs(v - q[j][i]) < 1e-9));
  check(keys.length >= MIN_KEYS, `${name}: several beats`, `${keys.length} keys`);
  check(same(keys[0][1], REST) && same(keys[keys.length - 1][1], REST), `${name}: starts and ends at rest`);
  let swing = 0, bad = 0;
  for (let n = 0; n < SAMPLES; n++) {
    const p = poseAt(name, n / SAMPLES * len * 2);
    for (const j of Object.keys(REST)) for (const v of p[j]) if (!Number.isFinite(v)) bad++;
    swing = Math.max(swing, Math.abs(p.armR[0]), Math.abs(p.armL[0]));
  }
  check(!bad && swing >= MIN_SWING, `${name}: moves the arms, all angles finite`, `swing ${swing.toFixed(2)} rad`);
  const missing = a.sounds.filter(s => !sfxText.includes(`"${s}"`));
  check(a.beats.length >= 1 && !missing.length, `${name}: ${a.beats.length} sound beats, all sounds exist`, missing.join(" "));
  let count = 0;
  for (let t = 0; t < len * 3; t += FRAME) count += beatsBetween(name, t, t + FRAME).length;
  check(count === a.beats.length * 3, `${name}: each beat found once per round, also over the loop end`, `${count} in 3 rounds`);
}
console.log(failures ? `\n${failures} keeper check(s) FAILED` : "\nall keeper checks passed");
process.exit(failures ? 1 : 0);
