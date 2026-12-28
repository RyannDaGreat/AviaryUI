// Smart enemies (src/game/smart/): fair senses, cover, search, flanking, damage per second against the old brain, loot by threat tier, and the cost of 30 enemies.
// Deterministic simulations on a built arena (tests/smart_harness.mjs): a flat field, walls, a scripted player, the real AI steps of the bestiary people.
// Run: node tests/smart.mjs     Exit code 1 on a failure.
import {makeSim, lineClear, FLOOR, DT} from "./smart_harness.mjs";
import {INTEL_TIERS, THREAT_TIERS, KIND_THREAT, TABLE_THREAT, threatOf, intelOf, scaledCount, dropsFor} from "../src/game/smart/tiers.js";
import {inCone, reactionDelay, hash01} from "../src/game/smart/senses.js";
import {spreadDegrees, aimPoint} from "../src/game/smart/aim.js";
import {choosePlan, barkLine, BARKS, FLANK_ANGLE} from "../src/game/smart/squad.js";
import {valueOf} from "../src/game/shops/value.js";
import {lootFor, TABLES} from "../src/game/loot.js";
import {items} from "../src/game/items.js";
import {PLACES} from "../src/game/loot/places.js";

let failed = 0;
const ok = (cond, label, extra = "") => { if (!cond) { failed++; console.log("FAIL", label, extra); } else console.log("ok  ", label, extra); };
const sum = xs => xs.reduce((s, v) => s + v, 0);

/* ---------- pure rules ---------- */
ok(inCone(0, 0, 0, 0, -5, 2) && !inCone(0, 0, 0, 0, 5, 2), "view cone: ahead yes, behind no");
for (const t of INTEL_TIERS.filter(t => t.talks || t.cover)) ok([...Array(50).keys()].every(n => { const d = reactionDelay(t, 7, n); return d >= 0.2 && d <= 0.5; }), `${t.name}: reaction delay within 0.2 to 0.5 s`);
ok(INTEL_TIERS.every(t => t.react[0] >= 0.2 && t.react[1] <= 1.0), "every tier reacts no quicker than 0.2 s");
ok(spreadDegrees(5, 0, 5, 1) === 5 && spreadDegrees(5, 4, 5, 1) > 5 && spreadDegrees(5, 0, 0, 1) > 5, "spread: never below the old one; wider moving and just stopped");
ok(spreadDegrees(5, 0, 5, 0.5) > spreadDegrees(5, 0, 5, 0.9), "spread: a poorer shot is wider");
ok(aimPoint([0, 0, 0], [2, 0], 0.2, 1, 0.3, [0, 0, 0])[0] > 0.9, "aim: leads a runner");
ok(aimPoint([0, 0, 0], [2, 0], 0.2, 0, 0.3, [0, 0, 0])[0] === 0, "aim: no skill, no lead");
ok(choosePlan(0, 3, 3, 0.5) === "none" && choosePlan(2, 2, 2, 0.5) === "flank" && choosePlan(1, 1, 4, 0.5) === "regroup", "plans follow what the squad knows");
ok(Object.values(BARKS).every(l => l.every(s => s.length <= 40)) && barkLine("medic", 0) === "Medic!", "barks are short");
ok(Object.keys(KIND_THREAT).every(k => THREAT_TIERS[KIND_THREAT[k]]) && Object.values(THREAT_TIERS).every(t => t.intel >= 1), "every kind has a known threat tier");
ok(THREAT_TIERS.rabble.dropMul < THREAT_TIERS.raiders.dropMul && THREAT_TIERS.raiders.dropMul < THREAT_TIERS.organized.dropMul && THREAT_TIERS.organized.dropMul < THREAT_TIERS.elite.dropMul, "loot multipliers rise with the tier");
ok(THREAT_TIERS.raiders.dropMul === 1 && THREAT_TIERS.raiders.chestMul === 1, "raiders are today's strength (loot unchanged)");

