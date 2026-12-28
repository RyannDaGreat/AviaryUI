/**
 * Icicles (agents/plans/dungeons.md section 4, Frost Catacomb): an icicle hanging over the player's column cracks and trembles for
 * ICICLE_TELL seconds, then falls straight down under gravity and shatters on the floor, hurting whoever stands in its column when it lands.
 * Anyone who keeps walking is past it: in the tell alone a walker covers 2.6 blocks. It grows back after ICICLE_REGROW seconds when its cell is
 * empty. The falling icicle is a non-colliding assembly of the icicle block, so it looks like the block it was. Temporary changes are not
 * recorded as edits (world.setBlock record false), so a save never keeps a fallen icicle.
 */
import {ID} from "../../blocks.js";
import {trapOf, solidAt} from "./table.js";
import {cellKey} from "../geometry.js";
import {IDENTITY_QUAT} from "../../assembly/math.js";
import {ICICLE_TELL, ICICLE_DAMAGE, ICICLE_REGROW, GRAVITY, TALL_H} from "../constants.js";
import {isTargetable} from "../../targeting.js";

/** Rows over the player's head searched for an icicle: the tallest room's ceiling (TALL_H air rows, the icicle hangs in the top one). */
const REACH = TALL_H + 1;
/** Ice dust while one trembles, and the shards when it shatters: colour, count, speed, size, life, lift (game.particles.burst). */
const TREMBLE = [[0.86, 0.94, 1.0], 2, 0.4, 0.05, 0.4, -0.5], SHATTER = [[0.82, 0.92, 1.0], 18, 3, 0.08, 0.7, 1.5];
/** Seconds between two puffs of ice dust while one trembles. */
const DUST_EVERY = 0.12;
/** How near (blocks, across) the falling tip must pass the body's middle to hit it: half a block plus half the body. */
const HIT_REACH = 0.5;

export class Icicles {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.list = new Map(); // key -> {x, y, z, state: "tremble" | "fall" | "gone", t, dust, fy, vy, asm}
  }

  /** Query. Whether any icicle is trembling, falling or waiting to grow back. */
  get busy() { return this.list.size > 0; }

  /** Command. Puts every fallen icicle back at once (a world stops). */
  clear() {
    for (const c of this.list.values()) {
      if (c.asm) this.g.assemblies.remove(c.asm);
      if (c.state !== "tremble" && this.g.world?.getBlock(c.x, c.y, c.z) === 0) this.g.world.setBlock(c.x, c.y, c.z, ID.dg_icicle, false);
    }
    this.list.clear();
  }

  /**
   * Command. One frame: an icicle over the player starts to tremble; trembling ones fall, falling ones drop and shatter, fallen ones grow back.
   *
   * @param {number} dt
   * @param {object|null} body - the player's body (null when dead, flying or a spectator)
   */
  update(dt, body) {
    if (body) this.sense(body);
    for (const [k, c] of this.list) this.step(dt, k, c);
  }

  /** Command. Looks up the player's column (from head height to the first solid block) for an icicle that is still hanging. */
  sense(b) {
    const w = this.g.world, x = Math.floor(b.x), z = Math.floor(b.z), y0 = Math.floor(b.y) + 2;
    for (let y = y0; y <= y0 + REACH; y++) {
      const id = w.getBlock(x, y, z);
      if (trapOf(id)?.type === "icicle") {
        const k = cellKey(x, y, z);
        if (!this.list.has(k)) { this.list.set(k, {x, y, z, state: "tremble", t: ICICLE_TELL, dust: 0, fy: y, vy: 0, asm: null}); this.g.sound("dg_icicle_crack", x + 0.5, y + 0.5, z + 0.5); }
        return;
      }
      if (solidAt(w, x, y, z)) return;
    }
  }

  /** Command. One frame of one icicle. */
  step(dt, k, c) {
    const g = this.g, w = g.world;
    c.t -= dt;
    if (c.state === "tremble") {
      if ((c.dust -= dt) <= 0) { c.dust = DUST_EVERY; g.particles.burst([c.x + 0.5, c.y, c.z + 0.5], ...TREMBLE); }
      if (c.t > 0) return;
      w.setBlock(c.x, c.y, c.z, 0, false);
      c.asm = g.assemblies.createAssembly([[0, 0, 0, ID.dg_icicle]], [c.x, c.y, c.z], {kind: "dg_icicle", name: "Icicle"});
      c.asm.owner = "dungeons"; // not saved
      g.assemblies.movers.delete(c.asm); // not solid: it hurts instead
      c.state = "fall";
    } else if (c.state === "fall") {
      const before = c.fy;
      c.vy += GRAVITY * dt; c.fy -= c.vy * dt;
      this.hit(c, before);
      const floor = Math.floor(c.fy);
      if (c.state === "fall" && !solidAt(w, c.x, floor, c.z)) { c.asm.setPose([c.x, c.fy, c.z], IDENTITY_QUAT); return; }
      this.shatter(c, floor + 1);
    } else if (c.t <= 0) {
      if (w.getBlock(c.x, c.y, c.z) !== 0) { c.t = 1; return; }
      w.setBlock(c.x, c.y, c.z, ID.dg_icicle, false);
      this.list.delete(k);
    }
  }

  /** Command. The falling icicle meets the player when its tip passes through their body between two frames: a hit, and it shatters there. */
  hit(c, before) {
    const b = this.g.player.body;
    if (!isTargetable(this.g.player) || Math.abs(b.x - (c.x + 0.5)) > HIT_REACH + b.w / 2 || Math.abs(b.z - (c.z + 0.5)) > HIT_REACH + b.w / 2) return;
    if (c.fy > b.y + b.h || before < b.y) return;
    this.g.hurtPlayer(ICICLE_DAMAGE, c.x + 0.5, c.z + 0.5, 0, "dg_icicle");
    this.shatter(c, Math.max(c.fy, b.y + b.h));
  }

  /** Command. The icicle breaks at height y: shards and a ring, and it waits to grow back. */
  shatter(c, y) {
    const g = this.g;
    g.assemblies.remove(c.asm); c.asm = null;
    g.particles.burst([c.x + 0.5, y, c.z + 0.5], ...SHATTER);
    g.sound("dg_shatter", c.x + 0.5, y, c.z + 0.5);
    c.state = "gone"; c.t = ICICLE_REGROW;
  }
}
