/**
 * Severe storms in the running game (the pure part is storms.js). `Weather` makes one `StormRun` and calls `update(dt)` every frame:
 *
 *   - the storms of the neighbourhood (storms.js `stormsNear`) are fed to the weather model as moving fronts, so the sky, the clouds, the far rain shafts and the lightning show the
 *     supercell with the code that already draws storm fronts;
 *   - a tornado is drawn (funnel.js) and blows: it pulls, lifts and throws the player, creatures and dropped items. It does NOT hurt by itself and breaks no block: a fall after
 *     a throw hurts like any other fall, and the world is left as it was;
 *   - the wind of a tornado joins the weather wind, so plants, clouds and the wind sound follow it. The wind sound has its own ceiling (sound/windlevel.js, the "gale" budget):
 *     a tornado adds NO sound source of its own, so it can never be louder than a gale;
 *   - a siren (the Storm Siren, name not approved by the owner) sounds now and then while a tornado is near.
 *
 * Only the home world has storms (a cube world or an Age has its own climate and no storm country). Storms are a function of seed and clock: nothing is saved except the storms
 * made by hand (a demo or `/weather tornado`), which are saved in the world's weather state.
 */
import {stormsNear, stageStorm, tornadoWindIn, tornadoGale, STORM_COUNTRY, SUPER_RADIUS} from "./storms.js";
import {Funnels} from "./funnel.js";
import {SPECTATOR} from "../spectator.js";
import {skyState} from "../render.js";
import {BIOMES, BIOME} from "../biomes.js";

/** How far from the player storms are looked for (blocks): the weather map's reach (48 cells of 64 blocks around the player). */
const VIEW_RADIUS = 1500;
/** Seconds between two looks at the storms near the player (they move at most 2 blocks per second). */
const REFRESH = 1;
/**
 * How tightly a body follows the wind of a tornado: per second for sideways speed and for lift (a body of mass 1). A player on the ground brakes at 70 blocks per second squared
 * (player.js groundAccel), so the sideways pull must beat that to move him at all: 4 times the wind speed does for a swirl faster than 17 blocks per second, which is the inner part
 * of a tornado: the outer band is a shove you can lean against, the core takes you. Lift is 3 so that the core wins against gravity (30) from 10 blocks per second of updraft.
 */
const COUPLE_SIDE = 12, COUPLE_LIFT = 3;
/** Mass of what the wind carries: creatures like the player; a dropped item is light, so it flies sooner and farther. */
const MASS = {player: 1, creature: 1, item: 0.4};
/** Under a roof the outer wind is this share of its speed (a wall breaks the wind; the core still takes you). */
const ROOF_SHARE = 0.25;
/** The siren: a tornado within this many blocks warns, it sounds this often (seconds, a little longer than its 16 s wail), is placed this many blocks from the player toward the tornado, at this volume (level measured against the wind budget: tests/storm295_audio.mjs). */
const WARN_RADIUS = 700, SIREN_EVERY = 45, SIREN_DISTANCE = 120;
/** Volume of the siren: measured -33.1 dB at 1, so this puts it near -42.8 dB, 1.5 dB inside the gale budget (-41.3). */
export const SIREN_VOLUME = 0.33;
/** The wind a tornado makes in the weather wind: at least this level near it, rising to full at the core. */
const GALE_FLOOR = 0.35;
/** The moisture a supercell adds to the weather model at its middle at full strength: much more than a plain front (0.9), so it rains hard and holds lightning whatever the dryness of the place. */
const FRONT_BOOST = 2;
/** How bright the funnel is at night (share of its day colours), and under the dark storm sky by day (share). */
const NIGHT_LIGHT = 0.15, STORM_LIGHT = 0.8;
/** Sky clearing for a staged storm (`go`): the share of natural moisture taken away, like the storm front visit. */
const STAGE_CALM = 0.5;
/** Words that stage a storm by hand. */
export const STORM_WORDS = ["supercell", "tornado"];

/** Pure function. The bearing (radians, 0 is +x, atan2 of z over x) a player looks along: yaw 0 looks toward -z, positive turns left. @example facingOf(0) // -1.5707963267948966 */
export const facingOf = yaw => Math.atan2(-Math.cos(yaw), -Math.sin(yaw));

/** Command (keeps state). The storms of one weather. */
export class StormRun {
  /** @param {object} weather - the Weather (game, model, clock) */
  constructor(weather) {
    this.w = weather; this.funnels = new Funnels(weather.g.renderer.scene, weather.g.renderer);
    this.biomeFn = (x, z) => (this.w.stormCountry?.(x, z) ? BIOME.FLATS : this.w.g.world.terrain.biomeAt(Math.floor(x), Math.floor(z))); // a world may name its own storm country (Weather.stormCountry) // one function for the life of the run: storms.js memoises the paths per function
    this.reset();
  }

