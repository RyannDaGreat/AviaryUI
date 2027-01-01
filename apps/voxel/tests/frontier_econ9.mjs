// econ9's pure rules for the far economy (switches farmField, toolUses, scarceCap, and the tab rule of spec 7.23). Run: node tests/frontier_econ9.mjs
import {yearWheat, cellsOf, takeable, ringOf, radiusOf, walkShare} from "../src/game/frontier/v9/fields.js";
import {beliefOf, willExtend, tabAsk} from "../src/game/frontier/v9/tabrule.js";
import {unitsValue, strikeOre, keptWorth, noteUnfilled} from "../src/game/frontier/v9/sim.js";
import {iterations} from "../src/game/frontier/index.js";
import {moneyOf} from "../src/game/frontier/v9/index.js";
import {linesValue, appraise, goodsWantedIn} from "../src/game/frontier/v9/shopsync.js";
import {ID, J, G, FARM_FIELD, TOOL_USES, MIND, toolLifeOf, toolWearOf} from "../src/game/frontier/v9/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const throws = (fn, label) => { let threw = false; try { fn(); } catch (e) { threw = true; } check(threw, label); };
const near = (a, b) => Math.abs(a - b) < 1e-3;
check(ringOf({id: 2, biome: "desert"})[4] === 103, "ringOf: a desert town has the boxed table (103 cells in all)");
check(near(radiusOf([57, 95, 103, 103, 103], 28.5), 12.5) && radiusOf([57, 95, 103, 103, 103], 500) === 400, "radiusOf: nearest first, linear between ring edges, last edge past the pool");
ID.v9.farmRing2 = 1;
check(ringOf({id: 2, biome: "desert"})[3] === 1848 && ringOf({id: 3, biome: "snow"})[0] === 3819, "ringOf with farmRing2: a desert town reaches 1848 cells at 200 blocks, snow town 3 (odd id) has 3819 within 25");
ID.v9.farmRing2 = 0;
check(near(walkShare(40), 0.02525) && near(walkShare(400), 0.25253) && walkShare(1e9) === 1, "walkShare: round trip at 4.4 blocks a second out of a 720 s day, at most 1");
check(near(yearWheat({old: 100, recent: [], walk: 0.25}), 195), "yearWheat: the walk comes out of the work day");

check(near(yearWheat({old: 100, recent: [[5, 20]]}), 280), "yearWheat: 100 old cells at 2.6 + 20 new at 1.0 = 280");
check(near(yearWheat({old: 0, recent: [[0, 45]]}), 45), "yearWheat: a first-year field of 45 new cells gives 45");
check(near(yearWheat({old: FARM_FIELD.cap, recent: []}), 122 * 2.6), "yearWheat: a full field gives cap x 2.6 = 317");
ID.v9.farmFieldD = 1;
check(near(yearWheat({old: 90, recent: []}), 216) && near(yearWheat({old: 74, recent: [[5, 10]]}), 74 * 2.4 + 10), "yearWheat with farmFieldD: 90 old cells give 216; 74 old + 10 new give 187.6");
ID.v9.farmFieldD = 0;
check(cellsOf({old: 100, recent: [[5, 20]]}) === 120, "cellsOf adds old and recent");

const reg = [{owner: 1, head: 9, f: {old: 10, recent: [], last: 0}}, {owner: 3, head: 8, f: {old: 50, recent: [], last: 0}}, {owner: 4, head: 7, f: {old: 80, recent: [], last: 10}}];
check(takeable(reg, {id: 1, head: 9}, 10).owner === 1, "takeable: a farmer keeps his own field");
check(takeable(reg, {id: 2, head: 9}, 10).owner === 1, "takeable: an heir (same household) takes the household's idle field before a bigger one");
check(takeable(reg, {id: 2, head: 5}, 10).owner === 3, "takeable: a stranger takes the biggest idle field");
check(takeable(reg, {id: 2, head: 5}, 11) !== null && takeable([reg[2]], {id: 2, head: 5}, 10) === null, "takeable: a field worked today is not free");

