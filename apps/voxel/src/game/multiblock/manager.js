/**
 * Runtime of multiblock kinds: placing, using, breaking, animating. One `MultiBlocks` per world (game.js creates it in `start`).
 *
 * The block ids hold all the state (part, facing, variant, open), so this class keeps only what is in motion. While a construct changes state its cells
 * are swapped in the chunk array for the stand-in `mb_moving` (invisible, passable) and an entity draws the parts at the current pose; the saved edit
 * already holds the final ids. When the motion ends the final ids go back into the array. Collision during the motion comes from `boxes()`
 * (physics.js asks through `world.animBoxes`). Automatic doors open by themselves when somebody comes close, and revolving doors turn all the time.
 */
import {blocks, ID, collisionBoxes, facingOfYaw} from "../blocks.js";
import {CS, MAX_Y} from "../constants.js";
import {overlaps, depenetrate} from "../physics.js";
import {hexRgb} from "../color.js";
import {KINDS, multiblockInfo, idOf} from "./define.js";
import {CELL, STEP, anchorOfPart, applyPose, canonToWorld, cellOfPart, motionReach, poseOf, shrinkBox, shrinkLift, worldFaces, worldToCanon} from "./geometry.js";
import {QuadBatch, addBox} from "./entity.js";
import {planPlacement} from "./place.js";
import {playKindSound} from "../doors/sounds.js";

/** Longest wait (s) for the chunk mesh without the construct before it starts to move anyway. */
const MESH_WAIT = 0.4;
/** How long (s) an entity stays at its final pose waiting for the chunk mesh that shows the final blocks, before it is dropped anyway. */
const RELEASE_WAIT = 1.5;
/** Neighbour columns within this many blocks of a changed cell are re-meshed when the change opens or closes a light path (world.js uses 14 for light, 1 for faces). */
const LIGHT_REACH = 14, FACE_REACH = 1;
/** Slices a turning thin box is cut into when its collision is made (axis aligned boxes around a turned plank), at most this many. */
const MAX_SLICES = 8;
/** An automatic door closes this long (s) after the last body left its zone. */
const AUTO_CLOSE_DELAY = 1.2;
/** Automatic doors and revolving doors farther than this from the player (blocks) are not simulated. */
const ACTIVE_RANGE = 40;
/** A revolving door turns at this rate (radians per second) while nobody is inside, and at the second rate while a body is within the drum. */
const SPIN_IDLE = 0.35, SPIN_BUSY = 0.9;
/** Blocks a construct's reach box is grown by: more than the float error of turned corners, so a skipped construct could not have touched. */
const REACH_SLACK = 1e-3;
/** A piece shorter than this many 16ths is gone (a rolled up door leaves nothing in the cells it left). */
const EMPTY = 1e-4;
/** Smoothstep easing of every motion. @example ease(0.5) // 0.5 */
const ease = t => t * t * (3 - 2 * t);

const cellKey = (x, y, z) => `${x},${y},${z}`;

export class MultiBlocks {
  /** @param {import("../game.js").Game} game */
  constructor(game) {
    this.g = game;
    if (ID.mb_moving === undefined) throw new Error("multiblock: the stand-in block mb_moving is not registered (doors/register.js)");
    this.moving = ID.mb_moving;
    /** @type {Map<string, object>} anchor key to the running motion of that construct */
    this.anims = new Map();
    /** @type {Map<string, object>} cell key to the motion that holds the cell */
    this.cellAnim = new Map();
    /** @type {Map<string, object>} anchor key to a construct whose state flipped by an edit we did not make (multiplayer, other code) */
    this.pending = new Map();
    /** @type {Array<object>} motions that ended and wait for the chunk mesh with the final blocks */
    this.releases = [];
    /** @type {Map<string, object>} anchor key to automatic doors and revolving doors in loaded columns */
    this.specials = new Map();
    this.removing = new Set();
    /** True while this class writes ids itself (toggle): the block listener must not take those flips for edits that came from elsewhere. */
    this.quiet = false;
    this.opaqueBatch = new QuadBatch(game.renderer, false);
    this.blendBatch = new QuadBatch(game.renderer, true);
    this.special = new Uint8Array(blocks.length);
    for (const d of blocks) { const i = multiblockInfo(d.id); if (i && i.part.every(v => v === 0) && (KINDS.get(i.kind).auto || KINDS.get(i.kind).spins)) this.special[d.id] = 1; }
    const w = game.world;
    w.animBoxes = (lo, hi, out) => this.boxes(lo, hi, out);
    w.on("block", (x, y, z, old, id) => this.onBlock(x, y, z, old, id));
    w.on("ready", col => this.scan(col));
    w.on("unload", col => this.unloaded(col));
    w.on("mesh", (col, r) => this.meshed(col, r));
    for (const col of w.columns.values()) if (col.ready) this.scan(col);
  }