  /** Command. Forgets every storm (a new world). */
  reset() { this.staged = []; this.list = []; this.timer = 0; this.sirenT = 0; this.funnels?.clear(); }

  /** Command. Takes the storms made by hand from the saved weather state. @param {object[]} [saved] */
  load(saved = []) { this.staged = saved.map(s => ({...s, tornado: s.tornado && {...s.tornado}})); }

  /** Query. What to save: the storms made by hand. */
  toJSON() { return this.staged; }

  /** Query. Whether this world has storms: the home world only (`Weather.kinds` is null there). */
  get here() { return this.w.kinds === null || !!this.w.stormCountry; }

  /** Query. The biome id at a point of this world. @param {number} x @param {number} z */
  biomeAt(x, z) { return this.biomeFn(x, z); }

  /** Query. The storms alive now near the player (the last look). */
  get storms() { return this.list; }

  /** Query. The tornadoes alive now near the player. */
  get tornadoes() { return this.list.filter(s => s.tornado).map(s => ({...s.tornado, ground: s.ground})); }

  /**
   * Command. Makes a storm by hand near the player: a demo, a visit or `/weather tornado`. It must stay in storm country like every storm, so it throws (loudly) when the
   * player stands where there is no room for one.
   *
   * @param {string} word - "tornado" or "supercell"
   * @param {number} yaw - the way the player looks (the storm comes from ahead)
   * @returns {object} the storm
   */
  stage(word, yaw) {
    const b = this.w.g.player.body;
    return this.stageAt(word, b.x, b.z, yaw);
  }

  /**
   * Command. Makes a storm by hand that passes a given point (a town the sim sent a hazard to, a Play-god tool). Same rule as `stage`: it throws when there is no room in storm country.
   *
   * @param {string} word - "tornado" or "supercell"
   * @param {number} x @param {number} z - the point the storm passes near
   * @param {number} yaw - the way the storm comes from (it starts ahead of this heading); the player's yaw for a visit
   * @returns {object} the storm
   */
  stageAt(word, x, z, yaw) {
    if (!STORM_WORDS.includes(word)) throw new Error(`storm: unknown storm "${word}" (use ${STORM_WORDS.join(", ")})`);
    if (!this.here) throw new Error("storm: this world has no storm country");
    const s = stageStorm({x, z, facing: facingOf(yaw), t: this.w.t, tornado: word === "tornado"}, this.biomeFn);
    this.staged.push(s);
    this.timer = 0; // look again now
    return s;
  }

  /** Command. Clears the sky of the natural moisture like a storm front visit does, so the staged storm arrives under a clear sky. */
  clearSky() { this.w.model.state.calm = STAGE_CALM; }

  /** Command. Makes the model's front list match the storms near the player: one moving front per storm, tagged `storm` so it is not saved. */
  syncFronts() {
    const fronts = this.w.model.fronts;
    for (let i = fronts.length - 1; i >= 0; i--) if (fronts[i].storm) fronts.splice(i, 1);
    for (const s of this.list) if (s.strength > 0) fronts.push({storm: true, x: s.x, z: s.z, vx: s.vx, vz: s.vz, radius: SUPER_RADIUS, t0: this.w.t, boost: FRONT_BOOST * s.strength, charge: s.strength});
  }

  /** Command. Looks at the storms near the player (and their ground height) and updates the fronts. */
  refresh() {
    const b = this.w.g.player.body, terrain = this.w.g.world.terrain;
    this.list = stormsNear(this.w.seed, this.w.t, b.x, b.z, VIEW_RADIUS, this.biomeFn, this.staged, !this.w.stormCountry); // with a named storm country only the storms made by hand stand
    for (const s of this.list) if (s.tornado) s.ground = terrain.surfaceY(Math.floor(s.tornado.x), Math.floor(s.tornado.z));
    this.syncFronts();
  }

  /**
   * Command. Raises the wind of the fields the player feels when a tornado is near (the wind sound, the plants and the clouds follow `fields.wind`).
   *
   * @param {{wind: number}} fields - the target fields, changed in place
   * @param {{x: number, z: number}} body - the player
   */
  adjust(fields, body) {
    for (const t of this.tornadoes) {
      const gale = tornadoGale(t, Math.hypot(body.x - t.x, body.z - t.z));
      if (gale > 0) fields.wind = Math.max(fields.wind, GALE_FLOOR + (1 - GALE_FLOOR) * gale);
    }
  }

