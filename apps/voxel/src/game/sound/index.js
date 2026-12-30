/**
 * The soundscape: ties the acoustic environment (ray scan -> reverb and filters), occlusion, the surroundings (sea, falls, fires, glass
 * city, machines) and the random life of a place (birds, frogs, owls, drips, rumbles, waves, rain, thunder) to the game.
 *
 *   game.soundscape.attach(world)   when a world starts        game.soundscape.detach()   when it stops
 *   game.soundscape.update(dt)      every frame, before audio.update
 *   game.soundscape.refine(levels)  the sound director passes its ambience levels through this
 *   game.soundscape.rain = 0..1     weather hook: rain beds, roof and leaf ticks, thunder
 *
 * How other code adds a sound with a place: `game.sound(name, x, y, z, opts)`. A positional sound gets walls and corners (occlusion) and the
 * reverb of the room the listener is in with no further work. `opts.occlude = false` skips the wall test, `opts.reverb` scales its send.
 * `audio.setAcoustics` gets `acoustics()`: sky, reverb time, slapback echoes and the floor under the listener, read by the layered gun and
 * blast sounds (sfx/guns.js). Holding a gun or the portal gun starts the decoding of the weapon and arms recordings, so the first shot is
 * already recorded.
 */
import {POWER_MIN} from "../light/constants.js";
import {skyState} from "../render.js";
import {nextEventIn, panFor} from "../audio.js";
import {CommandError} from "../commands.js";
import {smoothstep} from "./analysis.js";
import {windShelter, GUST_VOLUME, GUST_RATE} from "./windlevel.js";
import {rainBedGains, roofTickRate} from "./rainlevel.js";
import {Environment, RAY_COUNT} from "./environment.js";
import {BEDS, BIOME_BED_LEVEL, EMITTER_RANGE, LINGER, createBed, createEmitter} from "./ambience.js";
import {buildTables, CLASS} from "./materials.js";
import {createOcclusion} from "./occlusion.js";
import {slapbackEchoes} from "./echoes.js";
import {createPlayerWhoosh} from "./whoosh.js";
import {blocks} from "../blocks.js";
import {BIRDY, FROGGY, NO_CRICKETS, OWLISH, FALL_MIN, birdRate, humLevel, scanNear, scanSea, surfLevel} from "./scene.js";
import {lifeless} from "../space/air.js";
import {CREATURE_AHEAD, keepGroup, warmGroups} from "../sfx/samples.js"; // the large recorded groups, decoded ahead
import {allows, worldIdOf} from "../universe/profiles.js"; // the World Profile: which sounds a world has (universe/profiles.js)

/** Seconds between pushes of the environment to the audio graph (the graph glides between them). */
const APPLY_PERIOD = 0.1;
/** Seconds between near scans (fires, falls, glass), between sea scans, and between emitter updates. */
const NEAR_PERIOD = 1, SEA_PERIOD = 2, EMITTER_PERIOD = 0.25;
/** Seconds between looks at what is near for the large recorded groups (sfx/samples.js warmGroups): a creature walks a few blocks in that time, well inside CREATURE_AHEAD - MAX_DISTANCE. */
const WARM_PERIOD = 1;
/** Frames between the building of one more reverb impulse response during idle time. */
const WARM_FRAMES = 20;
/**
 * At most this many emitters sound at once. A hard budget: every emitter keeps several live audio nodes and a wall test four times a second,
 * and more than this many separate loops at once are not told apart by the ear anyway.
 */
const MAX_EMITTERS = 8;
/** Emitter loudness (0..1) by kind. */
const EMITTER_LEVEL = {campfire: 0.9, waterfall: 0.8, windmill: 0.8, wheel: 0.8, machine: 0.7};
/** Prop kinds (finds/propkinds.js) that make sound, and the emitter kind each gets. */
const PROP_EMITTER = {sails: "windmill", wheel: "wheel", gear: "machine", piston: "machine", belt: "machine", kinetic: "machine"};
/** Light-engine part kinds (light/parts.js) that hum while they work. */
const WORKING_PARTS = new Set(["rotor", "piston", "lift"]);
/** Light-engine power parts (light/power.js) that sound while they turn, and the emitter kind each gets (the same as the props they replace). */
const TURNING_PARTS = {water_wheel: "wheel", great_water_wheel: "wheel", windmill_sails: "windmill"};
/** Sky exposure below which a place counts as roofed (rain ticks on the roof, drips fall) and above which it is open. */
const ROOFED = 0.15, OPEN = 0.5;
/** Time constant in seconds of the smoothing of the rain level. */
const RAIN_TAU = 3;
/** Seconds between looks at what covers the listener (weather/cover.js: a few hundred array reads), and the cover of a place with no weather to ask: open sky, no roof. */
const COVER_PERIOD = 0.1, NO_COVER = {open: 1, roof: 0, leaf: false};
/** Height in blocks of the listener's ears above the feet. */
const EAR_HEIGHT = 1.6;

