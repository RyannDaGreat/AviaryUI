// Shops (owner msg 278), without a browser: the catalog, the one price table, the generated shops of towns and cities.
//   - every shop kind: sign, tunic, emblem, look and decoration blocks exist; every item it lists exists and has a price
//   - prices: one value per item, so one price everywhere (the Compass!), a shop pays less than any shop asks, in every mood
//   - a town plan has the number of kinds of its size; a city has every kind; the doors of the plan stand where the built shops stand
//   - built shops: keeper present on solid floor, a sign with the shop's name and icon, goods on the counter, ground under the door
// Run: node tests/shops.mjs        (exit code 1 on a failure)
import {createTerrain} from "../src/game/terrain.js";
import {LiteWorld} from "./lite_world.mjs";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {planAt, plansOverlapping} from "../src/game/structures.js";
import {NATURAL} from "../src/game/structures/kinds.js";
import {SHOPS, SHOP_KEYS, tradesFor} from "../src/game/trades.js";
import {KINDS, KIND, LINK_BOOKS, LINK_PER_DAY} from "../src/game/shops/kinds.js";
import {DECO} from "../src/game/shops/interiors.js";
import {valueOf, askFor, payFor, mood, MOOD_MIN, MOOD_MAX, ASK_RATE, PAY_RATE} from "../src/game/shops/value.js";
import {linkShelf, offersOfKind} from "../src/game/shops/offers.js";
import {kindsFor, KIND_COUNT, cityRowKind, cultureOf, CULTURES} from "../src/game/shops/placement.js";
import {SHOP_LOOK} from "../src/game/structures/townparts.js";
import {planCity} from "../src/game/structures/city.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };

// ---------- catalog ----------
check(KINDS.length >= 28 && new Set(KINDS.map(k => k.key)).size === KINDS.length, "28+ shop kinds with distinct keys", String(KINDS.length));
for (const k of KINDS) {
  const items = [...k.sells.map(s => s[0]), ...k.buys, k.emblem];
  const bad = items.filter(i => ITEM[i] === undefined);
  check(!bad.length, `${k.key}: every listed item exists`, bad.join(","));
  const unpriced = items.filter(i => { try { valueOf(i); return false; } catch { return true; } });
  check(!unpriced.length, `${k.key}: every listed item has a price`, unpriced.join(","));
  const look = SHOP_LOOK[k.key], blocksOf = [...look.counter, look.shelf, look.floor, ...DECO[k.key].top, ...DECO[k.key].counter, ...DECO[k.key].corners, ...DECO[k.key].island];
  const noBlock = blocksOf.filter(b => ID[b] === undefined);
  check(!noBlock.length, `${k.key}: look and decoration blocks exist`, noBlock.join(","));
  check(look.awning.every(c => ID[`fluff_${c}`] !== undefined), `${k.key}: awning colours exist`, look.awning.join(","));
  check(k.sells.length >= 2 && k.sells.every(([, n]) => n >= 1), `${k.key}: has stock`);
  check(SHOPS[k.key]?.sells.length >= k.sells.length && SHOPS[k.key].buys.length >= k.sells.length, `${k.key}: sells and buys in trades.js`);
}
check(SHOP_KEYS.length === KINDS.length, "every kind is a town shop theme", `${SHOP_KEYS.length}`);

// ---------- one price table ----------
{
  const askPerUnit = new Map(), payPerUnit = new Map();
  const note = (map, key, v, pick) => map.set(key, map.has(key) ? pick(map.get(key), v) : v);
  for (const [shopKey, shop] of Object.entries(SHOPS).filter(([, s]) => !s.currency)) for (const o of [...shop.sells, ...shop.buys]) { // a shop with its own currency (the Armory: supply credits) has its own prices
    if (o.give[0] === "gnome_coin" && o.get[0] !== "gnome_coin") note(askPerUnit, o.get[0], o.give[1] / o.get[1], Math.min);
    else if (o.get[0] === "gnome_coin" && o.give[0] !== "gnome_coin") note(payPerUnit, o.give[0], o.get[1] / o.give[1], Math.max);
    else check(false, `${shopKey}: an offer with no coins`, JSON.stringify(o));
  }
  const arb = [...payPerUnit].filter(([item, pay]) => askPerUnit.has(item) && pay >= askPerUnit.get(item));
  check(!arb.length, "no shop pays as much for an item as any shop asks for it", arb.map(([i, p]) => `${i} pay ${p.toFixed(2)} ask ${askPerUnit.get(i).toFixed(2)}`).join("; "));
  const own = [];
  for (const [shopKey, shop] of Object.entries(SHOPS)) for (const b of shop.buys) for (const s of shop.sells) if (s.get[0] === b.give[0] && b.get[1] / b.give[1] >= s.give[1] / s.get[1]) own.push(`${shopKey}:${s.get[0]}`);
  check(!own.length, "every shop pays less for its own stock than it asks", own.join(","));
  const compass = Object.entries(SHOPS).flatMap(([k, s]) => s.sells.filter(o => o.get[0] === "pointer").map(o => `${k}:${o.give[1] / o.get[1]}`));
  check(new Set(compass.map(c => c.split(":")[1])).size === 1 && compass.length >= 2, "the Compass costs the same in every shop", compass.join(" "));
  check(tradesFor(3).length > 0 && tradesFor(3).every(o => o.give[0] === "gnome_coin" || o.get[0] === "gnome_coin"), "a plain gnome also trades in coins");
  // moods keep the margin: the dearest buy price is below the cheapest ask in every mood
  let worst = -Infinity;
  for (const key of new Set([...askPerUnit.keys(), ...payPerUnit.keys()])) {
    const v = valueOf(key);
    for (const n of [1, 2, 5, 12, 40]) worst = Math.max(worst, payFor(v, n, MOOD_MAX) / n - askFor(v, n, MOOD_MIN) / n);
  }
  check(worst < 0 && MOOD_MIN * ASK_RATE > MOOD_MAX * PAY_RATE, "in every mood a shop pays less than it asks, for any pack", worst.toFixed(3));
  check(mood(0, 10) === MOOD_MAX && mood(10, 10) === 1 && mood(1000, 10) === MOOD_MIN, "scarcity mood runs from 0.85 to 1.3");
}

