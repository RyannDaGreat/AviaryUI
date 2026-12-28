/**
 * Rigid-body simulation (Rapier, WASM) of a compiled scene. The sim owns a pose array (tiles first, then movers: balls,
 * pendulum bobs, bells, thrown balls), 7 floats each: x, y, z, qx, qy, qz, qw. Only awake bodies are read each frame;
 * their indices go in `dirty` so the renderer and the recorder touch only what moved.
 */
import RAPIER from "@dimforge/rapier3d-compat";
import {DOMINO, PHYSICS, GROUP, FALLEN_UP_Y, QUALITY} from "./constants.js";

const MAX_FRAME = 0.1;  // longest frame we simulate: after a stall we must not try to catch up in one go (that stalls longer)
const VISIT_SPAN = 0.1;  // longest stretch simulated between two reads of the bodies: a tile that falls and sleeps inside a longer one would never be seen to fall
const BELL_RING_SPEED = 0.9;  // angular speed (rad/s) of a bell that counts as a ring
const BELL_COOLDOWN = 0.35;  // seconds before a bell can ring again
const BELL_HALF_HEIGHT = 0.7, BELL_RADIUS = 0.38, BELL_HANG = 0.8;  // bell body, times its scale k; hangs BELL_HANG below its hinge
const GROUND_HALF = 400, GROUND_DEPTH = 1;  // the floor slab: wide enough to never see an edge
const MOVER_REST_SPEED = 0.15;  // units/s plus rad/s below which a ball, bob or bell no longer keeps a run going
const BOB_DAMPING = 0.25;  // a pendulum bob loses speed slowly, so it settles within about half a minute
const BALL_LINEAR_DAMPING = 0.15, BALL_ANGULAR_DAMPING = 0.5;  // rolling resistance: a ball on a flat floor stops instead of rolling forever
// Performance (found on the 6,700-tile Stress Field): the physics engine keeps every tile the falling front has touched awake,
// and its cost grows with the awake count. A tile that lies flat and still for SETTLE_TIME is turned into a fixed body, which
// cuts a big run to about a quarter of its cost. The price: a tile that has settled can no longer be pushed or knocked.
const LYING_UP_Y = Math.cos(70 * Math.PI / 180);  // a tile whose up vector is this flat or flatter counts as lying down
const SETTLE_SPEED = 0.05;  // units/s plus rad/s under which a lying tile counts as still
const SETTLE_TIME = 0.25;  // simulated seconds a lying tile must stay still before it is frozen
const HIDDEN_Y = -1000;  // where a mover waits until its first pose is written

/** Command. Loads the physics engine (WASM is bundled in the JS, no network). */
export const loadPhysics = () => RAPIER.init().then(() => RAPIER);

export class Sim {
  /**
   * Command. Builds the world for a compiled scene.
   *
   * @param {object} scene - result of compile()
   * @param {{quality: string, gravity?: number, friction?: number}} settings
   */
  constructor(scene, settings) {
    const R = RAPIER, q = QUALITY[settings.quality] ?? QUALITY.medium;
    this.scene = scene;
    this.hz = q.hz;
    this.gravity = settings.gravity ?? PHYSICS.gravity;
    this.friction = settings.friction ?? PHYSICS.friction;
    this.world = new R.World({x: 0, y: -this.gravity, z: 0});
    this.world.integrationParameters.numSolverIterations = q.iterations;
    this.time = 0;
    this.bodies = [];       // tile bodies, by tile index
    this.movers = [];       // {spec, body, held, ...}
    this.poses = new Float32Array((scene.n + scene.movers.length) * 7);
    this.poses.set(scene.poses);
    this.dirty = [];
    this.fallen = new Uint8Array(scene.n);
    this.fallenCount = 0;
    this.firstFall = null;
    this.lastFall = null;
    this.falls = [];        // tile indices that fell during the last advance()
    this.rings = [];        // bell strengths during the last advance()
    this.ringCount = 0;     // bell rings so far in this run
    this.awake = 0;
    this.calmSince = new Float64Array(scene.n).fill(-1);  // sim time since which a fallen tile has lain still; -1: not still
    this.settled = [];      // tile bodies to freeze after the current visit
    this.started = false;
    this.bellClock = new Map();
    this.#buildGround();
    this.#buildStatics();
    this.#buildTiles();
    scene.movers.forEach(spec => this.#buildMover(spec));
    this.#visit = body => {
      if (body.isFixed()) return;  // a frozen tile still shows up in the engine's active list; its pose is final
      const i = body.userData;
      const [t, r] = [body.translation(), body.rotation()];
      this.poses.set([t.x, t.y, t.z, r.x, r.y, r.z, r.w], i * 7);
      this.dirty.push(i);
      if (i < this.scene.n || this.#moving(body)) this.awake++;  // a prop that has nearly stopped does not keep the run alive
      if (i >= this.scene.n) return;
      const up = 1 - 2 * (r.x * r.x + r.z * r.z);
      if (!this.fallen[i] && up < FALLEN_UP_Y) this.#markFallen(i);
      this.#trackSettling(i, body, up);
    };
  }

  #visit;

  /**
   * Command. Notes whether a fallen tile is lying still; queues it to be frozen once it has done so for SETTLE_TIME.
   * Writes this.calmSince and this.settled.
   *
   * @param {number} i Tile index.
   * @param {object} body Its physics body.
   * @param {number} up The y component of the tile's up vector (1 standing, 0 lying flat).
   */
  #trackSettling(i, body, up) {
    const [v, w] = [body.linvel(), body.angvel()];
    const still = this.fallen[i] && up < LYING_UP_Y && Math.hypot(v.x, v.y, v.z) + Math.hypot(w.x, w.y, w.z) < SETTLE_SPEED;
    if (!still) this.calmSince[i] = -1;
    else if (this.calmSince[i] < 0) this.calmSince[i] = this.time;
    else if (this.time - this.calmSince[i] > SETTLE_TIME) this.settled.push(body);
  }

