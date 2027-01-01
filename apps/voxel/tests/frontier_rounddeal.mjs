// econ20: switch roundDeal (not approved by the owner). A deal's total is rounded to the nearest whole coin, a half rounds up, and the signed remainder is carried to the next deal of the same buyer and seller.
// Off (default): the part of a coin below one is dropped (floor). Run: node tests/frontier_rounddeal.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {wholeCoin, billsAudit} from "../src/game/frontier/v9/economy.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const DAYS = 90, LEAK_TOLERANCE = 1e-6;

check(wholeCoin(3, 0) === 3 && wholeCoin(3, 1) === 3, "10 stone at 0.3 a unit (due 3) is 3 coin off and on");
check(wholeCoin(0.3, 0) === 0 && wholeCoin(0.3, 1) === 0, "one stone at 0.3 is coin 0 either way (the remainder 0.3 is carried)");
check(wholeCoin(0.6, 0) === 0 && wholeCoin(0.6, 1) === 1, "0.6 of a coin: off drops it, on rounds it to 1");
check(wholeCoin(2.5, 1) === 3 && wholeCoin(2.4, 1) === 2, "a half rounds up, below a half rounds down");
check(wholeCoin(-0, 1) === 0 && wholeCoin(-0.5, 1) === 0, "a carry of -0.5 with nothing bought is never a negative payment");

/** Command. A fresh world of the page-like market with the switch set, run DAYS days. Returns the world and its bills audit. */
function run(on) {
  ID.v9.ledger.on = 0; ID.v9.roundDeal = on; ID.v9.partCoin = 0;
  const sim = iterations.v9.create("t-rounddeal"), w = sim.world;
  sim.step(DAYS);
  ID.v9.roundDeal = 0;
  return {w, audit: billsAudit(w)};
}
const on = run(1), off = run(0);
check(on.audit.deals > 0 && on.audit.worth > 0, "on: the market dealt (" + on.audit.deals + " cash deals)");
check(Math.abs(on.audit.leak) < LEAK_TOLERANCE * Math.max(1, on.audit.deals), "on: goods moved = coin paid + carried remainders (leak " + on.audit.leak + ")");
check(off.audit.leak !== undefined && off.audit.deals > 0, "off: the books are kept as before");
console.log(failed ? failed + " FAILED" : "all roundDeal checks passed");
process.exit(failed ? 1 : 0);
