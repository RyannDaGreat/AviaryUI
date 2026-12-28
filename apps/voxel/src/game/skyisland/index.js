/**
 * Tethered sky islands: floating islands held down by huge chains. A site is a pure function of the world seed (layout.js); when the player comes
 * close, the island is built as an assembly (island.js), sways on a spring (sway.js) and is tied to the ground by chains (chains.js).
 * The anchors are real blocks, stamped into the ground when a chunk generates; breaking one, or mining a chain link, snaps that chain.
 * With every chain cut the island floats free, rises and drifts away. Everything about an island that changed (cut chains, free flight, player
 * edits) is saved; the rest is regenerated from the seed.
 *
 * It is a "system" of the assembly manager (assembly/manager.js): `update`, `draw`, `raycast`, `toJSON`, `fromJSON`, `dispose`.
 */
import {Assembly} from "../assembly/assembly.js";
import {ID} from "../blocks.js";
import {siteOfCell, cellOf, cellKey, ANCHOR_RISE} from "./layout.js";
import {buildIsland} from "./island.js";
import {TetherSet, GIANT_SCALE} from "./chains.js";
import {superSitesNear, SUPER_ANCHOR_REACH, SUPER_RADIUS_MAX} from "./super/site.js";
import {buildSuperIsland} from "./super/build.js";
import {ERA_SUPER, atLeast} from "../world/era.js";
import {allows, worldIdOf} from "../universe/profiles.js";
import {SwayController} from "./sway.js";
import {sailArea} from "../assembly/sail.js";
import {windAloft} from "../assembly/balloon.js";
import {parseAgeSeed} from "../ages/catalog.js";

/** The player's horizontal distance (blocks) to an island at which it is built, and at which it is put away again (the gap keeps it from flickering at the edge). */
const ACTIVATE_DISTANCE = 260, DEACTIVATE_DISTANCE = 340;
/** A super island is activated and put away at its rim, not its middle: these distances are added to its radius. */
/** Seconds between looks at which islands should be built or put away. */
const SCAN_PERIOD = 0.7;
/** Anchors lie at most this far (blocks) from the island's middle: columns generating within it look at the neighbouring cells for anchors. */
const ANCHOR_REACH = 200;
/** An island is a big shadow caster that moves slowly: its shadow map refreshes this often (seconds). */
const SHADOW_PERIOD = 1.6;
/** A chain's rest link is this far above the anchor block's top face (half a link's thickness). */
const LINK_REST = 0.18;
/** Townsfolk: they are made when the player is this close (blocks) to the island's middle, and checked this often (seconds). */
const NPC_RANGE = 70, NPC_PERIOD = 2;
/** Townsfolk and animals of a super island: made when the player is this close (blocks) to their own spot, put away when this much farther (they are many, and spread over 200 blocks). */
const SUPER_NPC_RANGE = 80, SUPER_NPC_LEAVE = 120;
/** Drips of water under the island: seconds between drips per second of island size, how far (blocks) from the player they are made, and their look. */
const DRIP_PERIOD = 0.12, DRIP_RANGE = 110, DRIP_RGB = [0.55, 0.75, 1], DRIP_SIZE = 0.11, DRIP_LIFE = 3.2, DRIP_GRAVITY = 14;
/** Chips thrown where a chain snaps (count, speed) and the colour (iron). */
const SNAP_CHIPS = 18, SNAP_SPEED = 4, IRON_RGB = [0.5, 0.52, 0.58];
/** Half side (blocks) of the stone foot under the anchor of a giant chain. */
const FOOT_HALF = 3;
/** Name shown for an island in messages. */
const NAME = "Sky Island";

let nextTetherId = 9000;