const stranger = beliefOf({tie: 0, kin: false, kept: 0, broken: 0}), friend = beliefOf({tie: 0.5, kin: false, kept: 3, broken: 0});
check(near(stranger.p, 0.5) && stranger.f === 0, "beliefOf: a stranger is a coin flip");
check(near(friend.p, 5 / 6) && friend.f === 0.5, "beliefOf: a friend who repaid 3 times");
check(willExtend({p: 0.5, f: 0, owed: 0, v: 30, s: 30}).extend && !willExtend({p: 0.5, f: 0, owed: 100, v: 30, s: 30}).extend, "willExtend: a stranger's small tab on surplus goods is allowed, a big one is not");
check(willExtend({p: 0.5, f: 0.5, owed: 900, v: 30, s: 0}).extend, "willExtend: a friend with p + f >= 1 gets any tab");
check(!willExtend({p: 0.5, f: 0, owed: 0, v: 30, s: 0}).extend, "willExtend: food the creditor needs (s 0) does not go to a stranger");
check(willExtend({p: 0.67, f: 0, owed: 958, v: 100, s: 100, kin: true, need: true}).extend && !willExtend({p: 0.67, f: 0, owed: 958, v: 100, s: 100, kin: true}).extend, "willExtend (main 12-31, Dunfell: Clara Brannock refused twice by Agnes Stone, who held bread): hungry kin get food on the tab whatever they owe; the same kin buying something else are judged by the risk");
check(willExtend({p: 0.5, f: 0.5, owed: 958, v: 100, s: 0, need: true}).extend && !willExtend({p: 0.5, f: 0.2, owed: 958, v: 100, s: 100, need: true}).extend, "willExtend: a hungry close friend (tie 0.5 or more) is fed on the tab, a hungry acquaintance with a big debt and a stranger are still refused");

check(near(unitsValue(16, 0.05, 87, 4), 68.15), "unitsValue: only the lacking units get the scarcity price");
check(near(unitsValue(2, Infinity, 9.4, 4), 18.8), "unitsValue: no cap = all at scarcity");

ID.v9 = {...ID.v9, toolUses: 0};
check(toolLifeOf({job: J.farmer}) === MIND.toolLife && toolWearOf({job: J.farmer, dayCells: 5}) === 1, "toolUses off: life in work-days, one a day");
ID.v9.toolUses = 1;
check(toolLifeOf({job: J.farmer}) === TOOL_USES && toolWearOf({job: J.farmer, dayCells: 5.5}) === 5.5 && toolLifeOf({job: J.smith}) === MIND.toolLife, "toolUses on: a farmer's hoe is 130 cells, wears by cells tilled; other trades unchanged");

const B = {id: 4, alive: true, town: 0, ties: {9: 0.5}, cr: {9: {kept: 3, broken: 0}}, mother: -2, father: -2, spouse: -2}, A = {id: 9, alive: true, town: 0, ties: {}, cr: {}, mother: -2, father: -2, spouse: -2};
const world = {towns: [{alive: true, id: 0}], npcs: {4: B, 9: A}, tabs: {"4>9": {d: -90000, since: 1}}};
ID.v9.tabs = 1;
const friendAsk = tabAsk(world, {kind: "tab_ask", town: 0, debtor: 9, creditor: 4, centi: 30, floorCenti: 30});
check(friendAsk.ok === true && friendAsk.why.numbers.owed === 90000 && friendAsk.words === "", "tabAsk: a friend (p .83 + f .5 >= 1) gets any tab, even food the keeper needs and 900 copper already owed");
const strangerAsk = tabAsk({...world, tabs: {}}, {kind: "tab_ask", town: 0, debtor: -1, creditor: 4, centi: 30, floorCenti: 0});
check(strangerAsk.ok && strangerAsk.why.numbers.p === 0.5 && strangerAsk.why.numbers.risk === 15 && strangerAsk.words === "", "tabAsk: the traveller (player, id -1) is a stranger: p .5, surplus 30 centi goes on the tab, risk 15");
const owingAsk = tabAsk({...world, tabs: {"-1>4": {d: 100, since: 1}}}, {kind: "tab_ask", town: 0, debtor: -1, creditor: 4, centi: 30, floorCenti: 0});
check(!owingAsk.ok && owingAsk.words.length > 0, "tabAsk: a stranger who already owes 1 copper is refused a second sub-copper entry (risk .5 x 130 = 65 > 30)");
throws(() => tabAsk({...world, tabs: {}}, {kind: "tab_ask", town: 0, debtor: 4, creditor: 4, centi: 30, floorCenti: 0}), "tabAsk: nobody asks themselves");

