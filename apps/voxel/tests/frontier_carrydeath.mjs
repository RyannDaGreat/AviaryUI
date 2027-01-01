// econ22: switch roundDeal, carry at death (not approved by the owner). The part-coin tab (n.carry) of a dead person, owed or owing, passes to the first heir (or is forgiven in w.bills.forgiven with no heir
// or when the heir is the other party); no carry stays on a dead record and the bills audit holds. Fails on code without economy.js carryAtDeath. Run: node tests/frontier_carrydeath.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {billsAudit, carryAtDeath, wholeCoin} from "../src/game/frontier/v9/economy.js";
import {kill, estateHeirs} from "../src/game/frontier/v9/sim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const WARM_DAYS = 5, LONG_DAYS = 360, EPS = 1e-9, LEAK_TOLERANCE = 1e-6;
const OWED_BY_DEAD = 0.3, OWED_TO_DEAD = -0.2, OWED_BY_THIRD = 0.4; // tab sizes, each under half a coin as roundDeal leaves them

/**
 * Query. The signed sum of every carry of every person who ever lived. Example: sumCarry({npcs: [{carry: {1: 0.3}}, {carry: {2: -0.1}}]}) // 0.2
 */
const sumCarry = w => w.npcs.reduce((s, n) => s + Object.values(n.carry).reduce((x, c) => x + c, 0), 0);

/** Command. A fresh world with roundDeal on, WARM_DAYS days in. Example: fresh("a") // the sim world */
function fresh(name) { ID.v9.ledger.on = 0; ID.v9.roundDeal = 1; const sim = iterations.v9.create(name); sim.step(WARM_DAYS); return sim.world; }

/** Query. The first living adult with an heir in the world, and three other living people. Example: pickCast(w) // {x, heirs, y, z} */
function pickCast(w) {
  const x = w.npcs.find(n => n.alive && estateHeirs(w, n).length > 0), heirs = estateHeirs(w, x);
  const [y, z] = w.npcs.filter(n => n.alive && n !== x && !heirs.includes(n));
  return {x, heirs, y, z};
}

check(wholeCoin(-1.3, 1) === 0 && wholeCoin(-1.3, 0) === 0, "a deal's coin is never negative, even for a tab the seller owes of more than a coin (an heir can hold such a tab)");
for (const [worth, carry] of [[0.4, -1.3], [0, -0.7], [2.2, -3.1], [0.4, 0.4], [1.7, 0.3]]) { // the clamp keeps the unpaid part on the tab: worth = coin paid + change of the carry, nothing lost or made
  const due = worth + carry, coin = wholeCoin(due, 1), carryAfter = due - coin;
  check(coin >= 0 && Math.abs(worth - (coin + carryAfter - carry)) < EPS, "worth " + worth + " with carry " + carry + ": coin " + coin + ", carry after " + carryAfter.toFixed(2) + " (worth = coin + change of carry)");
}
{ // a death with an heir: the tabs go to the heir, both ways, and the total is the same
  const w = fresh("t-carrydeath-a"), {x, heirs, y, z} = pickCast(w), heir = heirs[0];
  x.carry[y.id] = OWED_BY_DEAD; y.carry[x.id] = OWED_TO_DEAD; z.carry[x.id] = OWED_BY_THIRD;
  const before = sumCarry(w);
  kill(w, x, "test");
  check(Object.keys(x.carry).length === 0, "the dead keeps no carry");
  check(y.carry[x.id] === undefined && z.carry[x.id] === undefined, "nobody keeps a tab with the dead");
  check(Math.abs((heir.carry[y.id] || 0) - OWED_BY_DEAD) < EPS, "what the dead owed y is the heir's tab with y");
  check(Math.abs((y.carry[heir.id] || 0) - OWED_TO_DEAD) < EPS && Math.abs((z.carry[heir.id] || 0) - OWED_BY_THIRD) < EPS, "what y and z held with the dead they now hold with the heir");
  check(Math.abs(sumCarry(w) - before) < EPS && !(w.bills?.forgiven), "nothing was forgiven, the total carry is unchanged");
}
{ // no heir: written off in the books
  const w = fresh("t-carrydeath-b"), {x, y, z} = pickCast(w);
  x.carry[y.id] = OWED_BY_DEAD; z.carry[x.id] = OWED_BY_THIRD;
  const before = sumCarry(w);
  carryAtDeath(w, x, []);
  check(w.bills.forgiven >= OWED_BY_DEAD + OWED_BY_THIRD - EPS && Math.abs(sumCarry(w) + w.bills.forgiven - before) < EPS && Object.keys(x.carry).length === 0, "with no heir both tabs are forgiven in the books (carry + forgiven unchanged)");
}
{ // the heir is the other party: the tab of a person with themself is forgiven
  const w = fresh("t-carrydeath-c"), {x, heirs} = pickCast(w), heir = heirs[0];
  x.carry[heir.id] = OWED_BY_DEAD; heir.carry[x.id] = OWED_TO_DEAD;
  carryAtDeath(w, x, heirs);
  check(heir.carry[heir.id] === undefined && Math.abs(w.bills.forgiven - (OWED_BY_DEAD + OWED_TO_DEAD)) < EPS, "a tab between the dead and the heir is forgiven, the heir has none with themself");
}
{ // a long run: the dead hold no carry and the audit (with forgiven) holds
  ID.v9.ledger.on = 0; ID.v9.roundDeal = 1;
  const sim = iterations.v9.create("t-carrydeath-d"); sim.step(LONG_DAYS); const long = sim.world, audit = billsAudit(long);
  const deadWith = long.npcs.filter(n => !n.alive && Object.keys(n.carry).length > 0).length, deaths = long.npcs.filter(n => !n.alive).length;
  check(deaths > 0 && deadWith === 0, "after " + LONG_DAYS + " days " + deaths + " died, " + deadWith + " of them keep a carry");
  check(Math.abs(audit.leak) < LEAK_TOLERANCE * Math.max(1, audit.deals), "goods moved = coin paid + carried + forgiven (leak " + audit.leak + ", forgiven " + audit.forgiven + ")");
}
ID.v9.roundDeal = 0;
console.log(failed ? failed + " FAILED" : "all carry-at-death checks passed");
process.exit(failed ? 1 : 0);
