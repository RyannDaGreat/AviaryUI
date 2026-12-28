/**
 * Photo mode: the spectator camera (it flies through anything and touches nothing, spectator.js) with the whole interface hidden, a lens that
 * blurs what is not in focus, and a key that saves the picture as a PNG. The focus follows what the crosshair line meets first (a block or a
 * creature), eased, so panning across a scene pulls focus from one thing to the next; the blur keys set how strong it is, 0 is off.
 *
 * The blur is the composite shader of shaders/post.js (`uDof`); it needs the post pass, which `Renderer.setPhoto` keeps on while the mode is on.
 * The PNG is the drawing buffer of the frame just drawn (`Renderer.capturePicture`), so it holds the world and nothing of the interface.
 * Costs nothing while off: `update` returns at once, the shader branch is a uniform that is 0, and the post pass is only forced on in the mode.
 */
import {bindingLabel} from "../input.js";
import {SPECTATOR} from "../spectator.js";

/** Blur steps when photo mode starts, and the blur radius of the far sky per step (share of the screen height). A step is a key press. */
export const DEFAULT_BLUR_STEPS = 4, APERTURE_PER_STEP = 0.005;
/** How fast the focus distance follows what the crosshair meets (1 / seconds): about a fifth of a second to settle. */
export const FOCUS_EASE_RATE = 6;

/**
 * Pure function. The blur radius of the far sky for a number of blur steps, as a share of the screen height.
 *
 * @param {number} steps - 0 is off
 * @returns {number}
 *
 * @example blurAperture(4) // 0.02
 * @example blurAperture(0) // 0
 */
export const blurAperture = steps => steps * APERTURE_PER_STEP;

/**
 * Pure function. The focus distance after `dt` seconds of easing toward the target (frame-rate independent).
 *
 * @param {number} shown - the distance used last frame, blocks
 * @param {number} target - the distance to what the crosshair meets, blocks
 * @param {number} dt - seconds
 * @returns {number}
 *
 * @example easeFocus(10, 30, 0) // 10
 * @example easeFocus(10, 30, 100) // 30 (to float precision)
 * @example easeFocus(10, 30, 0.1) // about 19 (a little more than half way in a tenth of a second)
 */
export const easeFocus = (shown, target, dt) => target + (shown - target) * Math.exp(-FOCUS_EASE_RATE * dt);

/**
 * Pure function. The distance to the nearest of the things a line met.
 *
 * @param {Array<{t: number}|null>} hits - a block hit, a creature hit (null when nothing was met)
 * @param {number} far - the distance used when nothing was met
 * @returns {number}
 *
 * @example nearestHit([{t: 12}, {t: 5}], 200) // 5
 * @example nearestHit([null, null], 200) // 200
 */
export const nearestHit = (hits, far) => Math.min(far, ...hits.filter(Boolean).map(h => h.t));

/**
 * Pure function. The file name of a picture: the moment it was taken, with no characters a file name dislikes.
 *
 * @param {Date} when
 * @returns {string}
 *
 * @example pictureName(new Date("2026-12-24T10:30:15.250Z")) // "penguin-voxel-2026-12-24T10-30-15-250Z.png"
 */
export const pictureName = when => `penguin-voxel-${when.toISOString().replaceAll(/[:.]/g, "-")}.png`;

/**
 * Pure function. What the game says when photo mode starts.
 *
 * @param {Record<string, string>} bindings - action id to key code (input.js)
 * @param {boolean} blur - whether this graphics card can blur (depth of field)
 * @returns {string}
 *
 * @example photoHelp({photo: "F2", photoSnap: "Enter", photoBlurLess: "BracketLeft", photoBlurMore: "BracketRight"}, true) // "Photo mode: Enter saves a picture, [ and ] change the blur, F2 leaves"
 * @example photoHelp({photo: "F2", photoSnap: "Enter"}, false) // "Photo mode: Enter saves a picture, F2 leaves. This graphics card cannot blur the background"
 */
export function photoHelp(bindings, blur) {
  const key = id => bindingLabel(bindings[id] ?? "");
  return blur
    ? `Photo mode: ${key("photoSnap")} saves a picture, ${key("photoBlurLess")} and ${key("photoBlurMore")} change the blur, ${key("photo")} leaves`
    : `Photo mode: ${key("photoSnap")} saves a picture, ${key("photo")} leaves. This graphics card cannot blur the background`;
}