// ONE value of a good (market9 finding): the answer a villager gives a seller is the bid of his own order.
check(linesValue([{units: 1, bid: 0.3}, {units: 1, bid: 0.12}], 2) === 42 && linesValue([{units: 1, bid: 0.07}], 1) === 7 && linesValue([{units: 2, bid: 0.5}], 3) === 150, "linesValue: best bids first, .07 is 7 centi, units past the lines at the lowest bid");
{
  ID.v9.ledger.on = 0; ID.v9.stallSync = 1; ID.v9.packs = 1; ID.v9.tabs = 1;
  const sim = iterations.v9.create("t-onevalue"), w = sim.world;
  let found = null;
  for (let day = 0; day < 240 && !found; day++) {
    sim.step(1);
    for (const t of w.towns.filter(x => x.alive)) {
      for (const [id, lines] of goodsWantedIn(w, t.id)) {
        const n = w.npcs[id], line = lines.find(l => l.bid > 0 && l.bid < 1 && l.units >= 1);
        if (n?.alive && line) { found = {n, line, t}; break; }
      }
      if (found) break;
    }
  }
  check(!!found, "a villager with a sub-copper order for a non-food good exists within 20 years' first days (found " + (found ? found.line.good + " bid " + found.line.bid : "none") + ")");
  if (found) {
    const {n, line, t} = found, centi = Math.round(line.bid * 100);
    sim.command({kind: "shop_open", town: t.id, person: n.id});
    const yes = appraise(w, n, line.good, 1, 0, centi), no = appraise(w, n, line.good, 1, 0, centi + 1);
    check(yes.ok === true || /I only|I have no use/.test(yes.words), "appraise: an offer equal to the order's bid (" + centi + " centi) is not called too dear (" + JSON.stringify(yes) + ")");
    check(no.ok === false, "appraise: one centi above the bid is refused (" + JSON.stringify(no) + ")");
  }
}

// farMint: miners strike ore into coin; money (moneyOf) stays constant because the struck metal is counted in w.minted.
{
  const sim = iterations.v9.create("t-mint"), w = sim.world, t = w.towns[0], n = w.living.find(p => p.alive && p.town === t.id), m0 = moneyOf(w), coin0 = n.coin;
  t.price[G.ore] = 3;
  const cheap = strikeOre(w, t, n, 250);
  check(cheap.units === 2 && cheap.coin === 20 && n.coin === coin0 + 20 && w.minted === 20, "strikeOre: ore at 3 coin a unit, 250 centi of ore struck into 2 units = 20 coin in the purse, w.minted 20");
  check(moneyOf(w) === m0, "farMint: moneyOf is constant (" + m0 + ") while coin is struck");
  t.price[G.ore] = 15;
  check(strikeOre(w, t, n, 500).units === 0 && n.coin === coin0 + 20, "strikeOre: ore at 15 coin a unit (above the 10 a strike gives) is not struck");
  ID.v9.farMint = 0;
}

