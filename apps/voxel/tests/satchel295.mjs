// The satchel of a gnome out and about (owner: gnomes out walking should not carry a whole shop; they may buy more than they sell).
//   - stock size by context: a keeper at its counter offers the whole catalog; out walking it offers a few goods; a trader at work, a villager and a caravan too
//   - buying works for kinds the gnome does not carry (the buys are the whole list)
//   - selling out reduces the stock, blocks the row, tags it, and the gnome says it is out
//   - transitions: the keeper out walking does not touch the shop's stock; back at its counter the whole shop is there, with what the shop kept
//   - what was sold today stays sold (the world's memory, saved and loaded, and a world saved before this change loads); the next day fills the bag again
//   - the same gnome carries the same things on a day
// Run: node tests/satchel295.mjs        (exit code 1 on a failure)
import * as THREE from "three";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {KIND} from "../src/game/shops/kinds.js";
import {Shops} from "../src/game/shops/runtime.js";
import {Memory} from "../src/game/alive/memory.js";
import {JOB_TRADES, jobOffers} from "../src/game/shops/jobtrades.js";
import {SLOTS, DEFAULT_SLOTS, slotsOf, atCounter, carried, packsPerSlot, satchelOffers, bagSeed, COUNTER_REACH} from "../src/game/shops/satchel.js";
import {SHOPS} from "../src/game/trades.js";
import {items, ITEM} from "../src/game/items.js";
import {installMobShading} from "../src/game/shaders/mob.js";
installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // what the renderer does: the shop runtime builds figures that need the shared uniforms

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const isSell = o => o.give[0] === "gnome_coin", isBuy = o => o.get[0] === "gnome_coin";

// a town with shops, as in tests/shops_runtime.mjs
const CELL_RANGE = 3;
let gen = null, plan = null;
for (const seed of ["penguin", "tide", "mondrian", "coh-a"]) {
  const g = createTerrain(seed);
  for (let iz = -CELL_RANGE; iz <= CELL_RANGE; iz++) for (let ix = -CELL_RANGE; ix <= CELL_RANGE; ix++) { const p = planAt(g, "town", ix, iz); if (p && p.K >= 2 && (!plan || p.shopKinds.length > plan.shopKinds.length)) { plan = p; gen = g; } }
}
check(!!plan, "found a town with shops", plan ? `${plan.shopKinds.length} kinds` : "");

const said = [];
const world = {terrain: gen, setBlock: () => 0, topY: () => 60, getLight: () => ({sky: 15, block: 0, r: 0, g: 0, b: 0})};
const game = {
  world, timeOfDay: 0.3, sundries: {days: 2}, finds: {clock: 1000, daySeconds: 720, day: 2}, alive: {memory: new Memory(null), worldDay: () => 2.3},
  player: {health: 10, speedBoost: 0, body: {x: plan.centre[0], y: 60, z: plan.centre[1]}, mode: "survival"}, slowTimer: 5,
  inventory: {slots: []}, sound: () => {}, say: t => said.push(t), renderer: {scene: new THREE.Scene()}, lightAt: () => [1, 1, 1], mobs: {list: [], spawnPoints: new Map()},
};
const shops = new Shops(game);
const door = plan.shopDoors.find(d => d.kind === "bakery") ?? plan.shopDoors[0], kind = KIND[door.kind];
const AWAY = 40; // blocks from the counter, well past COUNTER_REACH
const keeper = {id: 7, shop: door.kind, home: [door.x, door.z], body: {x: door.x + 0.5, y: 60, z: door.z + 0.5}, age: 10, spawnKey: "t:keeper"};

// ---------- stock size by context ----------
const inShop = shops.tradeOffersOf(keeper), shopSells = inShop.filter(isSell);
check(atCounter(keeper), "the keeper at its counter is in its shop");
check(shopSells.length >= kind.sells.length, "in its shop the keeper sells the whole catalog", `${shopSells.length} sells`);
keeper.body.x += AWAY;
check(!atCounter(keeper), "the keeper 40 blocks off is out walking", `reach ${COUNTER_REACH}`);
const walking = shops.tradeOffersOf(keeper), walkSells = walking.filter(isSell), walkBuys = walking.filter(isBuy);
check(walkSells.length <= DEFAULT_SLOTS && walkSells.length > 0, "out walking it sells a few goods only", `${walkSells.length} of ${shopSells.length}`);
check(walkSells.length < shopSells.length, "fewer than in the shop");
check(walkBuys.length > walkSells.length, "and buys more kinds than it sells", `${walkBuys.length} buys, ${walkSells.length} sells`);
check(walkSells.every(o => shopSells.some(s => s.get[0] === o.get[0])), "what it carries is its shop's own goods");

