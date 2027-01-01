// econ19: switch leaveTakeBack (not approved by the owner). A person whose job changes away from a trade takes his unsold listing of that trade's good back into his own store: bread when a baker leaves baking, nothing else.
// Off (default): the listing stays on the stall. Run: node tests/frontier_leavetakeback.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, J, Q, ADULT_AGE} from "../src/game/frontier/v9/data.js";
import {listFor} from "../src/game/frontier/v9/market.js";
import {setJob} from "../src/game/frontier/v9/sim.js";
import {ageOf} from "../src/game/frontier/v9/world.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const BREAD_UNITS = 30, GRAIN_UNITS = 20;

/** Command. A fresh world; a grown person of town 0 baker, listing BREAD_UNITS bread and GRAIN_UNITS grain on the stall as theirs; then `change(w, t, n)` runs. Returns what the stall and the store hold before and after. */
function leave(on, change) {
  ID.v9.ledger.on = 0; ID.v9.leaveTakeBack = on;
  const sim = iterations.v9.create("t-leave"), w = sim.world, t = w.towns[0];
  const n = w.living.find(p => p.town === t.id && p.alive && ageOf(w, p) >= ADULT_AGE);
  n.job = J.baker;
  for (const [g, units] of [[G.bread, BREAD_UNITS], [G.grain, GRAIN_UNITS]]) { t.stock[g] += units * Q; listFor(t, n, g, units * Q); }
  const claimOf = g => (t.claims[g].find(c => c[0] === n.id)?.[1] ?? 0) / Q;
  const before = {bread: claimOf(G.bread), grain: claimOf(G.grain), stock: t.stock[G.bread] / Q, hold: n.hold[G.bread] / Q};
  change(w, t, n);
  ID.v9.leaveTakeBack = 0;
  return {before, bread: claimOf(G.bread), grain: claimOf(G.grain), stock: t.stock[G.bread] / Q, hold: n.hold[G.bread] / Q};
}
const toFarmer = (w, t, n) => setJob(w, t, n, J.farmer);
const off = leave(0, toFarmer), on = leave(1, toFarmer);
check(off.bread === BREAD_UNITS && off.hold === off.before.hold, "off: a baker who becomes a farmer keeps his " + BREAD_UNITS + " bread on the stall");
check(on.bread === 0 && on.hold === on.before.hold + BREAD_UNITS && on.stock === on.before.stock - BREAD_UNITS, "on: his bread listing goes into his own store (" + BREAD_UNITS + " units), the stall's stock falls by the same");
check(on.grain === GRAIN_UNITS, "on: his grain listing (not his old trade's good) stays");
const same = leave(1, (w, t, n) => setJob(w, t, n, J.baker));
check(same.bread === BREAD_UNITS, "on: setJob to the same job takes nothing back");
const retire = leave(1, (w, t, n) => { n.job = J.baker; setJob(w, t, n, J.idle, true); });
check(retire.bread === 0 && retire.hold === retire.before.hold + BREAD_UNITS, "on: a baker who goes idle takes his bread back too");
console.log(failed ? failed + " FAILED" : "all leaveTakeBack checks passed");
process.exit(failed ? 1 : 0);
