// The match harness (src/game/frontier/match/): the pure parts and a short headless run of a real town with real bodies.
// Run: node tests/frontier_match.mjs      Exit code 1 on a failure.
import {nearRadius, isNear} from "../src/game/frontier/match/near.js";
import {classOf, shareOf, sumTallies, emptyTally} from "../src/game/frontier/match/timeshares.js";
import {simUnits, bump} from "../src/game/frontier/match/counters.js";
import {diffPercent, outputRow, timeRow} from "../src/game/frontier/match/table.js";
import {eventKey, emptyWalk, tallyWalk} from "../src/game/frontier/match/embody.js";
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {workSecondsOf, workRow, outcomeWorkPerWorkerDay} from "../src/game/frontier/match/worktime.js";
import {WALK_SPEED as ONE_SPEED, WALK_ARMS, speedOfArm, PATH_SPEED, SPEED_CEILING} from "../src/game/frontier/world/walkspeed.js";
import {isPathKey} from "../src/game/pathblocks.js";
import {WALK_SPEED as LIFE_SPEED} from "../src/game/frontier/world/life.js";
import {ROUND_WALK_SPEED} from "../src/game/frontier/world/rounds.js";
import {WALK_SPEED as HEAD_SPEED} from "../src/game/frontier/match/headtown.js";
import {PLAYER, PATH_BONUS} from "../src/game/player.js";
import {RUN_MAX, atLadder} from "../src/game/frontier/world/bodies.js";
import {kindOf, ownerOf} from "../src/game/frontier/match/reach.js";
import {measureTown} from "../src/game/frontier/match/measure.js"; // imported so that a stray brace in measure.js breaks this test, not only the longer ones

let failed = 0;
if (typeof measureTown !== "function") { console.log("FAIL measureTown is not exported"); process.exit(1); }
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
check(kindOf("is asleep", false) === "bed" && kindOf("rests by the tool rack", true) === "work" && kindOf("is walking", false) === null && ownerOf("work", "smith", true, true) === "workshop layout (spot inside a block)" && ownerOf("bed", "farmer", false, false) === "house (cannot leave the room)", "reach.js: the kind of a place and the owner of a failure");
check(workSecondsOf([0, 1, 2, 3]) === 3 && workSecondsOf([0, 1, 100, 101.5]) === 2.5 && workSecondsOf([5]) === 0 && workSecondsOf([]) === 0, "worktime.js: seconds of work are the spans of runs of events");
check(workRow([{job: "smith", work: {events: 4, atStand: 2, standTimes: [10, 11]}}], "smith", 1).rigSecondsPerWorkerDay === 1 && outcomeWorkPerWorkerDay([{id: 1, seconds: {work: 600}}], {1: "woodcutter"}, "woodcutter", 2, 1) === 300 && outcomeWorkPerWorkerDay([], {}, "woodcutter", 2, 1) === null, "worktime.js: rows by source");
check(eventKey({type: "hit", step: {tool: "axe"}}, {objects: {}}) === "hit:axe" && eventKey({type: "open", step: {id: "l1"}}, {objects: {l1: {thing: "log"}}}) === "open:log", "rig events are counted by what and with what");
{ // a jump is a move over what bodies.js lets a body move (RUN_MAX x the path speed): a run over a made path is not one
  const walked = metres => { const w = emptyWalk(); tallyWalk(w, [0, 0], [0, 0], false, true, metres, 1, 1.7, RUN_MAX * 2); return w; };
  check(walked(6).jumps === 0 && walked(6).running === 1 && walked(RUN_MAX * 2 + 1).jumps === 1, "tallyWalk: 6 blocks in a second over a path is a run, more than RUN_MAX x path speed is a jump");
}
check(atLadder({x: 10.4, z: 20.5}, {x: 10.4, z: 20.5}) && !atLadder({x: 60.4, z: 20.5}, {x: 10.4, z: 20.5}), "atLadder: a body takes hold of the ladder only where it stands (the miner at 50 blocks was set on the rung: a jump)");
check(LIFE_SPEED === ONE_SPEED && ROUND_WALK_SPEED === ONE_SPEED && HEAD_SPEED === ONE_SPEED, "walkspeed.js: life.js, rounds.js and headtown.js read the one walking speed");
check(speedOfArm("sneak") === PLAYER.sneak && speedOfArm("walk") === PLAYER.walk && Object.keys(WALK_ARMS).length === 2 && (process.env.FRONTIER_WALK !== undefined || ONE_SPEED === PLAYER.walk), "walkspeed.js: the arms are the player's sneak and walk speeds; the default arm is 1.7");
check(isPathKey("path") && isPathKey("path_sand") && !isPathKey("pathfinder") && !isPathKey(undefined), "pathblocks.js: a path key is path or path_...");
check((process.env.FRONTIER_WALK ?? "walk") === "walk" ? PATH_SPEED === PATH_BONUS && SPEED_CEILING === PLAYER.sprint : PATH_SPEED === 2 && SPEED_CEILING === Infinity, "walkspeed.js: the walk arm uses the player's path rule and ceiling, the sneak arm keeps the 2x path");
check((() => { try { speedOfArm("run"); return false; } catch (err) { return /unknown walk arm/.test(err.message); } })(), "walkspeed.js: a name that is not an arm throws");

{ // a real town, headless, two game hours: the bodies move on real blocks and the day's shares add up
  const head = makeHeadTown({simId: "v7", townId: 0});
  head.rt.clock = 1;
  const records = runDays(head, 0.1), all = [...records.values()], total = all.reduce((s, r) => s + r.seconds, 0), counted = all.reduce((s, r) => s + Object.values(r.body).reduce((a, b) => a + b, 0), 0);
  check(all.length === head.entries.length && Math.abs(total - counted) < 1e-6, `headless Ashglade: ${all.length} villagers, every second of every body is counted once`);
  check(all.some(r => r.walked > 10), "headless Ashglade: bodies walked on the blocks");
  check(all.every(r => r.work.atStand <= r.work.events && r.work.standTimes.length === r.work.atStand), "headless Ashglade: every record counts its rig events and the ones with the body at the stand");
}

if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all ok");
