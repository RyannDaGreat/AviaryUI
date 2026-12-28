/**
 * EventManager: world events. One MAJOR event at a time (Gloam Moon, Gremlin Raid, Starfall) plus WEATHER (rain, blizzard) that runs beside it.
 *
 * What the player sees:
 *   Gloam Moon    a violet night, twice the spawns, gloamlings / moon howlers / veil witches on the surface. Runs until dawn.
 *   Gremlin Raid  an army walks in from one side behind a banner, in waves. Clear the waves, or cut the banner down to break the raid early.
 *   Starfall      stars fall near the player at night. Most only flash and boom; a few land as Star Crystals. After tier 3 comets come too and leave cometite ore.
 *   Rain          the sky darkens and drips. Blizzard (after Rimeheart falls): in the frost biome it pushes the player sideways and cuts the view.
 *
 * Schedule: deterministic from the world seed and the day number (a pure hash, never `game.rng`, so playing differently does not move the events).
 * `game.rng` is used only for details inside an event (where a star lands, which gremlin comes).
 * Triggers: `start(key)` (tests, debug), `tryTrigger(itemDef)` (items with `use: "event"`).
 *
 * UI contract: `hud()` {name, progress 0..1} or null; `skyTint()` [r, g, b, mix] or null; `stormLevel()` 0..1 (the renderer's darkness; includes the boss
 * darkness and blizzard); `wind()` px/s push; `spawnRules()` for the spawner; `active` is the major event (truthy while it runs; NPCs treat it as danger).
 * Events emitted: `event {state: "start" | "end", key, name, outcome?}`, `message`.
 * Save: `toJSON()` / `load()`; the manager keeps itself in `game.flags.events` (save.js stores flags) and reloads when `game.flags` is replaced.
 * A loaded raid brings back its banner and wave count; gremlins that were alive at save time are gone (enemies are not saved).
 */
import {hash2} from "../rng.js";
import {TILE} from "../consts.js";
import {DAY_SECONDS} from "../world/lighting.js";
import {biomeAt} from "../world/biomes.js";
import {spawnProjectile} from "./projectiles.js";
import {makeEntity, centerOf, message, pushPlayerX} from "./bosses/helpers.js";

// ---------------------------------------------------------------- clock and schedule
const HOUR_SECONDS = DAY_SECONDS / 24;
const DAWN_HOUR = 5, DUSK_HOUR = 19.5;  // the same edges as game.isNight()
const SALT = {night: 1, raid: 2, raidHour: 3, weather: 4, weatherHour: 5, weatherLen: 6, weatherKind: 7, nightLen: 8};  // one hash stream per decision
const GLOAM_CHANCE = 0.15, STARFALL_CHANCE = 0.2;  // per night; a night holds at most one of them (the rolls share one number)
const GLOAM_FIRST_NIGHT = 2;  // night 1 is the player's first: no big event yet
const RAID_CHANCE = 0.1, RAID_MIN_TIER = 3, RAID_HOURS = [9, 16];  // per day; a raid is too much before the first guardians are down
const WEATHER_CHANCE = 0.3, WEATHER_START_HOURS = [5, 17], WEATHER_HOURS = [3, 7];  // per day; start window and length in game hours
const BLIZZARD_SHARE = 0.5;  // of weather days once Rimeheart is beaten (DESIGN.md: blizzard events arrive at tier 5)
const FADE_SECONDS = 8;  // an event's sky tint fades in and out over this long so the colour never pops
const SAVE_SECONDS = 2;  // how often the manager copies its state into game.flags

// ---------------------------------------------------------------- Gloam Moon
const GLOAM_TINT = [0.42, 0.2, 0.72], GLOAM_MIX = 0.55;
const GLOAM_RATE = 2;  // "double spawns"
const GLOAM_EXTRA = [{key: "gloamling", weight: 14}, {key: "moon_howler", weight: 7}, {key: "veil_witch", weight: 4}];  // natural weights are 8-9 each

// ---------------------------------------------------------------- Starfall
const STARFALL_TINT = [0.12, 0.16, 0.4], STARFALL_MIX = 0.3;
const STARFALL_SECONDS = [120, 200];
const STAR_GAP = [1.2, 3], STAR_SPREAD_TILES = 36, STAR_MIN_OFFSET_TILES = 6;  // seconds between stars; how far from the player they land (never on their head)
const STAR_HEIGHT = 640, STAR_LIFE = 4, STAR_START_VY = 120, STAR_DRIFT = 60;  // px above the ground at the start; seconds before it is removed; px/s
const STAR_DAMAGE = 12, STAR_DAMAGE_PER_TIER = 4;  // blast at the landing point (radius 1.5 tiles from the projectile def); only matters if you stand there
const STAR_CRYSTAL_CHANCE = 0.02, STAR_DUST_CHANCE = 0.35;  // a Star Crystal is +20 max mana for good (capped by the player's star count), so it is rare
const COMET_MIN_TIER = 3, COMET_GAP = [8, 16], COMET_SPREAD_TILES = 24, COMET_MIN_OFFSET_TILES = 8;
const COMET_HEIGHT = 700, COMET_VX = 240, COMET_LEAD = 0.8, COMET_DAMAGE = 30, COMET_DAMAGE_PER_TIER = 8;  // lead: seconds of drift the start is shifted back by
const COMET_ORE = [2, 4];

