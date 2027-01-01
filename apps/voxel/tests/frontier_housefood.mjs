// Household food is real crate items (kernel13; not approved by the owner). At near entry each person's food in the sim store becomes items in the house crate and his share of it (crate_stock: nothing moves, nothing is made); the crate equals the stores after a day of the sim
// (the sim bakes and rots nothing of a household whose food is a crate, and what it far-makes for a near household arrives in the crate, counted); a person eats from the shares of his own household (eatFromHouse); a wild pick is a booked event (wildPick, wildBite);
// the first registration of a house crate keeps its owner (farm5's person 937: a shopper registering it again flipped the owner under the books).
// Run: node tests/frontier_housefood.mjs [townId]   (makes a year-100 sim: some minutes)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {markNearEat, foodCellOf, stockHouses} from "../src/game/frontier/match/nearwork.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";
import {GOOD_ITEM} from "../src/game/frontier/world/goods.js";
import {inventoryOver} from "../src/game/inventory.js";
import {G, Q} from "../src/game/frontier/v9/data.js";
import {ITEM} from "../src/game/items.js";
import {kill} from "../src/game/frontier/v9/sim.js";

const TOWN = process.argv[2] === undefined ? undefined : Number(process.argv[2]), TICK_S = 0.25, FIRST_FRAMES_DAYS = 0.01 /* a few frames of the first morning: enough for the bodies to exist */, FOODS = ["grain", "fish", "bread"];
const GRANT_UNITS = 5 /* grain granted to one member of a few houses: the town's households hold little food at year 100 (a logged founding grant, invented, not approved by the owner; only this check sends it) */, MATE_UNITS = 3;

// H0 the first registration of a house crate keeps its owner (no sim needed)
{
  const desk = new PackDesk({g: {crateSlots: () => undefined}}), cell = {x: 1, y: 2, z: 3}; // an unopened crate: no slots, empty
  desk.registerHouseCrate(cell, 937, 937); desk.registerHouseCrate(cell, 938, 937); // a housemate of the same household
  assert.deepEqual(desk.houseCrates.get("1,2,3"), {owner: 937, household: 937}, "H0 a later shopper of the same household does not flip the owner");
  desk.registerHouseCrate(cell, 612, 612); // the head of ANOTHER household in the house: the crate is shared, nobody's store alone
  assert.equal(desk.houseCrates.has("1,2,3"), false, "H0 a second household head makes the crate shared"); assert.ok(desk.sharedCrates.get("1,2,3").has(937), "H0 the first head has a share"); assert.ok(desk.houseShared.has("1,2,3"));
  console.log("ok H0 the first registration of a house crate keeps its owner; a second household head makes it shared");
}

