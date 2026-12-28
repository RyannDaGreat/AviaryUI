// The boss bar (enemies/bossbar.js): the doctest examples of its pure functions, the audit of every boss kind (name, icon, phase marks taken from the constants
// the fights use), stacking, fading, the title card once per encounter, and the creature pass that feeds the bar (`enemyFrame`). No browser.
// Usage: node apps/voxel/tests/bossbar295.mjs   (exit code 1 when a check fails)
import fs from "node:fs";
import "../src/game/items.js";
import {ENEMIES, enemyFrame} from "../src/game/enemies/index.js";
import {PHASE_AT, phaseFor} from "../src/game/enemies/bosses.js";
import {ENRAGE} from "../src/game/front/colossus.js";
import {BOSS_CATCH_BELOW} from "../src/game/bestiary/schema.js";
import {BossBars, BOSS_BAR_RANGE, CARD_TIME, FADE_OUT, DOWN_HOLD, CUES, phaseOf, maxHealthOf, catchShare, sight, stepBars, viewOf} from "../src/game/enemies/bossbar.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- the doctest examples ---------- */
check("phaseOf 1", phaseOf(1, [0.6, 0.25]) === 1);
check("phaseOf 2", phaseOf(0.5, [0.6, 0.25]) === 2);
check("phaseOf at the mark counts as past it", phaseOf(0.25, [0.6, 0.25]) === 3);
check("phaseOf no marks", phaseOf(0.1, []) === 1);
check("phaseOf agrees with bosses.js phaseFor over a sweep", Array.from({length: 101}, (_, i) => i / 100).every(f => phaseOf(f, PHASE_AT) === phaseFor(f)));
check("maxHealthOf power", maxHealthOf({def: {health: 420}, bst: {power: 1.5}}) === 630);
check("maxHealthOf tier", maxHealthOf({def: {health: 300}, maxHp: 450}) === 450);
check("maxHealthOf plain", maxHealthOf({def: {health: 300}}) === 300);
check("catchShare boss", catchShare({boss: true, health: 300}, 300) === BOSS_CATCH_BELOW);
check("catchShare scaled boss", Math.abs(catchShare({boss: true, health: 300}, 600) - 0.1) < 1e-9);
check("catchShare non boss", catchShare({health: 300}, 300) === null);
check("sight catch window", sight(7, {def: {name: "Hollow King", boss: true, health: 360, phaseMarks: [0.6, 0.25]}, health: 180}, true).catchAt === 0.2);

const S = (id, health, o = {}) => ({id, name: "A" + id, icon: "mdi:skull", health, max: 100, marks: [0.6, 0.25], catchAt: 0.2, fresh: false, ...o});
const first = stepBars([], [S(1, 100, {fresh: true})], 0.1);
check("a first sight with a fresh encounter plays the card cue and sets a card", same(first.cues, ["card"]) && first.entries[0].cardT === CARD_TIME);
check("a first sight when the card was shown plays nothing", stepBars([], [S(1, 100)], 0.1).cues.length === 0);
const a1 = stepBars([], [S(1, 100)], 0.1).entries;
check("a phase change plays the phase cue once", same(stepBars(a1, [S(1, 50)], 0.1).cues, ["phase"]) && stepBars(stepBars(a1, [S(1, 50)], 0.1).entries, [S(1, 50)], 0.1).cues.length === 0);
check("a hit that stays in the phase plays no cue", stepBars(a1, [S(1, 80)], 0.1).cues.length === 0);
check("the phase number follows the health", stepBars(a1, [S(1, 20)], 0.1).entries[0].phase === 3);
check("joining mid-fight in phase 3 plays no phase cue", stepBars([], [S(1, 10)], 0.1).cues.length === 0 && stepBars([], [S(1, 10)], 0.1).entries[0].phase === 3);
check("healing back lowers the phase without a cue", (() => { const low = stepBars(a1, [S(1, 20)], 0.1).entries; const r = stepBars(low, [S(1, 90)], 0.1); return r.entries[0].phase === 1 && r.cues.length === 0; })());

