// Switch ovenRent (bread3; main's ruling 12-31, NOT approved by the owner), the NEAR FLOW: a hungry farmer with wheat and no kiln carries it to a baker's oven, the baker lights the oven with HIS logs, the farmer pays the toll (worked out from the sim books, not coded)
// and gets his loaves. BUILD: the page's (createDemoSim, ?real=1, year 100, frontier-6; as frontier_kilnrent), kilnFire on. The bakers' fixture: logs in each baker's pack. The farmer's household gets WHEAT_UNITS wheat (a FIXTURE).
// ON (default) PREDICTED: his card says he carries wheat to the oven, asks, pays, waits for the oven; the baker's card says he lights the oven for him; a pack_give of the toll wheat from the farmer to the baker; loaves of the batch (pack_make) reach his larder;
//   the farmer never holds logs and the baker's logs go down by the logs to light; the books close (wheat of the farmer = 3 x loaves + toll + what is left); the town log line gives the toll a loaf.
// OFF (RENT=off, ovenRent 0, the BEFORE): the same farmer in the same town gets no bread from his wheat, pays no toll, no baker lights anything.
// Run: node tests/frontier_ovenrent.mjs  (several minutes: a year-100 sim). Log with tee into agents/.scratchpad/logs.
import assert from "node:assert/strict";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
import {stockHouses} from "../src/game/frontier/match/nearwork.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";
import * as homekiln from "../src/game/frontier/world/homekiln.js";
import {ID, J} from "../src/game/frontier/v9/data.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {withPlace} from "../src/game/actor/carry.js";
import {ITEM} from "../src/game/items.js";
import {KILN_SPECS} from "../src/game/actor/kilnheat.js";

const SEED = "frontier-6", TICK_S = 0.1, MORNING = 0.05, MORNING_END = 0.15, SEARCH_STEP_S = 5, SEARCH_MAX_S = 1800, COIN = 100, WHEAT_UNITS = 30, FED_BAR = 18, SAMPLE_S = 1, TRACE_EVERY_S = 30, BAKER_LOGS = 6, STOW_WAIT_S = 120, WHEAT_PER_LOAF = 3, PAY_HOUR = 1;
const RENT_ON = process.env.RENT !== "off";

Object.assign(ID.v9, NEAR_SWITCHES, {kilnFire: 1, ovenRent: RENT_ON ? 1 : 0}); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, demoSettingsOf("v9", "?real=1"));
Object.assign(ID.v9, NEAR_SWITCHES, {kilnFire: 1, ovenRent: RENT_ON ? 1 : 0}); sim.step(DEMO.years * sim.snapshot().daysPerYear);
const TOWN = sim.world.towns.findIndex((_, id) => sim.people(id).some(v => v.job === "baker"));
assert.notEqual(TOWN, -1, "no town of the world has a baker (a far finding)");
const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true, sim, switches: {kilnFire: 1, ovenRent: RENT_ON ? 1 : 0}}), {rt} = head, w = sim.world, DS = rt.g.ages.daySeconds, kiln = rt.unfed.kiln;
console.log(`BUILD page (real=1, ${SEED}, year ${DEMO.years}); near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s, ovenRent ${RENT_ON ? "ON" : "OFF (the BEFORE)"}, kilnFire 1, v9.ovenRent=${ID.v9.ovenRent}`);
rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll()); // no stalls: nobody sells bread
const watch = {id: null, words: new Set()}, onTick = () => { const said = watch.id === null ? null : rt.avatars.notes?.get(watch.id); if (said) watch.words.add(said); }; // every tick: a step of no seconds (asks, pays) is on the card for one tick only
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S, marks: true, overlap: true, onTick}); // overlap: the sim's answers are late (simLatency), the world goes on meanwhile
const commands = (kind, from, f = () => true) => head.commandLog.slice(from).filter(r => r.cmd.kind === kind && f(r.cmd));
const atWork = e => e.mob?.body && e.day && !/asleep/.test(e.mob.doing ?? "") && currentOf(e.day)?.kind === "work" && !currentOf(e.day).duty;
const crate = e => rt.packs.houseFood(e.person.id).goods;
await play(SEARCH_STEP_S); // the bodies are made on the first frames
const bakers = [...rt.avatars.entries.values()].filter(e => rt.bakes.ovenCellOf(e) && e.mob?.body);
assert.ok(bakers.length > 0, "the town has a baker with an oven (switch kilnFire paints it)");
const logsOf = e => rt.stalls.actorOf(e).count("#log");
for (const b of bakers) withPlace([rt.stalls.actorOf(b).inv], "work", () => rt.stalls.actorOf(b).inv.add(ITEM.oak_log, BAKER_LOGS)); // FIXTURE: logs in each baker's pack (booked from work): a woodcutter's delivery
console.log(`  bakers with an oven: ${bakers.map(b => `${b.person.name} (${logsOf(b)} logs)`).join(", ")}`);