const head = await makeNearTown({townId: TOWN}), {rt} = head, world = head.sim.world;
await runNearDays(head, FIRST_FRAMES_DAYS, {tick: TICK_S});
const TOWN_ID = [...rt.avatars.entries.values()][0].town.id;
const housesNow = () => { // the houses as the people live in them now (people marry and move: a list made at the start goes stale)
  const found = new Map();
for (const e of rt.avatars.entries.values()) if (e.places?.homeLot) { const {cell, words} = foodCellOf(rt, e.places.homeLot); if (!cell) continue; (found.get(e.places.homeLot) ?? found.set(e.places.homeLot, {cell, words, entries: []}).get(e.places.homeLot)).entries.push(e); }
  return found;
};
const houses = housesNow();
const marked = await markNearEat(head, [...head.entries].map(e => e.person.id)); // every body's household, as the page's wantedMarks does (a body of an unmarked household that puts into a crate is refused: v9/packs.js packDown)
const storeUnits = (id, good) => Math.floor((world.npcs[id].hold[G[good]] + 1e-6) / Q);
const crateUnits = (cell, good) => inventoryOver(rt.g.crateSlots(cell.x, cell.y, cell.z)).count(GOOD_ITEM[good]);
const shareUnits = (h, good) => [...rt.packs.sharedCrates.get(`${h.cell.x},${h.cell.y},${h.cell.z}`).keys()].reduce((s, p) => s + rt.packs.shareOf(h.cell, p, good), 0); // every share in the crate, the dead's too
const sharesOf = (person, good) => [...rt.packs.sharedCrates.values()].reduce((s, crate) => s + (crate.get(person)?.get(good) ?? 0), 0); // a person's store is ONE store: his shares in every crate (larder, field crate) add up to it
const ownUnits = (person, good) => [...rt.packs.houseCrates].filter(([k, c]) => c.owner === person && !rt.packs.sharedCrates.has(k)).reduce((s, [k]) => { const [x, y, z] = k.split(",").map(Number); return s + inventoryOver(rt.g.crateSlots(x, y, z)).count(GOOD_ITEM[good]); }, 0); // items in the person's own single-owner crates (the shopper's tool crate): in his store, not in any share
const drift = () => [...housesNow().values()].flatMap(h => FOODS.flatMap(good => [
  ...h.entries.filter(e => world.npcs[e.person.id].alive && storeUnits(e.person.id, good) !== sharesOf(e.person.id, good) + ownUnits(e.person.id, good)).map(e => `person ${e.person.id} ${good}: store ${storeUnits(e.person.id, good)} shares (all crates) ${sharesOf(e.person.id, good)} own crates ${ownUnits(e.person.id, good)}`),
  ...(shareUnits(h, good) !== crateUnits(h.cell, good) ? [`house at ${h.cell.x},${h.cell.z} ${good}: shares ${shareUnits(h, good)} crate ${crateUnits(h.cell, good)}`] : [])]));
console.log(`  ${houses.size} houses have a crate for food (` + [...new Set([...houses.values()].map(h => h.words ?? "larder is a container"))].join(" | ") + ")");

const granted = [...houses.values()].filter(x => x.entries.length > 1).slice(0, 3);
for (const h of granted) await rt.sim.command({kind: "founding_grant", person: h.entries[0].person.id, good: "grain", qty: GRANT_UNITS});
const storesBefore = FOODS.map(good => world.npcs.filter(n => n.alive && n.town === TOWN_ID).reduce((s, n) => s + n.hold[G[good]], 0));
let arrived = [];
for (const h of houses.values()) arrived.push(...(await rt.packs.stockHouse(h.cell, h.entries.map(e => e.person.id))).arrived);
await rt.packs.settle();
const storesAfter = FOODS.map(good => world.npcs.filter(n => n.alive && n.town === TOWN_ID).reduce((s, n) => s + n.hold[G[good]], 0));
assert.deepEqual(storesAfter, storesBefore, "H1 stocking moves and makes no food: the stores are what they were");
assert.deepEqual(drift(), [], "H2 after entry every share equals its person's store and the crate equals the shares");
const withFood = [...houses.values()].filter(h => FOODS.some(good => crateUnits(h.cell, good) > 0));
assert.ok(withFood.length >= 2, "H2b some households hold food at all");
console.log(`ok H1 H2 ${withFood.length} of ${houses.size} households hold food as real items (${arrived.map(a => `${a.units} ${a.good}`).join(", ")} put in), the town's stores unchanged`);
assert.deepEqual((await rt.packs.stockHouse(withFood[0].cell, withFood[0].entries.map(e => e.person.id))).arrived, [], "H3 stocking a household twice puts nothing more in");

