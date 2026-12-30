/**
 * Fireworks: the shows of the towns (a few nights, and every festival night), the villagers who gather in the plaza to watch, and the
 * rockets the player makes and launches. Everything a show does is a formula of the world clock (see show.js), so this manager only
 * hands the shells that are due to the spark field, plays the bangs after their travel time, and keeps the crowd.
 */
import {cellLightAt} from "../../shaders/mob.js";
import {SparkField} from "./sparkfield.js";
import {showPlan, shellsBetween} from "./show.js";
import {personFigure, disposeFigure, poseGnome} from "../figures.js";
import {figureAppearance} from "../../people/index.js";
import {hash3, rng} from "../../noise.js";
import {SHELL_KINDS, PALETTES} from "./shells.js";
import {RELEASE_GAP, RELEASE_SPREAD} from "./lanternplan.js";

/** Towns within this many blocks of the player are checked for a show (a burst is visible from far; its bang arrives later). */
const SHOW_RANGE = 900;
/** A show counts as "on" from this many seconds before its first shell until this many after its last (the crowd gathers and leaves). */
const GATHER_TIME = 22, LEAVE_TIME = 14;
/** The oldest shell (seconds since its launch) that is still drawn when the player arrives in the middle of a show: a rocket, its burst and the fading sparks. */
const MAX_AGE = 9;
/** Speed of sound in blocks per second. Stylised: real sound would be near 343, which makes the delay too small to notice across a valley. */
const SOUND_SPEED = 150;
/** Volume of a bang by kind, and how far (blocks) a launch whoosh is played. */
const BANG_VOLUME = 0.55, WHOOSH_RANGE = 120, WHOOSH_VOLUME = 0.3;
/** The crackle that follows a burst (sfx/sky.js `firework_crackle`): seconds after the bang and its level against the bang. */
const CRACKLE_AFTER = 0.25, CRACKLE_LEVEL = 0.6;
/** Bangs that are already this late (seconds) are dropped, e.g. after the player skipped time. */
const STALE_BANG = 3;
/** On a festival night the crowd stays this many seconds after the last shell to watch the lantern release (lanternplan.js) begin. */
const LANTERN_LINGER = RELEASE_GAP + RELEASE_SPREAD;
/** Distance (blocks) within which the crowd of a show is drawn. */
const CROWD_RADIUS = 150;
/** The crowd: villagers per show, the ring they stand on (blocks from the plaza middle), how far out they walk in from. */
const CROWD_SIZE = 9, CROWD_RING = [3.2, 4.8], CROWD_FROM = 16;
/** How far the villagers tilt their heads back, and how high one arm goes (waving at a big burst). */
const LOOK_UP = -0.8;
/** Rockets the player launches: height range, rise time, and their palettes. */
const PLAYER_HEIGHT = [34, 16], PLAYER_RISE = 1.3;
/** Salt of the hash that picks a player rocket. */
const SALT_ROCKET = 9120;

export class Fireworks {
  /** @param {object} game - the Game (renderer, audio) */
  constructor(game) {
    this.g = game;
    this.field = null;
    /** @type {Map<string, {plan: object, startClock: number, lastClock: number, crowd: object|null, town: object}>} */
    this.shows = new Map();
    this.bangs = [];
    this.rockets = 0;
  }

  /** Command. Starts for a world: builds the spark field in the scene. */
  start() { this.stop(); this.field = new SparkField(this.g.renderer.scene, this.g.renderer.motion, this.g.renderer.uniforms); }

  /** Command. Stops: frees the spark field and the crowds. */
  stop() {
    for (const s of this.shows.values()) this.dropCrowd(s);
    this.shows.clear(); this.bangs.length = 0;
    this.field?.dispose(); this.field = null;
  }