  /** Command. Removes the entities and the hook (the world is going away). */
  dispose() {
    if (this.g.world) this.g.world.animBoxes = null;
    this.opaqueBatch.dispose(); this.blendBatch.dispose();
    this.anims.clear(); this.cellAnim.clear(); this.pending.clear(); this.releases = []; this.specials.clear();
  }

  /* ------------------------------------------------------------------ reading cells */

  /** Query. The block id of a cell with moving constructs seen as what they will be (not the stand-in). */
  trueId(x, y, z) {
    const a = this.cellAnim.get(cellKey(x, y, z));
    return a ? a.cells.get(cellKey(x, y, z)).id : this.g.world.getBlock(x, y, z);
  }

  /** Query. A construct as {kind, anchor, facing, variant, open} from one of its cells, or null when the cell is not a part. */
  constructAt(x, y, z) {
    const info = multiblockInfo(this.trueId(x, y, z));
    if (!info) return null;
    return {kind: KINDS.get(info.kind), anchor: anchorOfPart([x, y, z], info.facing, info.part), facing: info.facing, variant: info.variant, open: info.open};
  }

  /** Query. The cells of a construct that really hold one of its parts, as [x, y, z, slot]. */
  cellsOf(c) {
    const out = [];
    c.kind.parts.forEach((p, slot) => {
      const cell = cellOfPart(c.anchor, c.facing, [p.i, p.j, p.m]), info = multiblockInfo(this.trueId(...cell));
      if (info && info.kind === c.kind.key && info.facing === c.facing && info.pi === p.pi) out.push([...cell, slot]);
    });
    return out;
  }

  /* ------------------------------------------------------------------ edits seen by the world */

  /** Command. A block of the world changed: follow state flips, remove the rest of a broken construct, keep the registry of special doors. */
  onBlock(x, y, z, old, id) {
    if (old === this.moving) { this.overwritten(x, y, z, id); return; }
    const oi = multiblockInfo(old), ni = multiblockInfo(id);
    if (!oi && !ni) return;
    if (oi && ni && oi.kind === ni.kind && oi.facing === ni.facing && oi.pi === ni.pi) {
      if (oi.open !== ni.open && !this.quiet) this.flagFlip({kind: KINDS.get(oi.kind), anchor: anchorOfPart([x, y, z], oi.facing, oi.part), facing: oi.facing, variant: ni.variant, open: ni.open});
      return;
    }
    if (oi) this.cascade(x, y, z, oi);
    if (ni && this.special[id]) this.addSpecial(KINDS.get(ni.kind), [x, y, z], ni);
  }

  /** Command. Notes that a construct flipped open or closed by an edit; the motion starts once the whole edit has landed. */
  flagFlip(c) {
    const key = cellKey(...c.anchor);
    if (this.anims.has(key) || this.pending.has(key)) { this.pending.set(key, c); return; }
    this.pending.set(key, c);
    queueMicrotask(() => this.flushPending());
  }

  /** Command. Starts the motions of flips that nobody started (edits that arrived from elsewhere). */
  flushPending() {
    for (const [key, c] of [...this.pending]) {
      this.pending.delete(key);
      if (this.anims.has(key) || !this.g.world) continue;
      const now = this.constructAt(...c.anchor);
      if (now) this.start(now, now.open, {silent: false});
    }
  }

  /** Command. A part of a construct was removed or replaced: every other part that is still there goes too. */
  cascade(x, y, z, info) {
    const kind = KINDS.get(info.kind), anchor = anchorOfPart([x, y, z], info.facing, info.part);
    const here = cellKey(x, y, z);
    const todo = [];
    kind.parts.forEach(p => {
      const cell = cellOfPart(anchor, info.facing, [p.i, p.j, p.m]), key = cellKey(...cell);
      if (key === here || this.removing.has(key)) return;
      const other = multiblockInfo(this.trueId(...cell));
      if (other && other.kind === kind.key && other.facing === info.facing && other.pi === p.pi) todo.push(cell);
    });
    for (const cell of todo) this.removing.add(cellKey(...cell));
    const painted = this.g.world.painting > 0; // a painter cleared this part (a house repainted over its old furniture): nobody broke it, so no chips and no spilled contents
    for (const cell of todo) {
      const def = blocks[this.trueId(...cell)];
      if (!painted) {
        this.g.particles.chips(cell[0], cell[1], cell[2], hexRgb(def.color), 8, 2.5);
        if (def.container) this.g.spillCrate(cell[0], cell[1], cell[2]); // a tall wardrobe or fridge broken at one half throws out the contents of the other
      }
      this.g.sim.set(cell[0], cell[1], cell[2], 0);
    }
    for (const cell of todo) this.removing.delete(cellKey(...cell));
    this.dropSpecial(anchor);
  }