class Island {
  /**
   * @param {SkyIslands} system
   * @param {object} site - from layout.js
   * @param {object} state - the saved state of the site: {broken: boolean[], cuts: {chain: link}|undefined, free: null|{x, y, z, vy}, edits: Array, ctl: object|undefined}
   */
  constructor(system, site, state) {
    const g = system.g;
    this.system = system; this.site = site; this.state = state;
    this.id = nextTetherId++;
    this.total = site.chains.length;
    // every chain cut while the island was not built (its anchors were broken): it is free from its rest pose
    this.free = state.free ? {...state.free} : site.chains.every((c, i) => state.broken[i]) ? {x: site.pos[0], y: site.pos[1], z: site.pos[2], vy: 0} : null;
    this.rest = site.pos;
    const built = site.super ? buildSuperIsland(site) : buildIsland(site);
    this.drips = built.drips;
    const start = this.free ? [this.free.x, this.free.y, this.free.z] : site.pos;
    this.asm = new Assembly({grid: built.grid, pos: start, kind: "skyisland", name: NAME});
    const asm = this.asm;
    asm.owner = this; asm.regen = {name: "skyisland", key: site.key}; asm.shadowPeriod = SHADOW_PERIOD;
    for (const [k, id] of state.edits) { const [x, y, z] = k.split(",").map(Number); asm.setBlock(x, y, z, id); }
    const chains = site.chains.map((c, i) => ({anchor: [c.anchor.x + 0.5, c.anchor.y + 1 + (c.giant ? GIANT_SCALE : 1) * LINK_REST, c.anchor.z + 0.5], attach: built.attach[i], broken: !!state.broken[i], cut: state.cuts?.[i], scale: c.giant ? GIANT_SCALE : 1}));
    asm.netKey = `sky:${site.key}`; asm.netQuiet = true; asm.netLight = true; // the same island on every machine; shared only while a player holds its helm (net/vehicles.js)
    this.sailStale = true; asm.onEdit = () => { this.sailStale = true; }; // a block edit may add or take away cloth
    this.controller = new SwayController(this, state.ctl);
    asm.controller = this.controller;
    system.g.assemblies.add(asm);
    this.tethers = new TetherSet(g, this, chains);
    g.assemblies.movers.add(this.tethers);
    this.npcs = built.npcs.map(n => ({...n, mob: null}));
    this.npcClock = 0; this.dripClock = 0;
  }

  /** Query. Blocks of sail cloth beside a mast on the island (assembly/sail.js), counted again after an edit. */
  sailArea() {
    if (this.sailStale) {
      this.sailStale = false;
      const cells = [];
      this.asm.grid.forEach((x, y, z, id) => { if (id === ID.oak_log || id === ID.fluff_white) cells.push([x, y, z, id]); });
      this.sail = sailArea(cells, id => id === ID.oak_log, id => id === ID.fluff_white);
    }
    return this.sail;
  }

  /** Query. The wind [vx, vz] at a height (blocks per second): the weather's wind turned by the layer (assembly/balloon.js). */
  windAt(y) { return windAloft(this.system.g.weather.wind, y); }

  /** Query. Number of chains still holding. */
  heldCount() { return this.tethers.chains.filter(c => c.alive).length; }

  /** Command. A chain snapped at a link (called by the tether set): sound, chips, the saved flag and link (so its pieces hang there again when the island is built again); the island rocks (sway.js); the last chain sets it free. */
  onSnap(index, link) {
    const g = this.system.g, c = this.tethers.chains[index], mid = this.asm.toWorld(c.attach);
    this.state.broken[index] = true; (this.state.cuts ??= {})[index] = link;
    g.sound("break_metal", mid[0], mid[1], mid[2], {volume: 1});
    g.sound("break_metal", c.anchor[0], c.anchor[1], c.anchor[2], {volume: 1});
    g.particles.burst(mid, IRON_RGB, SNAP_CHIPS, SNAP_SPEED, 0.2, 1.2, 12);
    g.particles.burst(c.anchor, IRON_RGB, SNAP_CHIPS, SNAP_SPEED, 0.2, 1.2, 12);
    const held = this.heldCount();
    g.say(held ? `A chain of the ${NAME} snaps` : `The ${NAME} breaks free`);
    // free flight starts from the pose it has now: pos = free + sway offset + bob (sway.js), so neither the island nor anyone on it jumps (it used to jump by the whole sway offset)
    if (!held) this.free = {x: this.asm.pos[0] - this.controller.off[0], y: this.asm.pos[1] - this.controller.bob - this.controller.rise, z: this.asm.pos[2] - this.controller.off[1], vy: 0};
  }

  /** Command. Keeps the townsfolk standing on the island: their home follows it; the missing ones are made when the player is near. */
  updateNpcs(dt, player) {
    this.npcClock -= dt;
    const asm = this.asm, g = this.system.g;
    for (const n of this.npcs) if (n.mob && !n.mob.removed) { const w = asm.toWorld([n.x, n.y, n.z]); n.mob.home = [w[0], w[2]]; }
    if (this.npcClock > 0) return;
    this.npcClock = NPC_PERIOD;
    if (!asm.meshedOnce) return;
    const far = (n, range) => { const w = asm.toWorld([n.x, n.y, n.z]); return Math.hypot(player.body.x - w[0], player.body.z - w[2]) > range; };
    if (!this.site.super && Math.hypot(player.body.x - asm.pos[0], player.body.z - asm.pos[2]) > NPC_RANGE) return;
    for (const n of this.npcs) {
      const alive = n.mob && !n.mob.removed;
      if (this.site.super && alive && far(n, SUPER_NPC_LEAVE)) { g.mobs.remove(n.mob); n.mob = null; continue; } // a super island has a hundred: only the ones near the player stand there
      if (alive || (this.site.super && far(n, SUPER_NPC_RANGE))) continue;
      const w = asm.toWorld([n.x, n.y + 0.05, n.z]);
      n.mob = g.mobs.spawn(n.kind ?? "gnome", w[0], w[1], w[2], {home: [w[0], w[2]], shop: n.shop ?? undefined});
    }
  }

