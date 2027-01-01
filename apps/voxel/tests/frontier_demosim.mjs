// How the demo world makes a sim (world/demosim.js) and what it shows of it (age.js hideTreasury): the v9 demo switch set, the hunger rate of the bodies, v9 as a choice, no treasury row for v9.
// Run: node tests/frontier_demosim.mjs
import {createDemoSim, switchSpecOf, setBodySettings, demoSettingsOf, DEMO_HUNGER_RATE, PLAN_MODES, simKeyOf, planModeOf, startPlanWords} from "../src/game/frontier/world/demosim.js";
import {SIM_CHOICES, DEMO, hideTreasury, simOfSeed, modeOfSeed} from "../src/game/frontier/world/age.js";
import {bakedPlanOf} from "../src/game/frontier/world/terrain.js";
import {hungerRate} from "../src/game/frontier/world/day/hunger.js";
import {PLANS, MODE_PLANS} from "../src/game/frontier/world/plan.js";
import {LAND_PLANS, LAND_MODE_PLANS} from "../src/game/frontier/world/land/plan.js";
import {landPlanOf} from "../src/game/frontier/world/land/terrain.js";
import {plainEvent, PAID_WORDS} from "../src/game/frontier/world/storyview.js";
import {ID} from "../src/game/frontier/v9/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

