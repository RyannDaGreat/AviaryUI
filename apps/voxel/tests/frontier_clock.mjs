// The clock face of the Frontier time control (calendar.js hourText): sunrise 06:00, noon 12:00, sunset 18:00, midnight 00:00.
// Run: node tests/frontier_clock.mjs     Exit code 1 on a failure.
import {hourText} from "../src/game/frontier/world/calendar.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
for (const [t, want] of [[0, "06:00"], [0.25, "12:00"], [0.5, "18:00"], [0.75, "00:00"], [0.8, "01:12"], [0.999, "05:58"]]) check(hourText(t) === want, `time of day ${t} reads ${hourText(t)} (want ${want})`);
console.log(failed ? `${failed} failed` : "frontier clock: ok");
process.exit(failed ? 1 : 0);
