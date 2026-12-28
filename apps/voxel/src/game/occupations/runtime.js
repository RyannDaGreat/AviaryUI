/**
 * The occupations at run time (owner msg 247): gives the village gnomes near the player a trade, walks them to their workplace on a schedule,
 * lets them work there (animation, tool, goods on show), carries goods to a shopkeeper's stall, and lets villagers shop at it.
 *
 * What is where:
 *   table.js      the trades (data)             schedule.js   duty, rounds and the step machine (pure)
 *   economy.js    stalls, prices, offers (pure) find.js       the workplace search
 *   poses.js      work animations (pure)        gear.js       tools, carried goods and goods on show
 *   tags.js       name tags                     books.js      the books scribes write
 *
 * Cost: per frame only `step` of each gnome the creature manager thinks about (a few comparisons; the gnomes are the ones within the
 * creature manager's range, 72 blocks), `pose` of each one it animates and the tag sprites of the nearest few. Once a second `tick`
 * reads the creature list, starts at most one workplace search and reads a few columns of it, and keeps the goods on show.
 */
import * as THREE from "three";
import {ID, blocks} from "../blocks.js";
import {OCCUPATIONS, RESIDENT, GOODS, surfaceOf, tagOf, lineOf} from "./table.js";
import {ITEM} from "../items.js";
import {dutyAt, advance, nextBed, MARKET_HOURS} from "./schedule.js";
import {cookOnDuty} from "../alive/daily.js";
import {lifeKind, headingTo} from "../alive/lifefind.js";
import {newStall, deliver, sell, nearestStall, whatToBuy, stallOffers, stockLine, displayList, makesLine} from "./economy.js";
import {newSearch, stepSearch, standSpot, clearWalk, occupationAt} from "./find.js";
import {ensureGear, boxGroup, goodBoxes, lightGear, aimLine} from "./gear.js";
import {poseOf, applyPose, contactsBetween, waterTilt, breath, BODY_PIVOT_Y} from "./poses.js";
import {Tags, TAG_POOL} from "./tags.js";
import {bookOf} from "./books.js";
import {gnomeName} from "../alive/villages.js";
import {shoreSpots} from "../alive/routines.js";
import {hash3, seedToInt} from "../noise.js";
import {Colony} from "../mineshaft/colony.js";
import {Staff} from "../leisure/staff.js";

/** Seconds between two ticks. */
const TICK = 1;
/** A workplace with a block or wall in the straight line from the gnome's home is taken only within this many blocks (it can walk round a corner, not through a house). */
const BLOCKED_REACH = 6;
/** Seconds before an unemployed villager looks again for a workplace (a desk the player built, say). */
const RESCAN_SECONDS = 60;
/** A walking gnome has arrived this close (blocks) to its spot, and this close to a shopkeeper it hands goods to. */
const ARRIVE = 0.45, ARRIVE_STALL = 1.5;
/** Walking speed of a gnome at work, as a share of its speed. */
const JOB_PACE = 0.85;
/** A gnome stuck at a wall is put on its spot at once when the player is farther than this (blocks), else after one more try. */
const UNSEEN_DISTANCE = 12;
/** Gnomes farther than this from a stall are not offered it; a worker looks for a stall within this many blocks of its home. */
const STALL_RANGE = 64;
/** Goods are drawn within this many blocks of the player (workplaces and stalls); a name tag within TAG_RANGE. */
const DISPLAY_RADIUS = 48, TAG_RANGE = 10;
/** Sky light (0..15) below which a workplace counts as under a roof. */
const SKY_SHELTER = 8;
/** Fishers look for water within this many blocks of the fish tank; the search steps by SHORE_STEP blocks. */
const SHORE_RADIUS = 40, SHORE_STEP = 2;
/** Garden cells of one gardener: the beds within GARDEN_REACH blocks of the garden bed block, at most GARDEN_CELLS of them. */
const GARDEN_REACH = 4, GARDEN_CELLS = 6;
/** Where a stall's goods are laid: surfaces within this many blocks of the shopkeeper's spot. */
const SURFACE_REACH = 2.5;
const SURFACE_KEYS = /^(counter_|workbench$|crate$|barrel$|table_|forge$|kiln$)/;
/** Goods are laid in rows of three, this far apart (blocks) along x and z of the block. */
const SLOT_X = 0.28, SLOT_Z = 0.3;
/** Particles: a coin glint when goods change hands (colour, count, speed, size, life, gravity; a negative gravity rises). */
const COIN_FX = {rgb: [1, 0.85, 0.3], n: 6, speed: 1, size: 0.07, life: 0.6, gravity: -1};
/**
 * What happens where a tool touches the work (poses.js `contacts`): a sound, and particles thrown at a spot `ahead` of the gnome and `height` above its
 * feet. `burst` is [colour, count, speed, size, life, gravity].
 */
