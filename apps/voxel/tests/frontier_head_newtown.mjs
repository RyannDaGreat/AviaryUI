// A head town keeps running when the sim founds a town after the plan was made. The plan of a head town is the terrain's year-100 plan; the sim goes on and founds a town 44 game days later
// (v7, seed frontier-6). The real runtime re-lays its plan for it (runtime.js); the head town cannot, so its view of the sim is the towns the plan has (match/headtown.js readSim).
// Run: cd apps/voxel && node tests/frontier_head_newtown.mjs
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {newDay} from "../src/game/frontier/match/embody.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const DAYS_PAST_FOUNDING = 50; // the sim founds its eighth town 44 days after year 100 (measured, see agents/concerns); a few days more to see the day after
const {sim} = makeSim("v7"), head = makeHeadTown({simId: "v7", townId: 0, sim, work: true, builders: true});
const planned = head.rt.plan.towns.length, simTowns = () => sim.snapshot().towns.length;
let thrown = null;
try { for (let d = 0; d < DAYS_PAST_FOUNDING; d++) newDay(head); } catch (e) { thrown = e; }
check(simTowns() > planned, `the sim founded a town the plan has no place for (${simTowns()} sim towns, ${planned} planned)`);
check(!thrown, `${DAYS_PAST_FOUNDING} new days run without a throw${thrown ? ": " + thrown.message : ""}`);
check(head.rt.state.snap.towns.length === planned, "the head town's snapshot holds the planned towns, indexed by id");
console.log(failed ? `${failed} FAILED` : "all frontier head new town checks pass");
process.exit(failed ? 1 : 0);