// H4 a member eats from the crate: his own share first, then his household's; never another household's
{
  const h = granted[0], e = h.entries[0], actor = rt.stalls.actorOf(e), id = e.person.id, good = "grain";
  assert.equal(rt.packs.houseFood(id).goods[good] ?? 0, h.entries.filter(m => rt.packs.householdFor(m.person.id) === rt.packs.householdFor(id)).reduce((s, m) => s + rt.packs.shareOf(h.cell, m.person.id, good), 0), "H4a houseFood counts the shares of his own household");
  const c0 = crateUnits(h.cell, good), s0 = storeUnits(id, good), mine0 = rt.packs.shareOf(h.cell, id, good);
  assert.ok(mine0 >= 1, "setup: the first person of the house holds grain");
  assert.equal(rt.packs.eatFromHouse(actor.inv, good, 1), 1);
  await rt.packs.settle();
  assert.equal(crateUnits(h.cell, good), c0 - 1, "H4b one item left the crate");
  assert.equal(storeUnits(id, good), s0 - 1, "H4c one unit left his store");
  const others = h.entries.filter(m => rt.packs.householdFor(m.person.id) !== rt.packs.householdFor(id)).reduce((s, m) => s + rt.packs.shareOf(h.cell, m.person.id, good), 0);
  const eaten = rt.packs.eatFromHouse(actor.inv, good, c0 + 5);
  await rt.packs.settle();
  assert.equal(eaten, c0 - 1 - others, "H4d he eats no more than his own household's shares hold (another household's grain stays)");
  assert.equal(rt.packs.eatFromHouse(actor.inv, good, 1), 0, "H4e nothing left of his to eat");
  assert.deepEqual(drift(), [], "H4f still no drift");
  console.log(`ok H4 ${e.person.name} ate ${eaten + 1} ${good} from the house crate (another household's ${others} stayed), crate, shares and stores agree`);
}

// H5 a wild pick: booked from the bush to the pack, then eaten; an item with no register throws
{
  const e = [...rt.avatars.entries.values()].find(m => m.mob?.body), actor = rt.stalls.actorOf(e), bush = {x: 0, y: 0, z: 0};
  rt.packs.wildPick(actor.inv, "berries", 3, bush, 2);
  rt.packs.wildBite(actor.inv, "berries");
  await rt.packs.settle();
  assert.equal(rt.packs.told(actor.inv, "berries"), 0, "H5a three picked, three eaten: nothing rides in the pack");
  assert.throws(() => rt.packs.wildPick(actor.inv, "glow_stew", 1, bush), /not an item the sim keeps a register for/, "H5b an item with no book throws");
  assert.throws(() => rt.packs.wildBite(actor.inv, "berries"), /holds fewer/, "H5c a bite of what the pack does not hold throws");
  console.log("ok H5 wildPick and wildBite book a pick and two meals; an unbooked item and an empty pack throw");
}

// H6 days later (the marked households: the sim feeds, bakes and rots nothing of them) the crate still equals the stores; what the sim far-made for them arrived in the crate and is counted per day
const DAYS = 2;
await runNearDays(head, DAYS, {tick: TICK_S});
await rt.packs.settle();
for (const {day, arrived: far} of head.farMade ?? []) console.log(`  day ${day}: far-made for a near household: ${far.length ? far.map(a => `${a.units} ${a.good} (person ${a.person})`).join(", ") : "nothing"}`);
console.log(`  ${marked.length} people marked eaten by their bodies; far-made units over ${DAYS} days: ${(head.farMade ?? []).reduce((s, d) => s + d.arrived.reduce((t, a) => t + a.units, 0), 0)}`);
assert.deepEqual(drift(), [], "H6 after near days the crate equals the stores for every household");
console.log("ok H6 shares == stores and crate == shares for every household after " + DAYS + " near days");

