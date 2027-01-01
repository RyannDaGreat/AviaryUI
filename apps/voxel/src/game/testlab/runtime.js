/**
 * The test facility at run time (`game.testlab`). It finds the annexes near the player (natural ones by grid cell, forced ones from the world
 * settings), keeps a Site for each, and owns what is shared: the Portal Gun's rules here, the carried cube, SADOS and the rooms that set SADOS talking.
 * interact.js calls `attack`, `use`; game.js calls `start`, `stop`, `update`.
 */
import {ID} from "../blocks.js";
import {ITEM} from "../items.js";
import {forcedPlan} from "../structures/kinds.js";
import {Site} from "./site.js";
import {labCue} from "./cues.js";
import {LabJuice} from "./juice.js";
import {Overseer} from "./overseer.js";
import {CHAMBER_LINES, GENERAL_LINES} from "./lines.js";
import {inBox} from "./geometry.js";
import {CHATTER_MODES, DEFAULT_CHATTER, isBusy} from "../chatter.js";
import {cardLead} from "../structures/cards.js";
import {KIND, GUN_KEY, SITE_REACH, RUIN_RADIUS, DEEP_TIER} from "./constants.js";

/** Seconds between two searches for annexes near the player. */
const SEARCH_PERIOD = 1;
/** Seconds in the hall before SADOS explains the case. */
const HALL_DELAY = 4;
/** Seconds inside the structure but in no room before SADOS says so, and the least time between two such remarks. */
const DIG_DELAY = 3, DIG_COOLDOWN = 40;
/** A body falling faster than this (blocks per second) just under a weed mat has gone through it (runtime `drop`). */
const DROP_SPEED = 4;
/**
 * Pure function. The test of a wall block id a Portal Gun opens a portal on under the facility: white panels and white floor plates only.
 *
 * @returns {(id: number) => boolean}
 *
 * @example GATE_PANELS()(ID.lab_panel_white) // true
 * @example GATE_PANELS()(ID.lab_panel_dark) // false
 */
const GATE_PANELS = () => id => id === ID.lab_panel_white || id === ID.lab_floor_white;

