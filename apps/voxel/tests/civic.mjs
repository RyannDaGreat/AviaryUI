// Civic life (review289 ideas 2, 3, 4), without a browser, with a stand-in game: shops/standing.js, shops/treasury.js, shops/quests.js, shops/civic.js, the Town Board block.
//   - standing: levels, price factors keep the shop's margin at every level and mood, back rooms open from Trusted and sell each good once a week
//   - treasury: the closed form of income and upkeep, tax on a purchase, a long absence ends at rest
//   - the board: postings are the same every time, three kinds, each good and creature they name exists; accept sets the reward aside, hand in pays, give back returns it
//   - bounties count struck creatures, a killed villager costs standing, the quest log and standing survive a save
//   - the Town Board block exists in four facings, is registered after every other block, and stands in towns, halls and the city plaza
// Run: node tests/civic.mjs        (exit code 1 on a failure)
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {ID, blocks, BLOCK_COUNT} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {KINDS as CREATURES} from "../src/game/mobs.js";
import {Inventory} from "../src/game/inventory.js";
import {KIND} from "../src/game/shops/kinds.js";
import {Shops} from "../src/game/shops/runtime.js";
import {valueOf, isForSale, ASK_RATE, PAY_RATE, MOOD_MIN, MOOD_MAX} from "../src/game/shops/value.js";
import {LEVELS, levelOf, progressOf, priceFactors, tradePoints, backRoomGoods, BACK_ROOM_GOODS, hashString, weekOf} from "../src/game/shops/standing.js";
import {treasuryAfter, steadyTreasury, taxOn, TAX_RATE, dailyIncome} from "../src/game/shops/treasury.js";
import {postings, postedDays, HUNT_TARGETS, WINDOW_DAYS, compass, dayOfPosting} from "../src/game/shops/quests.js";
import {perkText, neighboursOf, settlementId} from "../src/game/shops/civic.js";
import {townBoardKey} from "../src/game/shops/boardblock.js";
import {blockRect} from "../src/game/structures/town.js";
import {LiteWorld} from "./lite_world.mjs";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const near = (a, b) => Math.abs(a - b) < 1e-6;
const CELL_RANGE = 3, DAY = 24;

// ---------- standing ----------
{
  check(levelOf(0).name === "Stranger" && levelOf(-1).name === "Unwelcome" && levelOf(15).name === "Regular" && levelOf(1000).name === "Friend of the Town", "levels by points");
  check(LEVELS.every((l, i) => i === 0 || (l.from > LEVELS[i - 1].from && l.ask <= LEVELS[i - 1].ask || l.from === 0)), "a higher level never asks more", LEVELS.map(l => l.ask).join(" "));
  check(progressOf(20).next.name === "Trusted" && progressOf(20).toNext === 25 && progressOf(500).next === null, "progress to the next level");
  // the shop's margin (value.js): ask at the best mood and best level stays above pay at the worst mood and best level, for every level pair
  const margin = Math.min(...LEVELS.map(l => ASK_RATE * MOOD_MIN * l.ask)) > Math.max(...LEVELS.map(l => PAY_RATE * MOOD_MAX * l.pay));
  check(margin, "every level keeps the margin: the lowest ask stays above the highest pay", `${(ASK_RATE * MOOD_MIN * 0.9).toFixed(3)} > ${(PAY_RATE * MOOD_MAX * 1.1).toFixed(3)}`);
  check(near(tradePoints(4), 2) && tradePoints(0) === 0 && tradePoints(-3) === 0, "a trade earns the square root of its coins");
  check(BACK_ROOM_GOODS.every(k => k in ITEM && isForSale(k) && valueOf(k) > 0), "every back-room good is an item with a price", `${BACK_ROOM_GOODS.length} goods`);
  const a = backRoomGoods("town:0,0", "bakery", 3, 2), b = backRoomGoods("town:0,0", "bakery", 3, 2), c = backRoomGoods("town:0,0", "bakery", 4, 2), d = backRoomGoods("town:0,0", "smith", 3, 2);
  check(a.join() === b.join() && new Set(a).size === 2, "a shop's back room is the same all week, with two different goods");
  check(a.join() !== c.join() || a.join() !== d.join(), "it changes with the week and from shop to shop", `${a} | ${c} | ${d}`);
  check(hashString("x") === hashString("x") && hashString("x") !== hashString("y"), "the board's hash is steady");
  check(perkText(LEVELS[3], LEVELS[4]).includes("6% less") && perkText(LEVELS[1], LEVELS[2]) === "No special terms yet.", "the level says what it gives in plain words");
}

