// Light a job has not lit yet is UNKNOWN to a villager, not dark (main's ruling 12-30, not approved by the owner; src/game/frontier/world/lightread.js): no "dark" interrupt, no "cannot see" in the card or the log, no new light-gated act,
// and the body-seconds spent in unknown are counted (bodies.unknownSeconds). The town part leaves half of the columns unlit on purpose (reallight.js `world.lightHold`) and runs the day.
// Run: node tests/frontier_light_unknown.mjs [--days 3] [--town 4]   (QUICK=1 skips the town runs)
import {readLight, levelAt} from "../src/game/frontier/world/lightread.js";
import {canSee} from "../src/game/frontier/world/sight.js";
import {lightOf} from "../src/game/frontier/world/huntwork.js";

const argOf = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : Number(process.argv[i + 1]); };
const DAYS = argOf("days", 3), TOWN = argOf("town", 4), SIM = "v8";
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

// pure readers
const lit = {getLight: () => ({sky: 15, block: 9}), isLit: () => true}, unlit = {getLight: () => ({sky: 0, block: 0}), isLit: () => false}, plain = {getLight: () => ({sky: 15, block: 0})};
check(readLight(lit, 0, 41, 0).block === 9 && readLight(unlit, 0, 41, 0) === null && readLight(plain, 0, 41, 0).sky === 15, "readLight: lit -> the light, unlit -> null, a world with no isLit -> the light");
check(levelAt(lit, 0.15, 0, 41, 0) === 9 && levelAt(plain, 0.15, 0, 41, 0) === 2.25 && levelAt(unlit, 1, 0, 41, 0) === null, "levelAt: block light 9 beats the moon's 2.25; unlit -> null");
check(lightOf({world: unlit, mobs: {skyScale: 1}})(0, 41, 0) === null && lightOf({world: lit, mobs: {skyScale: 1}})(0, 41, 0) === 1, "lightOf (hunters' sight): unknown -> null");
const open = () => false; // opaqueAt: nothing in the way
check(canSee({x: 0, y: 41, z: 0}, [3, 41, 0], () => null, open) === false && canSee({x: 0, y: 41, z: 0}, [3, 41, 0], () => 1, open) === true, "canSee: a null reading is not seen (and not an error); a lit cell is");

if (process.env.QUICK) { console.log(failed ? `${failed} FAILED` : "quick part ok (the town runs are skipped)"); process.exit(failed ? 1 : 0); }

// a town, the day run with the light held back for half of the columns
const {makeHeadTown} = await import("../src/game/frontier/match/headtown.js");
const {runDays} = await import("../src/game/frontier/match/embody.js");
const HELD_PARITY = 0; // a column (cx, cz) is unlit while (cx + cz) is even: a chessboard, half of the world
const heldOn = (cx, sy, cz) => ((cx + cz) & 1) === HELD_PARITY;
const darkLine = /cannot see to work/;

/** Command (runs a town for DAYS days). One run of the emergent day with `hold` as the held-back rule and `oldReading` true to hide isLit (the page before lightread.js: the unlit rule answers). */
function run({hold, oldReading}) {
  globalThis.__frontierDayRule = "light";
  const head = makeHeadTown({simId: SIM, townId: TOWN, work: true});
  head.world.lightHold = hold;
  if (oldReading) head.world.isLit = undefined;
  head.av.emergent.enable(true, ["woodcutter", "miner", "smith"]);
  head.rt.clock = 1;
  runDays(head, DAYS, {dayCycle: true});
  const dark = head.rt.events.filter(e => darkLine.test(e.text ?? "")), unlitCells = dark.filter(e => e.at?.cell && hold?.(e.at.cell[0] >> 4, e.at.cell[1] >> 4, e.at.cell[2] >> 4));
  const interrupts = head.entries.filter(e => e.bd?.interrupt?.why === "dark").length;
  const seconds = head.av.emergent.outcomes.reduce((s, o) => s + o.seconds.work + o.seconds.wait, 0);
  return {head, dark: dark.length, darkAtUnlit: unlitCells.length, interrupts, unknown: head.av.bodies.unknownSeconds, seconds};
}

const none = run({hold: undefined, oldReading: false}), held = run({hold: heldOn, oldReading: false}), before = run({hold: heldOn, oldReading: true});
const show = (name, r) => console.log(`${name}: "cannot see" lines ${r.dark} (at unlit cells ${r.darkAtUnlit}), bodies with a dark interrupt at the end ${r.interrupts}, body-seconds in unknown ${r.unknown.toFixed(0)}, seconds at the post ${r.seconds.toFixed(0)}`);
show("all lit             ", none); show("half unlit, unknown ", held); show("half unlit, old rule ", before);
check(none.unknown === 0, "everything lit: no second is spent in unknown");
check(held.unknown > 0, `half the columns unlit: ${held.unknown.toFixed(0)} body-seconds in unknown`);
check(held.darkAtUnlit === 0, "no body says he cannot see to work at a cell nobody has lit");
check(before.unknown === 0, "the old reading never has an unknown (hidden isLit): the control run counts nothing");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
