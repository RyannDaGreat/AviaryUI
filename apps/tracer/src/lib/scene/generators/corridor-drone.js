/**
 * Drone: a hovering spherical robot that looks along +Z. One part per material: "shell" (the white upper dome),
 * "trim" (the dark lower hull, equator band, lens bezel and side thrusters) and "eye" (the glowing lens and the
 * thruster ring underneath).
 */
import * as THREE from "three";
import {mergeOrThrow} from "./pool-basin.js";

const SEGMENTS = 96;   // the shell fills a good part of a close-up: no facets on its silhouette
const RINGS = 64;
const SHAPE = {          // the design, in fractions of the shell radius
  groove: 0.05,          // half the gap between the domes, where the band sits
  bandInset: 0.985,      // the band sits just inside the shell
  bandHeight: 0.12,
  eyeLift: 0.36,         // the lens sits on the upper front, clear of the band
  lens: 0.26, lensSink: 0.88,               // lens radius; its centre is sunk to this share of the surface distance
  bezel: 0.3, bezelTube: 0.06, bezelSink: 0.97,
  pod: 0.18, podLength: 0.5, podOut: 1.06, podBack: 0.05,  // side thrusters
  thruster: 0.35, thrusterTube: 0.05, thrusterDrop: 0.96,  // the glowing ring under the hull
};
const POD_CAP_SEGMENTS = 8;
const POD_RADIAL = 32;

export default {
  name: "corridor-drone",
  label: "Drone",
  params: {radius: 0.2, part: "shell"},
  /**
   * Pure function. One part of the drone, centred on the origin.
   *
   * Args:
   *   radius (number): shell radius, metres
   *   part (string): "shell" | "trim" | "eye"
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({radius: 0.2, part: "eye"}) -> a lens 0.1 m across on the upper front and a ring under the hull
   */
  build({radius, part}) {
    const r = radius, k = SHAPE, groove = r * k.groove, eyeY = r * k.eyeLift, eyeZ = Math.sqrt(1 - k.eyeLift * k.eyeLift) * r;
    const dome = (start, offset) => new THREE.SphereGeometry(r, SEGMENTS, RINGS / 2, 0, 2 * Math.PI, start, Math.PI / 2).translate(0, offset, 0);
    if (part === "shell") return dome(0, groove);
    if (part === "trim") {
      const band = new THREE.CylinderGeometry(r * k.bandInset, r * k.bandInset, r * k.bandHeight, SEGMENTS, 1, false);
      const bezel = new THREE.TorusGeometry(r * k.bezel, r * k.bezelTube, RINGS / 2, SEGMENTS).translate(0, eyeY, eyeZ * k.bezelSink);
      const pods = [-1, 1].map(side => new THREE.CapsuleGeometry(r * k.pod, r * k.podLength, POD_CAP_SEGMENTS, POD_RADIAL).rotateX(Math.PI / 2).translate(side * r * k.podOut, 0, -r * k.podBack));
      return mergeOrThrow([dome(Math.PI / 2, -groove), band, bezel, ...pods].map(piece => piece.index ? piece.toNonIndexed() : piece));
    }
    if (part === "eye") {
      const lens = new THREE.SphereGeometry(r * k.lens, SEGMENTS / 2, RINGS / 2).translate(0, eyeY, eyeZ * k.lensSink);
      const thruster = new THREE.TorusGeometry(r * k.thruster, r * k.thrusterTube, RINGS / 2, SEGMENTS).rotateX(Math.PI / 2).translate(0, -r * k.thrusterDrop, 0);
      return mergeOrThrow([lens, thruster].map(piece => piece.toNonIndexed()));
    }
    throw new Error(`corridor-drone: unknown part "${part}"`);
  },
};
