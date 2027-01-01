// econ12 (main's order, not approved by the owner): every refused FOOD tab in the far is a logged event tab_refused (keeper, buyer, good, reason, numbers), so refusals can be counted. Before, credit.js tryCredit returned 0 and said nothing.
// Cases: old trust rule refuses a stranger; near tab rule refuses an indebted stranger (numbers in the event); a keeper with no coin has no room; a refusal of a good that is not food logs nothing; a granted tab logs no refusal.
// Run: node apps/voxel/tests/frontier_tabrefused.mjs   (fails on the old code: no event is written)
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q, ADULT_AGE} from "../src/game/frontier/v9/data.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {tryCredit} from "../src/game/frontier/v9/credit.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const QTY = 5 * Q, PRICE = 2, BIG_DEBT = 100, KEEPER_COIN = 1000;
/** Command. A fresh world where keeper B (listing QTY of good g at PRICE, holding `keeperCoin`) meets buyer A with tie `tie` and `owed` coin of IOUs to B; returns {moved, w, B, A, refusals} (the tab_refused events). */
function tabTry(g, tie, owed, keeperCoin = KEEPER_COIN) {
  const w = iterations.v9.create("t-tabrefused").world, t = w.towns[0], adults = w.living.filter(p => p.town === 0 && p.alive && ageOf(w, p) >= ADULT_AGE), B = adults[0], A = adults[1];
  B.coin = keeperCoin; B.ties = {}; B.cr = {}; B.lr[g] = 0; A.ties = {}; A.iou = owed ? [{to: B.id, coin: owed, day: 0, by: 99, what: "grain"}] : []; A.head = A.id; B.head = B.id; A.mother = A.father = A.spouse = B.mother = B.father = B.spouse = -1; A.kids = []; B.kids = []; B.ties[A.id] = tie;
  if (owed) w.credit.out[B.id] = owed;
  const s = {c: [B.id, QTY, 1], who: B, ask: PRICE}; t.claims[g] = [s.c]; t.stock[g] += QTY;
  const moved = tryCredit(w, t, {payers: [A], holder: A, g, kind: "food"}, s, PRICE, QTY);
  return {moved, w, B, A, refusals: w.events.filter(e => e.kind === "tab_refused")};
}
ID.v9.credit.on = 1;
ID.v9.tabCredit = 0;
const old = tabTry(G.grain, 0, 0);
check(old.moved === 0 && old.refusals.length === 1, "old trust rule: a stranger's food tab is refused and logged once");
const ev = old.refusals[0];
check(ev && ev.actors[0] === old.B.id && ev.actors[1] === old.A.id && ev.data.good === "grain" && /trustMin/.test(ev.data.reason), "the event names the keeper, the buyer, the good and the reason: " + (ev && ev.data.reason));
ID.v9.tabCredit = 1;
const indebted = tabTry(G.grain, 0, BIG_DEBT), granted = tabTry(G.grain, 0, 0);
check(indebted.moved === 0 && indebted.refusals.length === 1 && /near tab rule/.test(indebted.refusals[0].data.reason), "near tab rule: an indebted stranger is refused and logged with the rule's reason: " + (indebted.refusals[0] && indebted.refusals[0].data.reason));
check(indebted.refusals[0] && indebted.refusals[0].data.numbers.owed === BIG_DEBT * 100 && indebted.refusals[0].data.numbers.risk > 0, "the refusal carries the tab numbers (owed, risk)");
check(granted.moved === QTY && granted.refusals.length === 0, "a granted tab logs no refusal");
const broke = tabTry(G.grain, 0, 0, 0);
check(broke.moved === 0 && broke.refusals.length === 1 && /no room/.test(broke.refusals[0].data.reason), "a keeper with no coin has no room to lend: refused and logged");
const nonFood = tabTry(G.plank, 0, BIG_DEBT);
check(nonFood.moved === 0 && nonFood.refusals.length === 0, "a refused tab for a good that is not food logs nothing");
console.log(failed ? "FAILED " + failed : "all ok");
process.exit(failed ? 1 : 0);
