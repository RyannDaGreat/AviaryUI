/**
 * The meshes of the annex's effects (the sparks are particles, effects.js). Two kinds, both pooled and drawn only while they move:
 * the cap of a button, which sinks when it is pressed and springs back when it is let go (the block under it changes at once, the cap
 * hides the change), and the bright head of a light bridge as it is built out. One `LabJuice` per game (`game.testlab.juice`).
 */
import * as THREE from "three";

/** Heights (blocks) of a button's cap up and down: the block boxes of lab_button and lab_button_down (blockdefs.js: 3/16 and 1/16). */
const CAP_UP = 3 / 16, CAP_DOWN = 1 / 16;
/** Width of a cap (blocks): the block's own 14/16. */
const CAP_WIDTH = 14 / 16;
/** Seconds a press sinks and a release springs back (the release overshoots a little, so it feels sprung). */
const PRESS_SECONDS = 0.09, RELEASE_SECONDS = 0.18;
/** The cap's colour (the orange of the button's top tile, a little dark: it is not lit like the block). */
const CAP_COLOR = 0xc8651f;
/** Thickness (blocks) and brightness (above 1 so the bloom of Fancy graphics makes it glow) of a bridge's head streak, and its colour. */
const STREAK_WIDTH = 0.16, STREAK_GLOW = 4;
const STREAK_RGB = [0.34, 0.81, 0.91];
/** How hard the release overshoots (easeOutBack's constant). */
const OVERSHOOT = 1.9;

/** Shared unit cube, stretched per part. */
const CUBE = new THREE.BoxGeometry(1, 1, 1);

/**
 * Pure function. Ease out with an overshoot: 0 at 0, past 1 on the way, 1 at 1.
 *
 * @param {number} t - 0..1
 * @returns {number}
 *
 * @example easeOutBack(0) // 0
 * @example easeOutBack(1) // 1
 * @example easeOutBack(0.6) > 1 // true
 */
export const easeOutBack = t => 1 + (OVERSHOOT + 1) * (t - 1) ** 3 + OVERSHOOT * (t - 1) ** 2;

/**
 * Pure function. Height of a button's cap `t` seconds after a press (down) or a release (up).
 *
 * @param {boolean} down - pressed (true) or released
 * @param {number} t - seconds since the change
 * @returns {{h: number, done: boolean}} height (blocks) and whether it has come to rest
 *
 * @example capHeight(true, 0) // {h: 0.1875, done: false}
 * @example capHeight(true, 1) // {h: 0.0625, done: true}
 * @example capHeight(false, 1).done // true
 */
export function capHeight(down, t) {
  const span = down ? PRESS_SECONDS : RELEASE_SECONDS, u = Math.min(1, t / span);
  const k = down ? 1 - (1 - u) ** 2 : easeOutBack(u);
  return {h: down ? CAP_UP + (CAP_DOWN - CAP_UP) * k : CAP_DOWN + (CAP_UP - CAP_DOWN) * k, done: u >= 1};
}

export class LabJuice {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.capMaterial = new THREE.MeshBasicMaterial({color: CAP_COLOR});
    this.streakMaterial = new THREE.MeshBasicMaterial({color: new THREE.Color(...STREAK_RGB.map(c => c * STREAK_GLOW)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false});
    /** @type {Map<string, {mesh: THREE.Mesh, x: number, y: number, z: number, down: boolean, t: number, done: boolean}>} by button id */
    this.caps = new Map();
    /** @type {Map<string, {mesh: THREE.Mesh, used: boolean}>} by emitter id */
    this.streaks = new Map();
    this.look = new THREE.Vector3();
  }

  /**
   * Command. Starts a button's cap moving: down (a press) or up (a release), from where it is now.
   *
   * @param {string} id - the button's id
   * @param {number[]} cell - [x, y, z] of the button's cell
   * @param {boolean} down
   */
  cap(id, [x, y, z], down) {
    let c = this.caps.get(id);
    if (!c) {
      const mesh = new THREE.Mesh(CUBE, this.capMaterial);
      mesh.frustumCulled = false; mesh.visible = false;
      this.group.add(mesh);
      this.caps.set(id, c = {mesh, x, y, z, down, t: 0, done: true});
    }
    c.x = x; c.y = y; c.z = z; c.down = down; c.t = 0; c.done = false;
    this.placeCap(c);
  }

  /** Query. Whether a button's cap is still springing up (the block under it stays "down" until it is done). */
  rising(id) {
    const c = this.caps.get(id);
    return !!c && !c.down && !c.done;
  }

  /** Command. Puts a cap's mesh at its current height. */
  placeCap(c) {
    const {h, done} = capHeight(c.down, c.t);
    c.done = done;
    c.mesh.visible = !done; // at rest the block itself is the cap
    c.mesh.scale.set(CAP_WIDTH, h, CAP_WIDTH);
    c.mesh.position.set(c.x + 0.5, c.y + h / 2, c.z + 0.5);
  }

  /**
   * Command. Draws the bright head of a bridge as a streak from `from` to `to` for this frame (it hides itself when not set again the next frame).
   *
   * @param {string} key - the emitter's id
   * @param {number[]} from - [x, y, z]
   * @param {number[]} to - [x, y, z]
   */
  streak(key, from, to) {
    let s = this.streaks.get(key);
    if (!s) {
      const mesh = new THREE.Mesh(CUBE, this.streakMaterial);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.streaks.set(key, s = {mesh, used: false});
    }
    const len = Math.hypot(...to.map((v, i) => v - from[i]));
    s.used = true; s.mesh.visible = len > 0.01;
    s.mesh.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
    s.mesh.lookAt(this.look.set(...to));
    s.mesh.scale.set(STREAK_WIDTH, STREAK_WIDTH, Math.max(0.01, len));
  }

  /** Command. One frame: moves the caps on and hides the streaks nobody set this frame. */
  update(dt) {
    for (const c of this.caps.values()) if (!c.done) { c.t += dt; this.placeCap(c); }
    for (const s of this.streaks.values()) { if (!s.used) s.mesh.visible = false; s.used = false; }
  }

  /** Command. Hides everything (the site is gone). */
  clear() {
    for (const c of this.caps.values()) { c.done = true; c.mesh.visible = false; }
    for (const s of this.streaks.values()) s.mesh.visible = false;
  }

  /** Command. Removes the meshes from the scene and frees the materials (the game ends). */
  dispose() {
    this.group.removeFromParent();
    this.capMaterial.dispose(); this.streakMaterial.dispose();
  }
}
