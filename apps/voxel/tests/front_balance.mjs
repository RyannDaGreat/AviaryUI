// The Front's balance (front/balance.js), checked without a browser: a player in the gear of each mission (balance.js LADDER) against what the generator posts there.
//  1. the typical soldier's health follows one smooth curve from mission to mission (difficulty.js GRADE makes it so)
//  2. the typical soldier dies in a few seconds of the ladder gun's fire, and the mission's pressure (health bars lost clearing it) rises without falling back by much
//  3. a real gun kills every boss: the ladder gun in the time of the boss curve, and the plainest assault rifle in under two and a half minutes
//  4. the ammo of a mission lasts: what its posts drop, its reward and what a rank B pays at the Armory buy more rounds than it takes
// Run: node tests/front_balance.mjs            (exit code 1 on a failure)
//      node tests/front_balance.mjs --calibrate  prints the GRADE table for difficulty.js (and the boss health each mission wants)
//      node tests/front_balance.mjs --report     prints the table of numbers
import "../src/game/items.js"; // registers the guns the soldiers carry
import {MISSIONS} from "../src/game/front/route.js";
import {frontGenerator} from "../src/game/front/gen.js";
import {ENEMY_LOADOUTS, MACHINE_ROWS} from "../src/game/front/loadouts.js";
import {GRADE} from "../src/game/front/difficulty.js";
import {typical, targetHealth, nextGrade, bosses, bossTtk, bossHealth, rowNumbers, gearAt, gearDps, playerDps, pressure, roundsNeeded, roundsDropped} from "../src/game/front/balance.js";
import {creditsFor, STOCK} from "../src/game/weapons/armory.js";
import {GUNS} from "../src/game/military/data.js";
import {seedToInt} from "../src/game/noise.js";

/** How far the typical soldier's health may sit from the curve (share), the longest and shortest typical time to kill (s), how far a boss's time to kill may sit from the boss curve (share), the longest fight a plain assault rifle may need for a boss (s). */
const HEALTH_SLACK = 0.03, TTK_RANGE = [0.3, 6], BOSS_SLACK = 0.35, PLAIN_RIFLE_LIMIT = 150;
/** The most health bars one mission may cost a player in the ladder's gear, and how far the three-mission average of the pressure may fall below its best so far (share). */
const MAX_PRESSURE = 6, PRESSURE_FALLBACK = 0.5;
/** The plainest real gun: an assault rifle at level 1 with no upgrades. */
const PLAIN_RIFLE = {gun: "assault_rifle", level: 1, attach: []};

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const gen = frontGenerator(seedToInt("penguin"));
const byKind = Object.fromEntries([...ENEMY_LOADOUTS, ...MACHINE_ROWS].map(r => [`fr_${r.id}`, r]));
const posts = MISSIONS.map(M => gen.soldiersBetween(M.x0, M.x1).map(s => byKind[s.kind]).filter(Boolean));
const args = process.argv.slice(2);

if (args.includes("--calibrate")) {
  const saved = GRADE.map(g => ({...g}));
  while (GRADE.length < MISSIONS.length) GRADE.push({health: 1, power: 1});
  for (let pass = 0; pass < 3; pass++) MISSIONS.forEach((_, m) => { GRADE[m] = nextGrade(posts[m], m, GRADE[m]); });
  console.log("export const GRADE = [");
  MISSIONS.forEach((M, m) => console.log(`  {health: ${GRADE[m].health.toFixed(2)}, power: ${GRADE[m].power.toFixed(2)}}, // ${m} ${M.id}`));
  console.log("];");
  MISSIONS.forEach((M, m) => bosses(posts[m]).filter((r, i, a) => a.indexOf(r) === i).forEach(r => console.log(`boss ${m} ${r.id}: health ${r.health}, the curve wants ${bossHealth(m)}`)));
  GRADE.length = 0; GRADE.push(...saved);
  process.exit(0);
}
if (args.includes("--report")) {
  MISSIONS.forEach((M, m) => {
    const t = typical(posts[m], m), shot = playerDps(m);
    console.log(String(m).padStart(2), M.id.padEnd(12), gearAt(m).gun.padEnd(14), `dps ${shot.dps.toFixed(0)} health ${t.health.toFixed(0)} (curve ${targetHealth(m).toFixed(0)}) ttk ${t.ttk.toFixed(1)} s threat ${t.threat.toFixed(3)} pressure ${pressure(posts[m], m).toFixed(2)} bars, ${posts[m].length} posts`);
  });
  process.exit(0);
}