/** Distances in blocks of the flashes a storm throws thunder from (sfx/wire.js picks near, mid or far thunder and the delay). */
const THUNDER_MIN_DISTANCE = 15, THUNDER_MAX_DISTANCE = 450;
/** Height in blocks above which wind gusts whoosh. */
const GUST_HEIGHT = 70;
/** Gust whooshes follow the weather's wind (weather/index.js `wind.strength`, 0..1; calm weather is 0.12): none below the first value, the
 *  full rate (GUST_RATE per minute, sound/windlevel.js) from the second. They used to whoosh on every summit in a dead calm. */
const GUST_WIND = [0.3, 0.7];
/** Random events that need air to be heard (or need weather, plants or sea): none of them plays on a world without air (space/air.js). Rumbles stay: they come up through the ground. */
const AIR_EVENTS = new Set(["birds", "frogs", "owls", "gulls", "waves", "drips", "roofRain", "leafRain", "thunder", "gusts"]);
/** Seconds after a rumble that pebbles fall from the ceiling. */
const PEBBLE_DELAY = 1.6;
/** Biome names (BIOMES[].key) that are coast: gulls. */
const COAST = new Set(["bay"]);

/** Pure function. Random number in [lo, hi). @example between(() => 0.5, 2, 4) // 3 */
const between = (rand, lo, hi) => lo + rand() * (hi - lo);

export class Soundscape {
  /** @param {import("../game.js").Game} game */
  constructor(game) {
    this.g = game; this.tables = null; this.world = null; this.env = null; this.occ = null;
    this.rain = 0; this.rainSmooth = 0;
    this.acousticsFrame = -1; this.acousticsCache = null;
    this.whoosh = createPlayerWhoosh(); // the rush of blocks passing close at speed (sound/whoosh.js)
    this.reset();
    game.chat.commands.register({
      name: "rainsound", usage: "/rainsound [0..1]", help: "Rain on the ground, leaves or the roof you stand under, 0 to 1 (0 = off). A stand-in until the world has weather.",
      run: (_, args) => {
        const level = args.length ? Number(args[0]) : 0.7;
        if (!Number.isFinite(level) || level < 0 || level > 1) throw new CommandError(`"${args[0]}" is not a rain level between 0 and 1.`);
        this.rain = level;
        return level > 0 ? `Rain sound at ${level}.` : "Rain sound off.";
      },
    });
  }

  /** Command. Forgets all running parts (new world, or the audio context restarted). */
  reset() {
    this.t = 0; this.applyTimer = 0; this.nearTimer = 0; this.seaTimer = 0; this.emitterTimer = 0; this.warmTimer = 0; this.frames = 0; this.snap = true;
    this.scene = {campfires: [], fall: {n: 0, x: 0, y: 0, z: 0}, glass: 0, sea: {count: 0, nearest: Infinity, dx: 0, dz: 0}};
    this.beds = {}; this.emitters = new Map(); this.next = {}; this.fired = {}; this.later = [];
    this.cover = NO_COVER; this.coverTimer = 0; // what covers the listener: {open, roof, leaf} from game.weather.coverAt
    this.biomeBed = null; // the name of the deep biome's bed that is playing (runBiomeBed)
    this.events = this.makeEvents();
    this.whoosh.reset();
  }

  /** Command. A world started: builds the scan and occlusion on its blocks and tells the audio to use them. */
  attach(world) {
    this.world = world;
    this.tables ??= buildTables();
    const get = (x, y, z) => world.getBlock(x, y, z);
    this.env = new Environment(get, this.tables);
    this.occ = createOcclusion(get, this.tables);
    this.g.audio.setOccluder((x, y, z, l) => this.occ.occlude(x, y, z, l.x, l.y, l.z));
    this.g.audio.setAcoustics(() => this.acoustics());
    this.reset();
  }

