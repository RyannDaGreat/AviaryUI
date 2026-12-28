/**
 * The people of the Mine Shaft Colony at run time (owner msg 295: "miner gnomes actually mining and using minecarts to bring ore out... who buys their mining stuff... I never
 * actually saw people doing their jobs"). Held by occupations/runtime.js `Jobs` (g.alive.jobs.colony), which hands over the gnomes whose spawn record carries `colony`
 * (camp.js `peopleOf`). Each role is a loop of steps (walk to a spot, do an act) that changes one shared ledger per site (economy.js), and the acts are the village poses
 * (occupations/poses.js) so the gnomes look like the others:
 *
 *   miner      digs the face of its level with a pick, block by block (the real blocks go: `world.setBlock(..., false)`), carries the ore along the tunnel and the gallery and over
 *              the bridge to the dock bin of its level; when the seam is dug it rests and the seam is made good again.
 *   hoistman   cranks the winch: the skip goes down to the dock with most ore, comes up and tips it into the surface bin (the skip, rope and sheave wheel are drawn here).
 *   carter     takes ore from the surface bin to the smelter's hopper, and ingots from the shelf to the buyer at the scales.
 *   smelter    makes an ingot of two ore at the forge.
 *   buyer      weighs ingots and pays the company's till.
 *   foreman    walks the camp; on payday pays the wages out of the till (they are spent at the company store).
 *   keeper     keeps the company store: sells light, bread and tools; buys ore and ingots from the player (the ore goes to the surface bin and on to the smelter).
 */
import * as THREE from "three";
import {blocks} from "../blocks.js";
import {tagOf} from "../occupations/table.js";
import {ensureGear} from "../occupations/gear.js";
import {gnomeName} from "../alive/villages.js";
import {sellOffer, buyOffer} from "../shops/offers.js";
import {LEVELS, FRAME, SHEAVE, floorOf, tunnelLengths, colonyPoints, digPlan, yawToward} from "./layout.js";
import * as eco from "./economy.js";
import {STORE_SELLS, STORE_BUYS} from "./economy.js";

/** Clothes and gear by role: title, tunic, hat, tool in hand (a TOOLS key or null), goods it may carry (GOODS keys). */
const ROLES = {
  miner: {title: "miner", tunic: "#7a5a34", hat: "#d8a838", tool: "pick", goods: ["ore"]},
  hoist: {title: "hoistman", tunic: "#4a5a8a", hat: "#2a3a5a", tool: null, goods: []},
  carter: {title: "carter", tunic: "#6a7a4a", hat: "#3a4a2a", tool: null, goods: ["ore", "ingot"]},
  smelter: {title: "smelter", tunic: "#8a3a2a", hat: "#3a2a22", tool: "hammer", goods: []},
  buyer: {title: "buyer", tunic: "#5a3a7a", hat: "#2a1a4a", tool: null, goods: ["ingot"]},
  foreman: {title: "foreman", tunic: "#aa2a2a", hat: "#e8e0d0", tool: null, goods: []},
  keeper: {title: "storekeeper", tunic: "#2f7f8a", hat: "#1a4a52", tool: null, goods: []},
};
/** What each act reads as on the card. */
const ACT_WORDS = {mine: "digging ore at the face", crank: "working the winch", pick: "picking up a load", put: "setting a load down", hammer: "smelting at the forge", hand: "handing over", tidy: "tidying up", idle: "resting"};
/** Strikes of the pick that break one block. */
const STRIKES = 3;
/** Seconds a miner rests when its seam is dug before the seam is made good again; and seconds at rest in other idle steps. */
const SEAM_REST = 40, IDLE_STEP = 4;
/** Arrived this close (blocks) to a spot; the share of the gnome's speed it walks at; a walk that takes this many times its expected seconds, plus a slack, is stuck. */
const ARRIVE = 0.45, PACE = 0.85, STUCK_FACTOR = 2, STUCK_SLACK = 8;
/** Seconds a gnome hands over or picks up a load. */
const HAND_SECONDS = 1.6, LOAD_SECONDS = 1.2, WEIGH_SECONDS = 2;
/** Skip: speed (blocks per second), seconds at the dock for loading and at the top for tipping. */
const SKIP = {speed: 7, load: 2, tip: 1.5, wide: 1.6, high: 1.5};
/** Time of day (0..1) after which the foreman pays the wages. */
const PAY_TIME = 0.4;
/** The wheel turns this many radians per block of rope. Visual range: the skip and wheel are kept within this many blocks of the player. */
const WHEEL_RADIANS_PER_BLOCK = 0.5, VISUAL_RANGE = 120;
/** What the company store sells (item, how many for the price) and buys. */
/** The items the store buys that are raw ore (they go to the surface bin; ingots go to the shelf). */
const RAW = new Set(["coal", "copper_lump", "iron_lump", "sunstone"]);

