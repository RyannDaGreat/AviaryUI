// The "most dramatic first" order of the notable lives (storyview.js DRAMA_WEIGHT, sortLives): a death in a disaster outranks a calm life with more events; old age adds none.
// Run: node tests/frontier_drama.mjs     Exit code 1 on a failure.
import {scoreLives, sortLives, dramaWhy, isNotable} from "../src/game/frontier/world/storyview.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const roster = {1: {name: "Calm One", alive: true}, 2: {name: "Storm Two", alive: false}, 3: {name: "Third", alive: true}}, snap = {day: 400, daysPerYear: 12, towns: [{id: 0, name: "T"}]};
const ev = (kind, day, actors, data = {}) => ({kind, day, town: 0, actors, data, text: kind});
const events = [
  ev("married", 1, [1, 3]), ev("job_change", 2, [1], {to: "smith"}), ev("job_change", 3, [1], {to: "baker"}), ev("job_change", 4, [1], {to: "miller"}), ev("job_change", 5, [1], {to: "farmer"}), ev("job_change", 6, [1], {to: "fisher"}), // many calm events
  ev("raid", 10, [2]), ev("bandit_joined", 11, [2]), ev("trader_broke", 12, [2]), ev("died", 13, [2], {cause: "tornado"}),
  ev("died", 14, [3], {cause: "old age"}),
];
const lives = scoreLives(events, roster, snap);
const byId = Object.fromEntries(lives.map(l => [l.id, l]));
check(byId[2].drama >= 10 && byId[1].drama <= 3, `a raid, an outlaw's turn, a broken trade and a death in a tornado are drama (${byId[2]?.drama}); a calm life (a wedding, a spouse lost) far less (${byId[1]?.drama})`);
check(sortLives(lives, "drama")[0].id === 2, "drama order: the stormy life first");
check(sortLives(lives, "events")[0].id === scoreLives(events, roster, snap)[0].id, "events order: the scoreLives order kept");
check(!byId[3] || byId[3].drama < 3, "a death of old age adds no drama");
check(dramaWhy({raid: 2, fire_fought: 1, kin_lost: 3}) === "2 raids, a fire fought, 3 kin lost", "the why of a life in words");
check(byId[2].dramaWhy.includes("a raid") && byId[2].dramaWhy.includes("joined the bandits"), `the stormy life says why (${byId[2].dramaWhy})`);
check(isNotable(byId[2]) && !isNotable(byId[1]), "notable: the stormy life yes, the calm one no");
check(isNotable({score: 90, drama: 0}) && !isNotable({score: 74, drama: 9}), "notable: a very full life yes; just under both lines no");
console.log(failed ? `${failed} failed` : "frontier drama: ok");
process.exit(failed ? 1 : 0);
