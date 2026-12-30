// Why a price is what it is (pricewhy.js). Run: node tests/frontier_pricewhy.mjs   Exit code 1 on a failure.
import {shelfFactor, priceParts, priceWhy} from "../src/game/frontier/world/pricewhy.js";
import {GOOD} from "../src/game/frontier/v7/data.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
check(shelfFactor(1) === 1 && shelfFactor(0) === 4, "a shelf at what is wanted is x1, an empty one x4");
check(priceParts({price: 3, stock: 1}) === null && priceWhy("fish", {price: 3, stock: 1}) === null, "no want or level: no reason");
// The parts multiply back to the price, whatever the shelf: usual x shelf x level.
for (const [stock, want, level] of [[4, 4, 1.087], [0, 10, 1], [30, 10, 0.9], [2, 8, 1.3]]) {
  const price = GOOD.bread.base * shelfFactor(stock / want) * level, p = priceParts({price, stock, want, level});
  check(Math.abs(p.usual - GOOD.bread.base) < 0.01, `bread, stock ${stock} of ${want}, level ${level}: the usual price comes back as ${GOOD.bread.base} (${p.usual})`);
}
check(priceWhy("bread", {price: 6.52, stock: 4, want: 4, level: 1.087}).startsWith("Usual price 6. The shelf holds 4 of the 4"), "the sentence names the usual price and the shelf");
console.log(failed ? `${failed} failed` : "frontier pricewhy: ok");
process.exit(failed ? 1 : 0);
