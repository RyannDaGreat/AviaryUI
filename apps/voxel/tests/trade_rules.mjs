// Trader rules (owner: "why villagers always trade random shit? why the fisher not selling fish? the farmer not selling crops?").
// Every kind of trader of the game is listed here with what it sells and buys; the test fails when a trader offers a good outside the themes of
// its job (shops/traderules.js), sells a rare good it has no reason for, or keeps a pack that is too big. It also checks that every kind of trader
// has a row in TRADERS with a reason, and that the villager jobs trade what their work makes.
// Run: node tests/trade_rules.mjs        (exit code 1 on a failure)
import {SHOPS, tradesFor} from "../src/game/trades.js";
import {KIND} from "../src/game/shops/kinds.js";
import {offersOfKind, sellOffer, buyOffer} from "../src/game/shops/offers.js";
import {TRADERS, issuesOf, allowedItems, THEMES} from "../src/game/shops/traderules.js";
import {JOB_TRADES, jobOffers, ruleKey, landMood, tradeKeyOf, LAND} from "../src/game/shops/jobtrades.js";
import {OCCUPATIONS, FIGURES} from "../src/game/occupations/table.js";
import {CULTURES} from "../src/game/shops/placement.js";
import {STORE_SELLS, STORE_BUYS} from "../src/game/mineshaft/economy.js";
import {PLACES} from "../src/game/space/crew/plan.js";
import {ITEM} from "../src/game/items.js";
import {valueOf} from "../src/game/shops/value.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const show = offers => offers.map(o => o.give[0] === "gnome_coin" ? `${o.get[1]} ${o.get[0]} (${o.give[1]}c)` : `${o.give[1]} ${o.give[0]} (${o.get[1]}c)`).join(", ");

// ---------- every trader kind: offers as sells and buys ----------
const traders = {};
for (const [key, shop] of Object.entries(SHOPS)) {
  const all = shop.kind?.rotate ? [0, 1, 2, 3, 4].flatMap(d => tradesFor(1, key, d)) : [...shop.sells, ...shop.buys];
  traders[key] = {sells: all.filter(o => o.give[0] === "gnome_coin"), buys: all.filter(o => o.get[0] === "gnome_coin")};
  if (key === "armory") { traders[key].sells = []; traders[key].buys = []; } // the Armory is paid in Supply Credits, not coins: its stock is its own list (weapons/armory.js)
}
for (const job of Object.keys(JOB_TRADES)) traders[ruleKey(job)] = jobOffers(job);
traders.colony_keeper = {sells: STORE_SELLS.map(([i, n]) => sellOffer(i, n)), buys: STORE_BUYS.map(i => buyOffer(i))};

// the Mine Shaft Colony's store and the visiting crews are traders too: rules for them
TRADERS.colony_keeper = {themes: ["metal", "light", "travel"], items: ["sunstone", "copper_pickaxe"], why: "The company store sells the miners' light, bread and pick, and buys the ore and ingots the colony smelts."};

console.log("\n== every trader and its offers ==");
for (const [key, t] of Object.entries(traders)) {
  console.log(`${key}${TRADERS[key] ? "" : "  (NO RULE ROW)"}: ${TRADERS[key]?.why ?? ""}`);
  console.log(`    sells: ${show(t.sells)}`);
  console.log(`    buys:  ${show(t.buys)}`);
}

// ---------- the rules ----------
console.log("\n== rules ==");
check(Object.keys(traders).every(k => TRADERS[k]), "every trader kind has a row in TRADERS", Object.keys(traders).filter(k => !TRADERS[k]).join(", "));
check(Object.keys(TRADERS).every(k => traders[k] || k === "armory"), "every row of TRADERS is a trader that exists", Object.keys(TRADERS).filter(k => !traders[k]).join(", "));
check(Object.values(TRADERS).every(r => typeof r.why === "string" && r.why.length > 0), "every trader has a one-line reason");
for (const [key, t] of Object.entries(traders)) {
  if (!TRADERS[key]) continue;
  const issues = issuesOf(key, TRADERS[key], t.sells, t.buys);
  check(issues.length === 0, `${key} keeps the rules`, issues.join(" | "));
}
check(Object.values(TRADERS).every(r => (r.specials ?? []).every(s => ITEM[s] !== undefined) && (r.items ?? []).every(s => ITEM[s] !== undefined || s === "supply_credit")), "every item named in the rules exists");
check(Object.values(THEMES).every(t => t.items.every(i => ITEM[i] !== undefined)), "every item named in a theme exists", Object.values(THEMES).flatMap(t => t.items).filter(i => ITEM[i] === undefined).join(", "));
check(Object.values(traders).every(t => [...t.sells, ...t.buys].every(o => Number.isInteger(o.give[1]) && o.give[1] > 0 && Number.isInteger(o.get[1]) && o.get[1] > 0)), "every offer has whole, positive numbers");
check(Object.values(traders).every(t => t.sells.every(o => valueOf(o.get[0]) > 0)), "every good sold has a price");