const booksOf = b => (kiln.books instanceof Map ? kiln.books.get(b.person.id)?.value : kiln.books?.value); // the code of e0993eb01 keeps one books object (and priced the baker at a negative pay): the same test runs on it and fails on behaviour
if (RENT_ON) { // T0: the REAL books of this build (year 100, realPay off; no fixture pay): the baker's hour is his dayValue, so every baker with an oven has a firing that costs something and a toll that works out
  for (let s = 0; s < SEARCH_MAX_S && !bakers.every(b => booksOf(b)); s += SEARCH_STEP_S) await play(SEARCH_STEP_S);
  const farmer0 = [...rt.avatars.entries.values()].find(x => x.person.job === "farmer" && x.places?.homeLot), refused0 = kiln.rentFor(farmer0).refused.filter(r => r.kind === "oven");
  for (const b of bakers) {
    const books = booksOf(b), cost = homekiln.ovenCost(books);
    console.log(`  T0 ${b.person.name}'s books (real, no fixture): payHour ${books.payHour.toFixed(2)} = ${books.payBasis}; firing cost ${cost.cost.toFixed(2)} coin = ${cost.spec.logsToLight} logs x ${cost.wood.price.toFixed(2)} + ${cost.hoursOf.toFixed(2)} h x ${books.payHour.toFixed(2)}; toll ${homekiln.ovenTollOf(books, 1).words}`);
    assert.ok(cost.cost > 0, `T0 the firing of ${b.person.name}'s oven costs more than nothing by the real books (${cost.cost})`);
  }
  console.log(`  T0 refusals ${JSON.stringify(refused0.map(r => `${r.owner.person.name} ${r.why}`))}`);
  assert.ok(!refused0.some(r => /the books price the firing at/.test(r.why)), "T0 no baker refuses for a negative or missing toll");
}

/** Command. Plays until a farmer with a home, no kiln, out at his trade (and, ON, with an oven that agrees now) is found; his household gets WHEAT_UNITS wheat (a FIXTURE) and holds no bread or fish. @returns {Promise<object>} the entry */
async function candidate() {
  for (const e of rt.avatars.entries.values()) if (e.bar) e.bar = {hunger: FED_BAR, saturation: 0};
  for (let s = 0; s < SEARCH_MAX_S; s += SEARCH_STEP_S) {
    if (rt.clock % 1 >= MORNING && rt.clock % 1 <= MORNING_END) {
      for (const e of rt.avatars.entries.values()) {
        if (e.person.job !== "farmer" || !atWork(e) || !e.places?.homeLot || rt.stalls.open.has(e.person.id) || kiln.kilnOf(e) || (RENT_ON && !kiln.rentFor(e).best)) continue;
        await rt.sim.command({kind: "founding_grant", person: e.person.id, good: "grain", qty: WHEAT_UNITS}); await stockHouses(rt, new Set([e.person.id]));
        const food = rt.packs.houseFood(e.person.id);
        if (food && !food.goods.bread && !food.goods.fish && (food.goods.grain ?? 0) >= WHEAT_UNITS) return e;
      }
    }
    await play(SEARCH_STEP_S);
  }
  const farmers = [...rt.avatars.entries.values()].filter(x => x.person.job === "farmer");
  throw new Error(`no farmer without a kiln (and, ON, with an agreeing oven) found within the search time; farmers ${farmers.length}, at work ${farmers.filter(atWork).length}, with a home ${farmers.filter(x => x.places?.homeLot).length}, with a kiln ${farmers.filter(x => kiln.kilnOf(x)).length}; offers of the first: ${JSON.stringify(farmers.slice(0, 3).map(x => { const r = kiln.rentFor(x); return {best: !!r.best, refused: r.refused.map(y => `${y.owner.person.name} ${y.why}`)}; }))}; clock ${rt.clock}`);
}

