// Which resident the crosshair means (aim.js nearestToAim). Run: node tests/frontier_aim.mjs   Exit code 1 on a failure.
import {nearestToAim, AIM_TOLERANCE} from "../src/game/frontier/world/aim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const eye = [0, 0, 0], ahead = [0, 0, 1];
check(nearestToAim(eye, ahead, [[1, 0, 10], [0, 0.1, 10], [0, 0, -5]], AIM_TOLERANCE) === 1, "the nearest to the line within the tolerance wins; one behind is never it");
check(nearestToAim(eye, ahead, [[5, 0, 10]], AIM_TOLERANCE) === -1, "nobody near the line: nobody");
check(nearestToAim(eye, ahead, [], AIM_TOLERANCE) === -1, "no residents: nobody");
check(nearestToAim(eye, ahead, [[0.5, 0, 20]], AIM_TOLERANCE) === 0, "a resident 25 blocks away, half a block off the line, is meant (0.025 rad)");
check(nearestToAim(eye, ahead, [[0.5, 0, 10]], AIM_TOLERANCE) === -1, "half a block off at 10 blocks is a different person (0.05 rad)");
console.log(failed ? `${failed} failed` : "frontier aim: ok");
process.exit(failed ? 1 : 0);
