/**
 * Effects: the water and air details of round 2.1 (rushing falls, plunge pools, spray and mist, bubbles, splashes and wakes, falling
 * leaves, embers, dust motes, cold breath, cave drips, spores and heat flecks). This class owns the shared sprite pool, the ripple array and the site registry, and steps
 * every effect once per frame. The game creates one (`game.fx`), feeds it the world worker's sites, and calls `update`.
 */
import {skyState} from "../render.js";
import {Sprites} from "./sprites.js";
import {RippleSet} from "./ripples.js";
import {SiteRegistry} from "./registry.js";
import {WaterFx} from "./water.js";
import {Splashes} from "./splashes.js";
import {Footprints} from "./footprints.js";
import {AirFx} from "./air.js";
import {CaveFx} from "./cave.js";
import {Fireflies, fireflyLevel} from "./fireflies.js";
import {Reactive} from "./reactive.js";
import {lifeless} from "../space/air.js";

/** The wind the particles drift with: the direction (the same as WIND_DIR in render.js), the speed in blocks per second, and how far gusts swing it (0..1). */
const WIND_DIR = [0.8, 0.6], WIND_SPEED = 1.6, GUST = 0.4, GUST_RATE = 0.3;
/** Dust motes only float while the rain is below this (0..1). */
const DRY_ENOUGH = 0.15;
/** Light never takes a spray or leaf colour below this share (a night spray is dim, not black). */
const MIN_TINT = 0.4;

export class Effects {
  /** @param {import("../game.js").Game} game */
  constructor(game) {
    this.g = game;
    this.sprites = new Sprites(game.renderer, (x, y, z, size) => this.water.pop(x, y, z, size));
    game.renderer.late(this.sprites.points);
    this.ripples = new RippleSet(game.renderer);
    this.sites = new SiteRegistry();
    this.water = new WaterFx(game, this.sprites, this.ripples, this.sites);
    this.splashes = new Splashes(game, this.water, this.sprites); // what goes into water, and the drips of a wet player
    this.air = new AirFx(game, this.sprites, this.sites);
    this.cave = new CaveFx(game, this.sprites, this.ripples, this.sites);
    this.fireflies = new Fireflies(game, game.renderer);
    this.footprints = new Footprints(game.renderer.scene); // prints in snow, sand and mud
    this.reactive = new Reactive(game, this.sprites, this.splashes, this.ripples); // leaves, petals, dust and water answer to bodies (reactive.js)
    this.clock = 0;
  }

  /** Command. The screen height in pixels changed: sprites scale with it. */
  setScale(pixelHeight) { this.sprites.setScale(pixelHeight); this.fireflies.setScale(pixelHeight); }

  /** Command. A column was meshed: stores the sites its worker found. */
  onMesh(col, result) { this.sites.set(col, result.sites); }

  /** Command. A column unloaded. */
  onUnload(col) { this.sites.remove(col); }

  /** Command. A world stopped: forgets every site, sprite and ripple. */
  reset() { this.sites.clear(); this.sprites.clear(); this.ripples.clear(); this.fireflies.clear(); this.cave.clear(); this.footprints.clear(); this.reactive.disturb.blasts.length = 0; this.water.streams.length = 0; }

  /** Query. Daylight 0..1 from the time of day. */
  daylight() { return skyState(this.g.timeOfDay).day; }

  /** Query. Colour multiplier at a point for particles: bright in sun and lamp light, dim in the dark. */
  tint(x, y, z) {
    const l = this.g.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z));
    const v = Math.max(l.sky / 15 * (0.2 + 0.8 * this.daylight()), l.block / 15);
    return MIN_TINT + (1 - MIN_TINT) * Math.min(1, v);
  }

  /** Query. The weather fields at the player (rain, snow, wind...: weather/index.js `local`), all zero when weather is off. */
  weatherNow() { const w = this.g.weather; return w?.active ? w.local : null; }

  /** Query. How wet the air is now, 0..1 (rain, or snow): fireflies and dust motes stay away. */
  rain() { const l = this.weatherNow(); return l ? Math.max(l.rain, l.snow) : 0; }

  /**
   * Query. The wind now, as [x, z] blocks per second: the weather's wind when weather runs (a gale blows hard; the same direction and strength
   * the plants, snow and clouds follow, Low Tide's Turn included: weather/index.js `wind`), else the fixed direction with a slow gust.
   */
  wind() {
    const w = this.g.weather;
    if (w?.active) {
      const k = WIND_SPEED * (0.5 + 3 * w.wind.strength);
      return [w.wind.x * k, w.wind.z * k];
    }
    const k = WIND_SPEED * (1 - GUST + GUST * Math.sin(this.clock * GUST_RATE));
    return [WIND_DIR[0] * k, WIND_DIR[1] * k];
  }

  /** Query. Glow lights of the nearest fireflies, for the chunk shader's dynamic lights. */
  lights() { return this.g.settings.fxFireflies ? this.fireflies.lights() : []; }

  /** Command. Advances every effect. Call every frame while a world runs. */
  update(dt) {
    const g = this.g, s = g.settings;
    if (!g.world || !g.player) return;
    this.clock += dt;
    this.sprites.points.visible = this.fireflies.points.visible = s.particles;
    g.renderer.uniforms.uRush.value = s.fxFalls ? 1 : 0;
    g.renderer.motion.setEnabled(s.fxStreaks);
    this.sites.refresh(dt, g.player.eye);
    this.water.update(dt, {falls: s.fxFalls, bubbles: s.fxBubbles, splash: s.fxSplash});
    this.splashes.update(dt);
    this.footprints.mesh.visible = s.particles;
    this.footprints.update(dt);
    const airless = lifeless(g.world); // no air: no leaves, dust motes, breath mist or fireflies (embers and sparks still fly), space/air.js
    this.air.update(dt, {leaves: s.fxLeaves && !airless, embers: s.fxEmbers, dust: s.fxDust && !airless && this.rain() < DRY_ENOUGH, breath: s.fxBreath && !airless});
    if (s.fxCaves) this.cave.update(dt);
    this.fireflies.update(dt, s.fxFireflies && !airless ? fireflyLevel(g.timeOfDay, Math.max(this.rain(), this.weatherNow()?.charge ?? 0), g.nature.here) : 0);
    this.reactive.update(dt);
    this.sprites.update(dt, this.wind(), this.reactive.disturb);
  }
}