  /**
   * Query (cached per frame). The listener's place for sounds that depend on it: sky exposure 0..1, reverb time (s), slapback echoes
   * (echoes.js) and the block sound of the floor under the feet ("stone", "grass", ...). Null before the first sweep.
   *
   * @returns {{sky: number, rt60: number, echoes: {delay: number, gain: number}[], floor: string}|null}
   */
  acoustics() {
    const m = this.env?.description;
    if (!m) return null;
    if (this.acousticsFrame !== this.frames) {
      const b = this.g.player.body, below = this.world.getBlock(Math.floor(b.x), Math.floor(b.y - 0.05), Math.floor(b.z));
      this.acousticsFrame = this.frames;
      this.acousticsCache = {sky: m.sky, rt60: m.rt60, echoes: slapbackEchoes(this.env.rays, this.tables.absorbByClass), floor: blocks[below]?.sound ?? "air"};
    }
    return this.acousticsCache;
  }

  /** Command. The world went away. */
  detach() {
    this.disposeAll();
    this.world = null; this.env = null; this.occ = null;
    this.g.audio.setOccluder(null);
    this.g.audio.setAcoustics(null);
  }

  /** Command. Tears down beds and emitters. */
  disposeAll() {
    for (const b of Object.values(this.beds)) b.dispose();
    for (const e of this.emitters.values()) e.dispose();
    this.beds = {}; this.emitters.clear();
  }

  /** Query. Biome key of the player's column ("woods", "bay"...) or "". */
  biomeKey() { return this.g.biome()?.key ?? ""; }

  /**
   * Command. Per-frame update: scans, pushes the environment to the audio graph, runs events, beds and emitters.
   *
   * @param {number} dt - seconds
   */
  update(dt) {
    const g = this.g, audio = g.audio, I = audio.internals;
    if (!this.world || !I || !audio.running || !audio.space || g.loading || g.backdrop) return;
    const p = g.player, b = p.body, underwater = p.underwater && !p.inLava, space = audio.space, now = I.now();
    this.t += dt; this.frames++; this.occ.frame(); // a new occlusion budget (occlusion.js)
    this.rainSmooth += (this.rain - this.rainSmooth) * (1 - Math.exp(-dt / RAIN_TAU));
    this.env.setHead(b.x, b.y + EAR_HEIGHT, b.z, underwater);
    if (!this.env.description) this.env.scanNow();
    this.env.step(dt);
    this.coverTimer -= dt;
    if (this.coverTimer <= 0) { this.coverTimer = COVER_PERIOD; this.cover = g.weather.running ? g.weather.coverAt(b.x, b.y + EAR_HEIGHT, b.z) : NO_COVER; }
    this.applyTimer -= dt;
    if (this.applyTimer <= 0) { this.applyTimer = APPLY_PERIOD; space.apply(this.env.params(), now, this.snap); this.snap = false; }
    space.tick(now);
    if (this.frames % WARM_FRAMES === 0) space.warm();
    this.nearTimer -= dt; this.seaTimer -= dt; this.emitterTimer -= dt;
    if (this.nearTimer <= 0) { this.nearTimer = NEAR_PERIOD; Object.assign(this.scene, scanNear((x, y, z) => this.world.getBlock(x, y, z), this.tables.liquid, b.x, b.y + 1, b.z)); }
    if (this.seaTimer <= 0) { this.seaTimer = SEA_PERIOD; this.scene.sea = scanSea((x, y, z) => this.world.getBlock(x, y, z), this.tables.liquid, b.x, b.z); }
    this.runBeds(I, now);
    if (this.emitterTimer <= 0) { this.emitterTimer = EMITTER_PERIOD; this.runEmitters(I, now); }
    for (const e of this.emitters.values()) e.tick?.(now);
    this.runEvents(I, now);
    const rideEye = g.rails?.view()?.position, airy = !underwater && !lifeless(g.world); // no air, or under water: no wind to echo
    this.whoosh.step(I, (x, y, z) => this.world.getBlock(x, y, z), this.tables.solid, rideEye ?? p.eye, p.yaw, dt, airy ? audio.volumes.whoosh : 0, rideEye ? "ride" : "feet");
    const held = g.interact.held;
    this.warmTimer -= dt;
    if (this.warmTimer <= 0) { // the large recorded groups: decoded before what makes their sounds can be heard, kept while it is near (sfx/samples.js)
      this.warmTimer = WARM_PERIOD;
      const creatures = g.mobs?.near([b.x, b.y, b.z], CREATURE_AHEAD).length ?? 0, gun = held?.kind === "gun" || !!held?.mil || held?.hold === "portalgun";
      for (const group of warmGroups(creatures, gun)) keepGroup(group, I.ctx.currentTime);
    }
  }

