// Frontier look: the Frontier's sky follows the clock (dark at night, not the daytime colours all night). No browser.
// Run: node tests/frontier_look1.mjs     Exit code 1 when a check fails.
import {ageSky} from "../src/game/ages/sky.js";
import {skyState} from "../src/game/render.js";
import {FRONTIER_AGE} from "../src/game/frontier/world/age.js";
import {FRONTIER_DEMOS} from "../src/game/frontier/world/demos.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

const NOON = 0.25, MIDNIGHT = 0.75, look = FRONTIER_AGE.look;
const luma = v => 0.2126 * v.x + 0.7152 * v.y + 0.0722 * v.z;
const noon = ageSky(look, NOON), midnight = ageSky(look, MIDNIGHT), plainMidnight = skyState(MIDNIGHT);

check("the Frontier's look runs a day cycle", look.dayCycle === true);
check("midnight sky ambient is the ordinary night's, not the daytime colours", midnight.skyAmb.distanceTo(plainMidnight.skyAmb) < 1e-9, midnight.skyAmb.toArray().map(v => +v.toFixed(3)).join(","));
check("midnight zenith is the ordinary night's", midnight.zenith.distanceTo(plainMidnight.zenith) < 1e-9);
check("noon still takes the Age's colours (pulled away from the plain sky)", noon.zenith.distanceTo(skyState(NOON).zenith) > 0.05);
check("midnight is darker than noon by at least 2 times in sky ambient", luma(midnight.skyAmb) * 2 < luma(noon.skyAmb), `${luma(midnight.skyAmb).toFixed(3)} vs ${luma(noon.skyAmb).toFixed(3)}`);
const fixedLook = {...look, dayCycle: undefined};
check("an Age without a day cycle keeps its old look at night", ageSky(fixedLook, MIDNIGHT).skyAmb.distanceTo(plainMidnight.skyAmb) > 0.1);

for (const demo of FRONTIER_DEMOS) { const spec = demo.spec; // flat and varied land: one shared spec
check(`${demo.id} starts with an empty hand (the hand slot is the first slot after the kit)`, spec.select === spec.give.length && spec.give.length < 9, `slot ${spec.select}`); }

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all checks passed");