const e = await candidate(), id = e.person.id;
for (const other of rt.avatars.entries.values()) { other.person.wants = null; other.person.forSale = null; }
for (const kind of ["bread", "grain", "fish"]) e.town.stock[kind] = 0;
rt.shop.cancelErrand(id); rt.unfed.refused.delete(id); kiln.failedOn.delete(id);
w.npcs[id].coin = COIN; e.bar = {hunger: SPRINT_BLOCKED, saturation: 0};
const offer = RENT_ON ? kiln.rentFor(e).best : null, baker = offer?.owner, bakerId = baker?.person.id, farmerActor = rt.actors.actorOfPerson(e);
const wheat0 = crate(e).grain ?? 0, pack0 = farmerActor.count("wheat"), logs0 = baker ? logsOf(baker) : 0, bakerWheat0 = baker ? rt.stalls.actorOf(baker).count("wheat") : 0, cmd0 = head.commandLog.length;
console.log(`  ${e.person.name} (${e.person.job}, no kiln) has ${wheat0} wheat in his crate${baker ? `; offer: ${baker.person.name}'s ${offer.kind} (${baker.person.job}), logs ${logs0}` : ""}`);
const booksCmd = {kind: "oven_books", person: id, baker: bakerId}; // person: the old query's field (e0993eb01); baker: the new one
if (RENT_ON) {
  const books = head.sim.command(booksCmd), toll = homekiln.ovenTollOf(books, 1), worth = homekiln.ovenWorth(books, Math.floor((wheat0 - toll.wheat) / WHEAT_PER_LOAF), toll.wheat);
  console.log(`  books: ${JSON.stringify(books)}\n  TOLL ${toll.wheat} wheat = ${toll.words}\n  RENTER VALUE per firing: ${worth.words} -> ${worth.ok ? "accepts" : "REFUSES"}`);
}
const words = watch.words; watch.id = id;
const bakerWords = new Set(); let farmerLogs = 0, larderBread = 0, doneAt = null;
for (let s = 0; s < DS; s += SAMPLE_S) {
  await play(SAMPLE_S);
  if (!e.mob) throw new Error(`${e.person.name} has no body at ${s} s (log ${JSON.stringify(kiln.log.filter(l => l.id === id))})`);
  const task = e.day && currentOf(e.day), card = [rt.avatars.emergent.destinationOf(e), task?.place?.doing, e.mob.doing ?? ""].find(x => /oven|firing|bread home/.test(x ?? "")) ?? e.mob.doing ?? "", note = baker ? rt.avatars.notes?.get(bakerId) : null;
  if (/oven|firing|bread home/.test(card)) words.add(card);
  const mine = rt.avatars.notes?.get(id); if (mine) words.add(mine); // the errand's step words (unfed.say) are the person's note
  if (note) bakerWords.add(note);
  farmerLogs = Math.max(farmerLogs, farmerActor.count("#log"));
  if (s % TRACE_EVERY_S < SAMPLE_S) console.log(`    ${s.toFixed(0)} s: duty ${task?.duty ?? "-"}, "${card}", bar ${e.bar.hunger.toFixed(1)}, crate wheat ${crate(e).grain ?? 0} bread ${crate(e).bread ?? 0}; baker note "${note ?? ""}"; kiln log ${JSON.stringify(kiln.log.filter(l => l.id === id).map(l => l.why))}`);
  if (doneAt === null && kiln.over.has(id)) doneAt = s;
  if (doneAt !== null && (crate(e).bread ?? 0) > larderBread) larderBread = crate(e).bread;
  if (doneAt !== null && (larderBread > 0 || s - doneAt > STOW_WAIT_S)) break;
}
const gives = commands("pack_give", cmd0, c => c.person === id && c.to === bakerId && c.good === "grain"), tollPaid = gives.reduce((n, r) => n + r.cmd.qty, 0);
const makes = commands("pack_make", cmd0, c => c.person === id && c.outGood === "bread"), eaten = commands("pack_down", cmd0, c => c.person === id && c.to === "eaten" && c.good === "bread").reduce((n, r) => n + r.cmd.qty, 0);
console.log(`  ${e.person.name}: toll pack_give ${JSON.stringify(gives.map(r => r.cmd.qty))}; pack_make ${JSON.stringify(makes.map(r => r.cmd))}; ate ${eaten}; larder bread ${crate(e).bread ?? 0}; crate wheat ${wheat0} -> ${crate(e).grain ?? 0}; rents ${JSON.stringify(kiln.rents)}; card ${JSON.stringify([...words])}; baker card ${JSON.stringify([...bakerWords])}; kiln log ${JSON.stringify(kiln.log.filter(l => l.id === id).map(l => l.why))}; town log ${JSON.stringify(kiln.said)}`);

if (RENT_ON) {
  const loaves = kiln.rents.at(-1)?.loaves;
  assert.ok(loaves > 0, `O1 an oven rent was booked (kiln.rents); refusals: ${JSON.stringify(kiln.said)}, turned away ${JSON.stringify(kiln.turnedAway)}`);
  assert.ok(kiln.turnedAway.every(t => t.why && !/the books price/.test(t.why)), "O1b every turn-away has a real reason, none a negative or missing toll");
  const expect = homekiln.ovenTollOf(head.sim.command(booksCmd), loaves).wheat;
  assert.equal(tollPaid, expect, `O2 the toll paid (${tollPaid}) is the toll the books give (${expect}), worked out by ovenTollOf from oven_books`);
  assert.ok((crate(e).bread ?? 0) + eaten > 0, "O3 loaves reached him: in his larder or eaten from his pack");
  assert.ok(larderBread > 0, "O3b loaves are in his larder (the stow duty carried them home)");
  const made = makes.reduce((n, r) => n + (r.cmd.n ?? r.cmd.qty ?? 0), 0);
  assert.equal(made, loaves, "O4 the batch is booked as made loaves (pack_make)");
  const wheatNow = (crate(e).grain ?? 0) + farmerActor.count("wheat");
  assert.equal(wheat0 + pack0 - wheatNow, loaves * WHEAT_PER_LOAF + tollPaid, "O5 the books close: wheat in = loaves x recipe wheat + toll (nothing appears or vanishes)");
  assert.equal(rt.stalls.actorOf(baker).count("wheat") - bakerWheat0, tollPaid, "O6 the baker holds the toll wheat as his input (before his own firing uses it)");
  assert.equal(farmerLogs, 0, "O7 the renter never held the baker's logs");
  assert.ok(logsOf(baker) <= logs0 - KILN_SPECS.oven.logsToLight, "O8 the baker burnt the logs to light his oven himself");
  const asked = [...words].join("|");
  for (const re of [/carries (his )?wheat to .*'s oven/, /asks .* to light the oven/, /pays .* \d+ wheat for the firing/, /waits for the oven/, /bread home|takes the loaves out/]) assert.ok(re.test(asked), `O9 the card says ${re}: ${asked}`);
  assert.ok([...bakerWords].some(x => new RegExp(`lights the oven|lets ${e.person.name}`).test(x)), "O10 the baker's card says he lights the oven for the renter");
  assert.ok(kiln.said.some(x => /pays .* wheat for the firing of \d+ loaves: toll \d+ wheat, [\d.]+ a loaf/.test(x)), "O11 the town log line gives the toll a loaf");
  assert.equal(rt.shop.failed.size + rt.stalls.failed.size + rt.bakes.failed.size, 0, "no desk failed");
  console.log(`ok ovenRent ON: ${loaves} loaves, toll ${tollPaid} wheat, books close`);
} else {
  assert.equal(gives.length + kiln.rents.length, 0, "BEFORE: no toll, no rent");
  assert.equal(makes.length, 0, "BEFORE: no loaves are made from his wheat");
  assert.ok(!kiln.said.length && rt.bakes.asks.size === 0 && rt.bakes.lightings.size === 0, "BEFORE: no town log line of a toll, no baker asked to light anything"); // any bread he ate came from kin (the gift rung), not from his wheat
  console.log(`ok ovenRent OFF (the BEFORE): no toll, no loaves, crate wheat ${wheat0} -> ${crate(e).grain ?? 0}`);
}
process.exit(0);
