/**
 * Weather of a world: one slow moving weather map (model.js) read at the player for rain, snow, dust, wind, fog and clouds, and far away by the sky
 * dome (dome.js) so a storm shows on the horizon. This class owns every piece and runs them once per frame:
 *
 *   game.weather.update(dt)                   after nature.update
 *   game.weather.renderArgs(timeOfDay, base)  extra `renderer.render` arguments (sky, fog, mist, brightness)
 *   game.weather.lights(eye)                  dynamic lights (fires, lightning)
 *   game.weather.set("storm"|"auto")          force a kind for the whole world (`/weather`)
 *
 * Every world has its own weather (weather/world.js): the home world all of it, a cube world or an Age the kinds and the climate of its World Profile, a world
 * without air none. The state (clock, fronts, forced kind) is saved with the world and starts again from the world's own seed. Off (Settings "Weather") or in a
 * world whose profile has none: nothing is drawn, nothing changes, the older landmark rain and nature snow take over as before.
 * Block changes (fires, campfires) are not saved and do not run in multiplayer (each player would burn a different world).
 */
import {Heightmap} from "./heightmap.js";
import {WeatherMap} from "./map.js";
import {Precipitation, RAIN} from "./precip.js";
import {softOpen, roofAbove, roofLevel, SOFT_TAPS} from "./cover.js";
import {WeatherDome, CLOUD_BASE_Y} from "./dome.js";
import {Lightning} from "./lightning.js";
import {Rods} from "../lightrods/index.js";
import {StormWorks} from "../lightrods/works.js";
import {resolveStrike, onRod, fieldStrokes, SPHERE} from "../lightrods/targeting.js";
import {installWeatherUniforms} from "./wet.js";
import {inPuddle} from "./puddles.js";
import {WindField} from "../wind/index.js";
import {StormRun, STORM_WORDS} from "./stormrun.js";
import {weatherSky, fogScale, mistFor} from "./sky.js";
import {Fires, Campfires, updateShelter} from "./gameplay.js";
import {createModel, forcedFields, restrictFields, windDirection, kindOf, KINDS, KIND_WORDS, DAY_SECONDS} from "./model.js";
import {siteForWorld, underWorld, coldAtPlace} from "./world.js";
import {skyState} from "../render.js";
import {overcastSky} from "../landmarks/weather.js";
import {seedToInt, hash3, rand01, clamp, lerp} from "../noise.js";
import {SEA} from "../constants.js";
import {allows, worldIdOf, weatherKindsIn, profileOf, HOME} from "../universe/profiles.js"; // the World Profile: which worlds have weather, which kinds, and their climate (universe/profiles.js)
import {lifeless} from "../space/air.js";

/** The fields that are smoothed toward the model's value at the player, and the rate (per second): a front takes a few seconds to arrive. */
const FIELDS = ["cover", "rain", "snow", "sand", "fog", "charge", "wind", "windX", "windZ"], FOLLOW_RATE = 0.5;
/** Seconds between climate lookups at the player (the terrain profile is not free), and the heightmap refresh budget (columns per frame) when it is dry or wet. */
const SITE_PERIOD = 0.25, HEIGHT_BUDGET_DRY = 12, HEIGHT_BUDGET_WET = 160, MAP_BUDGET = 20;
/** A guest's weather clock follows the host's: a difference above NET_SNAP_S seconds jumps (and the map is made again), a smaller one closes by NET_EASE per message. The weather changes over minutes and the host's clock is saved as whole seconds, so a few seconds are invisible. */
const NET_SNAP_S = 3, NET_EASE = 0.5;
/** Precipitation below this counts as dry (the particles hide, the heightmap idles). */
const DRY = 0.004;
/** A world starts at a seed dependent point in the first this many days of the weather clock (so the first morning is not always the same weather). */
const START_DAYS = 3;
/** A foot stands on the top face of the ground: it is looked up this far (blocks) above it, so float slack never counts the ground itself as a roof. Dampness above DAMP_PRINT darkens the ground enough for wet prints. */
const FOOT_CLEARANCE = 0.1, DAMP_PRINT = 0.15;
/** Wetness: dampness gain per second at full rain and drying time in seconds; puddle gain per second and drying time. Snow dries the ground, sun dries it faster. */
const DAMP_GAIN = 0.15, DAMP_DRY = 90, PUDDLE_GAIN = 0.03, PUDDLE_DRY = 150, SNOW_DRY = 0.2, SUN_DRY = 1;
/** Rainbow: sun elevation range in degrees where it shows, the chance after a rain, how fast it fades in and out (per second), how long it may stand (seconds), the cloud cover above which it is hidden. */
const BOW_SUN = [3, 32], BOW_CHANCE = 0.6, BOW_IN = 1 / 15, BOW_OUT = 1 / 90, BOW_STAND = 240, BOW_COVER = 0.7;
/** The rain that has to have fallen (and then stopped) for a rainbow, and what counts as stopped. */
const BOW_RAIN = 0.3, BOW_STOPPED = 0.08;
/** Lightning: seconds between checks (range), how far a strike is picked (blocks), the farthest a bolt is drawn, the chance a check at full charge strikes, the share of checks aimed near the player. */
const STRIKE_PERIOD = [0.4, 1.2], STRIKE_RANGE = [24, 520], STRIKE_DRAWN = 700, STRIKE_CHANCE = 0.22, STRIKE_NEAR_SHARE = 0.4, STRIKE_NEAR = [24, 160];
/** The tallest block within this many blocks of a strike takes it (a tree, a tower), searched on this grid step. */
const ROD_RADIUS = 6, ROD_STEP = 3;
/**
 * Lightning rods (lightrods/): the share of checks that aim at a rod instead of a random spot (when a rod stands within STRIKE_RANGE of the player), how many
 * times likelier a rod's cell is to strike than open ground (a rod invites the leader), the height in blocks above the ground at which a rod attracts fully (lower
 * ones attract less, never less than ROD_PULL_MIN), the extra forks of a rod strike, the flash it throws (a share more than a plain strike), the distance in
 * blocks within which the crack of a rod strike is heard at once, and the sparks thrown from the tip (count, speed in blocks per second).
 */
