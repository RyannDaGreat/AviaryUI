/*
  The ball simulation. No DOM, no audio, no rendering: a World holds a table's colliders and the balls, and update(dt)
  advances them. It is deterministic (no Math.random), so scripted runs in tests/ repeat exactly.

  How tunnelling is prevented. Each frame is cut into substeps so that no ball moves more than SAFE_MOVE_RATIO of its radius
  relative to anything it can hit (a moving flipper tip counts: its speed is added to the ball's). A zero-thickness wall
  then can never be jumped: after every substep the ball is at least (1 - ratio) radii from the wall, so its centre cannot
  reach the far side before contact resolves. Flippers are capsules, so their swing is covered by the same rule.

  Units: table units (about 1 mm), seconds. y points DOWN. Gravity is the slope's share of 9.81 m/s^2.
*/
import {clamp, closestOnSegment, cumulativeLengths, lerp, offsetPolyline, pointAlong, projectOnPolyline, polylineLength, smoothPath, smoothstep, DEG} from "./geom.js";
import {LAYER_BOTH, LAYER_FIELD, LAYER_RAISED, normalizeTable} from "./table.js";

const GRAVITY_MM = 9810;                // mm/s^2: a ball falling freely; table units are millimetres
const ROLLING_FACTOR = 5 / 7;           // a rolling (not sliding) solid ball accelerates down a slope at 5/7 of g sin(slope)
const SAFE_MOVE_RATIO = 0.28;           // max relative motion per substep, as a share of the ball radius (see the header)
const MAX_SUBSTEP = 1 / 240;            // s; also keeps slow rolling accurate
const MAX_FRAME_DT = 1 / 20;            // s; a hidden tab or a pause must not produce one giant step
const MAX_BALL_SPEED = 7000;            // u/s; a real ball tops out near 6000; also bounds the substep count
const REST_SPEED = 130;                 // u/s; slower impacts do not bounce, so a rolling ball does not jitter on a wall or flipper
const AIR_DRAG = 0.06;                  // 1/s; velocity lost to rolling resistance
const SOLVER_PASSES = 3;                // collision passes per substep; a ball squeezed between two parts settles in a few
const BALL_BOUNCE = 0.88;               // ball against ball
const KICK_COOLDOWN = 0.07;             // s; a bumper or slingshot fires once per touch
const TARGET_MIN_SPEED = 60;            // u/s; a target registers only a real hit, not a ball rolling along it
const SLING_MIN_SPEED = 90;
const SPINNER_GAIN = 0.075;             // spin (rad/s) added per u/s of crossing speed
const SPINNER_DRAG = 1.1;               // 1/s
const SPINNER_BRAKE = 0.985;            // share of speed a ball keeps passing a spinner
const FLIPPER_RETURN_RATIO = 0.6;       // a released flipper swings down at this share of its up speed (spring return)
const PLUNGER_PULL_SECONDS = 0.85;      // full pull
const PLUNGER_MAX_SPEED = 3200;         // u/s at full pull
const PLUNGER_BOUNCE = 0.12;
const SAUCER_CAPTURE_SPEED = 1700;      // u/s; a faster ball skips over the hole
const SAUCER_CAPTURE_RADIUS = 0.62;     // share of the hole's radius a ball centre must be inside
const SAUCER_COOLDOWN = 0.7;            // s a freshly ejected ball is ignored
const MAGNET_DRAG = 0.6;                // 1/s extra damping inside a magnet field so a ball can be held
const RAMP_ENTRY_TOLERANCE = 0.3;       // a ball enters a ramp when its centre is within width/2 - r * this of the middle
const BALL_SEARCH_SPEED = 12;           // u/s; a ball slower than this for BALL_SEARCH_SECONDS outside a lane is stuck
export const BALL_SEARCH_SECONDS = 12;  // a real machine searches after tens of seconds without a switch; a held cradle must not count
const ESCAPE_MARGIN = 80;               // u; beyond the table edge by this much a ball counts as escaped (a bug net, tests assert none)
const NUDGE_SPEED = 170;                // u/s added to every ball by one nudge
const DROP_HIT_SPEED = 55;
const RAMP_SIDE_SLOPE = 9810;           // a ball climbing a ramp pays the full gravity of its height gain

