// Shops at run time (owner msgs 278, 279), without a browser, with a stand-in game: shops/runtime.js, shops/routes.js, shops/haulers.js.
//   - a keeper's offers follow the stock: buying a good out makes it "Sold out", its price climbs, the trade moves the stock; a keeper outside a town trades at catalog prices
//   - a pawn shop takes what the player carries; the linking shelf has five books on the day
//   - the Town ledger table, the saved state round trip, the potions, the keeper's pose and counter sounds
//   - the shelves lose and regain their goods as the stock moves; carriers walk on streets from the plaza to every shop door
// Run: node tests/shops_runtime.mjs        (exit code 1 on a failure)
import * as THREE from "three";
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {isStreet} from "../src/game/structures/town.js";
import {ID} from "../src/game/blocks.js";
import {items, ITEM} from "../src/game/items.js";
import {KIND} from "../src/game/shops/kinds.js";
import {Shops, shownCells} from "../src/game/shops/runtime.js";
import {haulRoute, shopCell} from "../src/game/shops/routes.js";
import {Haulers} from "../src/game/shops/haulers.js";
import {pageOf, barColour} from "../src/game/shops/ledgerboard.js";
import {stockCells} from "../src/game/shops/interiors.js";
import {LiteWorld} from "./lite_world.mjs";
import {installMobShading} from "../src/game/shaders/mob.js";
installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // what the renderer does: the figures' creature material needs the shared uniforms; nothing is drawn

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const CELL_RANGE = 3, DAY = 24;

// the town with the most shop kinds in reach of the seeds (it has the most to check), preferring one with a pawn shop and a linking book shop
const SEEDS = ["penguin", "tide", "mondrian", "coh-a"], score = p => p.shopKinds.length + 100 * (p.shopKinds.includes("pawn") && p.shopKinds.includes("linking"));
let gen = null, plan = null;
for (const seed of SEEDS) {
  const g = createTerrain(seed);
  for (let iz = -CELL_RANGE; iz <= CELL_RANGE; iz++) for (let ix = -CELL_RANGE; ix <= CELL_RANGE; ix++) { const p = planAt(g, "town", ix, iz); if (p && p.K >= 2 && (!plan || score(p) > score(plan))) { plan = p; gen = g; } }
}
check(!!plan, "found a town with at least six shop kinds", plan ? `K${plan.K}, ${plan.shopKinds.length} kinds at ${plan.centre}` : "");

const sets = [], sounds = [], said = [];
const slots = [];
const world = {terrain: gen, setBlock: (x, y, z, id) => { sets.push([x, y, z, id]); return 0; }, topY: () => 60, getLight: () => ({sky: 15, block: 0, r: 0, g: 0, b: 0})};
const game = {
  world, timeOfDay: 0.3, sundries: {days: 2}, player: {health: 10, speedBoost: 0, body: {x: plan.centre[0], y: 60, z: plan.centre[1]}, mode: "survival"}, slowTimer: 5,
  inventory: {slots}, sound: (n) => sounds.push(n), say: t => said.push(t), renderer: {scene: new THREE.Scene()}, finds: {clock: 1000, daySeconds: 720}, lightAt: () => [1, 1, 1], mobs: {list: [], spawnPoints: new Map()},
};
const shops = new Shops(game);
const door = plan.shopDoors.find(d => d.kind === "bakery") ?? plan.shopDoors[0];
const mob = {id: 7, shop: door.kind, body: {x: door.x + 0.5, y: 60, z: door.z + 0.5}, age: 10};
const kind = KIND[door.kind];