// ---------- treasury ----------
{
  check(near(steadyTreasury(10), 40) && near(treasuryAfter(40, 10, 5), 40) && near(treasuryAfter(0, 10, 1000), 40), "the treasury rests at income over upkeep");
  check(near(treasuryAfter(0, 10, 1), 10) && near(treasuryAfter(100, 10, 1), 85), "one day gains the income and loses a quarter of what was there");
  check(treasuryAfter(1e6, 10, 10) < 1e6 && treasuryAfter(1e6, 10, 10) > 40, "a rich treasury drains toward rest, never below it");
  check(near(taxOn(30), 30 * TAX_RATE), "tax on a sale");
  check(near(dailyIncome({folk: {}}), 0) && dailyIncome({folk: {stone: 20}}) > 0, "the folk pay tax");
}

// ---------- quests: every named thing exists ----------
{
  check(HUNT_TARGETS.every(t => CREATURES[t.kind]?.hostile && !CREATURES[t.kind].boss), "every bounty names a hostile creature that is not a boss", HUNT_TARGETS.map(t => t.kind).join(","));
  const sold = [...new Set(Object.values(KIND).flatMap(k => k.sells.map(s => s[0])))].sort(), nb = [{id: "town:300,0", name: "Glade Town", dist: 300, dir: "east"}];
  const day5 = postings({id: "town:0,0", day: 5, sold, neighbours: nb}), again = postings({id: "town:0,0", day: 5, sold, neighbours: nb});
  check(JSON.stringify(day5) === JSON.stringify(again), "a board posts the same jobs every time", `${day5.length} jobs`);
  check(day5.length === 3 * WINDOW_DAYS && new Set(day5.map(p => p.id)).size === day5.length, "three kinds a day, for the last WINDOW_DAYS days, all with their own id");
  check(day5.every(p => p.reward >= 1 && p.text.length > 10 && ["fetch", "deliver", "hunt"].includes(p.kind)), "every job pays and says what it is");
  check(day5.filter(p => p.kind === "fetch").every(p => p.item in ITEM && p.n >= 1 && p.reward >= Math.floor(p.n * valueOf(p.item))), "a fetch job asks for a real good and pays at least its value");
  check(postings({id: "town:0,0", day: 0, sold, neighbours: []}).length === 2 && !postings({id: "town:0,0", day: 0, sold, neighbours: []}).some(p => p.kind === "deliver"), "no parcel job without another settlement; day 0 has one day on the board");
  check(postedDays(1).join() === "1,0" && dayOfPosting("town:1,2|7|hunt") === 7, "days on the board");
  check(compass(300, 0) === "east" && compass(-100, -100) === "north-west" && compass(10, 300) === "south", "compass words");
  let varied = new Set();
  for (let day = 0; day < 40; day++) for (const p of postings({id: "town:5,5", day, sold, neighbours: nb})) varied.add(p.kind === "fetch" ? p.item : p.kind === "hunt" ? p.mob : p.to);
  check(varied.size > 12, "over forty days the board names many different things", `${varied.size}`);
}

