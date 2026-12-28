/**
 * Assembly: a set of blocks lifted out of the static world into an entity with its own transform (position and rotation as a
 * quaternion). It is the core of contraptions and airships: drawbridges, lifts, windmill sails, carts, sky islands.
 *
 * Space: the blocks live in local cell coordinates (integers; cell (lx, ly, lz) fills the unit cube from corner (lx, ly, lz) to (lx + 1, ly + 1, lz + 1)).
 * World point = `pos` + rotation(`quat`) * local point, so `pos` is where the local corner (0, 0, 0) is and the pivot of every turn.
 *
 * Collision: `boxes()` is the mover interface the physics uses. Each block's collision boxes are carried into world space as axis-aligned boxes;
 * a rotated assembly uses several small boxes per block so a turn never grows a wall by more than a few hundredths of a block.
 * Bodies standing on an assembly are carried along (see mover.js). Edits (`setBlock`) work in local space and remesh the touched columns.
 */
import {Mover, SUPPORT_BELOW, SUPPORT_ABOVE} from "./mover.js";
import {overlapCount, shellCells} from "./sweep.js";
import {boxesIn} from "../physics.js";
import {VoxelGrid, columnId} from "./grid.js";
import {neighbourOffsets} from "./meshing.js";
import {quatIntegrate, quatNormalize, quatToMatrix, quatYaw, mulMat, mulMatT, quarterTurns, quatFromYaw, IDENTITY_QUAT} from "./math.js";
import {rotateBlockId, turnCell} from "./rotate.js";
import {blocks, collisionBoxes, LIGHT_RGB, OPAQUE} from "../blocks.js";
import {World} from "../world.js";
import {makeSign} from "../signs/text.js";
import {CS, MAX_Y} from "../constants.js";
import * as THREE from "three";

/** A block face counts as axis aligned (one box per block is exact enough) when the second largest component of the block's axis is below this (sine of about 1.7 degrees). */
const ALIGNED_TOLERANCE = 0.03;
/** Otherwise a block is cut into pieces along an axis: one piece per this much of the axis's off-axis component, at most MAX_PIECES. The cap is a speed limit: every piece is a box that each body near the assembly tests each step (up to 4 x 4 x 4 per block); a turned wall deviates from the true shape by at most PIECE_STEP / 2 blocks when the cap is not reached, and only a turn beyond about 30 degrees away from a multiple of 90 reaches it. */
const PIECE_STEP = 0.17, MAX_PIECES = 4;
/** Blocks within this distance of a column edge make the neighbour column remesh when the edit changes the light or what is see-through (light carries 15 blocks; see world.js). */
const LIGHT_REMESH_REACH = 14, EDIT_REMESH_REACH = 1;
/** Margin (blocks) added to the bounding sphere. */
const SPHERE_PAD = 1.5;
/** Disassembly needs the assembly to lie within this many radians of a quarter turn about the vertical axis and be level within this tilt (sine). */
const DISASSEMBLE_TURN_TOLERANCE = 0.2, DISASSEMBLE_TILT_TOLERANCE = 0.05;
/** A moving assembly is nearly still below this speed (blocks per second) and turn rate (radians per second). */
const STILL_SPEED = 0.05, STILL_TURN = 0.02;
/**
 * Kinds that collide with the terrain and with each other when they move (see sweep.js and `settle`). The others are led by their own code along a shaft, a track or a
 * planned path, or test their own probes (lift plates, rides, vehicles, lab cubes, spaceships, elevators and drawbridges); such code sets `asm.sweep = true` to join.
 */
const SWEPT_KINDS = new Set(["contraption", "skyisland", "airship"]);
/** Order in which the axes of a blocked move are tried on their own (up and down first: an island that meets a slope keeps drifting along it). */
const SLIDE_AXES = [1, 0, 2];

let nextId = 1;

