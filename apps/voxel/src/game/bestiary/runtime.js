/**
 * The bestiary at run time (agents/plans/bestiary.md): keeps the sites and roads the world generator reports, watches which danger zone the
 * player stands in and shows a small top-left card with its name and rating on the way in, keeps the danger signposts near the player in the scene,
 * spawns the wild herds of the bestiary kinds, and installs the `zoneAllows` hook mobs.js asks before a hostile kind spawns by itself.
 * Created by game.js `start` (one per world) and updated after the creatures.
 */
import {grenadeBlast} from "../front/grenade.js";
import * as THREE from "three";
import {skyState} from "../render.js";
import {DANGER, MAX_DANGER, zoneAt, dangerAllows, UNDERGROUND} from "./zones.js";
import {roadSigns, gateSigns, makeSign, dimSigns} from "./signs.js";
import {spawnTry, habitatTable, SPAWN_EVERY} from "./spawner.js";
import {BESTIARY} from "./index.js";
import {OUTLAW_KINDS} from "./outlaws.js";
import {announceStep, startAnnouncer, TWO_BELLS} from "./announce.js";
import {fixedPlaces} from "./places.js";
import {allows, worldIdOf} from "../universe/profiles.js"; // the World Profile: which worlds have danger zones (universe/profiles.js)

/** The zone is looked up every ZONE_EVERY seconds; the zone card shows for BANNER_SECONDS after a change (owner msg 270: about 3 s, fading in and out). */
const ZONE_EVERY = 0.4, BANNER_SECONDS = 3;
/** Seconds the card takes to fade in and to fade out (inside BANNER_SECONDS). */
const FADE_IN = 0.35, FADE_OUT = 0.8;
/** Loudness of the bells against their sound's own level (they are also scaled by the Master and Effects settings): a quiet "you are here". */
const BELL_VOLUME = 0.7;
/** Signs within SIGN_RANGE blocks stand in the scene, checked every SIGN_EVERY seconds. */
const SIGN_RANGE = 80, SIGN_EVERY = 1;
/** Sign brightness at night (1 by day; the boards are unlit). */
const SIGN_NIGHT = 0.3;
/** Camps fill up again (owner msg 214: always someone to fight): a camp resident killed REOCCUPY_DAYS world days ago comes back, once
 *  you are REOCCUPY_AWAY blocks from where it fell (so nobody appears in front of you); checked every REOCCUPY_EVERY seconds. */
const REOCCUPY_DAYS = 0.5, REOCCUPY_AWAY = 64, REOCCUPY_EVERY = 5;
/** The kinds that come back: the people and parrots of the camps and coves (the dragons of the crag stay dead). */
const REOCCUPY_KINDS = new Set(Object.keys(OUTLAW_KINDS));

const HABITATS = habitatTable(BESTIARY);

export class Bestiary {
  /** @param {object} game - the Game (world, mobs, player, renderer, sound) */
  constructor(game) {
    this.g = game;
    this.sites = new Map(); // key -> {site, name, x, z, radius, danger, sign}, as the generator reports them
    this.roads = new Map(); // route id -> {line, signs, version}
    this.version = 0; // bumps when a site arrives: road signs near it are worked out again
    this.zone = null; this.zoneT = 0; this.bannerT = 0;
    this.shown = null; // the zone the banner names (announce.js); `zone` is where the player stands now and may already be another
    this.ann = startAnnouncer(); this.clock = 0; // the announcer's state and game seconds since the world started (announce.js)
    this.places = new Map(fixedPlaces().map(p => [p.id, p])); // small fixed areas that replace the regions under them (places.js)
    this.spawnT = SPAWN_EVERY;
    this.signT = 0; this.signs = new Map();
    this.reoccupyT = REOCCUPY_EVERY;
    this.group = new THREE.Group();
    game.renderer.scene.add(this.group);
    game.mobs.hooks.zoneAllows = (x, y, z, def) => dangerAllows(game.world.terrain, this.sites.values(), x, y, z, def);
    game.mobs.hooks.tracer = (from, to, rgb) => game.military.fx.tracer(from, to, rgb); // the gunmen's bullets (bestiary/outlaws.js)
    game.mobs.hooks.bulletLanded = (block, at, dir) => game.military.fx.impacts.land(block, at, dir); // what they do to a wall (military/impacts.js)
    game.mobs.hooks.grenadeBlast = (at, power) => grenadeBlast(game, at, power); // a soldier's hand grenade goes off (front/grenade.js)
    game.mobs.hooks.bulletPassed = (from, dir, reach) => game.military.fx.impacts.passed(from, dir, reach); // and the whistle of a miss
  }