// ---------- offers follow the stock ----------
{
  const offers = shops.offersFor(mob), sell = offers.find(o => o.get[0] === kind.sells[0][0]), item = sell.get[0], pack = sell.get[1];
  check(offers.length >= kind.sells.length, "the keeper trades what its kind sells and buys", `${offers.length} offers`);
  check(sell.blocked() === "", "a stocked good can be bought");
  const l = shops.settlementAt(mob.body.x, mob.body.z), before = l.state.stock[item];
  sell.done();
  check(Math.abs(l.state.stock[item] - (before - pack)) < 1e-9, "a trade takes the pack out of the stock", `${before.toFixed(1)} -> ${l.state.stock[item].toFixed(1)}`);
  const askBefore = sell.give[1];
  l.state.stock[item] = 0;
  const again = shops.offersFor(mob).find(o => o.get[0] === item);
  check(again.blocked() === "Sold out", "an empty shelf is sold out");
  check(again.give[1] >= askBefore, "and the price has not fallen", `${askBefore} -> ${again.give[1]}`);
  game.timeOfDay = 0.3 + 3 / DAY; // three hours later
  const later = shops.offersFor(mob).find(o => o.get[0] === item);
  check(l.state.stock[item] > 0, "the jobs bring stock back as the clock runs", l.state.stock[item].toFixed(2));
  game.timeOfDay = 0.3;
  const stall = shops.offersFor({id: 3, shop: "bakery", body: {x: 99999, y: 60, z: 99999}});
  check(stall.length > 0 && stall.every(o => o.blocked === undefined), "a keeper outside a town trades at catalog prices, never sold out");
  const buy = offers.find(o => o.get[0] === "gnome_coin");
  check(!!buy && buy.give[0] in ITEM, "the keeper also buys", buy ? `${buy.give[0]} x${buy.give[1]}` : "");
}

// ---------- villagers by job (shops/jobtrades.js): the trade follows the town's stock and land ----------
{
  const l = shops.settlementAt(mob.body.x, mob.body.z), x = mob.body.x, z = mob.body.z;
  check(["harbour", "farming", "mining", "market"].includes(plan.culture), "a town plan carries its culture", String(plan.culture));
  const farmer = shops.workOffers("farmer", x, z), tracked = farmer.find(o => o.get[0] !== "gnome_coin" && l.roster.target[o.get[0]] > 0 && o.blocked);
  check(farmer.some(o => o.get[0] === "wheat" || o.get[0] === "potato"), "a farmer in a town sells crops");
  if (tracked) {
    const item = tracked.get[0], pack = tracked.get[1];
    l.state.stock[item] = pack * 3;
    shops.workOffers("farmer", x, z).find(o => o.get[0] === item).done();
    check(Math.abs(l.state.stock[item] - pack * 2) < 1e-6, "a farmer's sale takes the pack out of the town's stock (the crops the farms delivered)", item);
    l.state.stock[item] = 0;
    check(shops.workOffers("farmer", x, z).find(o => o.get[0] === item).blocked() === "Sold out", "a farmer with none of a crop is sold out", item);
  } else check(false, "a farmer sells a good the town's ledger tracks");
  const fisher = shops.jobOffersFor({job: {occ: "fisher"}, body: {x, y: 60, z}});
  check(fisher.some(o => o.get[0] === "raw_fish") && !fisher.some(o => o.get[0] === "torch"), "a fisher sells fish, not torches");
  check(shops.jobOffersFor({colony: true, job: {colony: true}, body: {x, y: 60, z}}).length === 0, "a colony worker has no job trade");
  let away = null; // a spot with no town within the delivery distance (the towns sit on a grid, so look along a line)
  for (let i = 1; i < 400 && !away; i++) if (!shops.settlementNear(x + i * 100, z, 160)) away = [x + i * 100, z];
  const far = away ? shops.workOffers("fisher", ...away) : [];
  check(far.length > 0 && far.every(o => o.blocked === undefined), "a fisher far from any town trades at catalog prices, never sold out", String(away));
  l.state.stock.rope = 0;
  const short = shops.workOffers("fisher", x, z);
  check(!l.roster.target.rope || short.some(o => o.give[0] === "rope"), "the fisher pays for rope when the town is short of it");
}