export class Assembly extends Mover {
  /**
   * @param {object} o
   * @param {VoxelGrid} o.grid
   * @param {number[]} [o.pos] - world position of local (0, 0, 0)
   * @param {number[]} [o.quat] - rotation [x, y, z, w]
   * @param {string} [o.kind] - what it is ("airship", "skyisland", ...): saving and loading pick the code by this
   * @param {string} [o.name]
   * @param {number} [o.id]
   */
  constructor({grid, pos = [0, 0, 0], quat = IDENTITY_QUAT, kind = "contraption", name = "Assembly", id}) {
    super();
    this.id = id ?? nextId++;
    if (id !== undefined) nextId = Math.max(nextId, id + 1);
    this.kind = kind; this.name = name;
    this.grid = grid;
    this.pos = [...pos]; this.quat = [...quat];
    this.prevPos = [...pos];
    this.speed = [0, 0, 0]; this.turn = [0, 0, 0];
    /** Velocity (world, blocks per second) and angular velocity (world frame, radians per second) the next steps apply; `setMotion` writes them. */
    this.vel = [0, 0, 0]; this.angVel = [0, 0, 0];
    /** Optional object with `update(dt, asm)` that runs before each step and may move the assembly itself (spring sway, a helm, a path). Its own `toJSON()` goes into saves. */
    this.controller = null;
    /** Free JSON data of the code that made the assembly (saved with it). */
    this.state = {};
    /** For assemblies regenerated from code on load: {name, args}; only the edits are saved then. */
    this.regen = null;
    this.edits = new Map();
    this.dirty = new Set();
    /** @type {Map<number, {cx: number, cz: number, meshes: object}>} */
    this.meshes = new Map();
    this.meshedOnce = false;
    this.disposed = false;
    this.root = new THREE.Group();
    this.root.matrixAutoUpdate = true;
    /** @type {Array<{object: THREE.Object3D, update: (dt: number, asm: Assembly) => void}>} animated parts (propellers, sails) that are not blocks */
    this.parts = [];
    /** Seconds between shadow map refreshes while it moves; slow things use a longer one. */
    this.shadowPeriod = 0.4;
    /** True for an assembly that casts no shadow into the shadow maps (traffic cars: a moving caster makes the maps redraw twice a second, about a million triangles in a city). */
    this.noShadow = false;
    /** Called after every block edit: (lx, ly, lz, newId, oldId). */
    this.onEdit = null;
    this.sub = [1, 1, 1];
    /** Whether its moves are swept against the terrain and other swept assemblies (sweep.js). */
    this.sweep = SWEPT_KINDS.has(kind);
    /** Shell cells for the sweep (sweep.js shellCells), made on first use and after edits. */
    this.shell = null;
    this.m = quatToMatrix(this.quat);
    this.updateTransform();
    for (const key of grid.cols.keys()) this.dirty.add(key);
  }

  /* ---------------- transform ---------------- */

  /** Command. Recomputes everything derived from `pos` and `quat` (matrix, piece counts, bounding sphere). */
  updateTransform() {
    this.m = quatToMatrix(this.quat);
    const m = this.m;
    for (let j = 0; j < 3; j++) {
      const col = [Math.abs(m[j]), Math.abs(m[3 + j]), Math.abs(m[6 + j])].sort((a, b) => b - a);
      this.sub[j] = col[1] < ALIGNED_TOLERANCE ? 1 : Math.min(MAX_PIECES, Math.ceil(col[1] / PIECE_STEP));
    }
    const b = this.grid.box ?? {x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0};
    const local = [(b.x0 + b.x1 + 1) / 2, (b.y0 + b.y1 + 1) / 2, (b.z0 + b.z1 + 1) / 2];
    this.sphereCentre = this.toWorld(local);
    this.sphereRadius = Math.hypot(b.x1 - b.x0 + 1, b.y1 - b.y0 + 1, b.z1 - b.z0 + 1) / 2 + SPHERE_PAD;
    this.root.position.set(...this.pos);
    this.root.quaternion.set(...this.quat);
  }

  /** Command. Puts the assembly at a pose at once (riders are carried with it on their next move). */
  setPose(pos, quat = this.quat) {
    this.pos = [...pos]; this.quat = quatNormalize(quat);
    this.updateTransform();
    this.frame++;
  }

