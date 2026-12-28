/**
 * Assemblies: the per-world manager. It owns every assembly (and the systems that build on them, such as tethered sky islands), steps
 * them each frame, meshes them, hooks them into the physics (`world.moverBoxes`, `world.movers`) and serves aiming for the interaction code.
 *
 * Wiring (all one-line hooks in shared files, listed in agents/.scratchpad/voxel2/changes2.md under "assemblies"):
 *   physics.js boxesIn      world.moverBoxes(lo, hi, out)       collision boxes of every mover
 *   physics.js moveBody     world.movers.carry(body) / .ride(...) / .track(body)   riders move with their mover (collision in the mover's own frame); what a body stands on is found
 *   game.js update / draw   assemblies.update(dt, input) / draw(dt)   step, mesh, helm input
 *   interact.js             assemblies.aim / mine / use / showTarget    blocks of assemblies can be mined, placed on and used
 */
import {Assembly, gridFromBlocks} from "./assembly.js";
import {VoxelGrid} from "./grid.js";
import {AssemblyMesher} from "./meshing.js";
import {carryBody, trackBody} from "./mover.js";
import {quatNormalize, IDENTITY_QUAT} from "./math.js";
import {collectConnected} from "./collect.js";
import {mine, use, showTarget} from "./interact.js";
import {launchBoat} from "./boat.js";
import {BALLOON_ITEM, placeBalloon} from "./balloon.js";
import {SUBMARINE_ITEM, placeSubmarine} from "./submarine.js";
import {followSeat, pinToHelm, standUp} from "../furniture/sit.js";
import {pilotSeat} from "./pilot.js";
import {onBoard} from "../hijack/index.js";

/** Input stand-in handed to the player while a helm is in use: nothing is pressed, so the player stands still and the ship takes the keys. */
const NEUTRAL_INPUT = {isDown: () => false, wasPressed: () => false};

export class Assemblies {
  /** @param {object} game - the Game (world, renderer, player, input, say, sound) */
  constructor(game) {
    this.g = game;
    this.world = game.world;
    this.renderer = game.renderer;
    this.mesher = new AssemblyMesher(game.renderer);
    /** @type {Assembly[]} */
    this.list = [];
    /** Every mover: assemblies plus movers that systems add (tether chains). */
    this.movers = new Set();
    /** Systems with `update(dt)`, `draw(dt)`, `raycast(origin, dir, range)`, `toJSON()` and `dispose()` (sky islands). */
    this.systems = [];
    /** @type {Map<string, (json: object, assemblies: Assemblies) => Assembly>} how saved assemblies of a kind come back */
    this.kinds = new Map();
    /** The assembly whose helm the player holds, or null. */
    this.helm = null;
    /** A mover the collision boxes of which are left out for the moment (while a rider of it moves in its frame). */
    this.ignored = null;
    this.world.moverBoxes = (lo, hi, out) => { for (const m of this.movers) if (m !== this.ignored) m.boxes(lo, hi, out); };
    this.world.movers = {carry: carryBody, track: body => trackBody(body, this.movers), ride: (body, dx, dy, dz, opts, core) => this.moveRider(body, dx, dy, dz, opts, core)};
  }

  /* ---------------- making and removing ---------------- */

  /**
   * Command. Makes an assembly from blocks given in world cells (nothing is removed from the world: see `liftFromWorld`).
   *
   * @param {Array<{x: number, y: number, z: number, id: number}|number[]>} blocks - world cells, as objects or [x, y, z, id]
   * @param {number[]} origin - world cell that becomes local (0, 0, 0) and the pivot; the assembly starts where the blocks are
   * @param {object} [o]
   * @param {string} [o.kind] @param {string} [o.name]
   * @param {number[]} [o.quat] - starting rotation
   * @returns {Assembly}
   */
  createAssembly(blocks, origin, {kind = "contraption", name = "Contraption", quat = IDENTITY_QUAT} = {}) {
    return this.add(new Assembly({grid: gridFromBlocks(blocks, origin), pos: origin, quat, kind, name}));
  }

  /** Command. Registers a finished assembly (also used by systems that build their own grids). */
  add(asm) {
    asm.manager = this;
    this.list.push(asm);
    this.movers.add(asm);
    this.renderer.scene.add(asm.root);
    return asm;
  }

  /** Command. Removes an assembly and frees its meshes. Riders stop riding (they keep its speed). */
  remove(asm) {
    if (this.helm === asm) this.helm = null;
    asm.dead = true;
    this.list.splice(this.list.indexOf(asm), 1);
    this.movers.delete(asm);
    this.mesher.dropAll(asm);
    this.renderer.scene.remove(asm.root);
    asm.dispose();
  }

