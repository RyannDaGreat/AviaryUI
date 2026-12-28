/**
 * Boss and event test (Node, no DOM). For every boss: build a small world, put the bot in the arena with the loadout of the boss's tier, summon the boss
 * through the real item path and let the scripted bot (tests/bossbot.mjs) fight for up to 5 simulated minutes. Checks that the fight is beatable (boss dies,
 * bot alive), not trivial (at least MIN_FIGHT_SECONDS, bot loses health), that every phase is reached and that the drops land; for bosses 3 to 7 it also checks
 * that the tier 1 kit does not win. Then the event tests (Gloam Moon, Gremlin Raid, Starfall, weather: start, spawn, end, save and load) and a timing line.
 *
 * Run from apps/burrow: `node tests/bosses.mjs [bossKey ...]` (no argument = everything). Exits 1 on any failure.
 */
import {generateWorld} from "../src/game/world/gen/index.js";
import {Game} from "../src/game/core/game.js";
import {BOSSES, BOSS_KEYS, bossDataProblems, totalPool} from "../src/game/data/bosses.js";
import {LOADOUTS, giveLoadout, loadoutProblems} from "../src/game/data/loadouts.js";
import {ITEM} from "../src/game/data/items.js";
import {DROPS} from "../src/game/data/drops.js";
import {T} from "../src/game/data/tiles.js";
import {DT, TILE, LIQ} from "../src/game/consts.js";
import {Bot} from "./bossbot.mjs";
import {BOSS_SPRITES} from "../src/game/art/bosses.js";
import {EventManager, scheduleDay, scheduleNight, raidWave, raidTotal} from "../src/game/core/events.js";
import {hurtCreature} from "../src/game/core/combat.js";
import {saveWorld, loadWorld, restoreGame} from "../src/game/core/save.js";
import {fileURLToPath} from "node:url";

const WORLD_SEED = 7;
const DRY_HALL_SEED = 11;  // seed 7 floods the Warden's hall with lava (the lava sea reaches it through the doorways): this seed keeps it dry apart from the two channels
const MAX_FIGHT_SECONDS = 300;  // the design: a boss must fall within five minutes of play for a good player
const MIN_FIGHT_SECONDS = 45;  // shorter than this and the fight was trivial
const HP_LEFT_RANGE = [0.2, 0.7];  // balance target: the bot ends with this share of its health
const SETTLE_SECONDS = 4;  // after the kill: the bot waits for the drops to land and be picked up
const NIGHT_HOUR = 22;
const ARENA_HALF_WIDTH = 70, ARENA_HEIGHT = 55, FLOOR_THICKNESS = 4;  // flattened or carved test arenas (tiles)
const PERF_STEPS = 600, PERF_BUDGET_MS = 2;  // one boss update must average under this

let failed = 0;
/** Command. Print a check result and count failures. */
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
}

// ---------------------------------------------------------------- arenas

/** Command. Clear a box of air with a solid floor under it. (cx, floorY) is the floor's top-centre in tiles. */
function carveBox(world, cx, floorY, halfWidth, height, floorTile) {
  for (let x = cx - halfWidth; x <= cx + halfWidth; x++) {
    for (let y = floorY - height; y < floorY; y++) { world.setTile(x, y, 0); world.liq[world.idx(x, y)] = 0; }
    for (let y = floorY; y < floorY + FLOOR_THICKNESS; y++) world.setTile(x, y, floorTile);
    if (world.meta.surface) world.meta.surface[x] = Math.min(world.meta.surface[x], floorY);
  }
}

/** Query. The surface columns of a biome: {x0, x1}. */
const biomeSpan = (world, key) => world.meta.surfaceBiomes.find(b => b.key === key);

/** Command. Flatten the surface in the middle of a surface biome and put the player on it. Returns the player's tile position. */
function surfaceArena(world, biome, floorTile) {
  const span = biomeSpan(world, biome), cx = (span.x0 + span.x1) >> 1, floorY = world.meta.surface[cx];
  carveBox(world, cx, floorY, ARENA_HALF_WIDTH, ARENA_HEIGHT, floorTile);
  world.meta.surfaceBiomes.forEach(b => { if (b === span) return; });
  return {x: cx - 6, floorY, aim: null};
}

