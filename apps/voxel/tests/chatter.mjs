// Checks of the chatter budget (src/game/chatter.js) and of how much SADOS says in 30 minutes of typical play. Usage: node apps/voxel/tests/chatter.mjs
// The simulation feeds the Overseer the same say() calls the runtime makes (testlab/runtime.js, site.js), at the times a typical visitor
// causes them, through a fake game clock, once per setting. "Typical": five chambers solved in 30 minutes, some stalls, some falls, some bumps
// into dark panels, one dig through a wall, every ordinary room entered.
import assert from "node:assert/strict";
import {Overseer} from "../src/game/testlab/overseer.js";
import {CHAMBER_LINES, GENERAL_LINES} from "../src/game/testlab/lines.js";
import {CHATTER_MODES, kindOf, isImportant, isBusy, freshLine, ChatterBudget, ORDINARY_SILENCE} from "../src/game/chatter.js";

// ---- pure helpers
assert.equal(kindOf("c12:fail"), "fail"); assert.equal(kindOf("descent:up"), "descent"); assert.equal(kindOf("refuse"), "refuse");
assert.ok(["arrive", "door", "trap", "hall", "old", "finale", "c5:win", "c9:idle", "c1:enter"].every(isImportant));
assert.ok(["taken", "c2:enter", "c3:wander", "c3:fail", "rest", "lift", "dig", "refuse", "office", "field", "leave", "descent:down"].every(id => !isImportant(id)));
assert.equal(isBusy({sinceHurt: 2, vy: 0, vx: 0, vz: 0}), true);
assert.equal(isBusy({sinceHurt: 100, vy: -12, vx: 0, vz: 0}), true);
assert.equal(isBusy({sinceHurt: 100, vy: 0, vx: 6, vz: 6}), true);
assert.equal(isBusy({sinceHurt: 100, vy: 3, vx: 4.4, vz: 0}), false, "walking and jumping is not busy");
assert.equal(freshLine(["a", "b"], 0, new Set(["a"]), true), "b");
assert.equal(freshLine(["a"], 3, new Set(["a"]), true), null);
assert.equal(freshLine(["a"], 3, new Set(["a"]), false), "a");
{ // the budget: an ordinary remark waits out the silence and its kind's cooldown; an important one does not
  const b = new ChatterBudget(), rules = CHATTER_MODES.rare;
  assert.equal(b.allows(rules, "rest", 0), true);
  b.spoke("rest", "x", 0);
  assert.equal(b.allows(rules, "dig", 10), false, "silence after any line");
  assert.equal(b.allows(rules, "c2:win", 10), true, "important lines bypass");
  assert.equal(b.allows(rules, "dig", ORDINARY_SILENCE), true);
  assert.equal(b.allows(rules, "rest", ORDINARY_SILENCE), false, "kind cooldown");
  assert.equal(b.allows(null, "c2:win", 0), false, "off says nothing, not even important lines");
}

// ---- 30 minutes of typical play
const MINUTES = 30, SECONDS = MINUTES * 60, DT = 0.5;
const C = n => CHAMBER_LINES[n], G = GENERAL_LINES;

