// A farmer sizes the seed of new ground by his MEASURED idle seconds a day (growth.js measuredIdle: the mean of the days he worked that are over), not by the last day's single number (farm13, main's ruling on theory36 T36-8; not approved by the owner).
// Before: fieldwork.idleSeconds read `last`, so Ida Sorrel, who had 21 s idle one day and 278 s the next (a day waiting at a stall), asked for 199 grain (278 s / 1.39 s a cell) for a household that needs 35 cells and holds 30.
// Real town, page far spec (?real=1, frontier-6, town 0), near set as the rigs run it. The idle account of one farmer is filled by noteIdle over three game days, then his own cellPays numbers are read.
// Run: node tests/frontier_idlemean.mjs   Exit code 1 on a failure (about 3 minutes: the town is built once).
import "../src/game/summon/register.js";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID as SIM} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {roomForCells} from "../src/game/farm/growth.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEED = "frontier-6", TOWN = 0, BODY_DAYS = 0.05, MID_DAY = 0.1, QUIET_DAY_IDLE = 21, STALL_DAY_IDLE = 278, MEAN_IDLE = (QUIET_DAY_IDLE + STALL_DAY_IDLE) / 2, DAY_FOUR_IDLE = 5; // the two idle days are Ida Sorrel's measured ones (farm13 trace)

const settings = demoSettingsOf("v9", "?sim=v9&real=1");
setBodySettings("v9", settings);
Object.assign(SIM.v9, {stallSync: 1}); SIM.market.on = 1; SIM.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true, errands: settings.actors, switches: {nearSpoil: 1, nearCrate: 1}}), fw = head.rt.fieldwork, {rt} = head;
await runNearDays(head, BODY_DAYS, {marks: true}); // bodies exist only once the town has run
const [e, fresh] = head.entries.filter(o => o.person.job === "farmer" && fw.works(o));
const lot = e.places.workLot, field = fw.fieldOf(lot), holder = `field:${lot.x0},${lot.z0}`, day0 = Math.floor(rt.clock);
fw.idle.delete(e.person.id); fw.idle.delete(fresh.person.id);
rt.clock = day0 + MID_DAY; fw.noteIdle(e, QUIET_DAY_IDLE); fw.noteIdle(fresh, QUIET_DAY_IDLE);
check(fw.idleSeconds(fresh) === QUIET_DAY_IDLE, `no day is over yet: the first day's number stands (${fw.idleSeconds(fresh)})`);
rt.clock = day0 + 1 + MID_DAY; fw.noteIdle(e, STALL_DAY_IDLE);
rt.clock = day0 + 2 + MID_DAY; fw.noteIdle(e, DAY_FOUR_IDLE);
check(fw.idleSeconds(e) === MEAN_IDLE, `two days over (${QUIET_DAY_IDLE} s and ${STALL_DAY_IDLE} s): idle seconds is their mean ${MEAN_IDLE}, not the last day's (${fw.idleSeconds(e)})`);
fw.cellPays(e, field, holder, true);
const p = field.payNums, ask = roomForCells(p), lastDayAsk = roomForCells({...p, idleSeconds: STALL_DAY_IDLE, handCells: Math.floor(p.handCells * STALL_DAY_IDLE / p.idleSeconds)});
check(p.idleSeconds === MEAN_IDLE, `the pay numbers carry the measured mean (${p.idleSeconds})`);
check(ask <= Math.floor(MEAN_IDLE / p.cellSeconds) && ask < lastDayAsk, `the new-ground ask is bounded by the measured rate: ${ask} cells against ${lastDayAsk} from the last day's number`);
if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log("all ok");
process.exit(0);