const CONTACT_FX = {
  ink: {ahead: 0.7, height: 0.85, burst: [[0.12, 0.16, 0.5], 4, 0.35, 0.04, 0.45, 2]},
  page: {sound: "page_flip", volume: 0.6},
  soil: {sound: "crate_thump", volume: 0.25, ahead: 0.65, height: 0.08, burst: [[0.42, 0.3, 0.18], 7, 1.1, 0.07, 0.55, 7]},
  leaf: {sound: "leaf_rustle", volume: 0.6, ahead: 0.65, height: 0.15, burst: [[0.35, 0.72, 0.3], 6, 0.8, 0.06, 0.6, 3]},
  water: {sound: "water_trickle", volume: 0.5},
  oven: {sound: "oven_roar", volume: 0.5, ahead: 0.9, height: 0.95, burst: [[1, 0.6, 0.2], 9, 1.3, 0.05, 0.55, -1]},
  steam: {ahead: 0.9, height: 1.05, burst: [[0.92, 0.92, 0.9], 8, 0.45, 0.1, 1.2, -1.5]},
  spark: {sound: "hammer_tap", volume: 0.7, ahead: 0.85, height: 1, burst: [[1, 0.7, 0.3], 6, 1.7, 0.05, 0.4, 5]},
  splash: {sound: "splash", volume: 0.5, ahead: 2.2, height: 0, burst: [[0.7, 0.85, 1], 9, 1.7, 0.06, 0.5, 7]},
  coin: {sound: "coin_clink", volume: 0.6},
  thud: {sound: "crate_thump", volume: 0.45, ahead: 0.7, height: 0.8, burst: [[0.8, 0.75, 0.65], 3, 0.5, 0.05, 0.4, 3]},
  tap: {sound: "cup_set_down", volume: 0.35},
  bite: {sound: "eat_soft", volume: 0.5},
  swish: {sound: "step_water", volume: 0.18},
  clank: {sound: "hammer_tap", volume: 0.6},
  chip: {sound: "hammer_tap", volume: 0.5, ahead: 0.7, height: 0.9, burst: [[0.55, 0.5, 0.45], 5, 0.9, 0.06, 0.45, 6]},
};
/** Drops of the watering can while it pours: seconds between two, where they leave the spout (ahead, height) and their burst. */
const POUR_PERIOD = 0.1, POUR_SPOUT = {ahead: 0.85, height: 0.55}, POUR_BURST = [[0.5, 0.75, 1], 2, 0.25, 0.05, 0.55, 9];
/** The can pours water once it is tipped more than this (radians). */
const POUR_MIN_TILT = 0.5;
/** Gnomes farther from the player than this (blocks) are not posed, give no particles and no sounds at work: nobody can see them. */
const ANIM_RANGE = 40;
/** A gnome moving slower than this (blocks per second) is standing, and breathes. */
const STAND_SPEED = 0.05;
/** A worker steps this far (blocks) from its cell centre toward the work block, so its hands reach the top of a desk or anvil (a gnome is 0.6 wide; the cell edge is 0.5 from the centre). */
const STAND_INSET = 0.2;
/** Seconds between two looks at the world light on a gnome's gear (it is drawn with one brightness for the whole gnome). */
const GEAR_LIGHT_PERIOD = 0.5;
/** The stall lets you read this many of the books it holds (the newest). */
const READ_LAST = 4;

/** Sounds of what an act makes (when it ends); a missing key is silent. */
const MAKE_SOUND = {book: "page_flip", bread: "cup_set_down", flower: "sparkle", fish: "splash", tool: "anvil_mend"};
/** The card's words for what a gnome is doing. */
const ACT_WORDS = {write: "writing a book", plant: "planting a seedling", water: "watering the beds", bake: "baking bread", stir: "stirring the pot", hammer: "hammering a tool", cast: "fishing", hand: "handing goods over", pick: "picking up goods", put: "putting the catch away", tidy: "tidying the stall", eat: "eating what it bought", idle: "resting"};
const GO_WORDS = {stand: "walking to work", cell: "walking to the beds", shore: "walking to the water", stall: "walking to the stall", home: "walking home"};

/** Pure function. A cell's centre as [x, z] of a block position. @example centre({x: 3, z: -2}) // [3.5, -1.5] */
const centre = c => [c.x + 0.5, c.z + 0.5];
/** Pure function. The yaw that looks from (ax, az) toward (bx, bz) (yaw 0 faces -z). @example lookAt(0, 0, 0, -5) // 0 */
const lookAt = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));

export class Jobs {
  /**
   * @param {object} g - the game (`mobs`, `world`, `renderer.scene`, `timeOfDay`, `weather`, `player`, `particles`, `sound`, `say`, `emit`)
   * @param {(x: number, z: number) => {top: number, kind: number}} columnAt - surfaces for the fishers' water search
   * @param {number} water - the `kind` of a water surface
   */
  constructor(g, columnAt, water) {
    this.g = g; this.columnAt = columnAt; this.water = water;
    this.places = new Map();   // workplace key -> {key, x, y, z, occ, base, stand, stock, written, author, owner, cells, shore, surface, indoor}
    this.stalls = new Map();   // shopkeeper key -> {stall, mob, x, z}: the stall record outlives the shopkeeper's body
    this.stallList = [];       // the stalls whose shopkeeper is here now, for lookups
    this.pending = null;       // the workplace search in progress {m, search}
    this.assignNext = null;    // the gnome the next search is for (the first unassigned one of a tick)
    this.timer = 0;
    this.env = {tod: 0.3, wet: false, now: 0};
    this.group = new THREE.Group();
    g.renderer.scene.add(this.group);
    this.displays = new Map(); // place or stall key -> {group, sig}
    this.tags = new Tags(g.renderer.scene);
    this.tagged = [];
    this.material = new THREE.MeshBasicMaterial({vertexColors: true});
    this.colony = new Colony(this); // the Mine Shaft Colony's people and machine (mineshaft/colony.js)
    this.staff = new Staff(this); // the people of the Rec Hall: clerk, bartender, cook, mechanic, cleaner, host and the patrons (leisure/staff.js)
  }

  /** Command. One frame: reads the clock and weather, runs the once-a-second tick, and keeps the nearest name tags over their gnomes. */
  update(dt) {
    const g = this.g;
    this.env.tod = g.timeOfDay; this.env.wet = !!g.weather?.wet; this.env.now = g.mobs.time;
    if ((this.timer -= dt) <= 0) { this.timer = TICK; this.tick(); }
    this.colony.update(dt);
    this.tags.show(this.tagged);
  }

