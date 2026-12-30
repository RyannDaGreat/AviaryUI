/**
 * The guards' racks: where a guard keeps their spear and their torch. One rack stands beside the door of each guard's workplace, all the time (not only in a scene), with the spear and the torch
 * on it while the guard is not on duty or out of it; a guard who is on watch, or who has taken them for a scene, has them in hand and the rack stands bare. The count follows the sim: one rack per
 * guard of the towns near the player. A rack's torch is lit at night and lights its surroundings (a dynamic light).
 *
 * Glossary: rack = the frame, the spear and the torch of one guard; place = where the rack stands and which way it faces (rackPlace); on watch = the guard's day has them standing guard (schedule.js).
 * Every number here is invented, not approved by owner.
 */
import * as THREE from "three";
import {boxGroup} from "../../../occupations/gear.js";
import {PROPS} from "../activities.js";
import {TORCH_PROP, TORCH_FLAME_HEIGHT} from "./acts.js";
import {yawOf} from "./lines.js";
import {hash01} from "../hash.js";
import {workshopPlaces} from "../places.js";

/** Blocks from a town's centre plus its reach within which racks are kept drawn. */
const RACK_RANGE = 140;
/** Blocks above the ground the spear grip is on the rack (the hand closes there). */
const GRIP_HEIGHT = 0.68;
/** Blocks to the left of the spear (the guard's left) that the torch stands in its holder: the left hand is as far from the right hand as the shoulders are wide (acts.js RACK_SIDE both sides). */
const TORCH_SIDE = -0.6;
/** The rack: two posts, a low bar the spear foot rests on and a high bar it leans on, and a short post that holds the torch; boxes {size, at (from the rack foot, x across), hex} in blocks. */
const RACK_BOXES = [{size: [0.08, 1.1, 0.08], at: [-0.4, 0.55, 0], hex: "#6a4a2a"}, {size: [0.08, 1.1, 0.08], at: [0.4, 0.55, 0], hex: "#6a4a2a"}, {size: [0.9, 0.07, 0.1], at: [0, 0.9, 0], hex: "#7a5a34"},
  {size: [0.9, 0.07, 0.16], at: [0, 0.1, 0], hex: "#7a5a34"}, {size: [0.08, 0.7, 0.08], at: [TORCH_SIDE, 0.35, 0], hex: "#6a4a2a"}, {size: [0.2, 0.06, 0.2], at: [TORCH_SIDE, 0.72, 0], hex: "#5a3a1e"}];
/** Brightness (0..1) of the lit parts of a rack at night: its own torch lights it, so it is never black. */
const MIN_LIGHT = 0.3;
/** Time of day (0 sunrise, 0.5 sunset) from which the torches on the racks burn, and until which (the dawn). */
const TORCH_FROM = 0.52, TORCH_UNTIL = 0.03;
/** Level of the dynamic light of a lit torch (a torch block is 14: a held one is a little weaker). */
export const TORCH_LIGHT = 11;
/** The salt schedule.js placesOf draws a resident's workshop with (hash01(id, 2)): the rack stands at the guard house the guard works at. */
const WORK_SALT = 2;

/**
 * Pure function. Where a guard's rack stands and which way it faces: at the tool place of their guard house (places.js workshopPlaces, the post the sim's guard tool, the spear, hangs on), facing out
 * from the house, the way the guard steps out. A town with no guard house has no place for it: the rack stands at the middle of the town.
 *
 * @param {{cx: number, cz: number, lots: object[]}} town @param {{id: number}} person
 * @returns {{at: number[], face: number[]}} at = [x, z]; face = unit [dx, dz] from the rack toward the side a guard stands on
 * @example rackPlace({cx: 0, cz: 0, lots: [{kind: "workplace:guard", x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}]}, {id: 1}).face // [-0.6, 0.8] (out of the south door)
 */
export function rackPlace(town, person) {
  const shops = town.lots.filter(l => l.kind === "workplace:guard");
  if (!shops.length) return {at: [town.cx + 0.5, town.cz + 0.5], face: [0, 1]};
  const lot = shops[Math.floor(hash01(person.id, WORK_SALT) * shops.length)], {x, z} = workshopPlaces(lot, "guard").tool;
  const dx = x - (lot.x0 + lot.x1 + 1) / 2, dz = z - (lot.z0 + lot.z1 + 1) / 2, len = Math.hypot(dx, dz);
  return {at: [x, z], face: [dx / len, dz / len]};
}