check(SIM_CHOICES.includes("v9") && DEMO.iteration === "v7", "v9 is a choice of the demo; the default sim is still v7");
check(simOfSeed("v9") === "v9" && PLANS.v9?.sim === "v9" && LAND_PLANS.v9?.sim === "v9", "the world seed v9 picks v9, and v9 has a flat plan and a varied land plan");
check(PLANS.v9.towns.length > 0 && LAND_PLANS.v9.towns.length > 0 && PLANS.v9.towns.every(t => t.treasury === null) && LAND_PLANS.v9.towns.every(t => t.treasury === null), "v9 plans: towns hold no treasury (null), the signs leave the row out");
check(PLANS.v7.towns.every(t => typeof t.treasury === "number"), "v7 plan: towns still hold a treasury number");
check(switchSpecOf("v7") === null && switchSpecOf("v9") !== null, "v9 has a switch set; v7 has none");
check(hideTreasury({iteration: "v9", towns: [{treasury: 0}]}).towns[0].treasury === null, "hideTreasury: v9 towns show no treasury");
const v7 = {iteration: "v7", towns: [{treasury: 12}]};
check(hideTreasury(v7) === v7, "hideTreasury: any other sim's snapshot comes back as the same object");
const before = globalThis.__frontierHungerRate, beforeDay = globalThis.__frontierEmergent;
const restore = () => { globalThis.__frontierHungerRate = before; globalThis.__frontierEmergent = beforeDay; };
setBodySettings("v7"); check(hungerRate() === (before ?? 1) && globalThis.__frontierEmergent === beforeDay, "bodies: v7 leaves the hunger rate and the day rule alone");
setBodySettings("v9"); check(hungerRate() === DEMO_HUNGER_RATE.v9 && globalThis.__frontierEmergent === beforeDay, `bodies: plain v9 runs at hunger rate ${DEMO_HUNGER_RATE.v9} and leaves the day rule alone`); restore();
setBodySettings("v9", demoSettingsOf("v9", "?real=1")); check(globalThis.__frontierEmergent === "all" && globalThis.__frontierActors.includes("farmer"), "bodies: ?real=1 turns on the day rule for everyone and the actor errands"); restore(); delete globalThis.__frontierActors;
const d = (s) => demoSettingsOf("v9", s), R = "&real=1";
check(d("?sim=v9").hunger === DEMO_HUNGER_RATE.v9 && d("?sim=v9").packs === 0 && d("?sim=v9").emergent === null && d("?sim=v9").actors === null && d("?sim=v9"+R).packs === 1 && d("?sim=v9"+R).emergent === "all", "v9 settings by default: hunger 3, nothing else; ?real=1 gives hunger 1 and turns on packs and the day rule");
check(d("?hunger=1").hunger === 1 && d("?hunger=8").hunger === 8 && demoSettingsOf("v7", "?hunger=8").hunger === 1, "?hunger= sets the v9 hunger rate; v7 ignores it");
check(d("?real=1&packs=0").packs === 0 && d("?real=1&packs=0").emergent === "all" && d("?real=1&emergent=0").emergent === null && d("?real=1&emergent=0").packs === 1 && d("?packs=0").packs === 0, "?packs=0 and ?emergent=0 each turn off only their own");
check(demoSettingsOf("v7", "?packs=0&emergent=0").packs === 0 && demoSettingsOf("v7").emergent === null, "v7 has no packs and no day rule set by the demo");
for (const bad of ["?hunger=", "?hunger=abc", "?hunger=-1"]) { let bad_threw = false; try { d(bad); } catch (e) { bad_threw = true; } check(bad_threw, `${bad} throws`); }
check(switchSpecOf("v9", {hunger: 1, packs: 0}).endsWith("packs=0,hungerRate=1") && switchSpecOf("v9").endsWith("packs=0,hungerRate=3") && switchSpecOf("v9", d("?real=1")).endsWith("packs=1,hungerRate=1") && switchSpecOf("v9", d("?real=1&hunger=3")).endsWith("packs=1,hungerRate=3"), "the switch spec carries the given packs and rate");
setBodySettings("v9", {hunger: 1, emergent: null}); check(hungerRate() === 1, "bodies: the given rate reaches the bodies"); restore();
check(d("?real=1").near === 1 && d("?sim=v9").near === 0 && d("?real=1&near=0").near === 0 && d("?real=1&packs=0").near === 0 && d("?real=1&near=0").packs === 1 && demoSettingsOf("v7", "?real=1&near=1").near === 0, "near marks: on with ?real=1, off without it, ?near=0 and ?packs=0 turn them off, v7 has none");
const sim = createDemoSim("v9", "t-demosim", undefined, d("?real=1"));
check(["stall_open", "stall_close", "shop_open", "stall_deal", "pack_up"].every(c => sim.capabilities.includes(c)), "a v9 demo sim can open a stall, shop at it and carry packs");
createDemoSim("v9", "t-demosim-nonear", undefined, {hunger: 3, packs: 1, emergent: "all", near: 0}); check(ID.v9.nearWork === 0 && ID.v9.nearEat === 0, "a demo sim made with near 0 leaves the near switches off");
createDemoSim("v9", "t-demosim-near", undefined, d("?real=1")); check(ID.v9.nearWork === 1 && ID.v9.nearEat === 1, "a demo sim made with ?real=1 turns the near switches on");
let threw = false; try { createDemoSim("v99", "x"); } catch (e) { threw = true; } check(threw, "an unknown iteration throws");
// a payment says what it was for (the Towns window's lines); every tag the sim wrote in a 100 year run is listed
check(plainEvent("Wren Esker paid Ada Reed 2 coin for comfort") === "Wren Esker paid Ada Reed 2 coin for household comforts", "a payment for comfort is said in plain words");
check(plainEvent("Piet Gale paid Finn Kettle 7 coin for input (3 deals)") === "Piet Gale paid Finn Kettle 7 coin for materials for their work (3 deals)", "a payment with several deals keeps its count");
check(plainEvent("Ann paid Bo 1 coin for a mystery") === "Ann paid Bo 1 coin for a mystery" && plainEvent("Hana Stone was born in Ashglade") === "Hana Stone was born in Ashglade", "text that is not a listed payment is left alone");
const SIM_TAGS = ["input", "comfort", "ticket", "upkeep", "wage_builder", "wage_scribe", "wage_guard", "food", "upkeep_works", "material", "cargo", "festival", "start", "gift", "repay", "loan", "tool_order", "trip", "hearth"];
check(SIM_TAGS.every(t => PAID_WORDS[t] && plainEvent(`A paid B 1 coin for ${t}`) === `A paid B 1 coin for ${PAID_WORDS[t]}`), `every payment tag the sim wrote has plain words (${SIM_TAGS.length})`);
check(d("?real=1").tabs === 1 && d("?sim=v9").tabs === 0 && d("?real=1&tabs=0").tabs === 0 && d("?real=1&tabs=0").packs === 1 && d("?real=1&actors=0").actors === null && demoSettingsOf("v7", "?real=1").tabs === 0, "tabs and actors: on with ?real=1, off without it, ?tabs=0 and ?actors=0 turn them off, v7 has none");
{ // start modes: which baked plan a page start draws its world from (demosettings.js planModeOf; plan.js PLANS and MODE_PLANS; the seed base "v9~real")
  const mode = (id, search) => planModeOf(id, search);
  check(mode("v9", "").base === "v9" && mode("v9", "?sim=v9").mode === "" && mode("v7", "?hunger=8").base === "v7" && mode("v3", "").baked, "a plain start draws from the plain plan of its sim");
  check(mode("v9", "?real=1").base === "v9~real" && mode("v9", "?sim=v9&real=1&emergent=0&actors=0&founded=0").base === "v9~real", "?real=1 draws from the plan of start mode real, whatever the body-only switches say");
  check(!mode("v9", "?real=1&hunger=3").baked && !mode("v9", "?real=1&packs=0").baked && !mode("v9", "?hunger=1").baked, "a start whose sim has no baked plan says so (hunger, packs, near, tabs change the sim)");
  check(simKeyOf("v9", d("?real=1")) !== simKeyOf("v9", d("")) && simKeyOf("v9", d("?real=1&emergent=0")) === simKeyOf("v9", d("?real=1")) && simKeyOf("v7", d("?real=1")) === "", "the sim key is what the sim is given: hunger, packs, near, tabs; not emergent or actors");
  check(Object.keys(MODE_PLANS).join() === Object.entries(PLAN_MODES).flatMap(([id, ms]) => Object.keys(ms).map(m => `${id}~${m}`)).join(), "plan.js MODE_PLANS holds one plan for each start mode of PLAN_MODES");
  check(Object.keys(LAND_MODE_PLANS).join() === Object.keys(MODE_PLANS).join() && landPlanOf("v9~real:land") === LAND_MODE_PLANS["v9~real"] && landPlanOf("v9:land:nopad") === LAND_PLANS.v9, "land/plan.js LAND_MODE_PLANS holds the same start modes, and the varied land seed base picks its plan the same way");
  check(simOfSeed("v9~real") === "v9" && modeOfSeed("v9~real") === "real" && modeOfSeed("v9") === "" && bakedPlanOf("v9~real") === MODE_PLANS["v9~real"] && bakedPlanOf("v9") === PLANS.v9, "the seed base names the plan: the sim before the ~, the start mode after it");
  check(bakedPlanOf("v9~real").towns.length > 0 && (() => { try { bakedPlanOf("v9~nope"); return false; } catch (e) { return /no baked plan/.test(e.message); } })(), "a start mode with no baked plan throws, it never falls back");
  check(startPlanWords("v9~real", mode("v9", "?real=1"), "?real=1") === null && /no baked town plan/.test(startPlanWords("v9", mode("v9", "?real=1&hunger=3"), "?real=1&hunger=3")) && /drawn from the plan "v9" but/.test(startPlanWords("v9", mode("v9", "?real=1"), "?real=1")), "the page's words: silent on the right plan, plain words on a start with no plan or on a world drawn from another plan");
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exitCode = failed ? 1 : 0;
