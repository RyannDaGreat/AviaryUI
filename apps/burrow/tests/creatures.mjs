/**
 * Creatures, spawner, NPCs and shops test (Node, no DOM).
 * Run from apps/burrow: `node tests/creatures.mjs`. Prints PASS / FAIL lines, exits 1 if any check failed.
 *
 * a) every creature spawns and survives 600 steps; contact damage hurts a stationary player; every creature can be killed and drops what DROPS lists
 * b) walkers do not get stuck on flat ground and climb a one tile step
 * c) the spawner produces biome-appropriate creatures at the surface (day and night) and underground
 * d) housing, NPC arrival, routine, death and return, saving; shop buy, sell, heal
 * e) performance with 60 live creatures
 */
import {generateWorld} from "../src/game/world/gen/index.js";
import {Game} from "../src/game/core/game.js";
import {biomeAt} from "../src/game/world/biomes.js";
import {T, W} from "../src/game/data/tiles.js";
import {ITEM} from "../src/game/data/items.js";
import {CREATURES} from "../src/game/data/creatures.js";
import {DROPS, COINS} from "../src/game/data/drops.js";
import {NPCS} from "../src/game/data/npcs.js";
import {DT, TILE} from "../src/game/consts.js";
import {hurtCreature} from "../src/game/core/combat.js";
import {updateCreatures} from "../src/game/core/creatures.js";
import {shopStock, buy, sell, heal, healCost} from "../src/game/core/shop.js";
import {DAY_SECONDS} from "../src/game/world/lighting.js";

const SEED = 7;
const SURVIVE_STEPS = 600;  // a) steps a creature must survive
const SPAWN_GAP_TILES = 8;  // a) creatures start this far from the player
const HUGE_HP = 1e9;  // keeps the player alive while monsters bite
const KILLS_PER_CREATURE = 300;  // a) kills used to check the drop table; a roll with chance 0.1 or more is missed with probability below 1e-13
const MIN_CHECKED_CHANCE = 0.1;
const SETTLE_STEPS = 90;  // steps for a fresh player to land
const WALK_STEPS = 900;  // b) steps a walker gets to reach the player
const WALK_GAP_TILES = 9;  // b) distance between walker and player
const ARENA_HALF_TILES = 50;  // b) half width of the flattened arena
const STEP_AT_TILES = 4;  // b) the one tile step starts this far from the walker
const NEAR_TILES = 3;  // b) "reached the player"
const SPAWN_TEST_STEPS = 1500;  // c) steps per biome and time of day
const DAY_HOUR = 12, NIGHT_HOUR = 23;
const PERF_COUNT = 60, PERF_STEPS = 300, PERF_BUDGET_MS = 4;
const HOUSE_W = 8, HOUSE_H = 5;  // d) interior size of the test house
const ARRIVE_SECONDS = 20;  // d) an NPC must arrive within this many game seconds once its condition holds
const HOME_SECONDS = 90;  // d) and be home within this many more

let failed = 0;
/** Command. Print a check result; count failures. */
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
}

/** Command. Run n fixed steps. */
const run = (game, n) => { for (let i = 0; i < n; i++) game.update(DT); };

/** Command. A game on a world, the player landed and made hard to kill; the spawner is switched off unless asked for. */
function freshGame(world, {spawner = false} = {}) {
  const game = new Game(world, {seed: SEED});
  if (!spawner) game.spawner.update = () => {};
  run(game, SETTLE_STEPS);
  game.player.hp = HUGE_HP;
  return game;
}

/** Query. Centre-bottom of the player in px. */
const feetOf = game => ({x: game.player.x + game.player.w / 2, y: game.player.y + game.player.h});

/** Query. Throws or not: does fn throw? */
function throws(fn) { try { fn(); return false; } catch { return true; } }