const ROD_AIM_SHARE = 0.5, ROD_GAIN = 3, ROD_RISE_FULL = 12, ROD_PULL_MIN = 0.25, ROD_BRANCHES = 6, ROD_FLASH = 1.25, ROD_ZAP_HEARD = 160, ROD_SPARKS = [28, 5];
/** Chance a strike sets a flammable block alight (rain makes it rarer), and the sky light that a bolt adds as a share of brightness. */
const IGNITE_CHANCE = 0.3, FLASH_GAIN = 1.2;
/** The bolt's dynamic light: radius in blocks at full flash, and the distance beyond which it is left out. */
const BOLT_LIGHT = 48, BOLT_LIGHT_RANGE = 220;
/** Brightness distance fall off of the flash: half at this many blocks. */
const FLASH_HALF = 220;
/** Shelter is looked for every this many seconds, in rain above RAIN_SHELTER, snow above SNOW_SHELTER or dust above SAND_SHELTER. */
const SHELTER_PERIOD = 2, RAIN_SHELTER = 0.3, SNOW_SHELTER = 0.55, SAND_SHELTER = 0.5;
/** A visit to a storm front: how much of the natural moisture is taken away (a clear sky) and seconds until the front reaches the player. */
const FRONT_CALM = 0.5, FRONT_ARRIVES = 150;
/** Bearing of a front made by a visit or a demo: straight ahead of a player who looks toward -z (yaw 0). */
const FRONT_BEARING = -Math.PI / 2;
/** Plants grow this much faster at full rain (1 + this). */
const RAIN_GROWTH = 0.8;
/** Gusts: two slow sine waves (radians per second) add up to the gust, its size in calm weather and the extra size a storm adds (share of the wind speed). */
const GUST_RATES = [0.9, 2.3], GUST_CALM = 0.15, GUST_STORM = 0.5;
/** The wind when nothing runs (weather off, no world): the direction the plant sway used before the weather module, and a light breeze. */
/** The air a vehicle's cab (an assembly with a block over the seat) keeps the rain out of: radius in blocks around the camera (precip.js `cab`), about the size of a car cab. */
const CAB_RADIUS = 2.5;
const QUIET_WIND = {x: 0.8, z: 0.6, strength: 0.12, gust: 0, vector: [0.096, 0.072]};
/** The wind of a world without air (space/air.js): none at all. `still` also stops the flag ripples (wind/index.js). Windmill sails, flags, sway and gust sounds read it. */
const STILL_WIND = {x: 1, z: 0, strength: 0, gust: 0, vector: [0, 0], still: true};
/** Wind gain for sway: calm and full gale. Sound wind level reads `wind`. */
const SWAY = [0.7, 2.6];
/** Day light level (0..1) of the rain streaks at night: they stay this visible. */
const NIGHT_RAIN = 0.25;

/**
 * Pure function. How high the sun stands, in degrees, for a time of day (0 sunrise, 0.25 noon, 0.5 sunset, below the horizon at night).
 *
 * @param {number} tod - 0..1
 * @returns {number} degrees, -90..90
 *
 * @example sunElevation(0.25) // 90
 * @example sunElevation(0.01) // about 3.6
 * @example sunElevation(0.75) // -90
 */
export function sunElevation(tod) { return Math.asin(Math.sin(tod * Math.PI * 2)) * 180 / Math.PI; }

/**
 * Pure function. Whether the sun stands where a rainbow shows (low enough to throw one, high enough to be up).
 *
 * @param {number} tod
 * @returns {boolean}
 *
 * @example rainbowLight(0.05) // true (early morning)
 * @example rainbowLight(0.25) // false (noon)
 */
export function rainbowLight(tod) { const e = sunElevation(tod); return e >= BOW_SUN[0] && e <= BOW_SUN[1]; }

/** The weather of one game. */
export class Weather {
  /** @param {object} game */
  constructor(game) {
    const r = game.renderer;
    this.g = game;
    this.heightmap = new Heightmap();
    this.map = new WeatherMap({sample: (x, z, clock, site) => this.model.sample(x, z, clock, site), siteAt: (x, z) => this.siteAt(x, z, null), forced: () => this.forced});
    this.precip = new Precipitation(r.scene, this.heightmap.texture, r.motion, r.uniforms);
    r.late(...this.precip.parts);
    this.live = installWeatherUniforms(r);
    this.field = new WindField(r); // the wind the plants, leaves, flags and clouds show (wind/index.js); before the dome, which copies the uniforms
    this.dome = new WeatherDome(r.scene, r.uniforms, this.map.texture);
    this.bolts = new Lightning(r.scene);
    this.dome.setVisible(false); // shown while weather runs
    this.fires = new Fires(game);
    this.rods = null; // the lightning rods of the world (lightrods/index.js), made when a world starts
    this.works = null; // what lightning is used for: storm orbs, patched tables, scientists (lightrods/works.js)
    this.queued = []; // later strokes of a rod field: {rod, left} (lightrods/targeting.js fieldStrokes)
    this.campfires = new Campfires(game);
    this.storms = new StormRun(this); // supercells and tornadoes of storm country (stormrun.js)
    this.windGainBase = 1;
    this.cost = 0; // ms per frame, smoothed (what `/weather status` shows)
    this.running = false;
    this.reset();
  }

