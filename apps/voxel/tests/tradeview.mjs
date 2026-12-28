// The pure helpers of the trade window (src/ui/tradeview.js): tabs, goods and money sides, search, how many times an offer can be repeated, keyboard moves.
// Also checks that every offer of every shop kind and every special trader lands in a tab and has a good with a name.
// Run: node tests/tradeview.mjs        (exit code 1 on a failure)
import {kindOf, goodOf, moneyOf, labelOf, matches, affordable, tabsOf, gridMove} from "../src/ui/tradeview.js";
import {SHOPS, tradesFor} from "../src/game/trades.js";
import {items, ITEM} from "../src/game/items.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const name = k => items[ITEM[k]].name;

const buy = {give: ["gnome_coin", 3], get: ["torch", 8]}, sell = {give: ["copper_lump", 3], get: ["gnome_coin", 2]};
const job = {give: ["gnome_coin", 0], get: ["gnome_coin", 5], tag: "Nest job"}, swap = {give: ["pebble", 4], get: ["torch", 1]}, credits = {give: ["supply_credit", 4], get: ["rnd_rifle", 30]};
check(kindOf(buy) === "buy" && kindOf(sell) === "sell" && kindOf(job) === "other" && kindOf(swap) === "other", "an offer is a buy, a sell or other");
check(kindOf(credits) === "buy", "supply credits are money too");
check(same(goodOf(buy), ["torch", 8]) && same(goodOf(sell), ["copper_lump", 3]) && same(goodOf(job), ["gnome_coin", 5]), "the good of an offer is the thing, not the money");
check(same(moneyOf(buy), {key: "gnome_coin", n: 3, sign: ""}) && same(moneyOf(sell), {key: "gnome_coin", n: 2, sign: "+"}) && moneyOf(swap) === null && moneyOf(job).sign === "+", "money side and who pays");
check(labelOf(buy, name) === "Torch" && labelOf(job, name) === "Nest job" && labelOf({...sell, tag: "Request"}, name) === "Copper Lump", "a task is named by its tag, goods by their name");
check(matches(buy, "tor", name) && matches(buy, "brass torch", name) && !matches(buy, "bread", name) && matches(job, "nest", name), "search looks in names and tags");
check(affordable(buy, 10) === 3 && affordable(buy, 2) === 0 && affordable({give: ["gnome_coin", 0]}, 0) === 1, "how many times an offer can be paid");
check(same(tabsOf([buy, sell, buy]), [["buy", "Buy", 2], ["sell", "Sell", 1]]), "tabs have counts and empty tabs are left out");
const tops = [0, 0, 0, 10, 10], lefts = [0, 5, 10, 0, 5];
check(gridMove(tops, lefts, 1, "ArrowDown") === 4 && gridMove(tops, lefts, 0, "ArrowUp") === 0 && gridMove(tops, lefts, 4, "ArrowRight") === 4 && gridMove(tops, lefts, 4, "ArrowUp") === 1 && gridMove(tops, lefts, 2, "End") === 4, "arrow keys over wrapped tiles");

// every trader of the game: each offer has a tab, a named good, and a price side or is a plain swap/task
let offerCount = 0, shopCount = 0;
const lists = [...Object.entries(SHOPS).map(([k, s]) => [k, [...s.sells, ...s.buys]]), ["gnome1", tradesFor(1)], ["gnome2", tradesFor(2)]];
for (const [key, offers] of lists) {
  shopCount++;
  for (const o of offers) {
    offerCount++;
    const [g] = goodOf(o), kind = kindOf(o);
    if (!ITEM[g] || !["buy", "sell", "other"].includes(kind) || (kind !== "other" && !moneyOf(o))) check(false, `${key}: odd offer`, JSON.stringify(o));
  }
  if (!tabsOf(offers).length) check(false, `${key} has no tab`);
}
check(offerCount > 0, `${shopCount} traders, ${offerCount} offers all land in a tab with a known good`);
console.log(failures ? `${failures} checks failed` : "all trade view checks passed");
process.exit(failures ? 1 : 0);
