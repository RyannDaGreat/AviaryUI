// The match harness (src/game/frontier/match/): the pure parts and a short headless run of a real town with real bodies.
// Run: node tests/frontier_match.mjs      Exit code 1 on a failure.
import {nearRadius, isNear} from "../src/game/frontier/match/near.js";
import {classOf, shareOf, sumTallies, emptyTally} from "../src/game/frontier/match/timeshares.js";
import {simUnits, bump} from "../src/game/frontier/match/counters.js";
import {diffPercent, outputRow, timeRow} from "../src/game/frontier/match/table.js";
import {eventKey} from "../src/game/frontier/match/embody.js";
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

check(nearRadius(7) === 112 && nearRadius(4) === 64, "near radius is the render distance: 7 columns = 112 blocks, phone 4 = 64");
check(isNear(100, 7, false) && !isNear(105, 7, false) && isNear(105, 7, true) && !isNear(113, 7, true), "near has hysteresis: become near inside 0.9 of the radius, stay near until the whole radius");
check(classOf({doing: "works"}, false) === "working" && classOf({doing: "works"}, true) === "walking" && classOf({doing: "is asleep"}, false) === "asleep" && classOf({doing: "x", hidden: true}, false) === "indoors" && classOf({doing: "is eating at home"}, false) === "eating", "a second is classed by what the body did");
check(shareOf({...emptyTally(), walking: 1, working: 3}).working === 0.75 && sumTallies([{...emptyTally(), walking: 2}, {...emptyTally(), walking: 1}]).walking === 3, "shares and sums of tallies");
check(simUnits("woodcutter", {blows: 8}) === 6 && simUnits("miner", {blows: 3}) === 1 && simUnits("smith", {pieces: 4}) === 4 && simUnits("fisher", {fish: 5}) === 5 && simUnits("farmer", {sheaves: 9}) === null, "embodied counts become sim units by the world's own unit rules (farmers have none)");
check(diffPercent(2, 8) === -75 && diffPercent(1, 0) === null, "difference in percent of the sim's number; none when the sim says 0");
{ const t = {}; bump(t, "smith", "pieces"); bump(t, "smith", "pieces", 2); check(t.smith.pieces === 3, "counters add up"); }
check(outputRow("smith", 2, 10, 6, {pieces: 2}).diff === -66.67, "an output row compares per day");
check(timeRow([{body: {...emptyTally(), walking: 1, working: 1}, plan: {...emptyTally(), working: 2}}]).body.walking === 50, "time row in percent");
check(eventKey({type: "hit", step: {tool: "axe"}}, {objects: {}}) === "hit:axe" && eventKey({type: "open", step: {id: "l1"}}, {objects: {l1: {thing: "log"}}}) === "open:log", "rig events are counted by what and with what");

{ // a real town, headless, two game hours: the bodies move on real blocks and the day's shares add up
  const head = makeHeadTown({simId: "v7", townId: 0});
  head.rt.clock = 1;
  const records = runDays(head, 0.1), all = [...records.values()], total = all.reduce((s, r) => s + r.seconds, 0), counted = all.reduce((s, r) => s + Object.values(r.body).reduce((a, b) => a + b, 0), 0);
  check(all.length === head.entries.length && Math.abs(total - counted) < 1e-6, `headless Ashglade: ${all.length} villagers, every second of every body is counted once`);
  check(all.some(r => r.walked > 10), "headless Ashglade: bodies walked on the blocks");
}

if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all ok");