  /** Command. Clears everything of the old world. */
  reset() {
    this.stormCountry = null; // (x, z) => boolean: a world that names where its severe storms may stand (the Frontier: round its plains towns); null: the biome rule alone (storms.js)
    this.model = createModel(0); this.t = 0; this.seed = 0; this.forced = null; this.worldId = HOME; this.kinds = null;
    this.clock = {t: 0, tod: 0}; this.site = {humid: 0, cold: 0, arid: 0, harbour: 0, biome: 0};
    this.local = Object.fromEntries(FIELDS.map(k => [k, 0])); this.local.windX = 1;
    this.wind = {...QUIET_WIND, vector: [...QUIET_WIND.vector]};
    this.damp = 0; this.puddle = 0; this.rainbow = 0; this.rainbowFor = 0; this.peakRain = 0; this.siteTimer = 0; this.strikeTimer = 1; this.shelterTimer = 0; this.wet = false; // wet: bad enough to seek cover (creatures, farmers)
    this.storms?.reset();
    this.fires.clear(); this.campfires.clear(); this.bolts.clear(); this.queued = []; this.rods = null; this.works?.clear(); this.works = null;
    this.heightmap.detach(); this.map.reset();
  }

  /** Query. Whether weather runs: the Settings toggle, not in an Age, not behind the title screen. */
  get active() { const g = this.g; return this.running && g.settings.weather !== false && allows(worldIdOf(g.world), "weather:system") && !g.backdrop && g.deepShare < 1; } // deep underground the sky is out of sight (game.js deepShare)

  /**
   * Command. Starts the weather of a world (call when the world has been created).
   *
   * @param {{t?: number, forced?: string|null, fronts?: object[], calm?: number, go?: string}} [saved] - `spec.weather` (see `toJSON`); `go` is a word for `go()` (a demo)
   */
  start(saved = {}) {
    const g = this.g;
    this.reset();
    this.seed = seedToInt(g.seed);
    this.worldId = worldIdOf(g.world); this.kinds = this.worldId === HOME ? null : weatherKindsIn(this.worldId); // null: every kind (home)
    this.model = createModel(this.seed, (saved.fronts ?? []).map(f => ({...f})), this.kinds);
    this.model.state.calm = saved.calm ?? 0;
    this.storms.load(saved.storms);
    this.t = saved.t ?? rand01(hash3(this.seed, 77, 0, 0)) * START_DAYS * DAY_SECONDS;
    this.forced = saved.forced ?? null;
    this.heightmap.attach(g.world);
    this.rods = new Rods(g.world);
    this.works = new StormWorks(g, this.rods);
    this.running = true;
    this.refreshClock();
    const b = g.player.body;
    this.site = this.siteAt(b.x, b.z, b.y);
    this.map.fill(b.x, b.z, this.clock);
    this.snap();
    if (saved.go) this.go(saved.go);
  }

  /** Command. The world is gone. */
  stop() { this.running = false; this.reset(); this.hide(); }

  /** Query. What to write into the save file. */
  toJSON() { return {t: Math.round(this.t), forced: this.forced, fronts: this.model.fronts.filter(f => !f.storm), calm: this.model.state.calm, storms: this.storms.toJSON()}; } // the fronts the storms make (`storm`) are made again from the seed and the clock

  /**
   * Query. The weather state a host of a hosted world sends to its guests (net/sky.js): everything `toJSON` saves, with the exact clock, and whether this weather runs now.
   * Anything that the weather needs to look the same on every screen must be in `toJSON` (it is spread here) and be applied by `applyNet`.
   */
  netState() { return {...this.toJSON(), t: this.t, run: this.active}; }

  /**
   * Command. A guest takes the host's weather (net/sky.js): the forced kind, the fronts and the calm are copied, and the weather clock `t` follows the host's (a difference
   * under NET_SNAP_S eases, a larger one jumps). The map is a pure function of the seed, the place and `t`, so one clock gives the same sky. Only while a world runs here.
   *
   * @param {{t: number, forced: string|null, fronts: object[], calm: number, storms: object[], run: boolean}} state - from `netState` of the host
   */
  applyNet({t, forced, fronts, calm, storms, run}) {
    if (!this.running) return;
    const own = this.model.fronts.filter(f => f.storm); // the fronts of the storms (stormrun.js) are made again here from the seed and the clock: the host does not send them
    const mine = () => JSON.stringify([this.forced, this.model.fronts.filter(f => !f.storm), this.model.state.calm, this.storms.toJSON()]);
    const before = mine();
    this.forced = forced ?? null; this.model.state.calm = calm ?? 0;
    this.model.fronts.splice(0, this.model.fronts.length, ...(fronts ?? []).map(f => ({...f})), ...own); // the model holds this array: it is changed in place
    this.storms.load(storms ?? []);
    const changed = before !== mine();
    if (!run) { if (changed) this.refreshSky(); return; } // the host's weather is not running (it is under ground): its clock stands still, so ours is left alone
    const jump = Math.abs(t - this.t) > NET_SNAP_S;
    this.t = jump ? t : this.t + (t - this.t) * NET_EASE;
    this.refreshClock();
    if (jump || changed) this.refreshSky();
  }