  /** Command. Once a second: stalls, assignment, checks of the workplaces, goods on show, the tag list. */
  tick() {
    const g = this.g, p = g.player.body, list = g.mobs.list;
    this.stallList = [];
    const near = [];
    this.colony.tick();
    this.staff.tick();
    for (const m of list) {
      if (m.kind !== "gnome" || m.removed || m.resident || m.puppet || m.soldier) continue; // a soldier keeps no trade (alive/soldiers.js)
      if (m.colony || m.staff) { if (m.job && Math.hypot(m.body.x - p.x, m.body.z - p.z) < TAG_RANGE) near.push(m); continue; } // a colony gnome's job is the colony's (mineshaft/colony.js), a hall person's the hall's (leisure/staff.js)
      const job = m.job;
      if (job === undefined || (job?.occ === "resident" && this.env.now >= job.rescanAt)) this.assignNext ??= m; // a villager looks again now and then: the player may have built a desk
      if (!job) continue;
      if (job.occ === "shopkeeper") this.stallList.push(this.stallOf(m));
      if (job.place && !this.stillThere(job.place)) this.lose(m);
      else if (Math.hypot(m.body.x - p.x, m.body.z - p.z) < TAG_RANGE) near.push(m);
    }
    near.sort((a, b) => Math.hypot(a.body.x - p.x, a.body.z - p.z) - Math.hypot(b.body.x - p.x, b.body.z - p.z));
    this.tagged = near.slice(0, TAG_POOL);
    this.assignStep();
    this.assignNext = null;
    this.syncDisplays(p);
  }

  /** Query. The stall record of a shopkeeper (made when first seen), with its place in the world now. */
  stallOf(m) {
    const key = m.job.place.key;
    let s = this.stalls.get(key);
    if (!s) { s = {stall: newStall(key), mob: m, x: 0, z: 0, books: []}; this.stalls.set(key, s); }
    s.mob = m; s.x = m.body.x; s.z = m.body.z;
    return s;
  }

  /* ------------------------------------------------------------------ assignment */

  /** Command. Works on the workplace search of one unassigned gnome: starts one, reads a few columns, or finishes it. */
  assignStep() {
    const g = this.g;
    if (!this.pending) {
      const m = this.assignNext;
      if (!m || (m.spawnKey && !m.gnomeName)) return; // villages.js names it within a second; the card needs the name
      if (g.world.getBlock(Math.floor(m.body.x), Math.floor(m.body.y), Math.floor(m.body.z)) < 0) return; // its column is not loaded
      if (m.shop) { this.assignShop(m); return; }
      this.pending = {m, search: newSearch(m.home[0], m.body.y, m.home[1])};
    }
    const {m, search} = this.pending;
    if (m.removed) { this.pending = null; return; }
    if (!stepSearch(search, (x, y, z) => g.world.getBlock(x, y, z))) return;
    this.pending = null;
    this.finishSearch(m, search.found);
  }

  /**
   * Command. The gnome takes the nearest free workplace it can use, or becomes a plain villager. A workplace it can walk to in a straight line comes
   * first; one with something in the way (a block, a wall) only when it is close (BLOCKED_REACH), since gnomes do not find paths.
   */
  finishSearch(m, found) {
    const home = m.home, get = (x, y, z) => this.g.world.getBlock(x, y, z);
    const rank = c => Math.hypot(c.x + 0.5 - home[0], c.z + 0.5 - home[1]) + (hash3(seedToInt(m.spawnKey ?? "gnome"), c.x, c.z, 7) % 100) / 1000;
    found.sort((a, b) => rank(a) - rank(b));
    const stoves = found.filter(c => c.occ === "baker" && /^stove/.test(blocks[c.id].furn ?? blocks[c.id].key)).map(c => ({...c, occ: "cook", asCook: true})); // a stove is a kitchen too: a gnome that gets no trade of its own may cook at it (alive/daily.js meals)
    for (const openOnly of [true, false]) for (const c of [...found, ...stoves]) {
      const key = c.asCook ? `cook:${c.x},${c.y},${c.z}` : `${c.x},${c.y},${c.z}`, old = this.places.get(key);
      if (old?.owner && old.owner !== m && !old.owner.removed) continue; // taken
      const place = this.makePlace(c, key, old, m);
      if (!place) continue;
      const [sx, sz] = place.stand;
      if (!clearWalk(get, home[0], home[1], sx, sz, c.y) && (openOnly || Math.hypot(sx - home[0], sz - home[1]) > BLOCKED_REACH)) continue;
      place.owner = m;
      this.startJob(m, c.occ, place);
      return;
    }
    if (m.job) m.job.rescanAt = this.env.now + RESCAN_SECONDS;
    else this.startJob(m, "resident", null);
  }

  /** Command. A shopkeeper stands at its spot behind its stock; goods lie on the nearest counter, barrel or crate. */
  assignShop(m) {
    if (this.g.shops.settlementAt(m.body.x, m.body.z)?.kinds.includes(m.shop)) { m.job = null; return; } // a town's shopkeeper belongs to the town's ledger (shops/runtime.js); village stalls are ours
    const g = this.g, bx = Math.floor(m.body.x), by = Math.floor(m.body.y), bz = Math.floor(m.body.z);
    const key = `shop:${m.spawnKey ?? `${bx},${by},${bz}`}`;
    let best = null, bestD = SURFACE_REACH + 1;
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (const dy of [0, -1]) {
      const id = g.world.getBlock(bx + dx, by + dy, bz + dz);
      if (id <= 0 || !SURFACE_KEYS.test(blocks[id].furn ?? blocks[id].key)) continue;
      const d = Math.hypot(dx, dz);
      if (d < bestD && d > 0) { best = {x: bx + dx, y: by + dy, z: bz + dz, base: blocks[id].furn ?? blocks[id].key}; bestD = d; }
    }
    const place = {key, x: m.body.x, y: m.body.y, z: m.body.z, occ: "shopkeeper", stand: [m.body.x, m.body.z], face: best ? lookAt(m.body.x, m.body.z, best.x + 0.5, best.z + 0.5) : m.yaw, stock: 0, owner: m, surface: best, indoor: true};
    this.places.set(key, place);
    this.startJob(m, "shopkeeper", place);
  }