/**
 * Pure function. The height of the skip's floor during a trip: down from the top to the dock, a pause to load, up again, a pause to tip.
 *
 * @param {{t0: number, depth: number}|null} trip - start time and blocks from the top down to the dock @param {number} now @param {number} top - y at the top
 * @returns {number}
 * @example skipY({t0: 0, depth: 14}, 1, 100) // 93
 * @example skipY({t0: 0, depth: 14}, 3.5, 100) // 86 (at the dock, loading)
 * @example skipY(null, 5, 100) // 100
 */
export function skipY(trip, now, top) {
  if (!trip) return top;
  const t = now - trip.t0, down = trip.depth / SKIP.speed;
  if (t < down) return top - t * SKIP.speed;
  if (t < down + SKIP.load) return top - trip.depth;
  if (t < 2 * down + SKIP.load) return top - trip.depth + (t - down - SKIP.load) * SKIP.speed;
  return top;
}

/** Pure function. Seconds a skip trip lasts. @example tripSeconds(14) // 7.5 */
export const tripSeconds = depth => 2 * depth / SKIP.speed + SKIP.load + SKIP.tip;

/** The step helpers: a walk to a cell centre [x, z], and an act of `dur` seconds that runs `done` when it ends. */
const go = (to, face) => ({go: [to[0], to[1]], face});
const act = (name, dur, face, done, begin) => ({act: name, dur, face, done, begin});

export class Colony {
  /** @param {object} jobs - the Jobs that owns this (occupations/runtime.js) */
  constructor(jobs) {
    this.jobs = jobs; this.g = jobs.g;
    this.sites = new Map(); // "cx,cz" -> {l, pts, s, lens, skip, orders, visual}
    this.group = new THREE.Group();
    this.g.renderer.scene.add(this.group);
  }

  /* ------------------------------------------------------------------ sites and jobs */

  /** Query. The site record for a spawn record's `colony` extra (made when first seen). */
  siteOf({cx, cz, S, seed}) {
    const key = `${cx},${cz}`;
    let site = this.sites.get(key);
    if (!site) {
      const lens = [1, 2, 3].map(level => tunnelLengths(seed, cx, cz, level));
      site = {key, s: {cx, cz, S, seed}, lens, pts: colonyPoints(cx, cz, lens.map(l => l[0])), l: eco.newLedger(key), skip: {trip: null, y: S + 1, wheel: 0}, orders: 0, visual: null, keeper: null};
      this.sites.set(key, site);
    }
    return site;
  }

  /** Command. Gives every colony gnome that has no job yet its job record, clothes, gear and name. Called by Jobs.tick once a second. */
  tick() {
    for (const m of this.g.mobs.list) if (m.colony && !m.removed && m.job === undefined) this.startJob(m);
  }

  /** Command. A colony gnome's job record (the shape the village jobs use, so Jobs.pose and Jobs.contactFx work on it) with its role's loop not begun. */
  startJob(m) {
    const {role, level} = m.colony, row = ROLES[role], site = this.siteOf(m.colony);
    m.gnomeName ??= gnomeName(m.spawnKey ?? `colony:${site.key}:${role}${level}`, 0);
    this.g.mobs.restyle(m, {tunic: row.tunic, hat: row.hat});
    const gear = ensureGear(m.model, row.tool ? [row.tool] : [], row.goods);
    m.job = {colony: true, occ: role, role, level, title: row.title, tag: tagOf(m.gnomeName, row.title), site, place: null, step: null, queue: [], t0: 0, carry: null, n: 0, act: null, made: 0, stuck: 0, gear, talks: 0, shown: undefined, lightAt: 0, dig: null, i: 0, dug: [], restAt: 0, patrol: 0};
    if (role === "keeper") site.keeper = m;
  }