  /** Command. The map and the smoothed local fields are made again from the current clock, so a changed sky shows at once. */
  refreshSky() { this.map.reset(); this.map.fill(this.g.player.body.x, this.g.player.body.z, this.clock); this.snap(); }

  /** Query. The climate of a column (the terrain profile, with the season clock at home; the biome and profile climate elsewhere: world.js); `y` is the standing height (the snow line depends on it), default a little above the sea. */
  siteAt(x, z, y) {
    const p = this.g.world.terrain.profile(Math.floor(x), Math.floor(z));
    return siteForWorld(this.worldId, p, y ?? p.h ?? SEA + 4, this.g.seasons.phase);
  }

  /** Query. How cold a place is, 0..1: the nature runtime (snow build-up) asks this so the ground follows the sky in every world (world.js `coldAtPlace`). */
  coldAt(profile, y) { return coldAtPlace(this.worldId, profile, y, this.g.seasons.phase); }

  /** Command. Copies the game's time of day onto the weather clock. */
  refreshClock() { this.clock.t = this.t; this.clock.tod = this.g.timeOfDay; }

  /** Query. The fields at a point now: the forced kind, or the model. */
  fieldsAt(x, z, site) {
    if (!this.forced) return this.model.sample(x, z, this.clock, site);
    const [windX, windZ] = windDirection(this.seed, this.t, x, z), fields = forcedFields(this.forced, site.cold);
    return {...(this.kinds ? restrictFields(fields, this.kinds) : fields), windX, windZ};
  }

  /** Command. Jumps the smoothed local fields to the model's value (a command, a demo start). */
  snap() {
    const b = this.g.player.body, f = this.fieldsAt(b.x, b.z, this.site);
    for (const k of FIELDS) this.local[k] = f[k];
  }

  /** Query. The name of the world this weather belongs to (an Age's catalog name, else its profile's). */
  get worldName() { return this.g.ages.age?.name ?? profileOf(this.worldId).name; }

  /** Query. The kind of the weather at the player now (a key of KINDS). */
  get kind() { return kindOf(this.local, this.site.harbour); }

  /**
   * Command. Forces a kind for the whole world, or "auto" to let the map run again.
   *
   * @param {string} word - a key of KINDS, or "auto"
   */
  set(word) {
    if (word === "auto") this.forced = null;
    else if (!KIND_WORDS.includes(word)) throw new Error(`weather: unknown kind "${word}" (use ${KIND_WORDS.join(", ")} or auto)`);
    else if (this.kinds && !this.kinds.includes(word)) throw new Error(`weather: ${this.worldName} has no "${word}" (use ${this.kinds.join(", ")} or auto)`);
    else this.forced = word;
    this.map.reset(); this.map.fill(this.g.player.body.x, this.g.player.body.z, this.clock);
    this.snap();
  }

  /**
   * Command. Adds a front (a circle of wet weather that drifts) that reaches the player in about `seconds`, from `bearing` radians (0 is +x).
   *
   * @param {{radius?: number, seconds?: number, distance?: number, bearing?: number, boost?: number, charge?: number}} [o]
   * @returns {object} the front
   */
  addFront({radius = 320, seconds = 120, distance = 700, bearing = Math.random() * Math.PI * 2, boost = 0.9, charge = 1} = {}) {
    const b = this.g.player.body, speed = distance / seconds;
    const front = {x: b.x + Math.cos(bearing) * distance, z: b.z + Math.sin(bearing) * distance, vx: -Math.cos(bearing) * speed, vz: -Math.sin(bearing) * speed, radius, t0: this.t, boost, charge};
    this.model.fronts.push(front);
    return front;
  }

  /**
   * Command. What a visit to a weather place asks for: a kind to force, or "front" (clear sky, and a storm front that arrives in a minute or two).
   *
   * @param {string} word - a key of KINDS, "auto" or "front"
   */
  go(word) {
    if (STORM_WORDS.includes(word)) { this.goStorm(word); return; }
    if (word !== "front") { this.set(word); return; }
    this.set("auto");
    this.model.fronts.length = 0; this.model.state.calm = FRONT_CALM;
    this.addFront({seconds: FRONT_ARRIVES, bearing: FRONT_BEARING});
    this.snap();
  }

  /**
   * Command. What a visit to a storm place asks for: a clear sky and a storm (a supercell, or a tornado under one) that comes at the player in storm country. Throws when the player
   * does not stand in storm country with room for it: severe storms stay in their biomes (storms.js).
   *
   * @param {string} word - "supercell" or "tornado"
   */
  goStorm(word) {
    const storm = this.storms.stage(word, this.g.player.yaw); // first: it throws when there is no room, and nothing has changed yet
    this.set("auto");
    this.model.fronts.length = 0;
    this.storms.clearSky();
    this.storms.refresh();
    this.snap();
    return storm;
  }

  /** Command. Makes a rainbow stand for a while, whatever the weather was (`/weather rainbow`). */
  forceRainbow() { this.rainbowFor = BOW_STAND; }