/* ---------- hits: pulse, trail, number ---------- */
const hitStep = stepBars(a1, [S(1, 70)], 0.1).entries[0];
check("a hit pulses, counts, and shows the damage", hitStep.hitT > 0 && hitStep.hitSeq === 1 && Math.abs(hitStep.dmg - 30) < 1e-6);
check("the trail stays up then melts down to the fill", (() => {
  let e = hitStep; const g0 = e.ghost;
  for (let i = 0; i < 4; i++) e = stepBars([e], [S(1, 70)], 0.1).entries[0]; // 0.4 s: still waiting
  const waiting = e.ghost === g0;
  for (let i = 0; i < 40; i++) e = stepBars([e], [S(1, 70)], 0.1).entries[0];
  return waiting && Math.abs(e.ghost - 0.7) < 1e-9;
})());
check("two quick hits add up in one number", (() => { let e = stepBars([hitStep], [S(1, 60)], 0.1).entries[0]; return Math.abs(e.dmg - 40) < 1e-6; })());
check("the number is off unless the setting is on", viewOf(hitStep, 0, false).number === "" && viewOf(hitStep, 0, true).number === "30");

/* ---------- the view: pips, marks, catch zone, stacking ---------- */
const v0 = viewOf(stepBars(a1, [S(1, 50)], 0.1).entries[0], 0, false);
check("pips: passed, now, to come", same(v0.pips, ["done", "now", "next"]), JSON.stringify(v0.pips));
check("marks and catch zone ride along", same(v0.marks, [0.6, 0.25]) && v0.catchAt === 0.2);
check("a phase flash flags the view", viewOf(stepBars(a1, [S(1, 50)], 0.1).entries[0], 0, false).flash);
const two = stepBars([], [S(1, 90), S(2, 40)], 0.1).entries;
const views = two.map((e, i) => viewOf(e, i, false));
check("stacking: slot 0 is full size, the next one is compact", !views[0].compact && views[1].compact && views[1].slot === 1);
const later = stepBars(two, [S(2, 40), S(1, 90), S(3, 100)], 0.1).entries;
check("stack order is the order of arrival, not of the list given", same(later.map(e => e.id), [1, 2, 3]));
const fading = stepBars(two, [S(2, 40)], 0.1).entries;
check("a bar out of range stays and fades", fading.length === 2 && fading[0].gone > 0 && viewOf(fading[0], 0, false).alpha < 1.0001);
let t = fading; for (let i = 0; i < Math.ceil(FADE_OUT / 0.1) + 2; i++) t = stepBars(t, [S(2, 40)], 0.1).entries;
check("a faded bar is dropped, the other stays", same(t.map(e => e.id), [2]));
const back = stepBars(fading, [S(1, 90), S(2, 40)], 0.1).entries;
check("a boss back in range before it faded keeps its bar and its place, with no new card", back[0].id === 1 && back[0].gone === null && back[0].cardT === 0);
const downed = stepBars(two, [{id: 1, absent: true, down: true}, S(2, 40)], 0.1).entries[0];
check("a dead boss shows down, empty", downed.down && downed.fill === 0 && viewOf(downed, 0, false).down);
let d = [downed]; for (let i = 0; i < Math.ceil(DOWN_HOLD / 0.1) + 2; i++) d = stepBars(d, [{id: 1, absent: true, down: true}], 0.1).entries;
check("a down bar goes after DOWN_HOLD", d.length === 0);
check("a boss without phases has no pips", viewOf(stepBars([], [S(1, 50, {marks: []})], 0.1).entries[0], 0, false).pips.length === 1);

/* ---------- the tracker: no cost when idle, card once per encounter ---------- */
const mob = (health = 100, def = {name: "Test Boss", boss: true, health: 100, phaseMarks: [0.5]}) => ({def, health, state: "idle", body: {x: 0, z: 0}});
{
  const bars = new BossBars();
  const idle = bars.update([], 0.1);
  check("idle: nothing to do, nothing allocated", idle.length === 0 && bars.view(false) === null && bars.update([], 0.1) === idle);
  const m = mob();
  check("the first update plays the card", same(bars.update([m], 0.1), ["card"]));
  check("the HUD view has the boss", bars.view(false).length === 1 && bars.view(false)[0].name === "Test Boss");
  for (let i = 0; i < 30; i++) bars.update([], 0.1);
  check("it fades away", bars.view(false) === null);
  check("coming back at full health starts a new encounter: a new card", same(bars.update([m], 0.1), ["card"]));
  for (let i = 0; i < 30; i++) bars.update([], 0.1);
  m.health = 40; bars.update([m], 0.1); for (let i = 0; i < 30; i++) bars.update([], 0.1);
  check("coming back hurt is the same encounter: no card", bars.update([m], 0.1).length === 0);
  const dead = mob(1); bars.update([dead], 0.1); dead.health = 0;
  bars.update([], 0.1);
  check("a boss that dies while engaged shows down", bars.view(false).some(v => v.down));
}

