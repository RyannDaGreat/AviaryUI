/**
 * Hand tools at play time: the Hoe tills soil, Flint and Steel lights wood and TNT, the Clock and the Depth Meter read out on the HUD while
 * held, the Spyglass zooms while the use button is held, and the Magic Mirror takes you to your spawn after a moment's stillness.
 */
import {blocks, ID} from "../../blocks.js";
import {tillsTo, clockText, depthLine, spyFov, spyStep, recallHolds, RECALL_SECONDS} from "./rules.js";

/** Where the Magic Mirror's sparkles rise from, relative to the feet, and how many per second. */
const GLOW = {height: 0.9, perSecond: 40, rgb: [0.7, 0.9, 1], speed: 1.4, size: 0.07, life: 0.7, gravity: -1.5};

export class HandTools {
  /** @param {object} game - needs player, world, interact, input, weather, sim, particles, sound(), say(), hand */
  constructor(game) { this.g = game; this.spy = 0; this.recall = null; this.glowDebt = 0; }

  /** Query. The view-field multiplier of the spyglass (1 when it is not up). */
  get zoom() { return spyFov(this.spy); }

  /** Command. Forgets a glow in progress (a new world). */
  clear() { this.spy = 0; this.recall = null; }

  /**
   * Command. Right click with a hand tool. Returns true when it handled the click.
   *
   * @param {{x: number, y: number, z: number, id: number}|null} target - the block aimed at
   * @param {object|null} held - item definition in hand
   */
  use(target, held) {
    if (!held) return false;
    if (held.tool === "hoe") return this.till(target, held);
    switch (held.key) {
      case "flint_steel": return this.strike(target);
      case "clock": this.g.say(`It is ${clockText(this.g.timeOfDay)}`); this.g.sound("clock_tick"); return true;
      case "depth_meter": this.g.say(this.depth().text); this.g.sound("gauge_tick"); return true;
      case "spyglass": return true; // the zoom follows the held button (update)
      case "magic_mirror": return this.startRecall();
      default: return false;
    }
  }

  /** Command. A hoe on grass or dirt with nothing above it makes crop soil. */
  till(t, held) {
    const g = this.g;
    g.hand.swingNow();
    if (!t) return true;
    if (!tillsTo(blocks[t.id].key, g.world.getBlock(t.x, t.y + 1, t.z) === 0)) return true;
    g.sim.set(t.x, t.y, t.z, ID.tilled);
    g.sound("hoe_till", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    g.particles.chips(t.x, t.y, t.z, [0.35, 0.26, 0.18], 8, 2);
    if (g.interact.wearHeld(1)) g.say(`Your ${held.name} broke`);
    return true;
  }

  /** Command. Flint and Steel: lights TNT, or sets the aimed block alight when it burns. Wears one use when something caught. */
  strike(t) {
    const g = this.g;
    g.hand.swingNow();
    g.sound("flint_strike");
    if (!t) return true;
    const def = blocks[t.id];
    if (def.explosive) { g.interact.light(t); return true; }
    if (g.weather.fires.ignite(t.x, t.y, t.z)) { g.interact.wearHeld(1); g.particles.burst([t.x + 0.5, t.y + 0.9, t.z + 0.5], [1, 0.75, 0.3], 8, 1.5, 0.06, 0.5, 4); }
    return true;
  }

  /** Query. What the Depth Meter reads here: {text, note}. */
  depth() {
    const b = this.g.player.body, w = this.g.world;
    return depthLine(b.y, w.terrain.surfaceY(Math.floor(b.x), Math.floor(b.z)));
  }

  /** Query. The HUD pill for the item in hand ({text, note}), or null. Clock and Depth Meter only. */
  readout() {
    const held = this.g.interact.held;
    if (held?.key === "clock") return {text: clockText(this.g.timeOfDay), note: "clock"};
    if (held?.key === "depth_meter") return this.depth();
    return null;
  }

  /** Command. The Magic Mirror starts to glow; standing still for RECALL_SECONDS takes you to your spawn. */
  startRecall() {
    const g = this.g, b = g.player.body;
    g.hand.swingNow();
    if (this.recall) return true; // already glowing
    this.recall = {t: 0, from: [b.x, b.y, b.z]};
    g.sound("mirror_glow");
    g.say("The mirror glows. Stand still.");
    return true;
  }

  /** Command. One frame: the spyglass zoom, and the mirror's glow, sparkles and arrival. */
  update(dt) {
    const g = this.g, held = g.interact.held, looking = held?.key === "spyglass" && g.input.isDown("use") && !g.player.dead;
    if (looking && this.spy === 0) g.sound("spyglass_open");
    this.spy = spyStep(this.spy, looking, dt);
    if (this.recall) this.stepRecall(dt);
  }

  /** Command. Advances the mirror's glow: sparkles rise around you, drifting or dying cancels it, and the time takes you home. */
  stepRecall(dt) {
    const g = this.g, b = g.player.body, r = this.recall;
    if (g.player.dead || !recallHolds(r.from, [b.x, b.y, b.z])) { this.recall = null; g.sound("mirror_fade"); g.say("The glow fades."); return; }
    r.t += dt;
    this.glowDebt += dt * GLOW.perSecond;
    for (; this.glowDebt >= 1; this.glowDebt--) {
      const a = Math.random() * Math.PI * 2, rad = 0.4 + Math.random() * 0.5;
      g.particles.add([b.x + Math.cos(a) * rad, b.y + Math.random() * 1.6, b.z + Math.sin(a) * rad], [0, GLOW.speed, 0], GLOW.rgb, GLOW.size, GLOW.life, GLOW.gravity);
    }
    if (r.t < RECALL_SECONDS) return;
    this.recall = null;
    g.player.teleport(...g.player.spawn);
    g.sound("mirror_arrive");
    g.say("Home again.");
  }
}