  /** Query. One line about the weather at the player. */
  status() {
    const l = this.local, f = n => n.toFixed(2);
    return `${this.worldName}: ${KINDS[this.kind]}${this.forced ? " (forced)" : ""}: cover ${f(l.cover)} rain ${f(l.rain)} snow ${f(l.snow)} dust ${f(l.sand)} fog ${f(l.fog)} charge ${f(l.charge)} wind ${f(l.wind)}; ground damp ${f(this.damp)} puddles ${f(this.puddle)}; fires ${this.fires.count}; ${this.storms.status()}; ${this.cost.toFixed(2)} ms/frame`;
  }

  /** Command. Hides everything (weather off) and puts the shared uniforms back to dry, calm values. */
  hide() {
    this.g.soundscape.rain = 0; this.soundSent = null; this.g.landmarkWeather.soundSent = -1; // no weather here (deep underground, a world without it): no rain sound either (the landmark rain writes its own level again if it has one)
    this.precip.update({time: 0, centre: [0, 0, 0], rain: 0, snow: 0, sand: 0, wind: [0, 0], light: 1, cab: 0, density: 1, resY: 540, aspect: 1});
    this.dome.setVisible(false);
    this.live.wetness.set(0, 0); this.live.rainNow.value = 0; this.live.windGain.value = 1;
    this.bolts.clear(); this.storms.funnels.clear();
  }

  /**
   * Command. The wind while no weather runs (an Age, the title screen, weather off): the light breeze, or none in a world without air. The wind also
   * goes into `this.wind` (what windmill sails and gust sounds read) (in still air the plant sway is zero).
   *
   * @param {boolean} still - the world has no air (space/air.js `lifeless`)
   */
  calmAir(still) {
    this.field.set(still ? STILL_WIND : QUIET_WIND);
    this.live.windGain.value = still ? 0 : 1; // (hide() puts it to 1 as well; this undoes the 0 on the way from the Moon to a world with air)
    this.wind = still ? STILL_WIND : QUIET_WIND;
  }

  /** Command. One step. Call every frame (while the game runs) with the frame time in seconds. */
  update(dt) {
    if (!this.active) {
      if (this.shown) { this.hide(); this.shown = false; }
      this.calmAir(lifeless(this.g.world));
      if (this.running) this.heightmap.update(this.g.player.body.x, this.g.player.body.z, HEIGHT_BUDGET_DRY); // the rain sound (landmark rain) still asks what covers the listener
      return;
    }
    const start = performance.now();
    const g = this.g, b = g.player.body, l = this.local;
    this.shown = true;
    this.t += dt; this.refreshClock();
    this.siteTimer -= dt;
    if (this.siteTimer <= 0) { this.site = this.siteAt(b.x, b.z, b.y); this.siteTimer = SITE_PERIOD; }
    this.storms.update(dt);
    const target = this.fieldsAt(b.x, b.z, this.site), follow = 1 - Math.exp(-dt * FOLLOW_RATE);
    this.storms.adjust(target, b);
    for (const k of FIELDS) l[k] += (target[k] - l[k]) * follow;
    const wet = l.rain + l.snow + l.sand > DRY;
    this.heightmap.update(b.x, b.z, wet ? HEIGHT_BUDGET_WET : HEIGHT_BUDGET_DRY);
    this.map.update(b.x, b.z, this.clock, MAP_BUDGET);
    this.updateGround(dt);
    this.updateRainbow(dt);
    this.updateLightning(dt);
    this.updateEffects(dt);
    this.cost += (performance.now() - start - this.cost) * 0.05;
  }

  /**
   * Query. The first block over a point inside an assembly (a vehicle's cab, a boat's deck house, a built shed on wheels): how far above and that it is one block thick
   * (the cab roof is the only layer rain meets). The rain heightmap sees the world's blocks only, so a roof that is part of a moving assembly needs this.
   *
   * @param {number} x @param {number} y @param {number} z - the point (the head), blocks
   * @returns {{gap: number, thickness: number}|null} null when the point is not under an assembly's block
   */
  cabAt(x, y, z) {
    for (const asm of this.g.assemblies.list) {
      const box = asm.grid.box;
      if (!box) continue;
      const l = asm.toLocal([x, y, z]), ix = Math.floor(l[0]), iy = Math.floor(l[1]), iz = Math.floor(l[2]);
      if (ix < box.x0 || ix > box.x1 || iz < box.z0 || iz > box.z1 || iy > box.y1) continue; // outside the assembly's footprint, or above all of it
      for (let ly = iy + 1; ly <= box.y1; ly++) if (this.heightmap.stop[asm.blockAt(ix, ly, iz)]) return {gap: ly - l[1], thickness: 1};
    }
    return null;
  }