/** Command. Carve a box in the soil layer (biome "dirt": underground) and put the player in it. */
function undergroundArena(world) {
  const cx = world.meta.spawn.x, floorY = world.meta.layers.cavern - FLOOR_THICKNESS - 2;
  carveBox(world, cx, floorY, ARENA_HALF_WIDTH, Math.floor(ARENA_HEIGHT / 2), T.stone);
  return {x: cx - 6, floorY, aim: null};
}

/** Query. The first floor row at or below (x, y) tiles. */
function floorBelow(world, x, y) { for (let ty = y; ty < world.height; ty++) if (world.isSolid(x, ty)) return ty; throw new Error(`no floor under ${x},${y}`); }

/** Query. The first row at or below (x, y) tiles that holds lava. */
function lavaBelow(world, x, y) { for (let ty = y; ty < world.height; ty++) if (world.liq[world.idx(x, ty)] > 0) return ty; throw new Error(`no lava under ${x},${y}`); }

/** Command. Use the world's own boss arena: the site from world.meta.bossSites, the player some tiles to the left of it. */
function siteArena(world, siteKey, offsetTiles, aimOffset = null) {
  const site = world.meta.bossSites[siteKey], x = site.x + offsetTiles, floorY = floorBelow(world, x, site.y);
  return {x, floorY, aim: aimOffset === null ? null : {x: site.x + aimOffset, y: lavaBelow(world, site.x + aimOffset, site.y)}};
}

/** The fights: boss key -> {tier of the loadout, summon item, how to make the arena, whether it needs the night}. */
export const FIGHTS = {
  vigil: {tier: 1, item: "lantern_lure", night: true, arena: w => surfaceArena(w, "meadow", T.dirt)},
  tunnelmaw: {tier: 2, item: "rumbling_lure", night: false, arena: w => undergroundArena(w)},
  amberwing: {tier: 3, item: "royal_jelly_lure", night: false, arena: w => siteArena(w, "amberhive_queen", -10)},
  rimeheart: {tier: 4, item: "frostheart_idol", night: false, arena: w => surfaceArena(w, "frost", T.snow)},
  gearwright: {tier: 5, item: "cogwork_beacon", night: true, arena: w => surfaceArena(w, "meadow", T.dirt)},
  pyrrhos: {tier: 6, seed: DRY_HALL_SEED, item: "warden_brand", night: false, arena: w => siteArena(w, "warden_hall", 6, 15)},
  sovereign: {tier: 7, item: "sovereign_idol", night: false, arena: w => siteArena(w, "sovereign_altar", -8)},
};

// ---------------------------------------------------------------- one fight

/**
 * Command. Run one fight with the bot.
 *
 * @param {string} key boss key
 * @param {number} tier loadout tier
 * @param {(game: object, bot: object, step: number) => (boolean|void)} [onFrame] called after every fight frame (tracing); returning true stops the fight
 * @returns {object} result {won, died, seconds, hpLeft (share), phases (set), byPhase, potions, drops, summoned}
 */