/**
 * Pure function. Reflects a ball velocity off a surface that itself moves, with restitution and Coulomb friction.
 * @param {number} vx  ball velocity
 * @param {number} vy
 * @param {number} nx  unit normal pointing from the surface to the ball
 * @param {number} ny
 * @param {number} sx  surface velocity at the contact (0 for a wall)
 * @param {number} sy
 * @param {number} e  restitution (bounce)
 * @param {number} mu  friction coefficient
 * @returns {{vx: number, vy: number, impact: number}} new velocity; impact = approach speed along the normal (0 if it was moving apart)
 * @example bounce(0, 500, 0, -1, 0, 0, 0.5, 0) // ball falling on a floor: {vx: 0, vy: -250, impact: 500}
 * @example bounce(0, 50, 0, -1, 0, 0, 0.5, 0).vy // 0: a slow touch does not bounce
 */
export function bounce(vx, vy, nx, ny, sx, sy, e, mu) {
  const rx = vx - sx, ry = vy - sy;
  const vn = rx * nx + ry * ny;
  if (vn >= 0) return {vx, vy, impact: 0};
  const restitution = -vn < REST_SPEED ? 0 : e;
  const dn = -(1 + restitution) * vn;
  let ox = rx + dn * nx, oy = ry + dn * ny;
  const tx = ox - (ox * nx + oy * ny) * nx, ty = oy - (ox * nx + oy * ny) * ny;
  const tlen = Math.hypot(tx, ty);
  if (tlen > 1e-9) {
    const cut = Math.min(tlen, mu * dn);
    ox -= tx / tlen * cut; oy -= ty / tlen * cut;
  }
  return {vx: ox + sx, vy: oy + sy, impact: -vn};
}

/** Pure function. A new ball with every field the simulation reads. */
function makeBall(id, x, y, vx = 0, vy = 0, layer = LAYER_FIELD) {
  return {id, x, y, vx, vy, px: x, py: y, layer, z: 0, ramp: null, held: null, inside: new Set(), slowTime: 0, age: 0, launched: false};
}

export class World {
  /**
   * Command. Builds the colliders of a table (normalised first). Writes nothing outside itself.
   * @param {object} rawTable
   * @param {{seed?: number}} [options]
   */
  constructor(rawTable) {
    this.table = normalizeTable(rawTable);
    const table = this.table;
    this.r = table.ball;
    this.gravity = GRAVITY_MM * ROLLING_FACTOR * Math.sin(table.slope * DEG);
    this.time = 0;
    this.balls = [];
    this.events = [];
    this.nextBallId = 1;
    this.input = {left: false, right: false, plunger: false};
    this.tilted = false;
    this.segs = [];        // static (and drop/target) segments
    this.circles = [];     // posts and bumpers
    this.flippers = [];
    this.spinners = [];
    this.rollovers = [];
    this.saucers = [];
    this.magnets = [];
    this.ramps = [];
    this.parts = new Map(table.parts.map(part => [part.id, part]));
    this.state = new Map();  // part id -> animation/runtime state, for the renderer
    this.plunger = null;
    for (const part of table.parts) this.build(part);
  }

  /** Command. Adds the colliders of one part. */
  build(part) {
    const handlers = {
      wall: () => this.buildWall(part), post: () => this.circles.push({kind: "post", part, x: part.x, y: part.y, r: part.r, e: part.restitution, layer: part.layer}),
      bumper: () => { this.circles.push({kind: "bumper", part, x: part.x, y: part.y, r: part.r, e: 0.5, layer: part.layer, last: -9}); this.state.set(part.id, {hit: -9}); },
      sling: () => this.buildSling(part), target: () => this.buildTarget(part), drop: () => this.buildDrop(part),
      spinner: () => this.buildSpinner(part), rollover: () => { this.rollovers.push({part, x: part.x, y: part.y, r: part.r, layer: part.layer}); this.state.set(part.id, {hit: -9}); },
      saucer: () => { this.saucers.push({part, x: part.x, y: part.y, r: part.r, layer: part.layer, ball: null, ignoreUntil: 0}); this.state.set(part.id, {hit: -9}); },
      magnet: () => { this.magnets.push({part, x: part.x, y: part.y, r: part.r, strength: part.strength, active: part.always, layer: part.layer}); this.state.set(part.id, {on: part.always}); },
      gate: () => this.buildGate(part), flipper: () => this.buildFlipper(part), plunger: () => this.buildPlunger(part), ramp: () => this.buildRamp(part),
      light: () => {}, decor: () => {},
    };
    handlers[part.type]();
  }

  /** Command. A wall is a polyline of segments (smoothed if asked). */
  buildWall(part) {
    const pts = part.smooth ? smoothPath(part.pts, part.closed) : (part.closed ? [...part.pts, part.pts[0]] : part.pts);
    part.flat = pts;
    for (let i = 0; i + 1 < pts.length; i++) this.addSeg(pts[i], pts[i + 1], {kind: "wall", part, e: part.restitution, f: part.friction, layer: part.layer});
  }