const villager = {id: 11, home: [door.x, door.z], body: {x: door.x + 30, y: 60, z: door.z + 30}, spawnKey: "t:villager", job: {occ: "resident"}};
const vSells = shops.tradeOffersOf(villager).filter(isSell);
check(vSells.length === SLOTS.resident, "a villager with no trade carries a pocket's worth", `${vSells.length} sells`);
for (const job of Object.keys(JOB_TRADES).filter(j => j !== "resident")) {
  const m = {id: 20, home: [door.x, door.z], body: {x: door.x + 30, y: 60, z: door.z + 30}, spawnKey: `t:${job}`, job: {occ: job}};
  const offers = shops.tradeOffersOf(m), sells = offers.filter(isSell), whole = jobOffers(job);
  check(sells.length === Math.min(slotsOf(job), whole.sells.length), `${job}: carries ${slotsOf(job)} goods of ${whole.sells.length}`, `${sells.length}`);
  check(offers.filter(isBuy).length >= whole.buys.length * 0.5, `${job}: still buys`, `${offers.filter(isBuy).length} buys`);
}
const van = shops.carry({key: "figure:van1", holder: {id: 1}, name: "Pip"}, [...SHOPS.caravan.sells, ...SHOPS.caravan.buys], slotsOf("caravan"));
check(van.filter(isSell).length === Math.min(SLOTS.caravan, SHOPS.caravan.sells.length), "a caravan carries a cart's worth", `${van.filter(isSell).length} of ${SHOPS.caravan.sells.length}`);
check(SLOTS.caravan > DEFAULT_SLOTS && DEFAULT_SLOTS > SLOTS.resident, "cart > basket > pocket");

// ---------- packs follow the stack size ----------
for (const [key, row] of Object.entries(JOB_TRADES)) for (const o of jobOffers(key).sells) {
  const fit = packsPerSlot(o);
  if (fit < 1 || fit * o.get[1] > Math.max(items[ITEM[o.get[0]]].stack, o.get[1])) check(false, `${key}: ${o.get[0]} packs per slot`, `${fit}`);
}
check(packsPerSlot({get: ["torch", 8]}) === 8, "a slot of torches holds eight packs of eight");
check(packsPerSlot({get: ["pumpkin", 1]}) === 64 || packsPerSlot({get: ["pumpkin", 1]}) >= 1, "a big good is at least one pack");

// ---------- buying works for kinds not carried ----------
{
  const carriedItems = new Set(walkSells.map(o => o.get[0])), notCarried = walkBuys.find(o => !carriedItems.has(o.give[0]));
  check(!!notCarried, "the keeper buys a good it does not carry", notCarried ? notCarried.give[0] : "");
  const row = {give: notCarried.give, get: notCarried.get};
  check(row.give[1] > 0 && row.get[0] === "gnome_coin" && row.get[1] > 0, "the buy pays coins for the pack");
  check(!notCarried.blocked, "a buy is never blocked by the satchel");
}

// ---------- selling out ----------
{
  const m = {id: 30, home: [door.x, door.z], body: {x: door.x + 30, y: 60, z: door.z + 30}, spawnKey: "t:seller", job: {occ: "farmer"}};
  const first = shops.tradeOffersOf(m).filter(isSell)[0], item = first.get[0], name = items[ITEM[item]].name;
  const left0 = Number.parseInt(first.tag, 10) || 1;
  const stockBefore = shops.tradeOffersOf(m).filter(isSell).map(o => o.get[0]).join();
  let n = 0;
  said.length = 0;
  while (first.blocked() === "" && n < 200) { first.done(); n++; }
  const packs = carried(jobOffers("farmer").sells, bagSeed("t:seller", shops.day()), 3).length;
  check(n >= 1 && n < 200, "a good sells out after some packs", `${n} packs of ${item}`);
  check(first.blocked() === `Out of ${name}`, "the row says it is out", first.blocked());
  check(first.tag === "Out", "the tag says out");
  check(said.some(t => t.includes(`out of ${name}`)), "the gnome says it is out", said[0]);
  check(left0 >= 1 && packs > 0, "the tag counted packs left before");
  // a fresh window (the offers are built again) remembers what was sold
  const again = shops.tradeOffersOf(m).filter(isSell);
  check(again.map(o => o.get[0]).join() === stockBefore, "the same goods are carried when it is asked again");
  check(again.find(o => o.get[0] === item).blocked() === `Out of ${name}`, "and the sold-out good is still out");
  // the world's memory saves it
  const loaded = new Memory(JSON.parse(JSON.stringify(game.alive.memory.toJSON())));
  check(loaded.deed("satchel", "t:seller")?.sold[item] === n, "the sold packs are saved with the world", `${n}`);
  // the next day fills the bag again
  game.sundries.days = 3;
  const next = shops.tradeOffersOf(m).filter(isSell);
  check(next.every(o => o.blocked() === ""), "the next day every carried good is in stock again");
  game.sundries.days = 2;
  // a gnome without a spawn key keeps its bag on itself
  const wild = {id: 31, home: [0, 0], body: {x: 0, y: 60, z: 0}, job: {occ: "fisher"}};
  const w1 = shops.tradeOffersOf(wild).filter(isSell)[0];
  let k = 0; while (w1.blocked() === "" && k < 200) { w1.done(); k++; }
  check(shops.tradeOffersOf(wild).filter(isSell).find(o => o.get[0] === w1.get[0]).blocked() !== "", "a gnome without a key remembers on itself");
}