export function runFight(key, tier, onFrame = null) {
  const cfg = FIGHTS[key], seed = cfg.seed ?? WORLD_SEED, world = generateWorld({seed, size: "tiny"});
  const game = new Game(world, {seed});
  const arena = cfg.arena(world), p = game.player;
  giveLoadout(game, tier);
  game.teleportPlayer(arena.x * TILE, arena.floorY * TILE - p.h);
  for (let i = 0; i < 30; i++) game.update(DT);  // land
  if (cfg.night) game.time.hour = NIGHT_HOUR;
  const phases = new Set();
  let ended = null;
  const messages = [];
  game.on("message", d => messages.push(d.text));
  game.on("boss", d => { if (d.state === "phase") phases.add(d.phase); if (d.state === "end") ended = d; });
  p.inv.add(cfg.item, 1);
  p.selected = p.inv.slots.findIndex(s => s?.id === cfg.item);
  if (arena.aim) { p.input.aimX = (arena.aim.x + 0.5) * TILE; p.input.aimY = (arena.aim.y + 0.5) * TILE; }
  p.input.use1 = true;
  for (let i = 0; i < 90 && !game.bosses.active; i++) game.update(DT);
  p.input.use1 = false;
  const summoned = !!game.bosses.active;
  const result = {summoned, messages, won: false, died: false, seconds: 0, phases, hpLeft: 0, potions: 0, byPhase: [], drops: false, bot: null};
  if (!summoned) return result;
  phases.add(1);
  p.selected = 0;
  const bot = new Bot(game);
  const steps = Math.round(MAX_FIGHT_SECONDS / DT);
  let step = 0, lowest = 1;  // lowest share of health reached: potions and regeneration hide how close the fight was, so this is the balance measure
  for (; step < steps && game.bosses.active; step++) {
    bot.step();
    game.update(DT);
    lowest = Math.min(lowest, p.hp / p.stats.maxHpTotal);
    if (onFrame?.(game, bot, step) === true || p.dead) break;  // a callback may stop the fight early by returning true
  }
  result.seconds = step * DT;
  result.died = p.dead;
  result.won = !!ended?.won && !p.dead;
  result.hpLeft = lowest;
  result.potions = bot.stats.potions;
  result.byPhase = bot.stats.byPhase.map(v => Math.round(v));
  if (result.won) result.drops = collectDrops(game, bot, key);
  return result;
}

/** Command. After the kill the bot stays put for a few seconds; true when the boss's guaranteed drops and its bag are in the pack or on the floor. */
function collectDrops(game, bot, key) {
  const p = game.player;
  for (let i = 0; i < SETTLE_SECONDS / DT; i++) { bot.step(); game.update(DT); }
  const have = id => p.inv.count(id) + game.drops.filter(d => d.item.id === id).reduce((n, d) => n + d.item.n, 0);
  const table = DROPS[key];
  return table.guaranteed.every(g => have(g.item) > 0) && have(table.bag) > 0;
}

// ---------------------------------------------------------------- the tests

/** Command. Static checks of the tables. */
function testData() {
  const problems = [...bossDataProblems(), ...loadoutProblems()];
  check("boss and loadout tables are consistent", problems.length === 0, problems.join("; "));
  for (const key of BOSS_KEYS) {
    const def = BOSSES[key], item = ITEM[def.summon.item];
    check(`${key}: summon item ${def.summon.item} exists and names the boss`, !!item && item.use === "summon_boss" && item.boss === key && item.area === def.summon.area && item.time === def.summon.time);
  }
  check("Gearwright pool is core + two arms", totalPool(BOSSES.gearwright) === 4200 + 2 * 1800);
}

/** Command. The boss fights. */
function testFights(keys) {
  const rows = [];
  for (const key of keys) {
    const cfg = FIGHTS[key], def = BOSSES[key];
    const r = runFight(key, cfg.tier);
    rows.push({key, tier: cfg.tier, ...r});
    check(`${key}: summoned through the item`, r.summoned, r.summoned ? "" : r.messages.join(" | "));
    if (!r.summoned) continue;
    check(`${key}: beaten by the tier ${cfg.tier} bot, bot alive`, r.won, `${r.seconds.toFixed(0)} s, ${(r.hpLeft * 100).toFixed(0)}% hp left, ${r.potions} potions`);
    check(`${key}: fight lasted at least ${MIN_FIGHT_SECONDS} s`, r.seconds >= MIN_FIGHT_SECONDS, `${r.seconds.toFixed(0)} s`);
    check(`${key}: all three phases reached`, [1, 2, 3].every(n => r.phases.has(n)), [...r.phases].join(","));
    check(`${key}: bot health left in ${HP_LEFT_RANGE.map(v => v * 100).join("-")}%`, r.hpLeft >= HP_LEFT_RANGE[0] && r.hpLeft <= HP_LEFT_RANGE[1], `${(r.hpLeft * 100).toFixed(0)}%`);
    check(`${key}: drops (guaranteed items and the bag) landed`, r.drops);
    if (def.tier >= 2 && BOSS_KEYS.indexOf(key) >= 2) {
      const weak = runFight(key, 1);
      check(`${key}: the tier 1 kit does not win`, !weak.won, weak.won ? `won in ${weak.seconds.toFixed(0)} s` : `${weak.died ? "died" : "timed out"} at ${weak.seconds.toFixed(0)} s`);
    }
  }
  console.log("\nboss        tier  result   sec   hp-left  potions  damage taken by phase (1,2,3)");
  for (const r of rows) console.log(`${r.key.padEnd(11)} ${String(r.tier).padEnd(5)} ${(r.won ? "WIN" : r.died ? "DIED" : "TIMEOUT").padEnd(8)} ${r.seconds.toFixed(0).padStart(4)}  ${(r.hpLeft * 100).toFixed(0).padStart(6)}%  ${String(r.potions).padStart(6)}   ${r.byPhase.slice(1).join(" / ")}`);
}