  /**
   * Query. How the rain falls on a point (the head of the player): the share of rain that reaches it (soft at the edge of a roof, cover.js), and how loud the rain is on
   * whatever covers it. The same cover the particles use (the rain heightmap, with the wind of this moment), plus an assembly's roof (`cabAt`).
   *
   * @param {number} x @param {number} y @param {number} z - the point, blocks
   * @returns {{open: number, roof: number, leaf: boolean}} open 0..1 (1 under the open sky), roof 0..1 the patter on the cover (0 in the open and in a cave), leaf true when the cover is leaves
   */
  coverAt(x, y, z) {
    const hm = this.heightmap, cab = this.cabAt(x, y, z);
    if (cab) return {open: 0, roof: roofLevel(cab.gap, cab.thickness), leaf: false};
    const wind = this.wind.vector, drift = [wind[0] * RAIN.lean, wind[1] * RAIN.lean];
    const open = softOpen(hm.reader, x, y, z, drift[0], drift[1], RAIN.fall);
    if (open >= 1) return {open, roof: 0, leaf: false};
    // the cover: the roof over the point, or at the edge of a roof the roof beside it
    let best = null;
    for (const [dx, dz] of [[0, 0], ...SOFT_TAPS]) {
      const tx = x + dx, tz = z + dz, top = hm.columnAt(Math.floor(tx), Math.floor(tz)).top;
      const roof = roofAbove((a, b, c) => hm.stopAt(a, b, c), tx, y, tz, top);
      if (roof && (!best || roofLevel(roof.gap, roof.thickness) > roofLevel(best.gap, best.thickness))) best = roof;
    }
    return best ? {open, roof: (1 - open) * roofLevel(best.gap, best.thickness), leaf: best.stop === 2} : {open, roof: 0, leaf: false};
  }

  /** Query. The puddle level (0..1) the ground shows: 0 when Puddles is switched off in Settings. */
  get puddleLevel() { return this.g.settings.puddles === false ? 0 : this.puddle; }

  /**
   * Query. Whether there is a puddle under a foot: the same noise as the shader (puddles.js), on ground that is open to the sky (the rain heightmap).
   *
   * @param {number} x @param {number} y @param {number} z - the foot, y the top of the ground it stands on
   */
  puddleAt(x, y, z) {
    const level = this.puddleLevel;
    return this.shown && level > 0 && inPuddle(x, z, level, this.heightmap.exposed(x, y + FOOT_CLEARANCE, z));
  }

  /** Query. Whether the ground at a foot is damp from rain: wet enough to leave dark prints, and open to the sky. */
  dampAt(x, y, z) { return this.shown && this.damp > DAMP_PRINT && this.heightmap.exposed(x, y + FOOT_CLEARANCE, z); }

  /** Command. Dampness and puddles: they rise in rain, shrink when it stops (the puddles first) and snow and sun dry them. */
  updateGround(dt) {
    const l = this.local, day = skyState(this.g.timeOfDay).day;
    const rainy = l.rain > DRY, dry = (1 + SUN_DRY * day) * dt;
    this.damp = clamp(this.damp + (rainy ? l.rain * DAMP_GAIN * dt : -dry / DAMP_DRY) - l.snow * SNOW_DRY * dt, 0, 1);
    this.puddle = clamp(this.puddle + (rainy ? l.rain * PUDDLE_GAIN * dt : -dry / PUDDLE_DRY) - l.snow * SNOW_DRY * dt * 0.5, 0, 1);
    this.live.wetness.set(this.damp, this.puddleLevel);
    this.live.rainNow.value = l.rain;
  }

  /** Command. A rainbow after a rain, with the sun low behind the player, sometimes (decided once when the rain stops). */
  updateRainbow(dt) {
    const l = this.local, tod = this.g.timeOfDay;
    this.peakRain = Math.max(this.peakRain, l.rain);
    if (this.peakRain > BOW_RAIN && l.rain < BOW_STOPPED) {
      if (rainbowLight(tod) && Math.random() < BOW_CHANCE) this.rainbowFor = BOW_STAND;
      this.peakRain = 0;
    }
    this.rainbowFor = Math.max(0, this.rainbowFor - dt);
    const want = this.rainbowFor > 0 && l.cover < BOW_COVER && l.rain < BOW_STOPPED && sunElevation(tod) > 0 ? 1 : 0;
    this.rainbow = clamp(this.rainbow + (want > this.rainbow ? BOW_IN : -BOW_OUT) * dt, 0, 1);
  }

  /** Command. Picks sample points in the map and lets storm cells strike: a bolt, a flash, thunder that arrives late and maybe a fire. Rods draw strikes (see `aimAtRod`). */
  updateLightning(dt) {
    this.bolts.update(dt);
    this.updateField(dt);
    this.works?.update(dt);
    this.strikeTimer -= dt;
    if (this.strikeTimer > 0) return;
    this.strikeTimer = STRIKE_PERIOD[0] + Math.random() * (STRIKE_PERIOD[1] - STRIKE_PERIOD[0]);
    if (this.map.anyCharge < 0.05 && this.local.charge < 0.05) return;
    const g = this.g, b = g.player.body;
    if (this.rods?.count && Math.random() < ROD_AIM_SHARE && this.aimAtRod(b)) return;
    const near = Math.random() < STRIKE_NEAR_SHARE, [lo, hi] = near ? STRIKE_NEAR : STRIKE_RANGE;
    const a = Math.random() * Math.PI * 2, r = lo + Math.sqrt(Math.random()) * (hi - lo);
    const x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r, cell = this.map.sampleAt(x, z);
    if (Math.random() > cell.charge * cell.precip * STRIKE_CHANCE * 4 || cell.kind > 0.25) return;
    this.strike(x, z);
  }

