// Every thing a villager carries in one hand (tools, rod, scythe, dish, pack) must be holdable by every body that plays a rig plan: each job's look at each age class's size (ages.js).
// The stage scales the rig by the age class, not by the figure's live scale (a landing squash or a pop-in shrinks that: a rod or tool then "is not within reach", page error seen at x100). Run: node tests/rig_holdscale.mjs
import {designParts} from "../src/game/people/designer.js";
import {figureAppearance} from "../src/game/people/index.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {THINGS, holdFrame} from "../src/game/people/handwork.js";
import {JOB_ROLE} from "../src/game/frontier/world/goods.js";
import {scaledRig} from "../src/game/frontier/world/rigscene.js";
import {AGE_CLASSES} from "../src/game/frontier/world/ages.js";
import "../src/game/frontier/world/fishstyles.js";
import "../src/game/frontier/world/homestyles.js";
import "../src/game/frontier/world/meals/packpose.js";
import "../src/game/frontier/world/meals/mealpose.js";

/** People of each look and job drawn per check. */
const SEEDS = 12;
/** The class that cannot play a plan: a baby is carried (life.js `carried`), never posed on a rig. */
const NO_PLAN = "baby";

let failed = 0, checked = 0;
const bad = [];
for (const cls of AGE_CLASSES.filter(c => c.name !== NO_PLAN)) for (const role of new Set([...Object.values(JOB_ROLE), "villager"])) for (let s = 0; s < SEEDS; s++) {
  const rig = scaledRig(rigOfParts(designParts(figureAppearance(role, `p${s}`, {ages: [cls.look]}), {tool: false})), cls.scale);
  for (const [thing, def] of Object.entries(THINGS)) if (def.grips.one_hand) {
    checked++;
    try { holdFrame(rig, thing, "one_hand"); } catch (e) { bad.push(`${cls.name} ${role} ${thing}: ${e.message}`); }
  }
}
failed += bad.length ? 1 : 0;
console.log(bad.length ? "FAIL" : "ok  ", `${checked} one-hand holds (every job look, every age class but the baby): ${bad.length} unreachable`, bad.slice(0, 5).join(" | "));
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
