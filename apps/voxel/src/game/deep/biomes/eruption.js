/**
 * The Magma Chamber erupts (owner msg 301/294: "eruptions"). While the player is inside the chamber the crater goes through the same cycle over and over, driven by the play clock:
 *
 *   quiet (most of the cycle)  ->  tell (the floor rumbles, the view trembles harder, dust falls)  ->  blast (a fountain of lava over the crater and lava bombs:
 *   each one marks where it will land with a ring of embers for its whole flight, then hits)
 *
 * A bomb that lands within ERUPT.radius of the player hurts ("lava_bomb" is a heat cause: the Ash Mantle and the Obsidian Mantle cut it) and pushes them away. The way to live is to read
 * the markers and step out of them.
 *
 * A bomb's aim is a pure function of the cycle and its number, so the same play time gives the same arc. Besides the bombs in the air there is no state.
 * game.js makes one per world (`game.eruption`) and calls `update` every frame; it does nothing outside the chamber (it reads the biome four times a second, like the probe).
 */
import {hash3, rand01} from "../../noise.js";
import {worldBiomeAt, blobsOfBiome, BIOMES} from "./index.js";
import {warpFor, warpedOrigin} from "./field.js";
import {AIR} from "./kit.js";
import {makeLens, D as LAYOUT} from "./magma_layout.js";
import {isTargetable} from "../../targeting.js";

/**
 * The cycle, in seconds: `lead` of play before the first tell (a visitor gets to look around), then every `period` a `tell` (the warning) and a `blast` (the eruption), quiet for the rest.
 * Bombs: `count` per blast, one every `every` seconds from the blast's start, `flight` seconds in the air, `arc` the height (blocks) the flight's top rises over a straight line,
 * `aim` how far (blocks) round the player a bomb is aimed, `radius` the blast, `damage` (half hearts before armour), `knock` the push, `tag` the hurt cause (armor/wear.js HEAT_CAUSES).
 * Shake strengths (0..1, game.js shakeView): `shake` the least and the most of the tell, `blastShake` at a launch. `markEvery` seconds between the puffs of a landing marker, `fountainEvery`
 * between the puffs of the fountain, `sound` the sounds used (the Fire Elemental's, bestiary/underground/sounds_elemental.js).
 */
export const ERUPT = {biome: "magma_chamber", lead: 20, period: 90, tell: 7, blast: 6, count: 6, every: 0.9, flight: 2.4, arc: 18, aim: 14, radius: 3.2, damage: 7, knock: 8, tag: "lava_bomb",
  shake: [0.04, 0.2], blastShake: 0.3, markEvery: 0.2, fountainEvery: 0.07, sound: {tell: "ug_elem_cast", launch: "ug_elem_fireball", land: "ug_elem_stomp"}};
/** Colours (linear rgb): the lava of the fountain and the bombs, the glow of a landing marker, the dust that falls in the tell. */
const LAVA_RGB = [1, 0.42, 0.08], MARK_RGB = [1, 0.18, 0.05], DUST_RGB = [0.38, 0.3, 0.26];
/** Particle numbers (count, speed, size, life): a puff of the fountain, a marker puff, a landing, a puff of dust; the ring of a marker has MARK_SPOKES spots; gravity of lava particles; size and life of a bomb's trail. */
const FOUNTAIN = [4, 24, 1, 2.6], MARK = [1, 1.2, 0.45, 0.5], LANDING = [24, 9, 0.7, 1.2], DUST = [3, 0.6, 0.25, 1.2], MARK_SPOKES = 8, LAVA_GRAVITY = 14, TRAIL_SIZE = 1.2, TRAIL_LIFE = 0.8; // a particle is a world-size square: a block-size blob reads from across the dome
/** Hash salts of a bomb's aim (angle and distance). */
const SALT = {angle: 7711, dist: 7712};
/** A landing marker is looked for on the ground from this far over the player's feet down to this far under them (blocks), and the blast reaches this far up and down from the marker. */
const GROUND_UP = 12, GROUND_DOWN = 30, BLAST_HEIGHT = 2.5;
/** The tell's dust falls from this high over the player (blocks), within this far round them. */
const DUST_HEIGHT = 8, DUST_SPREAD = 10;