// ---------- linking books rotate by day ----------
{
  const days = Array.from({length: LINK_BOOKS.length}, (_, d) => linkShelf(d)), every = new Set(days.flat());
  check(days.every(s => new Set(s).size === LINK_PER_DAY && s.every(b => ITEM[b] !== undefined)), "linking shelf: five different real books each day");
  check(every.size === LINK_BOOKS.length, "linking shelf: every destination comes round", `${every.size} of ${LINK_BOOKS.length}`);
  check(JSON.stringify(linkShelf(0)) !== JSON.stringify(linkShelf(1)), "linking shelf: it changes from day to day");
  const books = offersOfKind(KIND.linking, 3).sells.filter(o => o.get[0].startsWith("book_"));
  check(books.every(o => o.give[1] >= 12), "linking books are priced high", books.map(o => o.give[1]).join(","));
  check(new Set(LINK_BOOKS).size === LINK_BOOKS.length, "each linking book is a different destination");
}

// ---------- settlements ----------
{
  check(cultureOf(0.4, 3, 2, 0.5) === "harbour" && cultureOf(0, 20, 2, 0.5) === "mining" && cultureOf(0, 2, 1, 0.5) === "farming" && cultureOf(0, 2, 2, 0.1) === "market", "culture follows the land: sea harbour, hills mining, flat farming, some market towns");
  const farmKinds = kindsFor(2, () => 0.5, "farming").map(k => k.key ?? k), harbourKinds = kindsFor(2, () => 0.5, "harbour").map(k => k.key ?? k);
  check(!CULTURES.farming.skip.some(k => farmKinds.includes(k)) && !CULTURES.harbour.skip.some(k => harbourKinds.includes(k)), "a culture never stocks the kinds it skips");
  const r = () => 0.5;
  check(KIND_COUNT[1][0] === 0 && KIND_COUNT[1][1] === 2 && KIND_COUNT[2][0] === 4 && KIND_COUNT[2][1] === 8, "hamlet 0-2 kinds, town 4-8 (owner msg 342: no village has every shop)");
  check(kindsFor(4, r).length === KINDS.length, "a city has every kind");
  const cityKinds = new Set(Array.from({length: 3}, (_, row) => Array.from({length: 6}, (_, i) => cityRowKind(row, i).key)).flat());
  check(cityKinds.size === 18, "city rows hand out different kinds in turn", String(cityKinds.size));
}