  /**
   * Command. A storm that draws a strike to a rod: picks one rod within STRIKE_RANGE of the player (a tall one is likelier, a low one less), and strikes it
   * when its storm cell would strike, ROD_GAIN times more readily than open ground.
   *
   * @param {{x: number, z: number}} b - the player's body
   * @returns {boolean} whether a bolt was made
   */
  aimAtRod(b) {
    const rods = this.rods.within(b.x, b.z, STRIKE_RANGE[1]);
    if (!rods.length) return false;
    const rod = rods[Math.floor(Math.random() * rods.length)], pull = Math.max(ROD_PULL_MIN, Math.min(1, this.riseOf(rod) / ROD_RISE_FULL));
    const cell = this.map.sampleAt(rod.x + 0.5, rod.z + 0.5);
    if (cell.kind > 0.25 || Math.random() > cell.charge * cell.precip * STRIKE_CHANCE * 4 * ROD_GAIN * pull) return false;
    this.strike(rod.x + 0.5, rod.z + 0.5, rod);
    return true;
  }

  /** Query. How far a rod's tip stands above the lowest ground four blocks around it (a tower or a hill counts, the roof the rod stands on does not). */
  riseOf(rod) {
    const ground = Math.min(...[[4, 0], [-4, 0], [0, 4], [0, -4]].map(([dx, dz]) => this.heightmap.scanAt(rod.x + dx, rod.z + dz).top));
    return rod.y + 1 - ground;
  }

  /** Command. The later strokes of a rod field: counts down the queue and strikes each rod when its delay is over (they overlap the flash of the first). */
  updateField(dt) {
    for (const q of [...this.queued]) {
      q.left -= dt;
      if (q.left > 0) continue;
      this.queued = this.queued.filter(x => x !== q);
      this.strike(q.rod.x + 0.5, q.rod.z + 0.5, q.rod, true);
    }
  }

  /**
   * Command. A bolt at (x, z): it lands on the tallest block nearby, or on a lightning rod that covers that spot (lightrods/targeting.js: the rod tip, a bright
   * arc and sparks, no fire), lights the scene by distance, makes thunder (late by distance) and may start a fire. With no rod near it is the old strike exactly.
   *
   * @param {number} x @param {number} z - world position in blocks
   * @param {object} [aimed] - a rod this strike was aimed at (`aimAtRod`)
   * @param {boolean} [follow] - a later stroke of a rod field: it does not start another field
   */
  strike(x, z, aimed = null, follow = false) {
    const g = this.g, b = g.player.body;
    let gx = Math.floor(x), gz = Math.floor(z), top = this.heightmap.scanAt(gx, gz).top;
    if (!aimed) for (let dz = -ROD_RADIUS; dz <= ROD_RADIUS; dz += ROD_STEP) for (let dx = -ROD_RADIUS; dx <= ROD_RADIUS; dx += ROD_STEP) {
      const t = this.heightmap.scanAt(Math.floor(x) + dx, Math.floor(z) + dz).top;
      if (t > top) { top = t; gx = Math.floor(x) + dx; gz = Math.floor(z) + dz; }
    }
    const land = {x: gx, z: gz, top: top > 0 ? top : SEA + 2};
    const hit = aimed ? onRod(aimed) : resolveStrike(land, this.rods?.near(gx + 0.5, gz + 0.5) ?? []);
    const d = Math.hypot(hit.x - b.x, hit.z - b.z);
    if (d > STRIKE_DRAWN) return;
    const strength = 1 / (1 + (d / FLASH_HALF) ** 2);
    this.bolts.strike([hit.x + 0.5, hit.y, hit.z + 0.5], CLOUD_BASE_Y, g.player.eye, hit.rod ? Math.min(1, strength * ROD_FLASH) : strength, Math.random, hit.rod ? ROD_BRANCHES : undefined);
    g.sfxWire.thunder(hit.x + 0.5, hit.y, hit.z + 0.5);
    if (hit.rod) this.rodStruck(hit, d, follow);
    else if (top > 0 && hit.fire && !g.net.running && Math.random() < IGNITE_CHANCE * (1 - this.local.rain * 0.6)) {
      for (const [dx, dy, dz] of [[0, -1, 0], [0, 0, 0], [1, -1, 0], [-1, -1, 0], [0, -1, 1], [0, -1, -1]]) if (this.fires.ignite(hit.x + dx, hit.y + dy, hit.z + dz)) break;
    }
  }

  /**
   * Command. What a rod does when a bolt lands on it: a crack close by, sparks from the tip, the storm works (orbs and labs, lightrods/works.js), and the strokes that follow on the other rods of its field.
   *
   * @param {{x: number, y: number, z: number, rod: object}} hit - `onRod`
   * @param {number} d - blocks from the player
   * @param {boolean} follow - a later stroke of a field (it starts no more)
   */
  rodStruck(hit, d, follow) {
    const g = this.g, at = [hit.x + 0.5, hit.y, hit.z + 0.5];
    if (d < ROD_ZAP_HEARD) g.sound("zap_chain", ...at, {volume: 0.7});
    g.particles.burst(at, [0.8, 0.9, 1], ROD_SPARKS[0], ROD_SPARKS[1], 0.09, 0.6, 8);
    this.works?.struck(hit.rod);
    if (follow) return;
    for (const s of fieldStrokes(this.rods.near(at[0], at[2], SPHERE * 2), hit.rod, Math.random)) this.queued.push({rod: s.rod, left: s.delay});
  }

