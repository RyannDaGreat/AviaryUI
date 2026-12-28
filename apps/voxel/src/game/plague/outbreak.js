/**
 * Outbreaks at play time (`game.outbreak`). Rules and limits are outbreakrules.js; this class plays them.
 *
 * Every `SCAN_EVERY_S` seconds, when no outbreak is running, the villages near the player are looked at: if one has an outbreak today (`outbreakOn`) and enough gnomes are
 * about, a few of them (the patients) are infected with a long sickness, the player is told which way the village lies, and the outbreak runs. It ends when no patient is still sick, turned
 * or being cured unless a Quarantine Barricade holds it in (`enclosed`): the village then pays coins (the player's reward). The player walking far away forgets it; the plague's
 * own rules (rules.js) go on for the creatures. A patient is marked `m.outbreak` (a turned patient keeps the mark, plague/infection.js `turn`).
 */
import {ID, blocks} from "../blocks.js";
import {NATURAL, cellsAround, planAt} from "../structures.js";
import {allows, worldIdOf} from "../universe/profiles.js";
import {infect} from "./infection.js";
import {canCatch} from "./rules.js";
import {outbreakOn, compass, enclosed, PATIENTS, PATIENT_GEN, MIN_GNOMES, PATIENT_SECONDS, START_REACH, FORGET_REACH, COINS_CURED, COINS_CONTAINED} from "./outbreakrules.js";
import {isTargetable} from "../targeting.js";

/** Seconds between looks for a village with an outbreak, and between checks of a running one. */
const SCAN_EVERY_S = 3, CHECK_EVERY_S = 1;
/** A village's rectangle grows by this many blocks for the gnomes that count as its own (they stand at its edges). */
const EDGE = 8;
/** Lines the player reads. */
const WARNING = dir => `Sickness has broken out in the village to the ${dir}. Cure the sick, or fence them in with Quarantine Barricades, two blocks high.`;
const OVER = "The outbreak is over. The village thanks you";
const OVER_QUIET = "The outbreak is over";

/** Pure function. What a world cell holds for `enclosed`: 0 free, 1 solid, 2 a Quarantine Barricade. @param {number} id - block id */
const cellOf = id => id === ID.pl_barricade ? 2 : blocks[id].solid ? 1 : 0;

export class Outbreak {
  /** @param {import("../game.js").Game} game */
  constructor(game) { this.g = game; this.scanAcc = 0; this.checkAcc = 0; this.running = null; this.done = new Set(); this.village = NATURAL.find(k => k.name === "village"); }

  /** Query. Whether outbreaks exist in this world at all. */
  enabled() { const g = this.g; return allows(worldIdOf(g.world), "structure:outbreak") && !g.space.inSpace; }

  /** Command. One frame. @param {number} dt */
  update(dt) {
    if (!this.enabled()) return;
    if (this.running) { this.checkAcc += dt; if (this.checkAcc >= CHECK_EVERY_S) { this.checkAcc = 0; this.check(); } return; }
    this.scanAcc += dt;
    if (this.scanAcc < SCAN_EVERY_S) return;
    this.scanAcc = 0;
    this.look();
  }

  /** Command. Looks at the villages near the player and starts an outbreak in the first that has one today and has the gnomes for it. */
  look() {
    if (!isTargetable(this.g.player)) return; // an outbreak starts around a player it can reach: none for a creative one
    const g = this.g, b = g.player.body, gen = g.world.terrain, day = Math.floor(g.sundries.days);
    for (const [ix, iz] of cellsAround(this.village, [b.x - START_REACH, b.z - START_REACH, b.x + START_REACH, b.z + START_REACH])) {
      const plan = planAt(gen, "village", ix, iz);
      if (!plan || plan.fallen) continue;
      const [cx, cz] = plan.centre, id = `${gen.seed}:${cx},${cz}:${day}`;
      if (this.done.has(id) || !outbreakOn(gen.seed, cx, cz, day)) continue;
      const [x0, z0, x1, z1] = plan.rect;
      if (b.x < x0 - START_REACH || b.x > x1 + START_REACH || b.z < z0 - START_REACH || b.z > z1 + START_REACH) continue;
      const own = g.mobs.list.filter(m => m.kind === "gnome" && !m.removed && m.body.x >= x0 - EDGE && m.body.x <= x1 + EDGE && m.body.z >= z0 - EDGE && m.body.z <= z1 + EDGE);
      const fit = own.filter(m => canCatch(m, g.mobs.time) && !m.soldier);
      if (own.length < MIN_GNOMES || fit.length < 2) continue;
      this.done.add(id);
      this.start(id, plan, fit);
      return;
    }
  }

  /** Command. Infects the patients and tells the player. @param {string} id @param {object} plan @param {object[]} fit - gnomes that may be patients */
  start(id, plan, fit) {
    const g = this.g, mobs = g.mobs, b = g.player.body, [cx, cz] = plan.centre;
    for (const m of fit.slice().sort(() => Math.random() - 0.5).slice(0, Math.min(PATIENTS, fit.length - 1))) {
      infect(mobs, m, PATIENT_GEN);
      const total = PATIENT_SECONDS[0] + Math.random() * (PATIENT_SECONDS[1] - PATIENT_SECONDS[0]);
      m.plague.total = m.plague.left = total; m.outbreak = id;
    }
    this.running = {id, cx, cz, cures: mobs.cures, patients: mobs.list.filter(m => m.outbreak === id).length};
    g.say(WARNING(compass(cx - b.x, cz - b.z)));
  }

  /** Query. Whether a creature that carries the outbreak's mark is still a patient: sick, turned (undead that was something), or being cured. @param {object} m */
  static patient(m) { return !m.removed && Boolean(m.plague || m.curing || (m.def.carrier && m.was)); }

  /** Query. Whether a patient is held in by a barricade. @param {object} m */
  contained(m) {
    const w = this.g.world, b = m.body, r = enclosed((x, y, z) => cellOf(w.getBlock(x, y, z)), [Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)]);
    return r.shut && r.barricade;
  }

  /** Command. One check of the running outbreak: forget it when the player is far, end it when every patient is cured, gone or contained. */
  check() {
    const g = this.g, run = this.running, b = g.player.body;
    if (Math.hypot(run.cx - b.x, run.cz - b.z) > FORGET_REACH) { this.running = null; return; }
    const patients = g.mobs.list.filter(m => m.outbreak === run.id && Outbreak.patient(m));
    const held = patients.filter(m => this.contained(m));
    if (patients.length > held.length) return;
    this.running = null;
    const cured = Math.min(run.patients, g.mobs.cures - run.cures), coins = cured * COINS_CURED + held.length * COINS_CONTAINED;
    if (coins > 0) { g.drop("gnome_coin", coins, b.x, b.y + 0.6, b.z); g.say(OVER); } else g.say(OVER_QUIET);
  }
}