export class TestLab {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.sites = new Map();
    this.planMemo = new Map();
    this.extras = [];
    this.overseer = new Overseer(game);
    this.carrying = null;
    this.search = 0;
    this.room = null; this.roomSince = 0; this.told = new Set();
    this.inChamber = null; this.digFor = 0; this.digRest = 0;
    this.present = false;
    this.onSolved = null;
    this.hurtAt = -Infinity; // playTime of the last hit taken: a visitor who was just hit is fighting (chatter.js)
    /** The effect meshes (`juice`), made on first use. */
    this.juiceMade = null;
  }

  /** Query. Seconds in a chamber without it being solved before SADOS nudges: the "Robot chatter" setting decides (chatter.js). */
  get idleSeconds() { return (CHATTER_MODES[this.g.settings.robotChatter ?? DEFAULT_CHATTER] ?? CHATTER_MODES[DEFAULT_CHATTER]).stuckSeconds; }

  /** Query. The visitor is fighting, falling or running, so an ordinary remark would only be noise. */
  busy() {
    const b = this.g.player.body;
    return isBusy({sinceHurt: this.g.playTime - this.hurtAt, vy: b.vy, vx: b.vx, vz: b.vz});
  }

  /** Query. The meshes of the devices' effects (juice.js), made on first use: nothing is added to the scene until a device needs it. */
  get juice() { return this.juiceMade ??= new LabJuice(this.g.renderer.scene); }

  /** Query. The flag set that is saved with the world (the vignettes keep it). */
  get flags() { return this.g.vignettes.flags; }

  /** Command. A world starts: remembers the forced annexes of its settings. */
  start(spec) {
    this.stop();
    if (!this.hushOnDeath) { this.hushOnDeath = true; this.g.on("die", () => this.overseer.silence()); this.g.on("hurt", () => { this.hurtAt = this.g.playTime; }); } // offline the death screen pauses the world, so `update` would not get to; hooked here, as game.js makes its listeners after the TestLab
    this.extras = (spec?.extras ?? []).filter(e => e.kind === KIND);
  }

  /** Command. The world ends. */
  stop() {
    for (const s of this.sites.values()) s.dispose();
    this.sites.clear(); this.planMemo.clear();
    this.juiceMade?.clear();
    this.carrying = null; this.room = null; this.told.clear();
    this.inChamber = null; this.digFor = 0; this.digRest = 0; this.present = false;
    this.overseer.reset();
  }

  /** Command. SADOS says one line of a list; each list is told at most through once per quiet spell. */
  say(id, lines, force = false) { this.overseer.say(id, lines, force); }

  /** Command. Q: sets a carried cube down (the Portal Gun keeps both buttons for portals). Returns whether there was one, so the key does not also drop the held item. */
  dropCube() { const had = !!this.carrying; this.dropCarried(); return had; }

  /** Command. The carried cube is set down. */
  dropCarried() {
    if (!this.carrying) return;
    this.carrying.drop(); this.carrying = null;
  }

  /**
   * Command (sends a question to the planner worker for cells it does not know). The natural annex cards near a point, asked a card's time ahead of the reach (findSites starts only the
   * annexes within the reach, so no annex starts late on ground the player already sees). Also called while the world loads (game.js), so the cards of the spawn area are there when the loading screen ends.
   *
   * @param {number} x @param {number} z - world blocks
   * @returns {object[]} the cards that hold an annex; empty until the worker has answered
   */
  askCards(x, z) {
    const ask = SITE_REACH + cardLead(this.g.world.topSpeed ?? 0);
    return this.g.world.scout.plans(KIND, [x - ask, z - ask, x + ask, z + ask]) ?? [];
  }

  /**
   * Query. Plans near a point: natural ones from the grid cells and forced ones from the settings. A natural annex comes as a plan card (structures/cards.js: the
   * plan without its `draw` functions; a Site reads only `lab` and `rect`), planned by the planner worker: a cold cell takes up to seconds, and on the page's thread
   * that was a freeze right after a world loaded. Until the worker has answered only the forced annexes are found and the next search (one second later) asks again.
   */
  plansNear(x, z) {
    const gen = this.g.world.terrain, out = [...TestLab.prototype.askCards.call(this, x, z)]; // (called on `this` by prototype: tests/lab_plans_scout.mjs runs plansNear on a stand-in)
    for (const req of this.extras) {
      const key = JSON.stringify(req);
      if (!this.planMemo.has(key)) this.planMemo.set(key, forcedPlan(gen, req));
      out.push(this.planMemo.get(key));
    }
    return out;
  }

  /** Command. Starts a Site for every annex in reach and drops the ones far away. */
  findSites() {
    const b = this.g.player.body;
    for (const plan of this.plansNear(b.x, b.z)) {
      const key = `${plan.lab.ox},${plan.lab.oz}`;
      if (this.sites.has(key)) continue;
      const [x0, z0, x1, z1] = plan.rect;
      if (b.x < x0 - SITE_REACH || b.x > x1 + SITE_REACH || b.z < z0 - SITE_REACH || b.z > z1 + SITE_REACH) continue;
      this.sites.set(key, new Site(this.g, plan, this));
    }
    for (const [key, site] of this.sites) {
      const [x0, z0, x1, z1] = site.plan.rect, far = 2 * SITE_REACH;
      if (b.x < x0 - far || b.x > x1 + far || b.z < z0 - far || b.z > z1 + far) { site.dispose(); this.sites.delete(key); }
    }
  }

  /** Command. One frame (after the portals moved the player). */
  update(dt) {
    this.search -= dt;
    if (this.search <= 0) { this.search = SEARCH_PERIOD; this.findSites(); }
    for (const site of this.sites.values()) site.update(dt);
    this.juiceMade?.update(dt);
    if (this.carrying) this.carrying.carry();
    const p = this.g.player;
    this.present = !p.dead && this.zoneOfPlayer() !== null;
    this.rooms(dt);
    this.overseer.update(dt, this.present, this.busy());
    this.drop();
  }

  /** Command. The weed mat of a rainforest entrance gives way under the player: the rustle and the wind of the fall, once per drop. */
  drop() {
    const b = this.g.player.body;
    if (b.onGround || b.vy > -DROP_SPEED) { if (b.onGround) this.dropping = false; return; }
    if (this.dropping) return;
    for (const site of this.sites.values()) {
      const t = site.lab.trap;
      if (t && b.x >= t.x0 && b.x < t.x1 + 1 && b.z >= t.z0 && b.z < t.z1 + 1 && b.y < t.y && b.y > t.y - DROP_SPEED) { this.dropping = true; this.g.sound("lab_drop", b.x, b.y, b.z); }
    }
  }

  /**
   * Query. The facility zone (geometry.js facilityZones: a room with its hull, a lift shaft, the entrance) that holds the player, or null.
   * SADOS only talks while this is not null; it is a few dozen box tests per site, so it runs every frame.
   */
  zoneOfPlayer() { return this.zonesOfPlayer(true)[0] ?? null; }

  /** Query. The facility zones that hold the player (all of them, or only the first one found when `first`). */
  zonesOfPlayer(first = false) {
    const b = this.g.player.body, at = [b.x, b.y, b.z], out = [];
    for (const site of this.sites.values()) for (const zone of site.lab.zones) if (inBox(zone, at)) { out.push(zone); if (first) return out; }
    return out;
  }

  /** Query. The room of any site that holds the player, as {site, room}, or null. */
  roomOfPlayer() {
    const b = this.g.player.body;
    for (const site of this.sites.values()) {
      const room = site.lab.rooms.find(r => b.x >= r.x0 && b.x < r.x1 + 1 && b.z >= r.z0 && b.z < r.z1 + 1 && b.y >= r.y0 - 0.5 && b.y < r.y1 + 1);
      if (room) return {site, room};
    }
    return null;
  }

  /** Command. SADOS follows the visitor from room to room: first steps into a chamber, rest rooms, the hall, the staff corridor, the end room, and a nudge when a chamber takes long. */
  rooms(dt) {
    const hit = this.roomOfPlayer(), b = this.g.player.body;
    const id = hit ? `${hit.site.key}:${hit.room.kind}:${hit.room.n ?? hit.room.tier}:${hit.room.x0}` : null;
    if (id !== this.room) { this.room = id; this.roomSince = 0; if (hit) this.enterRoom(hit); }
    else if (hit) {
      this.roomSince += dt;
      const {room, site} = hit;
      if (room.kind === "hall" && this.roomSince > HALL_DELAY && !this.flags.has("lab:gun-told") && this.g.inventory.count(GUN_KEY) === 0) { this.flags.add("lab:gun-told"); this.say("hall", GENERAL_LINES.hall); }
      if (room.kind === "chamber" && this.roomSince > this.idleSeconds && !site.solved(site.lab.chambers[room.n - 1])) { this.roomSince = 0; this.say(`c${room.n}:idle`, CHAMBER_LINES[room.n].idle); }
    }
    this.wandering(hit, b, dt);
    if (!hit) for (const site of this.sites.values()) {
      const {ox, oz, L} = site.lab;
      if (!this.told.has(`${site.key}:arrive`) && Math.hypot(b.x - ox, b.z - oz) < RUIN_RADIUS && b.y > L - 2) { this.told.add(`${site.key}:arrive`); this.say("arrive", site.lab.entrance === "cornfield" ? GENERAL_LINES.door : GENERAL_LINES.arrive); }
    }
  }

  /**
   * Command. SADOS notices a visitor off the path: back in the rooms behind a chamber that is not solved ("wander" lines of that chamber), and
   * inside the hull of a room but in no room (digging through walls). Leaving is remarked on by the entrance lift (site.js), while still inside.
   */
  wandering(hit, b, dt) {
    this.digRest = Math.max(0, this.digRest - dt);
    if (hit?.room.kind === "chamber") this.inChamber = {site: hit.site, n: hit.room.n};
    else if (hit && this.inChamber && hit.room.kind !== "corridor" && hit.room.kind !== "office") {
      const {site, n} = this.inChamber;
      this.inChamber = null;
      if (!site.solved(site.lab.chambers[n - 1])) this.say(`c${n}:wander`, CHAMBER_LINES[n].wander);
    }
    const zones = hit || b.ride ? [] : this.zonesOfPlayer(), inWall = zones.length > 0 && zones.every(z => z.kind === "room"); // a lift shaft or the entrance is no wall
    this.digFor = inWall ? this.digFor + dt : 0;
    if (this.digFor > DIG_DELAY && this.digRest <= 0) { this.digRest = DIG_COOLDOWN; this.digFor = 0; this.say("dig", GENERAL_LINES.dig); }
  }

  /** Command. The visitor steps into a room: SADOS has a word, once per room and world run. */
  enterRoom({site, room}) {
    const key = `${site.key}:${room.kind}:${room.n ?? room.tier}:${room.x0}`;
    if (this.told.has(key)) return;
    this.told.add(key);
    if (room.kind === "chamber") this.say(`c${room.n}:enter`, CHAMBER_LINES[room.n].enter);
    else if (room.kind === "intake") this.say("trap", GENERAL_LINES.trap, true); // landed in the pool under the rainforest drop
    else if (room.kind === "rest") this.say("rest", GENERAL_LINES.rest);
    else if (room.kind === "corridor" || room.kind === "office") this.say("office", GENERAL_LINES.office);
    else if (room.kind === "end") { this.say("finale", GENERAL_LINES.finale); this.g.music.stinger("victory"); this.flags.add(`lab:finished:${site.key}`); }
    else if (room.kind === "lift" && room.tier === DEEP_TIER && !this.told.has(`${site.key}:old`)) { this.told.add(`${site.key}:old`); this.say("old", GENERAL_LINES.old); } // the first step off the Deep Lift into the Old Annex
  }

  /* ------------------------------------------------------------------ the Portal Gun's rules here, and cubes */

  /**
   * Command. Left button. Returns true when a carried cube took the click (it is set down; with the Portal Gun in hand the click
   * fires instead, portalgun/gun.js).
   *
   * @param {object|null} held - the held item stack
   * @returns {boolean}
   */
  attack(held) {
    if (!this.carrying || held?.key === GUN_KEY) return false;
    if (this.g.input.wasPressed("attack")) this.dropCarried();
    return true;
  }

  /**
   * Command. Right button. Returns true when the click was for the facility: the case, or grabbing or setting down a cube (with the
   * Portal Gun in hand a carried cube stays carried and the gun fires; Q sets it down).
   *
   * @param {object|null} target - the aimed block hit
   * @param {object|null} held - the held item stack
   * @returns {boolean}
   */
  use(target, held) {
    const g = this.g, p = g.player;
    if (target && target.id === ID.lab_case) return this.takeGun();
    if (!this.carrying) {
      for (const site of this.sites.values()) {
        const cube = site.aimedCube(p.eye, p.dir, target ? target.t : Infinity);
        if (cube) { cube.grab(); this.carrying = cube; labCue(g, "cube_grab", cube.centre); return true; }
      }
    } else if (held?.key !== GUN_KEY) { this.dropCarried(); return true; }
    return false;
  }

  /**
   * Query. The test of the wall a Portal Gun shot meets at a cell: under a facility (inside its footprint, below the ruin) portals open
   * on white panels only; elsewhere null, any solid wall takes one (portalgun/gun.js).
   * @param {number} x @param {number} y @param {number} z - the cell hit
   * @returns {((id: number) => boolean)|null}
   */
  gateRule(x, y, z) {
    for (const site of this.sites.values()) {
      const [x0, z0, x1, z1] = site.plan.rect;
      if (x >= x0 && x < x1 && z >= z0 && z < z1 && y < site.lab.L - 1) return GATE_PANELS();
    }
    return null;
  }

  /** Command. A shot under the facility met a wall that takes no portal: SADOS says so when it was not a white panel at all. */
  refused(id) { if (id !== ID.lab_panel_white) this.say("refuse", GENERAL_LINES.refuse); }

  /** Command. The case hands over the Portal Gun (one at a time). */
  takeGun() {
    const g = this.g;
    if (g.inventory.count(GUN_KEY) > 0) { g.say("You already carry the Portal Gun"); return true; }
    g.inventory.add(ITEM[GUN_KEY], 1);
    g.say("Portal Gun taken");
    if (!this.flags.has("lab:gun-taken")) { this.flags.add("lab:gun-taken"); this.say("taken", GENERAL_LINES.taken, true); }
    return true;
  }

  /* ------------------------------------------------------------------ for narration and tests */

  /** Query. The text of the staff note in a cell, or null. */
  noteAt(x, y, z) {
    for (const site of this.sites.values()) { const n = site.lab.notes.find(m => m.x === x && m.y === y && m.z === z); if (n) return n.text; }
    return null;
  }

  /** Query. A plain summary for tests: sites, solved chambers, pressed buttons, lit lamps, cubes, bridge cell counts. */
  status() {
    return [...this.sites.values()].map(s => ({
      key: s.key, solved: s.lab.chambers.map(c => s.solved(c)), pressed: [...s.pressed], lit: [...s.lit],
      cubes: s.cubes.map(c => ({chamber: c.spec.chamber, pos: [...c.pos], carried: c.carried, resting: c.resting})),
      bridge: s.bridges.emitters.map(e => ({id: e.id, cells: e.cells.size})), lifts: s.lifts.map(l => ({name: l.spec.name, at: l.at, moving: l.moving, y: l.pos[1]})),
    }));
  }
}
