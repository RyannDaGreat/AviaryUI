// The live check of the market on a v9 town played NEAR (match/neartown.js: real v9 sim at year 100, real blocks of its plan, real bodies, the stall, pack, shop and sell desks of the runtime, the stall, shop and stow duties), one game day at tick 0.1 s.
// N1 the day: every shopper walks to the stall or the seller, is within reach at the deal, the purchase moves real packs, the walk home ends in a put into the REAL house crate block (its slots hold the goods), no desk fails, nothing drops.
// N2 the real pack of a body and the sim's pack are the same at every look: the sim's w.packs equals what the pack desk told it, and the body's items less the open stall's equal that (theory6 bar MK3b).
// N3 the player's sale to a villager: the units are in the REAL pack in the same step, w.packs agrees, the villager walks home and the crate holds them; a sale of stone is refused in the villager's words and moves nothing (the wants view carries food only: job 3 widens it).
// N4 a door seller that walks on: the shopper's place follows the seller (followSeller), the duty's spot is read again each frame.
// Run: node tests/frontier_neartown.mjs   (about a minute)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {ITEM} from "../src/game/items.js";
import {packHeld} from "../src/game/frontier/v9/packs.js";
import {appraise} from "../src/game/frontier/v9/shopsync.js";
import {Q, G} from "../src/game/frontier/v9/data.js";
import {GOOD_ITEM} from "../src/game/frontier/world/goods.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {followSeller, unitsFor} from "../src/game/frontier/world/stallbuy.js";
import {keeperReached} from "../src/game/actor/stall.js";

const SEED = "frontier-6", TOWN = 2, TICK_S = 0.1, FOODS = ["grain", "fish", "bread"], CHECK_EVERY_TICKS = 50, SALE_ASK = 5, DEAR_ASK = 1e6 /* copper: far above any bid, so the villager answers with what he would give */, STONE_UNITS = 3, MAX_SALE_SECONDS = 600;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** Query. The crate cell of a person's house (the tool post's block: stallbuy.js stow). @param {object} e @returns {{x: number, y: number, z: number}} */
const crateOf = e => { const t = housePlaces(e.places.homeLot).tool; return {x: Math.floor(t.x), y: Math.floor(t.y), z: Math.floor(t.z)}; };
/** Query. The units of an item the crate block holds now. @param {object} head @param {{x: number, y: number, z: number}} cell @param {string} key @returns {number} */
const inCrate = (head, cell, key) => (head.rt.g.containers.get(`${cell.x},${cell.y},${cell.z}`) ?? []).reduce((n, s) => n + (s?.id === ITEM[key] ? s.n : 0), 0);
/** Query. Where the sim's pack and the real pack of a person disagree, as words; "" when they agree (N2). The open stall's own items are not "pack of p": a keeper's items less the told ones are the stall's. */
function packWords(head, e) {
  const {rt, sim} = head, actor = rt.stalls.actorOf(e), w = sim.world, out = [];
  for (const good of FOODS) {
    const simUnits = packHeld(w, e.person.id, G[good]) / Q, told = rt.packs.told(actor.inv, good), real = actor.inv.count(GOOD_ITEM[good]), stall = rt.stalls.open.get(e.person.id)?.good === good;
    if (Math.abs(simUnits - told) > 1e-6) out.push(`${e.person.name} ${good}: sim pack ${simUnits}, told ${told}`);
    if (!stall && real !== told) out.push(`${e.person.name} ${good}: real pack ${real}, told ${told}`);
  }
  return out.join("; ");
}