/* ---------- every boss kind: the audit ---------- */
const kinds = Object.entries(ENEMIES).filter(([, k]) => k.def.boss || k.def.phaseMarks);
console.log("\nkind                 name                          marks              catch   icon                   engage");
for (const [id, k] of kinds) console.log(id.padEnd(20), k.def.name.padEnd(29), JSON.stringify(k.def.phaseMarks ?? []).padEnd(18), String(catchShare(k.def, k.def.health) ?? "-").padEnd(7), String(k.def.icon).padEnd(22), k.def.engage ?? BOSS_BAR_RANGE);
console.log("");
check("there are bosses to audit (16 flagged plus the Iron Colossus)", kinds.length >= 17, kinds.length);
for (const [id, k] of kinds) {
  const {name, phaseMarks: marks, icon} = k.def;
  check(`${id}: has a display name, not an internal id`, typeof name === "string" && /^[A-Z]/.test(name) && !name.includes("_") && name !== id, name);
  check(`${id}: has phase marks, descending shares inside (0, 1)`, Array.isArray(marks) && marks.length > 0 && marks.every((x, i) => x > 0 && x < 1 && (i === 0 || marks[i - 1] > x)), JSON.stringify(marks));
  check(`${id}: has an mdi icon`, /^mdi:[a-z-]+$/.test(icon ?? ""), icon);
}
check("the shared boss constants are the marks (no copied numbers): Vesper, Mycora, Geode Heart, Hollow King, delve bosses use PHASE_AT", ["vesper", "mycora", "geodeheart", "hollow_king", "moss_colossus", "culvert_behemoth"].every(id => ENEMIES[id]?.def.phaseMarks === PHASE_AT));
check("the Cinder Dragon marks are its 2/3 and 1/3", same(ENEMIES.cinder_dragon.def.phaseMarks, [2 / 3, 1 / 3]) && ENEMIES.cinder_dragon.def.engage === 40);
check("the Colossus mark is its enrage share", same(ENEMIES.fr_colossus.def.phaseMarks, [ENRAGE.below]));
check("bosses are catchable below BOSS_CATCH_BELOW, the Colossus is not", kinds.every(([, k]) => (catchShare(k.def, k.def.health) !== null) === !!k.def.boss));

/* ---------- enemyFrame: which creatures are engaged ---------- */
{
  const at = (kind, x, state = "idle") => ({kind, def: ENEMIES[kind].def, health: ENEMIES[kind].def.health, state, body: {x, z: 0}});
  const zombie = {kind: "zombie", def: {name: "Zombie", health: 20}, health: 20, state: "idle", body: {x: 1, z: 0}};
  const mobs = {list: [zombie, at("hollow_king", 10), at("vesper", 10, "dormant"), at("cinder_dragon", 45), at("necromancer", 60), at("vampire_lord", 30)]};
  enemyFrame(mobs, {player: {x: 0, z: 0}});
  const names = mobs.bossList.map(m => m.kind);
  check("enemyFrame: awake bosses in range only (no zombie, no sleeper, dragon beyond its wake range, necromancer beyond 48)", same(names, ["hollow_king", "vampire_lord"]), JSON.stringify(names));
  check("enemyFrame: mobs.boss is the nearest real boss (the music reads it)", mobs.boss.name === "Hollow King" && mobs.boss.max === ENEMIES.hollow_king.def.health);
  const list = mobs.bossList; enemyFrame({list: [zombie]}, {player: {x: 0, z: 0}});
  const quiet = {list: [zombie]}; enemyFrame(quiet, {player: {x: 0, z: 0}});
  check("enemyFrame: with no boss the list is empty and mobs.boss is null", quiet.bossList.length === 0 && quiet.boss === null);
  const again = {list: [at("cinder_dragon", 39)], bossList: list}; enemyFrame(again, {player: {x: 0, z: 0}});
  check("enemyFrame reuses its list and a dragon engages at 39 blocks", again.bossList === list && list.length === 1);
}
const soundSources = ["enemies/sounds.js", "dungeons/sounds.js"].map(f => fs.readFileSync(new URL(`../src/game/${f}`, import.meta.url), "utf8")).join("\n");
check("the cues name sounds that are registered", Object.values(CUES).every(name => soundSources.includes(`sfx("${name}"`)), JSON.stringify(CUES));

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
