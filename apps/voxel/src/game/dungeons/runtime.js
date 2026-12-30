/**
 * The dungeons at run time (a part of vast/runtime.js: start, stop, update, use). Two halves:
 *  - the trap works (traps/): plates, crumbling floor and spike traps under the player's feet, icicles over their head, dart walls, boulder
 *    gates, blades, grinding walls, updraft vents, vine swings, plinths, hidden levers, sliding stones and keyhole doors. They read the blocks, not the plan, so
 *    every trap block works alone in creative mode, anywhere. Sprung traps tick; idle ones cost nothing (a few block reads under the feet, and
 *    blades and grinders only within ACTIVE_RANGE, vents only near);
 *  - the dungeon the player is in: its name and danger when they enter, its light tint and ambience, and the links the plan makes that no
 *    block can (the treasure plinth rolls the escape run's boulders, the hourglass lever pours the sand, the lever hall's levers open its gate).
 */
import {ID} from "../blocks.js";
import {KIND_NAME, SITE_REACH, RISE_SECONDS} from "./constants.js";
import {kindById, levelDanger, DANGER_WORDS} from "./kinds.js";
import {DUNGEON} from "./kind.js";
import {trapOf, triggered} from "./traps/table.js";
import {FloorTraps} from "./traps/floor.js";
import {Darts} from "./traps/darts.js";
import {Blades} from "./traps/blades.js";
import {Grinders} from "./traps/grinders.js";
import {Vents} from "./traps/vents.js";
import {Boulders} from "./traps/boulders.js";
import {VineSwing} from "./traps/vine.js";
import {Icicles} from "./traps/icicles.js";
import {Mechanisms} from "./traps/mechanisms.js";
import {Cases} from "./traps/cases.js";
import {HOURGLASS, hourglassSlots} from "./rooms/finale.js";
import {LEVERS, leverPattern} from "./rooms/anvil.js";
import {toWorld} from "./layout.js";
import {shrineStands} from "./surface.js";
import {Encounters} from "./encounters.js";
import {DelveTracker} from "./delve.js";
import {tierAt, TIER_WORDS, rareChance} from "./tier.js";
import {RARE, BOSS_RARE, pickRow} from "./loot.js";
import {isTargetable} from "../targeting.js";

/** Seconds between checks of which dungeon the player is in, and between ambience sounds (the base plus up to AMBIENCE_SPREAD more). */
const SITE_PERIOD = 0.5, AMBIENCE_EVERY = 7, AMBIENCE_SPREAD = 6;
/** How fast the light tint fades in and out (share per second), and the ambience's volume. */
const MOOD_RATE = 0.8, AMBIENCE_VOLUME = 0.5;
/** The player counts as inside a dungeon this far under the entrance ground (the shrine and its steps are outside). */
const INSIDE_DEPTH = 4;
/** Sand pouring from a ceiling slot: colour, count, speed, size, life, lift (game.particles.burst). */
const SAND_FALL = [[0.86, 0.76, 0.5], 10, 0.5, 0.09, 1.2, -2];

export class DungeonRuntime {
  /** @param {object} vast - the Vast runtime (vast/runtime.js) */
  constructor(vast) { this.v = vast; this.g = vast.g; this.works = null; this.enc = new Encounters(this.g); this.delve = new DelveTracker(this.g); }