/* ---------- loot by tier ---------- */
const rng = (seed => () => hash01(seed++, 99))(7);
const referenceDrops = [["gnome_coin", 1, 3, 0.8], ["bandage", 1, 2, 0.4], ["iron_lump", 1, 2, 0.2]];
const dropValue = (kind, n = 20000) => { let v = 0; for (let i = 0; i < n; i++) for (const [key, c] of dropsFor(kind, referenceDrops, rng)) v += valueOf(key) * c; return v / n; };
const kindOfTier = {rabble: "bandit", raiders: "bandit_gunman", organized: "pirate", elite: "hollowarmor"};
const ev = Object.fromEntries(Object.entries(kindOfTier).map(([tier, kind]) => [tier, dropValue(kind)]));
console.log("     expected loot value (coins) of the same base drops by tier:", Object.entries(ev).map(([t, v]) => `${t} ${v.toFixed(2)}`).join(", "));
ok(ev.rabble < ev.raiders && ev.raiders < ev.organized && ev.organized < ev.elite, "creature loot value rises with the tier");
ok(Math.abs(dropValue("sheep") - dropValue("sheep")) < 0.05 && dropsFor("sheep", [["wool", 1, 1, 1]], () => 0)[0][1] === 1, "a kind with no tier drops as before");
let unpriced = 0; // items no shop prices (keys, relics): counted, not valued
const chestValue = (table, n = 600) => { let v = 0; for (let i = 0; i < n; i++) for (const s of lootFor("smart", i * 7, 40, i * 3, table)) if (s) { try { v += valueOf(items[s.id].key) * s.n; } catch (e) { if (!/has no price/.test(e.message)) throw e; unpriced++; } } return v / n; };
const chestEv = Object.fromEntries(Object.keys(TABLE_THREAT).filter(t => TABLES[t]).map(t => [t, chestValue(t)]));
console.log("     expected chest value (coins):", Object.entries(chestEv).map(([t, v]) => `${t}(${TABLE_THREAT[t]}, place tier ${PLACES[t].tier}) ${v.toFixed(1)}`).join(", "));
ok(scaledCount("cult", 2, 0) === 3 && scaledCount("crate", 2, 0.5) === 2, "stack counts follow the site's tier");
// the same chests with every chest multiplier set to 1 (what they held before the tiers): the ratio is what the tier adds
const saved = Object.fromEntries(Object.entries(THREAT_TIERS).map(([k, t]) => [k, t.chestMul]));
for (const t of Object.values(THREAT_TIERS)) t.chestMul = 1;
const baseEv = Object.fromEntries(Object.keys(chestEv).map(t => [t, chestValue(t, 1200)]));
for (const [k, mul] of Object.entries(saved)) THREAT_TIERS[k].chestMul = mul;
const ratioByTier = {};
for (const t of Object.keys(chestEv)) { const r = chestValue(t, 1200) / baseEv[t]; (ratioByTier[TABLE_THREAT[t]] ??= []).push(r); console.log(`     chest ${t.padEnd(14)} ${TABLE_THREAT[t].padEnd(9)} x${r.toFixed(2)} of what it held before`); }
const meanRatio = Object.fromEntries(Object.entries(ratioByTier).map(([k, v]) => [k, sum(v) / v.length]));
ok(Math.abs(meanRatio.raiders - 1) < 0.02 && meanRatio.raiders < meanRatio.organized && meanRatio.organized < meanRatio.elite, "chest loot value rises with the site's tier (raiders unchanged)", JSON.stringify(Object.fromEntries(Object.entries(meanRatio).map(([k, v]) => [k, +v.toFixed(2)]))));
console.log(`     (${unpriced} unpriced stacks, keys and relics, were not valued)`);
for (const t of Object.keys(TABLE_THREAT)) ok(!!PLACES[t], `the table ${t} of a hostile site has a place row`);

/* ---------- arena simulations ---------- */
const open = (x, z, yawToward) => ({x, z, yaw: yawToward});
const towards = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

