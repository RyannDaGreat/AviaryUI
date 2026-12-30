// A retired person's card names the trade they left (peoplecard.js formerTrade, personCard): from the sim's own job_change log, nothing guessed.
// Run: node tests/frontier_retired.mjs     Exit code 1 on a failure.
import {formerTrade, personCard} from "../src/game/frontier/world/peoplecard.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const log = [{kind: "job_change", actors: [4], data: {from: "idle", to: "smith"}}, {kind: "job_change", actors: [5], data: {from: "farmer", to: "idle"}}, {kind: "job_change", actors: [4], data: {from: "smith", to: "idle"}}];
check(formerTrade(log, 4) === "smith", "the last change of a retired smith names the smith's trade");
check(formerTrade(log, 9) === null, "no job change in the log: no trade named");
check(formerTrade([...log, {kind: "job_change", actors: [4], data: {from: "idle", to: "baker"}}], 4) === null, "back at work: not retired");
const town = {name: "Coldfield", stock: {}, price: {}};
check(personCard({id: 4, name: "Old Fry", job: "idle", age: 80}, town, "rests", null, null, "smith").who === "Old Fry, 80, retired smith of Coldfield", "the card says retired smith");
check(personCard({id: 4, name: "Old Fry", job: "idle", age: 80}, town, "rests", null).who === "Old Fry, 80, retired of Coldfield", "no trade known: plain retired");
console.log(failed ? `${failed} failed` : "frontier retired: ok");
process.exit(failed ? 1 : 0);
