// The live buy of a block for a mend (mend3, not approved by the owner), on a v9 town played NEAR (match/neartown.js, real ShopDesk, PackDesk, StallDesk), tick 0.1 s.
// B1 a household member knows of a hole in his house wall (the player dug a plank block), no pack, no crate of the house holds a plank, the member has coin, another person lists planks: the mend is refused with the words
// "goes to buy plank with their own coin", the shop errand takes the member to the seller, pays in real coin, carries the plank home into the house crate, and the mend (tried again) sets it: the hole closes with the block back.
// Setup is by hand and said so (as tests/frontier_hungerbuy.mjs): the shopper's coin in the sim, the seller's plank claim in the sim town (the sim's ledger is off in near towns). Nothing is paid by a town; the sim is not asked to damage a building.
// Run: node tests/frontier_mend_buy.mjs [--days 2]   (a few minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {attachBuilders} from "../src/game/frontier/match/builders.js";
import {goodOfItem} from "../src/game/frontier/world/mendrun.js";
import {G, Q} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {forSaleOf} from "../src/game/frontier/v9/stallsync.js";
import {itemKeyOfBlock} from "../src/game/frontier/world/crewstock.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {ITEM} from "../src/game/items.js";
import {blocks} from "../src/game/blocks.js";

const argOf = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : Number(process.argv[i + 1]); };
const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, COIN = 200, UNITS = 10, TRACE_EVERY_S = 30, DAYS = argOf("days", 2);

