/**
 * The books on their pedestals. A pedestal block (bookstand.js) is only the stand; this puts a book rig (bookrig.js) on each stand of every
 * loaded column, so the book can turn toward you as you come near and open on its hinge when you use it. Books are rare (a handful in a
 * world), so one small rig each is cheap: they share geometry and atlas, and a book at rest does no work. Which stands exist is found when a
 * column is ready and kept up by block changes, never by scanning the world every frame.
 */
import * as THREE from "three";
import {blocks} from "../blocks.js";
import {BookRig} from "./bookrig.js";
import {REST_Y} from "./bookstand.js";

/** A rig unit is a sixteenth of a block. */
const UNIT = 1 / 16;
/** A book turns to face you from this far (blocks), and how fast (per second, as a share of the angle left). */
const FACE_RANGE = 12, FACE_RATE = 4;
/** Seconds between two light samples, and the least light a book is drawn in (0..1). */
const LIGHT_PERIOD = 0.4, MIN_LIGHT = 0.14, SKY_FLOOR = 0.15;
/**
 * A book on a stand wakes when you come this near (blocks): it opens slowly (a share of the normal opening speed), rises this high (blocks)
 * and bobs a little, and settles shut again when you leave.
 */
const WAKE_RANGE = 4.5, WAKE_SPEED = 0.35, FLOAT_LIFT = 0.1, BOB_HEIGHT = 0.015, BOB_RATE = 1.7;

/** Query (memoised). Block ids of the stands: 1 per id. */
let table = null;
const standTable = () => table ??= Uint8Array.from(blocks, d => d?.bookStand ? 1 : 0);

/**
 * Pure function. The yaw that turns a book's tail (+z of the rig) toward a point, so its text reads upright from there.
 *
 * @param {number} dx - point minus book, x
 * @param {number} dz - point minus book, z
 * @returns {number} radians about y
 *
 * @example faceYaw(0, 1) // 0
 * @example faceYaw(1, 0) // Math.PI / 2
 */
export const faceYaw = (dx, dz) => Math.atan2(dx, dz);

/**
 * Pure function. The shortest signed turn from one angle to another.
 *
 * @example turnBetween(0, Math.PI / 2) // Math.PI / 2
 * @example turnBetween(3, -3) // 2 * Math.PI - 6
 */
export const turnBetween = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class BookStands {
  /**
   * @param {object} game - the Game (world, renderer.scene)
   */
  constructor(game) {
    this.g = game;
    /** @type {Map<string, {rig: BookRig, x: number, y: number, z: number, yaw: number}>} "x,y,z" of the stand to its book */
    this.books = new Map();
    this.group = new THREE.Group();
    game.renderer.scene.add(this.group);
    this.lightT = 0;
    const world = game.world;
    world.on("ready", col => this.scan(col));
    world.on("unload", col => this.unload(col));
    world.on("block", (x, y, z, oldId, newId) => this.onBlock(x, y, z, oldId, newId));
    for (const col of world.columns.values()) if (col.ready) this.scan(col);
  }

  /** Command. Puts a book on every stand of a column. */
  scan(col) {
    col.forEachWhere(standTable(), (id, lx, y, lz) => this.add(col.cx * 16 + lx, y, col.cz * 16 + lz, id));
  }

  /** Command. Takes the books of a column that went away. */
  unload(col) {
    for (const [key, b] of this.books) if ((b.x >> 4) === col.cx && (b.z >> 4) === col.cz) this.remove(key);
  }

  /** Command. A block changed: a stand that appeared gets its book, one that is gone loses it. */
  onBlock(x, y, z, oldId, newId) {
    const key = `${x},${y},${z}`;
    if (this.books.has(key) && !blocks[newId]?.bookStand) this.remove(key);
    if (blocks[newId]?.bookStand) { this.remove(key); this.add(x, y, z, newId); }
  }

  /** Command (allocates). The book on one stand. */
  add(x, y, z, id) {
    const key = `${x},${y},${z}`;
    if (this.books.has(key)) return;
    const rig = new BookRig(blocks[id].bookStand), p = this.g.player.body, yaw = faceYaw(p.x - (x + 0.5), p.z - (z + 0.5));
    rig.group.scale.setScalar(UNIT);
    rig.group.position.set(x + 0.5, y + REST_Y * UNIT, z + 0.5); rig.group.rotation.y = yaw;
    this.group.add(rig.group);
    this.books.set(key, {rig, x, y, z, yaw, baseY: rig.group.position.y});
  }

  /** Command. Frees one book. */
  remove(key) {
    const b = this.books.get(key);
    if (!b) return;
    this.group.remove(b.rig.group); b.rig.dispose(); this.books.delete(key);
  }

  /** Query. The book on the stand at a block, or undefined. */
  at(x, y, z) { return this.books.get(`${x},${y},${z}`)?.rig; }

  /** Command. Closes every book that is open. */
  closeAll() { for (const {rig} of this.books.values()) rig.setTarget(0); }

  /**
   * Command. One frame: books near you that are shut turn to face you, every book moves on its opening, and every 0.4 s each is dimmed by the light on its stand.
   * @param {number} dt - seconds
   */
  update(dt) {
    const p = this.g.player.body, relight = (this.lightT -= dt) <= 0, turn = Math.min(1, dt * FACE_RATE);
    if (relight) this.lightT = LIGHT_PERIOD;
    const reading = this.g.ages.reading?.rig;
    for (const b of this.books.values()) {
      const dx = p.x - (b.x + 0.5), dz = p.z - (b.z + 0.5), dist = Math.hypot(dx, dz);
      if (b.rig === reading) b.rig.speed = 1; // a book being read opens at the normal speed
      else { b.rig.speed = WAKE_SPEED; b.rig.setTarget(dist < WAKE_RANGE ? 1 : 0); }
      if (dist < FACE_RANGE) { b.yaw += turnBetween(b.yaw, faceYaw(dx, dz)) * turn; b.rig.group.rotation.y = b.yaw; }
      b.rig.update(dt);
      if (b.rig.open > 0) b.rig.group.position.y = b.baseY + b.rig.open * (FLOAT_LIFT + BOB_HEIGHT * Math.sin(b.rig.clock * BOB_RATE));
      else b.rig.group.position.y = b.baseY;
      if (relight) b.rig.light(this.lightOf(b));
    }
  }

  /** Query. 0..1 light on a stand: the brighter of sky (by the day) and block light. */
  lightOf(b) {
    const l = this.g.world.getLight(b.x, b.y + 1, b.z), day = this.g.renderer.uniforms.uDay.value, sky = SKY_FLOOR + (1 - SKY_FLOOR) * day;
    return Math.min(1, Math.max(MIN_LIGHT, Math.max(l.sky * sky, l.block) / 15));
  }

  dispose() {
    for (const key of [...this.books.keys()]) this.remove(key);
    this.group.parent?.remove(this.group);
  }
}