/**
 * Pure function. Where in the cycle a play time is: the cycle number, the phase and the seconds into it. Before `lead` it is quiet.
 *
 * @param {number} time - seconds of play @param {typeof ERUPT} [E]
 * @returns {{cycle: number, phase: "quiet"|"tell"|"blast", t: number}}
 * @example phaseAt(0).phase // "quiet"
 * @example phaseAt(ERUPT.lead + 1) // {cycle: 0, phase: "tell", t: 1}
 * @example phaseAt(ERUPT.lead + ERUPT.tell + 2) // {cycle: 0, phase: "blast", t: 2}
 * @example phaseAt(ERUPT.lead + ERUPT.period + 1).cycle // 1
 */
export function phaseAt(time, E = ERUPT) {
  if (time < E.lead) return {cycle: 0, phase: "quiet", t: time};
  const cycle = Math.floor((time - E.lead) / E.period), local = time - E.lead - cycle * E.period;
  if (local < E.tell) return {cycle, phase: "tell", t: local};
  return local < E.tell + E.blast ? {cycle, phase: "blast", t: local - E.tell} : {cycle, phase: "quiet", t: local - E.tell - E.blast};
}

/**
 * Pure function. The strength (0..1) of the view's tremble at a moment: none when quiet, rising from the least of `shake` to the most through the tell, and the most in the blast.
 *
 * @example trembleAt({phase: "quiet", t: 3}) // 0
 * @example trembleAt({phase: "tell", t: ERUPT.tell}) // 0.2
 */
export function trembleAt({phase, t}, E = ERUPT) {
  const [least, most] = E.shake;
  return phase === "quiet" ? 0 : phase === "tell" ? least + (most - least) * Math.min(1, t / E.tell) : most;
}

/**
 * Pure function. Where bomb `i` of a cycle is aimed: a point round the player (distance up to `aim`, an angle) from hashes of the world seed, the cycle and the number. The first
 * bomb is aimed at the player's own spot, so a player who stands still is hit.
 *
 * @param {number} seed @param {number} cycle @param {number} i - bomb number (0 to count - 1) @param {number} px @param {number} pz - the player's cell
 * @returns {{x: number, z: number}} world cell
 * @example aimAt(1, 0, 0, 10.5, 20.5) // {x: 10.5, z: 20.5}
 * @example Math.hypot(aimAt(1, 0, 3, 0, 0).x, aimAt(1, 0, 3, 0, 0).z) <= ERUPT.aim // true
 */
export function aimAt(seed, cycle, i, px, pz, E = ERUPT) {
  if (i === 0) return {x: px, z: pz};
  const angle = rand01(hash3(seed, cycle, i, SALT.angle)) * 2 * Math.PI, dist = Math.sqrt(rand01(hash3(seed, cycle, i, SALT.dist))) * E.aim;
  return {x: px + Math.cos(angle) * dist, z: pz + Math.sin(angle) * dist};
}

/**
 * Pure function. The position of a bomb in flight at share `u` (0..1) of its flight: a straight line from the launch to the landing with a parabola of height `arc` over it.
 *
 * @param {number[]} from - [x, y, z] @param {number[]} to - [x, y, z] @param {number} u
 * @returns {number[]} [x, y, z]
 * @example bombAt([0, 10, 0], [10, 0, 0], 0.5, 18) // [5, 28, 0]
 * @example bombAt([0, 10, 0], [10, 0, 0], 1, 18) // [10, 0, 0]
 */
export const bombAt = (from, to, u, arc = ERUPT.arc) => from.map((v, k) => v + (to[k] - v) * u + (k === 1 ? 4 * arc * u * (1 - u) : 0));