  /** Command. Adds one static segment. */
  addSeg(a, b, extra) {
    this.segs.push({ax: a[0], ay: a[1], bx: b[0], by: b[1], ...extra});
  }

  buildSling(part) {
    this.addSeg(part.a, part.b, {kind: "sling", part, e: part.restitution, f: 0.1, layer: part.layer, last: -9});
    this.state.set(part.id, {hit: -9});
  }

  buildTarget(part) {
    this.addSeg(part.a, part.b, {kind: "target", part, e: part.restitution, f: 0.1, layer: part.layer, last: -9});
    this.state.set(part.id, {hit: -9});
  }

  buildDrop(part) {
    const state = {down: false, hit: -9, pos: 0};
    this.state.set(part.id, state);
    this.addSeg(part.a, part.b, {kind: "drop", part, state, e: part.restitution, f: 0.1, layer: part.layer});
  }

  buildGate(part) {
    this.addSeg(part.a, part.b, {kind: "gate", part, e: 0.3, f: 0, layer: part.layer, dir: part.dir});
    this.state.set(part.id, {hit: -9});
  }

  buildSpinner(part) {
    const half = part.length / 2, a = part.angle * DEG;
    const spinner = {part, ax: part.x - Math.cos(a) * half, ay: part.y - Math.sin(a) * half, bx: part.x + Math.cos(a) * half, by: part.y + Math.sin(a) * half, omega: 0, phase: 0, layer: part.layer, count: 0};
    this.spinners.push(spinner);
    this.state.set(part.id, spinner);
  }

  buildFlipper(part) {
    const flipper = {part, x: part.x, y: part.y, length: part.length, rb: part.baseR, rt: part.tipR, rest: part.rest * DEG, up: part.up * DEG, speed: part.speed, bounce: part.bounce, mu: part.friction,
      theta: part.rest * DEG, omega: 0, side: part.side, held: false, layer: part.layer};
    this.flippers.push(flipper);
    this.state.set(part.id, flipper);
  }

  buildPlunger(part) {
    this.plunger = {part, x: part.x, y: part.y + 0, width: part.width, travel: part.travel, pull: 0, tip: part.y, vy: 0, firing: false, power: part.power};
    this.state.set(part.id, this.plunger);
  }

  /** Command. A ramp or wire habitrail: side rails on the raised layer, an entry and an exit gate, and a height profile. */
  buildRamp(part) {
    const centre = part.smooth ? smoothPath(part.pts) : part.pts;
    const cum = cumulativeLengths(centre);
    const total = cum.at(-1);
    const half = part.width / 2;
    const ramp = {part, centre, cum, total, half, height: part.height, left: offsetPolyline(centre, -half), right: offsetPolyline(centre, half)};
    for (const rail of [ramp.left, ramp.right]) {
      for (let i = 0; i + 1 < rail.length; i++) this.addSeg(rail[i], rail[i + 1], {kind: "rail", part, e: 0.35, f: 0.05, layer: LAYER_RAISED});
    }
    for (const rail of [ramp.left, ramp.right]) this.circles.push({kind: "post", part, x: rail[0][0], y: rail[0][1], r: 3, e: 0.5, layer: LAYER_FIELD});  // mouth posts: a ball on the playfield bounces off the rail ends
    this.ramps.push(ramp);
    this.state.set(part.id, {count: 0, hit: -9, ramp});
  }

  /**
   * Pure function. Height above the playfield of a ramp at distance s along it. It climbs over the first 30%, stays, and lowers at the exit.
   * @example rampHeight({total: 100, height: 40}, 50) // 40
   * @example rampHeight({total: 100, height: 40}, 0) // 0
   */
  static rampHeight(ramp, s) {
    const t = ramp.total || 1;
    return ramp.height * smoothstep(0, 0.3 * t, s) * (1 - 0.7 * smoothstep(0.82 * t, t, s));
  }

  // ---- Public controls -------------------------------------------------------------------------------------------

  /** Command. Puts a new ball on the plunger and returns it. */
  serve() {
    const plunger = this.plunger;
    if (!plunger) throw new Error("This table has no plunger");
    return this.addBall(plunger.x, plunger.tip - this.r - 0.01, 0, 0);
  }

  /** Command. Adds a ball anywhere. @returns the ball */
  addBall(x, y, vx = 0, vy = 0, layer = LAYER_FIELD) {
    const ball = makeBall(this.nextBallId++, x, y, vx, vy, layer);
    this.balls.push(ball);
    return ball;
  }

  /** Command. Removes a ball. */
  removeBall(ball) {
    if (ball.held) { ball.held.ball = null; ball.held = null; }
    this.balls = this.balls.filter(other => other !== ball);
  }