// ---------------------------------------------------------------- performance and drawing

/** Command. Wrap the update of every boss entity so the time spent in them can be summed per frame. Returns {frameMs: number[]}. */
function timeBossUpdates(game, stats) {
  for (const e of game.enemies) {
    if (!e.update || e.timed) continue;
    const inner = e.update;
    e.timed = true;
    e.update = (g, dt) => { const t = performance.now(); inner(g, dt); stats.frame += performance.now() - t; };
  }
}

/** Command. One boss's update cost over the first PERF_STEPS frames of a real fight (main entity plus all its parts, per frame), and the sprite keys its draw calls asked for over the whole fight. */
function measureBoss(key) {
  const stats = {frame: 0, frames: [], keys: new Set()};
  const batch = {draw: k => stats.keys.add(k), rect() {}, glow() {}};
  runFight(key, FIGHTS[key].tier, (game, bot, step) => {
    if (step % 30 === 0) timeBossUpdates(game, stats);  // guards and drones join later
    if (step < PERF_STEPS) stats.frames.push(stats.frame);  // timing: the first PERF_STEPS frames; sprite keys: the whole fight
    stats.frame = 0;
    for (const e of game.enemies) if (!e.dead && e.draw && e.kind !== "creature") e.draw(batch, game, step * DT);
  });
  return {avgMs: stats.frames.reduce((a, b) => a + b, 0) / stats.frames.length, keys: stats.keys};
}

/** Command. Performance line and the sprite-key check for every boss. */
function testPerformanceAndArt() {
  for (const key of BOSS_KEYS) {
    const {avgMs, keys} = measureBoss(key);
    check(`${key}: one boss update averages under ${PERF_BUDGET_MS} ms`, avgMs < PERF_BUDGET_MS, `${avgMs.toFixed(3)} ms over ${PERF_STEPS} steps`);
    const missing = [...keys].filter(k => !(k in BOSS_SPRITES) && !k.startsWith("proj:") && k !== "px");
    check(`${key}: every sprite key its draw code uses is painted`, missing.length === 0, `${keys.size} keys${missing.length ? ", missing: " + missing.join(", ") : ""}`);
  }
}

// ---------------------------------------------------------------- events

const EVENT_SEED = 7;
const NIGHTS_SAMPLED = 1000;  // schedule statistics: nights and days looked at
const FRACTION_TOLERANCE = 0.4;  // sampled share may differ from the target by this fraction of the target
const SECONDS = 60;  // one second in steps
const GLOAM_OBSERVE_SECONDS = 90, FALL_SECONDS = 60, MARCH_SECONDS = 45, WEATHER_OBSERVE_SECONDS = 25, WIND_SECONDS = 4;
const GLOAM_KEYS = ["gloamling", "moon_howler", "veil_witch"], GREMLIN_KEYS = ["gremlin_scrapper", "gremlin_sapper", "gremlin_warlock"];
const MIN_WIND_SHIFT = 20;  // px: the blizzard must move a standing player at least this far in WIND_SECONDS

/** Command. A fresh game on the shared event-test world: the player is healed every step so long runs measure the events, not the player's luck. */
function eventGame(world, {tier = 1, spawner = false} = {}) {
  const game = new Game(world, {seed: EVENT_SEED});
  giveLoadout(game, 6);
  for (let i = 1; i < tier; i++) game.flags[`beat_${BOSS_KEYS[i - 1]}`] = true;
  if (!spawner) game.spawner.update = () => {};
  game.update(DT);
  return game;
}