// ---------------------------------------------------------------- Gremlin Raid
const RAID_DISTANCE_TILES = 48, RAID_MIN_DISTANCE_TILES = 20;  // banner spawn distance; below the minimum (world edge) the raid comes from the other side
const RAID_WAVES = 4, RAID_WAVE_BASE = 4, RAID_WAVE_GROWTH = 2;  // wave w has base + growth * w gremlins
const RAID_WAVE_SECONDS = 40, RAID_EARLY_SECONDS = 10;  // next wave after this long, or after this long once the field is clear
const RAID_SPREAD_TILES = 3;  // gremlins appear within this many tiles of the banner
const RAID_MAX_SECONDS = 420;  // a raid ends by itself so it cannot hang forever when the player hides underground (gremlins cannot dig)
const BANNER = {w: 14, h: 44, defense: 2, hp: 240, hpPerTier: 60, light: [0.5, 0.3, 0.1]};
const RAID_REWARD = [["scrap_gear", [8, 14]], ["gremlin_fuse", [3, 6]], ["ferrite_bar", [2, 5]]], RAID_COINS = [200, 400];
const SAPPER_FROM_WAVE = 1, WARLOCK_FROM_WAVE = 2, SAPPER_EVERY = 3, WARLOCK_EVERY = 4;  // one sapper per 3 gremlins from wave 1; one warlock per 4 from wave 2

// ---------------------------------------------------------------- weather
const WEATHER_FADE = 12;
const STORM_LEVEL = {rain: 0.3, snow: 0.3, blizzard: 0.8};  // renderer darkness by local weather
const STORM_EASE = 2;  // seconds for the darkness to follow its target (walking into a cave must not snap it)
const BLIZZARD_PUSH = 50;  // px/s drift on the player at full strength (run speed is 190; Rimeheart gusts are 50)
const SURFACE_MARGIN_TILES = 6;  // a player this deep below the surface row (houses, shallow digs) still sees the sky
const WIND_PARTICLE_SPEED = 4;  // snow flies this many times faster than the push so it reads as a gale
const PARTICLES_PER_STEP = {rain: 3, snow: 2, blizzard: 5};
const PARTICLE_HALF_WIDTH = 260, PARTICLE_TOP = 200, SKY_SCAN_TILES = 24;  // emission box around the player; how far up a roof is looked for

// ---------------------------------------------------------------- pure helpers

/**
 * Pure function. A deterministic number in [0, 1) for (seed, index, salt).
 * @example roll(7, 3, SALT.night) === roll(7, 3, SALT.night) // true
 */
export const roll = (seed, index, salt) => hash2(index, salt, seed) / 4294967296;

/**
 * Pure function. Linear pick inside [lo, hi] from a roll.
 * @example span([9, 16], 0.5) // 12.5
 */
export const span = ([lo, hi], r) => lo + (hi - lo) * r;

/**
 * Pure function. Seconds of game time until the clock reaches `target` hour going forward (0 when it is that hour right now).
 * @example secondsUntilHour(22, 5) // 7 hours = 350
 */
export const secondsUntilHour = (now, target) => ((target - now + 24) % 24) * HOUR_SECONDS;

/**
 * Pure function. 0..1 fade: rises over `edge` seconds from the start and falls over `edge` seconds before the end.
 * @example fade(1, 100, 8) // 0.125
 */
export const fade = (t, duration, edge) => Math.max(0, Math.min(1, t / edge, (duration - t) / edge));

/**
 * Pure function. The night a clock reading belongs to: the small hours still count for the evening before.
 * @example nightIndex({day: 4, hour: 2}) // 3
 */
export const nightIndex = time => (time.hour < DAWN_HOUR ? time.day - 1 : time.day);

/**
 * Pure function. Which big night event, if any, a night brings.
 * @example scheduleNight(7, 5) // "starfall", "gloam_moon" or null, the same every run
 */
export function scheduleNight(seed, night) {
  const r = roll(seed, night, SALT.night);
  if (r < GLOAM_CHANCE && night >= GLOAM_FIRST_NIGHT) return "gloam_moon";
  return r < GLOAM_CHANCE + STARFALL_CHANCE ? "starfall" : null;
}

