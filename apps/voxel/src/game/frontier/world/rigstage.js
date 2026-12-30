/**
 * The stage of the live rig acts: puts a plan (rigplan.js) on a villager and its things in the world. A person who plays a plan gets its figure (every limb from the plan: elbows and knees bent, feet
 * planted, the hands on the grips) and the things it moves are hung on the hand while held and stand in the world while lying; the tools hang on their racks while nobody has them. Everything drawn
 * here is a pure function of the plan and the seconds into it (rigplan.js), the sim decides which plan a person plays (workview.js and the other trades).
 *
 * Glossary: thing = one drawn object by id (a tool, a log, a rack rail); held = hung on the figure's root at the plan's frame; lying = in the world at the plan's place; touched = drawn this frame
 * (a thing that is not touched in a frame is hidden by `sweep`).
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {sinkTo} from "../../occupations/poses.js";
import {setFigure} from "../../people/handwork.js";
import {settleJoints} from "../../people/joints.js";
import {planAt, eventsBetween, runOf} from "./rigplan.js";
import {scaledRig} from "./rigscene.js";
import {MODELS} from "./rigthings.js";

/** Brightness (0..1) of the things when the world is dark: never black (as occupations/runtime.js). */
const MIN_LIGHT = 0.15;
/** Parts that are bent at the elbows and knees by the rig: straightened again when a person leaves a rig act (the walk animation sets only the upper limbs). */
const JOINT_PARTS = ["foreL", "foreR", "shinL", "shinR"];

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
    if (!t) { const boxes = MODELS[model]; if (!boxes) throw new Error(`rigstage: no model "${model}" for thing ${id}`); t = {node: boxGroup(boxes, this.material), seen: -1, model}; this.things.set(id, t); this.group.add(t.node); }
    return t;
  }

  /** Command. Shows a thing lying in the world at a place ({pos, rot}: world position and node rotation). @param {string} id @param {string} model @param {{pos: number[], rot: number[]}} place */
  lay(id, model, place) {
    const t = this.thing(id, model);
    if (t.node.parent !== this.group) this.group.add(t.node);
    t.node.position.set(...place.pos); t.node.rotation.set(...place.rot); t.node.scale.setScalar(1); t.node.visible = true; t.seen = this.frame;
  }

  /** Command. Shows a thing hung on a figure (held): at a frame in the figure's root frame. @param {string} id @param {string} model @param {THREE.Object3D} root @param {{pos: number[], rot: number[]}} frame @param {number} [scale] - 1 over the figure's scale: a thing in the hand of a smaller figure is not smaller */
  hold(id, model, root, frame, scale = 1) {
    const t = this.thing(id, model);
    if (t.node.parent !== root) root.add(t.node);
    t.node.position.set(...frame.pos); t.node.rotation.set(...frame.rot); t.node.scale.setScalar(scale); t.node.visible = true; t.seen = this.frame;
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
    const scale = group.scale.y, state = planAt(scale === 1 ? rig : scaledRig(rig, scale), rigw.plan, rigw.t, this.groundAt); // a scaled figure (a youth) reaches what its own size reaches
    if (scale !== 1) { state.fig = {...state.fig, drop: state.fig.drop / scale}; for (const o of Object.values(state.objects)) if (o.held && o.frame) o.frame = {...o.frame, pos: o.frame.pos.map(v => v / scale)}; }
    group.position.set(state.x, group.position.y - m.body.y + state.ground, state.z); group.rotation.y = state.yaw; // the plan owns the place and the facing (the hands are on grips worked out for them)
    Object.assign(m.body, {x: state.x, y: state.ground, z: state.z}); m.yaw = state.yaw;
    setFigure(parts, state.fig, sinkTo);
    for (const [id, o] of Object.entries(state.objects)) {
      if (!o.visible) continue;
      const model = rigw.plan.objects[id].model;
      if (o.held) this.hold(id, model, group, o.frame, 1 / scale); else this.lay(id, model, o.place);
    }
    const prev = e.rigSeen?.run === runOf(rigw.plan) ? e.rigSeen.t : 0, events = eventsBetween(rigw.plan, prev, rigw.t);
    e.rigSeen = {run: runOf(rigw.plan), t: rigw.t};
    m.posedAct = "rig";
    return {state, events};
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
  dispose() { this.g.renderer.scene.remove(this.group); this.group.clear(); // the box geometries are shared (gear.js boxGeometry cache): not disposed here
    this.things.clear(); this.material.dispose(); }
}
