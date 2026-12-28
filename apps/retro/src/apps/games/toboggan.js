/*
  Toboggan game logic (pure; Toboggan.svelte draws it). A penguin belly-slides down an endless slope seen from above.

  World units are art pixels (METRE pixels to the metre); +y is downhill, +x is right. The slope is endless both
  ways: it is cut into CELL-sized squares, and each square's scenery comes from a hash of its coordinates and the
  game's seed, so it is the same every time the view passes over it.

  state = {seed, phase: "ready" | "sliding" | "over", t (seconds of play), walrusAt (metres),
           p: {x, y, angle (0 = straight downhill, + = right), speed (m/s), air, airTotal, crash, swim},
           fish, gates, bonus, used: {objectId: true}, floats: [{x, y, text, age}], track: [[x, y]...],
           walrus: null | {x, y, t, frame}, ending: null | {t, x, y}, events: [sound names this step]}
*/
import {seededRandom, hash2} from "./random.js";

export const METRE = 8;
export const CELL = 160;
const GRAVITY = 22;            // m/s² of downhill pull when pointing straight down
const DRAG = 0.9;              // per second: terminal speed is GRAVITY / DRAG ≈ 24 m/s
const TURBO = 1.8;             // turbo multiplies the pull
const BRAKE = 30;              // m/s² while braking (up arrow)
const TURN_RATE = 3.2;         // rad/s of steering
const STRAIGHTEN_RATE = 5;     // rad/s back toward straight downhill (down arrow)
const TURN_LOSS = 0.5;         // speed lost per radian of turning (carving across bleeds speed)
const WADDLE = 2.5;            // m/s when shuffling sideways at a standstill
const CRASH_TIME = 1.3, SWIM_TIME = 1.8;
const DRIFT_KEEP = 0.35;       // share of speed kept after ploughing through a drift
const AIR_BASE = 0.45, AIR_PER_SPEED = 0.035;  // seconds aloft after a ramp: base + per m/s
const AIR_HEIGHT = 18;         // px: peak height of a jump of one second
const FISH_POINTS = 25, GATE_POINTS = 50, AIR_POINTS = 40;  // air points per second aloft
const WALRUS_AT = 1000;        // metres before the walrus comes out of hiding
const WALRUS_SPEED = 25, WALRUS_GROWTH = 0.3;  // m/s at the start of the chase, m/s gained per second of chasing
const WALRUS_SPAWN = 150;      // px above the penguin where the walrus appears
const CATCH = 9;               // px: the walrus catches the penguin this close
const TRACK_STEP = 3, TRACK_MAX = 400;  // px between track points, points kept
const FLOAT_LIFE = 1;          // seconds a floating score text lives
const START_CLEAR = 140;       // px around the start kept free of scenery
const GATE_W = 44;             // px between the two flags of a gate
export const ENDING = {chomp: 0, burp: 1.7, land: 2.5, over: 2.9};  // seconds into the walrus ending

// Hit boxes (half width, height above the anchor at the object's base) and how often each kind turns up.
export const KINDS = {
  tree: {hw: 3, h: 4, weight: 30}, rock: {hw: 6, h: 6, weight: 14}, drift: {hw: 9, h: 5, weight: 14},
  hole: {hw: 8, h: 6, weight: 8}, ramp: {hw: 9, h: 6, weight: 6}, fish: {hw: 5, h: 5, weight: 20}, gate: {hw: GATE_W / 2, h: 2, weight: 8},
};
const PENGUIN_HIT = {hw: 3, h: 3};

/**
 * Pure function. A new game: the penguin waits at the top of the slope.
 *
 * Examples:
 *   newRun(5).phase // "ready"
 *   newRun(5).p.speed // 0
 */
export function newRun(seed, walrusAt = WALRUS_AT) {
  return {seed, phase: "ready", t: 0, walrusAt, p: {x: 0, y: 0, angle: 0, speed: 0, air: 0, airTotal: 0, crash: 0, swim: 0},
    fish: 0, gates: 0, bonus: 0, used: {}, floats: [], track: [], walrus: null, ending: null, events: []};
}

/**
 * Pure function. Metres slid so far.
 *
 * Examples:
 *   metres({p: {y: 80}}) // 10
 */
export function metres(state) {
  return Math.max(0, Math.floor(state.p.y / METRE));
}

/**
 * Pure function. The score: a point a metre, plus fish, gates and air time.
 *
 * Examples:
 *   score({p: {y: 800}, fish: 2, gates: 1, bonus: 12}) // 212
 */