  /** Command. A world starts: the trap works, and the column scans that find blade pivots, grinders and relic cases. */
  start(spec) {
    this.stop();
    const g = this.g, world = g.world, trigger = (x, y, z) => this.trigger(x, y, z);
    this.requests = (spec.extras ?? []).filter(r => r.kind === KIND_NAME);
    this.forcedSites = null;
    this.works = {floor: new FloorTraps(g, trigger), darts: new Darts(g), blades: new Blades(g), grinders: new Grinders(g), vents: new Vents(g), boulders: new Boulders(g), vine: new VineSwing(g), icicles: new Icicles(g), cases: new Cases(g), mech: new Mechanisms(g, trigger, (x, y, z) => this.plinthTripped(x, y, z))};
    const works = this.works, placed = [works.blades, works.grinders, works.vents, works.cases], mine = () => this.g.world === world && this.works === works;
    world.on("ready", col => { if (mine()) for (const r of placed) r.scanColumn(col, 0, col.top); });
    world.on("deep", (col, y0, y1) => { if (mine()) for (const r of placed) r.scanColumn(col, y0, y1 - 1); });
    world.on("unload", col => { if (mine()) for (const r of placed) r.dropColumn(col); });
    world.on("block", (x, y, z, oldId, newId) => {
      if (!mine()) return;
      const k = `${x},${y},${z}`;
      for (const r of placed) {
        if (r.has(oldId)) r.remove(k, !r.has(newId)); // broken unless it became another block of the same sort
        if (r.has(newId)) r.add(x, y, z, newId);
      }
    });
    this.enc.reset(); this.delve.reset();
    this.g.mobs.onBossDown = m => this.bossDown(m);
    this.pours = []; // hourglass rooms filling with sand: {site, room, layer, t}
    this.site = null; this.siteIn = 0; this.mood = 0; this.ambIn = AMBIENCE_EVERY; this.greeted = new Set();
    const u = g.renderer.uniforms;
    this.baseTorch = u.uTorch.value.clone();
  }

  /** Command. The world stops: every sprung trap and moving thing goes, the light tint comes off. */
  stop() {
    if (!this.works) return;
    const w = this.works;
    w.floor.clear(); w.icicles.clear(); w.boulders.clear(); w.blades.clear(); w.grinders.clear(); w.vents.clear(); w.vine.clear(); w.mech.clear(); w.cases.clear(); w.darts.dispose();
    this.works = null;
    this.delve.reset();
    this.setMood(0);
  }

  /** Command. One frame (home world only: vast/runtime.js skips the Ages). */
  update(dt) {
    const g = this.g, w = this.works;
    if (!w || g.loading) return;
    const p = g.player, b = p.body, alive = !p.dead && p.mode !== "spectator" && !p.flying, standing = alive && b.onGround;
    w.vine.update(dt);
    w.floor.update(dt, standing ? b : null);
    w.icicles.update(dt, alive && isTargetable(p) ? b : null); // a dozen block reads over the head: cheap enough to run everywhere; a creative player is not a target, so no icicle falls on them
    w.vents.update(dt, alive ? b : null);
    if (w.darts.busy) w.darts.update(dt);
    if (w.boulders.busy) w.boulders.update(dt);
    w.blades.update(dt, true);
    w.grinders.update(dt);
    w.cases.update(dt);
    if (w.mech.busy) w.mech.update(dt);
    if (this.pours.length) this.runPours(dt);
    this.delve.tick(dt);
    if ((this.siteIn -= dt) <= 0) { this.siteIn = SITE_PERIOD; this.findSite(); }
    this.runMood(dt);
  }

  /** Query (reads the world). The built dungeon sites whose box (grown by SITE_REACH) holds a point: natural ones and the world's requests. */
  sitesNear(x, z) {
    const gen = this.g.world.terrain, out = [];
    const natural = gen.vast?.siteAt(KIND_NAME, x, z);
    if (natural) out.push(natural);
    this.forcedSites ??= this.requests.map(r => DUNGEON.forced(gen, r)).filter(Boolean);
    for (const s of this.forcedSites) if (x >= s.box[0] - SITE_REACH && x <= s.box[2] + SITE_REACH && z >= s.box[1] - SITE_REACH && z <= s.box[3] + SITE_REACH) out.push(s);
    return out.filter(s => shrineStands(this.g.world, s)); // a site whose shrine would stand on a town is not built (plan.js clearOfStructures)
  }