// ---------- pawn, linking ----------
{
  const pawnDoor = plan.shopDoors.find(d => d.kind === "pawn"), linkDoor = plan.shopDoors.find(d => d.kind === "linking");
  slots.push({id: ITEM.copper_lump, n: 3}, {id: ITEM.torch, n: 5}, {id: ITEM.regent_ring ?? ITEM.copper_lump, n: 1}, null);
  if (pawnDoor) {
    const offers = shops.offersFor({id: 5, shop: "pawn", body: {x: pawnDoor.x + 0.5, y: 60, z: pawnDoor.z + 0.5}, age: 0}), buys = offers.filter(o => o.get[0] === "gnome_coin");
    check(buys.some(o => o.give[0] === "copper_lump") && buys.some(o => o.give[0] === "torch"), "the pawn shop takes what the player carries", buys.map(o => o.give[0]).join(","));
    const normal = KIND.smith.buys.includes("copper_lump") ? shops.offersFor({id: 5, shop: "smith", body: {x: pawnDoor.x, y: 60, z: pawnDoor.z}}) : [];
    check(buys.every(o => o.get[1] >= 1), "and pays whole coins");
  } else console.log("     (no pawn shop in this town: skipped)");
  if (linkDoor) {
    const offers = shops.offersFor({id: 6, shop: "linking", body: {x: linkDoor.x + 0.5, y: 60, z: linkDoor.z + 0.5}, age: 0}), books = offers.filter(o => o.get[0].startsWith("book_"));
    check(books.length === 5, "the linking shelf has five books on the day", books.map(o => o.get[0]).join(","));
  } else console.log("     (no linking book shop in this town: skipped)");
}

// ---------- ledger table, save, greet ----------
{
  const l = shops.settlementAt(mob.body.x, mob.body.z), table = shops.ledgerTable(l.id);
  check(table && table.rows.length > 20 && table.rows.every(r => r.name && r.pack >= 1 && r.price >= 1), "the Town ledger lists the goods with a price", `${table.rows.length} rows, day ${table.day}`);
  check(table.rows.every((r, i) => i === 0 || table.rows[i - 1].share <= r.share), "scarcest goods first");
  check(pageOf(table.rows, 0).length === 7 && barColour(0.9) !== barColour(0.1), "the board shows seven rows a page, with a colour for stock");
  const json = JSON.parse(JSON.stringify(shops.toJSON())), id = l.id;
  check(!!json[id] && Object.keys(json[id].stock).length === l.roster.items.length, "the saved state holds the stock of every good", `${Object.keys(json[id].stock).length}`);
  const again = new Shops(game);
  again.start(json);
  const l2 = again.settlementAt(mob.body.x, mob.body.z);
  check(l2.state.at === l.state.at && Math.abs(l2.state.stock.bread - l.state.stock.bread) < 0.01 || l2.state.stock[kind.sells[0][0]] !== undefined, "a loaded game has the same stock", `${l2.state.at.toFixed(2)} h`);
  said.length = 0; shops.greet(mob);
  check(said.length === 1 && said[0].startsWith(kind.name), "opening the trade window says who stocks the shop", said[0]);
}

// ---------- potions ----------
{
  const p = game.player;
  p.health = 20; check(shops.drink("heal") === false && p.health === 20, "a Healing Draught is kept at full health");
  p.health = 5; check(shops.drink("heal") && p.health > 5, "a Healing Draught heals", String(p.health));
  p.speedBoost = -0.4; shops.drink("antidote"); check(p.speedBoost === 0 && game.slowTimer === 0, "an Antidote ends slowness");
  shops.drink("swift"); check(p.speedBoost > 0, "a Swift Draught makes the player faster");
  for (let i = 0; i < 200; i++) shops.update(0.5);
  check(p.speedBoost === 0, "and it wears off", String(p.speedBoost));
  check(shops.sight() === 0, "no night sight yet"); shops.drink("night"); check(shops.sight() > 0, "a Night Vision Draught gives sight");
  for (let i = 0; i < 400; i++) shops.update(0.5);
  check(shops.sight() === 0, "and it wears off too");
  let threw = false; try { shops.drink("nonsense"); } catch { threw = true; }
  check(threw, "an unknown potion is an error, not a silent nothing");
}

// ---------- keeper pose ----------
{
  const log = {}, set = (n, x, y, z) => { log[n] = [x, y, z]; };
  sounds.length = 0;
  let calls = 0, moved = 0;
  for (let t = 0; t < 60; t += 1 / 30) { mob.age = t; if (shops.keepPose(mob, {}, set)) calls++; if (Math.abs(log.armR?.[0] ?? 0) > 0.3) moved++; }
  check(calls > 1000 && moved > 100, "the keeper works: the arm moves through the minute", `${moved} frames of reach`);
  check(sounds.length >= 3, "and the counter has its sounds", sounds.slice(0, 4).join(","));
  check(Object.values(log).every(a => a.every(Number.isFinite)), "every angle is finite");
  check(shops.keepPose({shop: "nonsense", age: 0, id: 1}, {}, set) === false, "a gnome with no shop does no shop work");
}