  /**
   * Command. Per frame: starts the shows that are on near the player, launches the shells that are due, plays the bangs that have arrived.
   *
   * @param {number} clock - world clock, seconds
   * @param {number} day - the day number
   * @param {number} daySeconds - length of a day in seconds
   * @param {number[]} eye - camera [x, y, z]
   * @param {Iterable<{type: string, x: number, y: number, z: number, key: string}>} pois - the points of interest; towns, hamlets and cities hold shows
   */
  update(clock, day, daySeconds, eye, pois) {
    const g = this.g, seed = g.world.terrain.seed, visible = g.particles.points.visible;
    this.field.points.visible = visible;
    this.field.update(clock, eye, g.renderer.gl.domElement.height, Math.max(40, g.renderer.camera.far - 20));
    if (visible) {
      for (const poi of pois) {
        if (poi.type !== "town" && poi.type !== "hamlet" && poi.type !== "city") continue;
        if (Math.hypot(poi.x - eye[0], poi.z - eye[2]) > SHOW_RANGE) continue;
        const key = `${poi.key}:${day}`;
        if (!this.shows.has(key)) {
          const plan = showPlan(seed, poi.x, poi.z, day);
          this.shows.set(key, {plan, startClock: plan ? day * daySeconds + plan.startTod * daySeconds : 0, lastClock: clock - MAX_AGE, crowd: null, town: poi});
        }
      }
      for (const [key, show] of this.shows) this.runShow(key, show, clock, eye);
    }
    this.playBangs(clock);
  }

  /** Command. One show: launch the shells that are due, and keep its crowd. */
  runShow(key, show, clock, eye) {
    const {plan, town} = show;
    if (!plan) return;
    const on = clock >= show.startClock - GATHER_TIME && clock <= show.startClock + plan.length + lingerOf(plan) + LEAVE_TIME;
    if (!on) {
      this.dropCrowd(show);
      if (clock > show.startClock + plan.length + lingerOf(plan) + LEAVE_TIME + MAX_AGE) this.shows.delete(key);
      return;
    }
    for (const {shell, launch, burst} of shellsBetween(plan, show.startClock, Math.max(show.lastClock, clock - MAX_AGE), clock)) {
      const from = [town.x + 0.5 + shell.dx, town.y, town.z + 0.5 + shell.dz];
      this.field.addShell(from, launch, shell, town.y);
      this.scheduleBang(from, shell, launch, burst, eye);
    }
    show.lastClock = clock;
    this.updateCrowd(show, clock, eye);
  }

  /** Command. Queues the whoosh of the launch and the bang of the burst, each after the sound has travelled to the player. */
  scheduleBang(from, shell, launch, burst, eye) {
    const top = [from[0] + shell.drift[0], from[1] + shell.height, from[2] + shell.drift[1]];
    const away = Math.hypot(top[0] - eye[0], top[1] - eye[1], top[2] - eye[2]);
    this.bangs.push({at: burst + away / SOUND_SPEED, name: "firework_burst", pos: top, volume: BANG_VOLUME});
    this.bangs.push({at: burst + away / SOUND_SPEED + CRACKLE_AFTER, name: "firework_crackle", pos: top, volume: BANG_VOLUME * CRACKLE_LEVEL});
    const launchAway = Math.hypot(from[0] - eye[0], from[2] - eye[2]);
    if (launchAway < WHOOSH_RANGE) this.bangs.push({at: launch + launchAway / SOUND_SPEED, name: "firework_launch", pos: from, volume: WHOOSH_VOLUME});
  }

  /** Command. Plays the queued sounds that are due. */
  playBangs(clock) {
    this.bangs = this.bangs.filter(b => {
      if (b.at > clock) return true;
      if (clock - b.at < STALE_BANG) this.g.audio.play(b.name, {x: b.pos[0], y: b.pos[1], z: b.pos[2], volume: b.volume});
      return false;
    });
  }