const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head;
console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people`);

await test("N1 + N2 one game day at tick 0.1 s: shoppers walk, buy within reach, walk home and put into the real crate; packs agree", async () => {
  const deals = [], trips = new Map(), disagree = [], seen = {cmds: 0}, startedAt = new Map();
  let ticks = 0;
  const onTick = h => {
    ticks++;
    for (; seen.cmds < head.commandLog.length; seen.cmds++) {
      const {cmd, clock} = head.commandLog[seen.cmds];
      if (cmd.kind !== "stall_deal") continue;
      const b = rt.avatars.entries.get(cmd.buyer), k = rt.avatars.entries.get(cmd.keeper), buyerActor = rt.stalls.actorOf(b), keeperActor = rt.stalls.actorOf(k);
      deals.push({buyer: cmd.buyer, keeper: cmd.keeper, good: cmd.good, units: cmd.units, coin: cmd.coin, clock, walked: Math.hypot(buyerActor.body.x - (startedAt.get(cmd.buyer)?.x ?? NaN), buyerActor.body.z - (startedAt.get(cmd.buyer)?.z ?? NaN)), reach: keeperReached(keeperActor, [buyerActor.body.x, buyerActor.body.y + 1.6, buyerActor.body.z]), pack: buyerActor.inv.count(GOOD_ITEM[cmd.good]), told: rt.packs.told(buyerActor.inv, cmd.good), simPack: packHeld(head.sim.world, cmd.buyer, G[cmd.good]) / Q});
    }
    for (const e of rt.avatars.entries.values()) if (e.mob && e.day && currentOf(e.day)?.duty === "shop" && !startedAt.has(e.person.id)) startedAt.set(e.person.id, {x: e.mob.body.x, z: e.mob.body.z, clock: rt.clock});
    if (ticks % CHECK_EVERY_TICKS === 0) for (const e of rt.avatars.entries.values()) if (e.mob) { const words = packWords(head, e); if (words) disagree.push(`${(rt.clock * 24).toFixed(2)}h ${words}`); }
  };
  await runNearDays(head, 1, {tick: TICK_S, onTick});
  const count = {}; for (const row of head.commandLog) count[row.cmd.kind] = (count[row.cmd.kind] ?? 0) + 1;
  console.log("  commands", JSON.stringify(count), "| failed trips:", JSON.stringify(head.rt.shop.said));
  for (const d of deals) console.log(`  deal ${(d.clock * 24).toFixed(2)}h ${rt.avatars.entries.get(d.buyer).person.name} bought ${d.units} ${d.good} for ${d.coin} copper from ${rt.avatars.entries.get(d.keeper).person.name}; buyer walked ${d.walked.toFixed(1)} blocks from where the trip began; in reach ${d.reach}; real pack ${d.pack}, told ${d.told}, sim pack ${d.simPack}`);
  assert.ok(deals.length > 0, "the day had at least one sale");
  assert.ok(deals.every(d => d.reach), "every buyer was within the keeper's reach at the deal");
  assert.ok(deals.every(d => d.pack >= d.units && Math.abs(d.simPack - d.told) < 1e-6), "the real pack held the goods in the same step and the sim's pack equals what the desk told");
  assert.deepEqual(disagree.slice(0, 5), [], "sim pack, told and real pack agree at every look");
  assert.equal(rt.shop.failed.size + rt.stalls.failed.size, 0, "no desk failed");
  assert.deepEqual(head.dropped, [], "nothing was dropped on the ground");
  const stowed = head.commandLog.filter(r => r.cmd.kind === "pack_down" && r.cmd.to === "store");
  assert.equal(stowed.length, deals.length - [...rt.shop.carrying.keys()].length, "every deal's goods but those still carried at day's end were put into the house crate");
  const byCell = new Map();
  for (const {cmd} of stowed) { const e = rt.avatars.entries.get(cmd.person), cell = crateOf(e), k = `${cell.x},${cell.y},${cell.z}`; byCell.set(k, {cell, good: cmd.good, units: (byCell.get(k)?.units ?? 0) + cmd.qty}); }
  for (const {cell, good, units} of byCell.values()) assert.ok(inCrate(head, cell, GOOD_ITEM[good]) >= units, `the crate block at ${cell.x},${cell.y},${cell.z} holds the ${units} ${good} put in`);
  console.log(`  ${stowed.length} puts into ${byCell.size} real crate blocks; still carried at the end of the day: ${rt.shop.carrying.size}`);
});

await test("N3 the player sells bread to a villager and is refused for stone", async () => {
  /** Query. The whole copper this villager says he would give for the bread his household needs: the counter-offer to a dear ask, 0 when his bread is worth under a copper (the sim's default switches have no price floor, so many villagers value bread under a copper and a sale is in whole copper). */
  const offerOf = x => Number(/would give (\d+) coin/.exec(appraise(head.sim.world, head.sim.world.npcs[x.person.id], "bread", unitsFor(x.person.wants.meals, "bread", Infinity), DEAR_ASK).words)?.[1] ?? 0);
  let e; // a villager who wants food, has a body, is not at a stall, and would give at least a copper for the bread
  for (let s = 0; s < MAX_SALE_SECONDS && !e; s++) { await runNearDays(head, 1 / rt.g.ages.daySeconds, {tick: 1}); e = [...rt.avatars.entries.values()].find(x => x.mob?.body && x.person.wants?.meals > 0 && !rt.shop.carrying.has(x.person.id) && !/asleep|stall/.test(x.mob.doing ?? "") && offerOf(x) > 0); }
  assert.ok(e, "someone who wants food is about");
  const SALE_UNITS = unitsFor(e.person.wants.meals, "bread", Infinity), actor = rt.stalls.actorOf(e), b = actor.body, id = e.person.id, bread0 = actor.inv.count("bread"), w = head.sim.world;
  head.player.stand(b.x + 0.5, b.y, b.z);
  head.player.inv.addQuietly(ITEM.bread, SALE_UNITS); head.player.inv.addQuietly(ITEM.cobble, STONE_UNITS);
  const coinBefore = w.npcs.reduce((n, p) => n + p.coin, 0);
  const refused = await rt.sells.sell(id, "stone", STONE_UNITS, SALE_ASK);
  console.log("  stone:", refused);
  assert.ok(/no|not|cannot|want/i.test(refused) && head.player.inv.count("cobble") === STONE_UNITS && actor.inv.count("cobble") === 0, "a stone sale moves nothing");
  const words = await rt.sells.sell(id, "bread", SALE_UNITS, offerOf(e));
  console.log("  bread:", words);
  assert.ok(/^Sold/.test(words), "the bread sale went through: " + words);
  assert.equal(actor.inv.count("bread"), bread0 + SALE_UNITS, "the villager's REAL pack holds the units in the same step");
  assert.equal(packHeld(w, id, G.bread) / Q, rt.packs.told(actor.inv, "bread"), "w.packs equals the pack desk's told");
  assert.equal(packWords(head, e), "", "sim pack equals the real pack");
  assert.equal(head.player.inv.count("bread"), 0);
  head.player.stand(-1e7, 0, -1e7);
  const cell = crateOf(e), before = inCrate(head, cell, "bread");
  for (let s = 0; s < MAX_SALE_SECONDS && rt.shop.carrying.has(id); s++) await runNearDays(head, 1 / rt.g.ages.daySeconds, {tick: 1});
  assert.ok(!rt.shop.carrying.has(id), "the villager carried it home within " + MAX_SALE_SECONDS + " s");
  const eaten = head.commandLog.filter(r => r.cmd.kind === "pack_down" && r.cmd.to === "eaten" && r.cmd.person === id && r.cmd.good === "bread").reduce((n, r) => n + r.cmd.qty, 0); // a hungry body eats from its pack on the way (day/packmeal.js)
  assert.equal(inCrate(head, cell, "bread") - before + eaten, SALE_UNITS, `the bread is in the crate block or booked as eaten by that person, never lost (crate +${inCrate(head, cell, "bread") - before}, eaten ${eaten})`);
  assert.equal(coinBefore - w.npcs.reduce((n, p) => n + p.coin, 0) > 0, true, "the villager's coin left them for the player (the sim books player_sell)");
});

await test("N4 a door seller who walks on: the shopper's place follows the seller each frame", () => {
  const seller = {mob: {body: {x: 5, z: 7}}}, place = followSeller(seller, "is buying bread from Ann");
  assert.deepEqual(place().spot, [5, 8]); seller.mob.body = {x: 9, z: 2};
  assert.deepEqual(place().spot, [9, 3]); seller.mob = null;
  assert.deepEqual(place().spot, [9, 3], "gone in: the last place seen");
  assert.equal(place.doing, "is buying bread from Ann");
});

console.log(`${passed} passed`);