/**
 * Pure function. Whether a landing at (bx, bz) with feet at height by hurts a player whose feet are at (px, py, pz): within `radius` across and BLAST_HEIGHT up or down.
 *
 * @example bombHits([0, 0, 0], [2, 1, 0]) // true
 * @example bombHits([0, 0, 0], [5, 0, 0]) // false
 * @example bombHits([0, 0, 0], [0, 6, 0]) // false
 */
export const bombHits = ([bx, by, bz], [px, py, pz], E = ERUPT) => Math.hypot(px - bx, pz - bz) <= E.radius && Math.abs(py - by) <= BLAST_HEIGHT;

/**
 * Query (reads the blob hashes and the warp noise). The chamber lens nearest to a world cell: its middle in the world and the height of the crater's lava, or null.
 *
 * @param {number} seed @param {number} x @param {number} z
 * @returns {{x: number, z: number, y: number}|null} the crater (world cell and the height of its lava)
 */
export function craterNear(seed, x, z) {
  const code = BIOMES.findIndex(b => b.id === ERUPT.biome) + 1, [b] = code ? blobsOfBiome(seed, code, x, z, 1) : [];
  if (!b) return null;
  const [cx, cz] = warpedOrigin(warpFor(seed), b.x, b.z), lens = makeLens({x: cx, z: cz, r: b.r, y: b.y, h: b.h});
  return {x: lens.x + 0.5, z: lens.z + 0.5, y: lens.mid + LAYOUT.craterLava + 1};
}

/** Command (keeps state). The eruption of a world: the cycle, the fountain and the bombs in the air. */
export class Eruption {
  /** @param {object} game - the Game (world, player, particles, sound, shakeView, hurtPlayer, playTime) */
  constructor(game) {
    this.g = game; this.clock = 0; this.inside = false; this.crater = null; this.bombs = []; this.launched = -1; this.cycle = -1; this.told = false; this.fountainT = 0; this.dustT = 0; this.readT = 0;
  }

  /** Command. Reads whether the player is in the chamber (and where its crater is) four times a second. */
  read(dt) {
    this.readT -= dt;
    if (this.readT > 0) return;
    this.readT = 0.25;
    const g = this.g, b = g.player.body, hit = worldBiomeAt(g.world.terrain, b.x, b.y, b.z);
    this.inside = hit?.biome.id === ERUPT.biome;
    if (this.inside && (!this.crater || Math.hypot(this.crater.x - b.x, this.crater.z - b.z) > 400)) this.crater = craterNear(g.world.terrain.seed, b.x, b.z);
    if (!this.inside) this.bombs.length = 0;
  }

  /** Command. One frame: the tell's rumble and dust, the blast's fountain and launches, the bombs in the air, their markers and their landings. */
  update(dt) {
    const g = this.g;
    this.read(dt);
    if (!this.inside || !this.crater) return;
    const time = g.playTime, now = phaseAt(time), p = g.player.body, cr = this.crater;
    g.shakeView(trembleAt(now));
    if (now.cycle !== this.cycle) { this.cycle = now.cycle; this.launched = -1; this.told = false; }
    if (now.phase === "tell") {
      if (!this.told) { this.told = true; g.sound(ERUPT.sound.tell, p.x, p.y, p.z); g.say("The ground starts to shake"); }
      if ((this.dustT -= dt) <= 0) { this.dustT = ERUPT.markEvery; this.dust(p); }
    }
    if (now.phase === "blast") {
      if ((this.fountainT -= dt) <= 0) { this.fountainT = ERUPT.fountainEvery; this.fountain(cr); }
      while (this.launched + 1 < ERUPT.count && now.t >= (this.launched + 1) * ERUPT.every) this.launch(++this.launched, cr, p, now.cycle, time);
    }
    this.fly(dt, time, p);
  }

  /** Command. Dust falling round the player from the roof. */
  dust(p) {
    const pt = this.g.particles;
    for (let k = 0; k < DUST[0]; k++) pt.add([p.x + (Math.random() - 0.5) * 2 * DUST_SPREAD, p.y + DUST_HEIGHT, p.z + (Math.random() - 0.5) * 2 * DUST_SPREAD], [0, -DUST[1], 0], DUST_RGB, DUST[2], DUST[3], 0);
  }