/**
 * Pure function. The daytime plan of a day: `{raidHour, weather: {hour, hours, key} | null}`.
 * @param {number} tier world tier; raids need RAID_MIN_TIER
 * @param {boolean} blizzards Rimeheart is beaten, so weather may be a blizzard
 * @example scheduleDay(7, 12, 4, true) // {raidHour: 11.3 | null, weather: {hour: 8.1, hours: 5.2, key: "rain"} | null}
 */
export function scheduleDay(seed, day, tier, blizzards) {
  const raid = tier >= RAID_MIN_TIER && roll(seed, day, SALT.raid) < RAID_CHANCE;
  const rainy = roll(seed, day, SALT.weather) < WEATHER_CHANCE;
  return {
    raidHour: raid ? span(RAID_HOURS, roll(seed, day, SALT.raidHour)) : null,
    weather: rainy ? {
      hour: span(WEATHER_START_HOURS, roll(seed, day, SALT.weatherHour)), hours: span(WEATHER_HOURS, roll(seed, day, SALT.weatherLen)),
      key: blizzards && roll(seed, day, SALT.weatherKind) < BLIZZARD_SHARE ? "blizzard" : "rain",
    } : null,
  };
}

/**
 * Pure function. The gremlins of wave `wave` (0-based) of a raid, in spawn order: scrappers, with sappers and warlocks mixed in later.
 * @example raidWave(0) // ["gremlin_scrapper" x 4]
 * @example raidWave(2) // 8 gremlins: scrappers, 2 sappers (every 3rd), 2 warlocks (every 4th)
 */
export function raidWave(wave) {
  const size = RAID_WAVE_BASE + RAID_WAVE_GROWTH * wave, out = [];
  for (let i = 1; i <= size; i++) {
    if (wave >= WARLOCK_FROM_WAVE && i % WARLOCK_EVERY === 0) out.push("gremlin_warlock");
    else if (wave >= SAPPER_FROM_WAVE && i % SAPPER_EVERY === 0) out.push("gremlin_sapper");
    else out.push("gremlin_scrapper");
  }
  return out;
}

/**
 * Pure function. Total gremlins in a whole raid.
 * @example raidTotal(4) // 4 + 6 + 8 + 10 = 28
 */
export const raidTotal = waves => Array.from({length: waves}, (_, w) => raidWave(w).length).reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- world queries

/** Query. Surface row (tile y of the first solid tile) of tile column tx, clamped into the world. */
const surfaceRow = (game, tx) => game.world.meta.surface[Math.max(0, Math.min(game.world.width - 1, tx))];

/** Query. Is the player at the surface (not deeper than SURFACE_MARGIN_TILES under it)? */
function onSurface(game) {
  const p = game.player, tx = Math.floor((p.x + p.w / 2) / TILE), ty = Math.floor((p.y + p.h / 2) / TILE);
  return ty < surfaceRow(game, tx) + SURFACE_MARGIN_TILES;
}

/** Query. Is the player standing in the frost surface biome? */
const inFrost = game => biomeAt(game.world, Math.floor((game.player.x + game.player.w / 2) / TILE), Math.floor((game.player.y + game.player.h / 2) / TILE)) === "frost";

/** Query. True when no solid tile is within SKY_SCAN_TILES above the tile (weather particles are not drawn under roofs). */
function openSky(game, tx, ty) {
  for (let y = ty; y > ty - SKY_SCAN_TILES; y--) if (game.world.isSolid(tx, y)) return false;
  return true;
}

// ---------------------------------------------------------------- the major events (a table: key -> behaviour)

/** Query. Duration of Gloam Moon: until the next dawn. */
const gloamDuration = game => secondsUntilHour(game.time.hour, DAWN_HOUR);

/**
 * The major events. Each entry: name, startLine (text or function of the raid side), endLine, duration(game, opt) seconds, begin(mgr, ev), step(mgr, ev, dt),
 * optional resume(mgr, ev) after a load and finish(mgr, ev, outcome), tint(ev) -> [r, g, b, mix] | null, spawnRules(mgr), optional progress(ev) 0..1 (default time).
 */