  /** Command. Something replaced a cell that was part of a motion: the motion ends where it stands and the rest of the construct follows the removal. */
  overwritten(x, y, z, newId) {
    const anim = this.cellAnim.get(cellKey(x, y, z));
    if (!anim) return;
    const was = anim.cells.get(cellKey(x, y, z)).id;
    if (newId === was) { this.setRaw(x, y, z, this.moving, false); return; } // the late half of an edit that started this motion
    this.finish(anim, cellKey(x, y, z));
    this.releases = this.releases.filter(rel => rel.anim !== anim);
    if (!multiblockInfo(newId) || multiblockInfo(newId).kind !== multiblockInfo(was).kind) this.cascade(x, y, z, multiblockInfo(was));
  }

  /* ------------------------------------------------------------------ placing */

  /**
   * Command. Places the construct of a held multiblock item at the aimed face. Returns whether it was placed.
   *
   * @param {object} kind - the kind to place
   * @param {object} t - the aimed block (world.raycast result)
   */
  place(kind, t) {
    const g = this.g, p = g.player, playerFacing = facingOfYaw(p.yaw);
    const hit = [p.eye[0] + p.dir[0] * t.t, p.eye[2] + p.dir[2] * t.t];
    const plan = this.planFor(kind, t, playerFacing, hit);
    if (!plan) return false;
    this.commit(kind, plan);
    g.hand.swingNow();
    if (p.mode === "survival") g.inventory.takeOne(g.inventory.selected);
    return true;
  }

  /**
   * Query. Plans where the construct of a kind goes when placed against a face: the cell, the facing the placer's look gives it, and the hinge of the side
   * the face was hit on. Shared by the player (`place`) and by an actor (actor/actor.js), so a door is placed one way. Null when no candidate is free.
   *
   * @param {object} kind
   * @param {{x: number, y: number, z: number, id: number, nx: number, ny: number, nz: number}} t - the aimed block and the face
   * @param {number} playerFacing - 0 n, 1 e, 2 s, 3 w
   * @param {number[]} hit - [x, z] the point of the face that was hit (the hinge side follows it)
   * @returns {{cell: number[], anchor: number[], facing: number, variant: number, parts: Array}|null}
   */
  planFor(kind, t, playerFacing, hit) {
    const into = blocks[t.id].replaceable && !blocks[t.id].liquid;
    const cell = into ? [t.x, t.y, t.z] : [t.x + t.nx, t.y + t.ny, t.z + t.nz], right = STEP[(playerFacing + 1) % 4];
    const side = (hit[0] - cell[0] - 0.5) * right[0] + (hit[1] - cell[2] - 0.5) * right[1];
    const plan = planPlacement(kind, {cell, playerFacing, side}, {
      getBlock: (x, y, z) => this.trueId(x, y, z), isFree: (x, y, z, id) => this.isFree(x, y, z, id), supported: (k, a, f) => this.supported(k, a, f),
    });
    return plan && {cell, ...plan};
  }

  /** Command. Writes a planned construct into the world (through the sim) with its sound. */
  commit(kind, plan) {
    for (const [x, y, z, id] of plan.parts) this.g.sim.set(x, y, z, id);
    this.g.sound(`place_${kind.spec.sound ?? "wood"}`, plan.cell[0] + 0.5, plan.cell[1] + 0.5, plan.cell[2] + 0.5);
  }

  /** Query. Whether a block of a new construct may go into a cell: air or replaceable, and nobody stands where it is solid. */
  isFree(x, y, z, id) {
    const g = this.g, here = g.world.getBlock(x, y, z);
    if (here < 0 || y < g.world.minY || y >= MAX_Y) return false;
    if (here !== 0 && !(blocks[here].replaceable && !blocks[here].liquid)) return false;
    return !this.bodyInBoxes(collisionBoxes(id), x, y, z);
  }

  /** Query. Whether a body (the player or a creature) overlaps any of cell-local boxes (16ths) placed in cell (x, y, z). */
  bodyInBoxes(list, x, y, z) {
    if (!list) return false;
    const g = this.g, bodies = [g.player.body, ...g.mobs.list.map(m => m.body)];
    return list.some(b => { const w = [x + b[0] / 16, y + b[1] / 16, z + b[2] / 16, x + b[3] / 16, y + b[4] / 16, z + b[5] / 16]; return bodies.some(body => overlaps(body, w)); });
  }