  /** Query. Shared facts the events and beds read: time of day, sky exposure, rain, biome. */
  facts() {
    const g = this.g, m = this.env.description, sky = skyState(g.timeOfDay), p = g.player.body;
    const outdoor = smoothstep(ROOFED, OPEN, m.sky);
    return {m, sky, outdoor, daylight: sky.day, night: sky.night > 0.5, dusky: sky.night > 0.2, dawn: sky.dawn ? 1 : 0, biome: this.biomeKey(), rain: this.rainSmooth, cover: this.cover, y: p.y, underwater: g.player.underwater};
  }

  /**
   * Command. The sound director passes its ambience levels here; the soundscape shapes them by place: wind only where there is sky and less in
   * woods, crickets by biome, surf instead of lake water at the sea, rain from the weather hook (the built-in rain layer stays off).
   *
   * @param {Record<string, number>} levels - {wind, water, lava, cave, night, rain} from the director
   * @returns {Record<string, number>} the same keys, adjusted
   */
  refine(levels) {
    const m = this.env?.description;
    if (!m) return levels;
    if (lifeless(this.g.world)) return this.profiled({...levels, wind: 0, night: 0, rain: 0}); // no air: no wind, no crickets, no rain
    const out = {...levels}, sea = surfLevel(this.scene.sea.count, this.scene.sea.nearest);
    out.wind = levels.wind * windShelter(smoothstep(ROOFED, OPEN, m.sky), m.leaf); // the director's level is for open sky: roofs and leaves take a share (sound/windlevel.js)
    out.night = NO_CRICKETS.has(this.biomeKey()) ? 0 : levels.night * (1 - 0.7 * this.rainSmooth);
    out.water = levels.water * (1 - 0.6 * sea);
    out.rain = 0;
    return this.profiled(out);
  }

  /**
   * Query. The ambience levels with the beds the world's profile does not hold set to 0 (a world with no lava has no lava bed). The home world holds all of them.
   * @param {Record<string, number>} levels - {wind, water, lava, cave, night, rain}
   */
  profiled(levels) {
    const id = worldIdOf(this.g.world), out = {...levels};
    for (const bed of Object.keys(out)) if (!allows(id, `sound:bed_${bed}`)) out[bed] = 0;
    return out;
  }

  // ----- beds -----

  /** Command. Sets the level of a bed, creating it when first needed. */
  setBed(I, name, level, now) {
    let bed = this.beds[name];
    if (!bed && level > 0.001) bed = this.beds[name] = createBed(I.ctx, I.kit, I.bus.amb, name, now);
    if (!bed) return null;
    bed.set(level, now);
    if (level > 0.001) bed.silentSince = null; else if (bed.silentSince === null) bed.silentSince = now;
    return bed;
  }

  /** Command. Updates surf, rain and city hum and tears down beds that stayed silent. */
  runBeds(I, now) {
    if (this.frames % 6 !== 0 && this.frames > 1) return;
    const f = this.facts(), sea = this.scene.sea, level = surfLevel(sea.count, sea.nearest);
    const surf = this.setBed(I, "surf", f.underwater ? 0 : level * 0.8, now);
    if (surf) surf.panner.pan.setTargetAtTime(panFor(sea.dx * 10, sea.dz * 10, this.g.player.yaw), now, 0.5);
    const rain = this.setBed(I, "rain", f.rain, now);
    if (rain) {
      const leafy = smoothstep(0.1, 0.4, f.m.leaf);
      const gains = rainBedGains(f.cover, leafy); // open: the rain that falls on you (none under a roof, a tree or a mountain), muffled: the rain on the roof over you (none in a cave)
      for (const part of ["open", "leaf", "muffled"]) rain.parts[part].gain.setTargetAtTime(gains[part], now, 0.5);
    }
    this.setBed(I, "cityHum", humLevel(this.scene.glass) * 0.7 * (0.4 + 0.6 * f.outdoor), now);
    this.runBiomeBed(I, now);
    for (const [name, bed] of Object.entries(this.beds)) {
      if (bed.silentSince !== null && now - bed.silentSince > LINGER) { bed.dispose(); delete this.beds[name]; }
    }
  }