  /** Command. Shakes the table: every ball gets a push (dx, dy are -1, 0 or 1 style directions). */
  nudge(dx, dy) {
    for (const ball of this.balls) {
      if (ball.held) continue;
      ball.vx += dx * NUDGE_SPEED;
      ball.vy += dy * NUDGE_SPEED;
    }
  }

  /** Command. Brings every standing drop target of a group back up (all of them when group is "*"). */
  resetDrops(group) {
    for (const seg of this.segs) {
      if (seg.kind === "drop" && (group === "*" || seg.part.group === group)) seg.state.down = false;
    }
  }

  /** Query. Drop targets of a group: {total, down}. */
  dropCount(group) {
    const drops = this.segs.filter(seg => seg.kind === "drop" && seg.part.group === group);
    return {total: drops.length, down: drops.filter(seg => seg.state.down).length};
  }

  /** Command. Turns a magnet on or off. */
  setMagnet(id, on) {
    const magnet = this.magnets.find(each => each.part.id === id);
    if (!magnet) throw new Error(`No magnet "${id}"`);
    magnet.active = on;
    this.state.get(id).on = on;
  }

  /** Command. Lets a held ball out of a saucer. @returns whether a ball was held */
  kick(id) {
    const saucer = this.saucers.find(each => each.part.id === id);
    if (!saucer) throw new Error(`No saucer "${id}"`);
    const ball = saucer.ball;
    if (!ball) return false;
    const a = saucer.part.angle * DEG;
    ball.held = null;
    saucer.ball = null;
    saucer.ignoreUntil = this.time + SAUCER_COOLDOWN;
    ball.x = saucer.x + Math.cos(a) * saucer.r * 0.7;
    ball.y = saucer.y + Math.sin(a) * saucer.r * 0.7;
    ball.vx = Math.cos(a) * saucer.part.power;
    ball.vy = Math.sin(a) * saucer.part.power;
    this.state.get(id).hit = this.time;
    this.emit("saucerKick", id, saucer.x, saucer.y, ball);
    return true;
  }

  /** Query. Balls currently held in a saucer. */
  heldBalls() {
    return this.balls.filter(ball => ball.held);
  }

  /** Command. Records an event for the game layer. */
  emit(type, id, x, y, ball, extra) {
    this.events.push({type, id, x, y, ball, time: this.time, ...extra});
  }

  /** Command. Returns and clears the events since the last call. */
  takeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ---- Stepping --------------------------------------------------------------------------------------------------

  /**
   * Command. Advances the simulation by dt seconds in as many substeps as the fastest relative motion needs.
   * @param {number} dt  seconds (clamped to MAX_FRAME_DT)
   * @returns {number} substeps used
   */
  update(dt) {
    dt = Math.min(dt, MAX_FRAME_DT);
    this.updateInput();
    const steps = this.substepCount(dt);
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this.step(h);
    return steps;
  }

  /** Query. Substeps needed so that no ball moves SAFE_MOVE_RATIO of its radius relative to a moving flipper or plunger. */
  substepCount(dt) {
    let vmax = 0;
    for (const ball of this.balls) if (!ball.held) vmax = Math.max(vmax, Math.hypot(ball.vx, ball.vy));
    vmax = Math.min(vmax, MAX_BALL_SPEED);
    let tip = 0;
    for (const f of this.flippers) tip = Math.max(tip, Math.abs(this.flipperTargetOmega(f)) * f.length);
    if (this.plunger?.firing) tip = Math.max(tip, Math.abs(this.plunger.vy));
    const bySpeed = Math.ceil((vmax + tip) * dt / (SAFE_MOVE_RATIO * this.r));
    return Math.max(Math.ceil(dt / MAX_SUBSTEP), bySpeed);
  }

  /** Query. The angular speed a flipper would move at right now (0 at its stop). */
  flipperTargetOmega(f) {
    const goal = this.flipperWanted(f) ? f.up : f.rest;
    if (f.theta === goal) return 0;
    return Math.sign(goal - f.theta) * f.speed * (goal === f.up ? 1 : FLIPPER_RETURN_RATIO);
  }

  /** Query. Whether the key of this flipper is held (a tilted table has dead flippers). */
  flipperWanted(f) {
    return !this.tilted && (f.side === "left" ? this.input.left : this.input.right);
  }

  /** Command. Turns the input flags into flipper and plunger events (key down / key up). */
  updateInput() {
    for (const f of this.flippers) {
      const wanted = this.flipperWanted(f);
      if (wanted !== f.held) {
        f.held = wanted;
        this.emit("flipper", f.part.id, f.x, f.y, null, {dir: wanted ? "up" : "down", side: f.side});
      }
    }
  }