  /**
   * Command. Finds the dungeon the player is inside (under its entrance ground, inside its box), greets them on the way in, tells the HUD tracker
   * and registers the creatures of the rooms near them (encounters.js).
   */
  findSite() {
    const b = this.g.player.body, x = Math.floor(b.x), z = Math.floor(b.z);
    this.site = this.sitesNear(x, z).find(s => x >= s.box[0] && x <= s.box[2] && z >= s.box[1] && z <= s.box[3] && b.y < s.yg - INSIDE_DEPTH && b.y > s.box[4]) ?? null;
    const room = this.site ? this.roomAt(this.site, x, Math.floor(b.y), z) : null, delve = this.delve.delveLevel();
    this.delve.update(this.site, room, delve);
    if (!this.site) return;
    this.enc.update(this.site, delve);
    const kind = kindById(this.site.kind), key = `${this.site.x},${this.site.z}:${room?.level ?? 0}`;
    if (room && !this.greeted.has(key)) {
      this.greeted.add(key);
      const danger = levelDanger(kind, room.level), tier = TIER_WORDS[tierAt(this.site.x, this.site.z)];
      const rating = `${DANGER_WORDS[danger]}, ${danger} of ${DANGER_WORDS.length - 1}`;
      this.g.say(room.level === 0 ? `${kind.name}, ${tier}${delve ? `, delve ${delve}` : ""}. Danger: ${rating}.` : `${kind.name}, level ${room.level + 1}. Danger: ${rating}.`);
    }
  }

  /** Command. A boss died on this machine: say so, and maybe it leaves a rare piece (more likely in a far dungeon and at a high delve level). */
  bossDown(m) {
    const g = this.g, b = m.body;
    g.say(`${m.def.name} is defeated. The vault is open.`);
    if (Math.random() >= rareChance(m.tier ?? 1, m.delve ?? 0)) return;
    const [key, lo, hi] = pickRow(BOSS_RARE[m.kind] ?? RARE, Math.random()); // the boss's own piece (loot.js BOSS_RARE), else the shared relic list
    g.mobs.hooks.drop(key, lo + Math.floor(Math.random() * (hi - lo + 1)), b.x, b.y + 0.4, b.z);
  }

  /** Query. The room of a site holding a cell (its walls included), or null. */
  roomAt(site, x, y, z) {
    return site.layout.rooms.find(r => x >= r.x0 - 1 && x <= r.x1 + 1 && z >= r.z0 - 1 && z <= r.z1 + 1 && y >= r.y - 1 && y <= r.y + r.h + 1) ?? null;
  }

  /** Command. Fades the kind's light tint in while the player is inside a dungeon, out when they leave; plays its ambience now and then. */
  runMood(dt) {
    const want = this.site ? 1 : 0;
    if (this.mood !== want) this.setMood(want > this.mood ? Math.min(1, this.mood + MOOD_RATE * dt) : Math.max(0, this.mood - MOOD_RATE * dt));
    if (!this.site || (this.ambIn -= dt) > 0) return;
    this.ambIn = AMBIENCE_EVERY + Math.random() * AMBIENCE_SPREAD;
    const b = this.g.player.body;
    this.g.sound(kindById(this.site.kind).ambience, b.x, b.y + 1, b.z, {volume: AMBIENCE_VOLUME});
  }

  /** Command. Sets how much of the dungeon's tint the block light and the held light have (0 none: the lamps' own colours). */
  setMood(m) {
    this.mood = m;
    if (!this.baseTorch) return;
    const u = this.g.renderer.uniforms, kind = this.site ? kindById(this.site.kind) : this.lastKind;
    if (this.site) this.lastKind = kind;
    if (!kind) return;
    u.uTorch.value.copy(this.baseTorch).lerp({x: kind.tint[0], y: kind.tint[1], z: kind.tint[2]}, m);
    u.uBlockTint.value.set(kind.tint[0], kind.tint[1], kind.tint[2], m);
  }

  /** Command. A trigger at a cell (a plate, a lever, a plinth): every trap it sets off fires, and the plan's links of its room. */
  trigger(x, y, z) {
    const w = this.works;
    for (const site of this.sitesNear(x, z)) {
      const room = this.roomAt(site, x, y, z);
      if (room?.template === "hourglass" && !this.pours.some(p => p.room === room)) this.pours.push({site, room, layer: 1, t: 0});
      if (room?.template === "levers") this.checkLevers(room);
    }
    for (const [cx, cy, cz, t] of triggered(this.g.world, x, y, z)) {
      if (t.type === "dart") w.darts.fire(cx, cy, cz, t.facing);
      else if (t.type === "boulder") w.boulders.roll(cx, cy, cz, t.facing, kindById(t.kind).short);
      else if (t.type === "slide") w.mech.slide(cx, cy, cz);
    }
  }