/** Command. Run n seconds; the player is kept alive. */
function runSeconds(game, seconds, onStep = null) {
  for (let i = 0; i < seconds * SECONDS; i++) {
    game.player.hp = game.player.stats.maxHpTotal;
    game.update(DT);
    onStep?.(i);
  }
}

/** Query. How many entities of these creature keys are alive. */
const countKeys = (game, keys) => game.enemies.filter(e => keys.includes(e.key) && !e.dead).length;

/** Query. How many of item `id` the player holds plus those lying on the ground. */
const haveItem = (game, id) => game.player.inv.count(id) + game.drops.filter(d => d.item.id === id).reduce((n, d) => n + d.item.n, 0);

/** Command. The calendar: deterministic, with sensible shares. */
function testSchedule() {
  const nights = Array.from({length: NIGHTS_SAMPLED}, (_, n) => scheduleNight(EVENT_SEED, n + 2));
  const again = Array.from({length: NIGHTS_SAMPLED}, (_, n) => scheduleNight(EVENT_SEED, n + 2));
  check("schedule: the same seed and night always give the same event", nights.every((k, i) => k === again[i]));
  const share = key => nights.filter(k => k === key).length / NIGHTS_SAMPLED;
  check("schedule: Gloam Moon on about 15% of nights", Math.abs(share("gloam_moon") - 0.15) < 0.15 * FRACTION_TOLERANCE, `${(share("gloam_moon") * 100).toFixed(1)}%`);
  check("schedule: Starfall on about 20% of nights", Math.abs(share("starfall") - 0.2) < 0.2 * FRACTION_TOLERANCE, `${(share("starfall") * 100).toFixed(1)}%`);
  const days = Array.from({length: NIGHTS_SAMPLED}, (_, d) => scheduleDay(EVENT_SEED, d + 1, 4, true));
  const weather = days.filter(d => d.weather), blizzards = weather.filter(d => d.weather.key === "blizzard");
  check("schedule: weather on about 30% of days, blizzards among them once Rimeheart is down", Math.abs(weather.length / NIGHTS_SAMPLED - 0.3) < 0.3 * FRACTION_TOLERANCE && blizzards.length > 0 && blizzards.length < weather.length, `${weather.length} weather days, ${blizzards.length} blizzards`);
  check("schedule: no blizzards before Rimeheart", Array.from({length: NIGHTS_SAMPLED}, (_, d) => scheduleDay(EVENT_SEED, d + 1, 4, false)).every(d => d.weather?.key !== "blizzard"));
  check("schedule: no raids before tier 3", Array.from({length: NIGHTS_SAMPLED}, (_, d) => scheduleDay(EVENT_SEED, d + 1, 2, true)).every(d => d.raidHour === null) && days.some(d => d.raidHour !== null));
  check("schedule: raid waves grow and a raid has 28 gremlins", raidWave(0).length === 4 && raidWave(3).length === 10 && raidTotal(4) === 28 && raidWave(2).includes("gremlin_warlock") && !raidWave(0).includes("gremlin_sapper"));
}

/** Command. The calendar drives the manager: a due night event and a due weather day start by themselves; a spent night does not repeat. */
function testNaturalStarts(world) {
  const night = Array.from({length: 200}, (_, n) => n + 2).find(n => scheduleNight(EVENT_SEED, n) === "gloam_moon");
  const game = eventGame(world);
  game.time.day = night; game.time.hour = 20;
  game.update(DT);
  check("natural: the calendar starts Gloam Moon on its night", game.events.major?.key === "gloam_moon", `night ${night}`);
  const quiet = Array.from({length: 200}, (_, n) => n + 2).find(n => scheduleNight(EVENT_SEED, n) === null);
  const game2 = eventGame(world);
  game2.time.day = quiet; game2.time.hour = 20;
  game2.update(DT);
  check("natural: a quiet night stays quiet", game2.events.major === null);
  const day = Array.from({length: 200}, (_, d) => d + 1).find(d => scheduleDay(EVENT_SEED, d, 1, false).weather);
  const game3 = eventGame(world);
  game3.time.day = day; game3.time.hour = scheduleDay(EVENT_SEED, day, 1, false).weather.hour + 0.2;
  game3.update(DT);
  check("natural: the calendar starts the weather on its day", game3.events.weather?.key === "rain", `day ${day}`);
  const game4 = eventGame(world);
  game4.events.queued.gloam_moon = true;
  game4.time.day = quiet; game4.time.hour = 20;
  game4.update(DT);
  check("natural: a queued Gloam Charm starts the next night even when the calendar is quiet", game4.events.major?.key === "gloam_moon");
}

