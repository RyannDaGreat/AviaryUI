// The funfair demos (funfair/demos.js): each site is flat dry ground where a funfair fits, and the ground level written there is the plan's.
// Run: node tests/funfair_demos.mjs     Exit code 1 when a check fails (the message prints the numbers to put in FAIR_SITES).
import {forcedPlan} from "../src/game/structures/kinds.js";
import {terrainFor} from "../src/game/places.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {parkLevel} from "../src/game/themepark/plan.js";
import {FAIR_SITES, FUNFAIR_DEMOS} from "../src/game/funfair/demos.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const gen = terrainFor(UNIVERSE_SEED);
for (const [theme, {x, z, L}] of Object.entries(FAIR_SITES)) {
  const plan = forcedPlan(gen, {kind: "funfair", x, z, theme});
  check(`${theme}: the plan is a funfair of that theme`, plan?.kind === "funfair" && plan.park.theme === theme);
  check(`${theme}: the ground level is ${plan.park.L}`, plan.park.L === L, `want L: ${plan.park.L}`);
  check(`${theme}: flat dry land (parkLevel)`, parkLevel(gen, x, z) !== null);
}
check("a demo for each theme", FUNFAIR_DEMOS.length === Object.keys(FAIR_SITES).length);
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
