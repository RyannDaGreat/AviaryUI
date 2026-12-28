/**
 * What weather does to the game rules:
 *   fires        lightning (or anything) sets a flammable block alight; fire spreads to flammable neighbours, burns the block away and is put out by rain or water
 *   campfires    rain puts out campfires that stand in the open (they become a charred slab) and they light again once it has been dry for a while
 *   shelter      animals and gnomes under open sky look for a spot under a roof or a tree while it rains
 * Block changes here are not saved (`setBlock(..., false)`), like the snow build-up: a column that unloads and comes back is generated afresh.
 */
import {blocks, ID} from "../blocks.js";
import {SURFACE} from "./heightmap.js";
import {drivesOf} from "../alive/drives.js";

/** Fires: seconds of burning (a random value in this range) and the chance per second of spreading to a flammable neighbour. There is no limit on how many burn at once. */
const FIRE_LIFE = [7, 17], FIRE_SPREAD = 0.3;
/**
 * Milliseconds per frame that fire updates may use (about 6% of a 60 fps frame). Why a time budget and not a count: every burning block costs a few block reads and
 * some particles per update, and fire spreads, so with no limit a big blaze would grow the work every frame until the frame rate collapses. With a budget any
 * number of fires can burn; when the budget runs out the rest are updated on the next frames (each gets the time that passed since its last update, so a fire still burns at its own speed).
 */
const FIRE_BUDGET_MS = 1;
/** Seconds between two searches for the nearest fires to light (the search reads every fire; the flicker of the chosen ones is computed every frame). */
const LIGHT_SEARCH_PERIOD = 0.25;
/** Rain puts an exposed fire out with this chance per second at full rain. */
const FIRE_RAIN_OUT = 0.5;
/** Fires further than this from the player stand still (blocks), and the radius of the light a fire throws. At most MAX_FIRE_LIGHTS nearest fires light the scene. */
const FIRE_ACTIVE_RADIUS = 80, FIRE_LIGHT_RADIUS = 9, MAX_FIRE_LIGHTS = 2;
/** Crackle of a burning block: chance per second, the distance (blocks) within which it is rolled at all (further fires are too faint to hear), and the volume. */
const CRACKLE_PER_SECOND = 0.3, CRACKLE_RADIUS = 24, CRACKLE_VOLUME = 0.5;
/** Flame and smoke particles per second per fire, and flame colour (screen values). */
const FLAMES_PER_SECOND = 16, SMOKE_PER_SECOND = 4, FLAME_COLOR = [1, 0.5, 0.12];
/** Campfires: the box searched around the player (half width, half height), seconds between searches, rain needed to douse, and dry seconds before a campfire lights again. */
const CAMPFIRE_BOX = [16, 6], CAMPFIRE_PERIOD = 1.5, DOUSE_RAIN = 0.3, RELIGHT_DRY = 45;
/** Shelter: radius searched around an animal, candidate columns tried, and the lines between creature and spot are tested every this many blocks. */
const SHELTER_RADIUS = 16, SHELTER_TRIES = 64, SHELTER_STEP = 1;

/** Block ids that burn: logs, planks and their slabs and stairs, thatch, fluff, leaves, dry plants. Built once. */
const FLAMMABLE = Uint8Array.from(blocks, d => !d.key.includes("~") && (d.leaf || /(^|_)(log|planks)(_|$)|^thatch|^fluff_|^dry_brush$|^tallgrass$|^fern$|^reed$|^hangvine$|^berry_bush$|^crop_/.test(d.key)) ? 1 : 0);

/** Pure function. Whether a block id burns. @example isFlammable(ID.oak_log) // true */
export const isFlammable = id => id > 0 && FLAMMABLE[id] === 1;

/** The six neighbour steps, up first (fire climbs). */
const STEPS = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];

/**
 * Query. Whether water (any level, or a waterlogged block) lies beside a cell, on any of its six sides.
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world - getBlock gives -1 where nothing is loaded
 * @example touchesWater(world, 4, 30, 9) // true for a log at the edge of a pond
 */
export const touchesWater = (world, x, y, z) => STEPS.some(([dx, dy, dz]) => { const id = world.getBlock(x + dx, y + dy, z + dz); return id > 0 && blocks[id].liquid === "water"; });

/** Fires and their effects for one game. */
export class Fires {
  /** @param {object} game */
  constructor(game) { this.g = game; this.map = new Map(); this.clock = 0; this.queue = []; this.cursor = 0; this.lit = []; this.litAt = -Infinity; }