// H8 a near day of the marked people: every meal they are served is a real item of their larder (booked by eatFromHouse), and none is read from the town's stock
{
  const emergent = rt.avatars.emergent, mealAt = emergent.mealAtHome.bind(emergent), eatFrom = rt.packs.eatFromHouse.bind(rt.packs), markedNow = () => head.sim.world.nearEaters ?? {};
  const BREAD_GRANT = 6 /* loaves granted to the first person of four houses: the larders hold grain only, which nobody is served (grain is no meal), so without bread no meal is read from a larder (a logged founding grant, invented, not approved by the owner) */;
  for (const h of [...housesNow().values()].slice(0, 4)) await rt.sim.command({kind: "founding_grant", person: h.entries[0].person.id, good: "bread", qty: BREAD_GRANT});
  await stockHouses(rt, new Set(Object.keys(markedNow()).map(Number)));
  let fromLarder = 0, fromTownStock = 0, bites = 0;
  emergent.mealAtHome = e => { const meal = mealAt(e); if (meal && markedNow()[e.person.id]) { if (meal.house) fromLarder++; else fromTownStock++; } return meal; };
  rt.packs.eatFromHouse = (...args) => { const n = eatFrom(...args); bites += n; return n; };
  let inherited = 0, orphaned = 0, orphanedWithHeir = 0; const stock = rt.packs.stockHouse.bind(rt.packs);
  rt.packs.stockHouse = async (...args) => { const out = await stock(...args); inherited += out.inherited.reduce((s, a) => s + a.units, 0); orphaned += out.orphaned.reduce((s, a) => s + a.units, 0); orphanedWithHeir += out.orphaned.filter(a => rt.packs.heirsOf.get(a.person).length).reduce((s, a) => s + a.units, 0); return out; }; // orphaned: the last call's count over every crate (the dead's items no heir took over)
  await runNearDays(head, 2, {tick: TICK_S});
  await rt.packs.settle();
  emergent.mealAtHome = mealAt; rt.packs.eatFromHouse = eatFrom; rt.packs.stockHouse = stock;
  assert.ok(bites > 0, "H8c somebody ate a loaf of a larder");
  const deadShareUnits = withHeirs => [...rt.packs.sharedCrates.values()].reduce((s, crate) => s + [...crate].filter(([p]) => !world.npcs[p].alive && (rt.packs.heirsOf.get(p)?.length > 0) === withHeirs).reduce((t, [, goods]) => t + [...goods.values()].reduce((u, n) => u + n, 0), 0), 0), pending = deadShareUnits(true);
  assert.equal(deadShareUnits(false), 0, "H8d no heirless dead person's food stays in a larder (it was dropped on the ground: food exists once)");
  assert.equal(orphanedWithHeir, 0, "H8e nothing of a dead person with a living heir was dropped on the ground: it stays in his larder as the heirs' estate");
  assert.equal(fromTownStock, 0, "H8a no meal of a marked person is read from the town's stock");
  assert.deepEqual(drift(), [], "H8b after the meals the crate, shares and stores still agree");
  console.log(`ok H8 two near days: ${fromLarder} meals read from a larder, ${bites} items eaten from larders, ${fromTownStock} meals read from the town's stock; the dead left ${inherited} units to heirs (their shares in the crate where the items lie: no new item made) and ${orphaned} units of heirless dead dropped on the ground at the larder (of them ${orphanedWithHeir} had a living heir), ${pending} units of dead with a living heir stay in his larder as the heirs' estate (pending, not fetched); units with no place (larder full): ${(head.farMade ?? []).reduce((s, d) => s + d.overflow.reduce((t, o) => t + o.units, 0), 0)} over all days so far`);
}

// H7 a store that does not fit the larder (a farmer household's far-made year): the crate is filled to its slots, the rest stays in the store only and is reported, nothing throws or is dropped
{
  const SLOT_MAX = 64 /* items in a stack */, HUGE = 3000 /* grain: more than 27 slots of 64 */, h = [...housesNow().values()].find(x => x.entries.length > 1), p = h.entries[0].person.id;
  await rt.sim.command({kind: "founding_grant", person: p, good: "grain", qty: HUGE});
  const {arrived: got, overflow} = await rt.packs.stockHouse(h.cell, h.entries.map(e => e.person.id));
  const over = overflow.filter(o => o.person === p && o.good === "grain").reduce((s, o) => s + o.units, 0);
  assert.ok(over > 0, "H7a the huge store does not fit");
  // the items in his own single-owner crates (the tool crate of a shopper) are in his store too and in no share: the larder makes no copy of them (packdesk.js stockHouse inOwnCrates)
  assert.equal(storeUnits(p, "grain") - ownUnits(p, "grain") - rt.packs.shareOf(h.cell, p, "grain"), over, "H7b what is not in the crate is exactly the overflow, still in the store");
  assert.equal(shareUnits(h, "grain"), crateUnits(h.cell, "grain"), "H7c the shares still equal the crate");
  console.log(`ok H7 ${HUGE} grain granted: ${over} stay in the store only (the crate is full), ${got.reduce((s, a) => s + a.units, 0)} went in`);
}

