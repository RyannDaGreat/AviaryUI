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
import {collisionBoxes} from "../../blocks.js";

/** Blocks from the ground to a gnome's eyes (a gnome is shorter than the player: gnome model head height). */
const GNOME_EYE_HEIGHT = 1.3;
/** Blocks the third-person camera sits from the resident's middle, and the height of that middle above their feet. */
/** What a sleeper's card says (peoplecard.js): their eyes are shut and lie inside a bed or a blanket, so the first-person view of them is the view from behind instead. */
const SLEEPING = ["is asleep", "sleeps outside"];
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

/** Blocks the third-person camera should keep from the resident when it can (a nearer one shows a wall or a coat, not them); the angles round them tried in order, radians from the way the player turns it (invented, not approved by owner). */
const COMFORT_DISTANCE = 2, TRY_ANGLES = [0, 0.5, -0.5, 1, -1, 1.57, -1.57, 2.4, -2.4, Math.PI];

/**
 * Pure function. The yaw to put the third-person camera at: the player's own when the camera has room there (COMFORT_DISTANCE), else the nearest turn to it, round the resident, that has room;
 * else the one with the most room. A camera pulled in to a hand's breadth of a wall shows the wall.
 * @param {number} yaw - the player's yaw @param {(yaw: number) => number} distanceAt - the camera distance that yaw allows (pullIn of the blocks in the way)
 * @returns {number} a yaw
 * @example clearestYaw(1, () => 4) // 1
 * @example clearestYaw(0, yaw => (yaw === 0 ? 0.5 : yaw === 0.5 ? 1 : 3)) // -0.5 (the first turn with a comfortable distance: TRY_ANGLES order 0, 0.5, -0.5)
 * @example clearestYaw(0, () => 0.5) // 0 (no room anywhere: the player's own)
 */
export function clearestYaw(yaw, distanceAt) {
  let best = yaw, room = -Infinity;
  for (const turn of TRY_ANGLES) {
    const d = distanceAt(yaw + turn);
    if (d >= COMFORT_DISTANCE) return yaw + turn;
    if (d > room) { room = d; best = yaw + turn; }
  }
  return best;
}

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

/**
 * FRAMING AN ACT. While the resident acts on something (an arrow at a deer, an axe at a tree, a pick at a rock face, a goods hand-over to a customer: the actor's job or walking step names it, actor.js `at`),
 * the camera frames the resident AND the thing: it looks at the point between them from the side (across the line from one to the other), far enough back to hold both, at a spot with a clear line to both.
 * When no such spot is found, or the thing is more than FRAME_FAR away (he is travelling, not at work: both would be specks), it follows as before. All figures invented, not approved by owner.
 */
/** Blocks apart beyond which the act is not framed: past this both would be specks in the picture, and a resident that far from what he walks to is travelling. Not approved by owner. */
const FRAME_FAR = 30;
/** Camera distance per block between the resident and the thing, so both fit the picture side by side (a 16:9 picture at the game's field of view is wider than tall). Not approved by owner. */
const FRAME_SPREAD = 0.5; // (was 0.7: the hunter was a speck in the watch test; at the game's field of view a pair 0.5 a block per block apart still fits the width, and each is a third larger)
/** Radians the camera looks down while framing an act. Not approved by owner. */
const FRAME_PITCH = -0.3;
/** Turns of the camera from the line resident-to-thing, in order of liking (radians; each tried on both sides, the side nearer the camera's present one first): square across it, then a three-quarter view from behind the resident, then a three-quarter view from the front, then from straight behind him. */
const FRAME_TURNS = [Math.PI / 2, Math.PI / 2 - 0.6, Math.PI / 2 + 0.6, 0.15];
/** The camera may stand nearer than the full distance when something is in the way: shares of it tried in order. Not approved by owner. */
const FRAME_SHARES = [1, 0.75, 0.55];
/** Per second, how fast the framing settles (1 / seconds): the camera glides to it, it does not jump. */
const FRAME_RATE = 3;

/**
 * Pure function. The point a thing being acted on is at: a creature or a person (a body), a block cell, or a point [x, y, z].
 * @param {{body: {x: number, y: number, z: number, h?: number}}|{x: number, y: number, z: number}|number[]} thing @returns {number[]} [x, y, z]
 * @example pointOf({x: 3, y: 40, z: 5}) // [3.5, 40.5, 5.5] (a cell: its middle)
 * @example pointOf({body: {x: 3.5, y: 40, z: 5.5, h: 1.2}}) // [3.5, 40.6, 5.5] (a creature: the middle of its body)
 * @example pointOf([1, 2, 3]) // [1, 2, 3]
 */