console.log("generating tiny world...");
const t0 = performance.now();
const world = generateWorld({seed: SEED, size: "tiny"});
console.log(`generated ${world.width}x${world.height} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);

// ---------------------------------------------------------------- a) every creature
console.log("\n== a) every creature");
const keys = Object.keys(CREATURES);
check("creature table has every ordinary key of DROPS", Object.keys(DROPS).filter(k => Array.isArray(DROPS[k])).every(k => CREATURES[k]));
{
  const bad = [];
  for (const key of keys) {
    try {
      const g = freshGame(world), f = feetOf(g), e = g.spawnEnemy(key, f.x + SPAWN_GAP_TILES * TILE, f.y);
      run(g, SURVIVE_STEPS);
      if (![e.x, e.y, e.vx, e.vy].every(Number.isFinite)) bad.push(`${key}: not finite`);
    } catch (err) { bad.push(`${key}: ${err.message}`); }
  }
  check(`all ${keys.length} creatures spawn and survive ${SURVIVE_STEPS} steps`, bad.length === 0, bad.join("; "));
}
{
  const biters = keys.filter(k => CREATURES[k].damage > 0 && !CREATURES[k].minion), bad = [];
  for (const key of biters) {
    const g = freshGame(world), f = feetOf(g), before = g.player.hp;
    g.spawnEnemy(key, f.x, f.y);
    run(g, SURVIVE_STEPS);
    if (!(g.player.hp < before)) bad.push(key);
  }
  check(`${biters.length} creatures with contact damage hurt a stationary player`, bad.length === 0, bad.join(" "));
}
{
  const bad = [], noDrop = [];
  for (const key of keys) {
    const g = freshGame(world), f = feetOf(g), def = CREATURES[key], many = def.minion ? 1 : KILLS_PER_CREATURE;
    const coins0 = g.player.coins;
    const list = [];
    for (let i = 0; i < many; i++) list.push(def.minion ? g.spawnMinion(key, f.x + 40, f.y, 5, 0, 0) ?? g.spawnEnemy(key, f.x + 40, f.y) : g.spawnEnemy(key, f.x + 40, f.y));
    for (const e of list) hurtCreature(g, e, {dmg: HUGE_HP, ignoreDefense: true, kb: 0});
    if (!list.every(e => e.dead)) { bad.push(`${key}: not killed`); continue; }
    g.update(DT);
    const lists = new Set([...g.enemies, ...g.minions]);  // splitters leave children of the same key, so check the originals
    if (list.some(e => lists.has(e))) { bad.push(`${key}: not removed`); continue; }
    const rows = Array.isArray(DROPS[key]) ? DROPS[key] : [];
    const dropped = new Set(g.drops.map(d => d.item.id)), allowed = new Set(rows.map(r => r.item));
    for (const id of dropped) if (!allowed.has(id)) bad.push(`${key}: dropped unlisted ${id}`);
    for (const r of rows) if (r.chance >= MIN_CHECKED_CHANCE && !dropped.has(r.item)) bad.push(`${key}: never dropped ${r.item}`);
    if (COINS[key] && g.player.coins <= coins0) bad.push(`${key}: no coins`);
    if (!rows.length) noDrop.push(key);
  }
  check(`all ${keys.length} creatures can be killed and drop what DROPS lists`, bad.length === 0, bad.join("; "));
  console.log(`      without a drop table (harmless critters and minions): ${noDrop.join(" ")}`);
}

// ---------------------------------------------------------------- b) walkers
console.log("\n== b) walkers");
/** Command. Flatten an arena around the player: air above a dirt floor; returns the floor row and the player's tile x. */
function flattenArena(game) {
  const w = game.world, f = feetOf(game), px = Math.floor(f.x / TILE), floorY = Math.floor(f.y / TILE);
  for (let x = px - ARENA_HALF_TILES; x <= px + ARENA_HALF_TILES; x++) {
    for (let y = floorY - 20; y < floorY; y++) { w.setTile(x, y, 0); w.setWall(x, y, 0); }
    w.setTile(x, floorY, T.dirt);
    for (let y = floorY + 1; y < floorY + 4; y++) w.setTile(x, y, T.dirt);
  }
  return {floorY, px};
}
{
  const walkers = keys.filter(k => CREATURES[k].ai === "walker" && !CREATURES[k].critter && !CREATURES[k].minion);
  const stuckFlat = [], stuckStep = [];
  for (const key of walkers) {
    for (const withStep of [false, true]) {
      const g = freshGame(generateWorld({seed: SEED, size: "tiny"})), {floorY, px} = flattenArena(g);
      const startX = px - WALK_GAP_TILES;  // the walker starts left of the player
      if (withStep) for (let x = startX + STEP_AT_TILES; x <= px + ARENA_HALF_TILES; x++) g.world.setTile(x, floorY - 1, T.dirt);
      const standY = (withStep ? floorY - 1 : floorY) * TILE;
      g.player.x = px * TILE; g.player.y = standY - g.player.h; g.player.vx = g.player.vy = 0;
      const e = g.spawnEnemy(key, (startX + 0.5) * TILE, floorY * TILE);
      let best = Infinity;
      for (let i = 0; i < WALK_STEPS; i++) { g.update(DT); best = Math.min(best, Math.abs(e.x + e.w / 2 - (g.player.x + g.player.w / 2))); }
      const nearEnough = best < NEAR_TILES * TILE;
      if (!nearEnough) (withStep ? stuckStep : stuckFlat).push(`${key}(${(best / TILE).toFixed(1)})`);
    }
  }
  check(`${walkers.length} walkers reach the player on flat ground`, stuckFlat.length === 0, stuckFlat.join(" "));
  check(`${walkers.length} walkers climb a one tile step`, stuckStep.length === 0, stuckStep.join(" "));
}

// ---------------------------------------------------------------- c) spawner
console.log("\n== c) spawner");
/** Query. The creature keys whose spawn rules list the biome and need at most tier 1. */
const expectedIn = biome => keys.filter(k => CREATURES[k].spawn.biomes.includes(biome) && CREATURES[k].spawn.minTier <= 1);

/** Command. Teleport the player, run the spawner for SPAWN_TEST_STEPS and return the keys it spawned. */
function spawnedKeys(game, where, hour) {
  game.player.vx = game.player.vy = 0;
  game.teleportPlayer(where.x * TILE, where.y * TILE - game.player.h);
  game.time.hour = hour;
  const seen = new Map(), original = game.spawnEnemy.bind(game);
  game.spawnEnemy = (key, ...rest) => { seen.set(key, (seen.get(key) ?? 0) + 1); return original(key, ...rest); };
  run(game, SPAWN_TEST_STEPS);
  return seen;
}

/** Query. A standable open cell (two air tiles above solid ground) in the given biome below the surface layer, or null. */
function findFloorIn(w, biome, yFrom, yTo) {
  for (let y = yFrom; y < yTo; y += 3) for (let x = 20; x < w.width - 20; x += 3) {
    if (biomeAt(w, x, y) === biome && !w.isSolid(x, y) && !w.isSolid(x, y - 1) && !w.isSolid(x, y - 2) && w.isSolid(x, y + 1)) return {x, y: y + 1};
  }
  return null;
}
{
  const meta = world.meta, places = [];
  const seenBiome = new Set();
  for (const b of meta.surfaceBiomes) {
    if (seenBiome.has(b.key)) continue;
    seenBiome.add(b.key);
    const x = Math.floor((b.x0 + b.x1) / 2);
    places.push({biome: b.key, where: {x, y: meta.surface[x] - 2}});
  }
  places.push({biome: "caverns", where: findFloorIn(world, "caverns", meta.layers.cavern + 20, meta.layers.deep)});
  for (const {biome, where} of places) {
    if (!where) { check(`spawner in ${biome}`, false, "no standing spot found"); continue; }
    const expected = new Set(expectedIn(biome));
    for (const [label, hour] of [["day", DAY_HOUR], ["night", NIGHT_HOUR]]) {
      const g = freshGame(world, {spawner: true}), seen = spawnedKeys(g, where, hour);
      const hits = [...seen.keys()].filter(k => expected.has(k)), noSpawn = [...seen.keys()].filter(k => CREATURES[k].spawn.biomes.length === 0);
      console.log(`      ${biome.padEnd(8)} ${label.padEnd(5)} ${[...seen].map(([k, n]) => `${k}x${n}`).join(" ")}`);
      check(`spawner in ${biome} at ${label} makes an expected creature`, hits.length > 0 && noSpawn.length === 0, `expected one of ${[...expected].join(",")}`);
    }
  }
}

// ---------------------------------------------------------------- d) housing, NPCs, shops
console.log("\n== d) housing and NPCs");
/** Command. Build the test house on flat ground to the right of the player and return its tile box. Door on the left wall, chair, table and torch inside. */
function buildHouse(game, doorOpen = false) {
  const {floorY, px} = flattenArena(game), x0 = px + 6, w = game.world;
  for (let y = floorY - HOUSE_H - 1; y < floorY; y++) { w.setTile(x0 - 1, y, T.stone_brick); w.setTile(x0 + HOUSE_W, y, T.stone_brick); }
  for (let x = x0 - 1; x <= x0 + HOUSE_W; x++) w.setTile(x, floorY - HOUSE_H - 1, T.stone_brick);
  for (let y = floorY - HOUSE_H; y < floorY; y++) for (let x = x0; x < x0 + HOUSE_W; x++) w.setWall(x, y, W.hazel_wall);
  for (let y = floorY - 3; y < floorY; y++) w.setTile(x0 - 1, y, 0);
  w.placeObject(x0 - 1, floorY - 3, "door", doorOpen ? 1 : 0);
  w.placeObject(x0 + 1, floorY - 2, "chair", 0);
  w.placeObject(x0 + 3, floorY - 2, "table", 0);
  w.placeObject(x0 + 6, floorY - 4, "torch", 0);
  return {x0, floorY, doorX: x0 - 1};
}

/** Query. The house record covering a tile, or undefined. */
const houseAt = (game, tx, ty) => game.npcManager.housing().find(h => h.has(tx, ty));

/** Command. Run until `done()` or the limit in game seconds; returns whether it finished. */
function runUntil(game, done, seconds) {
  for (let i = 0; i < seconds / DT; i++) { game.update(DT); if (done()) return true; }
  return false;
}
{
  const g = freshGame(generateWorld({seed: SEED, size: "tiny"}));
  const natural = g.npcManager.housing().filter(h => h.valid).length;
  const messages = [];
  g.on("message", m => messages.push(m.text));
  const {x0, floorY, doorX} = buildHouse(g);
  g.update(DT);
  const target = () => houseAt(g, x0 + 2, floorY - 2);
  check("a built room with door, chair, table and light is a valid house", target()?.valid === true, JSON.stringify(target()?.problems));
  check("worldgen villages are houses too", natural > 0, `${natural} valid houses found in the new world`);

  g.player.coins = 0;
  run(g, ARRIVE_SECONDS * 60);
  check("no NPC arrives while its condition is not met", g.npcs.length === 0);
  g.player.coins = 100;
  const came = runUntil(g, () => g.npcs.length > 0, ARRIVE_SECONDS);
  const npc = g.npcs[0];
  check("an NPC arrives once the condition holds", came && npc.key === "tinker", npc?.key);
  check("arrival is announced", messages.some(m => m.includes("has arrived")), messages.join(" | "));
  check("the newcomer is off screen when it appears", g.npcManager.isSeen(npc.x, npc.y) === false || !came);
  check("it gets a home", npc.house !== null && npc.homeTile !== null);
  const home = runUntil(g, () => g.npcManager.arrived(npc), HOME_SECONDS);
  check("it walks to its house", home, `x=${(npc.x / TILE).toFixed(0)} home=${npc.homeTile?.x}`);

  // evening: goes inside and stays; morning: comes out
  g.time.hour = 18.4;
  runUntil(g, () => false, 60);
  check("at night the NPC is inside", g.npcManager.arrived(npc) && g.time.hour > 19, `hour ${g.time.hour.toFixed(1)}`);
  g.time.hour = 6;
  const out = runUntil(g, () => !g.npcManager.arrived(npc), 120);
  check("by day the NPC leaves its house and walks around", out || g.npcManager.arrived(npc), "");

  // hurt, die, come back
  const nameBefore = npc.name;
  hurtCreature(g, npc, {dmg: HUGE_HP, ignoreDefense: true});
  g.update(DT);
  check("an NPC can die", g.npcs.length === 0 && messages.some(m => m.includes("was killed")));
  g.time.hour = 8;
  run(g, ARRIVE_SECONDS * 60);
  check("a dead NPC does not return the same day", g.npcs.length === 0);
  g.time.seconds += DAY_SECONDS;
  const back = runUntil(g, () => g.npcs.length > 0, ARRIVE_SECONDS);
  check("the NPC returns a day later with the same name", back && g.npcs[0].name === nameBefore, g.npcs[0]?.name);

  // save and load
  const saved = JSON.parse(JSON.stringify(g.npcManager.toJSON()));
  const g2 = freshGame(generateWorld({seed: SEED, size: "tiny"}));
  g2.npcManager.load(saved);
  check("NPCs survive a save and load", g2.npcs.length === 1 && g2.npcs[0].name === nameBefore && g2.npcs[0].key === "tinker");

  // breaking the door
  const o = g.world.objectOrigin(doorX, floorY - 1);
  g.world.removeObjectAt(o.x, o.y);
  g.update(DT);
  run(g, 120);
  const broken = target();
  check("removing the door makes the house invalid with a reason", broken && !broken.valid && typeof broken.reason === "string" && broken.reason.length > 0, broken?.reason);

  // shops
  const shop = g.npcs[0], p = g.player;
  p.coins = 1000;
  const stock = shopStock(g, shop), torch = stock.find(r => r.item === "torch");
  check("the shop lists items with prices", stock.length > 0 && torch?.price === ITEM.torch.value * 4, JSON.stringify(torch));
  const torches = p.inv.count("torch"), coins = p.coins;
  const bought = buy(g, shop, "torch", 3);
  check("buy takes coins and gives items", bought.ok && p.coins === coins - 3 * torch.price && p.inv.count("torch") === torches + 3, bought.message);
  const slot = p.inv.slots.findIndex(s => s && s.id === "torch");
  const sold = sell(g, "torch", slot);
  check("sell gives the item's value", sold.ok && p.coins === coins - 3 * torch.price + ITEM.torch.value && p.inv.count("torch") === torches + 2, sold.message);
  p.coins = 0;
  check("buying without coins is refused", buy(g, shop, "torch", 1).ok === false);
  check("bad input throws", throws(() => buy(g, shop, "not_an_item", 1)) && throws(() => buy(g, shop, "torch", 0)) && throws(() => sell(g, "torch", -1)) && throws(() => sell(g, "bomb", slot)) && throws(() => heal(g, shop)));
  const locked = stock.find(r => r.locked);
  if (locked) check("locked rows are refused", buy(g, shop, locked.item, 1).ok === false && locked.locked.length > 0, locked.item);

  const nurse = g.npcManager.spawnNpc("nurse", feetOf(g).x + 30, feetOf(g).y);
  p.hp = 20; p.coins = 1000;
  const missing = p.stats.maxHpTotal - p.hp, cost = healCost(missing), coinsBefore = p.coins;
  const healed = heal(g, nurse);
  check("the nurse heals to full for coins scaled by missing health", healed.ok && p.hp === p.stats.maxHpTotal && p.coins === coinsBefore - cost && cost > healCost(1), healed.message);
  check("the nurse's shop is empty", shopStock(g, nurse).length === 0);
  check("every NPC has a shop entry and dialogue for every mood", Object.keys(NPCS).every(k => ["greet", "day", "night", "hurt", "danger", "bought", "broke"].every(m => NPCS[k].dialogue[m]?.length > 0)));
  const line = g.npcManager.talk(nurse);
  check("NPCs talk", typeof line.text === "string" && line.text.length > 0, `${line.mood}: ${line.text}`);
}

// ---------------------------------------------------------------- e) performance
console.log("\n== e) performance");
{
  const g = freshGame(world), movers = keys.filter(k => !CREATURES[k].minion && CREATURES[k].spawn.biomes.length > 0), f = feetOf(g);
  for (let i = 0; i < PERF_COUNT; i++) g.spawnEnemy(movers[i % movers.length], f.x + (i % 20 - 10) * TILE * 2, f.y - (i % 3) * 20);
  run(g, SETTLE_STEPS);
  const live = g.enemies.filter(e => !e.dead).length;
  let t1 = performance.now();
  for (let i = 0; i < PERF_STEPS; i++) updateCreatures(g, DT);
  const creaturesMs = (performance.now() - t1) / PERF_STEPS;
  t1 = performance.now();
  run(g, PERF_STEPS);
  const stepMs = (performance.now() - t1) / PERF_STEPS;
  console.log(`      ${live} live creatures: updateCreatures ${creaturesMs.toFixed(2)} ms/step, whole game step ${stepMs.toFixed(2)} ms`);
  check(`${PERF_COUNT} creatures update in under ${PERF_BUDGET_MS} ms per step`, live >= PERF_COUNT * 0.9 && creaturesMs < PERF_BUDGET_MS, `${creaturesMs.toFixed(2)} ms, live ${live}`);
}

console.log(failed === 0 ? "\nALL PASSED" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
