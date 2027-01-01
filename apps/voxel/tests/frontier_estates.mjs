// Frontier v9 estate chests (estates.js, kernel2). E1 claimShares, E2 a heirless death keeps the coin in a named chest (nothing booked outside), claims and custody pass by real acts, the ledger audit stays clean,
// E3 on real runs with the switch on: 0 coin booked outside at a death, money constant, 0 mismatches, 0 violations; and the numbers (coin outflow a year before and after, coin in chests, who takes it).
// Run: node tests/frontier_estates.mjs  (env ESTATE_SEEDS, ESTATE_YEARS)
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, applySwitches} from "../src/game/frontier/v9/data.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {kill, houseIds} from "../src/game/frontier/v9/sim.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {claimShares, estatesDay, goodsShares} from "../src/game/frontier/v9/estates.js";
import {chestOpen} from "../src/game/frontier/v9/pools.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const SEEDS = +(process.env.ESTATE_SEEDS ?? 3), YEARS = +(process.env.ESTATE_YEARS ?? 40);
const v9 = iterations.v9;

// ---- E1
check(JSON.stringify(claimShares(100, [[4, 30], [5, 50]], [8, 9])) === "[[4,30],[5,50],[8,10],[9,10]]", "creditors first, then the kin equally");
check(JSON.stringify(claimShares(20, [[4, 30]], [8])) === "[[4,20]]", "a creditor takes at most what there is");
check(JSON.stringify(claimShares(12, [], [])) === "[[null,12]]" && JSON.stringify(claimShares(11, [], [1, 2])) === "[[1,6],[2,5]]", "no kin: nobody's; the rounding remainder goes to the first");

// ---- E2: a scenario
ID.v9.estateChest = 1;
{
  ID.v9.ledger.on = 0;
  const sim = v9.create("t-estate"), w = sim.world;
  const t = w.towns[0], folk = w.living.filter(n => n.town === t.id && n.alive && n.job >= 0);
  const [dead, creditor, newcomer] = folk;
  dead.spouse = -1; dead.kids = []; dead.mother = dead.father = -1; dead.coin = 40; dead.home = 0; // set up the scenario first: the ledger's opening balance is the world as it is when it starts
  dead.iou = [{to: creditor.id, coin: 15, day: w.day, by: w.day + 30, what: "bread"}];
  startLedger(w, {strict: true, keepEvents: true});
  const led = ledgerOf(w), money = moneyOf(w), outside = w.outside;
  const before = creditor.coin;
  kill(w, dead, "old age");
  const chest = w.pools?.find(p => p.chest);
  check(chest && chest.coin === 40 && chest.custodian === null && chest.name.startsWith("estate of ") && w.outside === outside && moneyOf(w) === money, "a heirless death: the coin is in a named chest with no custodian, nothing went outside, money is constant");
  check(chest.claims[creditor.id] === 15 && chest.claims["-"] === 25, "claims: the creditor 15 (the open debt), nobody 25 (no kin)");
  check(endOfDay(w).length === 0 && led.unheld.days === 0, "the audit is clean and a chest with no custodian is not unheld coin (it lies in its house)");
  creditor.town = t.id; estatesDay(w);
  check(creditor.coin === before + 15 && chest.claims[creditor.id] === 0 && chest.coin === 25, "the creditor in town collects their share (custody and claim both to them)");
  check(endOfDay(w).length === 0, "the audit is clean after the claim");
  // the next household takes the house: the newcomer's home becomes the chest's house
  const idx = houseIds(t).indexOf(chest.chest.house), purse = newcomer.coin;
  check(chest.chest.house !== null && idx >= 0, "the chest lies in the dead person's house (building " + chest.chest.house + ")");
  newcomer.home = idx; newcomer.away = -1; newcomer.town = t.id; newcomer.alive = true;
  estatesDay(w);
  const taken = led.byKind.get("pool_out:estate_taken");
  check(newcomer.coin === purse + 25 && taken?.sum === 25 && !w.pools.some(p => p.chest), "the household that took the house takes what was nobody's (custody without a claim, booked estate_taken) and the empty chest is closed");
  check(endOfDay(w).length === 0 && moneyOf(w) === money, "the audit is clean and the money is constant at the end of the scenario");
}