  /** Command. A puff of the fountain over the crater: lava thrown up and out. */
  fountain(cr) {
    const [n, speed, size, life] = FOUNTAIN, pt = this.g.particles;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 2 * Math.PI, out = Math.random() * speed * 0.35;
      pt.add([cr.x, cr.y, cr.z], [Math.cos(a) * out, speed * (0.6 + Math.random() * 0.7), Math.sin(a) * out], LAVA_RGB, size * (0.7 + Math.random() * 0.6), life * (0.7 + Math.random() * 0.6), LAVA_GRAVITY);
    }
  }

  /** Command. Launches bomb `i`: aims it, finds the ground there and starts its flight. A shake and the launch sound. */
  launch(i, cr, p, cycle, time) {
    const g = this.g, aim = aimAt(g.world.terrain.seed, cycle, i, p.x, p.z), y = this.groundAt(aim.x, p.y, aim.z);
    if (y === null || !isTargetable(g.player)) return; // the bombs fall round the player: none for one who is not a target
    this.bombs.push({from: [cr.x, cr.y, cr.z], to: [aim.x, y, aim.z], born: time, markT: 0});
    g.sound(ERUPT.sound.launch, cr.x, cr.y, cr.z);
    g.shakeView(ERUPT.blastShake);
  }

  /** Query (reads blocks). The height of the first solid or lava cell under (x, z), from GROUND_UP over `y` down to GROUND_DOWN under it: the cell's top. Null when there is none. */
  groundAt(x, y, z) {
    const w = this.g.world, cx = Math.floor(x), cz = Math.floor(z);
    for (let cy = Math.floor(y) + GROUND_UP; cy > y - GROUND_DOWN; cy--) if (w.getBlock(cx, cy, cz) !== AIR) return cy + 1;
    return null;
  }

  /** Command. Moves every bomb: its trail while it flies, the ring of embers at its landing, and the landing (the blast, the hurt, the shake, the burst) when its flight is over. */
  fly(dt, time, p) {
    const g = this.g, pt = g.particles;
    for (const b of [...this.bombs]) {
      const u = (time - b.born) / ERUPT.flight, at = bombAt(b.from, b.to, Math.min(1, u));
      if (u < 1) {
        pt.add(at, [0, 0, 0], LAVA_RGB, TRAIL_SIZE, TRAIL_LIFE, 0);
        if ((b.markT -= dt) <= 0) { b.markT = ERUPT.markEvery; this.mark(b); }
        continue;
      }
      this.bombs.splice(this.bombs.indexOf(b), 1);
      const [x, y, z] = b.to, [n, speed, size, life] = LANDING;
      for (let k = 0; k < n; k++) { const a = Math.random() * 2 * Math.PI, s = speed * Math.random(); pt.add([x, y + 0.3, z], [Math.cos(a) * s, 2 + Math.random() * speed * 0.7, Math.sin(a) * s], LAVA_RGB, size, life, LAVA_GRAVITY); }
      g.sound(ERUPT.sound.land, x, y, z);
      g.shakeView(Math.max(0, ERUPT.blastShake - Math.hypot(p.x - x, p.z - z) / 60));
      if (bombHits(b.to, [p.x, p.y, p.z])) g.hurtPlayer(ERUPT.damage, x, z, ERUPT.knock, ERUPT.tag);
    }
  }

  /** Command. A puff of embers round the landing spot, on the ring of the blast (the player reads where to stand from it). */
  mark(b) {
    const [x, y, z] = b.to, pt = this.g.particles, [n, speed, size, life] = MARK;
    for (let k = 0; k < MARK_SPOKES; k++) {
      const a = (k / MARK_SPOKES) * 2 * Math.PI + b.born;
      for (let j = 0; j < n; j++) pt.add([x + Math.cos(a) * ERUPT.radius, y + 0.2, z + Math.sin(a) * ERUPT.radius], [0, speed, 0], MARK_RGB, size, life, 0);
    }
  }
}