  /** Command. Lets killed camp people come back after a while (alive/memory.js remembers each death at its spawn point). */
  reoccupy() {
    const g = this.g, memory = g.alive?.memory, p = g.player.body;
    if (!memory) return;
    const now = g.alive.worldDay();
    for (const d of memory.deedsOf("killed")) {
      if (!REOCCUPY_KINDS.has(d.what) || now - d.day < REOCCUPY_DAYS) continue;
      if (d.at && Math.hypot(d.at[0] - p.x, d.at[2] - p.z) < REOCCUPY_AWAY) continue;
      memory.forget("killed", d.place);
      g.mobs.deadSpawnKeys.delete(d.place);
    }
  }

  /**
   * Command. Takes the bestiary's records out of a generated column's spawn list (game.js `onSpawns`): sites are kept (and removed from the
   * list), road routes are noted (and left in the list for the finds). Returns the rest of the list.
   * @param {object[]} list
   * @returns {object[]}
   */
  takeSites(list) {
    const rest = [];
    for (const s of list) {
      if (s.kind === "@prop" && s.prop === "bestiary_site") {
        const key = `${s.site}:${s.cx},${s.cz}`;
        if (!this.sites.has(key)) { this.sites.set(key, {site: s.site, name: s.name, x: s.cx, z: s.cz, radius: s.radius, danger: s.danger, sign: s.sign}); this.version++; }
        continue;
      }
      if (s.kind === "@prop" && s.prop === "route" && !this.roads.has(s.id)) this.roads.set(s.id, {line: s.pts, signs: null, version: -1});
      rest.push(s);
    }
    return rest;
  }

  /** Command. One step: zone and banner, signs, camps filling up again, wild spawning. */
  update(dt) {
    const g = this.g;
    if (g.loading || g.backdrop) return;
    this.clock += dt;
    this.bannerT = Math.max(0, this.bannerT - dt);
    if ((this.zoneT -= dt) <= 0) { this.zoneT = ZONE_EVERY; this.watchZone(); }
    if ((this.signT -= dt) <= 0) { this.signT = SIGN_EVERY; this.placeSigns(); }
    if ((this.reoccupyT -= dt) <= 0) { this.reoccupyT = REOCCUPY_EVERY; this.reoccupy(); }
    if ((this.spawnT -= dt) <= 0) {
      this.spawnT = SPAWN_EVERY;
      const ctx = g.mobs.ctx;
      if (ctx?.spawning) spawnTry(g.mobs, ctx, HABITATS, BESTIARY, this.sites.values());
    }
  }

  /** Command. Adds a small fixed area (places.js) unless one with that id exists; inside it the zone is the place. */
  addPlace(place) { if (!this.places.has(place.id)) this.places.set(place.id, place); }