// 1. shot at in the open with a wall beside: takes cover, peeks, fires; never fires without a line
{
  const walls = [[6, 7, 1, 5, 2]];
  const sim = makeSim({walls, enemies: [["bandit_gunman", 14.5, 0.5]], player: {x: -6.5, z: 0.5}, script: (t, p, s) => { p.yaw = towards(p, {x: 14.5, z: 0.5}); if (t > 0.5 && Math.floor(t * 2) !== Math.floor((t - DT) * 2)) s.fire(); }});
  const m = sim.enemies[0]; let hiddenAfter = 0, ticks = 0, firstHide = null;
  for (let i = 0; i < 30 / DT; i++) { sim.step(); if (sim.t > 2) { ticks++; if (!lineClear(sim, m)) { hiddenAfter++; firstHide ??= sim.t; } } }
  const st = sim.states.get(1), names = sim.names.get(1);
  ok(firstHide !== null && firstHide < 6, "shot at: it gets out of the player's line within 6 s", `(${firstHide?.toFixed(1)} s)`);
  ok(hiddenAfter / ticks > 0.4, "shot at: it spends most of its time hidden", `(${(100 * hiddenAfter / ticks).toFixed(0)}%)`);
  const peeks = st.filter((s, i) => s === "peek" && st[i - 1] !== "peek").length;
  ok(peeks >= 2, "it peeks out more than once", `(${peeks} peeks)`);
  ok(sim.shots.length > 0 && sim.shots.every(s => !s.blocked), "every shot it fires has a clear line to the player", `(${sim.shots.length} shots)`);
  ok(names.includes("hide") && names.includes("peek") && names.includes("fire"), "it crouches (state hide), steps out (peek) and fires (fire)");
}

// 2. a wall between: no shooting through it, no tracking through it
{
  const sim = makeSim({walls: [[5, 6, -40, 40, 4]], enemies: [["bandit_gunman", 14.5, 0.5], ["pirate_gunner", 16.5, 3.5]], player: {x: -6.5, z: 0.5}, script: (t, p, s) => { if (t > 1 && Math.floor(t) !== Math.floor(t - DT)) s.fire(); }});
  let nearest = Infinity;
  for (let i = 0; i < 40 / DT; i++) { sim.step(); for (const m of sim.enemies) nearest = Math.min(nearest, m.body.x); }
  ok(sim.shots.filter(s => s.blocked).length === 0, "behind a wall: no shot is fired without a line", `(${sim.shots.length} shots)`);
  ok(sim.shots.length === 0 && sim.damage === 0, "behind a wall: it never shoots at what it cannot see");
  ok(nearest > 5.5, "behind a wall: it does not walk through the wall", `(nearest x ${nearest.toFixed(1)})`);
}

// 3. loses track when the line breaks and searches the LAST SEEN spot, not the player's true place; then gives up and goes home
{
  const A = {x: 6.5, z: 0.5}, B = {x: 34.5, z: 0.5}, home = [20.5, 0.5]; // the player slips behind the enemy, out of its view, and stays quiet
  const sim = makeSim({walls: [], enemies: [["bandit_gunman", 20.5, 0.5]], player: {x: A.x, z: A.z}, script: (t, p) => { if (t >= 2) { p.x = B.x; p.z = B.z; } p.yaw = towards(p, {x: 20.5, z: 0.5}); }});
  const m = sim.enemies[0]; let nearA = Infinity, bAtNearA = 0, farthestToB = Infinity;
  for (let i = 0; i < 60 / DT; i++) {
    sim.step();
    if (sim.t > 2.5 && sim.t < 25) { const dA = Math.hypot(m.body.x - A.x, m.body.z - A.z); if (dA < nearA) { nearA = dA; bAtNearA = Math.hypot(m.body.x - B.x, m.body.z - B.z); } farthestToB = Math.min(farthestToB, Math.hypot(m.body.x - B.x, m.body.z - B.z)); }
  }
  ok(nearA < 4, "line broken: it goes to the last seen spot", `(came within ${nearA.toFixed(1)} blocks of it)`);
  ok(bAtNearA > 25, "line broken: at that moment it is still far from where the player really is", `(${bAtNearA.toFixed(1)} blocks)`);
  ok(Math.hypot(m.body.x - home[0], m.body.z - home[1]) < 8, "after its patience runs out it goes back to its post", `(${Math.hypot(m.body.x - home[0], m.body.z - home[1]).toFixed(1)} blocks from it)`);
}