  /**
   * Command. The ambience bed of the deep biome the player is in (game.deepBiome, deep/biomes/probe.js): its level follows how far inside the
   * biome the player is, and the bed of a biome just left fades out. A biome naming a bed that does not exist throws.
   */
  runBiomeBed(I, now) {
    const probe = this.g.deepBiome, name = probe?.hit?.biome.bed ?? null;
    if (name && !BEDS[name]) throw new Error(`soundscape: the deep biome ${probe.hit.biome.id} names the bed "${name}", which does not exist (sound/ambience.js BEDS)`);
    if (this.biomeBed && this.biomeBed !== name) this.setBed(I, this.biomeBed, 0, now);
    if (name) this.setBed(I, name, BIOME_BED_LEVEL * probe.weight, now);
    this.biomeBed = name;
  }

  // ----- emitters -----

  /** Query. Places that make a continuous sound near the listener: [{key, kind, x, y, z, level}]. */
  wantedEmitters() {
    const b = this.g.player.body, out = [], near = (x, y, z) => Math.hypot(x - b.x, y - b.y, z - b.z) < EMITTER_RANGE;
    for (const [x, y, z] of this.scene.campfires) out.push({key: `fire:${x},${y},${z}`, kind: "campfire", x, y, z, level: EMITTER_LEVEL.campfire});
    const fall = this.scene.fall;
    if (fall.n >= FALL_MIN) out.push({key: "fall", kind: "waterfall", x: fall.x, y: fall.y, z: fall.z, level: EMITTER_LEVEL.waterfall * Math.min(1, fall.n / 20)});
    for (const rec of this.g.finds?.props?.records.values() ?? []) {
      const s = rec.spec, kind = PROP_EMITTER[s.prop];
      if (kind && near(s.x, s.y, s.z)) out.push({key: rec.spec.prop + ":" + s.x + "," + s.y + "," + s.z, kind, x: s.x, y: s.y, z: s.z, level: EMITTER_LEVEL[kind]});
    }
    const net = this.g.light?.net;
    if (net) for (const part of net.parts.values()) {
      if (WORKING_PARTS.has(part.kind) && near(part.x, part.y, part.z) && net.power(part) >= POWER_MIN) out.push({key: `part:${part.key}`, kind: "machine", x: part.x + 0.5, y: part.y + 0.5, z: part.z + 0.5, level: EMITTER_LEVEL.machine});
      const turning = TURNING_PARTS[part.kind];
      if (turning && near(part.x, part.y, part.z) && net.speedOf(part) !== 0) out.push({key: `part:${part.key}`, kind: turning, x: part.x + 0.5, y: part.y + 0.5, z: part.z + 0.5, level: EMITTER_LEVEL[turning]});
    }
    const l = this.g.audio.internals.listener;
    return out.map(e => ({...e, d: Math.hypot(e.x - l.x, e.y - l.y, e.z - l.z)})).sort((a, b2) => a.d - b2.d).slice(0, MAX_EMITTERS);
  }

  /** Command. Creates, updates and retires emitters; runs the wall test of each (about four times a second). */
  runEmitters(I, now) {
    const wanted = new Map(this.wantedEmitters().map(e => [e.key, e])), listener = I.listener;
    for (const [key, w] of wanted) {
      let e = this.emitters.get(key);
      if (!e) { e = createEmitter(I.ctx, I.kit, I.bus.emit, w.kind, now, w.x, w.y, w.z, {play: (name, o) => this.g.audio.play(name, o)}); this.emitters.set(key, e); }
      e.x = w.x; e.y = w.y; e.z = w.z; e.silentSince = null;
      e.hear(listener, w.level, this.occ.occlude(w.x, w.y, w.z, listener.x, listener.y, listener.z), now);
    }
    for (const [key, e] of this.emitters) {
      if (wanted.has(key)) continue;
      e.hear(listener, 0, {gain: 1, cutoff: Infinity}, now);
      e.silentSince ??= now;
      if (now - e.silentSince > LINGER) { e.dispose(); this.emitters.delete(key); }
    }
  }

