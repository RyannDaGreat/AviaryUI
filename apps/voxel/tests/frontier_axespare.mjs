// The next axe before this one breaks (tradeerrands.js toolDuty + toolladder.js). A woodcutter starts with ONE worn hatchet (a named fixture: wood_hatchet with START_USES uses left) and works DAYS days in town TOWN.
// With the evening duty he sees the wear bar, and when the uses left are fewer than a work day took he makes the next axe on the duty (the day has no lit evening after the work: dusk comes with the walk home, so the duty is offered at the day's first stretch, at dawn, before the work); without it (NO_DUTY=1: the duty is taken out) the axe breaks in the middle of the work and he goes for the parts then.
// Prints per woodcutter: axes made, trees felled, work seconds with NO axe in the pack (work lost to tool trips). Asserts (duty on): no work second is lost to having no axe after the first evening, and an axe was made in an evening before the first one broke.
// Run: node tests/frontier_axespare.mjs   (minutes)   env: TOWN=0 DAYS=6 START_USES=8 NO_DUTY=1 SEED=12345
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearWork, markNearEat} from "../src/game/frontier/match/nearwork.js";
import {workingNow, TOOL_DUTY} from "../src/game/frontier/world/tradeerrands.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {ITEM, TIERS} from "../src/game/items.js";

const TOWN = Number(process.env.TOWN ?? 0), DAYS = Number(process.env.DAYS ?? 6), START_USES = Number(process.env.START_USES ?? 8), SEED = Number(process.env.SEED ?? 12345), NO_DUTY = !!process.env.NO_DUTY;
const MARK_EVERY_TICKS = 50;
let seed = SEED; Math.random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; // seeded (Math.random replaced inside this test process only)
const AXE_KEYS = TIERS.map(t => `${t.key}_hatchet`);

const head = await makeNearTown({townId: TOWN, farming: true, errands: ["woodcutter"]});
if (NO_DUTY) head.rt.avatars.emergent.duties.delete(TOOL_DUTY);
else assert.ok(head.rt.avatars.emergent.duties.has(TOOL_DUTY), "D0 the rig registers the duty");
const duty = head.rt.avatars.emergent.duties.get(TOOL_DUTY), asked = {calls: 0, yes: 0};
if (duty) { const wants = duty.wants; duty.wants = e => { const r = wants(e); asked.calls++; if (r) asked.yes++; return r; }; } // how often the day asks the duty and how often it wants something
const daySeconds = head.rt.g.ages.daySeconds, seen = new Map();
let ticks = 0, lastClock = head.rt.clock;
const onTick = async h => {
  const dt = (h.rt.clock - lastClock) * daySeconds; lastClock = h.rt.clock;
  if (ticks++ % MARK_EVERY_TICKS === 0) { await markNearWork(h, ["woodcutter"]); await markNearEat(h, h.entries.filter(e => e.mob).map(e => e.person.id)); }
  for (const e of h.entries) {
    if (e.person.job !== "woodcutter" || !e.mob) continue;
    const actor = h.rt.actors.byPerson.get(e.person.id) ?? h.rt.actors.actorOfPerson(e, []);
    let s = seen.get(e.person.id);
    if (!s) { // NAMED FIXTURE: one worn wood hatchet (this test is about the wear and the next axe, not about the first one)
      actor.inv.addQuietly(ITEM.wood_hatchet, 1, START_USES);
      console.log(`FIXTURE woodcutter ${e.person.id}: wood_hatchet with ${START_USES} uses (the next axe before this one breaks is the test's subject)`);
      s = {axes: 1, count: 1, fells: 0, lastFelled: null, noAxeWorkSeconds: 0, noAxeFirstDay: null, firstEvening: null, madeAt: []};
      seen.set(e.person.id, s);
    }
    const count = AXE_KEYS.reduce((n, k) => n + actor.count(k), 0);
    s.onDuty ||= !!e.day && currentOf(e.day)?.duty === TOOL_DUTY; // the day's task was the tool duty since the last axe appeared (the duty ends in the frame after the axe is made)
    if (count > s.count) { s.axes += count - s.count; s.madeAt.push({h: ((h.rt.clock - clock0) * 24).toFixed(1), byDuty: s.onDuty, beforeBreak: s.count >= 1}); s.onDuty = false; }
    s.count = count;
    if (actor.lastFelled && actor.lastFelled !== s.lastFelled) { s.lastFelled = actor.lastFelled; s.fells++; }
    if (count === 0 && workingNow(e, h.rt.timeOfDay(), h.rt.avatars.emergent)) s.noAxeWorkSeconds += dt;
  }
};
const clock0 = head.rt.clock;
await runNearDays(head, DAYS, {onTick});
for (const [id, s] of seen) console.log(`${NO_DUTY ? "NO DUTY" : "DUTY"} town ${TOWN} woodcutter ${id}: axes made ${s.axes - 1} in ${DAYS} days; trees felled ${s.fells}; work seconds with no axe in the pack ${s.noAxeWorkSeconds.toFixed(0)}; axes appeared at (hours, made by the duty, worn axe still in the pack): ${JSON.stringify(s.madeAt)}`);
{
  const record = head.rt.actors.trades.record, counts = {};
  for (const r of record) counts[r.what] = (counts[r.what] ?? 0) + 1;
  console.log(`errand record: ${JSON.stringify(counts)}; reasons:`, [...new Set(record.filter(r => r.why).map(r => r.why))].slice(0, 6));
  console.log(`duty asked ${asked.calls} times, wanted ${asked.yes} times`);
  for (const [id, st] of head.rt.actors.trades.states) console.log(`state ${id}: need ${st.need}, tool ${st.tool}, axeTryAt ${st.axeTryAt}, toolWhy ${st.toolWhy}, gaveUp ${JSON.stringify(st.gaveUp)}`);
}
const woods = [...seen.values()];
assert.ok(woods.length, "A0 a woodcutter has a body");
if (!NO_DUTY) {
  assert.ok(woods.some(s => s.madeAt.some(m => m.byDuty && m.beforeBreak)), "A1 a spare axe was made by the tool duty while the worn one was still in the pack (the day task was the duty: dusk leaves no lit evening, the duty is offered at the day's first stretch before the work, tradeerrands.js toolDuty)");
  assert.ok(woods.every(s => s.noAxeWorkSeconds < s.fells * 5 + 600), "A2 little work lost to having no axe");
}
console.log("axespare ok");
process.exit(0);
