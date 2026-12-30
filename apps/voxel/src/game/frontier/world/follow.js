/**
 * Following a resident of the Frontier with the camera: "Follow" (third person: the camera orbits the resident, the mouse turns it) and "See through their eyes" (first person:
 * the camera sits at their head and looks where they face). The resident's place is read every frame from their schedule and the one clock (life.js placeAt), not from a
 * creature, so it holds when they walk far from the player, go indoors, and when time runs fast or jumps days. The player's own body does not move: the game's spectator mode
 * (spectator.js) makes it untouchable and `player.locked` (the zip line's position override) holds it where the camera is, so nothing can hurt it or be done with it meanwhile.
 * Leaving (the Leave button, Escape, or the resident dying) puts the player back exactly where they were. Distances and heights are invented, not approved by owner.
 *
 * Glossary: eye mode = first person through the resident's eyes; orbit mode = third person; saved = the player's own place, facing and mode before the follow.
 */
import {SPECTATOR} from "../../spectator.js";
import {wheelNotches} from "../../input.js";

/** Blocks from the ground to a gnome's eyes (a gnome is shorter than the player: gnome model head height). */
const GNOME_EYE_HEIGHT = 1.3;
/** Blocks the third-person camera sits from the resident's middle, and the height of that middle above their feet. */
const ORBIT_DISTANCE = 4, MIDDLE_HEIGHT = 0.9;
/** Wheel zoom: one notch scales the camera distance by exp(ZOOM_RATE) (about 16 percent; invented, not approved by owner). There is no farthest distance. */
const ZOOM_RATE = 0.15;
/** Blocks from the middle of the head: nearer than this the camera would sit inside the head model and show its insides, so the zoom ends in the eye view there (the one hard limit). */
const HEAD_CLEARANCE = 0.5;
/** Blocks kept between the third-person camera and a wall or roof it was pulled in from (so the near plane does not cut into the block). Invented, not approved by owner. */
const WALL_MARGIN = 0.3;
/** The eye camera's pitch may not reach straight up or down: past that the view flips over (the same bound the game puts on the mouse look, game.js). */
const PITCH_BOUND = Math.PI / 2 - 0.01;
/** Per second, how fast the eye camera turns toward the way the resident faces (1 / seconds; a snap would make a walker's turns sickening). */
const TURN_RATE = 6;
/** Slight downward look of the eye camera (radians), so the ground ahead shows. */
const EYE_PITCH = -0.1;

/**
 * Pure function. The vector from the camera to the point it looks at, for an orbit camera; the camera stands at the target minus this.
 * @param {number} yaw - radians, 0 looks toward -z @param {number} pitch - radians, positive looks up @param {number} dist @returns {number[]} [x, y, z]
 * @example orbitOffset(0, 0, 4) // [-0, 0, -4] (a camera that looks toward -z has its target 4 blocks ahead, at -z)
 * @example orbitOffset(0, Math.PI / 2, 4)[1] // 4 (looking straight up: the target is 4 blocks above)
 */
export const orbitOffset = (yaw, pitch, dist) => [-Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, -Math.cos(yaw) * Math.cos(pitch) * dist];

/**
 * Pure function. The camera after some wheel notches: the distance scales by exp(ZOOM_RATE) per notch (positive = scrolled down = away); zooming in past HEAD_CLEARANCE ends in the eye
 * view, and zooming out from the eye view comes back to the third-person view.
 * @param {"orbit"|"eye"} mode @param {number} distance - blocks (kept while in the eye view) @param {number} notches @returns {{mode: "orbit"|"eye", distance: number}}
 * @example zoomStep("orbit", 4, 1) // {mode: "orbit", distance: 4.647...} (one notch out)
 * @example zoomStep("orbit", 0.52, -1).mode // "eye" (in through the head)
 * @example zoomStep("eye", 4, 1).mode // "orbit" (out of the eyes)
 */