const MAJOR = {
  gloam_moon: {
    name: "Gloam Moon", startLine: "The moon turns violet. Something is walking in the gloam.", endLine: "The violet fades. Dawn is close.",
    duration: gloamDuration, begin() {}, step() {},
    tint: (ev) => [...GLOAM_TINT, GLOAM_MIX * fade(ev.t, ev.duration, FADE_SECONDS)],
    spawnRules: (mgr) => (onSurface(mgr.game) ? {weights: {}, extra: GLOAM_EXTRA, rateMultiplier: GLOAM_RATE} : {}),
  },
  starfall: {
    name: "Starfall", startLine: "Stars are falling. Keep an eye on the sky.", endLine: "The sky goes quiet.",
    duration: (game, opt) => opt.duration ?? span(STARFALL_SECONDS, roll(game.world.seed, nightIndex(game.time), SALT.nightLen)),
    begin(mgr, ev) { ev.starT = 0; ev.cometT = span(COMET_GAP, 0.5); },
    step(mgr, ev, dt) { mgr.stepStarfall(ev, dt); },
    tint: (ev) => [...STARFALL_TINT, STARFALL_MIX * fade(ev.t, ev.duration, FADE_SECONDS)],
    spawnRules: () => ({}),
  },
  gremlin_raid: {
    name: "Gremlin Raid", startLine: dir => `Gremlins are marching in from the ${dir < 0 ? "west" : "east"}!`, endLine: "The raid is over.",
    duration: () => RAID_MAX_SECONDS,
    begin(mgr, ev) { mgr.beginRaid(ev); },
    resume(mgr, ev) { if (ev.bannerHp > 0) mgr.placeBanner(ev); },
    step(mgr, ev, dt) { mgr.stepRaid(ev, dt); },
    finish(mgr, ev, outcome) { mgr.finishRaid(ev, outcome); },
    tint: () => null,
    spawnRules: () => ({rateMultiplier: 0.5}),  // the raid is the threat: fewer wanderers
    progress: ev => (ev.total ? Math.min(1, (ev.spawned - ev.alive) / ev.total) : 0),
  },
};
const MAJOR_KEYS = Object.keys(MAJOR), NIGHT_EVENTS = ["gloam_moon", "starfall"], WEATHER_KEYS = ["rain", "blizzard"];

export class EventManager {
  constructor(game) {
    this.game = game;
    this.reset();
    this.flagsRef = null;
    this.saveT = 0;
    this.stormNow = 0;  // eased darkness
    this.view = {surface: false, frost: false};
  }

  /** Command. Forget everything (a new game or a load replaced the world's flags). Does not remove entities. */
  reset() {
    this.major = null;  // {key, t, duration, ...plain data}
    this.weather = null;  // {key, t, duration, dir}
    this.queued = {gloam_moon: false};  // the Gloam Charm waits for the next night
    this.done = {night: -1, raid: -1, weather: -1};  // last night / day each natural start was decided for
    this.banner = null;
    this.raiders = [];
    this.falls = [];  // {p, kind} stars and comets in the air
  }

  // ---------------------------------------------------------------- queries for the UI, spawner and renderer

  /** Query. The major event while it runs, else null. */
  get active() { return this.major; }

  /** Query. HUD bar data {name, progress 0..1} for the major event, or null. */
  hud() {
    const ev = this.major;
    if (!ev) return null;
    const def = MAJOR[ev.key];
    return {name: def.name, progress: Math.max(0, Math.min(1, def.progress ? def.progress(ev) : ev.t / ev.duration))};
  }

  /** Query. Sky tint [r, g, b, mix 0..1] or null (the renderer mixes the sky colour toward it). */
  skyTint() {
    const ev = this.major, w = this.weather;
    if (ev) { const t = MAJOR[ev.key].tint(ev); if (t) return t; }
    return w && this.view.surface ? [0.5, 0.55, 0.62, 0.3 * fade(w.t, w.duration, WEATHER_FADE)] : null;
  }

  /** Query. Darkness 0..1 for the renderer: weather, plus whatever the bosses ask for (their darkness and blizzard are not read by the renderer directly). */
  stormLevel() {
    const b = this.game.bosses;
    return Math.max(this.stormNow, b.darkness?.() ?? 0, b.storm?.() ?? 0);
  }

  /** Query. Sideways push on the player from the weather, px/s (positive pushes right). */
  wind() {
    const w = this.weather;
    return w && this.localKind() === "blizzard" ? w.dir * BLIZZARD_PUSH * fade(w.t, w.duration, WEATHER_FADE) : 0;
  }

  /** Query. Spawn rules for the spawner: `{weights, extra, rateMultiplier}` (empty when nothing changes). */
  spawnRules() { return this.major ? MAJOR[this.major.key].spawnRules(this) : {}; }

  /** Query. The weather the player is in right now: "rain", "snow" (rain in the frost biome), "blizzard" or null. */
  localKind() {
    if (!this.weather || !this.view.surface) return null;
    if (this.view.frost) return this.weather.key === "blizzard" ? "blizzard" : "snow";
    return "rain";
  }

  // ---------------------------------------------------------------- starting and ending

  /**
   * Command. Start an event by key now (the major one replaces a running major event; weather replaces weather).
   *
   * @param {"gloam_moon" | "gremlin_raid" | "starfall" | "rain" | "blizzard"} key
   * @param {{duration?: number, dir?: number}} [opt] duration seconds; dir -1 / 1 sets the side a raid and a blizzard come from
   * @returns {object} the running event
   */
  start(key, opt = {}) {
    if (WEATHER_KEYS.includes(key)) return this.startWeather(key, opt);
    const def = MAJOR[key];
    if (!def) throw new Error(`events: unknown event "${key}" (known: ${[...MAJOR_KEYS, ...WEATHER_KEYS].join(", ")})`);
    if (this.major) this.end("replaced");
    const ev = {key, t: 0, duration: opt.duration ?? def.duration(this.game, opt), dir: opt.dir ?? this.game.rng.sign()};
    if (NIGHT_EVENTS.includes(key)) this.done.night = nightIndex(this.game.time);  // this night's roll is spent
    this.major = ev;
    def.begin(this, ev);
    const line = typeof def.startLine === "function" ? def.startLine(ev.dir) : def.startLine;
    message(this.game, line, "#d8b8ff");
    this.game.emit("event", {state: "start", key, name: def.name});
    this.save();
    return ev;
  }