/** Command. Gloam Moon: tint, spawn rules, event creatures, HUD, end. */
function testGloam(world) {
  const game = eventGame(world, {spawner: true});
  game.time.hour = NIGHT_HOUR;
  game.events.start("gloam_moon", {duration: 2 * GLOAM_OBSERVE_SECONDS});
  runSeconds(game, GLOAM_OBSERVE_SECONDS);
  const tint = game.events.skyTint(), rules = game.events.spawnRules();
  check("gloam: violet sky tint [r, g, b, mix]", tint?.length === 4 && tint[2] > tint[1] && tint[3] > 0.4, JSON.stringify(tint));
  check("gloam: double spawn rate and event creatures offered", rules.rateMultiplier === 2 && GLOAM_KEYS.every(k => rules.extra.some(x => x.key === k)));
  check("gloam: gloamlings, howlers and witches turned up", countKeys(game, GLOAM_KEYS) >= 3, `${countKeys(game, GLOAM_KEYS)} alive`);
  check("gloam: HUD {name, progress} about half way", game.events.hud()?.name === "Gloam Moon" && Math.abs(game.events.hud().progress - 0.5) < 0.05, JSON.stringify(game.events.hud()));
  check("gloam: active is truthy while it runs", !!game.events.active);
  runSeconds(game, GLOAM_OBSERVE_SECONDS + 1);
  check("gloam: ends, tint gone, active null", game.events.active === null && game.events.skyTint() === null && game.events.hud() === null);
}

/** Command. Starfall: stars fall near the player and land as items; comets only after tier 3. */
function testStarfall(world) {
  for (const tier of [1, 4]) {
    const game = eventGame(world, {tier});
    game.rng.chance = () => true;  // every landing star is a crystal and every dust roll hits: the test is about what lands, not how often
    game.time.hour = NIGHT_HOUR;
    let stars = 0, comets = 0;
    const dropStar = game.events.dropStar.bind(game.events), dropComet = game.events.dropComet.bind(game.events);
    game.events.dropStar = () => { stars++; dropStar(); };
    game.events.dropComet = () => { comets++; dropComet(); };
    game.events.start("starfall", {duration: FALL_SECONDS});
    runSeconds(game, FALL_SECONDS + 5);
    check(`starfall (tier ${tier}): stars fell and landed as star crystals`, stars >= 15 && haveItem(game, "star_crystal") >= 10, `${stars} stars, ${haveItem(game, "star_crystal")} crystals`);
    if (tier >= 3) check("starfall (tier 4): comets fell and left cometite ore", comets >= 2 && haveItem(game, "cometite_ore") >= 2, `${comets} comets, ${haveItem(game, "cometite_ore")} ore`);
    else check("starfall (tier 1): no comets before tier 3", comets === 0 && haveItem(game, "cometite_ore") === 0);
    check(`starfall (tier ${tier}): ended and nothing left in the air`, game.events.major === null && game.events.falls.length === 0);
  }
}