  /** Command. Water dripping from the underside, near the player. */
  drip(dt, player) {
    if (Math.hypot(player.body.x - this.asm.pos[0], player.body.z - this.asm.pos[2]) > DRIP_RANGE) return;
    this.dripClock -= dt;
    while (this.dripClock <= 0) {
      this.dripClock += DRIP_PERIOD;
      const d = this.drips[Math.floor(Math.random() * this.drips.length)];
      if (d) this.system.g.particles.add(this.asm.toWorld(d), [0, 0, 0], DRIP_RGB, DRIP_SIZE, DRIP_LIFE, DRIP_GRAVITY);
    }
  }

  /** Query. The state to save. */
  save() {
    this.state.edits = [...this.asm.edits];
    this.state.free = this.free ? {...this.free} : null;
    this.state.ctl = this.controller.toJSON();
    return this.state;
  }

  /** Command. Puts the island away: saves its state, removes the townsfolk, the chains and the assembly. */
  dispose() {
    const g = this.system.g;
    this.save();
    for (const n of this.npcs) if (n.mob && !n.mob.removed) g.mobs.remove(n.mob);
    g.assemblies.movers.delete(this.tethers);
    this.tethers.dispose();
    g.assemblies.remove(this.asm);
  }
}

export class SkyIslands {
  /**
   * @param {object} game
   * @param {object} [o]
   * @param {boolean} [o.enabled] - false: no islands (worlds that must stay as they are)
   */
  constructor(game, {enabled = true} = {}) {
    this.key = "skyislands";
    this.g = game; this.enabled = enabled && !parseAgeSeed(game.world.terrain.seed);  // the linked worlds (Ages) are their own places: no islands there
    /** Super islands (super/): only in worlds of ERA_SUPER or later whose World Profile allows them (universe/profiles.js). */
    this.superOn = this.enabled && atLeast(game.world.terrain, ERA_SUPER) && allows(worldIdOf(game.world), "structure:superisland");
    /** @type {Map<string, object|null>} site of each cell looked at (null: none) */
    this.sites = new Map();
    /** @type {Map<string, object>} saved state of each site that changed */
    this.states = new Map();
    /** @type {Map<string, Island>} */
    this.active = new Map();
    this.clock = 0;
    game.assemblies.systems.push(this);
    if (this.enabled) {
      game.world.on("gen", col => this.stampAnchors(col));
      game.world.on("block", (x, y, z, old, id) => { if (old === ID.sky_anchor && id !== old) this.anchorBroken(x, y, z); });
    }
  }

  /** Query. The site of a cell (cached), or null. */
  siteAt(ix, iz) {
    const key = cellKey(ix, iz);
    if (!this.sites.has(key)) this.sites.set(key, siteOfCell(this.g.world.terrain, ix, iz));
    return this.sites.get(key);
  }

  /** Query. Saved state of a site (made empty on first use). */
  stateOf(site) {
    if (!this.states.has(site.key)) this.states.set(site.key, {broken: site.chains.map(() => false), free: null, edits: []});
    return this.states.get(site.key);
  }