  /** Command. Forgets every fire (new world). */
  clear() { this.map.clear(); this.queue = []; this.cursor = 0; this.lit = []; this.litAt = -Infinity; }

  /** Query. Number of burning blocks. */
  get count() { return this.map.size; }

  /**
   * Command. Sets the block at (x, y, z) alight when it burns.
   *
   * @returns {boolean} whether a fire started
   */
  ignite(x, y, z) {
    const key = `${x},${y},${z}`, id = this.g.world.getBlock(x, y, z);
    if (this.map.has(key) || !isFlammable(id)) return false;
    this.map.set(key, {key, x, y, z, age: 0, seen: this.clock, life: FIRE_LIFE[0] + Math.random() * (FIRE_LIFE[1] - FIRE_LIFE[0])});
    this.g.sound("fire_ignite", x + 0.5, y + 0.5, z + 0.5, {volume: 0.5});
    return true;
  }

  /**
   * Command. Burns, spreads and puts out the fires near the player, as many as fit in FIRE_BUDGET_MS this frame: a pass walks every fire once
   * (a queue of keys that carries over to the next frame when the budget ends the pass early).
   *
   * @param {number} dt
   * @param {(x: number, y: number, z: number) => number} rainAt - rain strength 0..1 at a point, 0 where it is roofed over
   */
  update(dt, rainAt) {
    this.clock += dt;
    if (this.cursor >= this.queue.length) { this.queue = [...this.map.keys()]; this.cursor = 0; }
    const b = this.g.player.body, start = performance.now();
    while (this.cursor < this.queue.length) {
      const key = this.queue[this.cursor++], f = this.map.get(key);
      if (f && Math.hypot(f.x - b.x, f.z - b.z) <= FIRE_ACTIVE_RADIUS) {
        this.step(f, key, this.clock - f.seen, rainAt);
        f.seen = this.clock;
        if (performance.now() - start > FIRE_BUDGET_MS) break;
      }
    }
  }

  /** Command. One fire lives on for `dt` seconds: the block may have gone, something may put it out, then flames, spread, burning away. */
  step(f, key, dt, rainAt) {
    const w = this.g.world, id = w.getBlock(f.x, f.y, f.z);
    if (!isFlammable(id)) { this.map.delete(key); return; } // the block was broken or changed
    if (touchesWater(w, f.x, f.y, f.z)) { this.putOut(f, key); return; } // water beside the block (poured, flowing, the sea) puts it out
    f.age += dt;
    const rain = rainAt(f.x + 0.5, f.y + 1, f.z + 0.5);
    if (rain > 0.05 && Math.random() < dt * rain * FIRE_RAIN_OUT) { this.putOut(f, key); return; }
    this.emit(f, dt);
    if (Math.random() < dt * CRACKLE_PER_SECOND && Math.hypot(f.x - this.g.player.body.x, f.z - this.g.player.body.z) < CRACKLE_RADIUS) this.g.sound("fire_crackle", f.x + 0.5, f.y + 0.5, f.z + 0.5, {volume: CRACKLE_VOLUME});
    if (f.age > 1.5 && Math.random() < dt * FIRE_SPREAD) {
      const [dx, dy, dz] = STEPS[Math.floor(Math.random() * STEPS.length)];
      this.ignite(f.x + dx, f.y + dy, f.z + dz);
    }
    if (f.age >= f.life) this.burnAway(f, key);
  }

  /** Command. Flame and smoke particles of one fire for this frame. */
  emit(f, dt) {
    const p = this.g.particles;
    for (let n = Math.floor(dt * FLAMES_PER_SECOND + Math.random()); n > 0; n--) p.add([f.x + Math.random(), f.y + 0.4 + Math.random() * 0.6, f.z + Math.random()], [(Math.random() - 0.5) * 0.6, 1.1 + Math.random(), (Math.random() - 0.5) * 0.6], [FLAME_COLOR[0], FLAME_COLOR[1] + Math.random() * 0.4, FLAME_COLOR[2]], 0.12 + Math.random() * 0.08, 0.5 + Math.random() * 0.4, -1.5);
    for (let n = Math.floor(dt * SMOKE_PER_SECOND + Math.random()); n > 0; n--) p.add([f.x + Math.random(), f.y + 1 + Math.random() * 0.5, f.z + Math.random()], [0.2, 0.9, 0.1], [0.3, 0.3, 0.32], 0.2 + Math.random() * 0.12, 1.4 + Math.random(), -0.4);
  }