// H9 a member of a house lives in another town now (a marriage, a move): crate_stock does not refuse the house, his share items leave the crate, his store keeps the units (the food went with him), the others' shares stay
{
  const h = [...housesNow().values()].find(x => x.entries.length > 1 && x.entries.some(e => world.npcs[e.person.id].alive && sharesOf(e.person.id, "grain") > 0)), mover = h.entries.find(e => world.npcs[e.person.id].alive && sharesOf(e.person.id, "grain") > 0), id = mover.person.id;
  const others = h.entries.filter(e => e !== mover && world.npcs[e.person.id].alive), shareBefore = sharesOf(id, "grain"), storeBefore = storeUnits(id, "grain"), crateBefore = crateUnits(h.cell, "grain"), otherShares = others.map(e => sharesOf(e.person.id, "grain"));
  const elsewhere = world.towns.find(t => t.alive && t.id !== TOWN_ID);
  world.npcs[id].town = elsewhere.id; // the sim's own move of a person is a marriage; the books must follow whichever way it came
  const done = await rt.packs.stockHouse(h.cell, h.entries.map(e => e.person.id), TOWN_ID);
  assert.equal(sharesOf(id, "grain"), 0, "H9a the mover has no share left in any crate");
  assert.equal(crateUnits(h.cell, "grain"), crateBefore - shareBefore, "H9b his share items left the crate (" + shareBefore + " grain)");
  assert.equal(storeUnits(id, "grain"), storeBefore, "H9c his store keeps the units: nothing was made or lost");
  assert.deepEqual(others.map(e => sharesOf(e.person.id, "grain")), otherShares, "H9d the others' shares are what they were");
  assert.equal(done.departed.filter(d => d.person === id && d.good === "grain").reduce((s, d) => s + d.units, 0), shareBefore, "H9e the move is reported as departed");
  console.log(`ok H9 a member who lives in another town now: ${shareBefore} grain left the crate with his share, his store keeps it, the house is stocked without a refusal`);
}