/** Command. Gremlin Raid: marches in, waves, banner, three endings, loot. */
function testRaid(world) {
  const game = eventGame(world, {tier: 3});
  const p = game.player, px = () => p.x + p.w / 2;
  game.events.start("gremlin_raid", {dir: 1});
  const ev = game.events.major, banner = game.events.banner;
  check("raid: banner entity stands far to the chosen side", banner && !banner.dead && banner.x - p.x > 20 * TILE, banner ? `${Math.round((banner.x - p.x) / TILE)} tiles east` : "no banner");
  check("raid: first wave of scrappers is out", countKeys(game, ["gremlin_scrapper"]) === 4 && game.events.raiders.length === 4);
  let nearest = Infinity;
  runSeconds(game, MARCH_SECONDS, () => { for (const e of game.events.raiders) nearest = Math.min(nearest, Math.abs(e.x + e.w / 2 - px())); });
  check("raid: gremlins march in on the player", nearest < 8 * TILE, `closest ${Math.round(nearest / TILE)} tiles`);
  check("raid: next wave came by its timer", ev.wave >= 2, `wave ${ev.wave}`);
  const seenKeys = new Set(game.events.raiders.map(e => e.key));
  let guard = 0;
  while (game.events.major === ev && guard++ < 200) {  // kill the field each second so the waves come one after another
    for (const e of [...game.events.raiders]) { seenKeys.add(e.key); hurtCreature(game, e, {dmg: 99999, source: "test"}); }
    runSeconds(game, 1);
    const hud = game.events.hud();
    if (hud && (hud.progress < 0 || hud.progress > 1)) throw new Error(`raid hud out of range: ${hud.progress}`);
  }
  check("raid: all four waves came and the raid ended won", ev.wave === 4 && game.events.major === null, `wave ${ev.wave}`);
  check("raid: sappers and warlocks joined the scrappers", GREMLIN_KEYS.every(k => seenKeys.has(k)), [...seenKeys].join(","));
  check("raid: reward lies where the banner stood", haveItem(game, "scrap_gear") >= 8 && haveItem(game, "gremlin_fuse") >= 3 && game.player.coins > 0 && !game.enemies.some(e => e.key === "gremlin_banner_pole" && !e.dead));

  const g2 = eventGame(world, {tier: 3});
  g2.events.start("gremlin_raid", {dir: -1});
  runSeconds(g2, 2);
  hurtCreature(g2, g2.events.banner, {dmg: 99999, source: "test"});
  runSeconds(g2, 1);
  check("raid: cutting the banner down breaks the raid, gremlins scatter, reward paid", g2.events.major === null && countKeys(g2, GREMLIN_KEYS) === 0 && haveItem(g2, "scrap_gear") >= 8);

  const g3 = eventGame(world, {tier: 3});
  g3.events.start("gremlin_raid", {dir: 1});
  g3.killPlayer("test");
  runSeconds(g3, 1);
  check("raid: the player's death ends it as lost and clears the field", g3.events.major === null && countKeys(g3, GREMLIN_KEYS) === 0 && !g3.enemies.some(e => e.key === "gremlin_banner_pole" && !e.dead));

  const g4 = eventGame(world, {tier: 3});
  check("raid: the Gremlin Banner item starts it through tryTrigger", g4.events.tryTrigger({event: "gremlin_raid"}) === true && g4.events.major?.key === "gremlin_raid" && g4.events.tryTrigger({event: "gremlin_raid"}) === false);
  const g5 = eventGame(world);
  check("raid: the Gloam Charm queues a night from daytime", g5.events.tryTrigger({event: "gloam_moon"}) === true && g5.events.queued.gloam_moon === true && g5.events.major === null);
}

/** Command. Weather: darkness, the blizzard's push in the frost biome only. */
function testWeather(world) {
  const game = eventGame(world);
  game.events.start("rain", {duration: 2 * WEATHER_OBSERVE_SECONDS});
  runSeconds(game, WEATHER_OBSERVE_SECONDS);
  check("rain: darkens the view (stormLevel 0.2-0.4) and pushes nobody", game.events.stormLevel() > 0.2 && game.events.stormLevel() < 0.4 && game.events.wind() === 0, game.events.stormLevel().toFixed(2));
  check("blizzard far from the frost biome is only rain", (() => { game.events.start("blizzard"); runSeconds(game, WEATHER_OBSERVE_SECONDS); return game.events.stormLevel() < 0.4 && game.events.wind() === 0; })());

  const span = world.meta.surfaceBiomes.find(b => b.key === "frost"), tx = (span.x0 + span.x1) >> 1;
  const shift = withBlizzard => {
    const g = eventGame(world);
    g.teleportPlayer(tx * TILE, (world.meta.surface[tx] - 3) * TILE);
    runSeconds(g, 1);
    if (withBlizzard) g.events.start("blizzard", {dir: 1, duration: 600});
    runSeconds(g, WEATHER_OBSERVE_SECONDS);
    const x0 = g.player.x;
    runSeconds(g, WIND_SECONDS);
    return {dx: g.player.x - x0, storm: g.events.stormLevel(), wind: g.events.wind()};
  };
  const calm = shift(false), storm = shift(true);
  check("blizzard in the frost biome cuts the view (stormLevel above 0.7)", storm.storm > 0.7, storm.storm.toFixed(2));
  check("blizzard in the frost biome pushes the player", storm.wind > 0 && storm.dx - calm.dx > MIN_WIND_SHIFT, `${calm.dx.toFixed(0)} px calm, ${storm.dx.toFixed(0)} px in the storm`);
  const stop = eventGame(world);
  stop.events.start("rain", {duration: 3});
  runSeconds(stop, 5);
  check("rain ends by itself", stop.events.weather === null);
}

