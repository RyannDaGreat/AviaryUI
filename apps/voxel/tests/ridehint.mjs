// The ride HUD's key hint (src/ui/ridehint.js): the end station of a coaster does not say the train leaves on its own.
// Run: node tests/ridehint.mjs     Exit code 1 on a failure.
import {rideHint} from "../src/ui/ridehint.js";

let failed = 0;
const eq = (a, b, label) => { if (a !== b) { failed++; console.log("FAIL", label, JSON.stringify(a), "!=", JSON.stringify(b)); } else console.log("ok  ", label); };
eq(rideHint({coaster: true, held: true, end: false}), "The train leaves on its own, Shift out", "first station: the train leaves on its own");
eq(rideHint({coaster: true, held: true, end: true}), "End of the ride, Shift out", "end station: the ride is over");
eq(rideHint({coaster: true, held: false, end: false}), "Hold on, Shift out", "moving");
eq(rideHint({coaster: false, held: true, end: false}), "W push, S brake, A D branch, Shift out", "an ordinary cart is steered");
console.log(failed ? `${failed} failed` : "ride hint: ok");
process.exit(failed ? 1 : 0);