// H10 (mind13, market13: pack_down to "other" refused, "owner is another living person in the same town": the registered owner of a workplace crate is DEAD, person 639 in Ashglade) a crate of an owner who died or left passes by a booked event at the new day
{
  const PLANKS = 4, key = h => `${h.cell.x},${h.cell.y},${h.cell.z}`, plankItem = GOOD_ITEM.plank, used = new Set();
  const clean = () => [...housesNow().values()].find(h => !used.has(key(h)) && crateUnits(h.cell, "plank") === 0 && h.entries.some(e => world.npcs[e.person.id].alive)); // a house with no planks in its crate: the test makes it the workplace crate of one owner (its food shares are dropped from the registry; H10 is the last block)
  const crateOf = h => inventoryOver(rt.g.crateSlots(h.cell.x, h.cell.y, h.cell.z)), planks = h => crateOf(h).count(plankItem);
  const setup = (owner, h) => { used.add(key(h)); rt.packs.sharedCrates.delete(key(h)); crateOf(h).add(ITEM[plankItem], PLANKS); world.npcs[owner].hold[G.plank] += PLANKS * Q; rt.packs.registerHouseCrate(h.cell, owner, owner); };
  const adults = () => [...rt.avatars.entries.values()].map(e => e.person.id).filter(id => world.npcs[id].alive);
  const [ownerA, heirA, ownerB, ownerC] = adults().filter(id => world.npcs[id].town === TOWN_ID).slice(0, 4);
  const hA = clean(), dropped0 = []; const drop = rt.g.drop.bind(rt.g); rt.g.drop = (...args) => { dropped0.push(args); return drop(...args); };
  // A the owner dies and has an heir: the items stay, the heir's share takes them over
  assert.ok(hA, "H10 a clean house exists");
  Object.assign(world.npcs[ownerA], {spouse: heirA, kids: []}); Object.assign(world.npcs[heirA], {spouse: ownerA, kids: []});
  setup(ownerA, hA); world.npcs[heirA].hold[G.plank] = 0;
  kill(world, world.npcs[ownerA], "old age");
  const doneA = await rt.packs.passCrates(TOWN_ID);
  const passedA = doneA.passed.filter(p => p.at === key(hA)); assert.equal(passedA.length, 1, "H10a the crate of the dead owner passed"); assert.deepEqual(passedA[0].to, [heirA]);
  assert.equal(planks(hA), PLANKS, "H10b no item was made or lost");
  assert.equal(rt.packs.sharedCrates.get(key(hA)).get(heirA).get("plank"), PLANKS, "H10c the heir's share holds the planks");
  assert.ok(world.npcs[heirA].hold[G.plank] >= PLANKS * Q, "H10d the heir's store holds them (the sim bequeathed the dead's store)");
  assert.equal(rt.packs.houseCrates.has(key(hA)), false, "H10e the dead owner's registration is gone");
  // B the owner dies with no heir: the sim put his store on the ground of the town, so the items leave the crate and lie on the ground at it
  const hB = clean(); assert.ok(hB, "H10 a second clean house exists");
  Object.assign(world.npcs[ownerB], {spouse: -1, kids: [], mother: -1, father: -1}); setup(ownerB, hB);
  kill(world, world.npcs[ownerB], "old age");
  const doneB = await rt.packs.passCrates(TOWN_ID);
  assert.deepEqual(doneB.dropped.filter(d => d.at === key(hB)).map(d => [d.from, d.goods.plank]), [[ownerB, PLANKS]], "H10f the heirless estate was dropped");
  assert.equal(planks(hB), 0, "H10g the items left the crate"); assert.ok(dropped0.some(d => d[0] === plankItem && d[1] === PLANKS), "H10h and lie on the ground at it");
  // C the owner lives in another town now: the items stay his share
  const hC = clean(); assert.ok(hC, "H10 a third clean house exists"); setup(ownerC, hC);
  world.npcs[ownerC].town = world.towns.find(t => t.alive && t.id !== TOWN_ID).id;
  const doneC = await rt.packs.passCrates(TOWN_ID);
  assert.deepEqual(doneC.passed.filter(p => p.at === key(hC)).map(p => [p.from, p.to.length]), [[ownerC, 0]], "H10i the crate of the owner who left passed with no heir");
  assert.equal(rt.packs.sharedCrates.get(key(hC)).get(ownerC).get("plank"), PLANKS, "H10j the items stay his share"); assert.equal(planks(hC), PLANKS);
  rt.g.drop = drop;
  console.log(`ok H10 a crate of an owner who died (with an heir: ${PLANKS} planks pass to his share, none made; without: dropped on the ground) or left town (stays his share) passes at the new day, no refusal`);
}