const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt, sim} = head, w = sim.world, DS = rt.g.ages.daySeconds, world = rt.g.world;
console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s`);
attachBuilders(head); // the mender and the site crews (a near town has none): a mend needs rt.mender and rt.sitecrews.spotFor
rt.avatars.emergent.duties.delete("stall"); await Promise.all(rt.stalls.closeAll()); // no stalls but the one this test makes
const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S, onTick: async () => { rt.actors.update(TICK_S); await rt.mender.notice(); }});
const actorOf = e => rt.stalls.actorOf(e);
const crateCell = e => { const t = housePlaces(e.places.homeLot).tool; return {x: Math.floor(t.x), y: Math.floor(t.y), z: Math.floor(t.z)}; };
const crateHolds = (e, key) => { const c = crateCell(e); return (rt.g.containers.get(`${c.x},${c.y},${c.z}`) ?? []).reduce((n, s) => n + (s?.id === ITEM[key] ? s.n : 0), 0); };

const MORNING = 0.3; // day share: people are out at their trades and have bodies (as tests/frontier_hungerbuy.mjs)
while (rt.clock % 1 < MORNING) await play(5);
// the house: a structure with a household of a working-age person with a body, whose wall has a block that a sim good stands for (planks, logs, cobble ...)
const houses = [...rt.mender.structs.values()].filter(s => s.kind === "lot" && s.pair.name === "house" && s.planTown.id === TOWN && rt.mender.householdOf(s).length);
const wallOf = s => { const m = rt.mender.modelOf(s), ground = Math.min(...m.map(b => b[1])); return m.find(b => b[1] === ground + 1 && goodOfItem(itemKeyOfBlock(b[3]) ?? "") && !blocks[b[3]].container && !/door/i.test(blocks[b[3]].name)); };
console.log(`houses with a household: ${houses.length}; with a wall block that has a good: ${houses.filter(h => wallOf(h)).length}`);
const s = houses.find(h => wallOf(h)), entries = rt.mender.householdOf(s).map(p => rt.avatars.entries.get(p.id)).filter(Boolean), buyer = entries.find(e => e.mob && e.person.age >= 18) ?? entries[0];
const seller = [...rt.avatars.entries.values()].find(e => e.town.id === TOWN && e.places.homeLot !== buyer.places.homeLot && e.mob);
const hole = wallOf(s), KEY = itemKeyOfBlock(hole[3]), GOOD = goodOfItem(KEY);
assert.ok(s && buyer, "a house with a household and a block that has a good");
assert.ok(seller, "a house, a buyer and a seller");
console.log(`house ${s.pair.lot.x0},${s.pair.lot.z0}: household ${entries.map(e => e.person.name).join(", ")}; buyer ${buyer.person.name}; seller ${seller.person.name}`);

/** Command. The seller lists PLANK_UNITS planks (a real claim in the sim town) and nobody else sells or wants; planted again whenever the sim day turned the people view. */
function plant() {
  const t = w.towns[seller.town.id], g = G[GOOD];
  if (seller.person.forSale?.some?.(x => x.good === GOOD)) return;
  t.claims.forEach((claims, other) => { for (const c of claims) if (c[0] === seller.person.id) t.stock[other] -= c[1]; t.claims[other] = claims.filter(c => c[0] !== seller.person.id); });
  t.claims[g].push([seller.person.id, UNITS * Q, 1]); t.stock[g] += UNITS * Q;
  for (const other of rt.avatars.entries.values()) { other.person.forSale = null; other.person.wants = null; } // nobody wants anything by the sim: the household shops by itself for wood (seen: Mara bought 3 logs at 1.2 h), and this test is about the mend
  seller.person.forSale = forSaleOf(w, w.npcs[seller.person.id]);
}
for (const e of entries) for (const c of rt.actors.mends.sourcesOf(s, e)) { const held = (rt.g.containers.get(`${c.x},${c.y},${c.z}`) ?? []).filter(x => x?.id === ITEM[KEY]); if (held.length) console.log(`    crate ${c.x},${c.y},${c.z} of ${e.person.name} holds ${KEY}: ${JSON.stringify(held)}`); }
for (const e of entries) w.npcs[e.person.id].coin = COIN; plant(); // every member of the house has coin: any of them may be the one who goes to buy
assert.equal(crateHolds(buyer, KEY), 0, "no plank in the crate of the house");
for (const e of entries) console.log(`    pack of ${e.person.name}: ${actorOf(e).inv.count(KEY)} ${KEY}`);
assert.equal(actorOf(buyer).inv.count(KEY), 0, "no plank in the pack");

const cell = hole.slice(0, 3), was = world.getBlock(...cell), money0 = moneyOf(w), cmd0 = head.commandLog.length;
world.setBlock(...cell, 0); rt.mender.onBlock(cell[0], cell[1], cell[2], was, 0, true); // the player digs the block; a near town has no drop list, so no drop lies at the hole
console.log(`hole ${cell} (${blocks[hole[3]].name}), holes ${s.holes.size}`);

const seen = new Set(), dealt = new Set(); let refusedAt = null, closedAt = null, erranded = null;
const start = rt.clock;
for (let t = 0; t < DAYS * DS && closedAt === null; t++) {
  await play(1); plant();
  for (const r of head.commandLog.slice(cmd0)) if (r.cmd.kind === "stall_deal" && !dealt.has(r)) { dealt.add(r); console.log(`    ${((rt.clock - start) * 24).toFixed(2)} h deal ${JSON.stringify(r.cmd)} errands ${JSON.stringify(entries.map(e => [e.person.name, rt.shop.errandOf(e.person.id)]))}`); }
  // the crate stays emptied until a member of the house has bought: since a15d5ccdd a maker's wood input is the maker's own want, so other villagers stock the house crate by their own errands (seen at 3 h) and the mend would close with no buy
  const householdBought = refusedAt !== null && head.commandLog.slice(refusedAt).some(r => r.cmd.kind === "stall_deal" && entries.some(e => e.person.id === r.cmd.buyer));
  if (!householdBought) for (const e of entries) for (const c of rt.actors.mends.sourcesOf(s, e)) { const slots = rt.g.containers.get(`${c.x},${c.y},${c.z}`) ?? []; slots.forEach((x, i) => { if (x?.id === ITEM[KEY]) { const k = `${c.x},${c.y},${c.z}`; if (!seen.has(k)) { seen.add(k); console.log(`    ${((rt.clock - start) * 24).toFixed(2)} h somebody put ${x.n} ${KEY} in the crate at ${k}; the test takes it out again (this test is about buying)`); } slots[i] = null; } }); } // other villagers stock logs in crates by their own errands; the mend of this test must find none;
  for (const [id, run] of rt.actors.mends.running) run.errand.log.length && (seen.log = JSON.stringify(run.errand.log.map(x => x.label)));
  for (const [id, run] of rt.actors.mends.running) if (run.errand.now && run.errand.now !== seen.last) { seen.last = run.errand.now; console.log(`    step ${id}: ${run.errand.now}; pack ${run.errand.actor.count(KEY)}`); }
  for (const e of entries) { const said = rt.avatars.notes.get(e.person.id); if (said && !seen.has(`${e.person.name} ${said}`)) { seen.add(`${e.person.name} ${said}`); if (refusedAt === null && said.includes(`goes to buy ${GOOD}`)) refusedAt = head.commandLog.length; console.log(`    ${((rt.clock - start) * 24).toFixed(2)} h ${e.person.name} ${said}`); } }
  const err = entries.map(e => rt.shop.errandOf(e.person.id)).find(Boolean); if (err && JSON.stringify(err) !== erranded) { erranded = JSON.stringify(err); console.log(`    ${((rt.clock - start) * 24).toFixed(2)} h errand ${erranded}`); }
  if (!s.holes.size) closedAt = rt.clock;
  if (t % TRACE_EVERY_S === 0) console.log(`    t ${t}s h ${((rt.clock - start) * 24).toFixed(2)} holes ${s.holes.size} told ${s.told.size} mendWhy ${s.mendWhy ? s.mendWhy.length : 0} chars crate planks ${crateHolds(buyer, KEY)} pack ${actorOf(buyer).inv.count(KEY)}`);
}
console.log("    last errand log " + seen.log);
const deals = head.commandLog.slice(refusedAt ?? cmd0).filter(r => r.cmd.kind === "stall_deal" && entries.some(e => e.person.id === r.cmd.buyer)), asked = head.commandLog.slice(cmd0).filter(r => r.cmd.kind === "damage_building");
console.log(`closed after ${closedAt === null ? "never" : ((closedAt - start) * 24).toFixed(2) + " h"}; deals ${JSON.stringify(deals.map(r => [r.cmd.units, r.cmd.good, r.cmd.coin]))}; block now ${blocks[world.getBlock(...cell)].name}; money ${money0} -> ${moneyOf(w)}; words ${JSON.stringify([...seen])}; shop said ${JSON.stringify(rt.shop.said.slice(-3))}`);
assert.ok([...seen].some(x => x.includes(`goes to buy ${GOOD} with their own coin`)) || s.mendWhy?.includes(`goes to buy ${GOOD}`), "the refusal said the member goes to buy the good");
assert.ok(deals.length >= 1, "a stall deal: the buyer bought planks from the seller with real coin");
assert.equal(asked.length, 0, "the sim was not asked to damage a building (no town stock pays)");
assert.ok(closedAt !== null && world.getBlock(...cell) === hole[3], "the hole closed with the model block back");
assert.equal(moneyOf(w), money0, "money is constant");
console.log("frontier_mend_buy: all checks pass");
process.exit(0);