// ---------- the board block ----------
{
  const keys = [0, 1, 2, 3].map(townBoardKey);
  check(keys.every(k => ID[k] !== undefined && blocks[ID[k]].townBoard && blocks[ID[k]].noItem && blocks[ID[k]].late), "the Town Board has four facings, late, with no item", keys.join(","));
  check(keys.every((k, i) => ID[k] === ID[keys[0]] + i) && ID[keys[0]] > ID.moon_cache, "they come after the older late blocks, four ids in a row");
}

// ---------- a real settlement ----------
const SEEDS = ["penguin", "tide", "mondrian", "coh-a"];
let gen = null, plan = null, other = null;
for (const seed of SEEDS) {
  const g = createTerrain(seed), towns = [];
  for (let iz = -CELL_RANGE; iz <= CELL_RANGE; iz++) for (let ix = -CELL_RANGE; ix <= CELL_RANGE; ix++) { const p = planAt(g, "town", ix, iz); if (p?.shopKinds.includes("bakery")) towns.push(p); }
  const hall = towns.find(p => p.K >= 2 && towns.some(q => q !== p && neighboursOf(g, p).some(n => n.id === settlementId(q))));
  if (hall) { gen = g; plan = hall; break; }
}
check(!!plan, "found a town with a hall and a neighbour", plan ? `K${plan.K} at ${plan.centre}` : "");
const world = new LiteWorld(gen.seed);
{
  const [cx, cz] = plan.centre, L = plan.level;
  let plaza = 0;
  for (let x = cx - 5; x <= cx + 5; x++) for (let z = cz - 5; z <= cz + 5; z++) for (let y = L; y <= L + 3; y++) if (blocks[world.getBlock(x, y, z)]?.townBoard) plaza++;
  check(plaza === 1, "one Town Board stands on the plaza", `${plaza}`);
  let hallBoards = 0;
  const hallBlock = plan.blocks.find(b => b.kind === "hall"), [hx0, hz0, hx1, hz1] = blockRect(cx, cz, hallBlock.bi, hallBlock.bj); // the hall turns with the town (variety295), so ask the plan where it is
  for (let x = hx0 - 3; x <= hx1 + 3; x++) for (let z = hz0 - 3; z <= hz1 + 3; z++) for (let y = L; y <= L + 3; y++) if (blocks[world.getBlock(x, y, z)]?.townBoard) hallBoards++;
  check(hallBoards >= 1, "and one in the town hall", `${hallBoards}`);
}

const sounds = [], said = [], emitted = [], dropped = [];
const inventory = new Inventory();
const game = {
  world: {terrain: gen, setBlock: () => 0, topY: () => 60}, timeOfDay: 0.3, sundries: {days: 2}, player: {health: 10, speedBoost: 0, body: {x: plan.centre[0], y: 60, z: plan.centre[1]}, mode: "survival", eye: [0, 61, 0]}, slowTimer: 0,
  inventory, sound: n => sounds.push(n), say: t => said.push(t), emit: (t, d) => emitted.push([t, d]), drop: (k, n) => dropped.push([k, n]), finds: {clock: 0, daySeconds: 720}, lightAt: () => [1, 1, 1],
};
const shops = new Shops(game), civic = shops.civic;
const doorOf = kind => plan.shopDoors.find(d => d.kind === kind) ?? plan.shopDoors[0];
const door = doorOf("bakery"), mobOf = (id, d) => ({id, shop: d.kind, body: {x: d.x + 0.5, y: 60, z: d.z + 0.5}, age: 0});
const l = shops.settlementAt(door.x, door.z);
shops.catchUp(l);
check(l.name.length > 4 && l.civic.standing === 0 && near(l.civic.treasury, steadyTreasury(l.income)) && l.income > 0, "a settlement starts at rest, a stranger", `${l.name}: treasury ${l.civic.treasury.toFixed(1)}, income ${l.income.toFixed(2)} a day`);
const coins = n => { inventory.add(ITEM.gnome_coin, n); };