  /** Query. Every site whose anchors could lie within ANCHOR_REACH of a world point. */
  sitesNear(x, z) {
    const [x0, z0] = cellOf(x - ANCHOR_REACH, z - ANCHOR_REACH), [x1, z1] = cellOf(x + ANCHOR_REACH, z + ANCHOR_REACH), out = [];
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const s = this.siteAt(ix, iz); if (s) out.push(s); }
    if (this.superOn) out.push(...superSitesNear(this.g.world.terrain, x, z, SUPER_ANCHOR_REACH));
    return out;
  }

  /** Command. A column just generated: stamps the anchors that stand in it (a plinth, the anchor block, clear air above). */
  stampAnchors(col) {
    const x0 = col.cx * 16, z0 = col.cz * 16;
    for (const site of this.sitesNear(x0 + 8, z0 + 8)) for (const c of site.chains) {
      const a = c.anchor;
      if (c.giant) this.stampFoot(col, a);
      if (a.x >> 4 !== col.cx || a.z >> 4 !== col.cz) continue;
      const set = (x, y, z, id) => { if (x >> 4 === col.cx && z >> 4 === col.cz && y >= 0) col.set(x & 15, y, z & 15, id); };
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(a.x + dx, a.y - ANCHOR_RISE + 1, a.z + dz, ID.basalt_brick);
      for (let k = 1; k <= 3; k++) set(a.x, a.y + k, a.z, 0);
      set(a.x, a.y, a.z, ID.sky_anchor);
    }
  }

  /**
   * Command. The foot of a giant chain: a wide plinth of stone under the anchor, down to the real ground on every side, so the big chain stands on a mass of masonry rather than on a 3 block pad.
   * Fills the cells of this column inside the foot, from the ground surface up to the anchor's plinth row (never above it, never cutting anything: only air and plants above the surface are replaced).
   */
  stampFoot(col, a) {
    const terrain = this.g.world.terrain, set = (x, y, z, id) => { if (x >> 4 === col.cx && z >> 4 === col.cz && y >= 0) col.set(x & 15, y, z & 15, id); };
    for (let dx = -FOOT_HALF; dx <= FOOT_HALF; dx++) for (let dz = -FOOT_HALF; dz <= FOOT_HALF; dz++) {
      const x = a.x + dx, z = a.z + dz;
      if (x >> 4 !== col.cx || z >> 4 !== col.cz) continue;
      const surface = terrain.surfaceY(x, z), rim = Math.max(Math.abs(dx), Math.abs(dz)) === FOOT_HALF, top = a.y - ANCHOR_RISE + 1 - (rim ? 1 : 0);
      for (let y = surface + 1; y <= top; y++) set(x, y, z, ID.stone_brick);
    }
  }

  /** Command. An anchor block was removed: its chain snaps (or is marked cut when its island is not built). */
  anchorBroken(x, y, z) {
    for (const site of this.sitesNear(x, z)) site.chains.forEach((c, i) => {
      if (c.anchor.x !== x || c.anchor.y !== y || c.anchor.z !== z) return;
      const isl = this.active.get(site.key);
      if (isl) isl.tethers.snap(i, isl.tethers.chains[i].count - 1);
      else this.stateOf(site).broken[i] = true;
    });
  }

  /** Command. Builds islands the player came near and puts away the ones left behind; the townsfolk and drips of the built ones. */
  update(dt) {
    if (!this.enabled) return;
    const p = this.g.player;
    this.clock -= dt;
    if (this.clock <= 0) { this.clock = SCAN_PERIOD; this.scan(p); }
    for (const isl of this.active.values()) isl.updateNpcs(dt, p);
  }

  /** Command. Draws what is not a block: drips of water. */
  draw(dt) {
    const p = this.g.player;
    for (const isl of this.active.values()) isl.drip(dt, p);
  }

  /** Command. One look at which islands should exist. */
  scan(player) {
    const px = player.body.x, pz = player.body.z, [ix, iz] = cellOf(px, pz);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const site = this.siteAt(ix + dx, iz + dz);
      if (!site || this.active.has(site.key)) continue;
      const st = this.stateOf(site), at = st.free ? [st.free.x, st.free.z] : [site.pos[0], site.pos[2]];
      if (Math.hypot(px - at[0], pz - at[1]) < ACTIVATE_DISTANCE) this.activate(site, st);
    }
    if (this.superOn) for (const site of superSitesNear(this.g.world.terrain, px, pz, ACTIVATE_DISTANCE + SUPER_RADIUS_MAX)) {
      if (this.active.has(site.key)) continue;
      const st = this.stateOf(site), at = st.free ? [st.free.x, st.free.z] : [site.pos[0], site.pos[2]];
      if (Math.hypot(px - at[0], pz - at[1]) < ACTIVATE_DISTANCE + site.radius) this.activate(site, st);
    }
    for (const [key, isl] of [...this.active]) {
      if (Math.hypot(px - isl.asm.pos[0], pz - isl.asm.pos[2]) > DEACTIVATE_DISTANCE + (isl.site.super ? isl.site.radius : 0)) { isl.dispose(); this.active.delete(key); }
    }
  }

  /** Command. Builds an island now. */
  activate(site, state) {
    this.active.set(site.key, new Island(this, site, state));
  }

  /** Query. The chain link under a world ray (see TetherSet.raycast), nearest of all built islands. */
  raycast(origin, dir, range) {
    let best = null;
    for (const isl of this.active.values()) {
      const hit = isl.tethers.raycast(origin, dir, range);
      if (hit && (!best || hit.t < best.t)) best = hit;
    }
    return best;
  }

  /** Query. Plain data for the save file: the state of every site that was touched. */
  toJSON() {
    const states = {};
    for (const [key, st] of this.states) states[key] = st;
    for (const [key, isl] of this.active) states[key] = isl.save();
    return {states};
  }

  /** Command. Restores saved states. */
  fromJSON(j) {
    this.states = new Map(Object.entries(j?.states ?? {}));
  }

  /** Command. Puts every island away (leaving the world). */
  dispose() {
    for (const isl of this.active.values()) isl.dispose();
    this.active.clear();
  }
}