  /** Query. Whether a kind's `attach` rule is met at an anchor (solid under the bottom row, over the top row, or behind the back row). */
  supported(kind, anchor, facing) {
    const mode = kind.spec.attach;
    if (!mode) return true;
    const solid = (x, y, z) => { const id = this.trueId(x, y, z); return id > 0 && blocks[id].solid && blocks[id].shape !== "liquid"; };
    return kind.parts.every(p => {
      const [x, y, z] = cellOfPart(anchor, facing, [p.i, p.j, p.m]);
      if (mode === "floor") return p.j !== 0 || solid(x, y - 1, z);
      if (mode === "ceiling") return p.j !== kind.size[1] - 1 || solid(x, y + 1, z);
      return p.m !== kind.size[2] - 1 || solid(x - STEP[facing][0], y, z - STEP[facing][1]);
    });
  }

  /* ------------------------------------------------------------------ use */

  /** Command. Right click on a part. Returns true when it was a construct that opens and closes (and it did). */
  use(t) {
    const c = this.constructAt(t.x, t.y, t.z);
    if (!c || !c.kind.moves) return false;
    this.toggle(c);
    return true;
  }

  /** Query. The door that opens together with this one (same kind and facing, opposite hinge, side by side), or null. */
  pairOf(c) {
    if (!c.kind.pair || c.kind.variants !== 2) return null;
    const width = c.kind.size[0], at = cellOfPart(c.anchor, c.facing, [c.variant === 0 ? width : -width, 0, 0]);
    const o = this.constructAt(...at);
    const sameCell = o && o.anchor.every((v, k) => v === at[k]);
    return sameCell && o.kind === c.kind && o.facing === c.facing && o.variant !== c.variant ? o : null;
  }

  /**
   * Command. Opens a closed construct or closes an open one (with its pair). Closing is refused while somebody stands in the way.
   *
   * @returns {boolean} whether it changed
   */
  toggle(c, to = c.open ? 0 : 1) {
    if (this.anims.has(cellKey(...c.anchor))) return false;
    const group = [c], pair = this.pairOf(c);
    if (pair && !this.anims.has(cellKey(...pair.anchor))) group.push(pair);
    if (!to && group.some(m => this.bodyInWay(m, to))) { this.g.sound("ui_click", c.anchor[0] + 0.5, c.anchor[1] + 0.5, c.anchor[2] + 0.5, {volume: 0.3, pitch: 0.7}); return false; }
    let changed = false;
    for (const m of group) {
      if (m.open === to) continue;
      this.quiet = true;
      for (const [x, y, z, slot] of this.cellsOf(m)) this.g.sim.set(x, y, z, idOf(m.kind, slot, m.facing, m.variant, to));
      this.quiet = false;
      this.start({...m, open: to}, to);
      changed = true;
    }
    return changed;
  }

  /** Query. Whether a body stands where the construct would be solid in state `to`. */
  bodyInWay(c, to) {
    return this.cellsOf(c).some(([x, y, z, slot]) => this.bodyInBoxes(collisionBoxes(idOf(c.kind, slot, c.facing, c.variant, to)), x, y, z));
  }

  /* ------------------------------------------------------------------ motions */

  /**
   * Command. Starts the motion of a construct whose blocks already hold state `to`.
   *
   * @param {object} c - construct in its NEW state
   * @param {number} to - 0 closed, 1 open
   */
  start(c, to) {
    const g = this.g, key = cellKey(...c.anchor);
    if (this.anims.has(key)) return;
    const cells = new Map();
    for (const [x, y, z, slot] of this.cellsOf(c)) cells.set(cellKey(x, y, z), {x, y, z, id: idOf(c.kind, slot, c.facing, c.variant, to)});
    const pieces = this.piecesOf(c);
    if (!pieces.some(p => p.motion && p.motion.type !== "spin")) return;
    const anim = {c, key, to, t: 0, wait: 0, cells, pieces, startAfter: g.world.nextId, started: false, sound: c.kind.sfx};
    this.anims.set(key, anim);
    for (const [k, cell] of cells) { this.cellAnim.set(k, anim); this.setRaw(cell.x, cell.y, cell.z, this.moving, true); }
    playKindSound(g, anim.sound, to ? "start-open" : "start-close", c.anchor);
  }