// H11 (main: make a wrong harness fail at its first put) a person the sim does not mark near_eat cannot put into a crate: the far sim would draw the store the items are booked in
{
  const id = Object.keys(head.sim.world.nearEaters ?? {}).map(Number).find(p => world.npcs[p].alive && world.npcs[p].town === TOWN_ID), put = (person, crate) => rt.sim.command({kind: "pack_down", person, good: "grain", qty: 1, to: "store", ...(crate ? {crate: true} : {}), at: [0, 0, 0]});
  world.npcs[id].hold[G.grain] += Q;
  await rt.sim.command({kind: "pack_up", person: id, good: "grain", qty: 1, from: "store", at: [0, 0, 0]});
  await rt.sim.command({kind: "near_eat", person: id, on: false});
  await assert.rejects(put(id, true), /person \d+ puts into a crate but is not marked near_eat/, "H11a an unmarked person's put into a crate is refused, naming him and the missing mark");
  await rt.sim.command({kind: "pack_down", person: id, good: "grain", qty: 1, to: "store", crate: true, settled: false, at: [0, 0, 0]}); // a body made a moment ago (the page's sync has not had its turn yet) is not refused
  await rt.sim.command({kind: "pack_up", person: id, good: "grain", qty: 1, from: "store", at: [0, 0, 0]});
  await rt.sim.command({kind: "near_eat", person: id, on: true});
  await put(id, true);
  console.log(`ok H11 person ${id} unmarked: his put into a crate is refused with the missing mark named; marked: the same put is booked`);
}

// H12 (leak1, Glenrock day 1: "the share of person 801 holds 39 grain more than his store") a kit grant draws grain from a store whose units are real crate items: those items leave the crate with the grant, so shares and store stay equal
{
  const h = [...housesNow().values()].find(x => x.entries.some(e => world.npcs[e.person.id].alive && sharesOf(e.person.id, "grain") >= 2)), id = h.entries.find(e => world.npcs[e.person.id].alive && sharesOf(e.person.id, "grain") >= 2).person.id;
  const shareBefore = sharesOf(id, "grain"), allCrates = () => [...rt.packs.sharedCrates.keys()].reduce((sum, k) => { const [x, y, z] = k.split(",").map(Number); return sum + crateUnits({x, y, z}, "grain"); }, 0), crateBefore = allCrates(), storeBefore = storeUnits(id, "grain"), TAKE = 2;
  const {granted} = await rt.sim.command({kind: "pack_up", person: id, good: "grain", qty: TAKE, from: "store", upto: true, at: [0, 0, 0]});
  const out = rt.packs.takeFromShares(id, "grain", granted);
  assert.equal(granted, TAKE, "H12a the sim granted the kit's grain"); assert.equal(out, TAKE, "H12b the items came out of his share");
  assert.equal(sharesOf(id, "grain"), shareBefore - TAKE, "H12c his share fell by the grant"); assert.equal(allCrates(), crateBefore - TAKE, "H12d and the crates lost those items");
  assert.equal(storeUnits(id, "grain"), storeBefore - TAKE, "H12e his store fell by the same: share and store agree");
  console.log(`ok H12 a kit grant of ${TAKE} grain to person ${id}: ${TAKE} items left his larder share, share ${shareBefore} -> ${sharesOf(id, "grain")}, store ${storeBefore} -> ${storeUnits(id, "grain")}`);
}