  /* ------------------------------------------------------------------ the step machine */

  /**
   * Command. One step of a colony gnome's job (called through Jobs.step): returns {yaw, speed} to walk, {face} to stand and face, or null.
   * @param {object} m @param {number} dt
   */
  step(m, dt) {
    const job = m.job, b = m.body, now = this.jobs.env.now;
    if (!job.step) { if (!job.queue.length) job.queue.push(...this.nextSteps(m, job)); this.begin(m, job, job.queue.shift(), now); }
    const s = job.step;
    if (s.go) {
      const dx = s.go[0] - b.x, dz = s.go[1] - b.z, dist = Math.hypot(dx, dz);
      if (dist < ARRIVE) { this.finish(m, job, s); return {face: s.face ?? m.yaw}; }
      if (now - job.t0 > s.maxT) { this.unstick(m, job, s); return null; }
      return {yaw: Math.atan2(-dx, -dz), speed: Math.min(m.def.speed * PACE, dist * 3 + 0.2)};
    }
    if (job.act) this.jobs.contactFx(m, job, dt);
    if (now - job.t0 >= s.dur) this.finish(m, job, s);
    return {face: s.face ?? m.yaw};
  }

  /** Command. Starts a step: a walk gets its time limit, an act its name and start (the village pose code reads `job.act`, `job.t0`, `job.step.dur`). */
  begin(m, job, s, now) {
    job.step = s; job.t0 = now; job.fxT = undefined; job.pourT = 0;
    if (s.go) { job.act = null; s.maxT = Math.hypot(s.go[0] - m.body.x, s.go[1] - m.body.z) / (m.def.speed * PACE) * STUCK_FACTOR + STUCK_SLACK; }
    else { job.act = s.act === "idle" ? null : s.act; s.begin?.(); }
  }

  /** Command. Ends a step: runs what the act did, clears it. */
  finish(m, job, s) { s.done?.(); job.step = null; job.act = null; job.stuck = 0; }

  /** Command. A walk that took too long: put on its spot when nobody is near, else once more. */
  unstick(m, job, s) {
    const p = this.g.player.body;
    if (job.stuck++ === 0 && Math.hypot(m.body.x - p.x, m.body.z - p.z) < 12) { job.t0 = this.jobs.env.now; s.maxT = STUCK_SLACK; return; }
    Object.assign(m.body, {x: s.go[0], z: s.go[1], vx: 0, vz: 0});
  }

  /* ------------------------------------------------------------------ the roles */

  /** Query. The steps of the next round of a gnome's role. */
  nextSteps(m, job) {
    const site = job.site;
    switch (job.role) {
      case "miner": return this.minerRound(m, job, site);
      case "hoist": return this.hoistRound(m, job, site);
      case "carter": return this.carterRound(m, job, site);
      case "smelter": return this.smelterRound(m, job, site);
      case "buyer": return this.buyerRound(m, job, site);
      case "foreman": return this.foremanRound(m, job, site);
      case "keeper": return [act("tidy", 8, site.pts.surface.counter[2])];
      default: throw new Error(`colony: no role "${job.role}"`);
    }
  }

  /** Query. The cell of a spot or route point as a walk. */
  walkTo(p) { return go(p, p[2]); }