export function score(state) {
  return metres(state) + state.fish * FISH_POINTS + state.gates * GATE_POINTS + state.bonus;
}

/**
 * Pure function. Picks a kind of object from KINDS by weight, for a number r in [0, 1).
 *
 * Examples:
 *   pickKind(0) // "tree"
 *   pickKind(0.999) // "gate"
 */
export function pickKind(r) {
  const total = Object.values(KINDS).reduce((sum, k) => sum + k.weight, 0);
  let at = r * total;
  for (const [name, kind] of Object.entries(KINDS)) { if (at < kind.weight) return name; at -= kind.weight; }
  return "gate";
}

/**
 * Pure function. The scenery of one CELL square: more of it further down the slope, none near the start.
 *
 * Examples:
 *   cellObjects(0, 3, 9).length === cellObjects(0, 3, 9).length // true
 *   cellObjects(0, 0, 9).every(o => Math.hypot(o.x, o.y) > 140) // true
 */
export function cellObjects(cx, cy, seed) {
  const random = seededRandom(Math.floor(hash2(cx, cy, seed) * 4294967296));
  const depth = Math.min(1, Math.max(0, (cy * CELL) / (METRE * 2000)));
  const count = 2 + Math.floor(random() * 3 + depth * 3);
  const out = [];
  for (let k = 0; k < count; k++) {
    const kind = pickKind(random());
    const o = {id: `${cx},${cy},${k}`, kind, x: Math.round(cx * CELL + random() * CELL), y: Math.round(cy * CELL + random() * CELL)};
    if (Math.hypot(o.x, o.y) > START_CLEAR) out.push(o);
  }
  return out;
}

/**
 * Pure function. All scenery in the CELL squares touching a rectangle, sorted top to bottom.
 *
 * Examples:
 *   objectsIn(-100, 200, 100, 400, 9).every((o, i, a) => i === 0 || a[i - 1].y <= o.y) // true
 */
export function objectsIn(x0, y0, x1, y1, seed) {
  const out = [];
  for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++)
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) out.push(...cellObjects(cx, cy, seed));
  return out.sort((a, b) => a.y - b.y);
}

/**
 * Pure function. True if the penguin at (px, py) touches an object's hit box.
 *
 * Examples:
 *   touches(100, 50, {kind: "rock", x: 104, y: 51}) // true
 *   touches(100, 50, {kind: "rock", x: 120, y: 51}) // false
 */
export function touches(px, py, o) {
  const k = KINDS[o.kind];
  return Math.abs(px - o.x) < k.hw + PENGUIN_HIT.hw && py > o.y - k.h - PENGUIN_HIT.h && py < o.y + PENGUIN_HIT.h;
}

/**
 * Pure function. The heading that points from the penguin toward the pointer, limited to across the slope
 * (a pointer uphill points straight across, toward its side).
 *
 * Examples:
 *   aimAngle({x: 0, y: 0}, {x: 0, y: 50}) // 0
 *   aimAngle({x: 0, y: 0}, {x: 30, y: -10}) // Math.PI / 2
 */
export function aimAngle(p, aim) {
  const dx = aim.x - p.x, dy = aim.y - p.y;
  if (dy <= 0) return dx === 0 ? p.angle : Math.sign(dx) * Math.PI / 2;
  return Math.atan2(dx, dy);
}

/**
 * Pure function. Moves `value` toward `target` by at most `step`.
 *
 * Examples:
 *   approach(0, 1, 0.25) // 0.25
 *   approach(0.9, 1, 0.25) // 1
 */