  /**
   * Query. Whether a prop body (ball, bob, bell) is still moving noticeably: linear plus angular speed above MOVER_REST_SPEED.
   * Not pure: reads the physics body.
   */
  #moving(body) {
    const [v, w] = [body.linvel(), body.angvel()];
    return Math.hypot(v.x, v.y, v.z) + Math.hypot(w.x, w.y, w.z) > MOVER_REST_SPEED;
  }

  #buildGround() {
    const R = RAPIER, body = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, -GROUND_DEPTH, 0));
    this.world.createCollider(R.ColliderDesc.cuboid(GROUND_HALF, GROUND_DEPTH, GROUND_HALF).setFriction(PHYSICS.floorFriction).setCollisionGroups(this.#groups(GROUP.static)), body);
  }

  /** Pure function. Rapier collision-group word: membership in the high 16 bits, filter in the low 16 (collide with all). */
  #groups = membership => (membership << 16) | 0xffff;

  #buildStatics() {
    const R = RAPIER;
    for (const s of this.scene.statics) {
      const body = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(s.x, s.y, s.z).setRotation({x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3]}));
      this.world.createCollider(R.ColliderDesc.cuboid(s.sx / 2, s.sy / 2, s.sz / 2).setFriction(PHYSICS.floorFriction).setCollisionGroups(this.#groups(GROUP.static)), body);
    }
  }

  #buildTiles() {
    const R = RAPIER, {n, poses, scale} = this.scene, groups = this.#groups(GROUP.domino);
    for (let i = 0; i < n; i++) {
      const o = i * 7, k = scale[i];
      const desc = R.RigidBodyDesc.dynamic().setTranslation(poses[o], poses[o + 1], poses[o + 2]).setRotation({x: poses[o + 3], y: poses[o + 4], z: poses[o + 5], w: poses[o + 6]})
        .setLinearDamping(PHYSICS.linearDamping).setAngularDamping(PHYSICS.angularDamping).setSleeping(true);
      const body = this.world.createRigidBody(desc);
      body.userData = i;
      this.world.createCollider(R.ColliderDesc.cuboid(DOMINO.width * k / 2, DOMINO.height * k / 2, DOMINO.thickness * k / 2).setFriction(this.friction).setRestitution(0).setDensity(PHYSICS.dominoDensity).setCollisionGroups(groups), body);
      this.bodies.push(body);
    }
  }

  #buildMover(spec) {
    const R = RAPIER, index = this.scene.n + this.movers.length, [x, y, z] = spec.pos;
    const type = spec.held ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic();
    const body = this.world.createRigidBody(type.setTranslation(x, y, z).setCcdEnabled(true));
    body.userData = index;
    const groups = this.#groups(GROUP.prop);
    if (spec.kind === "bell") {
      body.setAngularDamping(0.4);
      this.world.createCollider(R.ColliderDesc.cylinder(BELL_HALF_HEIGHT * spec.k, BELL_RADIUS * spec.k).setDensity(2).setFriction(0.3).setCollisionGroups(groups), body);
    } else {
      if (spec.kind === "bob") body.setLinearDamping(BOB_DAMPING);
      else { body.setLinearDamping(BALL_LINEAR_DAMPING); body.setAngularDamping(BALL_ANGULAR_DAMPING); }
      this.world.createCollider(R.ColliderDesc.ball(spec.r).setDensity(spec.kind === "bob" ? 8 : PHYSICS.ballDensity).setFriction(0.5).setRestitution(0.25).setCollisionGroups(groups), body);
    }
    if (spec.kind === "bob" || spec.kind === "bell") {
      const pivot = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(...spec.pivot));
      const [axis, local] = [{x: Math.cos(spec.yaw), y: 0, z: -Math.sin(spec.yaw)}, spec.kind === "bell" ? {x: 0, y: BELL_HANG * spec.k, z: 0} : {x: spec.pivot[0] - x, y: spec.pivot[1] - y, z: spec.pivot[2] - z}];
      this.world.createImpulseJoint(R.JointData.revolute({x: 0, y: 0, z: 0}, local, axis), pivot, body, true);
    }
    const mover = {spec, body, held: spec.held, ringAt: -Infinity, quiet: true};
    this.movers.push(mover);
    this.poses.set([x, y, z, 0, 0, 0, 1], index * 7);
  }

  /** Command. Marks tile i fallen: counts it, stamps the chain clock, queues it for sound and cameras. */
  #markFallen(i) {
    this.fallen[i] = 1;
    this.fallenCount++;
    this.firstFall ??= this.time;
    this.lastFall = this.time;
    this.falls.push(i);
  }

  /** Command. Lets go of every held ball and pendulum. Returns how many were released. */
  release() {
    let count = 0;
    for (const m of this.movers) if (m.held) { m.held = false; m.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); count++; }
    this.started = true;
    return count;
  }

  /**
   * Command. Pushes tile `i` along (dx, dy, dz) so its centre of mass gains about `speed` units/s, applied near its top.
   * Wakes it and starts the chain clock.
   */
  push(i, [dx, dy, dz], speed) {
    const body = this.bodies[i], t = body.translation(), mass = body.mass(), reach = this.scene.scale[i] * DOMINO.height * 0.35;
    body.applyImpulseAtPoint({x: dx * mass * speed, y: dy * mass * speed, z: dz * mass * speed}, {x: t.x, y: t.y + reach, z: t.z}, true);
    this.started = true;
  }

  /** Command. Pushes the first tile of the layout along its own facing. Returns false when there are no tiles. */
  kickLead() {
    if (!this.scene.n) return false;
    const [qy, qw] = [this.scene.poses[4], this.scene.poses[6]], yaw = 2 * Math.atan2(qy, qw);
    this.push(0, [Math.sin(yaw), 0, Math.cos(yaw)], 3);
    return true;
  }

  /** Command. Adds a thrown ball; returns its mover index. */
  addBall(pos, vel, r, color) {
    const R = RAPIER, body = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...pos).setLinvel(...vel).setCcdEnabled(true));
    const index = this.scene.n + this.movers.length;
    body.userData = index;
    this.world.createCollider(R.ColliderDesc.ball(r).setDensity(PHYSICS.ballDensity).setFriction(0.5).setRestitution(0.25).setCollisionGroups(this.#groups(GROUP.prop)), body);
    const spec = {kind: "ball", r, color, pos: [...pos], held: false, thrown: true};
    this.movers.push({spec, body, held: false, ringAt: -Infinity});
    this.scene.movers.push(spec);
    if (this.poses.length < (index + 1) * 7) { const grown = new Float32Array(this.poses.length * 2 + 7 * 16); grown.set(this.poses); this.poses = grown; }
    this.poses.set([...pos, 0, 0, 0, 1], index * 7);
    this.started = true;
    return index;
  }

  /** Query. First static or floor hit going straight down from (x, y, z): the surface height under that point, or 0. */
  groundHeight(x, y, z) {
    const ray = new RAPIER.Ray({x, y, z}, {x: 0, y: -1, z: 0});
    const hit = this.world.castRay(ray, y + GROUND_DEPTH + 10, true, undefined, (GROUP.static << 16) | GROUP.static);
    return hit ? y - hit.timeOfImpact : 0;
  }

  /**
   * Command. Advances the world by `frame * scale` seconds, in chunks of at most VISIT_SPAN simulated seconds; after each
   * chunk every awake body is read. Fills `dirty` (pose indices written, maybe repeated), `falls` and `rings`.
   * Slow motion shrinks the step, so it stays smooth.
   */
  advance(frame, scale = 1) {
    this.falls = [];
    this.rings = [];
    let remaining = Math.min(frame, MAX_FRAME) * scale;
    while (remaining > 1e-9) {
      const span = Math.min(remaining, VISIT_SPAN);
      this.#advanceChunk(span);
      remaining -= span;
    }
  }

  /** Command. Steps the world over `span` seconds (steps no longer than 1/hz), then reads the awake bodies and the bells. */
  #advanceChunk(span) {
    const steps = Math.max(1, Math.ceil(span * this.hz - 1e-6)), dt = span / steps;
    this.world.integrationParameters.dt = dt;
    for (let s = 0; s < steps; s++) { this.world.step(); this.time += dt; }
    this.awake = 0;
    this.world.forEachActiveRigidBody(this.#visit);
    for (const body of this.settled) body.setBodyType(RAPIER.RigidBodyType.Fixed, true);  // not inside the visit: the engine is iterating then
    this.settled = [];
    for (const m of this.movers) {
      if (m.spec.kind !== "bell") continue;
      const w = m.body.angvel(), speed = Math.hypot(w.x, w.y, w.z);
      if (speed > BELL_RING_SPEED && this.time - m.ringAt > BELL_COOLDOWN) { m.ringAt = this.time; this.rings.push(Math.min(1, speed / 4)); this.ringCount++; }
    }
  }

  /** Query. Chain time so far: first fall to latest fall, in simulated seconds. */
  get chainTime() { return this.firstFall === null ? 0 : this.lastFall - this.firstFall; }

  /** Command. Takes the pose indices written since the last call. */
  takeDirty() { const d = [...new Set(this.dirty)]; this.dirty = []; return d; }

  /** Command. Frees the WASM world. */
  dispose() { this.world.free(); }
}
