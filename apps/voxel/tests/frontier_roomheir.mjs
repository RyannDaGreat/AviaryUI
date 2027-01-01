// Room (switch room=1) with the estate chain: an heir with NO household has only his own pack to put goods in; what the pack cannot take is not taken and stays with the estate (ROOM THROW fix, room8).
// Not approved by the owner: the pack rule for a person in no household (adult: 33 slots, child: none, the same as slotsOf).
// Run: node apps/voxel/tests/frontier_roomheir.mjs   (on base the first check throws "room: person N has no household to put goods in", the second dies at day 80 of frontier-3)
import {ID, G, Q, ADULT_AGE, applySwitches} from "../src/game/frontier/v9/data.js";
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {peopleOf} from "../src/game/frontier/v9/sim.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {roomFit} from "../src/game/frontier/v9/roomplace.js";
import {roomReset} from "../src/game/frontier/v9/room.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const BUNDLE = "provisionsBuy=1,roundTrip=1,tripMeals=1,mendUpkeep=1,noOutsidePurse=1,coinLand=1,estateChain=1,leaveTakeBack=1,farMintNear=1,ledger=1,room=1";
const PACK_UNITS_OF_BREAD = (36 - 3) * 64; // 33 slots (inventory.js 36 less COIN_SLOTS 3) x stack 64
const THROW_DAY = 80; // frontier-3 under this switch set threw at day 80 on base
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
applySwitches(switchSpecOf("v9", settings) + "," + BUNDLE);
roomReset();
const sim = createDemoSim("v9", "frontier-3", undefined, settings), w = sim.world;
for (let d = 0; d < 30; d++) sim.step(1);

// 1. roomFit for a living person who is in no household (town -1): his pack only
const t = w.towns.filter(x => x.alive)[0], people = peopleOf(w, t.id).filter(n => n.alive);
const adult = people.find(n => ageOf(w, n) >= ADULT_AGE), child = people.find(n => ageOf(w, n) < ADULT_AGE);
const homeless = (n, f) => { const town = n.town; n.town = -1; try { return f(); } finally { n.town = town; } };
adult.hold.fill(0);
check(homeless(adult, () => roomFit(w, adult, G.bread, 100 * Q, "estate")) === 100 * Q, "an adult with no household takes 100 loaves into his empty pack");
check(homeless(adult, () => roomFit(w, adult, G.bread, 5000 * Q, "estate")) === PACK_UNITS_OF_BREAD * Q, "offered 5000 loaves he takes only what his pack holds (" + PACK_UNITS_OF_BREAD + ")");
adult.hold[G.bread] = PACK_UNITS_OF_BREAD * Q;
check(homeless(adult, () => roomFit(w, adult, G.bread, 10 * Q, "estate")) === 0, "with a full pack he takes nothing");
adult.hold.fill(0);
if (child) { const held = child.hold.slice(); child.hold.fill(0); check(homeless(child, () => roomFit(w, child, G.bread, 10 * Q, "estate")) === 0, "a child with no household has no pack: nothing taken"); held.forEach((q, g) => { child.hold[g] = q; }); }

// 2. the world that threw: 100 days of frontier-3 with room=1 and the estate chain
let threw = null;
try { for (let d = 30; d < 100; d++) sim.step(1); } catch (e) { threw = e.message; }
check(threw === null, "frontier-3 runs past day " + THROW_DAY + " with room=1 + estateChain" + (threw ? " (threw: " + threw + ")" : ""));

console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