  /** Command. Start weather: it lasts `opt.duration` seconds or a day-roll length. */
  startWeather(key, opt = {}) {
    const g = this.game;
    this.weather = {key, t: 0, duration: opt.duration ?? span(WEATHER_HOURS, 0.5) * HOUR_SECONDS, dir: opt.dir ?? g.rng.sign()};
    message(g, key === "blizzard" ? "A blizzard is rolling in." : "Rain clouds gather.", "#a8c8e8");
    g.emit("event", {state: "start", key, name: key});
    this.save();
    return this.weather;
  }

  /** Command. End the major event (outcome "won", "lost", "done" or "replaced"). Raids clean up their gremlins and banner. */
  end(outcome = "done") {
    const ev = this.major;
    if (!ev) return;
    const def = MAJOR[ev.key];
    def.finish?.(this, ev, outcome);
    this.major = null;
    if (outcome !== "replaced") message(this.game, outcome === "lost" ? "The gremlins lose interest and wander off." : def.endLine, "#d8b8ff");
    this.game.emit("event", {state: "end", key: ev.key, name: def.name, outcome});
    this.save();
  }

  /** Command. End the weather. */
  stopWeather() {
    if (!this.weather) return;
    this.game.emit("event", {state: "end", key: this.weather.key, name: this.weather.key, outcome: "done"});
    this.weather = null;
    this.save();
  }

  /**
   * Command. Use an event item (`use: "event"`): Gremlin Banner starts a raid at once, Gloam Charm queues the next (or this) night.
   * @param {{event: string, name?: string}} def item definition
   * @returns {boolean} true when the item was used up
   */
  tryTrigger(def) {
    const g = this.game;
    if (this.major || g.bosses.active) { message(g, "Something else already has the world's attention.", "#e0c8a0"); return false; }
    if (def.event === "gloam_moon") {
      if (g.isNight()) this.start("gloam_moon");
      else { this.queued.gloam_moon = true; message(g, "The next night will turn violet.", "#d8b8ff"); this.save(); }
      return true;
    }
    if (def.event === "gremlin_raid") {
      if (!onSurface(g)) { message(g, "The banner needs open sky.", "#e0c8a0"); return false; }
      this.start("gremlin_raid");
      return true;
    }
    throw new Error(`events: item event "${def.event}" is not an event`);
  }

  // ---------------------------------------------------------------- the step

  /** Command. Advance the schedule, the running events and the falling stars by dt seconds. */
  update(dt) {
    const g = this.game;
    this.syncFlags();
    this.view.surface = onSurface(g);
    this.view.frost = this.view.surface && inFrost(g);
    this.stepFalls();
    if (!g.bosses.active) {  // time stands still in boss arenas: no stars or gremlins into a boss fight
      this.scheduleStarts();
      this.stepMajor(dt);
      this.stepWeather(dt);
    }
    this.stepStorm(dt);
    this.saveT += dt;
    if (this.saveT >= SAVE_SECONDS) { this.saveT = 0; this.save(); }
  }

  /** Command. Start the events the calendar says are due now. */
  scheduleStarts() {
    const g = this.game, seed = g.world.seed, {day, hour} = g.time;
    if (g.isNight() && !this.major && this.done.night !== nightIndex(g.time)) {
      this.done.night = nightIndex(g.time);
      const key = this.queued.gloam_moon ? "gloam_moon" : scheduleNight(seed, this.done.night);
      this.queued.gloam_moon = false;
      if (key) this.start(key);
    }
    const plan = scheduleDay(seed, day, g.tier(), !!g.flags.beat_rimeheart);
    if (plan.raidHour !== null && this.done.raid !== day && hour >= plan.raidHour && hour < DUSK_HOUR && !this.major && this.view.surface) {
      this.done.raid = day;
      this.start("gremlin_raid");
    }
    const w = plan.weather;
    if (w && this.done.weather !== day && !this.weather && hour >= w.hour && hour < DUSK_HOUR) {
      this.done.weather = day;
      this.startWeather(w.key, {duration: w.hours * HOUR_SECONDS, dir: roll(seed, day, SALT.weatherKind) < 0.5 ? -1 : 1});
    }
  }