  /**
   * Command. A workplace record for a block found: its stand spot, and what the trade needs (garden cells, a shore). Null when the gnome cannot use it.
   */
  makePlace(c, key, old, m) {
    const g = this.g, get = (x, y, z) => g.world.getBlock(x, y, z), occ = OCCUPATIONS[c.occ];
    const spot = standSpot(get, c, hash3(seedToInt(m.spawnKey ?? "gnome"), c.x, c.z, 3) % 4);
    if (!spot) return null;
    const base = blocks[c.id].furn ?? blocks[c.id].key;
    const place = old ?? {key, x: c.x, y: c.y, z: c.z, occ: c.occ, base, stock: 0, written: 0, given: 0, reads: 0, author: null, cells: [], shore: null, surface: {x: c.x, y: c.y, z: c.z, base}, owner: null};
    const toward = Math.hypot(c.x + 0.5 - spot.x, c.z + 0.5 - spot.z) || 1;
    const inset = c.occ === "cook" ? 0 : STAND_INSET; // a campfire's collision box reaches out further than a desk's: a cook stands at the cell's middle or it never arrives
    place.stand = [spot.x + (c.x + 0.5 - spot.x) / toward * inset, spot.z + (c.z + 0.5 - spot.z) / toward * inset]; place.face = spot.face; place.base = base;
    place.indoor = g.world.getLight(Math.floor(spot.x), c.y, Math.floor(spot.z)).sky < SKY_SHELTER;
    if (occ.kind === "garden") { place.cells = this.gardenCells(c); if (place.cells.length < 2) return null; }
    if (occ.kind === "shore") {
      const [s] = shoreSpots(this.columnAt, spot.x, spot.z, SHORE_RADIUS, SHORE_STEP, 1, this.water);
      if (!s) return null;
      place.shore = {x: s[0], z: s[1], y: c.y, face: lookAt(spot.x, spot.z, s[0], s[1])};
    }
    this.places.set(key, place);
    return place;
  }

  /** Query. The garden cells round a garden bed block: ground with a plant on it (or room for one), nearest first. */
  gardenCells(c) {
    const g = this.g, out = [];
    for (let dx = -GARDEN_REACH; dx <= GARDEN_REACH; dx++) for (let dz = -GARDEN_REACH; dz <= GARDEN_REACH; dz++) {
      if (!dx && !dz) continue;
      const x = c.x + dx, z = c.z + dz, state = this.cellState(x, c.y, z), below = g.world.getBlock(x, c.y - 1, z);
      if (state === "blocked" || below <= 0 || !/^(grass|dirt|turf|soil|tilled|farm)/.test(blocks[below].key)) continue;
      out.push({x, y: c.y, z, d: Math.hypot(dx, dz)});
    }
    return out.sort((a, b) => a.d - b.d).slice(0, GARDEN_CELLS);
  }

  /** Query. What a garden cell holds now: "air", "sprout", "flower" or "blocked". */
  cellState(x, y, z) {
    const id = this.g.world.getBlock(x, y, z);
    if (id === 0) return "air";
    const key = id > 0 ? blocks[id].key : "";
    if (/^(sprout_|crop_)/.test(key)) return "sprout";
    if (/^flower_/.test(key)) return "flower";
    return "blocked";
  }

  /** Command. Sets up a gnome's job record, its name tag, its clothes and its gear. */
  startJob(m, occId, place) {
    const g = this.g, row = occId === "resident" ? RESIDENT : OCCUPATIONS[occId], occ = OCCUPATIONS[occId] ?? null;
    m.gnomeName ??= gnomeName(m.spawnKey ?? `home:${Math.round(m.home[0])},${Math.round(m.home[1])}`, 0);
    if (occ?.tunic) g.mobs.restyle(m, {tunic: occ.tunic, hat: occ.hat, job: occId});
    const job = m.job = {occ: occId, title: row.title, tag: occ ? tagOf(m.gnomeName, row.title) : m.gnomeName, place, step: null, queue: [], t0: 0, carry: null, n: 0, act: null, made: 0, cell: 0, working: null, pourT: 0, shoppedDay: m.job?.shoppedDay ?? -1, stuck: 0, stall: null, gear: [], rescanAt: this.env.now + RESCAN_SECONDS, talks: 0, shown: undefined, lightAt: 0};
    if (occ && (occ.tools.length || occ.good)) job.gear = ensureGear(m.model, occ.tools, occ.good ? [occ.good] : []);
    return job;
  }

  /** Command. The workplace is gone (the player broke the desk): the gnome looks again. */
  lose(m) {
    if (m.job.place) m.job.place.owner = null;
    if (m.job.carry && m.job.place) m.job.place.stock += m.job.n;
    m.job = undefined;
  }

  /** Query. Whether a workplace block is still there (the shopkeeper's place is a spot, not a block). */
  stillThere(place) {
    if (place.occ === "shopkeeper") return true;
    const id = this.g.world.getBlock(place.x, place.y, place.z);
    return id < 0 || (place.occ === "cook" ? lifeKind(id) === "kitchen" : occupationAt(id) === place.occ);
  }

  /* ------------------------------------------------------------------ the day, per gnome per frame */

