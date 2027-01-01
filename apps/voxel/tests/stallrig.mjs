// Shared rig of the stall line tests (frontier_stallline, frontier_stallpack): the real town 0 (Ashglade, seed frontier-6) with ONE stall standing (Milo Thatcher's grain stall), and the buyers nearest to it sent for grain.
// FIXTURES (said): every other stall place is removed so each buyer must go to this one; the keeper is granted grain and his field work of today is marked done (stall work first, fieldwork.js ownWorkLeft: a farmer keeper does his field work before he stands, and these tests are of the stall, not of that order); each buyer is given coin and an errand for grain the moment the keeper stands selling.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID as V9} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {StallDesk} from "../src/game/frontier/world/stallsale.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {keeperReachWhy} from "../src/game/actor/stall.js";
import {eyeOf} from "../src/game/actor/reach.js";

export const BUYERS = 7, BUYER_COIN = 400, GRAIN_GRANT = 600, UNITS = [17, 17, 18, 40, 60, 90, 123];
const SEED = process.env.SEED ?? "frontier-6", TOWN = 0, TICK_S = 0.25, NAMED_KEEPER = {"frontier-6": "Milo Thatcher"}; // SEED env: frontier-7 is the second seed of the 2B table

/** Pure function. The stall keeper of a seed: the named one when the seed has one, else the first farmer with a stall place who lists grain, else the first farmer with a stall place. @param {object[]} entries - the town's entries @param {string} seed @returns {object|undefined}
 * @example keeperOf([{person: {name: "A", job: "farmer", forSale: {good: "grain"}}, places: {stall: {}}}], "frontier-7").person.name // "A" */
export const keeperOf = (entries, seed) => { const farmers = entries.filter(e => e.places?.stall && e.person.job === "farmer"); return NAMED_KEEPER[seed] ? entries.find(e => e.person.name === NAMED_KEEPER[seed] && e.places?.stall) : farmers.find(e => e.person.forSale?.good === "grain") ?? farmers[0]; };

/** Query (builds the world). The rig: {head, rt, keeper, keeperId}. @param {number} latency - game seconds of sim answer delay (78 = speed 1.5, 210 = speed 4) */
export async function makeRig(latency) {
  const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
  setBodySettings("v9", settings);
  Object.assign(V9, NEAR_SWITCHES); V9.market.on = 1; V9.market.stores = 1;
  const sim = createDemoSim("v9", SEED, undefined, settings);
  Object.assign(V9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
  sim.step(DEMO.years * sim.snapshot().daysPerYear);
  const head = await makeNearTown({seed: SEED, townId: TOWN, sim, farming: true, simLatency: latency}), {rt} = head;
  const keeper = keeperOf(head.entries, SEED);
  assert.ok(keeper, `seed ${SEED}: the stall keeper has a stall place`);
  console.log(`  RIG seed ${SEED} town ${TOWN} (${head.town?.name}) keeper ${keeper.person.name} (${keeper.person.id}) latency ${latency}`);
  await sim.command({kind: "founding_grant", person: keeper.person.id, good: "grain", qty: GRAIN_GRANT});
  rt.fieldwork.lookedDay.set(keeper, Math.floor(rt.clock)); // the keeper's field work of today is done (see FIXTURES)
  for (const e of head.entries) if (e !== keeper && e.places?.stall) e.places = {...e.places, stall: null};
  return {head, rt, sim, keeper, keeperId: keeper.person.id};
}

/** Command. Gives the nearest `n` buyers coin and an errand for grain. Mutates the sim purses and the shop desk's errands. @returns {object[]} the buyers' entries, nearest first */
export function armBuyers({head, rt, sim, keeper}, n = BUYERS) {
  const k = keeper.mob.body, away = e => Math.hypot(e.mob.body.x - k.x, e.mob.body.z - k.z);
  const buyers = head.entries.filter(e => e !== keeper && e.mob?.body && !e.places?.stall && e.places?.homeLot !== keeper.places?.homeLot && !rt.shop.errands.has(e.person.id)).sort((a, b) => away(a) - away(b)).slice(0, n);
  assert.equal(buyers.length, n, "enough buyers");
  buyers.forEach((e, i) => { sim.world.npcs[e.person.id].coin = BUYER_COIN; rt.shop.carrying.delete(e.person.id); rt.shop.errand(e.person.id, "grain", UNITS[i % UNITS.length]); rt.shop.tried.delete(e.person.id); });
  return buyers;
}

export const hourOf = rt => +(((rt.clock % 1) * 24).toFixed(3));

/**
 * Command (runs the town). Plays `days` from the dawn; the moment the keeper stands selling the buyers are armed; `onTick(buyers, hour)` is called every tick after that. Returns the buyers.
 * @param {object} rig @param {number} days @param {(buyers: object[], hour: number) => void} onTick
 */
export async function play(rig, days, onTick) {
  let buyers = null;
  await runNearDays(rig.head, days, {tick: TICK_S, overlap: true, marks: true, onTick: () => {
    if (!buyers && StallDesk.selling(rig.keeper) && rig.rt.stalls.open.has(rig.keeperId)) buyers = armBuyers(rig);
    if (buyers) onTick(buyers, hourOf(rig.rt));
  }});
  assert.ok(buyers, "the keeper stood selling");
  return buyers;
}

/** Query. Whether the buyer is on the shop duty for this keeper's stall now. @param {object} rig @param {object} e */
export const onTrip = (rig, e) => { const t = e.day && currentOf(e.day); return t?.kind === "work" && t.duty === "shop" && rig.rt.shop.target.get(e.person.id) === rig.keeperId; };

/** Query. Whether the buyer stands where the player's own test (keeperReachWhy, counter excepted) passes for the keeper. @param {object} rig @param {object} e */
export const inReach = (rig, e) => keeperReachWhy(rig.rt.stalls.actorOf(rig.keeper), eyeOf(rig.rt.stalls.actorOf(e).body), rig.rt.stalls.counterOf(rig.keeper)) === null;

/** Command. Records when each buyer's trip ends and why (wraps ShopDesk.finish and leaveStall when present). @returns {Map<number, Array<{hour: number, why: string}>>} */
export function recordEnds(rig) {
  const ends = new Map(), {rt} = rig, note = (id, why) => { if (!ends.has(id)) ends.set(id, []); ends.get(id).push({hour: hourOf(rt), why}); };
  const finish = rt.shop.finish.bind(rt.shop); rt.shop.finish = (id, why) => { note(id, why); return finish(id, why); };
  if (rt.shop.leaveStall) { const leave = rt.shop.leaveStall.bind(rt.shop); rt.shop.leaveStall = (id, why, ...rest) => { note(id, why); return leave(id, why, ...rest); }; }
  return ends;
}