export function zoomStep(mode, distance, notches) {
  const scale = Math.exp(notches * ZOOM_RATE);
  if (mode === "orbit") return distance * scale < HEAD_CLEARANCE ? {mode: "eye", distance} : {mode, distance: distance * scale};
  return notches > 0 ? {mode: "orbit", distance: HEAD_CLEARANCE * scale} : {mode, distance};
}

/**
 * Pure function. How far from the resident the third-person camera may stand: the wanted distance, or less when a wall or roof is in the way (a camera behind a block would show the block's inside, not the resident).
 * It never comes nearer than HEAD_CLEARANCE (that is the eye view's business).
 * @param {number} distance - wanted blocks @param {number} hitT - blocks from the resident to the first solid block toward the camera (Infinity: none)
 * @returns {number}
 * @example pullIn(4, Infinity) // 4
 * @example pullIn(4, 2) // 1.7 (a roof 2 blocks off: the camera stands under it)
 * @example pullIn(4, 0.2) // 0.5
 */
export const pullIn = (distance, hitT) => Math.max(HEAD_CLEARANCE, Math.min(distance, hitT - WALL_MARGIN));

/**
 * Pure function. The angle a step closer to a target angle along the short way round.
 * @param {number} from - radians @param {number} to - radians @param {number} share - 0..1 of the way @returns {number}
 * @example turnToward(0, Math.PI / 2, 0.5) // 0.7853981633974483
 * @example turnToward(3, -3, 0.5) // 3.1415926535897913 (the short way across pi, not back through 0)
 */
