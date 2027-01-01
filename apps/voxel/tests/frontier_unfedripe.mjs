// A hungry farmer whose own field is ripe reaps it; the unfed duty (forage for wild food, day/unfed.js) must not hold him all work day while ripe wheat stands.
// Old code: from day 2 every farmer of town 2 was on the unfed duty all work day, found no wild food, starved, and 75 ripe cells stood uncut for days (probe: agents/.scratchpad/farm8/probe6.mjs).
// Run: node tests/frontier_unfedripe.mjs   Exit code 1 on a failure. Makes a near town (the sim to year 100) and plays 7 game days (some minutes). The rig gives each farmer the founding grant of tests/frontier_nearwork.mjs (seed grain and a tool).
import "../src/game/summon/register.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {blocks} from "../src/game/blocks.js";
import {cellNeeds} from "../src/game/farm/errands.js";
import {cellsNeeded} from "../src/game/farm/land.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const TOWN = 2, DAYS = 7, CUT_BY_DAY = 4; // town 2 of the default seed (the plan has towns 2 and 4); game days played; the day by which something must have been reaped (wheat takes 3 game days to ripen)
const head = await makeNearTown({townId: TOWN, farming: true}), fw = head.rt.fieldwork;
const farmers = head.entries.filter(e => e.person.job === "farmer");
for (const e of farmers) for (const [good, qty] of [["grain", cellsNeeded()], ["tools", 1]]) head.sim.command({kind: "founding_grant", person: e.person.id, good, qty});
const keyAt = (x, y, z) => { const id = head.world.getBlock(x, y, z); return id > 0 ? blocks[id].key : null; };
/** Query. Cells that stand ripe and uncut in every field, and wheat cells cut so far (counted when an errand ends). @returns {{ripe: number, cut: number}} */
const census = () => { let ripe = 0, cut = 0; for (const f of fw.fields.values()) { cut += f.cut ?? 0; for (const c of f.soils) if (cellNeeds(keyAt(c.x, c.y, c.z), keyAt(c.x, c.y + 1, c.z)) === "reap") ripe++; } return {ripe, cut}; };
const days = [];
let starving = 0; // farmer-days that end with the bar at or under SPRINT_BLOCKED
await runNearDays(head, DAYS, {marks: true, onDay: () => { days.push({day: Math.floor(head.rt.clock), ...census()}); starving += farmers.filter(e => e.bar && e.bar.hunger <= SPRINT_BLOCKED).length; }});
console.log("DAYS", JSON.stringify(days), "starving farmer-days", starving);
const cells = [...fw.fields.values()].reduce((n, f) => n + f.soils.length, 0), LATE_DAY = 5; // the days from which a field that is cut regularly stands ripe in a minority of its cells (old code: all of them, day after day)
check((days.find(d => d.cut > 0)?.day ?? Infinity) <= CUT_BY_DAY, `something was reaped by day ${CUT_BY_DAY}`);
check(days.filter(d => d.day >= LATE_DAY).every(d => d.ripe < cells / 2), `from day ${LATE_DAY} fewer than half of the ${cells} cells stand ripe and uncut (${days.filter(d => d.day >= LATE_DAY).map(d => d.ripe)})`);
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
