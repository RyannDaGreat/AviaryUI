/**
 * The stage of the live rig acts: puts a plan (rigplan.js) on a villager and its things in the world. A person who plays a plan gets its figure (every limb from the plan: elbows and knees bent, feet
 * planted, the hands on the grips) and the things it moves are hung on the hand while held and stand in the world while lying; the tools hang on their racks while nobody has them. Everything drawn
 * here is a pure function of the plan and the seconds into it (rigplan.js), the sim decides which plan a person plays (workview.js and the other trades).
 *
 * Glossary: thing = one drawn object by id (a tool, a log, a rack rail); held = hung on the figure's root at the plan's frame; lying = in the world at the plan's place; touched = drawn this frame
 * (a thing that is not touched in a frame is hidden by `sweep`).
 */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {boxGroup} from "../../occupations/gear.js";
import {sinkTo} from "../../occupations/poses.js";
import {setFigure} from "../../people/handwork.js";
import {settleJoints} from "../../people/joints.js";
import {planAt, eventsBetween, runOf} from "./rigplan.js";
import {scaledRig} from "./rigscene.js";
import {classOf} from "./ages.js";
import {MODELS, lyingAt} from "./rigthings.js";
import {spanFrame} from "./rigswing.js";
/** Blocks in front of the feet a held thing is put down when an act is cut off, and the gap between several (the hands are open: each lies on its own spot). Not approved by owner. */
const HALT_AHEAD = 0.4, HALT_PITCH = 0.35;

/** Brightness (0..1) of the things when the world is dark: never black (as occupations/runtime.js). */
const MIN_LIGHT = 0.15;
/** Parts that are bent at the elbows and knees by the rig: straightened again when a person leaves a rig act (the walk animation sets only the upper limbs). */
const JOINT_PARTS = ["foreL", "foreR", "shinL", "shinR"];
/** Pieces an instanced pile has room for when first made, and the factor its room grows by when it is full (technical: an instanced mesh has a fixed capacity). */
const PILE_MIN_CAPACITY = 64, PILE_GROWTH = 2;
/** The long axis of a span model (a thin box one block long on z, as gear.js's string). */
const SPAN_AXIS = new THREE.Vector3(0, 0, 1);

/** The merged geometry of each model's boxes (a model's boxes in one geometry: one draw call for a tool instead of one for each of its boxes); shared by every thing of the model, never disposed (as gear.js's geometries). */
const MERGED = new WeakMap();

/**
 * Query (builds the geometry the first time a model is asked for). One geometry holding all the boxes of a model, each box at its place in the model's frame.
 * @param {Array<{size: number[], at: number[], hex: string, rot?: number[]}>} boxes - a MODELS entry @param {THREE.Material} material @returns {THREE.BufferGeometry}
 */
function mergedGeometry(boxes, material) {
  if (!MERGED.has(boxes)) {
    const parts = boxGroup(boxes, material).children.map(mesh => { mesh.updateMatrix(); return mesh.geometry.clone().applyMatrix4(mesh.matrix); });
    MERGED.set(boxes, mergeGeometries(parts));
    for (const part of parts) part.dispose();
  }
  return MERGED.get(boxes);
}

export class RigStage {
  /** Command. @param {object} rt - the FrontierRuntime (g, ground, avatars) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g; this.group = new THREE.Group(); this.things = new Map(); this.frame = 0;
    this.material = new THREE.MeshBasicMaterial({vertexColors: true});
    this.g.renderer.scene.add(this.group);
    this.groundAt = (x, z) => rt.ground.heightAt(Math.floor(x), Math.floor(z)) + 1;
  }

  /** Command. Makes the thing `id` (a mesh of the model's boxes) when it does not exist yet. @param {string} id @param {string} model - MODELS key @returns {THREE.Group} */
  thing(id, model) {
    let t = this.things.get(id);
    if (!t) { const boxes = MODELS[model]; if (!boxes) throw new Error(`rigstage: no model "${model}" for thing ${id}`); t = {node: new THREE.Mesh(mergedGeometry(boxes, this.material), this.material), seen: -1, model}; this.things.set(id, t); this.group.add(t.node); }
    return t;
  }

  /** Command. Shows a thing lying in the world at a place ({pos, rot}: world position and node rotation). @param {string} id @param {string} model @param {{pos: number[], rot: number[]}} place */
  lay(id, model, place) {
    const t = this.thing(id, model);
    if (t.node.parent !== this.group) this.group.add(t.node);
    t.node.position.set(...place.pos); t.node.rotation.set(...place.rot); t.node.scale.setScalar(1); t.node.visible = true; t.seen = this.frame;
  }

