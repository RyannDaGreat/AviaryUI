// Amateria demo test: starts the "ready to ride" demo as the Demos menu does (its spec, with the saved Age state), checks the machines are solved and the
// dials are on the true route, then touches the lamp and rides to the Far Light. Run through the browser slot like the other Age tests (tests/ages/harness.mjs).
import {runAgeTest} from "./ages/harness.mjs";
import {AMATERIA_DEMOS} from "../src/game/worlds/amateria/demos.js";
import {FAR_LIGHT, TOWER} from "../src/game/worlds/amateria/age.js";

const demo = AMATERIA_DEMOS.find(d => d.id === "amateria_ride");

await runAgeTest("amateria_demo", async ({page, shot, step}) => {
  await step("start the demo", spec => A.load(spec), demo.spec);
  const s = await step("state", () => { const r = A.runtime(); return {solved: r.state.solved, dialsOnRoute: r.state.dials.every((d, k) => d === r.route[k]), pos: A.pos()}; });
  if (!s.solved.every(Boolean) || !s.dialsOnRoute) throw new Error("the demo did not start solved with the dials on the true route");
  await shot("demo_start");
  await step("touch the lamp", (lamp) => A.useVia([[0.5, 0.5]], lamp, {label: "lamp"}), [2, TOWER.cupolaFloor + 1, -1]);
  await step("ride", () => A.until(() => !A.runtime().riding, 90));
  const end = await page.evaluate(() => A.pos());
  console.log("after the ride:", JSON.stringify(end));
  if (Math.hypot(end[0] - FAR_LIGHT.x, end[2] - FAR_LIGHT.z) > 8) throw new Error("the ride did not end at the Far Light");
  await shot("far_light");
});