  /**
   * Command. Sets the motion the assembly keeps until changed.
   * @param {object} m
   * @param {number[]} [m.vel] - world velocity, blocks per second
   * @param {number[]} [m.angVel] - world angular velocity vector, radians per second (axis * rate)
   */
  setMotion({vel, angVel}) {
    if (vel) this.vel = [...vel];
    if (angVel) this.angVel = [...angVel];
  }

  /** Query. World position of a local point (corner coordinates, may be fractional). */
  toWorld(l) { const r = mulMat(this.m, l); return [this.pos[0] + r[0], this.pos[1] + r[1], this.pos[2] + r[2]]; }

  /** Query. Local point of a world position. */
  toLocal(w) { return mulMatT(this.m, [w[0] - this.pos[0], w[1] - this.pos[1], w[2] - this.pos[2]]); }

  /** Query. World direction of a local direction. */
  dirToWorld(d) { return mulMat(this.m, d); }

  /** Query. Local direction of a world direction. */
  dirToLocal(d) { return mulMatT(this.m, d); }

  /** Query. The name a vehicle carries, as a sign record (signs/text.js); null for an assembly that is not a vehicle. */
  getSignText() { return this.vehicle ? makeSign({style: "vehicle", lines: [this.name]}) : null; }

  /** Query. Yaw (about the vertical axis) of the assembly, radians. */
  get yaw() { return quatYaw(this.quat); }

  /** Query. Whether it is nearly standing still. */
  get still() { return Math.hypot(...this.speed) < STILL_SPEED && Math.hypot(...this.turn) < STILL_TURN; }

  /**
   * Command. Advances the assembly by dt seconds: the controller runs, then velocity and angular velocity are applied.
   * Measures its real speed (blocks per second) and turn rate from the move, so a controller that sets `pos` or `quat` directly carries riders correctly too.
   */
  step(dt) {
    if (this.puppet) { this.followPose(dt); return; }
    const before = this.quat, beforeYaw = quatYaw(before);
    this.prevPos = [...this.pos];
    this.controller?.update(dt, this);
    for (let i = 0; i < 3; i++) this.pos[i] += this.vel[i] * dt;
    if (this.angVel[0] || this.angVel[1] || this.angVel[2]) this.quat = quatIntegrate(this.quat, this.angVel, dt);
    this.updateTransform();
    const blocked = this.sweep && this.manager ? this.settle(this.prevPos, before) : null;
    this.controller?.settled?.(dt, this, blocked);
    for (const part of this.parts) part.update(dt, this);
    this.measure(dt, beforeYaw);
  }

  /**
   * Command. Ends a step: counts the frame and measures the real speed and turn rate from the move (riders are carried by them, mover.js).
   * @param {number} dt @param {number} beforeYaw - yaw before the move
   */
  measure(dt, beforeYaw) {
    this.frame++; this.time += dt;
    if (dt > 0) {
      this.speed = this.pos.map((p, i) => (p - this.prevPos[i]) / dt);
      let dyaw = quatYaw(this.quat) - beforeYaw;
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      this.yawDelta = dyaw;
      this.turn = [0, dyaw / dt, 0];
    }
  }

  /**
   * Command. The step of a puppet (another player moves this assembly, net/vehicles.js): goes to the pose the network gave (`netPose`: position, then the quaternion).
   * Riders are carried like for any move; the animated parts run.
   */
  followPose(dt) {
    const beforeYaw = quatYaw(this.quat), pose = this.netPose;
    this.prevPos = [...this.pos]; this.followDt = dt;
    if (pose) { this.pos = pose.slice(0, 3); this.quat = quatNormalize(pose.slice(3)); this.updateTransform(); }
    for (const part of this.parts) part.update(dt, this);
    this.measure(dt, beforeYaw);
  }