export const pointOf = thing => Array.isArray(thing) ? thing : thing.body ? [thing.body.x, thing.body.y + (thing.body.h ?? 1) / 2, thing.body.z] : [thing.x + 0.5, thing.y + 0.5, thing.z + 0.5];

/** Blocks round a thing's middle at which the camera must also see it (across, above, below): the width of a figure, the height of its head, and not so far down that the point lies in the ground. Not approved by owner. */
const PROBE_ACROSS = 0.5, PROBE_ABOVE = 0.5, PROBE_BELOW = 0.2;

/**
 * Pure function. The points of a thing that must each have a clear line from the camera: its middle and a point out to each side, above and below it.
 * @param {number[]} point - [x, y, z] @returns {number[][]}
 * @example probesOf([10, 5, 20]).length // 7
 * @example probesOf([10, 5, 20])[3] // [10, 5.5, 20] (above the middle)
 */
export const probesOf = point => [[0, 0, 0], [PROBE_ACROSS, 0, 0], [-PROBE_ACROSS, 0, 0], [0, PROBE_ABOVE, 0], [0, -PROBE_BELOW, 0], [0, 0, PROBE_ACROSS], [0, 0, -PROBE_ACROSS]].map(o => point.map((v, i) => v + o[i]));

/**
 * Pure function. The camera yaws to try for an act, best first: each turn of FRAME_TURNS off the line from the resident to the thing, on the side nearer the current yaw first.
 * @param {number} lineYaw - the yaw of a camera that looks from the resident toward the thing @param {number} current - the camera's yaw now @returns {number[]}
 * @example frameYaws(0, 1.5)[0] // 1.5707963267948966 (across the line, on the side the camera is already on)
 * @example frameYaws(0, -1.5)[0] // -1.5707963267948966
 */
export function frameYaws(lineYaw, current) {
  const side = Math.sign(Math.sin(current - lineYaw)) || 1;
  return FRAME_TURNS.flatMap(turn => [lineYaw + side * turn, lineYaw - side * turn]);
}

/** Blocks of free space the camera keeps round itself on every side: nearer a solid block the lens sits against a trunk or a ledge and the picture is bark, not the resident. Not approved by owner. */
const CAMERA_MARGIN = 0.5;
/** Radians the camera is raised (it looks down more) when no spot at its height has a clear view, tried in order from none. Not approved by owner. */
const RAISE_STEPS = [0, -0.35, -0.7];

/**
 * Pure function. Whether a block id stops a body: it has a collision box, or it is not loaded (-1: physics treats that as solid too). Plants and the like do not.
 * @param {number} id @returns {boolean}
 * @example solidCell(0) // false (air)
 * @example solidCell(-1) // true (not loaded)
 */
const solidCell = id => id < 0 || Boolean(collisionBoxes(id));

/**
 * Pure function. The cells a camera point's margin touches: every cell that holds a point within `margin` of it on any axis (the eight corners of the cube round it).
 * @param {number[]} point - [x, y, z] @param {number} margin @returns {number[][]} cells [x, y, z]
 * @example cellsAround([3.5, 10.5, 3.5], 0.5).length // 1 (the margin fits inside one cell)
 * @example cellsAround([3.9, 10.5, 3.5], 0.5).map(c => c.join()).join(" ") // "3,10,3 4,10,3" (the margin reaches the next cell in x)
 */
export const cellsAround = (point, margin) => {
  const spans = point.map(v => { const lo = Math.floor(v - margin), hi = Math.ceil(v + margin) - 1; return lo === hi ? [lo] : [lo, hi]; });
  return spans[0].flatMap(x => spans[1].flatMap(y => spans[2].map(z => [x, y, z])));
};

/**
 * Pure function. The first camera spot, best first, that has room round it and a clear view of every subject: distances outermost (the wanted one first, then nearer), then pitches (the wanted one first, then raised),
 * then yaws (the wanted one first, then the turns round the focus). The one rule for every third-person camera: a trunk or a ledge between the camera and a resident, or against the lens, is never taken while another spot is free.
 * @param {{focus: number[], subjects: number[][], yaws: number[], pitches: number[], distances: number[], open: (camera: number[]) => boolean, clear: (camera: number[], point: number[]) => boolean}} o
 * @returns {{yaw: number, pitch: number, distance: number}|null} null when no spot qualifies
 * @example pickSpot({focus: [0, 1, 0], subjects: [[0, 1, 0]], yaws: [0, 1], pitches: [-0.3], distances: [4], open: () => true, clear: cam => cam[2] > 0}) // {yaw: 0, pitch: -0.3, distance: 4} (camera at +z: the view from there is clear)
 * @example pickSpot({focus: [0, 1, 0], subjects: [[0, 1, 0]], yaws: [0], pitches: [-0.3], distances: [4], open: () => false, clear: () => true}) // null (no room anywhere)
 */