  /**
   * Command. The villagers of a show: they walk into the plaza before it starts, stand on a ring looking up, and walk away after. Built only
   * while the player is near.
   */
  updateCrowd(show, clock, eye) {
    const t = show.town, near = Math.hypot(t.x - eye[0], t.z - eye[2]) < CROWD_RADIUS;
    if (!near) { this.dropCrowd(show); return; }
    const {plan} = show, arriving = clamp01((clock - (show.startClock - GATHER_TIME)) / GATHER_TIME), leaving = clamp01((clock - (show.startClock + plan.length + lingerOf(plan))) / LEAVE_TIME);
    const out = 1 - arriving * (1 - leaving);
    if (!show.crowd) show.crowd = Array.from({length: CROWD_SIZE}, (_, i) => this.makeVillager(show, i));
    for (const v of show.crowd) {
      const r = v.ring + (CROWD_FROM - v.ring) * out, x = t.x + 0.5 + Math.cos(v.angle) * r, z = t.z + 0.5 + Math.sin(v.angle) * r, walking = out > 0.02 && out < 0.98;
      const g = v.fig.group;
      g.position.set(x, t.y, z);
      cellLightAt(v.fig.lit, this.g.world, x, t.y + 1, z); // the plaza lamps and the shells' flashes light them
      // face the middle of the plaza when standing, the walking direction otherwise
      g.rotation.y = Math.atan2(-(t.x + 0.5 - x), -(t.z + 0.5 - z)) + (walking ? (arriving < 1 ? 0 : Math.PI) : 0);
      poseGnome(v.fig.parts, {swing: walking ? Math.sin(clock * 6 + v.angle) * 0.5 : 0, raise: !walking && v.waves ? 0.5 + 0.5 * Math.sin(clock * 3 + v.angle) : 0});
      v.fig.parts.head.rotation.x = walking ? 0 : LOOK_UP;
      g.visible = out < 0.999;
    }
  }

  /** Command. One villager of the crowd: a gnome figure at a fixed angle and radius of the ring. */
  makeVillager(show, i) {
    const r = rng(hash3(this.g.world.terrain.seed, show.town.x + i * 31, show.town.z, 9130)), fig = personFigure(figureAppearance("villager", `${show.town.x},${show.town.z},${i}`), {tool: false});
    fig.bright.color.setScalar(1);
    this.g.renderer.scene.add(fig.group);
    return {fig, angle: (i / CROWD_SIZE) * 2 * Math.PI + r() * 0.3, ring: CROWD_RING[0] + r() * (CROWD_RING[1] - CROWD_RING[0]), waves: r() < 0.35};
  }

  /** Command. Removes the crowd of a show from the scene. */
  dropCrowd(show) {
    for (const v of show.crowd ?? []) { this.g.renderer.scene.remove(v.fig.group); disposeFigure(v.fig); }
    show.crowd = null;
  }

  /**
   * Command. Launches a rocket the player made, straight up from a point. The shell kind and colours come from a hash of the launch.
   *
   * @param {number[]} from - [x, y, z] the rocket stands at
   * @param {number} clock - world clock, seconds
   * @param {number} groundY - the surface under it (for the ground flash)
   * @param {number[]} eye - the player's camera
   */
  launch(from, clock, groundY, eye) {
    const h = hash3(this.g.world.terrain.seed, Math.floor(from[0]) + this.rockets++, Math.floor(from[2]), SALT_ROCKET), r = rng(h), palettes = Object.values(PALETTES), palette = palettes[h % palettes.length];
    const shell = {t: 0, kind: SHELL_KINDS[Math.floor(r() * SHELL_KINDS.length)], dx: 0, dz: 0, drift: [(r() - 0.5) * 6, (r() - 0.5) * 6], rise: PLAYER_RISE, height: PLAYER_HEIGHT[0] + r() * PLAYER_HEIGHT[1], seed: h, colours: [palette[Math.floor(r() * palette.length)], palette[Math.floor(r() * palette.length)]]};
    this.field.addShell(from, clock, shell, groundY);
    this.scheduleBang(from, shell, clock, clock + shell.rise, eye);
    return shell;
  }
}

/** Pure function. Seconds the crowd of a show stays after the last shell. @example lingerOf({festival: false}) // 0 */
const lingerOf = plan => (plan.festival ? LANTERN_LINGER : 0);

/** Pure function. A number held between 0 and 1. @example clamp01(1.4) // 1 */
const clamp01 = v => Math.min(1, Math.max(0, v));