  /** Command. The things that read the fields: particles, dome, sound, wind and plant growth, shelter, fires. */
  updateEffects(dt) {
    const g = this.g, l = this.local, r = g.renderer, day = skyState(g.timeOfDay).day, size = r.gl.getDrawingBufferSize(r.sizeScratch);
    const wind = this.wind = windNow(g.windTurn ? {...l, windX: -l.windX, windZ: -l.windZ} : l, this.t), [wx, wz] = [wind.x, wind.z]; // g.windTurn: Low Tide's Turn reverses the wind (worlds/lowtide/runtime.js)
    this.precip.update({time: this.t, centre: g.player.eye, rain: l.rain, snow: l.snow, sand: l.sand, wind: wind.vector, light: NIGHT_RAIN + (1 - NIGHT_RAIN) * day, cab: this.cabAt(...g.player.eye) ? CAB_RADIUS : 0,
      density: g.settings.weatherParticles ?? 1, resY: size.y, aspect: size.x / size.y});
    this.dome.setVisible(true);
    this.dome.update({camera: g.player.eye, flash: this.bolts.flash, precipAny: Math.max(this.map.any, l.rain, l.snow, l.sand), rainbow: this.rainbow});
    r.uniforms.uWindDir.value.set(wx, wz);
    this.field.set(wind); // plants, leaves, flags and clouds follow this wind (wind/index.js)
    this.live.windGain.value = lerp(SWAY[0], SWAY[1], wind.strength);
    const sound = g.soundscape;
    if (Math.abs(l.rain - (this.soundSent ?? -1)) > 0.02) { sound.rain = l.rain; this.soundSent = l.rain; }
    g.sim.growSpeed = 1 + RAIN_GROWTH * l.rain;
    if (g.net.running) return;
    this.fires.update(dt, (x, y, z) => this.heightmap.exposed(x, y, z) ? l.rain : 0);
    this.campfires.update(dt, l.rain, this.t, (x, y, z) => this.heightmap.exposed(x, y, z));
    this.shelterTimer -= dt;
    if (this.shelterTimer <= 0) { this.shelterTimer = SHELTER_PERIOD; this.wet = l.rain > RAIN_SHELTER || l.snow > SNOW_SHELTER || l.sand > SAND_SHELTER; updateShelter(g, this.wet); }
  }

  /**
   * Query. Extra `renderer.render` arguments for this frame: the sky, fog distance, mist and brightness. Also sets the mist top (a renderer uniform).
   *
   * @param {number} timeOfDay - 0..1
   * @param {number} brightness - the Settings brightness
   * @param {object} [world] - the world's own sky arguments (`ages.skyArgs()`, empty at home): the weather darkens that sky, not the home one
   * @returns {object} `{}` when weather is off
   */
  renderArgs(timeOfDay, brightness, world = {}) {
    if (!this.active) return {};
    const l = this.local, gloom = this.g.landmarkWeather.gloom, mist = mistFor(l);
    this.g.renderer.uniforms.uMistLevel.value = mist.top;
    const flash = this.bolts.flash;
    return underWorld({sky: weatherSky(overcastSky(world.sky ?? skyState(timeOfDay), gloom), l), fogScale: fogScale(l) * (1 - 0.45 * gloom), mist: mist.mist, brightness: brightness * (1 + FLASH_GAIN * flash)}, world);
  }

  /** Query. Dynamic lights [[x, y, z, radius]] of the fires and the nearest bolt. */
  lights(eye) {
    if (!this.active) return [];
    const out = this.fires.lights(eye);
    for (const bolt of this.bolts.bolts) {
      const level = bolt.mesh.material.uniforms.uAlpha.value, c = bolt.center;
      if (c && Math.hypot(c[0] - eye[0], c[2] - eye[2]) < BOLT_LIGHT_RANGE && level > 0.05) out.push([c[0], c[1] + CLOUD_BASE_Y * 0.1, c[2], BOLT_LIGHT * level]);
    }
    return out;
  }

  /** Command. Frees everything (the game is closed). */
  dispose() { this.storms.dispose(); this.precip.dispose(); this.dome.dispose(); this.bolts.clear(); this.heightmap.dispose(); this.map.dispose(); }
}

/**
 * Pure function. The wind now: the smoothed direction, and a speed that gusts (two slow sine waves; stronger in storms).
 *
 * @param {{wind: number, charge: number, windX: number, windZ: number}} l - the smoothed local fields
 * @param {number} t - seconds on the weather clock
 * @returns {{x: number, z: number, strength: number, gust: number, vector: number[]}} unit direction (x, z), speed 0..1, the gust -1..1 and direction times speed
 *
 * @example windNow({wind: 0.5, charge: 0, windX: 1, windZ: 0}, 0).strength // 0.5
 * @example windNow({wind: 0.5, charge: 1, windX: 0, windZ: 2}, 0).z // 1
 */
export function windNow(l, t) {
  const [x, z] = norm2(l.windX, l.windZ), gust = (Math.sin(t * GUST_RATES[0]) + Math.sin(t * GUST_RATES[1] + 1.7)) / 2;
  const strength = clamp(l.wind * (1 + (GUST_CALM + GUST_STORM * l.charge) * gust), 0, 1);
  return {x, z, strength, gust, vector: [x * strength, z * strength]};
}

/** Pure function. A 2D vector scaled to length 1 (calm [1, 0] when it has none). @example norm2(3, 4) // [0.6, 0.8] */
const norm2 = (x, z) => { const n = Math.hypot(x, z); return n < 1e-6 ? [1, 0] : [x / n, z / n]; };
