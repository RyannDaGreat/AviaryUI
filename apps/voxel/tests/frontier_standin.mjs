// A household member other than the lister stands at the listing (market8 job 3; not approved by the owner). The sim command stall_open takes `stander` (a member of the lister's household): the goods and the coin
// go into the STANDER's real pack (a real hand-over: the sim's crate and pack are the stander's hands), the sale is the lister's (the coin and the unsold goods go back to the lister's own books at the close).
// H1 the hand-over: the goods are items in the stander's pack, the stall record names the stander, someone of another household is refused. H2 a sale by the player, then the close: the lister has the coin, the unsold goods
// are the lister's listing again, the stander's pack is empty, money constant. Nobody lists stone in this town: the test plants a listing (a claim in the sim's town book) and says so. The stander is put at the stall by the test
// (the duty that sends a household member there is job 4, not built here).
// Run: node tests/frontier_standin.mjs   (about a minute)
import assert from "node:assert/strict";
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {poolsOf} from "../src/game/frontier/v9/sim.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {Q, G} from "../src/game/frontier/v9/data.js";
import {ITEM} from "../src/game/items.js";
import {keeperReached} from "../src/game/actor/stall.js";
import {lotUnits} from "../src/game/frontier/v9/lots.js";
import {STALL_DOING, StallDesk} from "../src/game/frontier/world/stallsale.js";

const SEED = "frontier-6", TOWN = 2, GOOD = "stone", STONE_ITEM = "cobble", LISTED_UNITS = 300 /* more than any lot: the ask of this lister may be a few hundredths of a copper */, ASK_K = 0.1, PLAYER_COPPER = 50, BESIDE = 0.5, SEARCH_SECONDS = 1200, STEP_SECONDS = 1;
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head, desk = rt.stalls, w = head.sim.world, t = w.towns[TOWN];
const living = () => w.living.filter(n => n.alive && n.town === TOWN), entry = n => rt.avatars.entries.get(n.id);
const pair = () => { for (const pool of poolsOf(w, living()).all) { const [a, b] = pool.members.filter(n => entry(n)?.mob?.body && StallDesk.awake(entry(n))); if (a && b) return [a, b]; } return null; };
let found;
for (let s = 0; s < SEARCH_SECONDS && !(found = pair()); s += STEP_SECONDS) await runNearDays(head, STEP_SECONDS / rt.g.ages.daySeconds, {tick: STEP_SECONDS});
assert.ok(found, "two awake members of one household turned up");
const [lister, stander] = found, eS = entry(stander), actor = desk.actorOf(eS), outsider = living().find(n => n.id !== lister.id && !poolsOf(w, living()).of.get(lister.id).members.includes(n));
t.claims[G[GOOD]].push([lister.id, LISTED_UNITS * Q, ASK_K]); t.stock[G[GOOD]] += LISTED_UNITS * Q;
console.log(`${lister.name ?? lister.id} lists ${LISTED_UNITS} ${GOOD} (planted by this test); ${stander.name ?? stander.id} of the same household stands at it`);
const money0 = moneyOf(w), coin0 = lister.coin;

await test("H1 the hand-over: the goods are items in the stander's pack; another household's person is refused", async () => {
  assert.throws(() => head.sim.command({kind: "stall_open", town: TOWN, person: lister.id, good: GOOD, stander: outsider.id}), /not of the household/);
  const before = actor.inv.count(STONE_ITEM);
  await desk.openStall(eS, GOOD, false, lister.id);
  const rec = desk.open.get(lister.id), s = w.stalls.find(x => x.person === lister.id);
  assert.ok(rec && rec.entry === eS, "the open record is the lister's, stood at by the stander");
  assert.equal(s.stander, stander.id, "the sim's stall names the stander");
  assert.equal(rec.crate.count(STONE_ITEM), LISTED_UNITS, "R2: the real goods are in the stall's crate, at the stander's stall");
  assert.equal(actor.inv.count(STONE_ITEM), before, "and none of them is in the stander's pack");
  assert.equal(w.pools.find(p => p.id === s.pool).custodian, stander.id, "the pack pool is the stander's");
});

await test("H2 the player buys a lot from the stander; the close gives the coin and the unsold goods to the lister", async () => {
  eS.mob.doing = STALL_DOING; // the stander is at the post (job 4's duty does this in the day)
  const b = actor.body; head.player.stand(b.x + BESIDE, b.y, b.z);
  assert.ok(keeperReached(actor, rt.g.player.eye), "the player reaches the stander");
  head.player.inv.addQuietly(ITEM.copper_coin, PLAYER_COPPER);
  const k = desk.keeperOf(lister.id), lot = lotUnits(desk.open.get(lister.id).ask);
  assert.ok(k, "the stall of the lister is open to the player");
  const words = await desk.buyKeeperLater(lister.id, lot);
  console.log("  " + words);
  assert.ok(/^Bought/.test(words), words);
  await Promise.all(desk.closeOf(lister.id));
  assert.ok(!desk.open.has(lister.id) && !w.stalls?.some(x => x.person === lister.id), "closed in the desk and in the sim");
  assert.equal(actor.inv.count(STONE_ITEM), 0, "the stander's pack is empty again");
  assert.equal(t.claims[G[GOOD]].find(c => c[0] === lister.id)[1], (LISTED_UNITS - lot) * Q, "the unsold goods are the lister's listing again");
  assert.equal(lister.coin - coin0, 1, "the coin of the sale is the lister's");
  assert.equal(moneyOf(w), money0, "money constant");
  assert.equal(desk.failed.size, 0, "no desk failed");
});

console.log(`${passed} passed`);