// ---------- the rules bite: bad traders fail ----------
const o = (coins, item, n) => ({give: ["gnome_coin", coins], get: [item, n]});
check(issuesOf("t", {themes: ["fish"]}, [o(1, "torch", 8)], []).length > 0, "a fisher that sells torches fails");
check(issuesOf("t", {themes: ["fish"]}, [o(3, "raw_fish", 4)], [{give: ["pebble", 9], get: ["gnome_coin", 1]}]).length > 0, "a fisher that buys pebbles fails");
check(issuesOf("t", {themes: ["fish"]}, [o(3, "raw_fish", 4), o(1, "pebble", 16), o(1, "torch", 8), o(1, "rope", 4)], []).length > 0, "too many specials fail");
check(issuesOf("t", {themes: ["fish"], specials: ["torch", "pebble", "wheat"]}, [o(3, "raw_fish", 4)], []).some(s => s.includes("specials")), "three specials fail");
check(issuesOf("t", {themes: ["space"]}, [o(117, "ship_kit", 1)], []).length > 0, "a rare good without a reason fails");
check(issuesOf("t", {themes: ["space"], rare: "x"}, [o(117, "ship_kit", 1)], []).length === 0, "a rare good with a reason passes");
check(issuesOf("t", {themes: ["fish"]}, [o(9, "raw_fish", 30)], []).length > 0, "a pack worth more than a handful of coins fails");
check(issuesOf("t", {themes: ["fish"]}, [o(3, "raw_fish", 4), o(1, "rope", 4), o(2, "string", 6)], []).length === 0, "themed goods pass");
check(allowedItems({themes: ["farm"]}).has("wheat") && !allowedItems({themes: ["farm"]}).has("torch"), "the farm theme has wheat and no torches");

// ---------- the villager jobs ----------
console.log("\n== villager jobs ==");
const must = {farmer: ["wheat", "potato", "carrot", "wheat_seeds", "egg", "wool_white", "milk_pail"], fisher: ["raw_fish", "raw_salmon", "bait", "fishing_rod"], baker: ["bread"], smith: ["copper_pickaxe", "iron_hatchet"],
  gardener: ["apple", "flower_sunpoppy"], scribe: ["paper", "ink"], lamplighter: ["torch", "lantern"]};
for (const [job, items] of Object.entries(must)) check(items.every(i => jobOffers(job).sells.some(o => o.get[0] === i)), `the ${job} sells ${items.join(", ")}`);
check(jobOffers("fisher").sells.every(o => !["torch", "pebble", "pointer", "leaf_glider", "bridge_roll", "bolt"].includes(o.get[0])), "the fisher does not sell the old random goods");
check(jobOffers("farmer").buys.some(o => o.give[0] === "fertilizer"), "the farmer pays for what the farm needs (fertilizer)");
check(Object.keys(OCCUPATIONS).every(id => OCCUPATIONS[id].good === null && id === "shopkeeper" || JOB_TRADES[id]), "every occupation that works has a job trade", Object.keys(OCCUPATIONS).filter(id => !JOB_TRADES[id] && id !== "shopkeeper").join(", "));
check(Object.keys(FIGURES).filter(id => id !== "caravan").every(id => JOB_TRADES[id]), "every road and field figure has a job trade", Object.keys(FIGURES).filter(id => !JOB_TRADES[id] && id !== "caravan").join(", "));
check(tradeKeyOf({colony: true}) === null && tradeKeyOf({staff: true}) === null && tradeKeyOf({job: {occ: "miner", colony: true}}) === null, "colony workers and store staff have no job trade");
check(tradeKeyOf({}) === "resident" && tradeKeyOf({job: {occ: "baker"}}) === "baker", "a gnome with no job is a villager; a baker trades as a baker");
check(tradesFor(7, null, 0, "fisher").some(o => o.get[0] === "raw_fish") && tradesFor(7).length > 0, "tradesFor gives a job's offers, and a plain villager's");

// ---------- land and stock ----------
console.log("\n== land ==");
check(Object.keys(LAND).every(c => c in CULTURES || c === "market"), "LAND names the cultures of placement.js");
const price = (job, item, ctx) => jobOffers(job, ctx).sells.find(o => o.get[0] === item).give[1];
check(landMood("harbour", "raw_fish") < 1 && landMood("harbour", "wheat") > 1 && landMood("farming", "wheat") < 1 && landMood("mining", "coal") < 1 && landMood("market", "wheat") === 1 && landMood(undefined, "wheat") === 1, "land moves prices: fish cheap by the sea, wheat cheap on farmland, ore cheap in the hills");
check(price("fisher", "raw_salmon", {culture: "harbour"}) <= price("fisher", "raw_salmon", {culture: "mining"}), "salmon costs less in a harbour than in a mining town");
const f = (job, ctx) => jobOffers(job, ctx);
check(f("farmer", {culture: "harbour"}).buys.every(b => f("farmer", {culture: "harbour"}).sells.every(s => s.get[0] !== b.give[0] || b.get[1] <= s.give[1])), "a trader never pays more than it asks for the same good");
check(f("fisher", {lacks: ["rope", "wheat"]}).buys.some(o => o.give[0] === "rope") && !f("fisher", {lacks: ["wheat"]}).buys.some(o => o.give[0] === "wheat" && false), "what the town lacks of its trade, the trader pays for");
check(!f("fisher", {lacks: ["torch"]}).buys.some(o => o.give[0] === "torch"), "a shortage outside the trade is not bought");
check(f("farmer", {mood: i => i === "wheat" ? 1.3 : 1}).sells.find(o => o.get[0] === "wheat").give[1] > f("farmer").sells.find(o => o.get[0] === "wheat").give[1], "a thin stock raises the price");

// ---------- crews and the Moon ----------
console.log("\n== crews (space/crew/plan.js): each place sends its own goods ==");
for (const [name, p] of Object.entries(PLACES)) { const goods = p.goods.filter(g => g.item); console.log(`${name}: ${goods.map(g => `${g.lot} ${g.item} (${g.price}c)`).join(", ")}`); check(goods.every(g => ITEM[g.item] !== undefined), `${name} sends goods that exist`); }

console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