  /**
   * Command. One step of a gnome's job, called by the creature AI each time it thinks about the gnome. Returns what the gnome should do:
   * {yaw, speed} walk that way, {face} stand and face that way, or null (nothing for the job to say: the gnome wanders).
   *
   * @param {object} m - a gnome with `job` @param {number} dt
   * @returns {{yaw?: number, speed?: number, face?: number}|null}
   */
  step(m, dt) {
    const job = m.job, env = this.env;
    if (!job) return null;
    if (job.colony) return this.colony.step(m, dt);
    if (job.staff) return this.staff.step(m, dt);
    if (job.performer) return this.performers.stepMob(m, dt); // a gnome lent to a performance (performers/runtime.js)
    const occ = OCCUPATIONS[job.occ] ?? null, b = m.body;
    const duty = this.dutyOf(job, occ), target = job.step?.go ? this.targetOf(m, job, job.step) : null;
    const arrived = !!target && Math.hypot(target[0] - b.x, target[1] - b.z) < (job.step.go === "stall" ? ARRIVE_STALL : ARRIVE);
    const events = advance(job, {now: env.now, duty, arrived, round: () => this.roundFacts(m, job, occ)});
    for (const ev of events) this.apply(m, job, ev, occ);
    if (job.act) this.contactFx(m, job, dt);
    const s = job.step;
    if (!s) return null;
    if (s.go) {
      const t = this.targetOf(m, job, s);
      if (!t) { job.step = null; job.queue = []; return null; } // nowhere to go (the stall closed): next round
      const dx = t[0] - b.x, dz = t[1] - b.z, dist = Math.hypot(dx, dz);
      if (arrived) return {face: s.go === "stall" ? lookAt(b.x, b.z, t[0], t[1]) : job.place?.face ?? m.yaw};
      return {yaw: headingTo((x, y, z) => this.g.world.getBlock(x, y, z), b.x, b.z, t[0], t[1], Math.floor(b.y)), speed: Math.min(m.def.speed * JOB_PACE, dist * 3 + 0.2)}; // round a block in the way (alive/lifefind.js)
    }
    if (s.act === "idle" && job.occ === "resident") return null; // a villager at rest wanders as it always did
    return {face: this.faceOf(m, job, s)};
  }

  /** Query. The cooks at work now, as the kitchens the diners queue at: [{place, x, z}] (x, z the middle of the stove or campfire block). */
  kitchens() {
    const out = [];
    for (const place of this.places.values()) if (place.occ === "cook" && place.owner && !place.owner.removed && this.onDuty(place.owner)) out.push({place, x: place.x + 0.5, z: place.z + 0.5});
    return out;
  }

  /** Query. Whether a gnome with a trade is at its duty now. */
  onDuty(m) { return !!m.job && this.dutyOf(m.job, OCCUPATIONS[m.job.occ] ?? null) === "work"; }

  /** Command. The gnome's day takes it away from its trade (a meal, bed): the round it was in is dropped and what it carried goes back to the workplace, as when it goes off duty. */
  pause(m) {
    const job = m.job;
    if (!job || job.colony || job.staff || (!job.step && !job.carry)) return;
    if (job.carry && job.place) job.place.stock += job.n;
    job.step = null; job.queue = []; job.carry = null; job.n = 0; job.act = null; job.stall = null;
  }

  /** Query. Whether the gnome is on duty. Villagers shop in the market hours of a dry day, shopkeepers keep the stall all day. */
  dutyOf(job, occ) {
    const env = this.env;
    if (job.occ === "shopkeeper") return "work";
    if (job.occ === "cook") return cookOnDuty(env.tod) && (job.place.indoor || !env.wet) ? "work" : "off"; // the pot is on at meal times, in the open only when it is dry (alive/daily.js)
    if (job.occ === "resident") return env.tod >= MARKET_HOURS[0] && env.tod < MARKET_HOURS[1] && !env.wet && job.shoppedDay !== this.g.finds?.day ? "work" : "off";
    if (job.lone) return env.wet && !job.place.indoor ? "off" : "work"; // a gnome with nobody works at its trade all hours, sleeping and eating only in short bouts (alive/daily.js: it is more fun to watch it work)
    return dutyAt(occ, env.tod, env.wet, job.place.indoor);
  }

  /** Query. The yaw a standing gnome faces: at its stall's customer side, the workplace, the water or the stall it hands goods to. */
  faceOf(m, job, s) {
    if (s.act === "cast") return job.place.shore.face;
    if (s.act === "hand" && job.stall) return lookAt(m.body.x, m.body.z, job.stall.x, job.stall.z);
    return job.place?.face ?? m.yaw;
  }

  /** Query. The spot a walking step goes to, [x, z], or null when there is none. */
  targetOf(m, job, s) {
    const place = job.place;
    switch (s.go) {
      case "stand": return place.stand;
      case "cell": { const c = place.cells[s.cell % place.cells.length]; return c ? centre(c) : null; }
      case "shore": return [place.shore.x, place.shore.z];
      case "home": return m.home;
      case "stall": {
        if (!job.stall || job.stall.mob.removed) job.stall = job.occ === "resident" ? nearestStall(this.stallList, m.body.x, m.body.z, STALL_RANGE) : this.nearestAny(m);
        return job.stall ? [job.stall.x, job.stall.z] : null;
      }
      default: throw new Error(`occupations: no walk "${s.go}"`);
    }
  }

  /** Query. The nearest stall in range whose shopkeeper is here, stocked or not. */
  nearestAny(m) {
    let best = null, bestD = STALL_RANGE;
    for (const s of this.stallList) { const d = Math.hypot(s.x - m.body.x, s.z - m.body.z); if (d <= bestD) { best = s; bestD = d; } }
    return best;
  }

