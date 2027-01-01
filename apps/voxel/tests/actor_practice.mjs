// Practice under the skill law (actor/actor.js skillIn, learn; actor/skilltime.js): every act is done in a DOMAIN ("break:pick", "craft:bench", "shoot:hunting_bow"; a verb with no domain is its own);
// while the law is on, each finished act counts as practice in its domain and the skill of the domain follows the power law of practice; while it is off nothing is recorded and every act takes the player's time.
// Run: node tests/actor_practice.mjs
import assert from "node:assert/strict";
import {Actor} from "../src/game/actor/actor.js";
import {skillLaw, setSkillLaw, skillOfUnits} from "../src/game/actor/skilltime.js";

let passed = 0;
const test = (name, fn) => { const was = {...skillLaw}; try { fn(); passed++; console.log("ok", name); } finally { setSkillLaw(was); } };
const BASE = 4, NOVICE = 3, MASTER = 1.2, FIRST_STEP = 20, EXPONENT = 1;
const law = {enabled: true, novice: NOVICE, master: MASTER, firstStep: FIRST_STEP, exponent: EXPONENT};
const actor = (skills = {}) => new Actor({realm: {}, body: {x: 0, y: 0, z: 0}, skills});
/** One act of a domain, made, begun and run to its end the way errands do. */
const act = (a, kind, domain) => { const seconds = a.timeOf(kind, BASE, domain); a.begin({verb: kind, seconds: 0.1, finish: () => ({})}); a.update(1); return seconds; };

test("the law off: the player's time, and nothing is recorded", () => {
  const a = actor();
  assert.equal(act(a, "craft", "craft:bench"), BASE);
  assert.deepEqual(a.practice, {});
});

test("the law on: each act done counts in its own domain, and the time falls with practice in that domain only", () => {
  setSkillLaw(law);
  const a = actor(), first = act(a, "craft", "craft:bench");
  assert.equal(first, BASE * NOVICE, "a novice takes M times the base");
  for (let i = 0; i < FIRST_STEP - 1; i++) act(a, "craft", "craft:bench");
  assert.equal(a.practice["craft:bench"], FIRST_STEP);
  const half = skillOfUnits(FIRST_STEP, FIRST_STEP, EXPONENT);
  assert.equal(half, 50, "one first step at exponent 1 is half way");
  assert.ok(Math.abs(a.timeOf("craft", BASE, "craft:bench") - BASE * (NOVICE - (NOVICE - MASTER) * half / 100)) < 1e-9, "the time is the law's at the skill the practice taught");
  assert.equal(a.timeOf("craft", BASE, "craft:kiln"), BASE * NOVICE, "practice at the bench teaches nothing about the kiln");
  assert.equal(a.timeOf("shoot", BASE, "shoot:hunting_bow"), BASE * NOVICE, "nor about the bow");
});

test("a verb with no domain practises under its own name; a given skill beats practice", () => {
  setSkillLaw(law);
  const a = actor();
  act(a, "place");
  assert.equal(a.practice.place, 1);
  const master = actor({"craft:bench": 100, craft: 0});
  assert.equal(master.timeOf("craft", BASE, "craft:bench"), BASE * MASTER, "the domain's given skill");
  const byVerb = actor({craft: 100});
  assert.equal(byVerb.timeOf("craft", BASE, "craft:bench"), BASE * MASTER, "else the verb's given skill");
});

test("runNow (a headless run) counts practice too", () => {
  setSkillLaw(law);
  const a = actor(), seconds = a.timeOf("break", BASE, "break:pick");
  a.runNow({verb: "break", seconds, finish: () => ({})});
  assert.equal(a.practice["break:pick"], 1);
});

console.log(`${passed} passed`);