  // ----- events -----

  /**
   * Query. The table of random events. `rate` is events per minute right now (0 = none); `fire` plays one.
   *
   * @returns {Record<string, {rate: () => number, fire: () => void}>}
   */
  makeEvents() {
    const self = this, play = (name, o) => self.g.audio.play(name, o);
    const rand = () => self.g.audio.internals?.rand() ?? Math.random();
    const around = (rMin, rMax, up) => { // a point around the listener at a random bearing
      const l = self.g.audio.internals.listener, a = rand() * Math.PI * 2, r = between(rand, rMin, rMax);
      return {x: l.x + Math.cos(a) * r, y: l.y + up, z: l.z + Math.sin(a) * r};
    };
    const toward = (dx, dz, rMin, rMax, up) => { // a point toward a direction (unit dx, dz) with some spread
      const l = self.g.audio.internals.listener, a = Math.atan2(dz, dx) + between(rand, -0.6, 0.6), r = between(rand, rMin, rMax);
      return {x: l.x + Math.cos(a) * r, y: l.y + up, z: l.z + Math.sin(a) * r};
    };
    /** A random point where a ray of the last sweeps hit something (surface point), or null. `pick(i)` chooses which rays qualify. */
    const surfacePoint = pick => {
      const env = self.env, start = Math.floor(rand() * RAY_COUNT);
      for (let k = 0; k < RAY_COUNT; k++) {
        const i = (start + k) % RAY_COUNT;
        if (env.rays.esc[i] === 0 && pick(i)) return env.hitPoint(i);
      }
      return null;
    };
    const f = () => self.facts(), m = () => self.env.description;
    return {
      birds: {rate: () => { const s = f(); return s.underwater ? 0 : birdRate({daylight: s.daylight, dawn: s.dawn, sky: m().sky, leaf: m().leaf, birdy: BIRDY[s.biome] ?? 0.3, rain: s.rain}) * (self.g.alive?.birdShare ?? 1); }, fire: () => { // quiet after a loud sound (alive/voice.js)
        const leafy = m().leaf > 0.15, u = rand(), name = u < 0.4 ? "bird_tweet" : u < 0.65 ? "bird_trill" : u < 0.85 || !leafy ? "bird_whistle" : "bird_cuckoo";
        play(name, {...around(7, 26, between(rand, 1.5, 9)), volume: between(rand, 0.6, 1.1)});
      }},
      frogs: {rate: () => { const s = f(); return !s.underwater && s.dusky && FROGGY.has(s.biome) && s.outdoor > 0.5 ? 22 * (1 - 0.5 * s.rain) : 0; }, fire: () => play("frog_croak", {...around(5, 22, -1), volume: between(rand, 0.6, 1)})},
      owls: {rate: () => { const s = f(); return !s.underwater && s.night && OWLISH.has(s.biome) && s.outdoor > 0.5 ? 2.2 : 0; }, fire: () => play("bird_owl", {...around(15, 36, 6), volume: 0.8})},
      gulls: {rate: () => { const s = f(), sea = self.scene.sea; return !s.underwater && s.daylight > 0.3 && (COAST.has(s.biome) || surfLevel(sea.count, sea.nearest) > 0.3) ? 3 : 0; }, fire: () => { const sea = self.scene.sea; play("bird_gull", {...(sea.count ? toward(sea.dx, sea.dz, 10, 32, 8) : around(10, 32, 8)), volume: 0.9}); }},
      waves: {rate: () => { const sea = self.scene.sea; return !f().underwater && surfLevel(sea.count, sea.nearest) > 0.2 ? 6.5 : 0; }, fire: () => { const sea = self.scene.sea; play("wave_crash", {...toward(sea.dx, sea.dz, 8, 18, -1), volume: 1.6 * surfLevel(sea.count, sea.nearest)}); }},
      drips: {rate: () => { const s = f(); return !s.underwater && m().sky < ROOFED && m().natural > 0.4 ? 14 : 0; }, fire: () => {
        const up = surfacePoint(i => self.env.dirY(i) > 0.3 && self.env.rays.dist[i] < 22), at = up ?? around(2, 10, 3), wet = m().water > 0.03;
        play(wet ? "drip_pool" : "drip_cave", {x: at.x, y: at.y - 0.4, z: at.z, volume: between(rand, 0.5, 0.9)});
      }},
      rumbles: {rate: () => { const s = f(); return !s.underwater && m().sky < ROOFED && m().natural > 0.4 && s.y < 58 ? 1.1 : 0; }, fire: () => {
        play("rumble_far", {volume: between(rand, 0.35, 0.6)});
        if (rand() < 0.35) { const at = surfacePoint(i => self.env.dirY(i) > 0.3 && self.env.rays.dist[i] < 22); if (at) self.later.push({at: self.g.audio.internals.now() + PEBBLE_DELAY, fn: () => play("pebbles", {x: at.x, y: at.y - 0.5, z: at.z, volume: 0.8})}); }
      }},
      roofRain: {rate: () => { const s = f(); return !s.underwater && s.rain > 0.05 ? roofTickRate(s.rain, s.cover) : 0; }, fire: () => {
        const l = self.g.audio.internals.listener, roof = self.cover.leaf ? CLASS.leaves : self.env.roofClass, name = roof === CLASS.glass ? "rain_tick_glass" : roof === CLASS.wood ? "rain_tick_wood" : roof === CLASS.leaves ? "rain_tick_leaf" : "rain_tick_stone";
        play(name, {x: l.x + between(rand, -3, 3), y: l.y + between(rand, 1.5, 3.5), z: l.z + between(rand, -3, 3), volume: between(rand, 0.4, 1), occlude: false});
      }},
      leafRain: {rate: () => { const s = f(); return !s.underwater && s.rain > 0.05 && s.cover.open > 0.5 ? 240 * s.rain * smoothstep(0.1, 0.4, m().leaf) : 0; }, fire: () => {
        const at = around(0.5, 4, between(rand, 1.5, 4));
        play("rain_tick_leaf", {...at, volume: between(rand, 0.3, 0.8), occlude: false});
      }},
      thunder: {rate: () => { const s = f(); return !s.underwater && s.rain > 0.7 && !self.g.weather?.active ? 1.4 : 0; }, fire: () => self.g.sfxWire.thunderAtDistance(between(rand, THUNDER_MIN_DISTANCE, THUNDER_MAX_DISTANCE), between(rand, 0.6, 1))},
      gusts: {rate: () => { const s = f(); return !s.underwater && s.y > GUST_HEIGHT && m().sky > OPEN ? GUST_RATE * smoothstep(GUST_WIND[0], GUST_WIND[1], self.g.weather.wind.strength) : 0; }, fire: () => play("wind_gust", {volume: between(rand, ...GUST_VOLUME) * self.g.audio.volumes.wind})},
    };
  }