  /**
   * Command. Collision of a move with the terrain and the other swept assemblies: when the new pose overlaps, the move is cut back. The turn is kept only when it is free;
   * then each axis of the move is kept on its own when it is free (slide), the rest is undone (stop). An assembly that already overlapped before the move (built into,
   * or loaded inside a hill) may make any move that does not overlap more, so it can get out.
   * Blocked axes stop the assembly's own velocity there; a controller hears of them through `settled(dt, asm, blocked)`.
   *
   * @param {number[]} fromPos - pose before the move
   * @param {number[]} fromQuat
   * @returns {{axes: boolean[], turn: boolean}|null} the blocked axes (x, y, z) and whether the turn was undone; null when the move was free
   */
  settle(fromPos, fromQuat) {
    const world = this.manager.world, others = this.manager.list, count = limit => overlapCount(this, world, others, limit);
    if (count(1) === 0) return null;
    const toPos = [...this.pos], toQuat = this.quat;
    const put = (pos, quat) => { this.pos = [...pos]; this.quat = quat; this.updateTransform(); };
    put(fromPos, fromQuat);
    const was = count(Infinity);
    if (was > 0) {
      put(toPos, toQuat);
      if (count(was + 1) <= was) return null;
      put(fromPos, fromQuat);
      return {axes: [true, true, true], turn: true};
    }
    const turnFree = toQuat === fromQuat || (put(fromPos, toQuat), count(1) === 0);
    const quat = turnFree ? toQuat : fromQuat, pos = [...fromPos], axes = [false, false, false];
    for (const a of SLIDE_AXES) {
      if (toPos[a] === fromPos[a]) continue;
      const tryPos = [...pos];
      tryPos[a] = toPos[a];
      put(tryPos, quat);
      if (count(1) === 0) pos[a] = toPos[a]; else axes[a] = true;
    }
    put(pos, quat);
    for (let a = 0; a < 3; a++) if (axes[a]) this.vel[a] = 0;
    if (!turnFree) this.angVel = [0, 0, 0];
    return {axes, turn: !turnFree};
  }

  /** Query. The shell cells of the blocks (sweep.js), kept until the next edit. */
  shellCells() { return this.shell ??= shellCells(this.grid); }

  /* ---------------- blocks ---------------- */

  /** Query. Block id at a local cell (0 outside). */
  blockAt(lx, ly, lz) { return this.grid.get(lx, ly, lz); }

  /**
   * Command. Sets a block in local space and remeshes what it touches.
   * @returns {number} the old id, or -1 when the cell is outside the assembly's height range
   */
  setBlock(lx, ly, lz, id) {
    const old = this.grid.set(lx, ly, lz, id);
    if (old === -1 || old === id) return old;
    this.shell = null;
    if (this.regen) this.edits.set(`${lx},${ly},${lz}`, id);
    this.markDirty(lx, lz, LIGHT_RGB[old] !== LIGHT_RGB[id] || OPAQUE[old] !== OPAQUE[id] ? LIGHT_REMESH_REACH : EDIT_REMESH_REACH);
    this.onEdit?.(lx, ly, lz, id, old);
    return old;
  }

  /** Command. Flags the column of a local cell for remeshing, and the neighbours the edit can reach. */
  markDirty(lx, lz, reach = EDIT_REMESH_REACH) {
    const cx = lx >> 4, cz = lz >> 4;
    this.dirty.add(columnId(cx, cz));
    for (const [dx, dz] of neighbourOffsets(lx, lz, reach)) this.dirty.add(columnId(cx + dx, cz + dz));
  }

  /** Command. Flags every column for remeshing. */
  markAllDirty() { for (const key of this.grid.cols.keys()) this.dirty.add(key); }

  /** Command. Adds an animated part (a propeller, a sail): an object under the root and a function called every step. */
  addPart(object, update) {
    this.root.add(object);
    this.parts.push({object, update});
  }

  /* ---------------- collision (mover interface) ---------------- */