  /** Command. The block is gone: it burns to nothing. */
  burnAway(f, key) {
    this.g.world.setBlock(f.x, f.y, f.z, 0, false);
    this.g.sim?.notify(f.x, f.y, f.z);
    this.g.particles.chips(f.x, f.y, f.z, [0.12, 0.1, 0.1], 8, 2);
    this.map.delete(key);
  }

  /** Command. Rain puts the fire out: steam, and the block stays. */
  putOut(f, key) {
    this.g.particles.burst([f.x + 0.5, f.y + 0.8, f.z + 0.5], [0.75, 0.78, 0.8], 6, 0.8, 0.18, 0.9, -0.5);
    this.g.sound("steam_hiss", f.x + 0.5, f.y + 0.5, f.z + 0.5, {volume: 0.35});
    this.g.sound("fire_extinguish", f.x + 0.5, f.y + 0.5, f.z + 0.5, {volume: 0.5});
    this.map.delete(key);
  }

  /**
   * Query (refreshes a cache). Dynamic lights [[x, y, z, radius]] of the nearest fires to a point. The nearest fires are searched again every
   * LIGHT_SEARCH_PERIOD seconds (one pass over all fires, keeping the MAX_FIRE_LIGHTS nearest); fires that went out in between are dropped at once.
   */
  lights(eye) {
    if (this.clock >= this.litAt + LIGHT_SEARCH_PERIOD || this.clock < this.litAt) {
      this.litAt = this.clock;
      const near = [];  // [squared distance, fire], nearest first
      for (const f of this.map.values()) {
        const d = (f.x - eye[0]) ** 2 + (f.z - eye[2]) ** 2;
        if (near.length === MAX_FIRE_LIGHTS && d >= near[near.length - 1][0]) continue;
        near.push([d, f]); near.sort((a, c) => a[0] - c[0]);
        if (near.length > MAX_FIRE_LIGHTS) near.pop();
      }
      this.lit = near.map(([, f]) => f);
    }
    return this.lit.filter(f => this.map.get(f.key) === f)
      .map(f => [f.x + 0.5, f.y + 0.7, f.z + 0.5, FIRE_LIGHT_RADIUS * (0.8 + 0.2 * Math.sin(f.age * 17 + f.x))]);
  }
}

/** Campfires in the rain: doused in the open, relit when it has been dry for a while. */
export class Campfires {
  /** @param {object} game */
  constructor(game) { this.g = game; this.timer = 0; this.doused = new Map(); }

  /** Command. Forgets the doused campfires (new world; the world itself is regenerated, so they are lit again). */
  clear() { this.doused.clear(); this.timer = 0; }

  /**
   * Command. Every CAMPFIRE_PERIOD seconds: puts out the campfires in the rain, lights those that have dried.
   *
   * @param {number} dt @param {number} rain - rain strength at the player 0..1 @param {number} clock - seconds on the weather clock
   * @param {(x: number, y: number, z: number) => boolean} exposed - whether a point is open to the sky
   */
  update(dt, rain, clock, exposed) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = CAMPFIRE_PERIOD;
    const g = this.g, w = g.world, b = g.player.body;
    if (rain > DOUSE_RAIN) {
      const px = Math.floor(b.x), py = Math.floor(b.y), pz = Math.floor(b.z);
      for (let y = py - CAMPFIRE_BOX[1]; y <= py + CAMPFIRE_BOX[1]; y++) for (let z = pz - CAMPFIRE_BOX[0]; z <= pz + CAMPFIRE_BOX[0]; z++) for (let x = px - CAMPFIRE_BOX[0]; x <= px + CAMPFIRE_BOX[0]; x++) {
        if (w.getBlock(x, y, z) !== ID.campfire || !exposed(x + 0.5, y + 1, z + 0.5)) continue;
        w.setBlock(x, y, z, ID.basalt_slab, false);
        this.doused.set(`${x},${y},${z}`, {x, y, z, since: clock});
        g.particles.burst([x + 0.5, y + 0.6, z + 0.5], [0.8, 0.82, 0.85], 10, 1.1, 0.2, 1.1, -0.6);
        g.sound("steam_hiss", x + 0.5, y + 0.5, z + 0.5, {volume: 0.6});
      }
    }
    for (const [key, c] of this.doused) {
      const id = w.getBlock(c.x, c.y, c.z);
      if (id !== ID.basalt_slab && id !== -1) { this.doused.delete(key); continue; } // the player replaced it
      if (id === ID.basalt_slab && rain < 0.05 && clock - c.since > RELIGHT_DRY) {
        w.setBlock(c.x, c.y, c.z, ID.campfire, false);
        g.particles.burst([c.x + 0.5, c.y + 0.5, c.z + 0.5], [1, 0.6, 0.2], 8, 1.2, 0.12, 0.7, -1);
        this.doused.delete(key);
      }
    }
  }
}

