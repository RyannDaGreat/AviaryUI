/**
 * Spinning rotors for the helicopters (owner msg 295: "The helicopter came but its blades aren't spinning"). A rotor is not made of blocks: it is a small batch of boxes (assembly/boxmesh.js)
 * on a pivot that turns about the vertical axis every step, faster with the throttle, drawn with the same chunk material as the hull. The mast stays a block column; the hub sits on its top.
 */
import * as THREE from "three";
import {BoxBatch, tileLayer} from "../assembly/boxmesh.js";

/** Blade thickness and width (blocks), the hub's half width and half height, and the tile the blades and the hub are made of. */
const BLADE = {thick: 0.1, width: 0.55, hubHalf: 0.3, hubHigh: 0.3, tile: "basalt_brick"};
/** Turns per second with the throttle at 0 (idling on the ground) and at 1 (flying); a dying helicopter's rotor winds down to this share of its idle. */
const REVS = {idle: 2.5, full: 7, dying: 0.4};

/**
 * Pure function. Turns per second of a rotor.
 * @param {number} throttle - 0..1 @param {boolean} dying - the helicopter is going down
 * @returns {number}
 * @example rotorRevs(0, false) // 2.5
 * @example rotorRevs(1, false) // 7
 * @example rotorRevs(0.5, true) // 1
 */
export const rotorRevs = (throttle, dying) => (dying ? REVS.idle * REVS.dying : REVS.idle + (REVS.full - REVS.idle) * Math.min(1, Math.max(0, throttle)));

/**
 * Command. Gives a helicopter assembly its spinning rotors. The boxes are built on the first step (the render material belongs to the game, which the assembly gets only when it is added).
 * @param {object} asm - the plane assembly @param {{at: number[], radius: number}[]} rotors - hub centres in the assembly's own cells and blade length (half) in blocks; the second spins the other way
 */
export function addRotors(asm, rotors) {
  asm.washRadius = Math.max(...rotors.map(r => r.radius)); // the downwash of the rotors on leaves, dust and water (effects/reactive.js)
  rotors.forEach(({at, radius}, i) => {
    const pivot = new THREE.Group();
    pivot.position.set(...at);
    let spin = 0;
    asm.addPart(pivot, (dt, a) => {
      if (!pivot.userData.built) {
        const batch = new BoxBatch(3, a.manager.g.renderer.opaqueMaterial), blade = tileLayer(BLADE.tile), t = BLADE.thick / 2, w = BLADE.width / 2;
        batch.add([-radius, -t, -w], [radius, t, w], blade);
        batch.add([-w, -t, -radius], [w, t, radius], blade);
        batch.add([-BLADE.hubHalf, -BLADE.hubHigh, -BLADE.hubHalf], [BLADE.hubHalf, BLADE.hubHigh, BLADE.hubHalf], blade);
        batch.upload();
        pivot.add(batch.mesh); pivot.userData.built = true;
      }
      const c = a.controller;
      spin += rotorRevs(c.throttle ?? 0, !!c.dying) * Math.PI * 2 * dt * (i % 2 ? -1 : 1);
      pivot.rotation.y = spin;
    });
  });
}