  /** Command. One substep of h seconds. */
  step(h) {
    this.time += h;
    this.stepFlippers(h);
    this.stepPlunger(h);
    this.stepSpinners(h);
    for (const ball of this.balls) {
      ball.px = ball.x; ball.py = ball.y;
      if (ball.held) continue;
      ball.age += h;
      this.applyForces(ball, h);
      ball.x += ball.vx * h;
      ball.y += ball.vy * h;
    }
    for (let pass = 0; pass < SOLVER_PASSES; pass++) this.collideAll(pass === 0, h);
    for (const ball of this.balls) if (!ball.held) this.senseBall(ball, h);
    this.checkBounds(h);
  }

  /** Command. Gravity, magnets, ramp slope and drag for one ball. */
  applyForces(ball, h) {
    ball.vy += this.gravity * h;
    let drag = AIR_DRAG;
    for (const magnet of this.magnets) {
      if (!magnet.active || (magnet.layer !== LAYER_BOTH && magnet.layer !== ball.layer)) continue;
      const dx = magnet.x - ball.x, dy = magnet.y - ball.y, d = Math.hypot(dx, dy);
      if (d > magnet.r || d < 1e-6) continue;
      const pull = magnet.strength * (1 - d / magnet.r);
      ball.vx += dx / d * pull * h;
      ball.vy += dy / d * pull * h;
      drag += MAGNET_DRAG;
    }
    if (ball.ramp) this.applyRampSlope(ball, h);
    const damping = Math.exp(-drag * h);
    ball.vx *= damping; ball.vy *= damping;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > MAX_BALL_SPEED) { ball.vx *= MAX_BALL_SPEED / speed; ball.vy *= MAX_BALL_SPEED / speed; }
  }

  /** Command. A ball on a ramp feels the ramp's slope along its path and gets its height for drawing. */
  applyRampSlope(ball, h) {
    const ramp = ball.ramp;
    const p = projectOnPolyline(ramp.centre, ramp.cum, ball.x, ball.y);
    const delta = Math.max(4, ramp.total / 60);
    const slope = (World.rampHeight(ramp, p.s + delta) - World.rampHeight(ramp, p.s - delta)) / (2 * delta);
    const tangent = pointAlong(ramp.centre, ramp.cum, p.s);
    ball.vx -= RAMP_SIDE_SLOPE * slope * tangent.dx * h;
    ball.vy -= RAMP_SIDE_SLOPE * slope * tangent.dy * h;
    ball.z = World.rampHeight(ramp, p.s);
  }

  /** Command. Moves every flipper one substep. */
  stepFlippers(h) {
    for (const f of this.flippers) {
      const goal = this.flipperWanted(f) ? f.up : f.rest;
      const rate = f.speed * (goal === f.up ? 1 : FLIPPER_RETURN_RATIO);
      const move = clamp(goal - f.theta, -rate * h, rate * h);
      f.theta += move;
      f.omega = h > 0 ? move / h : 0;
    }
  }

  /** Command. Pulls and fires the plunger. */
  stepPlunger(h) {
    const p = this.plunger;
    if (!p) return;
    if (this.input.plunger && !p.firing) {
      if (p.pull === 0) this.emit("plungerPull", p.part.id, p.x, p.y, null);
      p.pull = Math.min(1, p.pull + h / PLUNGER_PULL_SECONDS);
      p.tip = p.y + p.pull * p.travel;
      p.vy = 0;
    } else if (!this.input.plunger && p.pull > 0.02 && !p.firing) {
      p.firing = true;
      p.vy = -p.pull * PLUNGER_MAX_SPEED * p.power;
      this.emit("launch", p.part.id, p.x, p.y, null, {power: p.pull});
      for (const ball of this.balls) if (Math.abs(ball.x - p.x) < p.width && Math.abs(ball.y - (p.tip - this.r)) < this.r * 1.5) ball.launched = true;
    } else if (!this.input.plunger && !p.firing) {
      p.pull = 0; p.tip = p.y; p.vy = 0;
    }
    if (p.firing) {
      p.tip += p.vy * h;
      if (p.tip <= p.y) { p.tip = p.y; p.vy = 0; p.firing = false; p.pull = 0; }
    }
  }

  /** Command. Spinner plates coast and slow down. */
  stepSpinners(h) {
    for (const s of this.spinners) {
      s.omega *= Math.exp(-SPINNER_DRAG * h);
      const before = Math.floor(s.phase / Math.PI);
      s.phase += s.omega * h;
      const after = Math.floor(s.phase / Math.PI);
      if (after !== before) { s.count++; this.emit("spinner", s.part.id, s.part.x, s.part.y, null, {count: s.count}); }
    }
  }

  /** Command. All collisions of one pass: balls against static parts, flippers, the plunger and each other. */
  collideAll(firstPass, h) {
    const nb = this.balls.length;
    for (let i = 0; i < nb; i++) {
      const ball = this.balls[i];
      if (ball.held) continue;
      for (const seg of this.segs) if (seg.layer === LAYER_BOTH || seg.layer === ball.layer) this.collideSeg(ball, seg);
      for (const c of this.circles) if (c.layer === LAYER_BOTH || c.layer === ball.layer) this.collideCircle(ball, c);
      if (ball.layer === LAYER_FIELD) {
        for (const f of this.flippers) this.collideFlipper(ball, f);
        if (this.plunger) this.collidePlunger(ball);
      }
    }
    if (firstPass) this.collideBalls();
  }

  /** Command. Ball against a segment (wall, sling, target, drop target, rail, gate). */
  collideSeg(ball, s) {
    if (s.kind === "drop" && s.state.down) return;
    const r = this.r;
    const c = closestOnSegment(ball.x, ball.y, s.ax, s.ay, s.bx, s.by);
    const dx = ball.x - c.x, dy = ball.y - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return;
    let d = Math.sqrt(d2), nx, ny;
    if (d > 1e-6) { nx = dx / d; ny = dy / d; } else {
      const len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1;
      nx = -(s.by - s.ay) / len; ny = (s.bx - s.ax) / len;
      if (nx * (ball.px - c.x) + ny * (ball.py - c.y) < 0) { nx = -nx; ny = -ny; }
      d = 0;
    }
    if (s.kind === "gate") {
      const len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1;
      const gx = -(s.by - s.ay) / len * s.dir, gy = (s.bx - s.ax) / len * s.dir;  // the way a ball may pass
      if ((ball.x - s.ax) * gx + (ball.y - s.ay) * gy <= 0) return;  // still behind the gate: it swings open
      if (ball.vx * nx + ball.vy * ny >= 0) return;  // already through and moving away
    }
    ball.x += nx * (r - d);
    ball.y += ny * (r - d);
    const result = bounce(ball.vx, ball.vy, nx, ny, 0, 0, s.e, s.f);
    ball.vx = result.vx; ball.vy = result.vy;
    if (result.impact > 0) this.afterSegHit(ball, s, result.impact, nx, ny, c);
  }

  /** Query. Whether a hit normal points out of the front (ball side) of a slingshot, so a ball sliding along its back wall is not kicked. */
  onSlingFront(s, nx, ny) {
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1;
    return (-(s.by - s.ay) / len * s.part.side) * nx + ((s.bx - s.ax) / len * s.part.side) * ny > 0.5;
  }

  /** Command. Kicks, scores and events after a ball hit a segment. */
  afterSegHit(ball, s, impact, nx, ny, point) {
    const id = s.part.id;
    if (s.kind === "sling" && impact > SLING_MIN_SPEED && this.time - s.last > KICK_COOLDOWN && this.onSlingFront(s, nx, ny)) {
      s.last = this.time;
      const along = ball.vx * nx + ball.vy * ny;  // the solenoid gives the ball at least `kick` away from the face, so two slings cannot pump a ball faster and faster
      if (along < s.part.kick) { ball.vx += nx * (s.part.kick - along); ball.vy += ny * (s.part.kick - along); }
      this.state.get(id).hit = this.time;
      this.emit("sling", id, point.x, point.y, ball, {strength: impact});
    } else if (s.kind === "target" && impact > TARGET_MIN_SPEED && this.time - s.last > KICK_COOLDOWN * 2) {
      s.last = this.time;
      this.state.get(id).hit = this.time;
      this.emit("target", id, point.x, point.y, ball, {strength: impact});
    } else if (s.kind === "drop" && impact > DROP_HIT_SPEED) {
      s.state.down = true; s.state.hit = this.time;
      this.emit("drop", id, point.x, point.y, ball, {strength: impact, group: s.part.group});
    } else if (impact > 120) {
      this.emit("hit", id, point.x, point.y, ball, {strength: impact, kind: s.kind, style: s.part.style});
    }
  }

  /** Command. Ball against a post or a pop bumper. */
  collideCircle(ball, c) {
    const rr = this.r + c.r;
    const dx = ball.x - c.x, dy = ball.y - c.y, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return;
    const d = Math.sqrt(d2) || 1e-6;
    const nx = dx / d, ny = dy / d;
    ball.x = c.x + nx * rr; ball.y = c.y + ny * rr;
    const result = bounce(ball.vx, ball.vy, nx, ny, 0, 0, c.e, 0.05);
    ball.vx = result.vx; ball.vy = result.vy;
    if (c.kind === "bumper" && this.time - c.last > KICK_COOLDOWN) {
      c.last = this.time;
      const along = ball.vx * nx + ball.vy * ny;
      if (along < c.part.kick) { ball.vx += (c.part.kick - along) * nx; ball.vy += (c.part.kick - along) * ny; }
      this.state.get(c.part.id).hit = this.time;
      this.emit("bumper", c.part.id, c.x + nx * c.r, c.y + ny * c.r, ball, {strength: result.impact});
    } else if (result.impact > 120 && c.kind === "post") {
      this.emit("hit", c.part.id, c.x + nx * c.r, c.y + ny * c.r, ball, {strength: result.impact, kind: "post"});
    }
  }

  /** Command. Ball against a flipper (a tapered capsule that is itself turning). */
  collideFlipper(ball, f) {
    const tipX = f.x + Math.cos(f.theta) * f.length, tipY = f.y + Math.sin(f.theta) * f.length;
    const c = closestOnSegment(ball.x, ball.y, f.x, f.y, tipX, tipY);
    const rad = lerp(f.rb, f.rt, c.t);
    const reach = this.r + rad;
    const dx = ball.x - c.x, dy = ball.y - c.y, d2 = dx * dx + dy * dy;
    if (d2 >= reach * reach) return;
    let d = Math.sqrt(d2), nx, ny;
    if (d > 1e-6) { nx = dx / d; ny = dy / d; } else {
      nx = Math.sin(f.theta); ny = -Math.cos(f.theta);
      d = 0;
    }
    ball.x += nx * (reach - d);
    ball.y += ny * (reach - d);
    const cx = c.x + nx * rad, cy = c.y + ny * rad;
    const sx = -f.omega * (cy - f.y), sy = f.omega * (cx - f.x);
    const result = bounce(ball.vx, ball.vy, nx, ny, sx, sy, f.bounce, f.mu);
    ball.vx = result.vx; ball.vy = result.vy;
    if (result.impact > 200) this.emit("hit", f.part.id, cx, cy, ball, {strength: result.impact, kind: "flipper", moving: Math.abs(f.omega) > 1});
  }

  /** Command. Ball against the plunger tip (a flat plate that moves up when fired). */
  collidePlunger(ball) {
    const p = this.plunger;
    const half = p.width / 2;
    const r = this.r;
    if (ball.x < p.x - half - r || ball.x > p.x + half + r) return;
    const c = closestOnSegment(ball.x, ball.y, p.x - half, p.tip, p.x + half, p.tip);
    const dx = ball.x - c.x, dy = ball.y - c.y, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return;
    const d = Math.sqrt(d2) || 1e-6;
    const nx = dx / d, ny = dy / d;
    ball.x += nx * (r - d); ball.y += ny * (r - d);
    const result = bounce(ball.vx, ball.vy, nx, ny, 0, p.vy, PLUNGER_BOUNCE, 0.05);
    ball.vx = result.vx; ball.vy = result.vy;
  }

  /** Command. Ball against ball (equal mass, same layer). */
  collideBalls() {
    const n = this.balls.length;
    const reach = this.r * 2;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = this.balls[i], b = this.balls[j];
        if (a.held || b.held || a.layer !== b.layer) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 >= reach * reach) continue;
        const d = Math.sqrt(d2) || 1e-6;
        const nx = dx / d, ny = dy / d;
        const push = (reach - d) / 2;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        const approach = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (approach <= 0) continue;
        const j2 = approach * (1 + BALL_BOUNCE) / 2;
        a.vx -= j2 * nx; a.vy -= j2 * ny; b.vx += j2 * nx; b.vy += j2 * ny;
        if (approach > 150) this.emit("hit", "ball", (a.x + b.x) / 2, (a.y + b.y) / 2, a, {strength: approach, kind: "ball"});
      }
    }
  }

  /** Command. Switches: rollovers, spinners, saucers and the gates of ramps, from the ball's motion this substep. */
  senseBall(ball, h) {
    const track = this.state;
    for (const ro of this.rollovers) {
      if (ro.layer !== LAYER_BOTH && ro.layer !== ball.layer) continue;
      const inside = Math.hypot(ball.x - ro.x, ball.y - ro.y) < ro.r;
      const key = ro.part.id;
      if (inside && !ball.inside.has(key)) { ball.inside.add(key); track.get(key).hit = this.time; this.emit("rollover", key, ro.x, ro.y, ball); }
      else if (!inside) ball.inside.delete(key);
    }
    for (const s of this.spinners) this.senseSpinner(ball, s);
    for (const saucer of this.saucers) this.senseSaucer(ball, saucer);
    for (const ramp of this.ramps) this.senseRamp(ball, ramp);
  }

  /** Command. A ball crossing a spinner plate turns it. */
  senseSpinner(ball, s) {
    if (s.layer !== LAYER_BOTH && s.layer !== ball.layer) return;
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1;
    const nx = -(s.by - s.ay) / len, ny = (s.bx - s.ax) / len;
    const before = (ball.px - s.ax) * nx + (ball.py - s.ay) * ny;
    const after = (ball.x - s.ax) * nx + (ball.y - s.ay) * ny;
    if (before * after >= 0) return;
    const along = ((ball.x - s.ax) * (s.bx - s.ax) + (ball.y - s.ay) * (s.by - s.ay)) / len;
    if (along < -this.r || along > len + this.r) return;
    const across = ball.vx * nx + ball.vy * ny;
    s.omega += Math.sign(across || 1) * Math.abs(across) * SPINNER_GAIN;
    ball.vx *= SPINNER_BRAKE; ball.vy *= SPINNER_BRAKE;
  }

  /** Command. A slow ball over a saucer's hole falls in and is held. */
  senseSaucer(ball, saucer) {
    if (saucer.ball || this.time < saucer.ignoreUntil || ball.layer !== saucer.layer) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (Math.hypot(ball.x - saucer.x, ball.y - saucer.y) > saucer.r * SAUCER_CAPTURE_RADIUS || speed > SAUCER_CAPTURE_SPEED) return;
    saucer.ball = ball;
    ball.held = saucer;
    ball.x = saucer.x; ball.y = saucer.y; ball.vx = 0; ball.vy = 0;
    this.state.get(saucer.part.id).hit = this.time;
    this.emit("saucer", saucer.part.id, saucer.x, saucer.y, ball);
  }

  /** Command. A ball entering or leaving a ramp or habitrail through its mouth or its exit. */
  senseRamp(ball, ramp) {
    const start = ramp.centre[0], end = ramp.centre.at(-1);
    const dirStart = pointAlong(ramp.centre, ramp.cum, 0), dirEnd = pointAlong(ramp.centre, ramp.cum, ramp.total);
    const side = (x, y, p, dir) => (x - p[0]) * dir.dx + (y - p[1]) * dir.dy;
    if (ball.layer === LAYER_FIELD) {
      const before = side(ball.px, ball.py, start, dirStart), after = side(ball.x, ball.y, start, dirStart);
      if (before < 0 && after >= 0) {
        const lateral = Math.abs((ball.x - start[0]) * -dirStart.dy + (ball.y - start[1]) * dirStart.dx);
        if (lateral < ramp.half - this.r * RAMP_ENTRY_TOLERANCE) {
          ball.layer = LAYER_RAISED; ball.ramp = ramp;
          this.state.get(ramp.part.id).hit = this.time;
          this.emit("rampEnter", ramp.part.id, ball.x, ball.y, ball);
        }
      }
    } else if (ball.ramp === ramp) {
      const beforeEnd = side(ball.px, ball.py, end, dirEnd), afterEnd = side(ball.x, ball.y, end, dirEnd);
      const beforeStart = side(ball.px, ball.py, start, dirStart), afterStart = side(ball.x, ball.y, start, dirStart);
      if (beforeEnd < 0 && afterEnd >= 0) {
        ball.layer = LAYER_FIELD; ball.ramp = null; ball.z = 0;
        this.state.get(ramp.part.id).count++;
        this.emit("ramp", ramp.part.id, ball.x, ball.y, ball);
      } else if (beforeStart >= 0 && afterStart < 0) {
        ball.layer = LAYER_FIELD; ball.ramp = null; ball.z = 0;
        this.emit("rampBack", ramp.part.id, ball.x, ball.y, ball);
      }
    }
  }

  /** Command. Drains and escapes, and a nudge for balls that stopped where they should not. */
  checkBounds(h) {
    const {width, height} = this.table;
    for (const ball of this.balls.slice()) {
      if (ball.held) continue;
      if (ball.y > height + this.r * 2) { this.removeBall(ball); this.emit("drain", "drain", ball.x, height, ball); continue; }
      if (ball.x < -ESCAPE_MARGIN || ball.x > width + ESCAPE_MARGIN || ball.y < -ESCAPE_MARGIN) {
        this.removeBall(ball); this.emit("escaped", "escaped", ball.x, ball.y, ball);
        continue;
      }
      ball.slowTime = Math.hypot(ball.vx, ball.vy) < BALL_SEARCH_SPEED ? ball.slowTime + h : 0;
    }
  }
}
