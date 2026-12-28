/**
 * The runtime side of Act IV (the FrontRuntime owns one `ActFour`): the three step kinds the older code has no case for.
 *  - `rescue` (Operation Lifeline): free the prisoners of the cages and bring enough of them to the extraction line (hostage.js `Rescue`; act4.js `rescueState` says when it is done).
 *  - `capture` (Kestrel Field): stand at the airfield's flag, with no defender near it, until the hold time is full (act4.js `holdStep`).
 *  - `destroy` with `what: "dumps"` (Operation Blackout): light the Blast Kegs of the ammunition dumps, as the viaduct's charges are lit (steps3.js).
 * Planes of the Military Airbase's apron park on Kestrel Field once the capture is done (motorpool.js `planeRows`).
 */
import {centreZ} from "./route.js";
import {CAPTURE, DUMPS, holdStep} from "./act4.js";
import {kegsGone} from "./steps3.js";
import {Rescue} from "./hostage.js";
import {postAt} from "./convoy.js";

/** Seconds between looks at the defenders near the flag (a scan of the stretch's soldier keys). */
const CONTEST_LOOK = 0.5;

export class ActFour {
  /** @param {import("./runtime.js").FrontRuntime} rt */
  constructor(rt) {
    this.rt = rt;
    this.rescue = null;
    this.held = 0; // seconds the flag has been held
    this.contested = false; this.look = 0;
    this.blown = new Set(); // indices of the dumps seen blown: the dumps are 100+ blocks apart, so the first one's chunk unloads (reads as unloaded) before the last is lit
  }

  /** Query. The game and the Front's origin ([x, z]). */
  get g() { return this.rt.g; }
  get origin() { return this.rt.site.origin; }

  /** Command. A mission starts (the runtime's `enter`): Lifeline makes its rescue, any other drops it. Mutates the creature list. @param {{id: string}} m */
  enter(m) {
    if (m.id !== "lifeline") { this.rescue?.clear(); this.rescue = null; }
    this.held = 0; this.contested = false; this.blown.clear();
    if (m.id === "lifeline" && !this.rt.state.done.includes(m.id)) this.rescue ??= new Rescue(this.g, this.rt.site);
  }

  /** Query. The world block position [x, y, z] of the Blast Keg of each ammunition dump (the keg stands at the piece's anchor, one block over the ground: draw_act4.js). */
  dumpBlocks() {
    const [ox, oz] = this.origin;
    return DUMPS.map(({x, dz}) => { const z = Math.round(centreZ(x)) + dz; return [x + ox, this.rt.gen.groundAt(x, z) + 1, z + oz]; });
  }

  /** Query. How many of the dumps have blown (counted by `update`, which sees each one while the player is near). */
  dumpsBlown() { return this.blown.size; }

  /** Command. Notes the dumps whose keg has gone off. Mutates `blown`. */
  noteDumps() { this.dumpBlocks().forEach((block, i) => { if (!this.blown.has(i) && kegsGone(this.g.world, [block])) this.blown.add(i); }); }

  /** Query. The world [x, z] of the airfield's flag. */
  flagAt() { return [CAPTURE.x + this.origin[0], Math.round(centreZ(CAPTURE.x)) + CAPTURE.dz + this.origin[1]]; }

  /** Query. How many defenders (posts of the stretch still up) stand within CAPTURE.contest blocks of the flag. @param {{x0: number, x1: number}} s - the capture step */
  defendersNear(s) {
    const [fx, fz] = this.flagAt();
    return this.rt.keysOf(s.x0, s.x1).filter(k => { const p = postAt(k); return !this.rt.isDown(k) && Math.hypot(p.x - fx, p.z - fz) <= CAPTURE.contest; }).length;
  }

  /** Query. How a step of Act IV stands: {done, progress}, or undefined for a kind that is not Act IV's. @param {object} s - the step */
  stepState(s) {
    if (s.kind === "rescue") {
      const r = this.rescue?.state() ?? {total: 0, caged: 0, freed: 0, safe: 0, lost: 0, done: false};
      return {done: r.done, progress: `${r.caged} in cages, ${r.freed} following, ${r.safe} safe, ${r.lost} lost`};
    }
    if (s.kind === "capture") {
      const held = Math.floor(this.held);
      return {done: this.held >= CAPTURE.seconds, progress: this.contested ? "The flag is contested: put down the defenders near it" : `Holding the flag: ${held} of ${CAPTURE.seconds} s`};
    }
    if (s.kind === "destroy" && s.what === "dumps") { const n = this.dumpsBlown(); return {done: n >= DUMPS.length, progress: `${n} of ${DUMPS.length} dumps blown`}; }
    return undefined;
  }

  /** Command. One frame of Act IV's running parts, for the mission the player is in. @param {number} dt @param {string} missionId */
  update(dt, missionId) {
    if (missionId === "lifeline") this.rescue?.update(dt);
    const s = this.rt.step;
    if (missionId === "kestrel" && s?.kind === "capture") this.updateCapture(dt, s);
    if (missionId === "blackout") this.noteDumps();
  }

  /** Command. The capture: looks at the defenders near the flag now and then and moves the hold time. @param {number} dt @param {object} s - the capture step */
  updateCapture(dt, s) {
    if ((this.look -= dt) <= 0) { this.look = CONTEST_LOOK; this.contested = this.defendersNear(s) > 0; }
    const [fx, fz] = this.flagAt(), b = this.g.player.body;
    this.held = holdStep(this.held, dt, Math.hypot(b.x - fx, b.z - fz) <= CAPTURE.radius, this.contested);
  }

  /** Command. Drops what the mission made (the runtime is disposed): the prisoners go. */
  clear() { this.rescue?.clear(); this.rescue = null; }
}