// ---------- prices follow standing; trading earns it; the town takes its tax ----------
{
  const keeper = mobOf(1, door), item = KIND.bakery.sells[0][0];
  const priceOf = () => shops.offersFor(keeper).find(o => o.get[0] === item && o.give[0] === "gnome_coin").give[1];
  const stranger = priceOf(), treasury0 = l.civic.treasury;
  const offer = shops.offersFor(keeper).find(o => o.get[0] === item && o.give[0] === "gnome_coin");
  coins(100);
  offer.done();
  check(l.civic.standing > 0 && near(l.civic.treasury - treasury0, taxOn(offer.give[1])), "a purchase earns standing and pays the hall its tax", `${l.civic.standing} points, +${(l.civic.treasury - treasury0).toFixed(2)} coins`);
  l.civic.standing = 20;
  check(priceOf() <= stranger, "a Regular pays no more than a stranger", `${stranger} -> ${priceOf()}`);
  l.civic.standing = 500;
  const best = shops.offersFor(keeper), sell = best.find(o => o.get[0] === item && o.give[0] === "gnome_coin");
  check(sell.give[1] <= stranger, "a friend pays no more", `${stranger} -> ${sell.give[1]}`);
  const allBuys = best.filter(o => o.get[0] === "gnome_coin" && !o.tag);
  check(allBuys.every(o => o.get[1] >= 1), "and the shop still pays whole coins");
  l.civic.standing = -5;
  check(priceOf() >= stranger, "an unwelcome customer pays more", `${stranger} -> ${priceOf()}`);
  l.civic.standing = 0;
}

// ---------- back rooms ----------
{
  const keeper = mobOf(2, door);
  l.civic.standing = 20;
  check(!shops.offersFor(keeper).some(o => o.tag), "a Regular has no back room");
  l.civic.standing = 50;
  const trusted = shops.offersFor(keeper).filter(o => o.tag === "Back room");
  check(trusted.length === 1 && trusted[0].give[0] === "gnome_coin" && BACK_ROOM_GOODS.includes(trusted[0].get[0]), "a Trusted friend gets one back-room good", trusted.map(o => `${o.get[0]} ${o.give[1]}c`).join());
  const shelf = KIND.bakery.sells[0], shelfPrice = shops.offersFor(keeper).find(o => o.get[0] === shelf[0] && !o.tag).give[1];
  check(trusted[0].blocked() === "", "it can be bought");
  coins(500);
  trusted[0].done();
  check(shops.offersFor(keeper).find(o => o.tag === "Back room" && o.get[0] === trusted[0].get[0]).blocked() === "Sold", "and only once a week");
  game.sundries.days += 7;
  check(shops.offersFor(keeper).filter(o => o.tag === "Back room").every(o => o.blocked() === ""), "a week later the back room has stock again");
  game.sundries.days -= 7;
  l.civic.standing = 200;
  check(shops.offersFor(keeper).filter(o => o.tag === "Back room").length === 2, "a Friend of the Town gets two");
  l.civic.standing = 0;
}