// ---- E2g: heirless goods stay in the chest
check(JSON.stringify(goodsShares([0, 300], [[4, 3]], [8], [1, 2])) === "[[1,4,150],[1,8,150]]", "goods: a creditor takes goods worth what is still owed, the kin the rest");
check(JSON.stringify(goodsShares([100], [], [], [1])) === "[[0,null,100]]" && JSON.stringify(goodsShares([101], [], [1, 2], [1])) === "[[0,1,51],[0,2,50]]", "goods: no kin means nobody's; the rounding remainder goes to the first of the kin");
{
  ID.v9.ledger.on = 0;
  const sim = v9.create("t-estate"), w = sim.world;
  const t = w.towns[0], folk = w.living.filter(n => n.town === t.id && n.alive && n.job >= 0);
  const [dead, creditor, newcomer] = folk;
  dead.spouse = -1; dead.kids = []; dead.mother = dead.father = -1; dead.coin = 10; dead.home = 0;
  dead.iou = [{to: creditor.id, coin: 15, day: w.day, by: w.day + 30, what: "bread"}];
  const BREAD = 300, WOOD = 200;
  dead.hold.fill(0); dead.hold[G.bread] = BREAD; dead.hold[G.wood] = WOOD;
  startLedger(w, {strict: true, keepEvents: true});
  const led = ledgerOf(w), stock0 = t.stock[G.bread], ground0 = t.stock[G.wood];
  kill(w, dead, "old age");
  const chest = w.pools.find(p => p.chest);
  check(t.stock[G.bread] === stock0 && t.stock[G.wood] === ground0 && dead.hold[G.bread] === 0, "heirless goods do NOT go onto the town's ground stock (it is unchanged)");
  const valueOf = holds => holds.reduce((s, [g, q]) => s + q / Q * t.price[g], 0), claimedBy = id => Object.entries(chest.gclaims).map(([g, m]) => [+g, m[id] ?? 0]);
  check(Math.abs(valueOf(claimedBy(creditor.id)) - 5) < 1e-6 && Object.entries(chest.gclaims).every(([g, m]) => Math.abs(Object.values(m).reduce((s, q) => s + q, 0) - [BREAD, WOOD][[G.bread, G.wood].indexOf(+g)]) < 1e-6), "the creditor's claim is worth what the coin left owed (15 - 10 = 5 coin at the town's prices); every good's claims add up to what the dead held");
  check(endOfDay(w).length === 0 && led.violations.count === 0, "the audit is clean with goods in the chest");
  creditor.town = t.id; const ownsBefore = [G.bread, G.wood].map(g => [g, creditor.hold[g]]), claimed = claimedBy(creditor.id);
  estatesDay(w);
  check(ownsBefore.every(([g, q], i) => Math.abs(creditor.hold[g] - q - claimed.find(c => c[0] === g)[1]) < 1e-6) && endOfDay(w).length === 0, "the creditor in town collects their goods (custody and claim)");
  const idx = houseIds(t).indexOf(chest.chest.house), wood0 = newcomer.hold[G.wood];
  newcomer.home = idx; newcomer.away = -1; newcomer.town = t.id; newcomer.alive = true;
  estatesDay(w);
  check(chest.custodian === newcomer.id && newcomer.hold[G.wood] - wood0 > 0 && newcomer.hold[G.wood] - wood0 <= WOOD && led.byKind.get("estate_taken_goods")?.n > 0, "the household that took the house takes the goods that were nobody's (booked estate_taken_goods)");
  check(endOfDay(w).length === 0 && led.violations.count === 0, "the audit is clean at the end of the goods scenario");
}

