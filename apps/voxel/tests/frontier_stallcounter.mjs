// A deal across a stall is a deal over its own counter. Behaviour on the REAL stalls of town 0 (Ashglade, seed frontier-6): Tomas Stone's and Otto Stone's customer cells see the keeper only across their own Oak Counter
// (block 1239). Old code: buyers stand at the cell and no deal happens at either stall; new code: both stalls sell. (The words and the other-block refusal: frontier_stallreach.)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID as V9} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {StallDesk} from "../src/game/frontier/world/stallsale.js";

const SEED = "frontier-6", TOWN = 0, BUYER_COIN = 400, KEEPERS = ["Tomas Stone", "Otto Stone"], UNITS = 5, PLAYED = 0.25, BUYERS_EACH = 4; // BUYERS_EACH: buyers sent for each stall's good (a few may be served by a door seller of the same good instead)

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", settings);
Object.assign(V9, NEAR_SWITCHES); V9.market.on = 1; V9.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(V9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true, simLatency: 78}), {rt} = head, w = sim.world;
const keepers = KEEPERS.map(name => head.entries.find(e => e.person.name === name && e.places?.stall));
keepers.forEach((k, i) => assert.ok(k, `${KEEPERS[i]} has a stall place`));
for (const e of head.entries) if (!keepers.includes(e) && e.places?.stall) e.places = {...e.places, stall: null}; // FIXTURE: only these two stalls stand, so each buyer must go to one of them
const buyers = head.entries.filter(e => e.person.job === "farmer" && !e.places?.stall && !keepers.some(k => k.places?.homeLot === e.places?.homeLot)).slice(0, BUYERS_EACH * keepers.length);
assert.equal(buyers.length, BUYERS_EACH * keepers.length, "enough buyers");
const goodOf = k => k.person.forSale?.good;
let armed = false;
const arm = () => { armed = true; buyers.forEach((b, i) => { w.npcs[b.person.id].coin = BUYER_COIN; rt.shop.errands.delete(b.person.id); rt.shop.carrying.delete(b.person.id); rt.shop.errand(b.person.id, goodOf(keepers[Math.floor(i / BUYERS_EACH)]), UNITS); rt.shop.tried.delete(b.person.id); }); };
const cmd0 = head.commandLog.length;
await runNearDays(head, PLAYED, {tick: 0.25, overlap: true, marks: true, onTick: () => { if (!armed && keepers.every(k => StallDesk.selling(k))) arm(); }});
assert.ok(armed, "both keepers stood selling");
const deals = head.commandLog.slice(cmd0).filter(r => ["stall_deal", "tab_sale"].includes(r.cmd.kind)).map(r => r.cmd.deal ?? r.cmd);
keepers.forEach((k, i) => console.log(`  ${KEEPERS[i]}(${k.person.id}) lists ${JSON.stringify(k.person.forSale)}; stall open ${rt.stalls.open.get(k.person.id)?.good}; deals there ${deals.filter(d => d.keeper === k.person.id).length}`));
buyers.forEach(b => console.log(`  buyer ${b.person.name}(${b.person.id}) target ${JSON.stringify(rt.shop.target.get(b.person.id))} errand ${JSON.stringify(rt.shop.errandOf(b.person.id))} note ${rt.avatars.notes?.get(b.person.id)}`));
keepers.forEach((k, i) => assert.ok(deals.some(d => d.keeper === k.person.id), `${KEEPERS[i]} served somebody over his counter (said ${JSON.stringify(rt.shop.said)})`));
console.log("frontier_stallcounter ok");