// H13 (boundary probe, Glenrock day 3: "the share of person 993 holds 182 grain more than his store") a farmer's grain lies as items in his OWN single-owner crate (his field crate, booked as a put to his store): the new day's stockHouse must not make those units again as larder items, else the same grain exists twice and a take from the field crate leaves a share with no store
{
  const shared = [...housesNow().values()].filter(x => rt.packs.sharedCrates.has(`${x.cell.x},${x.cell.y},${x.cell.z}`)), hA = shared.find(x => x.entries.some(e => world.npcs[e.person.id].alive)), hB = shared.find(x => x !== hA);
  const id = hA.entries.find(e => world.npcs[e.person.id].alive && world.npcs[e.person.id].town === TOWN_ID).person.id, OWN = 3, /* a member who lives in another town now (alive, "away") has his shares released by stockHouse (H9): not a person for this check */ keyB = `${hB.cell.x},${hB.cell.y},${hB.cell.z}`;
  rt.packs.sharedCrates.delete(keyB); // hB's crate is the person's own single-owner crate for this check (hB's people hold no food here: H13 is the last block)
  const larderB = inventoryOver(rt.g.crateSlots(hB.cell.x, hB.cell.y, hB.cell.z)); for (const good of FOODS) larderB.remove(GOOD_ITEM[good], larderB.count(GOOD_ITEM[good])); // the food its housemates' deleted shares had put there is nobody's own: only the person's OWN grain is in it for this check
  larderB.add(ITEM[GOOD_ITEM.grain], OWN); world.npcs[id].hold[G.grain] += OWN * Q; rt.packs.registerHouseCrate(hB.cell, id, id);
  const shareBefore = sharesOf(id, "grain"), notInCrates = storeUnits(id, "grain") - ownUnits(id, "grain") - shareBefore, done = await rt.packs.stockHouse(hA.cell, hA.entries.map(e => e.person.id), TOWN_ID); // the store may hold more grain than his own crate: only THAT rest is made in the larder
  assert.equal(done.arrived.filter(a => a.person === id && a.good === "grain").reduce((s, a) => s + a.units, 0), notInCrates, "H13a the grain in his own crate is not made again in the larder (only the grain of the store that lies in no crate is)");
  assert.equal(sharesOf(id, "grain"), shareBefore + notInCrates, "H13b his larder share grew by that rest only");
  console.log(`ok H13 ${OWN} grain in person ${id}'s own single-owner crate: the larder makes no copy of it`);
  // H15 (kernel14; Glenrock 716 day 1 and nearwork 406: "the share of person X holds N more than his store"; every case: the farmer's seed kit drew the store, and the grain was items in his own single-owner field crate, which the draw left lying there: one unit twice, in his pack and in the crate)
  const crateBeforeB = crateUnits(hB.cell, "grain"), draw = sharesOf(id, "grain") + OWN, {granted} = await rt.sim.command({kind: "pack_up", person: id, good: "grain", qty: draw, from: "store", upto: true, at: [0, 0, 0]}), out = rt.packs.takeFromShares(id, "grain", granted);
  assert.equal(granted, draw, "H15a the sim granted the kit's grain"); assert.equal(out, draw, "H15b the items came out of his larder share AND his own crate");
  assert.equal(crateUnits(hB.cell, "grain"), crateBeforeB - OWN, "H15c his own single-owner crate lost the items the kit drew");
  await rt.packs.stockHouse(hA.cell, hA.entries.map(e => e.person.id), TOWN_ID); // old code: throws "holds 3 grain more than his store"
  console.log(`ok H15 a kit draw of ${draw} grain from person ${id}: ${OWN} of them left his own single-owner crate, the next stockHouse finds the books equal`);
}

// H14 (boundary probe, Glenrock day 4: "the share of person 615 holds 1 bread more than his store": his household was unmarked, the sim's bakeLoaves drew his store, the crate items stayed) a person whose near_eat mark comes off hands his share items back: they leave the crates, his store keeps the units
{
  const h = [...housesNow().values()].find(x => x.entries.some(e => world.npcs[e.person.id].alive && rt.packs.sharedCrates.has(`${x.cell.x},${x.cell.y},${x.cell.z}`) && sharesOf(e.person.id, "grain") > 0)), id = h.entries.find(e => world.npcs[e.person.id].alive && sharesOf(e.person.id, "grain") > 0).person.id;
  const shareBefore = sharesOf(id, "grain"), storeBefore = storeUnits(id, "grain");
  const released = rt.packs.releaseShares(id);
  assert.equal(sharesOf(id, "grain"), 0, "H14a no share is left"); assert.equal(released.filter(r => r.good === "grain").reduce((s, r) => s + r.units, 0), shareBefore, "H14b the release is reported");
  assert.equal(storeUnits(id, "grain"), storeBefore, "H14c his store keeps the units"); assert.equal(rt.packs.houseFood(id), null, "H14d the desk knows no larder of his");
  console.log(`ok H14 person ${id}'s near_eat mark comes off: ${shareBefore} grain left the crates with his share, his store keeps ${storeBefore}`);
}