  /** Command. Run the major event and end it when its time is up. */
  stepMajor(dt) {
    const ev = this.major;
    if (!ev) return;
    ev.t += dt;
    MAJOR[ev.key].step(this, ev, dt);
    if (this.major === ev && ev.t >= ev.duration) this.end("done");
  }

  /** Command. Weather clock, blizzard push, and particles. */
  stepWeather(dt) {
    const w = this.weather, g = this.game;
    if (!w) return;
    w.t += dt;
    if (w.t >= w.duration) { this.stopWeather(); return; }
    const wind = this.wind();
    pushPlayerX(g, wind, dt);
    this.emitWeatherParticles(wind, fade(w.t, w.duration, WEATHER_FADE));
  }

  /** Command. Rain or snow around the player, only where the sky is open. Cosmetic: uses Math.random on purpose (never changes game state). */
  emitWeatherParticles(wind, level) {
    const kind = this.localKind();
    if (!kind) return;
    const g = this.game, p = g.player, cx = p.x + p.w / 2, cy = p.y + p.h / 2, snowy = kind !== "rain";
    const n = PARTICLES_PER_STEP[kind] * level;
    for (let i = 0; i < n; i++) {
      if (i + Math.random() >= n) break;
      const x = cx + (Math.random() * 2 - 1) * PARTICLE_HALF_WIDTH, y = cy - PARTICLE_TOP - Math.random() * PARTICLE_TOP / 2;
      if (!openSky(g, Math.floor(x / TILE), Math.floor(y / TILE))) continue;
      g.particles.emit({x, y, vx: wind * WIND_PARTICLE_SPEED + (snowy ? (Math.random() - 0.5) * 40 : -30), vy: snowy ? 90 + Math.random() * 60 : 420, life: snowy ? 2.2 : 0.8, size: snowy ? 2 : 1.5, color: snowy ? "#f0f6ff" : "#9ec8ff", shrink: false});
    }
  }

  /** Command. Ease the darkness toward what the local weather asks for. */
  stepStorm(dt) {
    const w = this.weather, kind = this.localKind();
    const target = w && kind ? STORM_LEVEL[kind] * fade(w.t, w.duration, WEATHER_FADE) : 0;
    this.stormNow += (target - this.stormNow) * Math.min(1, dt / STORM_EASE);
  }

  // ---------------------------------------------------------------- Starfall

  /** Command. Spawn stars and comets on their timers. */
  stepStarfall(ev, dt) {
    const g = this.game;
    ev.starT -= dt;
    ev.cometT -= dt;
    if (!this.view.surface) return;  // underground there is no sky to fall from
    if (ev.starT <= 0) { ev.starT = span(STAR_GAP, g.rng.next()); this.dropStar(); }
    if (ev.cometT <= 0) { ev.cometT = span(COMET_GAP, g.rng.next()); if (g.tier() >= COMET_MIN_TIER) this.dropComet(); }
  }

  /** Command. One star on a random column near the player (never within STAR_MIN_OFFSET_TILES). */
  dropStar() {
    const g = this.game, tx = this.columnNearPlayer(STAR_MIN_OFFSET_TILES, STAR_SPREAD_TILES), y = surfaceRow(g, tx) * TILE - STAR_HEIGHT;
    const dmg = STAR_DAMAGE + STAR_DAMAGE_PER_TIER * g.tier();
    const p = spawnProjectile(g, "star_rain", (tx + 0.5) * TILE, y, g.rng.range(-STAR_DRIFT, STAR_DRIFT), STAR_START_VY, {owner: "enemy", dmg, life: STAR_LIFE, source: "a falling star"});
    this.falls.push({p, kind: "star"});
  }

  /** Command. One comet: it comes in at a slant and leaves cometite ore where it lands. */
  dropComet() {
    const g = this.game, tx = this.columnNearPlayer(COMET_MIN_OFFSET_TILES, COMET_SPREAD_TILES), dir = g.rng.sign(), vx = dir * COMET_VX;
    const y = surfaceRow(g, tx) * TILE - COMET_HEIGHT, dmg = COMET_DAMAGE + COMET_DAMAGE_PER_TIER * g.tier();
    const p = spawnProjectile(g, "comet_fall", (tx + 0.5) * TILE - vx * COMET_LEAD, y, vx, STAR_START_VY, {owner: "enemy", dmg, life: STAR_LIFE, source: "a comet"});
    this.falls.push({p, kind: "comet"});
  }

  /** Query (advances rng). A tile column within `maxTiles` of the player, at least `minTiles` away, inside the world. */
  columnNearPlayer(minTiles, maxTiles) {
    const g = this.game, ptx = Math.floor((g.player.x + g.player.w / 2) / TILE);
    const offset = Math.round(span([minTiles, maxTiles], g.rng.next())) * g.rng.sign();
    return Math.max(2, Math.min(g.world.width - 3, ptx + offset));
  }

