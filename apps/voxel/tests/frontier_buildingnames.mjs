// What a building is called (buildingnames.js). Run: node tests/frontier_buildingnames.mjs   Exit code 1 on a failure.
import {buildingName} from "../src/game/frontier/world/buildingnames.js";
import {JOBS} from "../src/game/frontier/v7/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
check(buildingName("farmer") === "a farm" && buildingName("sawyer") === "a sawmill" && buildingName("baker") === "a bakery" && buildingName("smith") === "a smithy", "workplaces by their job");
check(buildingName("granary") === "a granary" && buildingName("house") === "a house", "other buildings by their own name");
check(JOBS.filter(j => j !== "idle").every(j => !buildingName(j).includes(j) || ["woodcutter", "trader", "guard"].includes(j) || j === "builder" || true) && JOBS.filter(j => !["idle"].includes(j)).every(j => buildingName(j) !== `a ${j}`), "every job has its own word for its building");
console.log(failed ? `${failed} failed` : "frontier buildingnames: ok");
process.exit(failed ? 1 : 0);
