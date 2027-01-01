// A changing line is held for a minimum time (texthold.js). Run: node tests/frontier_texthold.mjs   Exit code 1 on a failure.
import {holdText, HOLD_MS} from "../src/game/frontier/world/texthold.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const a = holdText(null, 7, "is walking", 0);
check(a.shown === "is walking" && a.since === 0, "the first reading is shown");
check(holdText(a, 7, "works", HOLD_MS - 1).shown === "is walking", "a new line inside the hold time waits");
check(holdText(a, 7, "works", HOLD_MS).shown === "works", "after the hold time the new line goes up");
check(holdText(a, 8, "sleeps", 10).shown === "sleeps", "another villager shows at once");
const flick = [["works", 1000], ["is walking", 2000], ["works", 3000], ["is walking", 3900]].reduce((s, [t, at]) => holdText(s, 7, t, at), a);
check(flick.shown === "is walking" && flick.since === 0, "a flicker inside the hold time never reaches the screen");
check(holdText(a, 7, "is walking", 1).since === 0, "the same line keeps its start time");
console.log(failed ? `${failed} failed` : "frontier texthold: ok");
if (failed) process.exit(1);