  /**
   * Command. Hourglass rooms fill: every RISE_SECONDS the next row of the hall in front of the inner wall turns to sand (not the cells the
   * player stands in), up to the top of the wall. The sand is a saved edit, so a filled hall stays filled.
   */
  runPours(dt) {
    const g = this.g, b = g.player.body;
    this.pours = this.pours.filter(p => {
      if ((p.t -= dt) > 0) return true;
      p.t = RISE_SECONDS;
      const r = p.room, y = r.y + p.layer, wb = r.L - HOURGLASS.wallBack;
      for (let bb = 0; bb < wb; bb++) for (let a = 0; a < r.A; a++) {
        const [x, z] = toWorld(r, a, bb);
        const mine = x + 1 > b.x - b.w / 2 && x < b.x + b.w / 2 && z + 1 > b.z - b.w / 2 && z < b.z + b.w / 2 && y + 1 > b.y && y < b.y + b.h;
        if (!mine && g.world.getBlock(x, y, z) === 0) g.world.setBlock(x, y, z, ID.sand);
      }
      for (const [a, bb] of hourglassSlots(r.A, wb)) { const [x, z] = toWorld(r, a, bb); g.particles.burst([x + 0.5, r.y + r.h, z + 0.5], ...SAND_FALL); }
      const [sx, sz] = toWorld(r, Math.floor(r.A / 2), Math.floor(wb / 2));
      g.sound("dg_sand", sx + 0.5, y, sz + 0.5);
      return ++p.layer <= HOURGLASS.top;
    });
  }

  /** Command. The lever hall's link: when its four levers match the lamps (rooms/anvil.js leverPattern), the gate before its front door sinks. */
  checkLevers(room) {
    const w = this.g.world, want = leverPattern(room.seed);
    const pulled = LEVERS.rows.map(b => { const [x, z] = toWorld(room, -1, b); return trapOf(w.getBlock(x, room.y + LEVERS.dy, z))?.down === true; });
    if (pulled.some((p, i) => p !== want[i])) return;
    for (let a = 0; a < room.A; a++) {
      const [x, z] = toWorld(room, a, room.L - 1);
      if (trapOf(w.getBlock(x, room.y + 1, z))?.type !== "slide") continue;
      this.works.mech.slide(x, room.y + 1, z);
      this.g.say("Somewhere ahead, stone grinds open.");
      return;
    }
  }

  /** Command. The plan's link of a tripped plinth: a treasure chamber's plinth rolls every boulder gate in the walls of its level's escape run. */
  plinthTripped(x, y, z) {
    const world = this.g.world;
    for (const site of this.sitesNear(x, z)) {
      const room = this.roomAt(site, x, y, z);
      if (room?.role !== "treasure") continue;
      const run = site.layout.rooms.find(r => r.role === "escape" && r.level === room.level);
      if (!run) continue;
      for (let cy = run.y; cy <= run.y + run.h + 1; cy++) for (let cz = run.z0 - 1; cz <= run.z1 + 1; cz++) for (let cx = run.x0 - 1; cx <= run.x1 + 1; cx++) {
        const t = trapOf(world.getBlock(cx, cy, cz));
        if (t?.type === "boulder") this.works.boulders.roll(cx, cy, cz, t.facing, kindById(t.kind).short);
      }
    }
  }

  /** Command. Right click on a block: catch a vine, or use a plinth, lever or keyhole door. True when handled. */
  use(t, held) {
    if (!this.works || !t) return false;
    if (t.id === ID.dg_vine || t.id === ID.dg_vine_anchor) return this.works.vine.grab(t.x, t.id === ID.dg_vine ? t.y : t.y - 1, t.z);
    return this.works.cases.use(t, held) || this.works.mech.use(t, held);
  }
}

