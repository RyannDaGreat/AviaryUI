/**
 * The Moon's static electricity at run time (rules in staticrules.js). One per game, owned by Space (`space.static`). Where Dust is on (the Moon, on
 * foot) it
 * - lets bare metal near the player spark: small blue bolts jump off metal blocks in the world and off the hull of a spaceship (the charge is
 *   always a little and rises with a dust storm), with a faint tick;
 * - in a storm sparks the player's own suit with bits that crawl round the view, and hums the metal.
 *
 * Cost: nothing while off. While on, per frame: the expected sparks are a fraction of one (SPARK_RATE per second), each tries at most SPARK_TRIES random
 * cells in a small box round the player (one block lookup each) or one random cell of a ship's shell, and draws a bolt of at most BOLT_SPECKS sprites
 * in the shared pool (effects/sprites.js), each living a fraction of a second.
 *
 * Nothing here is saved.
 */
import {blocks} from "../blocks.js";
import {SHAPE} from "../effects/sprites.js";
import {chargeOf, sparkCount, suitRate, isMetal, boltPoints, HUM_FROM, HUM_GAP, SPARK_REACH, SPARK_REACH_UP, SPARK_REACH_DOWN, SHIP_REACH, SHIP_SHARE, BOLT_SPECKS, BOLT_LENGTH} from "./staticrules.js";

/** Random cells tried to find a metal block for one spark (a bound on the lookups per spark, a hundred a second at most; most cells near the player are air or rock). */
const SPARK_TRIES = 48;
/** Look of a spark: colour (screen values, blue-white), a speck's size range (blocks), its life range (seconds), peak opacity. */
const SPARK_RGB = [0.6, 0.82, 1], SPECK_SIZE = [0.04, 0.08], SPECK_LIFE = [0.1, 0.28], SPECK_ALPHA = 1;
/** The suit's bits: how far from the eye they appear (blocks, a range), size, life, the speed they crawl at. */
const SUIT_RING = [0.55, 1.1], SUIT_SIZE = [0.025, 0.05], SUIT_LIFE = [0.15, 0.4], SUIT_SPEED = 0.8;
/** Loudest tick (volume 0..1) of a spark at the player, and the distance (blocks) it fades out by. */
const TICK_VOLUME = 0.35, TICK_REACH = 10;
/** The ship's faces a bolt can leave along (the cell's six neighbours). */
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const rand = ([a, b]) => a + Math.random() * (b - a);
const spawnCount = expected => Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);

export class StaticFx {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.reset();
  }

  /** Command. Forgets everything about the last world. */
  reset() { this.sparks = 0; this.hum = 0; this.suitCarry = 0; this.last = null; }

  /** Command. One game step. */
  update(dt) {
    const g = this.g, dust = g.space.dust;
    if (!dust.on || (g.space.radiation.exposure === 0 && g.space.ship === null)) return; // under a roof and off the ship: nothing to draw
    const storm = dust.level, charge = chargeOf(storm);
    for (let n = spawnCount(sparkCount(charge, dt)); n > 0; n--) this.spark();
    this.suit(dt, storm);
    this.hum -= dt;
    if (storm >= HUM_FROM && this.hum <= 0 && this.last) { this.hum = HUM_GAP * (0.7 + Math.random() * 0.6); g.sound("moon_static_hum", ...this.last, {volume: 0.25 + 0.4 * storm}); }
  }

  /** Command. One spark: off a spaceship's hull when one is near (half the tries), else off a metal block in a small box round the player. */
  spark() {
    const g = this.g, b = g.player.body, ship = this.nearShip(b);
    const from = (ship && Math.random() < SHIP_SHARE ? this.shipSpot(ship) : null) ?? this.worldSpot(b);
    if (!from) return;
    const dir = from.dir, points = boltPoints(from.at, dir, rand(BOLT_LENGTH), Math.round(rand(BOLT_SPECKS)), Math.random);
    for (const p of points) g.fx.sprites.add({p, v: [0, 0, 0], rgb: SPARK_RGB, alpha: SPECK_ALPHA, size: rand(SPECK_SIZE), life: rand(SPECK_LIFE), shape: SHAPE.PIXEL});
    this.sparks++;
    this.last = from.at;
    const reach = Math.hypot(from.at[0] - b.x, from.at[1] - b.y, from.at[2] - b.z);
    if (reach < TICK_REACH) g.sound("moon_spark", ...from.at, {volume: TICK_VOLUME * (1 - reach / TICK_REACH)});
  }

  /** Query. The spaceship near the player (its hull within SHIP_REACH blocks), or null. */
  nearShip(b) {
    for (const asm of this.g.assemblies?.list ?? []) if (asm.kind === "spaceship" && Math.hypot(asm.pos[0] - b.x, asm.pos[2] - b.z) < SHIP_REACH) return asm;
    return null;
  }

  /** Query. A random metal cell of a ship's shell with a bolt leaving along one face: {at, dir} in world coordinates, or null (that cell was not metal). */
  shipSpot(asm) {
    const shell = asm.shellCells(), i = Math.floor(Math.random() * shell.length / 4) * 4;
    if (shell.length === 0 || !isMetal(blocks[shell[i + 3]])) return null;
    const face = FACES[Math.floor(Math.random() * FACES.length)], local = [shell[i] + 0.5 + face[0] * 0.5, shell[i + 1] + 0.5 + face[1] * 0.5, shell[i + 2] + 0.5 + face[2] * 0.5];
    return {at: asm.toWorld(local), dir: asm.dirToWorld(face)};
  }

  /** Query. A random metal block of the world near the player with air next to it: {at, dir}, or null. */
  worldSpot(b) {
    const w = this.g.world;
    for (let t = 0; t < SPARK_TRIES; t++) {
      const x = Math.floor(b.x + (Math.random() * 2 - 1) * SPARK_REACH), y = Math.floor(b.y + (Math.random() * (SPARK_REACH_UP + SPARK_REACH_DOWN) - SPARK_REACH_DOWN)), z = Math.floor(b.z + (Math.random() * 2 - 1) * SPARK_REACH);
      if (!isMetal(blocks[w.getBlock(x, y, z)])) continue;
      const first = Math.floor(Math.random() * FACES.length), face = FACES.map((_, k) => FACES[(first + k) % FACES.length]).find(f => w.getBlock(x + f[0], y + f[1], z + f[2]) === 0); // a random open face: only open faces spark
      if (!face) continue;
      return {at: [x + 0.5 + face[0] * 0.5, y + 0.5 + face[1] * 0.5, z + 0.5 + face[2] * 0.5], dir: face};
    }
    return null;
  }

  /** Command. In a storm the player's suit throws bits that crawl round the view, the hair-stand of a charged suit. */
  suit(dt, storm) {
    this.suitCarry += suitRate(storm) * dt;
    const g = this.g, e = g.player.eye;
    for (let n = Math.floor(this.suitCarry); n > 0; n--) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), d = rand(SUIT_RING);
      g.fx.sprites.add({p: [e[0] + Math.cos(a) * r * d, e[1] + u * d * 0.6, e[2] + Math.sin(a) * r * d], v: [(Math.random() - 0.5) * SUIT_SPEED, (Math.random() - 0.5) * SUIT_SPEED, (Math.random() - 0.5) * SUIT_SPEED], rgb: SPARK_RGB, alpha: SPECK_ALPHA, size: rand(SUIT_SIZE), life: rand(SUIT_LIFE), shape: SHAPE.PIXEL});
    }
    this.suitCarry %= 1;
  }
}