  /**
   * Command. Lifts blocks out of the static world into an assembly: reads every non-air block of a box of cells, clears them, makes the assembly where they stood.
   *
   * @param {{x0: number, y0: number, z0: number, x1: number, y1: number, z1: number}} box - inclusive world cells
   * @param {object} [o] - as `createAssembly`, plus `origin` (default: the box's lowest corner)
   * @param {(id: number) => boolean} [o.take] - which blocks to lift (default: every non-air block)
   * @returns {Assembly|null} null when the box held nothing
   */
  liftFromWorld(box, {origin, take = () => true, ...rest} = {}) {
    const cells = [];
    for (let y = box.y0; y <= box.y1; y++) for (let z = box.z0; z <= box.z1; z++) for (let x = box.x0; x <= box.x1; x++) {
      const id = this.world.getBlock(x, y, z);
      if (id > 0 && take(id)) cells.push({x, y, z, id});
    }
    return this.liftCells(cells, origin ?? [box.x0, box.y0, box.z0], rest);
  }

  /**
   * Command. Lifts the blocks connected to a seed block (6-neighbour flood fill over the blocks `take` accepts) into an assembly.
   * @param {number[]} seed - world cell [x, y, z]
   * @param {object} [o] - `take`, `maxBlocks` (see collectConnected), and the options of `createAssembly`
   * @returns {Assembly|null}
   */
  liftConnected(seed, {take, maxBlocks, origin, ...rest} = {}) {
    const cells = collectConnected(this.world, seed, {take, maxBlocks});
    return this.liftCells(cells, origin ?? [seed[0], seed[1], seed[2]], rest);
  }

  /** Command. Clears the cells from the world and makes an assembly of them (null for an empty list). */
  liftCells(cells, origin, opts) {
    if (!cells.length) return null;
    for (const c of cells) this.world.setBlock(c.x, c.y, c.z, 0);
    return this.createAssembly(cells, origin, opts);
  }

  /**
   * Command. Moves a body that rides a mover with `moveRider` in two passes: against the rest of the world with the mover left out, then against the mover in the mover's own
   * frame, where its blocks are exact however it is turned. Returns false (nothing done) for bodies that ride nothing.
   * @param {object} body
   * @param {number} dx @param {number} dy @param {number} dz - world displacement wanted
   * @param {object} opts - moveBody options
   * @param {function} core - moveBody without the carrying: (world, body, dx, dy, dz, opts)
   * @returns {boolean}
   */
  moveRider(body, dx, dy, dz, opts, core) {
    const m = body.ride?.mover;
    if (!m?.moveRider) return false;
    this.ignored = m;
    try { m.moveRider(this.world, body, dx, dy, dz, opts, core); } finally { this.ignored = null; }
    return true;
  }

  /* ---------------- each frame ---------------- */

  /**
   * Command. One step of everything: the player's carried turn, helm steering, every assembly's motion, the systems, meshing.
   * @param {number} dt - seconds
   * @param {object} input - the game's Input
   * @returns {object} the input the player should read (neutral while at a helm)
   */
  update(dt, input) {
    const p = this.g.player;
    if (this.helm && (this.helm.disposed || p.dead)) this.helm = null;
    if (this.helm) this.helm.controller.drive(dt, input);
    for (const sys of this.systems) sys.update(dt);
    for (const asm of this.list) {
      asm.step(dt);
      this.mesher.pump(asm);
    }
    if (p.seat?.helm && p.seat.asm !== this.helm) standUp(p); // the helm was let go (by any path): the pilot's pin ends where the seat is
    followSeat(p); // a player seated in an assembly (or pinned to its helm, assembly/pilot.js) sits where the seat is now (furniture/sit.js)
    // The deck turned: the player's view turns with it in the same tick, before the player's own move reads the view (the move itself carries the body, see mover.js)
    const ride = p.body.ride;
    // (a ship the mouse steers is turning to the look: the look stays where the player put it)
    const steered = ride?.mover === this.helm && this.helm.controller.aim;
    if (ride && !ride.mover.dead && ride.frame !== ride.mover.frame && !steered) p.yaw += ride.mover.yawDelta;
    return this.helm ? NEUTRAL_INPUT : input;
  }

  /** Command. Per-frame drawing: systems, and the shadow map refresh for things that move. */
  draw(dt) {
    for (const sys of this.systems) sys.draw?.(dt);
    for (const asm of this.list) {
      if (asm.still || asm.noShadow) continue; // a moving thing that casts a shadow makes the shadow maps redraw every shadowPeriod; one that casts none (traffic) does not
      asm.shadowClock = (asm.shadowClock ?? 0) + dt;
      if (asm.shadowClock >= asm.shadowPeriod) { asm.shadowClock = 0; this.renderer.shadows.markDirty(); }
    }
  }