// ---------- the board: accept, hand in, give back ----------
{
  l.civic.standing = 0; l.civic.treasury = 1000;
  const view = civic.view(l.id);
  check(view.jobs.length >= 6 && view.level === "Stranger" && view.notices.length === 2 && view.treasury === 1000, "the panel shows jobs, level, notices and treasury", `${view.jobs.length} jobs, ${view.notices[1]}`);
  const kinds = new Set(view.jobs.map(j => j.kind));
  check(["fetch", "deliver", "hunt"].every(k => kinds.has(k)), "all three kinds are on the board");
  // fetch
  const fetch = civic.posted(l).find(p => p.kind === "fetch");
  check(civic.accept(l.id, fetch.id).startsWith("Taken") && l.civic.treasury === 1000 - fetch.reward, "taking a job sets its reward aside", `${fetch.text} (${fetch.reward})`);
  check(civic.accept(l.id, fetch.id) === "You already took that one.", "a job is taken once");
  check(civic.view(l.id).mine[0].ready === false && civic.handIn(l.id, fetch.id).startsWith("Needs"), "handing in with too little says what is missing");
  inventory.add(ITEM[fetch.item], fetch.n);
  const coinsBefore = inventory.count("gnome_coin"), stockBefore = l.state.stock[fetch.item] ?? 0, standingBefore = l.civic.standing;
  check(civic.handIn(l.id, fetch.id).startsWith("Done") && inventory.count("gnome_coin") === coinsBefore + fetch.reward, "handing in pays the reward", `+${fetch.reward}`);
  check(inventory.count(fetch.item) === 0 && (near((l.state.stock[fetch.item] ?? 0) - stockBefore, fetch.n) || !(fetch.item in l.state.stock)), "the goods go into the town's stock");
  check(l.civic.standing > standingBefore && !civic.posted(l).some(p => p.id === fetch.id), "it earns standing and comes off the board");
  // give back
  const hunt = civic.posted(l).find(p => p.kind === "hunt"), before = l.civic.treasury;
  civic.accept(l.id, hunt.id);
  check(civic.drop(hunt.id).startsWith("Given back") && l.civic.treasury === before && civic.active.length === 0, "giving a job back returns the coins");
  // the treasury cannot cover
  l.civic.treasury = 0;
  check(civic.accept(l.id, hunt.id) === "The treasury cannot cover it yet." && civic.view(l.id).jobs.every(j => j.problem), "an empty treasury takes no jobs on", "problem shown on each");
  check(civic.donate(l.id, 5000).startsWith("You do not have") && civic.donate(l.id, 5).startsWith("The hall thanks") && l.civic.treasury === 5, "a gift fills the treasury");
  check(l.civic.standing >= standingBefore, "and is thought well of");
  l.civic.treasury = 1000;
}

// ---------- bounties and murder ----------
{
  const hunt = civic.posted(l).find(p => p.kind === "hunt");
  civic.accept(l.id, hunt.id);
  const mob = {kind: hunt.mob, def: CREATURES[hunt.mob], provoked: 5, body: {x: 0, y: 60, z: 0}};
  said.length = 0;
  for (let i = 0; i < hunt.count; i++) civic.onDeath(i ? mob : {...mob, provoked: 0}); // the first one was not struck: it does not count
  check(civic.active[0].got === hunt.count - 1 && civic.handIn(l.id, hunt.id).includes("still to hunt"), "only struck creatures count", `${civic.active[0].got} of ${hunt.count}`);
  const other = Object.keys(CREATURES).find(k => k !== hunt.mob);
  civic.onDeath({...mob, kind: other, def: CREATURES[other]});
  check(civic.active[0].got === hunt.count - 1, "other creatures do not");
  civic.onDeath(mob);
  check(civic.active[0].got === hunt.count && said.at(-1).startsWith("Bounty done"), "the last one says so", said.at(-1));
  const coinsBefore = inventory.count("gnome_coin");
  check(civic.handIn(l.id, hunt.id).startsWith("Done") && inventory.count("gnome_coin") === coinsBefore + hunt.reward, "the bounty pays");
  const standing = l.civic.standing;
  civic.onDeath({kind: "gnome", provoked: 3, body: {x: door.x + 0.5, y: 60, z: door.z + 0.5}, def: CREATURES.gnome});
  check(near(l.civic.standing, standing - 30), "a killed villager costs standing", `${standing} -> ${l.civic.standing}`);
  civic.onDeath({kind: "gnome", provoked: 0, body: {x: door.x + 0.5, y: 60, z: door.z + 0.5}, def: CREATURES.gnome});
  check(near(l.civic.standing, standing - 30), "a villager who fell on their own does not");
  l.civic.standing = 0;
}