  /** Command. The miner's next round: dig the next cell, or carry the load to the dock, or rest and make the seam good. */
  minerRound(m, job, site) {
    const {cx, cz, S} = site.s, level = job.level, lv = site.pts.levels[level - 1], t = lv.tunnel, F = floorOf(S, level), world = this.g.world, l = site.l;
    job.dig ??= digPlan(t, F);
    const dock = lv.dock, row = [t.xm + 0.5, 0];
    const carryOut = () => {
      const stand = job.dig[Math.min(job.i, job.dig.length - 1)].stand, back = job.dig[Math.max(0, job.i - 1)].stand;
      return [go([stand[0] + 0.5, stand[1] + 0.5]), go([t.xm + 0.5, stand[1] + 0.5]), go(lv.mid), go(dock, dock[2]),
        act("put", LOAD_SECONDS, dock[2], () => { eco.toDock(l, level, job.n); job.made += job.n; job.n = 0; job.carry = null; }),
        go(lv.mid), go([t.xm + 0.5, back[1] + 0.5])];
    };
    if (job.n >= eco.PRICE.carry || (job.i >= job.dig.length && job.n > 0)) return carryOut();
    if (job.i >= job.dig.length) { // the seam is dug: rest, then make it good again
      return [act("idle", SEAM_REST, undefined, () => { for (const d of job.dug) if (world.getBlock(d.x, d.y, d.z) === 0) world.setBlock(d.x, d.y, d.z, d.id, false); job.dug = []; job.i = 0; })];
    }
    const {stand, target} = job.dig[job.i], [tx, ty, tz] = target;
    const face = yawToward(stand[0] + 0.5, stand[1] + 0.5, tx + 0.5, tz + 0.5);
    return [go([stand[0] + 0.5, stand[1] + 0.5], face), act("mine", STRIKES * 0.9, face, () => this.dig(m, job, tx, ty, tz))];
  }

  /** Command. The pick finishes a block: it goes (not saved), ore is carried. */
  dig(m, job, x, y, z) {
    const world = this.g.world, id = world.getBlock(x, y, z);
    job.i++;
    if (id <= 0) return;
    job.dug.push({x, y, z, id});
    world.setBlock(x, y, z, 0, false);
    this.g.sound("crate_thump", x + 0.5, y + 0.5, z + 0.5, {volume: 0.6});
    this.g.particles.burst([x + 0.5, y + 0.5, z + 0.5], [0.5, 0.48, 0.45], 8, 1.2, 0.07, 0.5, 6);
    if (blocks[id].key.endsWith("_ore")) { job.n++; job.carry = "ore"; }
  }

  /** Command. The hoistman cranks the winch for a trip when a dock has ore, else rests. */
  hoistRound(m, job, site) {
    const l = site.l, level = eco.whichDock(l.dock, job.idle >= 2) , spot = site.pts.surface.winch;
    if (!level) { job.idle = (job.idle ?? 0) + 1; return [this.walkTo(spot), act("idle", IDLE_STEP, spot[2])]; }
    job.idle = 0;
    const depth = site.s.S - floorOf(site.s.S, level), seconds = tripSeconds(depth);
    return [this.walkTo(spot), act("crank", seconds, spot[2], () => { eco.hoist(l, level); }, () => { site.skip.trip = {t0: this.jobs.env.now, depth}; })];
  }

  /** Command. The carter: ore from the surface bin to the hopper, else ingots from the shelf to the buyer. */
  carterRound(m, job, site) {
    const l = site.l, s = site.pts.surface;
    if (l.bin > 0) return [
      this.walkTo(s.binStand), act("pick", LOAD_SECONDS, s.binStand[2], () => { job.n = eco.takeBin(l); job.carry = "ore"; }),
      ...s.oreRoute.map(p => go(p)), act("put", LOAD_SECONDS, s.hopper[2], () => { eco.toHopper(l, job.n); job.n = 0; job.carry = null; }),
    ];
    if (l.shelf > 0) return [
      this.walkTo(s.shelf), act("pick", LOAD_SECONDS, s.shelf[2], () => { job.n = eco.takeShelf(l); job.carry = "ingot"; }),
      ...s.ingotRoute.map(p => go(p, yawToward(p[0], p[1], s.scales[0], s.scales[1]))), act("hand", HAND_SECONDS, yawToward(s.ingotRoute.at(-1)[0], s.ingotRoute.at(-1)[1], s.scales[0], s.scales[1]), () => { site.orders += job.n; job.n = 0; job.carry = null; }),
    ];
    return [act("idle", IDLE_STEP)];
  }