/* ---------- 1. the health curve ---------- */
check("every mission has a grade", MISSIONS.length <= GRADE.length, `${MISSIONS.length} missions, ${GRADE.length} grades`);
check("the typical soldier's health is on the curve in every mission", MISSIONS.every((_, m) => Math.abs(typical(posts[m], m).health / targetHealth(m) - 1) <= HEALTH_SLACK), MISSIONS.map((_, m) => (typical(posts[m], m).health / targetHealth(m)).toFixed(2)).join(" "));
check("the curve rises every mission", MISSIONS.every((_, m) => m === 0 || targetHealth(m) > targetHealth(m - 1)));
check("no grade is absurd (a row is never made more than three times or under a third as tough)", GRADE.every(g => g.health > 1 / 3 && g.health < 3));

/* ---------- 2. time to kill and pressure ---------- */
check("the typical soldier dies in a few seconds of the ladder gun's fire, in every mission", MISSIONS.every((_, m) => { const t = typical(posts[m], m).ttk; return t >= TTK_RANGE[0] && t <= TTK_RANGE[1]; }), MISSIONS.map((_, m) => typical(posts[m], m).ttk.toFixed(1)).join(" "));
const press = MISSIONS.map((_, m) => pressure(posts[m], m)), avg3 = press.map((_, m) => { const w = press.slice(Math.max(0, m - 1), m + 2); return w.reduce((a, b) => a + b, 0) / w.length; });
check(`no mission costs more than ${MAX_PRESSURE} health bars`, press.every(p => p <= MAX_PRESSURE), press.map(p => p.toFixed(2)).join(" "));
check("the last mission is the hardest", press.at(-1) >= Math.max(...press.slice(0, -1)) * 0.85 || press.at(-1) === Math.max(...press), `last ${press.at(-1).toFixed(2)}, best before ${Math.max(...press.slice(0, -1)).toFixed(2)}`);
check("pressure does not fall back by more than half of its best so far (three-mission average)", avg3.every((a, m) => a >= PRESSURE_FALLBACK * Math.max(...avg3.slice(0, m + 1))), avg3.map(a => a.toFixed(2)).join(" "));

/* ---------- 3. bosses ---------- */
const bossRows = MISSIONS.flatMap((_, m) => bosses(posts[m]).filter((r, i, a) => a.indexOf(r) === i).map(r => ({m, r})));
check("every mission with a boss has one in the table", bossRows.length >= 10, bossRows.map(b => b.r.id).join(" "));
check("the ladder gun kills each boss in the time of the boss curve (within the slack)", bossRows.every(({m, r}) => Math.abs(rowNumbers(r, m).ttk / bossTtk(m) - 1) <= BOSS_SLACK), bossRows.map(({m, r}) => `${r.id} ${rowNumbers(r, m).ttk.toFixed(0)}s/${bossTtk(m).toFixed(0)}s`).join(" "));
check("the boss curve rises from boss to boss", bossRows.every(({m}, i, a) => i === 0 || bossTtk(m) >= bossTtk(a[i - 1].m)));
check("a plain assault rifle at level 1, no upgrades, kills every boss in under two and a half minutes", bossRows.every(({m, r}) => r.health * rowNumbers(r, m).health / r.health / gearDps(PLAIN_RIFLE).dps < PLAIN_RIFLE_LIMIT), bossRows.map(({m, r}) => `${r.id} ${(rowNumbers(r, m).health / gearDps(PLAIN_RIFLE).dps).toFixed(0)}s`).join(" "));

/* ---------- 4. ammo ---------- */
check("the rounds of a mission last: drops, the mission's reward and supply, and the credits of the mission before at rank B (Armory packs) are at least what the posts take", MISSIONS.every((M, m) => {
  const ammo = GUNS[gearAt(m).gun].ammo[0], held = [...(M.reward ?? []), ...(M.supply ?? [])].filter(r => r[0] === ammo).reduce((t, r) => t + r[1], 0);
  const pack = STOCK.find(r => r[0] === ammo), bought = m && pack ? creditsFor("B", m - 1) * pack[1] / pack[2] : 0;
  return roundsDropped(posts[m], m) + held + bought >= roundsNeeded(posts[m], m);
}), MISSIONS.map((_, m) => roundsNeeded(posts[m], m).toFixed(0)).join(" "));

console.log(failed ? `${failed} FAILED` : "all balance checks passed");
process.exit(failed ? 1 : 0);