// ---------- parcels ----------
{
  const neigh = neighboursOf(gen, plan), parcel = civic.posted(l).find(p => p.kind === "deliver");
  check(neigh.length >= 1 && neigh.every((n, i) => n.id !== l.id && n.dist > 0 && (i === 0 || neigh[i - 1].dist <= n.dist)), "the nearest settlements, nearest first", neigh.map(n => `${n.name} ${Math.round(n.dist)} ${n.dir}`).join("; "));
  const before = l.civic.treasury;
  civic.accept(l.id, parcel.id);
  check(civic.handIn(l.id, parcel.id).startsWith("Take it to"), "a parcel cannot be handed in where it was taken");
  const destPlan = [...new Set([...Array(7)].flatMap((_, i) => [...Array(7)].map((__, j) => planAt(gen, "town", i - 3, j - 3))))].find(p => p && settlementId(p) === parcel.to);
  const dest = shops.ledgerOf(destPlan);
  shops.catchUp(dest);
  const coinsBefore = inventory.count("gnome_coin");
  check(civic.handIn(dest.id, parcel.id).startsWith("Done") && inventory.count("gnome_coin") === coinsBefore + parcel.reward, "at the other town it pays", `${parcel.text}`);
  check(dest.civic.standing > 0, "and both towns think well of the courier", `${dest.name} ${dest.civic.standing}`);
  l.civic.treasury = before;
}

// ---------- the world's save ----------
{
  l.civic.standing = 61.5; l.civic.treasury = 77.25;
  const extra = civic.posted(l).find(p => p.kind === "fetch" && !civic.active.some(q => q.id === p.id));
  civic.accept(l.id, extra.id);
  l.civic.backBought[`${weekOf(shops.day())}:bakery:magic_mirror`] = 1; l.civic.backBought["-1:old:stuff"] = 1;
  const json = JSON.parse(JSON.stringify(shops.toJSON()));
  check(json["@civic"].active.length === 1 && json[l.id].civic.standing === 61.5 && Object.keys(json[l.id].civic.backBought).length === 2, "the save holds the quest log, standing and this week's back-room sales");
  const again = new Shops(game);
  again.start(json);
  const l2 = again.settlementAt(door.x, door.z);
  check(l2.civic.standing === 61.5 && l2.civic.treasury > 0 && again.civic.active[0].id === extra.id && again.civic.view(l2.id).mine.length === 1, "a loaded game has the same standing and the same jobs", `${again.civic.active[0].text}`);
  check(Object.keys(shops.toJSON()).every(k => k === "@civic" || k === "@folk" || /^(town|city):/.test(k)), "no settlement id looks like the quest log's keys");
  // an old save (no civic part) loads as a stranger
  const old = JSON.parse(JSON.stringify(json)); delete old["@civic"]; delete old[l.id].civic;
  const legacy = new Shops(game); legacy.start(old);
  const l3 = legacy.settlementAt(door.x, door.z);
  check(l3.civic.standing === 0 && legacy.civic.active.length === 0, "a save from before the board loads as a stranger with no jobs");
}

// ---------- the block opens the panel ----------
{
  emitted.length = 0;
  const board = {id: ID.town_board, x: plan.centre[0] - 3, y: 61, z: plan.centre[1] - 4};
  check(shops.use(board) === true && emitted.length === 1 && emitted[0][0] === "townboard" && emitted[0][1].id === l.id, "right-clicking a Town Board opens its settlement's panel", `${emitted[0]?.[0]} ${emitted[0]?.[1]?.id}`);
  const far = {id: ID.town_board, x: 99999, y: 61, z: 99999};
  said.length = 0;
  check(shops.use(far) === true && said[0] === "The board is blank.", "a board outside any settlement is blank");
}

console.log(failures ? `\n${failures} civic checks FAILED` : "\nall civic checks passed");
process.exit(failures ? 1 : 0);
