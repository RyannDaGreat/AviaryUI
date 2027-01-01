// A farmer whose entry is made again mid-job (life.js entry: the job or the plan changed) must not stop the fieldwork system.
// Old code: the old entry kept its errand in `working` and the person's actor (one for life) kept the job; the new entry's first errand found that job and threw "Cannot read properties of undefined (reading 'label')".
// Run: node tests/frontier_fieldremade.mjs   Exit code 1 on a failure (or an uncaught throw). Makes a head town (the sim to year 100: seconds to a minute).
import "../src/game/summon/register.js";
import {makeFieldHead, runField} from "../src/game/frontier/match/fieldhead.js";
import {giveFarmerFixture} from "./farm_fixture.mjs";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const MAX_DAYS = 0.6, AFTER_DAYS = 0.3; // game days: how long a farmer is waited for (the farmers work from about 09:00; the run starts at time of day 0); how long the run goes on after the swap

const head = makeFieldHead({townId: 0});
giveFarmerFixture(head.rt.fieldwork, "a farmer remade mid-job");
head.rt.clock = 1;
const fw = head.rt.fieldwork, av = head.rt.avatars;
/** Query. The first working farmer whose actor holds a job now, or null. @returns {object|null} entry */
const midJob = () => [...fw.working].find(([e, w]) => w.errand.actor.job)?.[0] ?? null;
let old = null, fresh = null, afterDrop = null;
const drop = fw.drop;
fw.drop = function (e) { // what the dropped record still holds when the drop is over
  const w = this.working.get(e), field = w && this.fields.get(w.holder), result = drop.call(this, e);
  if (e === old) afterDrop = {job: w.errand.actor.job, busy: [...(field.busy ?? [])].filter(([, who]) => who === w.errand.actor).length, tree: this.handTreeOf.has(e)};
  return result;
};
/** Command. After each tick: the first time a farmer's actor holds a job, his entry is replaced by a new object for the same person (life.js makes the entry again; the rig keeps the body, which it cannot show anew). Mutates the entries. */
const swapMidJob = () => {
  if (old) return;
  old = midJob(); if (!old) return;
  fresh = {...old};
  av.entries.set(old.person.id, fresh); head.entries[head.entries.indexOf(old)] = fresh;
};
runField(head, MAX_DAYS, {onTick: swapMidJob, onDay: () => {}});
check(!!old, "a farmer was found with a job under way");
runField(head, AFTER_DAYS);
check(!fw.working.has(old), "the old entry's errand was dropped");
check(afterDrop?.job === null && afterDrop.busy === 0 && !afterDrop.tree, `the drop ended the actor's job and released the cells and tree (${JSON.stringify(afterDrop)})`);
check(fw.working.has(fresh) || !fw.atWork(fresh), "the new entry works (or is not at work now)");
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