/** Command. Save and load: the manager's JSON round trip, and the real world file round trip with a raid running. */
async function testEventSave(world) {
  for (const key of ["gloam_moon", "starfall", "gremlin_raid", "rain", "blizzard"]) {
    const game = eventGame(world, {tier: 3});
    game.time.hour = NIGHT_HOUR;
    game.events.start(key, {duration: 100, dir: 1});
    runSeconds(game, 3);
    const state = JSON.parse(JSON.stringify(game.events.toJSON()));
    const copy = new EventManager(eventGame(world, {tier: 3}));
    copy.load(state);
    const [a, b] = [game.events.toJSON(), copy.toJSON()].map(s => JSON.stringify({major: s.major && s.major.key, weather: s.weather && s.weather.key, t: (s.major ?? s.weather).t}));
    check(`save: ${key} survives toJSON and load`, a === b, a);
  }
  const game = eventGame(world, {tier: 3});
  game.events.start("gremlin_raid", {dir: 1});
  runSeconds(game, 3);
  hurtCreature(game, game.events.banner, {dmg: 50, source: "test"});
  const hp = game.events.banner.hp, wave = game.events.major.wave;
  game.events.save();
  const loaded = await loadWorld(await saveWorld(game));
  const game2 = new Game(loaded.world, {seed: EVENT_SEED});
  restoreGame(game2, loaded.state);
  game2.spawner.update = () => {};
  game2.update(DT);
  check("save: a raid in a world file comes back with its banner health and wave count", game2.events.major?.key === "gremlin_raid" && game2.events.banner?.hp === hp && game2.events.major.wave === wave, `banner ${game2.events.banner?.hp}/${hp}, wave ${game2.events.major?.wave}/${wave}`);
  const ev2 = game2.events.major;
  for (let guard = 0; game2.events.major === ev2 && guard < 200; guard++) {  // finish it the same way as above: kill the field each second
    for (const e of [...game2.events.raiders]) hurtCreature(game2, e, {dmg: 99999, source: "test"});
    runSeconds(game2, 1);
  }
  check("save: the loaded raid can still be won", game2.events.major === null && ev2.wave === ev2.waves);
}

/** Command. Every event test. */
async function testEvents() {
  const world = generateWorld({seed: EVENT_SEED, size: "tiny"});
  testSchedule();
  testNaturalStarts(world);
  testGloam(world);
  testStarfall(world);
  testRaid(world);
  testWeather(world);
  await testEventSave(world);
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const wanted = process.argv.slice(2), only = wanted[0] === "events" ? "events" : wanted[0] === "perf" ? "perf" : null;
  if (!only) {
    console.log("boss tests: data");
    testData();
    const keys = wanted.length ? wanted : BOSS_KEYS;
    console.log(`\nboss tests: fights (${keys.join(", ")})`);
    testFights(keys);
  }
  if (!only && wanted.length) { console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`); process.exit(failed === 0 ? 0 : 1); }  // named bosses: fights only
  if (!only || only === "perf") { console.log("\nboss tests: performance and sprite keys"); testPerformanceAndArt(); }
  if (!only || only === "events") { console.log("\nevent tests"); await testEvents(); }
  console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
  process.exit(failed === 0 ? 0 : 1);
}