// 4. facing away: a player behind it is not seen; a player in front is, after its reaction time
{
  const sim = makeSim({enemies: [["bandit_gunman", 10.5, 0.5]], player: {x: 22.5, z: 0.5}});
  sim.enemies[0].yaw = Math.PI; sim.enemies[0].dir = Math.PI; // faces +z... (yaw PI faces +z); the player is at +x: 90 degrees to the side, inside the cone, so make it face away instead
  sim.enemies[0].yaw = Math.PI / 2; // yaw 0 faces -z: PI / 2 faces -x, away from the player at +x
  sim.step();
  ok(sim.enemies[0].mind.seeing === false, "facing away: it does not see a player behind it, though the line is clear");
}
{
  const sim = makeSim({enemies: [["bandit_gunman", 10.5, 0.5]], player: {x: -6.5, z: 0.5}});
  sim.enemies[0].yaw = 0;
  let firstSee = null, firstNotice = null;
  for (let i = 0; i < 4 / DT; i++) { sim.step(); const mi = sim.enemies[0].mind; if (mi.seeing && firstSee === null) firstSee = sim.t; if (mi.noticed && firstNotice === null) firstNotice = sim.t; }
  ok(firstNotice - firstSee >= 0.2 - DT, "reaction: it takes at least 0.2 s from seeing to knowing", `(${(firstNotice - firstSee).toFixed(2)} s)`);
}

// 5. a squad flanks a pinned player (static, firing from the open) within 40 s; no plan is made before somebody knows something
{
  const walls = [[6, 7, -3, 4, 2]], player = {x: -6.5, z: 0.5};
  const sim = makeSim({walls, enemies: [["pirate_gunner", 14.5, 0.5, [14.5, 0.5]], ["pirate_gunner", 16.5, 2.5, [14.5, 0.5]], ["pirate_gunner", 16.5, 4.5, [14.5, 0.5]]], player, script: (t, p, s) => { p.yaw = towards(p, {x: 14.5, z: 0.5}); if (t > 6 && Math.floor(t * 1.5) !== Math.floor((t - DT) * 1.5)) s.fire(); }});
  let flankedAt = null, firstPlan = null, firstEvidence = null, planBeforeEvidence = false, widest = 0;
  for (let i = 0; i < 60 / DT; i++) {
    sim.step();
    const sq = sim.mobs.squads?.values().next().value, evidence = sim.enemies.some(m => m.mind?.hasLkp);
    if (evidence && firstEvidence === null) firstEvidence = sim.t;
    if (sq && sq.plan !== "none") { firstPlan ??= sim.t; if (!evidence) planBeforeEvidence = true; }
    for (const m of sim.enemies) { const ang = Math.abs(Math.atan2(m.body.z - player.z, m.body.x - player.x)) * 180 / Math.PI; widest = Math.max(widest, ang); if (ang > 40 && flankedAt === null) flankedAt = sim.t; }
  }
  ok(!planBeforeEvidence, "squad: no plan is made before a member saw or heard something", `(first evidence ${firstEvidence?.toFixed(1)} s, first plan ${firstPlan?.toFixed(1)} s)`);
  ok(flankedAt !== null && flankedAt < 40, "squad: a member goes round to a flank (more than 40 degrees off the others' line) within 40 s", `(at ${flankedAt?.toFixed(1)} s, widest ${widest.toFixed(0)} degrees)`);
  console.log("     barks:", sim.barks.slice(0, 5).map(b => `${b.t.toFixed(1)} ${b.text}`).join(" | "));
  ok(sim.barks.length > 0 && sim.barks.every(b => b.text.length < 80), "squad: it talks, in short lines");
}