export function pickSpot({focus, subjects, yaws, pitches, distances, open, clear}) {
  for (const distance of distances) for (const pitch of pitches) for (const yaw of yaws) {
    const back = orbitOffset(yaw, pitch, -1), camera = focus.map((v, i) => v + back[i] * distance);
    if (open(camera) && subjects.every(point => clear(camera, point))) return {yaw, pitch, distance};
  }
  return null;
}

/**
 * Pure function. The pitches to try for a camera: the one it has, then raised by each of RAISE_STEPS (never past the bound the view flips at).
 * @param {number} pitch - radians, positive looks up @returns {number[]}
 * @example raisedPitches(-0.3) // [-0.3, -0.65, -1] (to rounding)
 * @example raisedPitches(-1.5)[2] // -1.5607963267948966 (held at the bound)
 */
export const raisedPitches = pitch => RAISE_STEPS.map(step => Math.max(-PITCH_BOUND, pitch + step));

/**
 * Pure function. How the camera frames an act: the look-at point (between the resident and the thing), the yaw, the pitch and the distance, or null when the thing is farther than FRAME_FAR, or no spot has room and a clear line to both.
 * @param {number[]} actor - [x, y, z] the resident's middle @param {number[]} thing - [x, y, z] @param {number} current - the camera's yaw now @param {number} base - the distance the player wants (wheel)
 * @param {(camera: number[], point: number[]) => boolean} clear - whether nothing solid lies between a camera spot and a point @param {(camera: number[]) => boolean} [open] - whether the camera has room round it
 * @returns {{focus: number[], yaw: number, pitch: number, distance: number}|null}
 * @example frameAct([0, 1, 0], [10, 1, 0], 0, 4, () => true).distance // 5 (10 blocks apart: 0.5 a block)
 * @example frameAct([0, 1, 0], [90, 1, 0], 0, 4, () => true) // null (too far: he is travelling)
 * @example frameAct([0, 1, 0], [10, 1, 0], 0, 4, () => false) // null (no clear spot)
 */
export function frameAct(actor, thing, current, base, clear, open = () => true) {
  const sep = Math.hypot(thing[0] - actor[0], thing[1] - actor[1], thing[2] - actor[2]);
  if (sep > FRAME_FAR) return null;
  const focus = actor.map((v, i) => (v + thing[i]) / 2), full = Math.max(base, sep * FRAME_SPREAD), lineYaw = Math.atan2(-(thing[0] - actor[0]), -(thing[2] - actor[2]));
  const spot = pickSpot({focus, subjects: [actor, thing], yaws: frameYaws(lineYaw, current), pitches: raisedPitches(FRAME_PITCH), distances: FRAME_SHARES.map(share => full * share), open, clear});
  return spot && {focus, ...spot};
}

/**
 * Pure function. The camera spot for a resident who is not acting on anything (walking, carrying): the player's own turn and height when they have room and a clear view, else the nearest turn round the resident, then
 * a nearer camera, then a raised one. Null when no spot qualifies (the caller keeps its pulled-in camera).
 * @param {number[]} middle - [x, y, z] the resident's middle @param {number} yaw @param {number} pitch - the player's own @param {number} base - the distance the player wants (wheel)
 * @param {(camera: number[], point: number[]) => boolean} clear @param {(camera: number[]) => boolean} open
 * @returns {{yaw: number, pitch: number, distance: number}|null}
 * @example followSpot([0, 1, 0], 0.5, -0.3, 4, () => true, () => true) // {yaw: 0.5, pitch: -0.3, distance: 4} (nothing in the way: the player's own view)
 * @example followSpot([0, 1, 0], 0, -0.3, 4, cam => cam[2] < 0, () => true).yaw // 2.4 (a tree on the +z side where the player's view stands: the camera goes round to the first turn with a clear view)
 */
export const followSpot = (middle, yaw, pitch, base, clear, open) =>
  pickSpot({focus: middle, subjects: [middle], yaws: TRY_ANGLES.map(turn => yaw + turn), pitches: raisedPitches(pitch), distances: FRAME_SHARES.map(share => base * share), open, clear});