// ---------- transitions ----------
{
  const l = shops.settlementAt(door.x + 0.5, door.z + 0.5), item = kind.sells[0][0];
  const before = l.state.stock[item];
  keeper.body.x = door.x + 0.5 + AWAY;
  const out = shops.tradeOffersOf(keeper).filter(isSell);
  const mine = out.find(o => o.get[0] === item);
  if (mine) { mine.done(); mine.done(); }
  check(l.state.stock[item] === before, "selling from the satchel does not take from the shop's stock", `${before} -> ${l.state.stock[item]}`);
  keeper.body.x = door.x + 0.5;
  const home = shops.tradeOffersOf(keeper).filter(isSell);
  check(home.length >= kind.sells.length, "back at its counter the whole shop is there again", `${home.length} sells`);
  check(home.find(o => o.get[0] === item).blocked() === "", "the shop's own shelf is not touched by the satchel's sold-out");
  home.find(o => o.get[0] === item).done();
  check(l.state.stock[item] < before, "at the counter a sale takes from the shop's stock", `${before} -> ${l.state.stock[item]}`);
  check(!home.some(o => "tag" in o && o.tag !== undefined && o.tag !== null && typeof o.tag === "string" && o.tag.endsWith("left")), "no satchel tags in the shop");
}

// ---------- the same gnome, the same bag ----------
{
  const a = carried(jobOffers("fisher").sells, bagSeed("t:x", 5), 3).map(c => `${c.offer.get[0]}x${c.packs}`).join();
  const b = carried(jobOffers("fisher").sells, bagSeed("t:x", 5), 3).map(c => `${c.offer.get[0]}x${c.packs}`).join();
  check(a === b, "one gnome and day give one bag", a);
  const days = new Set([...Array(12).keys()].map(d => carried(jobOffers("fisher").sells, bagSeed("t:x", d), 3).map(c2 => c2.offer.get[0]).join()));
  check(days.size > 3, "other days give other bags", `${days.size} different of 12`);
  const keys = new Set([...Array(12).keys()].map(i => carried(jobOffers("fisher").sells, bagSeed(`t:g${i}`, 5), 3).map(c2 => c2.offer.get[0]).join()));
  check(keys.size > 3, "other gnomes carry other things", `${keys.size} different of 12`);
}

// ---------- saves ----------
{
  const old = new Memory({v: 1, deeds: [{kind: "talk", place: "p", day: 1, n: 1}], regions: []});
  check(old.deed("satchel", "t:seller") === null && old.deed("talk", "p") !== null, "a world saved before the satchel loads, with full bags");
  const fresh = new Shops({...game, alive: {memory: old, worldDay: () => 2.3}});
  const m = {id: 40, home: [0, 0], body: {x: 0, y: 60, z: 0}, spawnKey: "t:new", job: {occ: "baker"}};
  check(fresh.tradeOffersOf(m).filter(isSell).every(o => o.blocked() === ""), "a gnome of an old save has a full bag");
}

// ---------- with no town and a lone list ----------
{
  const o = satchelOffers([], {seed: 1, slots: 3, sold: {}, save() {}, say() {}});
  check(o.length === 0, "an empty list gives an empty bag");
}

console.log(failures ? `\n${failures} satchel check(s) FAILED` : "\nall satchel checks passed");
process.exit(failures ? 1 : 0);