// 6. damage per second against the old brain: never higher (static and running player, three kinds, six seeds)
{
  const NOISE_DPS = 0.03; // a single melee blow (3 damage) in 12 x 60 s of play is 0.004: this is the measuring noise, not an allowance
  const runners = {still: (t, p) => { p.yaw = Math.PI / 2; }, strafe: (t, p) => { p.z = 0.5 + 3 * Math.sin(t * 2.1); p.yaw = -Math.PI / 2; }};
  const dps = (kind, script, smart, walls) => { let d = 0; for (let seed = 1; seed <= 12; seed++) { const sim = makeSim({walls, enemies: [[kind, 16.5, 0.5]], player: {x: 0.5, z: 0.5}, script, smart, seed}); sim.run(60); d += sim.damage; } return d / 12 / 60; };
  console.log("     damage per second at the player (old brain vs smart), open field and with a wall:");
  for (const kind of ["bandit_gunman", "pirate_gunner", "bandit_rifleman", "bandit_slinger", "hollow_cultist", "bandit", "pirate"]) for (const [name, script] of Object.entries(runners)) for (const [field, walls] of [["open", []], ["wall", [[8, 9, -4, 4, 2]]]]) {
    const old = dps(kind, script, false, walls), smart = dps(kind, script, true, walls);
    ok(smart <= old * 1.0 + NOISE_DPS, `dps ${kind} vs ${name} player, ${field}: smart not higher than old`, `(old ${old.toFixed(2)}, smart ${smart.toFixed(2)})`);
  }
}

// 7. cost: 30 active enemies around a camp, the player shooting; milliseconds per frame (all 30 steps), smart and old
{
  const kinds = ["bandit_gunman", "pirate_gunner", "bandit", "hollow_cultist", "bandit_rifleman", "bandit_slinger", "pirate", "pirate_captain", "bandit_chief"];
  const walls = [[6, 7, -6, 6, 2], [10, 11, 8, 14, 2], [10, 11, -14, -8, 2]];
  const enemies = Array.from({length: 30}, (_, i) => [kinds[i % kinds.length], 14.5 + (i % 5) * 1.5, -9 + Math.floor(i / 5) * 3.2, [18.5, 0.5]]);
  const cost = smart => {
    const sim = makeSim({walls, enemies, player: {x: -6.5, z: 0.5}, smart, script: (t, p, s) => { p.yaw = 0; if (Math.floor(t * 2) !== Math.floor((t - DT) * 2)) s.fire(); }});
    sim.run(5); // warm up
    const times = [];
    for (let i = 0; i < 400; i++) { const t0 = performance.now(); sim.step(); times.push(performance.now() - t0); }
    times.sort((a, b) => a - b);
    return {mean: sum(times) / times.length, p95: times[Math.floor(times.length * 0.95)], max: times[times.length - 1]};
  };
  const old = cost(false), smart = cost(true);
  console.log(`     30 enemies, ms per frame (all AI steps): old mean ${old.mean.toFixed(2)} p95 ${old.p95.toFixed(2)} | smart mean ${smart.mean.toFixed(2)} p95 ${smart.p95.toFixed(2)} max ${smart.max.toFixed(2)}`);
  ok(smart.mean < 4 && smart.p95 < 12, "30 active enemies: the smart brain stays within the frame budget", `(mean ${smart.mean.toFixed(2)} ms, p95 ${smart.p95.toFixed(2)} ms; node, a synthetic flat world)`);
}

// 8. the switch: with Smart enemies off the old brain runs (no mind is made)
{
  const sim = makeSim({enemies: [["bandit_gunman", 14.5, 0.5]], player: {x: -6.5, z: 0.5}, smart: false});
  sim.run(5);
  ok(sim.enemies[0].mind === undefined, "smart off: no mind is made, the old brain runs");
}

console.log(failed ? `${failed} failed` : "smart: ok");
process.exit(failed ? 1 : 0);