export class Follow {
  /** @param {object} rt - the FrontierRuntime (g, avatars, state, timeOfDay, ground) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.id = null; this.mode = null; this.saved = null; this.ended = null; this.eyeYaw = 0;
    this.distance = ORBIT_DISTANCE; // blocks from the resident in the third-person view (wheel)
    this.framed = {lift: [0, 0, 0], extra: 0}; // how far the framing of an act has moved the look-at point off the resident, and added to the distance (glides: FRAME_RATE)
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
    this.rt.story.selected = null; // the card of the person followed went with the follow: it stays no more over a view that is not theirs, with the cursor gone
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
    if (this.mode === "eye" && !SLEEPING.includes(w.doing)) {
      const heading = mob ? mob.yaw : Math.atan2(-w.dx, -w.dz);
      this.eyeYaw = turnToward(this.eyeYaw, heading, Math.min(1, TURN_RATE * dt));
      const t = this.turn; // a drag since the last frame (the game added it to the angles we wrote) is kept as an offset from the way they face
      if (t.set) { t.yaw += p.yaw - t.set.yaw; t.pitch = Math.max(-PITCH_BOUND - EYE_PITCH, Math.min(PITCH_BOUND - EYE_PITCH, t.pitch + p.pitch - t.set.pitch)); }
      p.yaw = this.eyeYaw + t.yaw; p.pitch = EYE_PITCH + t.pitch; t.set = {yaw: p.yaw, pitch: p.pitch};
      x = w.x; z = w.z; y = ground + GNOME_EYE_HEIGHT - (p.eye[1] - p.body.y);
    } else {
      const middle = [w.x, ground + MIDDLE_HEIGHT, w.z], thing = this.actingOn(s.entry), world = this.g.world;
      const clearTo = (camera, point) => { const d = point.map((v, i) => v - camera[i]), len = Math.hypot(...d); return len < 1e-6 || world.firstSolidT(camera, d.map(v => v / len), len) === Infinity; };
      const clear = (camera, point) => probesOf(point).every(q => clearTo(camera, q)); // the whole figure in view, not one ray to its middle (a trunk or a wall edge beside the line hid him)
      const open = camera => cellsAround(camera, CAMERA_MARGIN).every(cell => !solidCell(world.getBlock(...cell))); // room for the lens: no trunk, leaf or ledge touching it
      const act = thing && frameAct(middle, thing, p.yaw, this.distance, clear, open), glide = Math.min(1, FRAME_RATE * dt), f = this.framed;
      const spot = act ?? followSpot(middle, p.yaw, p.pitch, this.distance, clear, open); // the act's frame, else the player's own view moved only as far as a tree or ledge makes it
      f.lift = f.lift.map((v, i) => v + ((act ? act.focus[i] - middle[i] : 0) - v) * glide); f.extra += ((spot ? spot.distance - this.distance : 0) - f.extra) * glide;
      if (spot) { p.yaw = turnToward(p.yaw, spot.yaw, glide); p.pitch = turnToward(p.pitch, spot.pitch, glide); }
      const target = middle.map((v, i) => v + f.lift[i]), wanted = this.distance + f.extra;
      const room = yaw => pullIn(wanted, world.firstSolidT(target, orbitOffset(yaw, p.pitch, -1), wanted)); // a roof or wall between them pulls the camera in while it glides to the spot: the resident stays in view indoors and never hides behind a roof
      if (!spot) p.yaw = clearestYaw(p.yaw, room); // no spot has room and a clear view: when the pulled-in camera is a hand's breadth from them, it goes round them to where there is room
      const back = orbitOffset(p.yaw, p.pitch, -1), dist = room(p.yaw); // back: the unit vector from the look-at point to the camera
      x = target[0] + back[0] * dist; y = target[1] + back[1] * dist - (p.eye[1] - p.body.y); z = target[2] + back[2] * dist;
    }
    p.locked = {x, y, z}; Object.assign(p.body, {x, y, z, vx: 0, vy: 0, vz: 0});
  }

  /** Query. The point of the thing the followed resident is acting on now (their job's or walking step's `at`, actor.js), or null. @param {object} entry - the villager's entry */
  actingOn(entry) {
    const errand = [...this.rt.actors.errands].find(x => x.entry === entry), at = errand?.actor.job?.at ?? errand?.walking?.step?.at;
    return at ? pointOf(at) : null;
  }

  /** Query. The sentence for a resident who died, from the sim's "died" event of theirs, or null when the log shows none. */
  deathText() {
    const e = [...this.rt.events].reverse().find(x => x.kind === "died" && x.actors?.[0] === this.id);
    return e ? `${e.text}. The camera returns to you.` : null;
  }

  /** Command. Removes the key listener (leaving the world) and gives the player back if still following. */
  dispose() { window.removeEventListener("keydown", this.onKey, true); window.removeEventListener("wheel", this.onWheel, true); if (this.active) this.leave(); }
}