// listHeld: a household lists what its stores hold beyond a year of need, for every good, whoever made it (a near worker's felled logs, a miner's stone). Needs market=1.
{
  const {reserveOf, listHeld} = await import("../src/game/frontier/v9/heldlist.js");
  const {poolsOf} = await import("../src/game/frontier/v9/sim.js");
  const {Q} = await import("../src/game/frontier/v9/data.js");
  const sim = iterations.v9.create("t-listheld"), w = sim.world, t = w.towns[0], res = w.living.filter(p => p.alive && p.town === t.id);
  const pools = poolsOf(w, res), pool = pools.all[0], n = pool.members[0], stock0 = t.stock[G.wood], held0 = n.hold[G.wood];
  const keep = reserveOf(pool, G.wood, p => 30);
  check(keep > 0, "reserveOf: a household needs wood over the coming year (" + keep / Q + " units)");
  n.hold[G.wood] += 50 * Q; n.hold[G.stone] += 20 * Q;
  const woodHeld = n.hold[G.wood] + pool.members.filter(m => m !== n).reduce((s, m) => s + m.hold[G.wood], 0);
  const listed = listHeld(w, t, pools), claim = g => t.claims[g].filter(c => c[0] === n.id).reduce((s, c) => s + c[1], 0);
  check(listed > 0 && claim(G.stone) >= 20 * Q, "listHeld: 20 stone (and what the house held) held by a household that needs none are listed on the stall (" + claim(G.stone) / Q + ")");
  check(claim(G.wood) > 0 && claim(G.wood) <= 50 * Q && n.hold[G.wood] + claim(G.wood) >= held0, "listHeld: logs above a year of the household's wood need are listed, the need stays (" + claim(G.wood) / Q + " listed)");
  check(t.stock[G.stone] >= 20 * Q && t.stock[G.wood] === stock0 + claim(G.wood), "listHeld: the town's stock rises by what is listed (a listing is stock)");
  w.living.forEach(p => { if (p.alive) p.hold = p.hold.map(() => 0); });
}

// unitsFix: each value from its own meaning (loan = the tab credit period, a month of meals, a season of scouting, fades with a half-life of a year); switching it off restores them.
{
  const {UNITS_FIX, UNITS_OLD, FADE_PER_DAY, decayOf} = await import("../src/game/frontier/v9/data.js");
  check(UNITS_FIX.loanDays === 24 && UNITS_FIX.scoutDays === 3 && UNITS_FIX.comfortDays === 1, "UNITS_FIX: loanDays 24 (the tab credit period), scoutDays 3, comfortDays 1");
  check(near(FADE_PER_DAY ** 12, 0.5) && near(UNITS_FIX.dangerDecay, FADE_PER_DAY), "FADE_PER_DAY: halves in 12 sim days (a year): 0.944 a sim day");
  check(decayOf(0.97) === 0.97, "decayOf: unchanged with unitsFix off");
  ID.v9.unitsFix = 1; check(near(decayOf(0.97), FADE_PER_DAY), "decayOf: the half-year fade with unitsFix on"); ID.v9.unitsFix = 0;
  check(UNITS_OLD.toolLife === 120 && UNITS_OLD.loanDays === 120, "UNITS_OLD keeps the values as written (toolLife 120, loanDays 120)");
}

// settleRule: the settling-in wait is the longer of one pay cycle and (pay CV / hurdle)^2; going back to a trade held before has no wait.
{
  const {settleDaysOf} = await import("../src/game/frontier/v9/mind.js");
  const {setJob} = await import("../src/game/frontier/v9/sim.js");
  check(settleDaysOf({payVar: [0.25], jobPay: [1]}, J.farmer) === 12, "settleDaysOf: a farmer with pay CV 0.5 waits a pay cycle, 12 days (the CV wait is 4)");
  check(near(settleDaysOf({payVar: [1], jobPay: [1]}, J.farmer), 16), "settleDaysOf: pay CV 1 and hurdle .25: 16 days, more than a cycle");
  check(settleDaysOf({jobPay: [1]}, J.farmer) === 12 && settleDaysOf({jobPay: Array(20).fill(1)}, J.woodcutter) === 1, "settleDaysOf: no spread kept yet: a farmer's cycle 12, any other trade 1");
  ID.v9.settleRule = 1;
  const sim = iterations.v9.create("t-settle"), w = sim.world, t = w.towns[0], n = w.living.find(p => p.alive && p.town === t.id);
  setJob(w, t, n, J.woodcutter, true); check(n.jobFresh === true, "setJob: the first time in a trade it is new (jobFresh)");
  setJob(w, t, n, J.farmer, true); setJob(w, t, n, J.woodcutter, true); check(n.jobFresh === false, "setJob: going back to a trade held before is not new (no wait)");
  ID.v9.settleRule = 0;
}