/**
 * Query. A spot under a roof (or a tree) near a creature, or null: a standing place (solid below, two open cells) with something that stops rain above it,
 * reached by a straight line the creature can walk.
 *
 * @param {object} world - `getBlock`
 * @param {object} heightmap - `columnAt(x, z)` -> {top, kind}
 * @param {{x: number, y: number, z: number}} body - the creature's feet
 * @param {boolean} roofOnly - skip leaves (gnomes want a building)
 * @param {() => number} [rand]
 * @returns {number[]|null} [x, z] of the spot's middle
 */
export function shelterSpot(world, heightmap, body, roofOnly, rand = Math.random) {
  const open = (x, y, z) => { const id = world.getBlock(x, y, z); return id === 0 || (id > 0 && !blocks[id].solid && blocks[id].liquid === null); };
  const solid = (x, y, z) => { const id = world.getBlock(x, y, z); return id > 0 && blocks[id].solid; };
  let best = null, bestDistance = Infinity;
  for (let n = 0; n < SHELTER_TRIES; n++) {
    const a = rand() * Math.PI * 2, r = 2 + Math.sqrt(rand()) * (SHELTER_RADIUS - 2);
    const x = Math.floor(body.x + Math.cos(a) * r), z = Math.floor(body.z + Math.sin(a) * r);
    const col = heightmap.columnAt(x, z);
    if (col.top < body.y + 3 || col.kind === SURFACE.WATER || (roofOnly && col.kind === SURFACE.LEAF)) continue; // cheap test first: something must stand above a head
    let floorY = null;
    for (let y = Math.floor(body.y) + 2; y >= Math.floor(body.y) - 3; y--) if (solid(x, y - 1, z) && open(x, y, z) && open(x, y + 1, z)) { floorY = y; break; }
    if (floorY === null || col.top < floorY + 3) continue; // nothing above, or the roof is not above this level
    const dist = Math.hypot(x + 0.5 - body.x, z + 0.5 - body.z);
    if (dist >= bestDistance) continue;
    let clear = true;
    for (let s = 1; s * SHELTER_STEP < dist && clear; s++) {
      const px = Math.floor(body.x + (x + 0.5 - body.x) * s * SHELTER_STEP / dist), pz = Math.floor(body.z + (z + 0.5 - body.z) * s * SHELTER_STEP / dist);
      clear = open(px, Math.floor(body.y), pz) && open(px, Math.floor(body.y) + 1, pz);
    }
    if (clear) { best = [x + 0.5, z + 0.5]; bestDistance = dist; }
  }
  return best;
}

/**
 * Command. Gives the creatures near the player that want shelter (alive/drives.js `drives.shelter`) a dry spot while it is wet
 * (`m.spots.shelter`), and takes it away when it is over. Their goal owner (alive/drives.js) sends them there and back.
 *
 * @param {object} game @param {boolean} wet - whether weather is bad enough to seek cover
 */
export function updateShelter(game, wet) {
  const world = game.world, heightmap = game.weather.heightmap, p = game.player.body;
  for (const m of game.mobs.list) {
    const wants = drivesOf(m).shelter;
    if (!wants) continue;
    if (Math.hypot(m.body.x - p.x, m.body.z - p.z) > FIRE_ACTIVE_RADIUS) continue;
    if (!wet) { m.spots.shelter = null; continue; }
    const here = heightmap.columnAt(Math.floor(m.body.x), Math.floor(m.body.z));
    if (m.body.y + 2 < here.top && here.kind !== SURFACE.WATER) continue; // already under something
    const spot = shelterSpot(world, heightmap, m.body, wants === "roof");
    if (!spot) continue;
    m.spots.shelter = spot; m.state = "idle"; m.timer = 0;
  }
}