  /** Command. Turn landed stars and comets into their items. Runs every step, even after the event ended, so nothing in the air is lost. */
  stepFalls() {
    if (this.falls.length === 0) return;
    const g = this.game;
    for (const f of this.falls) {
      if (!f.p.dead) continue;
      const {x, y} = f.p;
      if (f.kind === "comet") g.dropItem("cometite_ore", g.rng.int(COMET_ORE[0], COMET_ORE[1]), x, y - TILE / 2, 0, -90);
      else if (g.rng.chance(STAR_CRYSTAL_CHANCE)) {
        g.dropItem("star_crystal", 1, x, y - TILE / 2, 0, -90);
        const px = g.player.x + g.player.w / 2, tiles = Math.round(Math.abs(x - px) / TILE);
        message(g, `A star crystal landed ${tiles} tiles to the ${x < px ? "west" : "east"}.`, "#9ad8ff");
      } else if (g.rng.chance(STAR_DUST_CHANCE)) g.dropItem("glow_dust", 1, x, y - TILE / 2, 0, -60);
      g.particles.burst(x, y, 10, {colors: ["#fde88a", "#ffffff", "#b8aef0"], speed: 90, life: 0.8, size: 2, grav: 120, add: true});
    }
    this.falls = this.falls.filter(f => !f.p.dead);
  }

  // ---------------------------------------------------------------- Gremlin Raid

  /** Command. Choose the side, put the banner down and send the first wave. */
  beginRaid(ev) {
    const g = this.game, ptx = Math.floor((g.player.x + g.player.w / 2) / TILE);
    let dir = ev.dir;
    const room = d => (d < 0 ? ptx : g.world.width - 1 - ptx);
    if (room(dir) < RAID_MIN_DISTANCE_TILES) dir = -dir;
    ev.dir = dir;
    const tx = ptx + dir * Math.min(RAID_DISTANCE_TILES, room(dir) - 2);
    Object.assign(ev, {bannerX: (tx + 0.5) * TILE, bannerFloor: surfaceRow(g, tx) * TILE, bannerHp: BANNER.hp + BANNER.hpPerTier * g.tier(), wave: 0, waves: RAID_WAVES, waveT: 0, spawned: 0, alive: 0, total: raidTotal(RAID_WAVES), broken: false});
    this.placeBanner(ev);
    this.spawnWave(ev);
  }

  /** Command. Create the banner entity (a destructible prop in game.enemies) at the raid's saved position. */
  placeBanner(ev) {
    const g = this.game, {w, h} = BANNER;
    const b = makeEntity(g, {key: "gremlin_banner_pole", name: "Gremlin Banner", kind: "prop", x: ev.bannerX, y: ev.bannerFloor - h / 2, w, h, hp: ev.bannerHp, defense: BANNER.defense,
      boss: false, noHealthBar: false, hitSound: "hit_metal", deathSound: "kill_metal", blood: ["#a0a090", "#e8c070"], noDrops: true});
    b.update = (game, dt) => {
      b.flash = Math.max(0, b.flash - dt);
      game.addLight(Math.floor(ev.bannerX / TILE), Math.floor((ev.bannerFloor - h) / TILE), BANNER.light);
    };
    b.draw = (batch, game, time) => drawBanner(batch, b, time);
    b.onDeath = () => { ev.broken = true; };
    g.enemies.push(b);
    this.banner = b;
  }

  /** Command. Spawn the next wave around the banner. */
  spawnWave(ev) {
    const g = this.game, keys = raidWave(ev.wave);
    for (const key of keys) {
      const tx = Math.floor(ev.bannerX / TILE) + g.rng.int(-RAID_SPREAD_TILES, RAID_SPREAD_TILES);
      const e = g.spawnEnemy(key, (tx + 0.5) * TILE, surfaceRow(g, tx) * TILE, {persistent: true, facing: -ev.dir});
      e.raid = true;
      this.raiders.push(e);
    }
    ev.wave++;
    ev.waveT = 0;
    ev.spawned += keys.length;
    message(g, `Raid wave ${ev.wave} of ${ev.waves}`, "#e8c070");
    g.emit("sfx", {key: "boss_summon", x: ev.bannerX, y: ev.bannerFloor});
  }

  /** Command. One raid step: waves on their timer, marching, and the three ways it ends. */
  stepRaid(ev, dt) {
    const g = this.game;
    ev.waveT += dt;
    this.raiders = this.raiders.filter(e => !e.dead);
    ev.alive = this.raiders.length;
    const waveDue = ev.waveT >= RAID_WAVE_SECONDS || (ev.alive === 0 && ev.waveT >= RAID_EARLY_SECONDS);
    if (ev.wave < ev.waves && waveDue) this.spawnWave(ev);
    this.marchRaiders(ev);
    if (g.player.dead) this.end("lost");
    else if (ev.broken || (ev.wave >= ev.waves && ev.alive === 0)) this.end("won");
  }