  /** Query. What the next round of work depends on: goods at the workplace (flowers on the beds), a stall in range, the next bed to tend. */
  roundFacts(m, job, occ) {
    const place = job.place;
    const stall = job.occ === "resident" ? nearestStall(this.stallList, m.body.x, m.body.z, STALL_RANGE) : this.nearestAny(m);
    if (job.occ === "resident") return {stock: 0, stall: !!stall, beds: 0, cell: 0, shopped: job.shoppedDay === this.g.finds?.day, good: stall ? whatToBuy(stall.stall) : null};
    if (occ.kind === "garden") {
      const states = place.cells.map(c => this.cellState(c.x, c.y, c.z)), bed = nextBed(states, job.cell);
      job.cell = bed + 1;
      return {stock: states.filter(s => s === "flower").length, stall: !!stall, beds: states.length, cell: Math.max(0, bed)};
    }
    return {stock: place.stock, stall: !!stall, beds: 0, cell: 0};
  }

  /* ------------------------------------------------------------------ what happens at the ends of steps */

  /** Command. Applies one event of the step machine: sounds, goods, blocks. */
  apply(m, job, ev, occ) {
    const g = this.g, b = m.body, place = job.place;
    switch (ev.ev) {
      case "begin": {
        const s = ev.step;
        job.act = s.go || s.act === "idle" ? null : s.act;
        job.pourT = 0; job.fxT = undefined;
        if (s.go === "cell") job.working = place.cells[s.cell % place.cells.length];
        if (job.act === "bake") this.lightStove(place, true);
        break;
      }
      case "make":
        if (job.occ !== "gardener") place.stock++;
        if (ev.good === "book") { place.written++; place.author = m.gnomeName; }
        job.made++;
        if (MAKE_SOUND[ev.good]) g.sound(MAKE_SOUND[ev.good], b.x, b.y + 1, b.z, {volume: 0.6});
        this.lightStove(place, false);
        break;
      case "effect": this.gardenEffect(job, ev.effect); break;
      case "take":
        if (ev.from === "stock") { if (job.occ === "gardener") this.pickFlowers(place, ev.n); else place.stock = Math.max(0, place.stock - ev.n); }
        break;
      case "give": {
        const s = job.stall;
        if (!s) { place.stock += ev.n; break; } // the stall went away: it keeps the goods
        deliver(s.stall, ev.good, ev.n);
        if (ev.good === "book") for (let i = 0; i < ev.n; i++) s.books.push({author: place.author, n: place.given++});
        this.coinFx(b);
        job.stall = null;
        break;
      }
      case "buy": {
        const s = job.stall, got = s ? sell(s.stall, ev.good) : 0;
        job.shoppedDay = g.finds?.day ?? 0;
        if (!got) { job.carry = null; job.n = 0; break; }
        if (job.gear && !job.gear.includes(ev.good)) job.gear = ensureGear(m.model, [], [ev.good]);
        job.made++;
        g.sound("pickup_coin", b.x, b.y + 1, b.z, {volume: 0.6});
        this.coinFx(b);
        job.stall = null;
        break;
      }
      case "stop":
        if (ev.carry && place) place.stock += ev.n;
        job.act = null; job.stall = null;
        if (place) this.lightStove(place, false);
        if (job.occ === "cook" && place) place.stock = 0; // the stew that is left is poured away
        break;
      case "stuck": this.unstick(m, job); break;
      default: throw new Error(`occupations: unknown event "${ev.ev}"`);
    }
  }

  /** Command. A gnome that walked too long is put on its spot when nobody is looking, else it tries once more. */
  unstick(m, job) {
    const t = this.targetOf(m, job, job.step), p = this.g.player.body;
    if (!t) { job.step = null; job.queue = []; return; }
    if (job.stuck++ === 0 && Math.hypot(m.body.x - p.x, m.body.z - p.z) < UNSEEN_DISTANCE) { job.t0 = this.env.now; return; }
    Object.assign(m.body, {x: t[0], z: t[1], vx: 0, vz: 0});
    job.stuck = 0;
  }

  /** Command. Gardener: a seedling goes in the bed it works at, or the seedling flowers. */
  gardenEffect(job, effect) {
    const c = job.working;
    if (!c) return;
    const state = this.cellState(c.x, c.y, c.z);
    if (effect === "plant" && state === "air") this.setCell(c, ID.sprout_a);
    if (effect === "bloom" && state !== "blocked") this.setCell(c, FLOWER_IDS[hash3(c.x, c.y, c.z, 11) % FLOWER_IDS.length]);
  }

  /** Command. Sets a garden cell's block (not saved, like the farmers' crops). */
  setCell(c, id) { this.g.world.setBlock(c.x, c.y, c.z, id, false); }

  /** Command. A gardener picks up to n flowers off its beds. */
  pickFlowers(place, n) {
    for (const c of place.cells) if (n > 0 && this.cellState(c.x, c.y, c.z) === "flower") { this.setCell(c, 0); n--; }
  }

  /** Command. A stove glows while the baker bakes (only the stove: a kiln has no lit twin). */
  lightStove(place, on) {
    if (!place || place.occ !== "baker" || !/^stove(_lit)?$/.test(place.base)) return;
    const w = this.g.world, id = w.getBlock(place.x, place.y, place.z), key = blocks[id]?.key ?? "";
    const want = on ? "stove_lit" : "stove", suffix = key.includes("@") ? key.slice(key.indexOf("@")) : "";
    const to = ID[`${want}${suffix}`];
    if (to !== undefined && to !== id && /^stove/.test(key)) w.setBlock(place.x, place.y, place.z, to, false);
  }