export function approach(value, target, step) {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

/**
 * Pure function. The penguin's new heading and speed after steering for dt seconds.
 * input: {left, right, up, down, turbo, aim: {x, y} | null}
 *
 * Examples:
 *   steer({x: 0, y: 0, angle: 0, speed: 10}, {right: true}, 0.1).angle > 0 // true
 *   steer({x: 0, y: 0, angle: 0, speed: 0, air: 0}, {}, 1).speed > 15 // true
 *   steer({x: 0, y: 0, angle: Math.PI / 2, speed: 5, air: 0}, {}, 1).speed < 5 // true
 */
export function steer(p, input, dt) {
  const limit = Math.PI / 2;
  let angle = p.angle;
  if (input.aim) angle = approach(angle, aimAngle(p, input.aim), TURN_RATE * dt);
  if (input.left) angle -= TURN_RATE * dt;
  if (input.right) angle += TURN_RATE * dt;
  if (input.down) angle = approach(angle, 0, STRAIGHTEN_RATE * dt);
  angle = Math.max(-limit, Math.min(limit, angle));
  let speed = p.speed * Math.exp(-Math.abs(angle - p.angle) * TURN_LOSS);
  if (p.air <= 0) {
    const pull = GRAVITY * (input.turbo ? TURBO : 1) * Math.cos(angle);
    speed = Math.max(0, speed + (pull - DRAG * speed - (input.up ? BRAKE : 0)) * dt);
    const sideways = Math.abs(angle) > limit - 0.01;
    if (sideways && speed < WADDLE && ((angle > 0 && input.right) || (angle < 0 && input.left))) speed = WADDLE;
  }
  return {...p, angle, speed};
}

/**
 * Pure function. Height of the penguin above the snow during a jump (a parabola over airTotal seconds).
 *
 * Examples:
 *   jumpHeight({air: 0, airTotal: 1}) // 0
 *   jumpHeight({air: 0.5, airTotal: 1}) // 18
 */
export function jumpHeight(p) {
  if (p.air <= 0) return 0;
  const s = 1 - p.air / p.airTotal;  // 0..1 through the jump
  return 4 * AIR_HEIGHT * p.airTotal * s * (1 - s);
}

/**
 * Pure function. What happens when the sliding penguin meets an object: the new state (and its sound events).
 *
 * Examples:
 *   meet({...newRun(1), p: {...newRun(1).p, speed: 10}}, {id: "a", kind: "rock", x: 0, y: 0}).p.crash > 0 // true
 *   meet(newRun(1), {id: "a", kind: "fish", x: 0, y: 0}).fish // 1
 */
export function meet(state, o) {
  const used = {...state.used, [o.id]: true}, p = state.p;
  const hit = (changes, event, float) => ({...state, ...changes, used, events: [...state.events, event],
    floats: float ? [...state.floats, {x: o.x, y: o.y - 10, text: float, age: 0}] : state.floats});
  if (o.kind === "tree" || o.kind === "rock") return hit({p: {...p, speed: 0, crash: CRASH_TIME}}, "thud");
  if (o.kind === "hole") return hit({p: {...p, x: o.x, y: o.y - 2, speed: 0, swim: SWIM_TIME}}, "splash");
  if (o.kind === "drift") return hit({p: {...p, speed: p.speed * DRIFT_KEEP}}, "puff");
  if (o.kind === "fish") return hit({fish: state.fish + 1}, "fish", `+${FISH_POINTS}`);
  if (o.kind === "ramp") {
    const air = AIR_BASE + p.speed * AIR_PER_SPEED;
    return hit({p: {...p, air, airTotal: air}}, "jump");
  }
  return state;
}

/**
 * Pure function. True if moving from y0 to y1 at x passed between a gate's flags.
 *
 * Examples:
 *   throughGate({kind: "gate", x: 50, y: 100}, 40, 98, 103) // true
 *   throughGate({kind: "gate", x: 50, y: 100}, 90, 98, 103) // false
 */
export function throughGate(o, x, y0, y1) {
  return y0 < o.y && y1 >= o.y && Math.abs(x - o.x) < GATE_W / 2;
}

/**
 * Pure function. The walrus's ending: where the penguin flies when burped out, as {x, y, h} (h above the snow) at
 * time t, from the walrus's mouth to its landing spot.
 *
 * Examples:
 *   burpFlight({x: 0, y: 0}, ENDING.burp).h // 0
 *   burpFlight({x: 0, y: 0}, ENDING.land).x // 40
 */
export function burpFlight(ending, t) {
  const s = Math.max(0, Math.min(1, (t - ENDING.burp) / (ENDING.land - ENDING.burp)));
  return {x: ending.x + 40 * s, y: ending.y + 6 * s, h: 50 * s * (1 - s)};
}

/**
 * Pure function. Advances the game by dt seconds with the player's input. Sound events of this step are in
 * the result's `events`.
 *
 * Examples:
 *   step(newRun(1), {down: true}, 0.1).phase // "sliding"
 *   step(step(newRun(1), {down: true}, 0.1), {}, 0.5).p.y > 0 // true
 */
export function step(state, input, dt) {
  state = {...state, events: [], floats: state.floats.map(f => ({...f, age: f.age + dt})).filter(f => f.age < FLOAT_LIFE)};
  if (state.phase === "over") return stepEnding(state, dt);
  if (state.phase === "ready") {
    if (!(input.down || input.left || input.right || input.aim)) return state;
    state = {...state, phase: "sliding"};
  }
  state = {...state, t: state.t + dt};
  let p = state.p;
  if (p.crash > 0 || p.swim > 0) {
    p = {...p, crash: Math.max(0, p.crash - dt), swim: Math.max(0, p.swim - dt), speed: 0};
    if (state.p.swim > 0 && p.swim === 0) p = {...p, y: p.y + 10, angle: 0};  // climbs out below the hole
    return stepWalrus({...state, p}, dt);
  }
  p = steer(p, input, dt);
  const wasAir = p.air > 0;
  const x0 = p.x, y0 = p.y, move = p.speed * METRE * dt;
  p = {...p, x: p.x + Math.sin(p.angle) * move, y: p.y + Math.cos(p.angle) * move, air: Math.max(0, p.air - dt)};
  state = {...state, p};
  if (wasAir && p.air === 0) {
    const points = Math.round(p.airTotal * AIR_POINTS);
    state = {...state, bonus: state.bonus + points, floats: [...state.floats, {x: p.x, y: p.y - 14, text: `+${points}`, age: 0}]};
  }
  for (const o of objectsIn(p.x - CELL / 2, p.y - CELL / 2, p.x + CELL / 2, p.y + CELL / 2, state.seed)) {
    if (state.used[o.id]) continue;
    if (o.kind === "gate") {
      if (throughGate(o, p.x, y0, p.y)) state = {...state, gates: state.gates + 1, used: {...state.used, [o.id]: true},
        events: [...state.events, "gate"], floats: [...state.floats, {x: o.x, y: o.y - 12, text: `+${GATE_POINTS}`, age: 0}]};
      continue;
    }
    if (state.p.air > 0 || !touches(state.p.x, state.p.y, o)) continue;
    state = meet(state, o);
  }
  const last = state.track.at(-1);
  if (state.p.air === 0 && (!last || Math.hypot(state.p.x - last[0], state.p.y - last[1]) >= TRACK_STEP))
    state = {...state, track: [...state.track.slice(-TRACK_MAX + 1), [Math.round(state.p.x), Math.round(state.p.y)]]};
  if (Math.hypot(x0 - state.p.x, y0 - state.p.y) > CELL) throw new Error("Toboggan step moved too far; dt is too large");
  return stepWalrus(state, dt);
}

/**
 * Pure function. The walrus: comes out after state.walrusAt metres, chases faster and faster, and ends the game
 * when it catches the penguin.
 *
 * Examples:
 *   stepWalrus({...newRun(1), p: {...newRun(1).p, y: 8000}, events: []}, 0.1).walrus !== null // true
 */
export function stepWalrus(state, dt) {
  let w = state.walrus;
  if (!w) {
    if (metres(state) < state.walrusAt) return state;
    return {...state, walrus: {x: state.p.x + 30, y: state.p.y - WALRUS_SPAWN, t: 0, frame: 0}, events: [...state.events, "growl"]};
  }
  const dx = state.p.x - w.x, dy = state.p.y - w.y, dist = Math.hypot(dx, dy);
  if (dist < CATCH) return {...state, phase: "over", ending: {t: 0, x: w.x, y: w.y}, walrus: null, events: [...state.events, "chomp"]};
  const move = Math.min(dist, (WALRUS_SPEED + WALRUS_GROWTH * w.t) * METRE * dt);
  w = {...w, t: w.t + dt, x: w.x + dx / dist * move, y: w.y + dy / dist * move, frame: (w.frame + dt * 6) % 2};
  return {...state, walrus: w};
}

/**
 * Pure function. Advances the walrus ending's clock by dt; the step that passes the burp gets the "burp" event.
 *
 * Examples:
 *   stepEnding({...newRun(1), phase: "over", ending: {t: 1.65, x: 0, y: 0}}, 0.1).events // ["burp"]
 *   stepEnding({...newRun(1), phase: "over", ending: {t: 0.2, x: 0, y: 0}}, 0.1).events // []
 */
export function stepEnding(state, dt) {
  const t = state.ending.t + dt, burp = state.ending.t < ENDING.burp && t >= ENDING.burp;
  return {...state, ending: {...state.ending, t}, events: burp ? ["burp"] : []};
}

/**
 * Pure function. The penguin's look: "crash", "swim", "air", "tuck" (turbo) or "slide".
 *
 * Examples:
 *   penguinLook({crash: 1, swim: 0, air: 0}, false) // "crash"
 *   penguinLook({crash: 0, swim: 0, air: 0}, true) // "tuck"
 */
export function penguinLook(p, turbo) {
  if (p.crash > 0) return "crash";
  if (p.swim > 0) return "swim";
  if (p.air > 0) return "air";
  return turbo ? "tuck" : "slide";
}

export {GATE_W};