  /**
   * Command. Shows `count` copies of a model lying in the world, drawn as ONE instanced mesh per box of the model (a rick of hundreds of logs costs the same draw calls as one log). The places are read
   * again only when the count changes (a pile's pieces do not move: piece n is always at the same place). Technical: an instanced mesh has a fixed capacity, so one that is too small is made anew with room to grow.
   *
   * @param {string} id @param {string} model - MODELS key @param {number} count - pieces shown (0: none) @param {(n: number) => {pos: number[], rot: number[]}} placeOf - the place of piece n
   */
  pile(id, model, count, placeOf) {
    let t = this.things.get(id);
    if (!t) { t = {node: new THREE.Group(), seen: -1, model, count: -1, capacity: 0, meshes: []}; this.things.set(id, t); this.group.add(t.node); }
    if (t.node.parent !== this.group) this.group.add(t.node);
    if (count > t.capacity) this.growPile(t, Math.max(count, t.capacity * PILE_GROWTH, PILE_MIN_CAPACITY));
    if (t.count !== count) { this.placePile(t, count, placeOf); t.count = count; }
    t.node.visible = count > 0; t.seen = this.frame;
  }

  /** Command. Makes the instanced meshes of a pile again with room for `capacity` pieces (the shown ones are placed by the next `placePile`). */
  growPile(t, capacity) {
    for (const m of t.meshes) { t.node.remove(m); m.dispose(); } // the geometry is shared (gear.js boxGeometry cache): only the instance buffer goes
    const boxes = MODELS[t.model], source = boxGroup(boxes, this.material).children;
    t.meshes = source.map(box => { const mesh = new THREE.InstancedMesh(box.geometry, this.material, capacity); mesh.frustumCulled = false; t.node.add(mesh); return mesh; }); // not culled: the instances' own bounds are not kept
    t.boxes = boxes; t.capacity = capacity; t.count = -1;
  }