/**
 * Command. Hands a PNG to the browser as a download (works on plain http too, where the file pickers do not).
 *
 * @param {Blob} blob
 * @param {string} name - file name
 */
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob), link = Object.assign(document.createElement("a"), {href: url, download: name});
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000); // the browser has taken the file by then
}

export class Photo {
  /** @param {object} g - the Game */
  constructor(g) {
    this.g = g;
    this.on = false;
    this.blur = DEFAULT_BLUR_STEPS;
    this.focus = 0;       // the distance the lens is focused at, blocks (eased)
    this.shots = 0;       // pictures saved in this mode (the interface flashes on each)
    this.fromMode = null; // the game mode to go back to (null: the player was already a spectator)
    this.canBlur = false; // set when the mode starts: whether the graphics card can blur
    this.last = null;     // the last picture: {name, bytes, width, height}
  }

  /** Command. F2: starts photo mode, or leaves it. */
  toggle() { if (this.on) this.leave(); else this.enter(); }

  /** Command. Starts photo mode: the player becomes a spectator (remembering what they were), the renderer keeps its post pass on, the interface hides. */
  enter() {
    const g = this.g, p = g.player;
    if (g.loading || g.backdrop || p.dead) return;
    this.canBlur = g.renderer.setPhoto(true);
    this.fromMode = p.mode === SPECTATOR ? null : p.mode;
    if (this.fromMode) g.setMode(SPECTATOR);
    this.on = true;
    this.focus = this.focusTarget();
    g.say(photoHelp(g.input.bindings, this.canBlur));
  }

  /** Command. Leaves photo mode: the interface comes back and the player returns to the mode they came from. */
  leave() {
    const g = this.g;
    this.on = false;
    g.renderer.setPhoto(false);
    if (this.fromMode && g.player.mode === SPECTATOR) g.setMode(this.fromMode);
    this.fromMode = null;
  }

  /** Query. The distance to what the crosshair line meets first: a block or a creature, else the far plane (everything far is in focus). */
  focusTarget() {
    const g = this.g, p = g.player, far = g.renderer.camera.far;
    return nearestHit([g.world.raycast(p.eye, p.dir, far), g.mobs.rayHit(p.eye, p.dir, far)], far);
  }

  /**
   * Command. Every frame while the mode is on: eases the focus toward what the crosshair meets, and leaves the mode when the player stopped being a
   * spectator some other way (the spectator key).
   * @param {number} dt - seconds
   */
  update(dt) {
    if (!this.on) return;
    if (this.g.player.mode !== SPECTATOR) { this.leave(); return; }
    this.focus = easeFocus(this.focus, this.focusTarget(), dt);
  }

  /** Command. Changes the blur by some steps (never below 0, where the blur is off), and says the new setting. */
  changeBlur(steps) {
    if (!this.on) return;
    this.blur = Math.max(0, this.blur + steps);
    this.g.say(this.canBlur ? (this.blur ? `Blur ${this.blur}` : "Blur off") : "This graphics card cannot blur the background");
  }

  /** Query. What the renderer needs to blur this frame: the focus distance and the blur radius, or null (mode off, blur 0, or no card support). */
  dof() { return this.on && this.canBlur && this.blur > 0 ? {focus: this.focus, aperture: blurAperture(this.blur)} : null; }

  /** Query. What the interface shows: null when off. `shots` changes on every saved picture (the flash). */
  hud() { return this.on ? {shots: this.shots} : null; }

  /**
   * Command. Saves the next frame as a PNG download and says its name. A failure is said in the game and thrown, so it shows in the console too.
   * @returns {Promise<{name: string, bytes: number, width: number, height: number}>}
   */
  async snap() {
    if (!this.on) return null;
    const g = this.g;
    try {
      const {blob, width, height} = await g.renderer.capturePicture();
      const name = pictureName(new Date());
      downloadBlob(blob, name);
      this.shots++;
      this.last = {name, bytes: blob.size, width, height};
      g.sound("ui_click");
      g.say(`Saved ${name} (${width} x ${height})`);
      return this.last;
    } catch (err) {
      g.say(`Could not save the picture: ${err.message}`);
      throw err;
    }
  }
}