// ---------- generated towns and cities ----------
/** Structure kinds that may share a town's rectangle: the roads and lantern shrines that run through. Another structure on top of a town is another system's overlap, not a shop to check. */
const MAY_OVERLAP = new Set(["town", "road", "lshrine"]);
/** Query. Whether no other structure's rectangle overlaps the town's. */
const standsAlone = (gen, town) => NATURAL.every(k => MAY_OVERLAP.has(k.name) || !plansOverlapping(gen, k.name, town.rect).length);
const SEEDS = ["penguin", "tide", "mondrian"], CELL_RANGE = 3;
const sizeStats = {1: [], 2: [], 3: []};
/** Shop doors of one town are at least this far apart (blocks): one shop per block side with a house or yard beside it (the closest pairs the planner makes are 8 to 9 apart). */
const MIN_DOOR_GAP = 8;
let builtTowns = 0, columnsBuilt = 0, columnMs = 0;
for (const seed of SEEDS) {
  const gen = createTerrain(seed);
  const towns = [];
  for (let iz = -CELL_RANGE; iz <= CELL_RANGE; iz++) for (let ix = -CELL_RANGE; ix <= CELL_RANGE; ix++) { const p = planAt(gen, "town", ix, iz); if (p) towns.push(p); }
  for (const p of towns) sizeStats[p.K].push(p.shopKinds.length);
  // owner msg 342: shops are spread (a lot of their own), each kind once, no town has every kind, and the culture decides what is missing
  for (const p of towns) {
    check(p.shopDoors.length === p.shopKinds.length, `${seed} town at ${p.centre}: each shop kind stands once`, `${p.shopDoors.length} doors, ${p.shopKinds.length} kinds`);
    check(p.shopKinds.length < KINDS.length, `${seed} town at ${p.centre}: not every shop kind is present`);
    const near = p.shopDoors.flatMap((a, i) => p.shopDoors.slice(i + 1).filter(c => c.rot === a.rot).map(c => Math.hypot(a.x - c.x, a.z - c.z))).filter(d => d < MIN_DOOR_GAP); // doors on the same street side (the two sides of a block face different streets)
    check(near.length === 0, `${seed} town at ${p.centre}: shop doors on one street side are at least ${MIN_DOOR_GAP} blocks apart`, near.map(d => d.toFixed(1)).join(","));
  }
  // build the first town of each size K and check the shops
  for (const K of [1, 2, 3]) {
    const plan = towns.find(t => t.K === K && standsAlone(gen, t)); if (!plan) continue;
    const world = new LiteWorld(seed), spawns = [];
    const t0 = performance.now();
    for (let cz = plan.rect[1] >> 4; cz <= plan.rect[3] >> 4; cz++) for (let cx = plan.rect[0] >> 4; cx <= plan.rect[2] >> 4; cx++) { spawns.push(...world.terrain.generateColumn(cx, cz, []).spawns); columnsBuilt++; }
    columnMs += performance.now() - t0; builtTowns++;
    const keepers = spawns.filter(s => s.kind === "gnome" && s.shop && KIND[s.shop]), signs = spawns.filter(s => s.prop === "textplane" && s.icon);
    const solid = id => !!blocks[id]?.solid;
    const L = plan.level;
    for (const door of plan.shopDoors) {
      const near = keepers.filter(s => s.shop === door.kind && Math.hypot(s.x - door.x, s.z - door.z) < 10);
      check(near.length >= 1, `${seed} town K${K}: ${door.kind} at ${door.x},${door.z} has a keeper`);
      for (const k of near.slice(0, 1)) {
        const fx = Math.floor(k.x), fz = Math.floor(k.z);
        check(solid(world.getBlock(fx, k.y - 1, fz)) && !solid(world.getBlock(fx, k.y, fz)) && !solid(world.getBlock(fx, k.y + 1, fz)), `${seed} town K${K}: the ${door.kind} keeper stands on solid floor in open air`);
      }
      check(solid(world.getBlock(door.x, L, door.z)), `${seed} town K${K}: ground under the ${door.kind} door`);
      check(signs.some(s => s.text === KIND[door.kind].name.toUpperCase() && s.icon === KIND[door.kind].emblem && Math.hypot(s.x - door.x, s.z - door.z) < 4), `${seed} town K${K}: ${door.kind} has its sign with its emblem`);
    }
    const kindsBuilt = new Set(plan.shopDoors.map(d => d.kind));
    const wanted = {1: [0, 2], 2: [4, 8], 3: [8, 12]}[K];
    check(kindsBuilt.size >= (K === 1 ? 0 : 1) && kindsBuilt.size <= wanted[1], `${seed} town K${K}: ${kindsBuilt.size} shop kinds stand (tier allows ${wanted.join("-")})`);
  }
}
for (const K of [1, 2, 3]) {
  const [lo, hi] = KIND_COUNT[K], s = sizeStats[K];
  check(s.length > 0 && s.every(n => n <= hi), `towns of size ${K} have at most ${hi} kinds`, `${s.length} towns, kinds ${s.join(",")}`);
  if (K === 1) check(s.every(n => n <= 2), "every hamlet has at most 2 kinds (some have none)");
}
console.log(`     cost: ${builtTowns} towns, ${columnsBuilt} columns, ${(columnMs / Math.max(1, columnsBuilt)).toFixed(2)} ms per generated column (shops included)`);

{ // a city district: every kind
  const gen = createTerrain("penguin"), plan = planCity(gen, {x: 0, z: 0, L: 64});
  check(Array.isArray(plan.shopKinds) && plan.shopKinds.length === KINDS.length, "a city district has every shop kind in its shop rows", String(plan.shopKinds.length));
}

console.log(failures ? `\n${failures} FAILED` : "\nall shop checks passed");
process.exit(failures ? 1 : 0);