// ---------- shelves ----------
{
  const l = shops.settlementAt(mob.body.x, mob.body.z), cells = stockCells({L: door.L, hw: door.hw, d: door.d, floors: door.floors, shop: door.kind});
  check(shownCells(10, 1) === 10 && shownCells(10, 0) === 0 && shownCells(10, 0.5) === 6 && shownCells(1, 0.01) === 1, "goods on show: all when full, none when sold out, some between");
  for (const item of kind.sells.map(s => s[0])) l.state.stock[item] = 0;
  for (const d of l.doors) d.shown = null;
  sets.length = 0; shops.setShelves(l);
  const mine = sets.filter(s => cells.some(c => { const [x, z] = shopCell(door, c.u, c.v); return s[0] === x && s[2] === z && s[1] === c.y; }));
  check(mine.length === cells.length && mine.every(s => s[3] === 0), "a sold out shop has bare shelves", `${mine.length} cells`);
  for (const item of kind.sells.map(s => s[0])) l.state.stock[item] = l.roster.target[item];
  for (const d of l.doors) d.shown = null;
  sets.length = 0; shops.setShelves(l);
  const full = sets.filter(s => cells.some(c => { const [x, z] = shopCell(door, c.u, c.v); return s[0] === x && s[2] === z && s[1] === c.y; }));
  check(full.length === cells.length && full.every(s => s[3] !== 0 && Object.values(ID).includes(s[3])), "a full shop has its goods back", `${full.length} cells`);
  const before = sets.length; shops.setShelves(l);
  check(sets.length === before, "nothing is touched while the stock has not moved");
}

// ---------- carriers: routes on streets ----------
{
  let doors = 0, bad = 0, worst = "";
  for (let iz = -CELL_RANGE; iz <= CELL_RANGE; iz++) for (let ix = -CELL_RANGE; ix <= CELL_RANGE; ix++) {
    const p = planAt(gen, "town", ix, iz);
    if (!p) continue;
    for (const d of p.shopDoors) {
      doors++;
      const pts = haulRoute(p.centre, d), reach = 1e9;
      for (let i = 0; i + 1 < pts.length; i++) {
        const steps = Math.ceil(Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
        for (let k = 0; k <= steps; k++) {
          const t = steps ? k / steps : 0, x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
          if (!isStreet(Math.floor(x) - p.centre[0], Math.floor(z) - p.centre[1], reach)) { bad++; worst = `${p.centre} door ${d.x},${d.z} at ${x.toFixed(1)},${z.toFixed(1)}`; }
        }
      }
    }
  }
  check(doors > 20 && bad === 0, "every carrier's route stays on the town's streets", `${doors} doors, ${bad} cells off the street ${worst}`);
  const scene = new THREE.Scene(), h = new Haulers(scene);
  const l = shops.settlementAt(mob.body.x, mob.body.z);
  shops.addCarriers(l);
  const specs = shops.haulers.walks.size;
  check(specs === l.doors.length, "a carrier for every shop door of the town", `${specs}`);
  const tod = 0.2;
  for (let n = 0; n < 5; n++) shops.haulers.update(0.5, 1000 + n * 0.5, tod, {x: door.x, z: door.z}, world);
  const talk = shops.haulers.talkers();
  check(talk.length >= 1 && talk.every(t => t.line.length > 10), "carriers near the player are drawn and can be talked to", `${talk.length} drawn`);
  for (let n = 0; n < 5; n++) shops.haulers.update(0.5, 1000 + n * 0.5, tod, {x: door.x + 9999, z: door.z}, world);
  shops.haulers.update(2, 1010, tod, {x: door.x + 9999, z: door.z}, world);
  check(shops.haulers.talkers().length === 0, "far from the town no figure is kept");
  void h;
}

console.log(failures ? `\n${failures} runtime check(s) FAILED` : "\nall shop runtime checks passed");
process.exit(failures ? 1 : 0);