  /** Command. Fires the random events whose time has come (Poisson timing from each rate; a rate of 0 rechecks after a second). */
  runEvents(I, now) {
    if (!this.env.description) return;
    this.later = this.later.filter(job => { if (now < job.at) return true; job.fn(); return false; });
    const dead = lifeless(this.g.world), worldId = worldIdOf(this.g.world);
    for (const [name, ev] of Object.entries(this.events)) {
      if (this.next[name] === undefined) this.next[name] = now + 1;
      if (now < this.next[name]) continue;
      if (!allows(worldId, `sound:${name}`)) { this.next[name] = now + 1; continue; } // the world's profile has no such sound (universe/profiles.js)
      if (dead && AIR_EVENTS.has(name)) { this.next[name] = now + 1; continue; }
      const rate = ev.rate();
      if (rate <= 0) { this.next[name] = now + 1; continue; }
      ev.fire();
      this.fired[name] = (this.fired[name] ?? 0) + 1;
      this.next[name] = now + nextEventIn(60 / rate, I.rand());
    }
  }

  /** Query. Counters for tests and the debug line. */
  stats() {
    const e = this.env;
    return {
      raysPerFrame: 4, microsecondsPerRay: e ? e.microsecondsPerRay : 0, sweeps: e?.sweeps ?? 0, description: e?.description ?? null,
      beds: Object.keys(this.beds), emitters: [...this.emitters.keys()], fired: {...this.fired}, space: this.g.audio.space?.stats() ?? null, occlusionRays: this.occ?.rays() ?? 0, occlusionMs: this.occ?.frameMs() ?? 0, rain: this.rainSmooth,
    };
  }
}