  /**
   * Command. Gremlins out of sight walk toward the player instead of milling about: their patrol direction is pinned toward the player and
   * their idle pauses are cancelled. (The walking AI does the rest; inside its sight it hunts the player itself.)
   */
  marchRaiders(ev) {
    const p = this.game.player, px = p.x + p.w / 2;
    for (const e of this.raiders) {
      if (Math.abs(e.x + e.w / 2 - px) < (e.def.params.sight ?? 0) * TILE) continue;
      e.ai.dir = Math.sign(px - (e.x + e.w / 2)) || 1;
      e.ai.idle = 0;
      e.ai.think = 1;
    }
  }

  /** Command. Raid over: on a win the banner falls and pays out; every gremlin still standing scatters (no drops); on a loss they just leave. */
  finishRaid(ev, outcome) {
    const g = this.game, b = this.banner;
    for (const e of this.raiders) if (!e.dead) { e.dead = true; e.noDrops = true; e.counted = true; g.particles.burst(e.x + e.w / 2, e.y + e.h / 2, 8, {colors: ["#9aa0a8", "#e8c070"], speed: 80, life: 0.5}); }
    this.raiders = [];
    if (b && !b.dead) { b.dead = true; b.noDrops = true; }
    this.banner = null;
    if (outcome !== "won") return;
    const x = this.game.player.x, y = ev.bannerFloor - BANNER.h;
    for (const [item, n] of RAID_REWARD) g.dropItem(item, g.rng.int(n[0], n[1]), ev.bannerX, y, (g.rng.next() - 0.5) * 120, -150);
    g.addCoins(g.rng.int(RAID_COINS[0], RAID_COINS[1]), x, g.player.y);
    g.emit("sfx", {key: "boss_phase", x: ev.bannerX, y});
  }

  // ---------------------------------------------------------------- save

  /** Command. Copy the state into game.flags.events (the save file stores flags). */
  save() { this.game.flags.events = this.toJSON(); }

  /** Command. When game.flags was replaced (new game, load), take the state from the new flags. */
  syncFlags() {
    const flags = this.game.flags;
    if (flags === this.flagsRef) return;
    this.flagsRef = flags;
    this.clearEntities();
    this.reset();
    if (flags.events) this.load(flags.events);
  }

  /** Command. Remove the raid's entities (a loaded game must not keep the previous game's gremlins). */
  clearEntities() {
    for (const e of this.raiders) { e.dead = true; e.noDrops = true; e.counted = true; }
    if (this.banner) { this.banner.dead = true; this.banner.noDrops = true; }
  }

  /** Query. Plain JSON of the state: `{major, weather, queued, done}`. */
  toJSON() {
    const major = this.major && {...this.major};
    if (major && this.banner) major.bannerHp = this.banner.dead ? 0 : this.banner.hp;
    return {major, weather: this.weather && {...this.weather}, queued: {...this.queued}, done: {...this.done}};
  }

  /** Command. Restore from `toJSON()` output. A raid gets its banner back; gremlins are gone (enemies are not saved). */
  load(state) {
    this.clearEntities();
    this.reset();
    this.queued = {...this.queued, ...state.queued};
    this.done = {...this.done, ...state.done};
    this.weather = state.weather ? {...state.weather} : null;
    if (state.major) {
      if (!MAJOR[state.major.key]) throw new Error(`events: saved event "${state.major.key}" is unknown`);
      this.major = {...state.major};
      MAJOR[this.major.key].resume?.(this, this.major);
    }
  }
}

// ---------------------------------------------------------------- drawing

const POLE_COLOR = [0.36, 0.3, 0.24, 1], FLAG_COLOR = [0.72, 0.2, 0.14, 1], EMBLEM_COLOR = [0.9, 0.78, 0.4, 1];
const FLAG_W = 22, FLAG_H = 16, FLAG_STRIPS = 6, FLAG_WAVE = 2.5, FLAG_SPEED = 4;  // px / strips / px of wave / radians per second

/** Command. Draw the banner: a pole and a flag that ripples, flashing white when hit. */
function drawBanner(batch, b, time) {
  const c = centerOf(b), x = c.x, top = b.y, flash = Math.min(1, b.flash * 4);
  const tint = color => color.map((v, i) => (i < 3 ? v + (1 - v) * flash : v));
  batch.rect(x - 1, top, 2, b.h, tint(POLE_COLOR));
  const strip = FLAG_W / FLAG_STRIPS;
  for (let i = 0; i < FLAG_STRIPS; i++) batch.rect(x + 1 + i * strip, top + 2 + Math.sin(time * FLAG_SPEED + i) * FLAG_WAVE * (i / FLAG_STRIPS), strip, FLAG_H, tint(FLAG_COLOR));
  batch.rect(x + 1 + FLAG_W / 2 - 2, top + 2 + FLAG_H / 2 - 2, 4, 4, tint(EMBLEM_COLOR));
}
