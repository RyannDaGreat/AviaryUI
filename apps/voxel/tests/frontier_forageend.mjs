// A hungry man who looks for wild food and finds none ends the forage with words (FORAGE_LEGS search legs) and goes back to his work for the day; he is not held on the unfed duty until dusk.
// Old code: the errand "walk on, looking for wild food" ran until the dusk took him off the duty, every day (town 2, 8 farmers: 0 bites, 0 failed forages, 0 frames at work on days 2 and 3).
// Run: node tests/frontier_forageend.mjs   Exit code 1 on a failure. Makes a near town (the sim to year 100) and plays 2.8 game days; the crops of the field are not ripe yet (3 game days), so only the forage rule is on trial.
import "../src/game/summon/register.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {FORAGE_LEGS} from "../src/game/frontier/world/unfedforage.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const TOWN = 2, DAYS = 2.8, FROM_DAY = 1.5; // town 2 of the default seed; game days played (before the first crop ripens); the clock from which at-work frames are counted (the farmers are hungry from the end of day 1)
const head = await makeNearTown({townId: TOWN, farming: true}), {rt} = head, fw = rt.fieldwork, un = rt.unfed;
let atWork = 0;
const update = fw.update;
fw.update = function (dt) { if (rt.clock >= FROM_DAY) for (const e of rt.avatars.entries.values()) if (e.person.job === "farmer" && this.atWork(e)) atWork++; return update.call(this, dt); };
await runNearDays(head, DAYS, {marks: true});
const failedForages = un.forage.log.filter(l => l.failed);
console.log("forage log", JSON.stringify(un.forage.log.slice(0, 4)), "failedOn", JSON.stringify([...un.forage.failedOn]), "bites", un.forage.bites, "atWork frames", atWork);
check(failedForages.length > 0 && failedForages.every(l => new RegExp(`found no wild food within ${FORAGE_LEGS} search legs`).test(l.failed.why)), `a forage that found no wild food ended with words (${failedForages.length} failed)`);
check(atWork > 0, `a hungry farmer went back to his field work after it (${atWork} frames at work after day ${FROM_DAY})`);
check(rt.events.some(ev => ev.kind === "stuck" && /no more looking for wild food today/.test(ev.text)), "the town log says so");
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