// ---- E2c: a stranger opens a chest (event only: nothing in the sim does this)
{
  ID.v9.ledger.on = 0;
  const sim = v9.create("t-estate"), w = sim.world, t = w.towns[0];
  const [dead, creditor, stranger] = w.living.filter(n => n.town === t.id && n.alive && n.job >= 0);
  dead.spouse = -1; dead.kids = []; dead.mother = dead.father = -1; dead.coin = 40; dead.home = 0; dead.hold.fill(0); dead.hold[G.bread] = 300;
  dead.iou = [{to: creditor.id, coin: 15, day: w.day, by: w.day + 30, what: "bread"}];
  startLedger(w, {strict: true, keepEvents: true});
  const led = ledgerOf(w), money = moneyOf(w), coin0 = stranger.coin, bread0 = stranger.hold[G.bread];
  kill(w, dead, "old age");
  const chest = w.pools.find(p => p.chest), owedBread = chest.gclaims[G.bread][creditor.id], nobodysBread = chest.gclaims[G.bread]["-"];
  const got = chestOpen(w, chest, stranger);
  check(got.coin === 25 && stranger.coin === coin0 + 25 && chest.claims[creditor.id] === 15 && chest.coin === 15, "a stranger opening the chest takes the coin that is nobody's (25) and not the creditor's 15");
  check(Math.abs(stranger.hold[G.bread] - bread0 - nobodysBread) < 1e-6 && chest.gclaims[G.bread][creditor.id] === owedBread, "and the goods that are nobody's, not the creditor's");
  check(endOfDay(w).length === 0 && led.violations.count === 0 && moneyOf(w) === money && led.byKind.get("pool_out:chest_opened")?.sum === 25, "the audit is clean, money constant, booked as chest_opened");
}

// ---- E3: real runs, switch off against on
let goodsIn = 0, goodsClaimed = 0, goodsTaken = 0, differ = 0, offOut = 0, onOut = 0, chestCoin = 0, claimed = 0, custody = 0, taken = 0, mism = 0, viol = 0, moneyDrift = 0, outsideEstate = 0, deathsWithChest = 0;
for (let s = 0; s < SEEDS; s++) {
  const seed = "t-estate" + s;
  ID.v9.estateChest = 0; ID.v9.ledger.on = 0;
  const off = v9.create(seed); off.step(YEARS * 12); offOut += off.world.ext.estate ?? 0;
  ID.v9.estateChest = 1; ID.v9.ledger.on = 0;
  const chestOff = v9.create(seed); chestOff.step(YEARS * 12);
  ID.v9.ledger.on = 1;
  const on = v9.create(seed), w = on.world, money0 = moneyOf(w);
  startLedger(w, {strict: true, keepEvents: false});
  on.step(YEARS * 12);
  if (chestOff.hash() !== on.hash()) differ++;
  const led = ledgerOf(w);
  mism += led.mismatches.count; viol += led.violations.count; moneyDrift += Math.abs(moneyOf(w) - money0); outsideEstate += w.ext.estate ?? 0;
  chestCoin += (w.pools ?? []).filter(p => p.chest).reduce((s2, p) => s2 + p.coin, 0);
  claimed += led.byKind.get("pool_out:estate_claimed")?.sum ?? 0; taken += led.byKind.get("pool_out:estate_taken")?.sum ?? 0;
  goodsIn += led.byKind.get("estate_goods")?.sum ?? 0; goodsClaimed += led.byKind.get("estate_claimed_goods")?.sum ?? 0; goodsTaken += led.byKind.get("estate_taken_goods")?.sum ?? 0;
  custody += w.events.filter(e => e.kind === "estate_custody").length; deathsWithChest += w.events.filter(e => e.kind === "estate_chest").length;
}
check(outsideEstate === 0, "with the switch on, 0 coin was booked outside at a death (off: " + offOut + " coin in " + SEEDS + " seeds x " + YEARS + " years = " + (offOut / SEEDS / YEARS).toFixed(1) + " a year per world)");
check(mism === 0 && viol === 0, "the ledger finds 0 mismatches and 0 violations on " + SEEDS + " seeds x " + YEARS + " years with estate chests (" + mism + ", " + viol + ")");
check(differ === 0, "with the switch on, the world is the same with the ledger off and on (" + differ + " seeds differ)");
check(moneyDrift === 0, "money (purses + chests + outside) is constant over the runs (drift " + moneyDrift + ")");
console.log("GOODS (units): put into chests " + (goodsIn / Q).toFixed(0) + "; collected by claimants " + (goodsClaimed / Q).toFixed(0) + "; taken as nobody's " + (goodsTaken / Q).toFixed(0));
console.log("NUMBERS: chests opened " + deathsWithChest + "; coin claimed by claimants " + claimed + "; custody taken by a household " + custody + "; taken as nobody's " + taken + "; coin still in chests at the end " + chestCoin);
console.log(failed ? failed + " FAILED" : "all estate checks passed");
process.exit(failed ? 1 : 0);