  /**
   * Command. Looks up the player's zone (the one the region pill and the spawning rules read) and asks the announcer (announce.js) whether the
   * banner and the bells fire now. Deep underground the zone stays the last one and the announcer waits.
   */
  watchZone() {
    const g = this.g, b = g.player.body, gen = g.world.terrain;
    // underground: well under the generated surface and out of the sky (a cove or camp pad cut into a cliff, under a leftover canopy, still sees the sky)
    const x = Math.floor(b.x), z = Math.floor(b.z);
    if (gen.regionAt && b.y < gen.surfaceY(x, z) - UNDERGROUND && g.world.getLight(x, Math.floor(b.y) + 1, z).sky === 0) {
      this.ann = announceStep(this.ann, null, this.clock).state;
      return;
    }
    const zone = zoneAt(gen, this.sites.values(), b.x, b.z, [...this.places.values()], true);
    this.zone = zone;
    // Settings "Region announcements" off: the announcer sees no zone, so nothing is shown or rung, and switching it on again announces the zone you stand in after the dwell.
    const {state, announce} = announceStep(this.ann, g.settings.regionAnnouncements ? zone : null, this.clock);
    this.ann = state;
    if (!announce) return;
    this.shown = announce.zone;
    this.bannerT = BANNER_SECONDS;
    const sound = announce.bells === TWO_BELLS ? (announce.down ? "bst_zone_down" : "bst_zone_up") : "bst_zone_bell";
    g.sound(sound, undefined, undefined, undefined, {volume: BELL_VOLUME});
  }

  /** Query. The signs within SIGN_RANGE of a point: road crossings (worked out once per road and site set) and site gates. */
  signsNear(x, z) {
    const gen = this.g.world.terrain, sites = [...this.sites.values()];
    if (!allows(worldIdOf(gen), "banner:danger_zone") || !gen.regionAt) return [];
    const out = gateSigns(sites, x, z, SIGN_RANGE);
    for (const road of this.roads.values()) {
      if (!road.line.some(([px, pz]) => Math.abs(px - x) < SIGN_RANGE * 2 && Math.abs(pz - z) < SIGN_RANGE * 2)) continue;
      if (road.version !== this.version) { road.signs = roadSigns(gen, sites, road.line); road.version = this.version; }
      out.push(...road.signs);
    }
    return out.filter(s => Math.hypot(s.x - x, s.z - z) <= SIGN_RANGE);
  }

  /** Command. Adds the signs that came within range (once their ground is loaded), removes those out of range, and sets their brightness. */
  placeSigns() {
    const g = this.g, b = g.player.body, want = new Map(this.signsNear(b.x, b.z).map(s => [s.key, s]));
    for (const [key, obj] of this.signs) if (!want.has(key)) { this.group.remove(obj); this.signs.delete(key); }
    for (const [key, s] of want) {
      if (this.signs.has(key)) continue;
      const top = g.world.topY(Math.floor(s.x), Math.floor(s.z));
      if (top < 0) continue; // not loaded yet: the next check places it
      const obj = makeSign(s);
      obj.position.set(s.x, top + 1, s.z);
      this.group.add(obj); this.signs.set(key, obj);
    }
    dimSigns(SIGN_NIGHT + (1 - SIGN_NIGHT) * skyState(g.timeOfDay).day);
  }

  /**
   * Query. The HUD record: the name, rating, word and colour of the zone the banner announced while it shows, else of the zone the player
   * stands in, whether the zone card shows and how opaque it is now (0..1: it fades in, holds, fades out); null where nothing is rated.
   * @returns {{name: string, danger: number, max: number, word: string, color: string, banner: boolean, alpha: number}|null}
   */
  hud() {
    const z = this.bannerT > 0 ? this.shown : this.zone;
    const alpha = Math.max(0, Math.min(1, (BANNER_SECONDS - this.bannerT) / FADE_IN, this.bannerT / FADE_OUT));
    return z && {name: z.name, danger: z.danger, max: MAX_DANGER, word: DANGER[z.danger].word, color: DANGER[z.danger].color, banner: this.bannerT > 0, alpha};
  }

  /** Command. Takes the signs out of the scene and the hook out of the creatures (leaving the world). */
  stop() { this.g.renderer.scene.remove(this.group); this.signs.clear(); delete this.g.mobs.hooks.zoneAllows; }
}