  /** Command. A coin glint where goods change hands. */
  coinFx(b) { this.g.particles.burst([b.x, b.y + 1.1, b.z], COIN_FX.rgb, COIN_FX.n, COIN_FX.speed, COIN_FX.size, COIN_FX.life, COIN_FX.gravity); }

  /**
   * Command. Plays the contacts of the gnome's act that happened since the last look (poses.js `contacts`): their sounds and particles. While the
   * can is tipped it also drops water. Only for gnomes the player can see (ANIM_RANGE).
   */
  contactFx(m, job, dt) {
    const t = this.env.now - job.t0, from = job.fxT ?? -1, dur = job.step?.dur ?? 0, p = this.g.player.body;
    job.fxT = t;
    if (Math.hypot(m.body.x - p.x, m.body.z - p.z) > ANIM_RANGE) return;
    for (const name of contactsBetween(job.act, dur, from, t)) this.playFx(m, job, name);
    if (job.act === "water" && waterTilt(t, dur) > POUR_MIN_TILT && (job.pourT += dt) >= POUR_PERIOD) {
      job.pourT = 0;
      this.g.particles.burst(this.spotOf(m, POUR_SPOUT.ahead, POUR_SPOUT.height), ...POUR_BURST);
    }
  }

  /** Command. One contact: its sound and its particles. */
  playFx(m, job, name) {
    const fx = CONTACT_FX[name], b = m.body;
    if (!fx) throw new Error(`occupations: no contact "${name}"`);
    if (fx.sound) this.g.sound(fx.sound, b.x, b.y + 1, b.z, {volume: fx.volume});
    if (name === "coin") this.coinFx(b);
    else if (fx.burst) this.g.particles.burst(this.spotOf(m, fx.ahead, fx.height), ...fx.burst);
  }

  /** Query. A spot `ahead` blocks in front of a gnome and `height` above its feet, as [x, y, z]. */
  spotOf(m, ahead, height) { const b = m.body; return [b.x - Math.sin(m.yaw) * ahead, b.y + height, b.z - Math.cos(m.yaw) * ahead]; }

  /* ------------------------------------------------------------------ the pose, per animated gnome */

  /**
   * Command. Poses a gnome at work: its limbs, tool and carried good. Called by the creature animation after the walking pose; a gnome that is
   * only walking with nothing in its arms is left as the walk made it.
   *
   * @param {object} m - a gnome with `job` @param {Record<string, object>} P - model parts @param {Function} set - (name, rx, ry, rz) sets a part's rotation
   */
  pose(m, P, set) {
    const job = m.job;
    if (!job?.gear) return;
    const now = this.env.now, t = now - job.t0, dur = job.step?.dur ?? 0, b = m.body, p = this.g.player.body;
    if (Math.hypot(b.x - p.x, b.z - p.z) > ANIM_RANGE) return;
    if (job.act) { applyPose(P, poseOf(job.act, t, dur, {carry: job.carry}), job.gear, set, now); job.shown = job.act; job.posed = true; if (job.act === "cast" && P.g_string?.visible) aimLine(P); } // `shown` remembers that the act showed its tool
    else {
      if (job.posed) { P.body.position.y = BODY_PIVOT_Y; job.posed = false; } // up from a kneel
      const pose = poseOf(null, 0, 0, {carry: job.carry});
      if (job.carry) set("armL", ...pose.armL);
      if (job.shown !== job.carry) { for (const n of job.gear) { const on = pose.show.includes(n); P[`g_${n}`].visible = on; P[`g_${n}`].rotation.x = pose.tilt[n] ?? 0; } job.shown = job.carry; } // the gear parts only change when what is carried changes
      if (m.speedNow < STAND_SPEED) { const [body, head] = breath(now); set("body", -body); set("head", -head); } // idle breathing
    }
    if (job.gear.length && now >= job.lightAt) { job.lightAt = now + GEAR_LIGHT_PERIOD; lightGear(m.model, this.lightAt(b.x, b.y + 1, b.z)); }
  }

  /* ------------------------------------------------------------------ goods on show */

  /** Command. Keeps the goods lying on the workplaces and stalls near the player, and frees those far away. */
  syncDisplays(p) {
    const seen = new Set();
    const want = (key, x, y, z, stock, top) => {
      if (Math.hypot(x - p.x, z - p.z) > DISPLAY_RADIUS) return;
      seen.add(key);
      this.showGoods(key, x, y + top, z, displayList(stock));
    };
    for (const pl of this.places.values()) {
      if (pl.occ === "shopkeeper") continue;
      if (OCCUPATIONS[pl.occ].kind === "garden") continue; // its goods are the flowers in the beds
      want(pl.key, pl.x + 0.5, pl.y, pl.z + 0.5, {[OCCUPATIONS[pl.occ].good]: pl.stock}, surfaceOf(pl.base));
    }
    for (const s of this.stalls.values()) {
      const surface = this.places.get(s.stall.key)?.surface;
      if (surface) want(`stall:${s.stall.key}`, surface.x + 0.5, surface.y, surface.z + 0.5, s.stall.stock, surfaceOf(surface.base));
    }
    for (const [key, d] of this.displays) if (!seen.has(key)) { this.group.remove(d.group); this.displays.delete(key); }
  }

  /** Command. Lays a list of goods on a surface (rebuilds only when the list changes). */
  showGoods(key, x, y, z, list) {
    const sig = list.join(",");
    let d = this.displays.get(key);
    if (d?.sig === sig) return;
    if (d) this.group.remove(d.group);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    list.forEach((good, i) => {
      const item = boxGroup(goodBoxes(good), this.material), col = i % 3, row = Math.floor(i / 3);
      item.position.set((col - 1) * SLOT_X, 0, (row - 0.5) * SLOT_Z);
      item.rotation.y = (hash3(Math.floor(x), i, Math.floor(z), 5) % 100) / 100 * 0.8 - 0.4;
      group.add(item);
    });
    this.group.add(group);
    this.displays.set(key, {group, sig});
    this.material.color.setScalar(this.lightAt(x, y, z));
  }