  /** Command. Writes a block id straight into the chunk array (no edit is recorded) and schedules the remeshes. */
  setRaw(x, y, z, id, wide) {
    const w = this.g.world, col = w.column(x >> 4, z >> 4);
    if (!col || !col.ready) return;
    col.set(x & 15, y, z & 15, id);
    const reach = wide ? LIGHT_REACH : FACE_REACH, syLo = (y - reach) >> 4, syHi = (y + reach) >> 4;
    w.markDirty(x >> 4, z >> 4, true, syLo, syHi);
    const lx = x & 15, lz = z & 15;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nearX = dx === 0 || (dx < 0 ? lx < reach : lx > CS - 1 - reach), nearZ = dz === 0 || (dz < 0 ? lz < reach : lz > CS - 1 - reach);
      if (nearX && nearZ) w.markDirty((x >> 4) + dx, (z >> 4) + dz, true, syLo, syHi);
    }
  }

  /** Command. Ends a motion now: the final ids go back into the array (except the cell named in `skip`) and the entity waits for the new mesh. */
  finish(anim, skip = null) {
    for (const [k, cell] of anim.cells) {
      this.cellAnim.delete(k);
      if (k !== skip) this.setRaw(cell.x, cell.y, cell.z, cell.id, true);
    }
    this.anims.delete(anim.key);
    if (this.pending.has(anim.key)) queueMicrotask(() => this.flushPending()); // a flip that came mid-swing (flagFlip) starts now: the blocks hold its state, the door must end there
    if (anim.ended) return;
    anim.ended = true;
    this.releases.push({anim, afterId: this.g.world.nextId, wait: 0, cols: new Set([...anim.cells.values()].map(c => `${c.x >> 4},${c.z >> 4}`))});
    playKindSound(this.g, anim.sound, anim.to ? "end-open" : "end-close", anim.c.anchor);
  }

  /** Command. A chunk mesh arrived: entities of motions that ended and waited for it can go. */
  meshed(col, r) {
    const key = `${col.cx},${col.cz}`;
    for (const rel of this.releases) if (rel.cols.has(key) && r.id >= rel.afterId) rel.cols.delete(key);
    for (const a of this.anims.values()) if (!a.started && a.cells.size && r.id >= a.startAfter) a.meshReady = (a.meshReady ?? new Set()).add(key);
  }

  /**
   * Command. One frame of every motion, automatic door and revolving door.
   * Motions run on GAME time: the Frontier's villagers walk on game seconds, so a swing that lasted its real seconds at x10 would hold the doorway shut (the pose of a door that has not begun is a wall)
   * for ten times as long in the villagers' time; the wait for the mesh before a swing begins (MESH_WAIT) counts game time too. Automatic doors' idle timers, revolving doors' turning and the entity kept
   * after a swing until the mesh arrives (RELEASE_WAIT) stay on real time (what the player sees and hears).
   *
   * @param {number} dt - real seconds of the frame
   * @param {number} [gameSpeed] - game seconds per real second (the Frontier's speed; 1 outside it)
   */
  update(dt, gameSpeed = 1) {
    const g = this.g, gameDt = dt * gameSpeed;
    for (const anim of [...this.anims.values()]) {
      if (!anim.started) {
        anim.wait += gameDt;
        const cols = new Set([...anim.cells.values()].map(c => `${c.x >> 4},${c.z >> 4}`));
        if (anim.wait > MESH_WAIT || [...cols].every(k => anim.meshReady?.has(k))) anim.started = true;
        continue;
      }
      anim.t = Math.min(1, anim.t + gameDt / anim.c.kind.duration);
      if (anim.t >= 1) this.finish(anim);
    }
    this.releases = this.releases.filter(rel => { rel.wait += dt; return rel.cols.size > 0 && rel.wait < RELEASE_WAIT; });
    if (!g.net.isClient) this.updateAutos(dt);
    this.updateSpins(dt);
  }

  /* ------------------------------------------------------------------ pieces: what the entity draws */

  /**
   * Query. The pieces of a construct for its variant and facing: canonical box, tile layers in world face order, motion, collision flag. Cached per kind.
   */
  piecesOf(c) {
    const kind = c.kind, k = c.variant * 4 + c.facing;
    kind.entityCache ??= [];
    return kind.entityCache[k] ??= kind.base[c.variant].map(p => ({
      b: p.b, whole: p.whole, layers: worldFaces(p.faces, p.handle, c.facing).map(n => kind.layerOf(n)), motion: p.motion, collide: p.collide, entityOnly: p.entityOnly,
    }));
  }

  /** Query. A piece's box in rest world coordinates for a construct. */
  restBox(piece, c) {
    const a = canonToWorld(piece.b.slice(0, 3), c.anchor, c.facing), b = canonToWorld(piece.b.slice(3), c.anchor, c.facing);
    return [0, 1, 2].map(k => Math.min(a[k], b[k])).concat([0, 1, 2].map(k => Math.max(a[k], b[k])));
  }

  /** Command. Draws every motion and every revolving door of this frame. */
  draw() {
    this.opaqueBatch.begin(); this.blendBatch.begin();
    for (const anim of this.anims.values()) this.drawConstruct(anim.c, piece => this.poseFor(anim, piece), false);
    for (const rel of this.releases) this.drawConstruct(rel.anim.c, piece => this.poseFor(rel.anim, piece), false);
    for (const s of this.specials.values()) if (s.kind.spins && s.near) this.drawConstruct(s.c, piece => this.spinPose(s, piece), true);
    this.opaqueBatch.end(); this.blendBatch.end();
  }

  /** Query. The pose of a piece of a running motion as {t, pose} (t = progress 0 closed .. 1 open), or null when the piece does not move. */
  poseFor(anim, piece) {
    if (!piece.motion || piece.motion.type === "spin") return null;
    const e = anim.ended ? 1 : ease(anim.started ? anim.t : 0), t = anim.to ? e : 1 - e;
    return {t, pose: poseOf(piece.motion, t)};
  }

  /** Query. The pose of a piece of a revolving door at its current angle (radians), or null for pieces that do not turn. */
  spinPose(s, piece) {
    return piece.motion?.type === "spin" ? {t: s.angle, pose: poseOf(piece.motion, s.angle)} : null;
  }

  /** Command. Adds the boxes of one construct to the batches. `posed(piece)` gives the pose or null for a piece at rest. `spinsOnly`: draw only the turning pieces. */
  drawConstruct(c, posed, spinsOnly) {
    const light = this.g.world.getLight(c.anchor[0], c.anchor[1] + 1, c.anchor[2]), batch = c.kind.spec.alpha === "blend" ? this.blendBatch : this.opaqueBatch;
    for (const piece of this.piecesOf(c)) {
      if (spinsOnly ? piece.motion?.type !== "spin" : piece.entityOnly) continue;
      const pose = posed(piece);
      let b = piece.b, move = pt => pt, tShift = 0;
      if (pose && piece.motion.type === "shrink") { b = shrinkBox(piece.b, piece.motion, pose.t, piece.whole); tShift = shrinkLift(piece.whole, piece.motion, pose.t) / CELL; if (b[4] - b[1] < EMPTY) continue; }
      else if (pose) move = pt => canonToWorld(applyPose(pose.pose, worldToCanon(pt, c.anchor, c.facing)), c.anchor, c.facing);
      addBox(batch, this.restBox({...piece, b}, c), piece.layers, move, {sky: light.sky, rgb: (light.r << 8) | (light.g << 4) | light.b, tShift});
    }
  }

  /* ------------------------------------------------------------------ collision */

  /** Query. Pushes the world boxes of moving parts that touch the region lo..hi (physics asks through `world.animBoxes`). */
  boxes(lo, hi, out) {
    if (!this.anims.size && !this.specials.size) return;
    const touches = box => box[3] > lo[0] && box[0] < hi[0] && box[4] > lo[1] && box[1] < hi[1] && box[5] > lo[2] && box[2] < hi[2];
    const add = box => { if (touches(box)) out.push(box); };
    // a construct whose reach misses the region adds nothing: skip it before posing its pieces. Every body's every move asks here, so without
    // the skip each ask posed every running door and every revolving door in range (Lantern City: 285 ms a step, nearly all of it for the walkers)
    for (const anim of this.anims.values()) if (touches(this.reachOf(anim))) this.pieceBoxes(anim.c, p => this.poseFor(anim, p), add, false);
    for (const s of this.specials.values()) if (s.kind.spins && s.near && touches(this.reachOf(s))) this.spinBoxes(s).forEach(add);
  }

  /**
   * Query (memoized on the special for its angle and construct). The world boxes of the turning pieces of a revolving door at its current angle: the door
   * turns once a step, but every body move asks for them many times (push-out, three axes, step-up), and cutting a wing into boxes costs more than the asking.
   *
   * @param {{c: object, angle: number}} s - a revolving door special
   * @returns {number[][]} [x0, y0, z0, x1, y1, z1] each
   */
  spinBoxes(s) {
    if (s.boxesFor !== s.c || s.boxesAt !== s.angle) {
      s.spinList = [];
      this.pieceBoxes(s.c, p => this.spinPose(s, p), box => s.spinList.push(box), true);
      s.boxesFor = s.c; s.boxesAt = s.angle;
    }
    return s.spinList;
  }

  /**
   * Query (memoized on the holder). The world box that holds every colliding piece of a motion's or a revolving door's construct in any pose,
   * a little grown against float noise of the turned corners. Kept on the holder until its construct object changes.
   *
   * @param {{c: object}} holder - a running motion or a special
   * @returns {number[]} [x0, y0, z0, x1, y1, z1]
   */
  reachOf(holder) {
    if (holder.reachFor === holder.c) return holder.reach;
    const c = holder.c, out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const piece of this.piecesOf(c)) {
      if (!piece.collide) continue;
      const box = this.restBox({...piece, b: motionReach(piece.b, piece.motion)}, c);
      for (let k = 0; k < 3; k++) { out[k] = Math.min(out[k], box[k] - REACH_SLACK); out[k + 3] = Math.max(out[k + 3], box[k + 3] + REACH_SLACK); }
    }
    holder.reach = out; holder.reachFor = c;
    return out;
  }

  /** Command. Calls `add` with the axis aligned boxes of every colliding piece of a construct at its current pose. */
  pieceBoxes(c, posed, add, spinsOnly) {
    for (const piece of this.piecesOf(c)) {
      if (!piece.collide || (spinsOnly ? piece.motion?.type !== "spin" : piece.entityOnly)) continue;
      const pose = posed(piece);
      if (pose && piece.motion.type === "shrink") { const b = shrinkBox(piece.b, piece.motion, pose.t, piece.whole); if (b[4] - b[1] >= EMPTY) add(this.restBox({...piece, b}, c)); continue; }
      if (!pose) { add(this.restBox(piece, c)); continue; }
      const p = pose.pose, turning = Math.abs(Math.sin(p.angle * 2)) > 1e-3;
      // cut along the longest side in the plane of the turn: a cut along the turn axis (a tall wing, a tall leaf) leaves one fat box around the whole turned footprint
      const across = [0, 1, 2].filter(k => k !== "xyz".indexOf(p.axis));
      const longest = across.reduce((best, k) => (piece.b[k + 3] - piece.b[k] > piece.b[best + 3] - piece.b[best] ? k : best), across[0]);
      const len = piece.b[longest + 3] - piece.b[longest], thin = Math.min(...[0, 1, 2].map(k => piece.b[k + 3] - piece.b[k]).filter(v => v > 0.01));
      const n = turning ? Math.min(MAX_SLICES, Math.max(1, Math.ceil(len / thin))) : 1;
      for (let s = 0; s < n; s++) {
        const slice = piece.b.slice();
        slice[longest] = piece.b[longest] + len * s / n; slice[longest + 3] = piece.b[longest] + len * (s + 1) / n;
        const corners = [0, 1].flatMap(x => [0, 1].flatMap(y => [0, 1].map(z => [slice[x ? 3 : 0], slice[y ? 4 : 1], slice[z ? 5 : 2]])));
        const world = corners.map(q => canonToWorld(applyPose(p, q), c.anchor, c.facing));
        add([0, 1, 2].map(k => Math.min(...world.map(q => q[k]))).concat([0, 1, 2].map(k => Math.max(...world.map(q => q[k])))));
      }
    }
  }

  /* ------------------------------------------------------------------ automatic doors and revolving doors */

  /** Command. Looks through a loaded column for automatic doors and revolving doors. */
  scan(col) {
    col.forEachWhere(this.special, (id, lx, y, lz) => {
      const info = multiblockInfo(id);
      this.addSpecial(KINDS.get(info.kind), [col.cx * CS + lx, y, col.cz * CS + lz], info);
    });
  }

  /** Command. Remembers a construct that acts by itself (its anchor is the cell of part (0, 0, 0)). */
  addSpecial(kind, cell, info) {
    if (!info.part.every(v => v === 0) || !(kind.auto || kind.spins)) return;
    const key = cellKey(...cell);
    if (this.specials.has(key)) return;
    this.specials.set(key, {kind, key, c: {kind, anchor: cell, facing: info.facing, variant: info.variant, open: info.open}, idle: 0, angle: 0, near: false, busy: false});
  }

  /** Command. A construct left the world: forget it. */
  dropSpecial(anchor) { this.specials.delete(cellKey(...anchor)); }

  /** Command. Columns went away: forget their special doors and end motions that touch them. */
  unloaded(col) {
    for (const [key, s] of [...this.specials]) if (s.c.anchor[0] >> 4 === col.cx && s.c.anchor[2] >> 4 === col.cz) this.specials.delete(key);
    for (const anim of [...this.anims.values()]) if ([...anim.cells.values()].some(c => c.x >> 4 === col.cx && c.z >> 4 === col.cz)) this.finish(anim);
  }

  /** Query. Bodies (the player and creatures) as {x, y, z, w, h}. */
  bodies() { return [this.g.player.body, ...this.g.mobs.list.map(m => m.body)]; }

  /** Command. Opens automatic doors for whoever comes near and closes them when the zone is empty. */
  updateAutos(dt) {
    const p = this.g.player.body, bodies = this.bodies();
    const near = c => { const mid = canonToWorld([c.kind.size[0] * 8, 0, 8], c.anchor, c.facing); return Math.abs(p.x - mid[0]) < ACTIVE_RANGE && Math.abs(p.z - mid[2]) < ACTIVE_RANGE; };
    for (const s of this.specials.values()) {
      if (!s.kind.auto) continue;
      // a door out of range is not simulated: tell from what is known of it before reading its cells again (a ship or a city holds
      // dozens of automatic doors, and reading every one each step was the top cost of the door manager there)
      if (!near(s.c)) { s.near = false; continue; }
      const c = this.constructAt(...s.c.anchor);
      if (!c) continue;
      s.c = c;
      const mid = canonToWorld([c.kind.size[0] * 8, 0, 8], c.anchor, c.facing);
      s.near = near(c);
      if (!s.near || this.anims.has(s.key)) continue;
      const r = c.kind.auto.range, wide = c.kind.size[0] / 2 + r;
      const here = bodies.some(b => Math.abs(b.y - mid[1] - c.kind.size[1] / 2) < c.kind.size[1] && Math.hypot(b.x - mid[0], b.z - mid[2]) < wide);
      if (here) { s.idle = 0; if (!c.open) this.toggle(c, 1); }
      else if (c.open) { s.idle += dt; if (s.idle > AUTO_CLOSE_DELAY && !this.bodyInWay(c, 0)) this.toggle(c, 0); }
    }
  }

  /**
   * Command. Turns a body about the axis of a revolving door by the angle its wings just turned (changes body.x and body.z only).
   *
   * @param {{x: number, y: number, z: number}} body
   * @param {object} c - the construct {anchor, facing}
   * @param {object} motion - the spin motion (its pivot is the axis, in canonical 16ths)
   * @param {number} turn - radians, the same step the wings took
   */
  carry(body, c, motion, turn) {
    const pose = {axis: "y", angle: turn, pivot: [motion.pivot[0], 0, motion.pivot[1]], shift: [0, 0, 0]};
    const [x, , z] = canonToWorld(applyPose(pose, worldToCanon([body.x, body.y, body.z], c.anchor, c.facing)), c.anchor, c.facing);
    body.x = x; body.z = z;
  }

  /** Command. Turns revolving doors, carries the bodies inside the drum round with them and pushes bodies a wing sweeps into. */
  updateSpins(dt) {
    const p = this.g.player.body, bodies = this.bodies();
    for (const s of this.specials.values()) {
      if (!s.kind.spins) continue;
      const c = s.c, mid = canonToWorld([s.kind.size[0] * 8, 0, s.kind.size[2] * 8], c.anchor, c.facing);
      s.near = Math.abs(p.x - mid[0]) < ACTIVE_RANGE && Math.abs(p.z - mid[2]) < ACTIVE_RANGE;
      if (!s.near) continue;
      const inDoor = b => b.y + b.h > mid[1] && b.y - mid[1] < s.kind.size[1], dist = b => Math.hypot(b.x - mid[0], b.z - mid[2]);
      const inside = bodies.filter(b => dist(b) < s.kind.size[0] * 0.5 + 0.9 && inDoor(b));
      s.busy = inside.length > 0;
      const spin = s.kind.base[0].find(q => q.motion?.type === "spin"), motion = spin.motion, sweep = motionReach(spin.b, motion), reach = (sweep[3] - sweep[0]) / 2 / CELL; // blocks from the axis that a wing reaches
      const turn = (s.busy ? SPIN_BUSY : SPIN_IDLE) * dt * Math.sign(motion.rate);
      s.angle += turn;
      for (const body of inside) {
        if (dist(body) < reach) this.carry(body, s.c, motion, turn); // inside the drum you ride the turning wing, so a wing never sweeps you back out
        depenetrate(this.g.world, body); // a wing swept into a body: it is pushed out the short way, never into the drum wall (physics.js)
      }
    }
  }
}

