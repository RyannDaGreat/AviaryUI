// Grain is seed (farm2, Frontier real rules only; not approved by the owner): a wheat item is sown by the same verb and time as a seed; the field errand keeps back the grain for the next sowing;
// a household that is short eats that grain and its field shrinks, in words.
// Run: node tests/frontier_grainseed.mjs   Exit code 1 on a failure. The real-town parts run a head town for 32 game days (about 15 minutes) and 8 game days.
import "../src/game/summon/register.js";
import {ID} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {cropOf, sproutFor} from "../src/game/blockwork.js";
import {seedKeyOf, seedNeeded} from "../src/game/farm/errands.js";
import fs from "node:fs";
import {Claims, wheatPerDay, bodyWheatDay} from "../src/game/farm/land.js";
import {makeFieldHead, runField} from "../src/game/frontier/match/fieldhead.js";
import {setSkillLaw} from "../src/game/actor/skilltime.js";
import {giveFarmerFixture} from "./farm_fixture.mjs";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

// the rule: grain is seed under the real rules only
{
  const wheat = items[ITEM.wheat], seeds = items[ITEM.wheat_seeds], tilledAt = {x: 5, y: 39, z: 5, id: ID.tilled}, air = (x, y) => (y === 40 ? 0 : ID.tilled);
  check(cropOf(wheat, true) === "crop_wheat_sprout" && cropOf(wheat, false) === undefined && cropOf(seeds, false) === "crop_wheat_sprout", "wheat grain is sown under the real rules; seeds always; grain is not seed in the classic rules");
  check(sproutFor(wheat, air, tilledAt, true) === ID.crop_wheat_sprout, "grain on tilled soil gives the wheat sprout");
  check(sproutFor(wheat, air, tilledAt, false) === 0, "grain does not plant in the classic rules");
}
check(seedKeyOf({count: k => (k === "wheat" ? 2 : 0)}, "wheat_seeds", "wheat") === "wheat" && seedKeyOf({count: () => 1}, "wheat_seeds", "wheat") === "wheat_seeds" && seedKeyOf({count: () => 0}, "wheat_seeds", "wheat") === null, "seed is sown first, then grain, else nothing");
check(seedNeeded(["till", "clear", "grow", "reap", "none"], 0.9) === 3 && seedNeeded(["till", "till"], 0.9) === 2 && seedNeeded([], 0.9) === 0, "the next sowing's seed is computed from what the cells need and what the standing crops give back");
check(wheatPerDay([30, 28, 5], a => (a < 18 ? 0.5 : 1)) === 2.5, "a household's wheat a day is the sum of its members' wheat a day");
check(Math.abs(bodyWheatDay(5.69, 6.4) - 0.889) < 0.001 && Math.abs(bodyWheatDay(4.45, 6.4) - 0.695) < 0.001, "a body's wheat a day is its hunger drain over the points a wheat gives");
{ const code = fs.readFileSync(new URL("../src/game/frontier/world/fieldwork.js", import.meta.url), "utf8").split("\n").filter(l => !l.trim().startsWith("/**") && !l.trim().startsWith("*")).join("\n").replace(/\/\*\*.*?\*\//g, ""); check(!/mealsOf|\bMEALS\b|v9\/sim\.js/.test(code), "the farmer's wheat need reads no far meal table (no mealsOf, MEALS, v9/sim.js in fieldwork.js code)"); }
{ const c = new Claims(); c.claim("a", [{x: 1, z: 1}]); c.claim("b", [{x: 2, z: 2}]); c.release("a", [{x: 1, z: 1}, {x: 2, z: 2}]); check(c.holderOf({x: 1, z: 1}) === undefined && c.holderOf({x: 2, z: 2}) === "b", "a household lets its own cells go and no one else's"); }

setSkillLaw({enabled: true, novice: 6, master: 1.5});
const DAYS_PER_YEAR = 12, LONG_DAYS = 32, SHORT_DAYS = 8; // 32 days = 2.7 years: the head town's sim loses a town at day 33 (shops.js lotCount: not this test's business)
/** The fields of a head town that were worked (a farmer who never got to the field is not part of the test: the walk defects are another matter). */
const worked = fw => [...fw.fields].filter(([, f]) => (f.sown ?? 0) > 0 || (f.spent.use ?? 0) > 0);

// a field holds its size for 3 years with no grass in reach and no eating (the seed is the household's own grain)
{
  const head = makeFieldHead({townId: 0}), fw = head.rt.fieldwork;
  giveFarmerFixture(fw, "the grain kept as seed over 2.7 years");
  head.rt.clock = 1; fw.foraging = false; fw.wheatDay = () => 0;
  const atYearEnd = new Map();
  runField(head, LONG_DAYS, {onDay: h => { if (Math.abs(h.rt.clock - (1 + DAYS_PER_YEAR)) < 1e-6) for (const [k, f] of fw.fields) atYearEnd.set(k, f.soils.length); }});
  const fields = worked(fw);
  check(fields.length >= 1, `farmers worked fields (${fields.length})`);
  check(fields.filter(([, f]) => f.soils.length === f.cells0).length >= 3, `most worked fields hold their full size after 2.7 years on their own grain (cells at start, year 1 end, end: ${fields.map(([k, f]) => `${f.cells0}/${atYearEnd.get(k)}/${f.soils.length}`).join(" ")})`);
  check(fields.every(([k, f]) => f.soils.length >= (atYearEnd.get(k) ?? 0)), "after the first year no worked field loses a cell: the grain kept back is the next sowing's seed");
  check(fields.filter(([k]) => fw.producedBy(k) > 0).length >= 3, `at least 3 worked fields made wheat (${fields.filter(([k]) => fw.producedBy(k) > 0).length} of ${fields.length}; a farmer who is late with the first sowing loses it to the frost)`);
}
// a household that is short eats its seed, its field shrinks, and the words say so
{
  const head = makeFieldHead({townId: 0}), fw = head.rt.fieldwork;
  giveFarmerFixture(fw, "a household with ten grain and no seed", {rubble_hoe: 1, wheat_seeds: 0, wheat: 10});
  head.rt.clock = 1; fw.foraging = false; fw.wheatOfAge = () => 1000; // every body eats everything it has (the near rule gives a body under a wheat a day: a short household must be forced)
  runField(head, SHORT_DAYS);
  const fields = worked(fw);
  check(fields.some(([, f]) => f.eatenDays > 0 && f.eaten > 0), `raw-wheat meals are counted per household-day (eaten / eatenDays: ${fields.map(([, f]) => `${f.eaten}/${f.eatenDays}`).join(" ")})`);
  check(fields.some(([, f]) => f.soils.length < f.cells0), `a short household's field shrinks (${fields.map(([, f]) => `${f.cells0}->${f.soils.length}`).join(" ")})`);
  const words = fw.words.map(w => w.text);
  check(words.some(w => w.includes("ate the grain kept as seed")) && words.some(w => w.includes("lets them go")), "the town words say the household ate its seed and let cells go");
  check([...fw.claims.holders.values()].filter(h => fw.fields.has(h)).length === [...fw.fields.values()].reduce((n, f) => n + f.soils.length, 0), "the claims shrank with the fields");
}
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