  /**
   * Query. Pushes the collision boxes of the blocks that overlap the world region lo..hi, as world axis-aligned boxes.
   * @param {number[]} lo @param {number[]} hi - [x, y, z] corners of the region
   * @param {number[][]} out - receives [x0, y0, z0, x1, y1, z1]
   */
  boxes(lo, hi, out) {
    const grid = this.grid, box = grid.box;
    if (!box) return;
    const c = this.sphereCentre, r = this.sphereRadius;
    if (hi[0] < c[0] - r || lo[0] > c[0] + r || hi[1] < c[1] - r || lo[1] > c[1] + r || hi[2] < c[2] - r || lo[2] > c[2] + r) return;
    // the region's eight corners in local space give the cells to look at
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      const l = this.toLocal([i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]);
      x0 = Math.min(x0, l[0]); y0 = Math.min(y0, l[1]); z0 = Math.min(z0, l[2]); x1 = Math.max(x1, l[0]); y1 = Math.max(y1, l[1]); z1 = Math.max(z1, l[2]);
    }
    const ax = Math.max(Math.floor(x0), box.x0), bx = Math.min(Math.floor(x1), box.x1);
    const ay = Math.max(Math.floor(y0), box.y0), by = Math.min(Math.floor(y1), box.y1);
    const az = Math.max(Math.floor(z0), box.z0), bz = Math.min(Math.floor(z1), box.z1);
    for (let ly = ay; ly <= by; ly++) for (let lz = az; lz <= bz; lz++) for (let lx = ax; lx <= bx; lx++) {
      const id = grid.get(lx, ly, lz);
      if (id === 0) continue;
      const list = collisionBoxes(id);
      if (!list) continue;
      for (const b of list) this.pushBox(lx + b[0] / 16, ly + b[1] / 16, lz + b[2] / 16, lx + b[3] / 16, ly + b[4] / 16, lz + b[5] / 16, lo, hi, out);
    }
  }

  /** Command. Carries one local box into world space as one or several axis-aligned boxes that overlap lo..hi. */
  pushBox(ax, ay, az, bx, by, bz, lo, hi, out) {
    const [nx, ny, nz] = this.sub, m = this.m, p = this.pos;
    const hx = (bx - ax) / 2 / nx, hy = (by - ay) / 2 / ny, hz = (bz - az) / 2 / nz;
    // half extents of a piece in world space: |M| * half
    const ex = Math.abs(m[0]) * hx + Math.abs(m[1]) * hy + Math.abs(m[2]) * hz;
    const ey = Math.abs(m[3]) * hx + Math.abs(m[4]) * hy + Math.abs(m[5]) * hz;
    const ez = Math.abs(m[6]) * hx + Math.abs(m[7]) * hy + Math.abs(m[8]) * hz;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = ax + hx * (2 * i + 1), cy = ay + hy * (2 * j + 1), cz = az + hz * (2 * k + 1);
      const wx = p[0] + m[0] * cx + m[1] * cy + m[2] * cz, wy = p[1] + m[3] * cx + m[4] * cy + m[5] * cz, wz = p[2] + m[6] * cx + m[7] * cy + m[8] * cz;
      if (wx + ex <= lo[0] || wx - ex >= hi[0] || wy + ey <= lo[1] || wy - ey >= hi[1] || wz + ez <= lo[2] || wz - ez >= hi[2]) continue;
      out.push([wx - ex, wy - ey, wz - ez, wx + ex, wy + ey, wz + ez]);
    }
  }

  /** Query. A world-like view of the blocks in local space (cells are local, boxes are exact, nothing else): the collision code runs on it for riders. */
  get localWorld() { return this._localWorld ??= {getBlock: (x, y, z) => this.grid.get(x, y, z)}; }

  /**
   * Command. Moves a rider by a world displacement. Pass one: the rest of the world with this assembly left out (terrain, other movers), which gives the displacement
   * the world allows. Pass two: that displacement, turned into local space, against this assembly's blocks in local space, where a deck or a wall is exact at any turn.
   * The body ends up at the local result carried back to world space; flags (onGround, hit*) are those of both passes.
   * Called by Assemblies.moveRider with this assembly's boxes ignored by `world.moverBoxes`.
   *
   * @param {object} world
   * @param {object} body - {x, y, z, w, h, vx, vy, vz, onGround} (world space; changed)
   * @param {number} dx @param {number} dy @param {number} dz - world displacement wanted
   * @param {object} opts - moveBody options
   * @param {function} core - (world, body, dx, dy, dz, opts), the collision code of moveBody
   */
  moveRider(world, body, dx, dy, dz, opts, core) {
    const before = {...body};
    core(world, body, dx, dy, dz, {...opts, edgeGuard: false}); // an edge guard here would see no floor (this assembly is not in the world pass)
    const free = {onGround: body.onGround, hitWall: body.hitWall, hitX: body.hitX, hitZ: body.hitZ, hitCeiling: body.hitCeiling, vy: body.vy};
    // the horizontal part is turned into local space; the vertical part stays vertical in local space (a tilted island must not turn gravity into a slow sideways creep)
    const level = this.dirToLocal([body.x - before.x, 0, body.z - before.z]);
    const allowed = [level[0], level[1] + body.y - before.y, level[2]];
    const l = this.toLocal([before.x, before.y, before.z]);
    const local = {...before, x: l[0], y: l[1], z: l[2]};
    core(this.localWorld, local, allowed[0], allowed[1], allowed[2], opts);
    const w = this.toWorld([local.x, local.y, local.z]);
    body.x = w[0]; body.y = w[1]; body.z = w[2];
    body.onGround = local.onGround || free.onGround;
    body.hitWall = local.hitWall || free.hitWall; body.hitX = local.hitX || free.hitX; body.hitZ = local.hitZ || free.hitZ; body.hitCeiling = local.hitCeiling || free.hitCeiling;
    body.vy = local.onGround || local.hitCeiling ? local.vy : free.vy;
  }

  /** Query. Whether a body stands on one of the blocks, tested in local space (exact when the assembly is turned). */
  supports(body) {
    const l = this.toLocal([body.x, body.y, body.z]), h = body.w / 2;
    const found = boxesIn(this.localWorld, [l[0] - h, l[1] - SUPPORT_BELOW, l[2] - h], [l[0] + h, l[1] + SUPPORT_ABOVE, l[2] + h], []);
    return found.some(b => b[4] > l[1] - SUPPORT_BELOW && b[1] < l[1] && b[4] <= l[1] + SUPPORT_ABOVE);
  }

  attach(pos) { return {l: this.toLocal(pos)}; }
  resolve(handle) { return this.toWorld(handle.l); }

  /** Query. Velocity of the point of the assembly a handle marks: its linear speed plus the turn about the vertical axis. */
  velocityAt(handle) {
    const r = mulMat(this.m, handle.l), w = this.turn[1];
    return [this.speed[0] - w * r[2], this.speed[1], this.speed[2] + w * r[0]];
  }

  /* ---------------- aiming ---------------- */

  /**
   * Query. First block hit by a world ray, in local cells; null when it misses.
   *
   * @param {number[]} origin @param {number[]} dir - world, unit direction
   * @param {number} range
   * @param {boolean} [liquids]
   * @returns {{x: number, y: number, z: number, id: number, nx: number, ny: number, nz: number, fy: number, t: number, asm: Assembly}|null} cell, face normal in local space, fraction of the hit height, distance
   */
  raycast(origin, dir, range, liquids = false) {
    if (!this.grid.box) return null;
    // sphere test first: most assemblies are nowhere near the ray
    const c = this.sphereCentre, r = this.sphereRadius;
    const oc = [c[0] - origin[0], c[1] - origin[1], c[2] - origin[2]];
    const along = oc[0] * dir[0] + oc[1] * dir[1] + oc[2] * dir[2];
    const miss2 = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - along * along;
    if (miss2 > r * r || along < -r || along > range + r) return null;
    const view = {getBlock: (x, y, z) => this.grid.get(x, y, z), testBoxes: World.prototype.testBoxes};
    const hit = World.prototype.raycast.call(view, this.toLocal(origin), this.dirToLocal(dir), range, liquids);
    return hit ? {...hit, asm: this} : null;
  }

  /** Query. Whether a world-space body box (a body {x, y, z, w, h}) overlaps the cell (lx, ly, lz); tested in local space with the body axis aligned there. */
  bodyInCell(body, lx, ly, lz) {
    const l = this.toLocal([body.x, body.y, body.z]), h = body.w / 2;
    return l[0] + h > lx && l[0] - h < lx + 1 && l[1] + body.h > ly && l[1] < ly + 1 && l[2] + h > lz && l[2] - h < lz + 1;
  }

  /* ---------------- disassembly ---------------- */

  /**
   * Query. Whether the assembly can be put back into the world: nearly still, level, and a quarter turn from the grid about the vertical axis.
   * @returns {{ok: boolean, reason?: string, turns?: number}}
   */
  canDisassemble() {
    const level = Math.hypot(this.m[1], this.m[7]) <= DISASSEMBLE_TILT_TOLERANCE; // the horizontal part of the local up axis
    const yaw = this.yaw, turns = quarterTurns(yaw);
    const off = Math.abs(Math.atan2(Math.sin(yaw - turns * Math.PI / 2), Math.cos(yaw - turns * Math.PI / 2)));
    if (!this.still) return {ok: false, reason: "it is still moving"};
    if (!level) return {ok: false, reason: "it is tilted"};
    if (off > DISASSEMBLE_TURN_TOLERANCE) return {ok: false, reason: "it is not square to the grid"};
    return {ok: true, turns};
  }

  /**
   * Command. Puts the blocks back into the static world: snapped to the block grid (the nearest quarter turn about the vertical axis, the nearest whole position).
   * Blocks that would land in a non-replaceable block, or in a column that is not loaded, are left out (and counted). The assembly is removed from its manager.
   *
   * @param {import("../world.js").World} world
   * @param {object} [o]
   * @param {boolean} [o.force] - skip the stillness and level checks (snaps anyway)
   * @returns {{placed: number, skipped: number, reason?: string}}
   */
  disassemble(world, {force = false} = {}) {
    const check = this.canDisassemble();
    if (!check.ok && !force) return {placed: 0, skipped: this.grid.count, reason: check.reason};
    const turns = quarterTurns(this.yaw);
    const ox = Math.round(this.pos[0]), oy = Math.round(this.pos[1]), oz = Math.round(this.pos[2]);
    let placed = 0, skipped = 0;
    this.grid.forEach((lx, ly, lz, id) => {
      const [tx, tz] = turnCell(lx, lz, turns);
      const x = ox + tx, y = oy + ly, z = oz + tz;
      const here = world.getBlock(x, y, z);
      if (here < 0 || y < world.minY || y >= MAX_Y || (here !== 0 && !blocks[here].replaceable)) { skipped++; return; }
      world.setBlock(x, y, z, rotateBlockId(id, turns));
      placed++;
    });
    this.manager?.remove(this);
    return {placed, skipped};
  }

  /* ---------------- saving ---------------- */

  /** Query. Plain data for a save file. Assemblies made by code (`regen`) save only their edits. */
  toJSON() {
    const base = {id: this.id, kind: this.kind, name: this.name, pos: this.pos, quat: this.quat, vel: this.vel, angVel: this.angVel, state: this.state, controller: this.controller?.toJSON?.() ?? null};
    if (this.regen) return {...base, regen: this.regen, edits: [...this.edits]};
    return {...base, grid: this.grid.toJSON()};
  }

  /** Command. Frees the meshes and parts; the manager calls it when the assembly is removed. */
  dispose() {
    this.disposed = true;
    this.controller?.dispose?.();
    for (const part of this.parts) part.object.traverse(o => o.geometry?.dispose());
    this.parts.length = 0;
  }
}

/**
 * Pure function. The cells of a block list as local cells around an origin: a grid, the lowest block on stored row 1.
 *
 * @param {Array<{x: number, y: number, z: number, id: number}|number[]>} list - blocks in world cells, as objects or [x, y, z, id]
 * @param {number[]} origin - world cell that becomes local (0, 0, 0)
 * @returns {VoxelGrid}
 *
 * @example gridFromBlocks([[10, 70, 10, 5], [11, 70, 10, 5]], [10, 70, 10]).get(1, 0, 0) // 5
 */
export function gridFromBlocks(list, origin) {
  const cells = list.map(b => Array.isArray(b) ? {x: b[0], y: b[1], z: b[2], id: b[3]} : b);
  const lowest = cells.reduce((m, c) => Math.min(m, c.y - origin[1]), 0);
  const grid = new VoxelGrid(VoxelGrid.yOffsetFor(lowest));
  for (const c of cells) grid.set(c.x - origin[0], c.y - origin[1], c.z - origin[2], c.id);
  return grid;
}

/** Pure function. Quaternion for a yaw (re-exported so callers of assemblies need one import). @example assemblyQuat(0) // [0, 0, 0, 1] */
export const assemblyQuat = quatFromYaw;