  /** Query. World light 0..1 at a point (goods are drawn with one shared brightness: the last one set). */
  lightAt(x, y, z) {
    const l = this.g.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z));
    return Math.min(1, Math.max(0.12, Math.max(l.sky * this.g.mobs.skyScale, l.block) / 15));
  }

  /* ------------------------------------------------------------------ the player meets a gnome */

  /**
   * Query. The inspect card of a gnome: who it is, what it does and what it is doing now.
   *
   * @param {object} m - a gnome
   * @returns {{title: string, lines: string[]}|null} null for a gnome without a job record yet
   */
  cardFor(m) {
    const job = m.job;
    if (!job) return null;
    if (job.colony) return this.colony.cardFor(m);
    if (job.staff) return this.staff.cardFor(m);
    if (job.performer) return this.performers.cardFor(m);
    const occ = OCCUPATIONS[job.occ] ?? null, row = occ ?? RESIDENT, lines = [];
    lines.push(`${m.gnomeName ?? "Gnome"}, ${row.title}`);
    lines.push(`Now: ${this.nowWords(job, occ)}.`);
    if (occ?.place) lines.push(`Works at: ${occ.placeName}${job.place?.indoor ? " (indoors)" : ""}. ${makesLine(job.occ)}.`);
    if (job.occ === "scribe") lines.push(`Books written here: ${job.place.written}.`);
    if (occ?.good && job.occ !== "gardener") lines.push(`On the ${occ.placeName}: ${job.place.stock} ${GOODS[occ.good].plural}.`);
    if (job.occ === "shopkeeper") {
      const s = this.stalls.get(job.place.key);
      if (s) lines.push(`On the stall: ${stockLine(s.stall)}.`, `Sold today: ${s.stall.sold}. Takings: ${s.stall.till} coins.`);
    }
    if (occ && job.made) lines.push(`Done this session: ${job.made}.`);
    lines.push(`"${lineOf(row, job.talks++)}"`);
    return {title: job.tag, lines};
  }

  /** Query. What a gnome is doing, in words. */
  nowWords(job, occ) {
    const env = this.env;
    if (!job.step && job.occ !== "resident") return this.dutyOf(job, occ) === "off" ? "off duty" : "starting its round";
    if (job.step?.go) return `${GO_WORDS[job.step.go]}${job.carry ? `, carrying ${job.n} ${GOODS[job.carry][job.n === 1 ? "name" : "plural"]}` : ""}`;
    if (job.act && job.act !== "idle") return ACT_WORDS[job.act];
    return env.tod >= MARKET_HOURS[1] || job.occ !== "resident" ? "resting" : "looking after the house";
  }

  /**
   * Query. The goods a shopkeeper's stall offers the player, for the trade window.
   * @param {object} m - a shopkeeper
   * @returns {object[]} trades.js style offers with `stall` and `left`
   */
  offersFor(m) {
    if (m.job?.colony) return this.colony.offersFor(m);
    const s = m.job?.occ === "shopkeeper" ? this.stalls.get(m.job.place.key) : null;
    return s ? stallOffers(s.stall, key => ITEM[key] !== undefined) : [];
  }

  /** Query. Books lying at a shopkeeper's stall, as {title, text} for the reader (the last few). */
  readablesFor(m) {
    const s = m.job?.occ === "shopkeeper" ? this.stalls.get(m.job.place.key) : null;
    return s ? s.books.slice(-READ_LAST).map(k => { const b = bookOf(k.author, k.n); return {title: b.title, text: `${b.text}\n\nWritten by ${b.author}, scribe.`}; }) : [];
  }

  /** Command. A trade with a stall is done: the stock moves. */
  tradeDone(offer) {
    const s = [...this.stalls.values()].find(k => k.stall.key === offer.stall?.key);
    if (!s) return;
    if (offer.stall.dir === "sell") sell(s.stall, offer.stall.good);
    else { deliver(s.stall, offer.stall.good, 1); s.stall.till = Math.max(0, s.stall.till - GOODS[offer.stall.good].price); }
  }

  /**
   * Command. Right click on a workplace block: a desk with books on it opens the latest. Returns whether it did.
   * @param {{x: number, y: number, z: number}} t - the block aimed at
   * @returns {boolean}
   */
  use(t) {
    const place = this.places.get(`${t.x},${t.y},${t.z}`);
    if (!place || place.occ !== "scribe" || !place.stock) return false;
    const book = bookOf(place.author, place.given + (place.reads = ((place.reads ?? -1) + 1) % place.stock));
    this.g.emit("vg-note", {title: book.title, text: `${book.text}\n\nWritten by ${book.author}, scribe.`});
    this.g.sound("page_flip", t.x + 0.5, t.y + 1, t.z + 0.5);
    return true;
  }

  /** Query. Counts of the occupations of the gnomes here now (tests and the debug view). @returns {Record<string, number>} */
  census() {
    const out = {};
    for (const m of this.g.mobs.list) if (m.kind === "gnome" && m.job) out[m.job.occ] = (out[m.job.occ] ?? 0) + 1;
    return out;
  }

  /** Command. Frees the sprites and the goods (a world is leaving). */
  dispose() {
    this.colony.dispose();
    this.tags.dispose();
    this.g.renderer.scene.remove(this.group);
    this.material.dispose();
    this.displays.clear();
  }
}

/** The flowers a gardener grows (block ids), in a fixed order. */
const FLOWER_IDS = [ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl];