  /** Command. Writes the matrices of pieces 0..count-1 into a pile's instanced meshes: piece place times the box's own place in the model. */
  placePile(t, count, placeOf) {
    const piece = new THREE.Matrix4(), own = new THREE.Matrix4(), euler = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let n = 0; n < count; n++) {
      const place = placeOf(n);
      piece.compose(pos.set(...place.pos), quat.setFromEuler(euler.set(...place.rot)), one);
      t.meshes.forEach((mesh, i) => {
        const b = t.boxes[i];
        own.compose(pos.set(...b.at), quat.setFromEuler(euler.set(...(b.rot ?? [0, 0, 0]))), one);
        mesh.setMatrixAt(n, own.premultiply(piece));
      });
    }
    for (const mesh of t.meshes) { mesh.count = count; mesh.instanceMatrix.needsUpdate = true; }
  }

  /** Command. Shows a thing hung on a figure (held): at a frame in the figure's root frame. @param {string} id @param {string} model @param {THREE.Object3D} root @param {{pos: number[], rot: number[]}} frame @param {number} [scale] - 1 over the figure's scale: a thing in the hand of a smaller figure is not smaller */
  hold(id, model, root, frame, scale = 1) {
    const t = this.thing(id, model);
    if (t.node.parent !== root) root.add(t.node);
    t.node.position.set(...frame.pos); t.node.rotation.set(...frame.rot); t.node.scale.setScalar(scale); t.node.visible = true; t.seen = this.frame;
  }

  /** Query. Whether a thing has been shown this frame (so its node is posed: `pointOf` is true to the picture). @param {string} id */
  isShown(id) { return this.things.get(id)?.seen === this.frame; }

  /**
   * Query. A point of a drawn thing in the world, through the thing's node and the figure it hangs on (the tip of a rod in a hand, a rod on its peg). The thing must have been shown this frame, after the figure was posed.
   * @param {string} id @param {number[]} local - a point in the thing's own frame @returns {number[]} world [x, y, z]
   */
  pointOf(id, local) {
    const t = this.things.get(id);
    if (!t) throw new Error(`rigstage: pointOf: no thing ${id}`);
    t.node.updateWorldMatrix(true, false);
    return t.node.localToWorld(new THREE.Vector3(...local)).toArray();
  }

  /**
   * Command. Shows a thin straight thing between two world points (a fishing line, a rope): the model is a box one block long on its z axis (rigthings.js MODELS.line), turned to the direction and stretched to the length.
   * @param {string} id @param {string} model - MODELS key @param {number[]} a @param {number[]} b
   */
  span(id, model, a, b) {
    const t = this.thing(id, model), f = spanFrame(a, b);
    if (t.node.parent !== this.group) this.group.add(t.node);
    t.node.position.set(...f.pos); t.node.quaternion.setFromUnitVectors(SPAN_AXIS, new THREE.Vector3(...f.dir)); t.node.scale.set(1, 1, f.length); t.node.visible = f.length > 0; t.seen = this.frame;
  }

  /**
   * Command. Poses one villager from a plan: every limb, and the things the plan moves (held: on the figure; lying: in the world). Reads the events that fell between the last call and now and returns them.
   * Call after the walk animation (the plan owns the limbs).
   *
   * @param {{mob: {model: {parts: object, group: THREE.Object3D, rig: object|null}}, rigSeen?: {plan: object, t: number}}} e - Avatars entry @param {{plan: object, t: number}} rigw - the plan and the seconds into it
   * @returns {{state: ReturnType<typeof planAt>, events: ReturnType<typeof eventsBetween>}}
   */
  apply(e, rigw) {
    const m = e.mob, {parts, group, rig} = m.model;
    if (!rig) throw new Error(`rigstage: the creature of ${e.person.name} has no rig (only designer people can play a plan)`);
    const scale = classOf(e.person.age).scale, state = planAt(scale === 1 ? rig : scaledRig(rig, scale), rigw.plan, rigw.t, () => m.body.y); // the soles are where the real body stands (a step, a slab, a slope: bodies.js), not where the ground map says; a scaled figure (a youth) reaches what its own size reaches
    if (scale !== 1) { state.fig = {...state.fig, drop: state.fig.drop / scale}; for (const o of Object.values(state.objects)) if (o.held && o.frame) o.frame = {...o.frame, pos: o.frame.pos.map(v => v / scale)}; }
    group.position.set(state.x, group.position.y - m.body.y + state.ground, state.z); group.rotation.y = state.yaw; // the plan owns the place and the facing (the hands are on grips worked out for them)
    Object.assign(m.body, {x: state.x, y: state.ground, z: state.z}); m.yaw = state.yaw;
    setFigure(parts, state.fig, sinkTo);
    for (const [id, o] of Object.entries(state.objects)) {
      if (!o.visible) continue;
      const model = o.model ?? rigw.plan.objects[id].model;
      if (o.held) this.hold(id, model, group, o.frame, 1 / scale); else this.lay(id, model, o.place);
    }
    const prev = e.rigSeen?.run === runOf(rigw.plan) ? e.rigSeen.t : 0, events = eventsBetween(rigw.plan, prev, rigw.t);
    e.rigSeen = {run: runOf(rigw.plan), t: rigw.t};
    m.posedAct = "rig";
    return {state, events};
  }

  /**
   * Command. A person whose act was cut off (the body layer's `e.bd.interrupt`: the ladder or the ground the act works at is gone): the plan stops, the limbs go slack, what was held is put down
   * at the feet (lying on the body's soles, in front), the things the plan keeps in the world stay drawn. `e.rigSeen` moves to now, so the plan's sounds and events do not pile up and fire
   * when the act resumes. Mutates the stage's things and `e.rigSeen`.
   * @param {object} e - Avatars entry @param {{plan: object, t: number}} rigw
   */
  halt(e, rigw) {
    const m = e.mob, {rig} = m.model, b = m.body, yaw = m.yaw ?? 0;
    this.release(m);
    const scale = classOf(e.person.age).scale, state = planAt(scale === 1 ? rig : scaledRig(rig, scale), rigw.plan, rigw.t, () => b.y), ahead = [-Math.sin(yaw), -Math.cos(yaw)];
    let n = 0;
    for (const [id, o] of Object.entries(state.objects)) {
      if (!o.visible) continue;
      const model = o.model ?? rigw.plan.objects[id].model;
      if (!o.held) { this.lay(id, model, o.place); continue; }
      const at = [b.x + ahead[0] * (HALT_AHEAD + HALT_PITCH * n), b.z + ahead[1] * (HALT_AHEAD + HALT_PITCH * n)]; n++;
      this.lay(id, model, lyingAt(model, at, b.y, yaw));
    }
    e.rigSeen = {run: runOf(rigw.plan), t: rigw.t};
  }

  /** Command. Takes a person out of a rig pose: elbows and knees straight, nothing held (the things it held are lying or hidden: the next frame's `lay` or `sweep` says which). @param {{model: {parts: object}}} mob */
  release(mob) {
    const P = mob.model.parts;
    for (const k of JOINT_PARTS) if (P[k]) P[k].rotation.set(0, 0, 0);
    settleJoints(P);
    mob.posedAct = null;
  }

  /** Command. Ends a frame: every thing not touched since the last sweep is hidden (a held thing whose person went out of range, a thing of a town far away). */
  sweep() {
    for (const t of this.things.values()) if (t.seen !== this.frame) { t.node.visible = false; if (t.node.parent !== this.group) this.group.add(t.node); } // out of a figure that may be removed: it takes the shared material with it
    this.frame++;
    this.material.color.setScalar(this.lightNow());
  }

  /** Query. Brightness of the things now: the light at the player (the things are drawn unlit, so they must not glow at night). */
  lightNow() { const b = this.g.player.body; return Math.min(1, Math.max(MIN_LIGHT, this.rt.avatars.acts.lightAt(b.x, b.y, b.z))); }

  /** Command. Removes everything drawn (leaving the world); things still hung on a figure go with the figure. */
  dispose() { for (const t of this.things.values()) for (const m of t.meshes ?? []) m.dispose(); this.g.renderer.scene.remove(this.group); this.group.clear(); // the box geometries are shared (gear.js boxGeometry cache): not disposed here
    this.things.clear(); this.material.dispose(); }
}