/**
 * Pure function. Whether the torches burn at a time of day.
 * @example torchesBurn(0.7) // true
 * @example torchesBurn(0.25) // false
 */
export const torchesBurn = tod => tod >= TORCH_FROM || tod < TORCH_UNTIL;

export class Racks {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.racks = new Map(); } // guard id -> {group, spear, torch, flame, material, flameMaterial, at, torchAt}

  /** Command. Draws and updates the racks of the guards of the towns near the player. */
  update() {
    const rt = this.rt, b = this.g.player.body, tod = rt.timeOfDay(), seen = new Set(), av = rt.avatars;
    for (const town of rt.plan.towns) {
      if (Math.hypot(b.x - town.cx, b.z - town.cz) > RACK_RANGE + town.reach) continue;
      for (const p of rt.state.people[town.id] ?? []) {
        if (p.job !== "guard" || p.away || p.age < 16) continue;
        const e = av.entry(p, town), place = rackPlace(town, p);
        seen.add(p.id);
        const k = this.racks.get(p.id) ?? this.make(p.id, place);
        const onWatch = av.placeNormal(e, tod).doing === "stands watch", held = onWatch || rt.scenes.heldOut(p.id);
        k.spear.visible = !held; k.torch.visible = !held;
        const light = Math.max(MIN_LIGHT, rt.avatars.acts.lightAt(place.at[0], k.group.position.y + 1, place.at[1]));
        k.material.color.setScalar(light);
        k.lit = !held && torchesBurn(tod);
        k.flame.visible = !held; k.flameMaterial.color.setScalar(k.lit ? 1 : light);
      }
    }
    for (const [id, k] of this.racks) if (!seen.has(id)) { this.g.renderer.scene.remove(k.group); this.racks.delete(id); }
  }

  /** Command. Makes the rack of a guard: frame, spear, torch with its flame; stands it on the ground facing the way `place` says. */
  make(id, place) {
    const rt = this.rt, material = new THREE.MeshBasicMaterial({vertexColors: true}), flameMaterial = new THREE.MeshBasicMaterial({vertexColors: true});
    const lift = box => ({...box, at: [box.at[0] + TORCH_SIDE, box.at[1] + GRIP_HEIGHT, box.at[2]]});
    const frame = boxGroup(RACK_BOXES, material), spear = boxGroup(PROPS.spear.map(box => ({...box, at: [box.at[0], box.at[1] + GRIP_HEIGHT, box.at[2]]})), material);
    const torch = boxGroup(TORCH_PROP.slice(0, 1).map(lift), material), flame = boxGroup(TORCH_PROP.slice(1).map(lift), flameMaterial);
    const group = new THREE.Group(); group.add(frame, spear, torch, flame);
    group.position.set(place.at[0], rt.ground.heightAt(Math.floor(place.at[0]), Math.floor(place.at[1])) + 1, place.at[1]); group.rotation.y = yawOf(-place.face[0], -place.face[1]);
    this.g.renderer.scene.add(group);
    const k = {group, spear, torch, flame, material, flameMaterial, lit: false, flameAt: [place.at[0], group.position.y + GRIP_HEIGHT + TORCH_FLAME_HEIGHT, place.at[1]]};
    this.racks.set(id, k);
    return k;
  }

  /**
   * Query. The dynamic lights of the lit torches on the racks, nearest first: [[x, y, z, level]].
   * @param {number[]} eye - [x, y, z] of the camera @returns {number[][]}
   */
  lights(eye) {
    return [...this.racks.values()].filter(k => k.lit).map(k => [...k.flameAt, TORCH_LIGHT]).sort((a, c) => Math.hypot(a[0] - eye[0], a[2] - eye[2]) - Math.hypot(c[0] - eye[0], c[2] - eye[2]));
  }

  /** Command. Removes every rack (leaving the world). */
  clear() { for (const k of this.racks.values()) this.g.renderer.scene.remove(k.group); this.racks.clear(); }
}