  /** Command. The smelter works the forge when the hopper holds ore. */
  smelterRound(m, job, site) {
    const l = site.l, s = site.pts.surface;
    if (l.hopper < eco.PRICE.orePerIngot) return [this.walkTo(s.forge), act("idle", IDLE_STEP, s.forge[2])];
    return [this.walkTo(s.forge), act("hammer", 7, s.forge[2], () => { if (eco.smelt(l)) { job.made++; this.g.sound("anvil_mend", m.body.x, m.body.y + 1, m.body.z, {volume: 0.6}); } })];
  }

  /** Command. The buyer weighs the ingots the carter left and pays the till. */
  buyerRound(m, job, site) {
    const s = site.pts.surface;
    if (site.orders <= 0) return [this.walkTo(s.scales), act("tidy", 6, s.scales[2])];
    const n = site.orders;
    return [this.walkTo(s.scales), act("hand", WEIGH_SECONDS, s.scales[2], () => { site.orders -= n; eco.sellIngots(site.l, n); job.made += n; this.jobs.coinFx(m.body); })];
  }

  /** Command. The foreman walks the camp's corners; once a day after PAY_TIME he pays the wages at the store counter. */
  foremanRound(m, job, site) {
    const s = site.pts.surface, day = this.g.finds?.day ?? 0, l = site.l;
    if (this.jobs.env.tod >= PAY_TIME && l.payDay !== day && l.till > 0) {
      return [...s.payRoute.map(p => go(p)), act("hand", HAND_SECONDS, s.customer[2], () => { eco.payDay(l, day); this.jobs.coinFx(m.body); }), go(s.patrol[0])];
    }
    const corner = s.patrol[job.patrol++ % s.patrol.length];
    return [go(corner), act("idle", IDLE_STEP / 2)];
  }

  /* ------------------------------------------------------------------ the visible machine: skip, rope, wheel */

  /** Command. Once a frame: moves the skip and the wheel of the sites near the player; builds the machine when a site is first seen and frees those left far away. */
  update(dt) {
    const p = this.g.player.body, now = this.jobs.env.now;
    for (const site of this.sites.values()) {
      const {cx, cz, S} = site.s, near = Math.hypot(cx - p.x, cz - p.z) < VISUAL_RANGE;
      if (near && !site.visual) site.visual = this.build(site);
      else if (!near && site.visual) { this.group.remove(site.visual.group); site.visual = null; }
      if (site.skip.trip && now - site.skip.trip.t0 > tripSeconds(site.skip.trip.depth)) site.skip.trip = null;
      if (!site.visual) continue;
      const top = S + 1, y = skipY(site.skip.trip, now, top), v = site.visual, wheelTop = S + FRAME.height + SHEAVE.lift;
      v.skip.position.set(cx + 0.5, y + SKIP.high / 2, cz + 0.5);
      v.rope.scale.y = Math.max(0.01, wheelTop - (y + SKIP.high)); v.rope.position.set(cx + 0.5, y + SKIP.high + v.rope.scale.y / 2, cz + 0.5);
      v.wheel.rotation.z = (top - y) * WHEEL_RADIANS_PER_BLOCK;
    }
  }