export function turnToward(from, to, share) {
  const diff = ((to - from + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return from + diff * share;
}

export class Follow {
  /** @param {object} rt - the FrontierRuntime (g, avatars, state, timeOfDay, ground) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.id = null; this.mode = null; this.saved = null; this.ended = null; this.eyeYaw = 0;
    this.distance = ORBIT_DISTANCE; // blocks from the resident in the third-person view (wheel)
    this.turn = {yaw: 0, pitch: 0, set: null}; // the eye view: how far the player has dragged the view off the way the resident faces, and the angles last written to the player
    this.onKey = e => { if (this.id !== null && e.key === "Escape") this.leave(); };
    this.onWheel = e => this.wheel(e);
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("wheel", this.onWheel, {capture: true, passive: false}); // before the game's own wheel (spectator speed): over the view the wheel zooms
  }

  /** Query. Whether a follow is on. */
  get active() { return this.id !== null; }

  /** Command. A wheel turn over the view while following: zooms (see zoomStep). Over a panel the wheel scrolls the panel as usual. @param {WheelEvent} e */
  wheel(e) {
    if (!this.active || e.target !== this.g.input.surface) return;
    e.preventDefault(); e.stopPropagation();
    Object.assign(this, (({mode, distance}) => ({mode, distance}))(zoomStep(this.mode, this.distance, wheelNotches(e.deltaY, e.deltaMode))));
  }

  /**
   * Command. Starts following a resident (or switches mode, or person, when already following). Refuses, by saying so, while the player rides something (`player.locked`).
   * @param {number} id - resident id @param {"orbit"|"eye"} mode
   */
  start(id, mode) {
    const p = this.g.player;
    if (!this.active && p.locked) { this.g.say("Leave what you ride first."); return; }
    if (!this.active) {
      this.saved = {mode: p.mode, flying: p.flying, x: p.body.x, y: p.body.y, z: p.body.z, yaw: p.yaw, pitch: p.pitch, modeBefore: this.g.modeBeforeSpectator};
      this.g.setMode(SPECTATOR);
    }
    this.id = id; this.mode = mode; this.ended = null; this.turn = {yaw: 0, pitch: 0, set: null};
    this.g.input.setFreeCursor(true); // the player does not steer: the pointer is free for the panels, a drag turns the view
    if (mode === "orbit") p.pitch = -0.3; // look down at them a little
  }

  /** Command. Stops following and puts the player back where they were, facing as they were, in the mode they were in. @param {string} [reason] - why (the resident died), shown to the player */
  leave(reason) {
    if (!this.active) return;
    const p = this.g.player, s = this.saved;
    p.locked = null; this.id = null; this.mode = null;
    this.g.input.setFreeCursor(false);
    this.g.setMode(s.mode); this.g.modeBeforeSpectator = s.modeBefore;
    p.flying = s.flying; p.teleport(s.x, s.y, s.z); p.yaw = s.yaw; p.pitch = s.pitch; // after setMode: it lifts a body out of blocks, which must not move us from the spot
    this.saved = null; this.ended = reason ?? null;
    if (reason) this.g.say(reason);
  }

  /** Query. The resident being followed: {person, town, entry, place} from the live state, or null when they are not in any town now (dead, or gone). */
  subject() {
    const rt = this.rt, state = rt.state;
    if (!state) return null;
    for (const town of rt.plan.towns) {
      const person = state.people[town.id]?.find(x => x.id === this.id);
      if (!person) continue;
      const entry = rt.avatars.entry(person, town), tod = rt.timeOfDay();
      return {person, town, entry, place: entry.chat ? {...entry.chat, moving: false, hidden: false, lift: 0} : rt.avatars.placeAt(entry, tod)};
    }
    return null;
  }

  /** Command. One game step: puts the camera on the resident, or ends the follow when they are gone. @param {number} dt - real seconds */
  update(dt) {
    if (!this.active) return;
    if (this.g.player.mode !== SPECTATOR) { this.leave("You left spectator mode, so the camera returns to you."); return; } // N (spectator key) pressed meanwhile
    const s = this.subject();
    if (!s) { this.leave(this.deathText() ?? "The person you were following is gone."); return; }
    const p = this.g.player, mob = s.entry.mob, body = mob?.body, w = body ? {...s.place, x: body.x, z: body.z} : s.place; // the camera rides the real body (bodies.js) when the resident has one: it never goes where the body cannot
    const ground = body ? body.y : this.rt.ground.heightAt(Math.floor(w.x), Math.floor(w.z)) + 1 + (w.lift ?? 0);
    let x, y, z;
    if (this.mode === "eye") {
      const heading = mob ? mob.yaw : Math.atan2(-w.dx, -w.dz);
      this.eyeYaw = turnToward(this.eyeYaw, heading, Math.min(1, TURN_RATE * dt));
      const t = this.turn; // a drag since the last frame (the game added it to the angles we wrote) is kept as an offset from the way they face
      if (t.set) { t.yaw += p.yaw - t.set.yaw; t.pitch = Math.max(-PITCH_BOUND - EYE_PITCH, Math.min(PITCH_BOUND - EYE_PITCH, t.pitch + p.pitch - t.set.pitch)); }
      p.yaw = this.eyeYaw + t.yaw; p.pitch = EYE_PITCH + t.pitch; t.set = {yaw: p.yaw, pitch: p.pitch};
      x = w.x; z = w.z; y = ground + GNOME_EYE_HEIGHT - (p.eye[1] - p.body.y);
    } else {
      const target = [w.x, ground + MIDDLE_HEIGHT, w.z], back = orbitOffset(p.yaw, p.pitch, -1); // back: the unit vector from the resident to the camera
      const dist = pullIn(this.distance, this.g.world.firstSolidT(target, back, this.distance)); // a roof or wall between them pulls the camera in: the resident stays in view indoors and never hides behind a roof
      x = target[0] + back[0] * dist; y = target[1] + back[1] * dist - (p.eye[1] - p.body.y); z = target[2] + back[2] * dist;
    }
    p.locked = {x, y, z}; Object.assign(p.body, {x, y, z, vx: 0, vy: 0, vz: 0});
  }

  /** Query. The sentence for a resident who died, from the sim's "died" event of theirs, or null when the log shows none. */
  deathText() {
    const e = [...this.rt.events].reverse().find(x => x.kind === "died" && x.actors?.[0] === this.id);
    return e ? `${e.text}. The camera returns to you.` : null;
  }

  /** Command. Removes the key listener (leaving the world) and gives the player back if still following. */
  dispose() { window.removeEventListener("keydown", this.onKey, true); window.removeEventListener("wheel", this.onWheel, true); if (this.active) this.leave(); }
}