  /** Query. Whether any assembly still waits for its meshes (a loading screen can wait for it). */
  get meshing() { return this.mesher.busy > 0 || this.list.some(a => a.dirty.size > 0); }

  /** Command. Lets go of the helm when the player presses "use"; returns true when it did (the click is spent). */
  releaseHelmOnUse() {
    if (!this.helm) return false;
    this.helm.controller.release?.();
    this.helm = null;
    this.g.say("You let go of the helm");
    return true;
  }

  /** Command. The player takes the helm of an assembly (its controller needs `drive(dt, input)` and may have `hint`). */
  takeHelm(asm) {
    const b = this.g.player.body, took = onBoard(this.g, asm); // a hostile or unattended craft is taken over: its crew is thrown out, it joins your side (hijack/index.js)
    this.helm = asm;
    pinToHelm(this.g.player, asm, pilotSeat(asm.controller, asm.toLocal([b.x, b.y, b.z])));
    const hint = asm.controller.hint ?? "Helm: W and S go, A and D turn, Space up, Shift down, right click lets go";
    this.g.say(took ? `You took the controls. ${hint}` : hint);
  }

  /* ---------------- aiming ---------------- */

  /**
   * Query. The nearest thing of an assembly or a system under a world ray.
   * @returns {object|null} {kind: "block"|"chain", id, x, y, z, nx, ny, nz, fy, t, asm?, owner?} (cells are local for blocks)
   */
  aim(origin, dir, range) {
    let best = null;
    for (const asm of this.list) {
      const hit = asm.raycast(origin, dir, range);
      if (hit && (!best || hit.t < best.t)) best = {...hit, kind: "block"};
    }
    for (const sys of this.systems) {
      const hit = sys.raycast?.(origin, dir, range);
      if (hit && (!best || hit.t < best.t)) best = hit;
    }
    return best;
  }

  /** Command. Aims the interaction code at an assembly or system target when one is nearer than the world block and creature it found (sets `interact.asmTarget`). */
  adjustAim(interact, reach) {
    const g = this.g, p = g.player;
    const hit = this.aim(p.eye, p.dir, reach);
    const near = hit && (!interact.target || hit.t < interact.target.t) && (!interact.mobTarget || hit.t < interact.mobTarget.t);
    interact.asmTarget = near ? hit : null;
    if (near) interact.target = null;
  }

  /** Command. Right click on a Ship Helm standing in the world: lifts the hull it is part of and launches it as a boat (boat.js). True when the click was used. */
  launch(target) { return launchBoat(this, target); }

  /** Command. Right click with an item in hand: the Hot-Air Balloon item sets the balloon up on the block aimed at (balloon.js), the Submarine item sets the submarine on the water aimed at (submarine.js). True when the click was used. */
  useHeld(held, target) {
    if (held?.key === BALLOON_ITEM && target) return placeBalloon(this, target);
    return held?.key === SUBMARINE_ITEM ? placeSubmarine(this) : false;
  }

  /** Command. Left button held on the aimed assembly target (see interact.js in this folder). */
  mine(interact, dt, held) { mine(this, interact, dt, held); }

  /** Command. Right button on the aimed assembly target; true when the click was used. */
  use(interact, held) { return use(this, interact, held); }

  /** Command. Outline and crack around the aimed assembly target. */
  showTarget(interact) { showTarget(this, interact); }

  /* ---------------- saving ---------------- */

  /** Command. A kind of assembly that can come back from a save: restore(json, assemblies) must return the new assembly (already added). */
  registerKind(kind, restore) { this.kinds.set(kind, restore); }

  /** Query. Plain data for the save file: every assembly that no system owns, and each system's own data under its `key`. */
  toJSON() { return {list: this.list.filter(a => !a.owner).map(a => a.toJSON()), systems: Object.fromEntries(this.systems.map(s => [s.key, s.toJSON()]))}; }

  /** Command. Restores from `toJSON` output (systems must already be added). */
  fromJSON(j) {
    for (const sys of this.systems) sys.fromJSON(j?.systems?.[sys.key]);
    for (const a of j?.list ?? []) {
      const restore = this.kinds.get(a.kind);
      if (restore) { restore(a, this); continue; }
      const asm = new Assembly({grid: VoxelGrid.fromJSON(a.grid), pos: a.pos, quat: quatNormalize(a.quat), kind: a.kind, name: a.name, id: a.id});
      asm.vel = a.vel; asm.angVel = a.angVel; asm.state = a.state ?? {};
      this.add(asm);
    }
  }

  /** Command. Frees everything (leaving a world). */
  dispose() {
    this.world.moverBoxes = null; this.world.movers = null;
    for (const sys of this.systems) sys.dispose?.();
    for (const asm of [...this.list]) this.remove(asm);
    this.mesher.dispose();
  }
}