/** The say() calls of a typical session as [seconds, id, lines, force], and the spans in which the visitor is busy. */
function session(stuckSeconds) {
  const ev = [], busy = [];
  const say = (t, id, lines, force = false) => ev.push([t, id, lines, force]);
  const fail = (t, n) => { say(t, `c${n}:fail`, C(n).fail, true); busy.push([t - 3, t]); }; // the fall is what triggers it
  say(0, "arrive", G.arrive); say(40, "hall", G.hall); say(55, "taken", G.taken, true); say(70, "lift", G.lift);
  // chamber n: entered at `enter`, solved at `win`; stuck remarks come every stuckSeconds in the chamber without being solved
  const chamber = (n, enter, win, extra = () => {}) => {
    say(enter, `c${n}:enter`, C(n).enter);
    for (let t = enter + stuckSeconds; t < win; t += stuckSeconds) say(t, `c${n}:idle`, C(n).idle);
    extra(); say(win, `c${n}:win`, C(n).win, true);
  };
  chamber(1, 80, 260, () => say(200, "c1:wander", C(1).wander));
  say(270, "rest", G.rest); say(285, "lift", G.lift);
  chamber(2, 300, 640, () => { say(330, "refuse", G.refuse); say(400, "refuse", G.refuse); say(410, "refuse", G.refuse); fail(380, 2); fail(500, 2); });
  say(650, "rest", G.rest); say(660, "lift", G.lift);
  chamber(3, 670, 1100, () => { for (const t of [700, 760, 820, 900]) fail(t, 3); say(920, "dig", G.dig); say(1000, "dig", G.dig); say(1010, "c3:wander", C(3).wander); });
  chamber(4, 1130, 1500, () => { say(1200, "refuse", G.refuse); fail(1250, 4); say(1300, "refuse", G.refuse); say(1400, "field", G.field); });
  say(1510, "rest", G.rest); say(1520, "office", G.office);
  chamber(5, 1540, 1780, () => { fail(1600, 5); fail(1700, 5); say(1750, "c5:wander", C(5).wander); });
  return {ev: ev.sort((a, b) => a[0] - b[0]), busy};
}

/** Lines spoken in the session under a setting: [{t, text}]. */
function simulate(mode) {
  const g = {playTime: 0, spoken: [], settings: {robotVoiceOn: false, robotChatter: mode}, audio: {running: false, play() {}}};
  g.emit = (name, c) => { if (c.text) g.spoken.push({t: g.playTime, text: c.text}); };
  const o = new Overseer(g), {ev, busy} = session(CHATTER_MODES[mode]?.stuckSeconds ?? 80);
  let next = 0;
  for (g.playTime = 0; g.playTime < SECONDS; g.playTime += DT) {
    while (next < ev.length && ev[next][0] <= g.playTime) { const [, id, lines, force] = ev[next++]; o.say(id, lines, force); }
    o.update(DT, true, busy.some(([a, b]) => g.playTime >= a && g.playTime <= b));
  }
  return g.spoken;
}

const counts = Object.fromEntries(["rare", "normal", "off"].map(m => [m, simulate(m)]));
const rare = counts.rare, normal = counts.normal;
const ordinaryRare = rare.filter(({text}) => !Object.values(CHAMBER_LINES).some(c => [...c.win, ...c.idle].includes(text)) && ![...G.arrive, ...G.hall].includes(text));
console.log(`SADOS in ${MINUTES} minutes of typical play: rare ${rare.length} lines, normal ${normal.length} lines, off ${counts.off.length} lines`);
console.log("rare:", rare.map(({t, text}) => `${Math.round(t)}s "${text.slice(0, 40)}"`).join("; "));
assert.equal(counts.off.length, 0, "off says nothing");
assert.ok(rare.length <= 12, `rare must be a handful, got ${rare.length}`);
assert.ok(normal.length >= 3 * rare.length, `normal keeps the old cadence (${normal.length}) and is far busier than rare (${rare.length})`);
assert.equal(new Set(rare.map(r => r.text)).size, rare.length, "rare never repeats a line");
for (let i = 1; i < ordinaryRare.length; i++) {
  const gap = ordinaryRare[i].t - rare.filter(r => r.t < ordinaryRare[i].t).at(-1).t;
  assert.ok(gap >= ORDINARY_SILENCE - DT, `an ordinary remark came ${gap}s after the last line`);
}
assert.ok(rare.some(r => G.arrive.includes(r.text)), "the first arrival is spoken");
assert.ok(rare.some(r => C(1).win.includes(r.text)), "a solved chamber is spoken");
for (const f of [380, 500, 700, 760, 820, 900, 1250, 1600, 1700]) assert.ok(!rare.some(r => Math.abs(r.t - f) < 6 && Object.values(CHAMBER_LINES).some(c => c.fail.includes(r.text))), `no remark while falling at ${f}s`);
console.log("chatter: unit checks and the 30 minute simulation passed");