  /**
   * Command. Blows one body: its speed moves toward the wind of the tornado at its place (a drag, so the wind sets a speed and does not accelerate without end).
   *
   * @param {{x: number, y: number, z: number, vx: number, vy: number, vz: number, onGround?: boolean}} body - blocks and blocks per second; y is the feet
   * @param {{ground: number}} tor - a tornado (storms.js `evaluate`) with the ground height under it
   * @param {number} dt - seconds
   * @param {number} mass - 1 is the player
   * @param {number} [share] - 1 in the open, less under a roof
   * @returns {boolean} whether the wind reached the body
   */
  blow(body, tor, dt, mass, share = 1) {
    const [wx, wy, wz] = tornadoWindIn(tor, body.x, body.y - tor.ground, body.z, this.biomeFn);
    if (!wx && !wy && !wz) return false;
    const side = (1 - Math.exp(-COUPLE_SIDE * dt / mass)) * share, lift = 1 - Math.exp(-COUPLE_LIFT * dt / mass);
    body.vx += (wx - body.vx) * side; body.vz += (wz - body.vz) * side;
    if (wy > 0) { body.vy += (wy - body.vy) * lift; body.onGround = false; }
    return true;
  }

  /** Command. Blows the player, the creatures and the dropped items that are within the reach of a tornado. */
  push(tornadoes, dt) {
    const g = this.w.g, p = g.player, b = p.body;
    for (const t of tornadoes) {
      if (!p.dead && p.mode !== SPECTATOR && !p.flying) {
        const open = Math.hypot(b.x - t.x, b.z - t.z) < t.radius ? 1 : this.w.coverAt(b.x, b.y + p.eyeHeight, b.z).open;
        this.blow(b, t, dt, MASS.player, ROOF_SHARE + (1 - ROOF_SHARE) * open);
      }
      for (const m of g.mobs.list) if (Math.abs(m.body.x - t.x) < t.reach && Math.abs(m.body.z - t.z) < t.reach) this.blow(m.body, t, dt, MASS.creature);
      for (const d of g.drops.list) if (Math.abs(d.body.x - t.x) < t.reach && Math.abs(d.body.z - t.z) < t.reach) this.blow(d.body, t, dt, MASS.item);
    }
  }

  /** Command. The Storm Siren: every SIREN_EVERY seconds while a tornado is within WARN_RADIUS of the player, a wail from SIREN_DISTANCE blocks toward it. */
  siren(tornadoes, dt) {
    const g = this.w.g, b = g.player.body;
    this.sirenT -= dt;
    const t = tornadoes.find(o => Math.hypot(o.x - b.x, o.z - b.z) < WARN_RADIUS);
    if (!t || this.sirenT > 0) return;
    this.sirenT = SIREN_EVERY;
    const d = Math.hypot(t.x - b.x, t.z - b.z) || 1, k = Math.min(d, SIREN_DISTANCE) / d;
    g.sound("storm_siren", b.x + (t.x - b.x) * k, b.y + 3, b.z + (t.z - b.z) * k, {volume: SIREN_VOLUME});
  }

  /** Command. One frame. */
  update(dt) {
    if (!this.here) { if (this.list.length) { this.list = []; this.syncFronts(); this.funnels.clear(); } return; }
    this.timer -= dt;
    if (this.timer <= 0) { this.timer = REFRESH; this.refresh(); }
    const tornadoes = this.tornadoes;
    this.funnels.update(tornadoes, dt, STORM_LIGHT * (NIGHT_LIGHT + (1 - NIGHT_LIGHT) * skyState(this.w.g.timeOfDay).day));
    if (!tornadoes.length) return;
    this.push(tornadoes, dt);
    this.siren(tornadoes, dt);
  }

  /** Query. One line about the storms near the player, for `/weather status`. */
  status() {
    if (!this.here) return "no storm country in this world";
    const b = this.w.g.player.body, mine = BIOMES[this.biomeAt(b.x, b.z)]?.name ?? "?", fits = STORM_COUNTRY.includes(this.biomeAt(b.x, b.z));
    const lines = this.list.map(s => `${s.tornado ? `tornado (${s.tornado.phase}, ${Math.round(Math.hypot(s.tornado.x - b.x, s.tornado.z - b.z))} blocks away)` : "severe thunderstorm"} ${Math.round(Math.hypot(s.x - b.x, s.z - b.z))} blocks away`);
    return `storms: ${mine} is ${fits ? "" : "not "}storm country; ${lines.length ? lines.join("; ") : "none near"}`;
  }

  /** Command. Frees the meshes (the game is closed). */
  dispose() { this.funnels.clear(); }
}