// bodyHunger (spec 7.25): food pool, work share, health 1, death only of damage. Pure rules, then a world with the switch on.
{
  const {drainOf, workShareOf, nextFood, mealsAsked, foodAfter, deathChance, bodyStats, FOOD_MAX} = await import("../src/game/frontier/v9/bodyhunger.js");
  check(near(drainOf(1), 25 / 5.36) && near(drainOf(3), 3 * 25 / 5.36), "drainOf: a full pool of 25 empties in 5.36 days at k1 (4.664 a day), 3x at k3");
  check(workShareOf(25, drainOf(1)) === 1 && workShareOf(3, drainOf(1)) === 0 && near(workShareOf(5, drainOf(1)), 2 / drainOf(1)), "workShareOf: full at 25, none at the stop level 3, linear between");
  check(nextFood(FOOD_MAX, 0, drainOf(1)) === FOOD_MAX && near(nextFood(10, 0.5, drainOf(1)), 10 - 0.5 * drainOf(1)) && nextFood(2, 1, drainOf(1)) === 0, "nextFood: a fed day keeps the pool, a missed half day costs half a drain, never below 0");
  check(near(deathChance(0), 1 - Math.exp(-0.001 * 24)) && deathChance(1) > deathChance(0), "deathChance: all day at home is the home rate; outdoors is more");
  check(mealsAsked(1, 25, drainOf(1), true) === 1 && near(mealsAsked(1, 0, drainOf(1), true), 1 + 25 / drainOf(1)) && mealsAsked(1, 0, drainOf(1), false) === 1, "mealsAsked: a full pool asks a normal day, an empty one a day and the 25 points back, off: a day");
  check(near(foodAfter(25, 1, 1, drainOf(1)), 25) && near(foodAfter(10, 0.5, 1, drainOf(1)), 10 - 0.5 * drainOf(1)) && near(foodAfter(0, 1 + 25 / drainOf(1), 1, drainOf(1)), 25), "foodAfter: a normal day keeps the pool, half a day costs half a drain, the asked refill restores it to 25");
  ID.v9.bodyHunger = 1; ID.v9.hungerRate = 3;
  const sim = iterations.v9.create("t-body"), w = sim.world;
  Object.assign(bodyStats, {adultDays: 0, lostDays: 0, hp1Days: 0, deathsHp1: 0});
  sim.step(12 * 15);
  const starved = w.events.filter(e => e.kind === "died" && e.data.cause === "starvation").length;
  check(starved === 0, "bodyHunger: nobody dies of starvation (" + starved + ") over 15 years at k3");
  check(bodyStats.adultDays > 0 && bodyStats.lostDays >= 0 && bodyStats.hp1Days >= bodyStats.deathsHp1, "bodyHunger: adult days " + bodyStats.adultDays + ", work lost " + bodyStats.lostDays.toFixed(1) + " days, hp1 days " + bodyStats.hp1Days + ", deaths at hp1 " + bodyStats.deathsHp1);
  ID.v9.bodyHunger = 0; ID.v9.hungerRate = 0;
}

// keepMarginal: kept units beyond the household's need are worth what the marginal unit sold for, not the town price.
{
  check(near(keptWorth(500, 200, 2, 0), 4) && near(keptWorth(500, 200, 2, 0.5), 5.5) && near(keptWorth(500, 900, 2, 0), 10), "keptWorth: units up to the need at the price, beyond it at the marginal sale price (4, 5.5, 10)");
  ID.v9.keepMarginal = 1;
  const sim = iterations.v9.create("t-keepm");
  sim.step(12 * 3);
  check(sim.world.towns.some(t => t.alive), "keepMarginal: a world runs 3 years with the switch on");
  check(near(keptWorth(500, 200, 2, 0, 100), 6) && near(keptWorth(500, 200, 2, 0, 900), 10), "keptWorth: a bid still waiting for 1 unit keeps 1 unit at the price (6), bids for all of it keep all (10)");
  { const t = {askedToday: [500, 100], mk: {units: [300, 100]}}; noteUnfilled(t); check(t.unfilled[0] === 200 && t.unfilled[1] === 0 && t.mkSeen[0] === 300, "noteUnfilled: 500 asked, 300 sold = 200 unfilled; all sold = 0"); }
  ID.v9.keepMarginal = 0;
}

if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all econ9 checks passed");