  /** Command (allocates). The skip, the rope and the sheave wheel of a site. */
  build(site) {
    const {cx, cz, S} = site.s, group = new THREE.Group(), mat = hex => new THREE.MeshBasicMaterial({color: hex});
    const skip = new THREE.Mesh(new THREE.BoxGeometry(SKIP.wide, SKIP.high, SKIP.wide), mat("#6a4a2a")), load = new THREE.Mesh(new THREE.BoxGeometry(SKIP.wide * 0.8, 0.3, SKIP.wide * 0.8), mat("#2a2a2a"));
    load.position.y = SKIP.high / 2; skip.add(load);
    const rope = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1, 0.08), mat("#8a7450"));
    const wheel = new THREE.Group(), rim = new THREE.Mesh(new THREE.TorusGeometry(SHEAVE.r, 0.14, 6, 24), mat("#3a3a42"));
    wheel.add(rim);
    for (let i = 0; i < 4; i++) { const spoke = new THREE.Mesh(new THREE.BoxGeometry(SHEAVE.r * 2, 0.12, 0.12), mat("#3a3a42")); spoke.rotation.z = i * Math.PI / 4; wheel.add(spoke); }
    wheel.position.set(cx + SHEAVE.x, S + FRAME.height + SHEAVE.lift, cz + 0.5);
    group.add(skip, rope, wheel);
    this.group.add(group);
    return {group, skip, rope, wheel};
  }

  /* ------------------------------------------------------------------ the player meets a colony gnome */

  /** Query. The inspect card of a colony gnome. @returns {{title: string, lines: string[]}} */
  cardFor(m) {
    const job = m.job, l = job.site.l, lines = [`${m.gnomeName}, ${job.title}`, `Now: ${job.step?.go ? "walking" + (job.carry ? `, carrying ${job.n} ${job.carry === "ore" ? "ore" : "ingots"}` : "") : (ACT_WORDS[job.act] ?? "resting")}.`];
    const note = {
      miner: () => `Level ${job.level}. Ore at the dock: ${l.dock[job.level - 1]}. Dug so far: ${job.made}.`,
      hoist: () => `Ore waiting at the docks: ${l.dock.join(", ")}. Surface bin: ${l.bin}.`,
      carter: () => `Surface bin: ${l.bin} ore. Hopper: ${l.hopper}. Shelf: ${l.shelf} ingots.`,
      smelter: () => `Hopper: ${l.hopper} ore. Ingots made: ${l.smelted}.`,
      buyer: () => `Ingots bought: ${l.shipped}. The company's till: ${l.till} coins.`,
      foreman: () => `Till: ${l.till} coins. Wages paid so far: ${l.wagesPaid} coins.`,
      keeper: () => `Takings: ${l.store} coins (the wages come back here). It buys ore and ingots.`,
    }[job.role]();
    lines.push(note, `"${LINES[job.role][job.talks++ % LINES[job.role].length]}"`);
    return {title: job.tag, lines};
  }

  /** Query. The keeper's offers: its wares for coins, and coins for ore and ingots (ore goes to the surface bin). @returns {object[]} */
  offersFor(m) {
    if (m.job?.role !== "keeper") return [];
    const site = m.job.site;
    return [...STORE_SELLS.map(([item, n]) => sellOffer(item, n)), ...STORE_BUYS.map(item => ({...buyOffer(item), done: () => this.tradeDone(site, item)}))];
  }

  /** Command. The player sold an item to the store: raw ore goes to the surface bin (the carter takes it on), an ingot to the shelf for the buyer. */
  tradeDone(site, item) {
    const n = buyOffer(item).give[1];
    if (RAW.has(item)) site.l.bin += n; else site.l.shelf += n;
  }

  /** Command. Frees the machine of every site. */
  dispose() {
    this.g.renderer.scene.remove(this.group);
  }
}

/** What each role says when talked to (read in turn). */
const LINES = {
  miner: ["The seam runs on. So do I.", "Mind the cart. It does not mind you.", "Four lumps and I take the walk to the dock."],
  hoist: ["Stand clear of the shaft. The skip never looks.", "The rope is good. I check it every morning.", "Ore goes up, light comes down."],
  carter: ["Bin to hopper, shelf to scales. Back and forth.", "The ore is heavy. The coin is not.", "Do not stand on the ore route."],
  smelter: ["Two lumps make an ingot. No more, no less.", "The forge does not like rain.", "Careful. It is hot all day."],
  buyer: ["I weigh, I pay, I write it down.", "The foundry wants every ingot we make.", "Three coins an ingot, fair weight."],
  foreman: ["Everyone has a job here. Do you?", "Payday is at dusk. The till says how it goes.", "Keep out of the shaft."],
  keeper: ["Torches, bread, a good lantern.", "I buy ore. The smelter turns it into coin.", "The wages come back over this counter, mostly."],
};
