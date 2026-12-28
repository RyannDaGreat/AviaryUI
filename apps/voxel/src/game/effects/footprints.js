/**
 * Footprints: the prints a walking player leaves in soft ground (snow, sand, mud). One instanced mesh of flat squares, laid on the ground at each step,
 * alternating left and right foot; they shrink away at the end of their life. The oldest print is replaced when all slots are used.
 */
import * as THREE from "three";

/** The prints live in one instanced mesh, so it has a fixed number of slots (a GPU buffer size). */
const PRINT_SLOTS = 160;
/** A print is this long and wide (blocks), sits this far above the ground (no z-fighting), and sideways this far from the walking line. */
const PRINT_LENGTH = 0.3, PRINT_WIDTH = 0.16, PRINT_LIFT = 0.012, FOOT_OFFSET = 0.14;
/** A print lasts this long (seconds), the last part of it shrinking away; a wet print (water on a hard floor) dries up sooner. */
const PRINT_LIFE = 25, PRINT_FADE = 4, WET_LIFE = 9;
/** Opacity of a print: a dent shows the ground darker, it does not cover it. */
const PRINT_OPACITY = 0.55;
/** The colour of the dent in each soft material (rgb 0..1): the surface colour, darkened. */
const SOFT_GROUND = {snow: [0.55, 0.62, 0.76], sand: [0.58, 0.49, 0.3], mud: [0.16, 0.11, 0.07], wet: [0.07, 0.09, 0.12]};
/** Hard surfaces that show the dark print of a wet foot: the print is a flat quad, so it needs flat floor (not grass blades, leaves or cloth). */
const WET_FLOOR = new Set(["stone", "brick", "wood", "clay", "gravel", "dirt", "metal", "bone", "mud"]);

/**
 * Pure function. Where a foot lands: the walking spot moved sideways to the left or right of the facing direction.
 *
 * @param {number} x - body x
 * @param {number} z - body z
 * @param {number} yaw - facing (radians); forward is (-sin yaw, -cos yaw)
 * @param {boolean} left - the left foot
 * @returns {number[]} [x, z] of the foot
 *
 * @example footSpot(0, 0, 0, true) // [-0.14, 0]  facing north (-z), the left foot is at -x
 * @example footSpot(0, 0, 0, false) // [0.14, 0]
 */
export function footSpot(x, z, yaw, left) {
  const side = left ? -FOOT_OFFSET : FOOT_OFFSET;
  return [x + Math.cos(yaw) * side, z - Math.sin(yaw) * side];
}

/**
 * Pure function. The size of a print by its age: full for most of its life, then shrinking to nothing; 0 once it is old.
 *
 * @example printScale(0) // 1
 * @example printScale(PRINT_LIFE - PRINT_FADE / 2) // 0.5
 * @example printScale(PRINT_LIFE + 1) // 0
 * @example printScale(WET_LIFE - PRINT_FADE, WET_LIFE) // 1: a wet print has its own, shorter life (the `life` argument)
 */
export function printScale(age, life = PRINT_LIFE) {
  return Math.max(0, Math.min(1, (life - age) / PRINT_FADE));
}

/** Pure function. Whether a material (sfx/materials.js name) takes footprints. @example takesPrints("snow") // true @example takesPrints("stone") // false */
export const takesPrints = material => material in SOFT_GROUND && material !== "wet";

/**
 * Pure function. The print kind a step leaves: soft ground keeps its own dent; a hard floor under wet feet or in the rain gets a dark wet print.
 *
 * @param {string} material - the ground material (sfx/materials.js)
 * @param {boolean} wet - the foot is wet (it just left a puddle) or the ground is damp from rain
 * @returns {string|null} a key of SOFT_GROUND, or null for no print
 *
 * @example printKind("snow", true) // "snow": snow keeps its own dent
 * @example printKind("stone", true) // "wet"
 * @example printKind("stone", false) // null
 * @example printKind("grass", true) // null: blades stand up again
 */
export function printKind(material, wet) {
  if (takesPrints(material)) return material;
  return wet && WET_FLOOR.has(material) ? "wet" : null;
}

export class Footprints {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    const geometry = new THREE.PlaneGeometry(PRINT_WIDTH, PRINT_LENGTH).rotateX(-Math.PI / 2); // flat on the ground, the long side along -z
    const material = new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: PRINT_OPACITY, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
    this.mesh = new THREE.InstancedMesh(geometry, material, PRINT_SLOTS);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    scene.add(this.mesh);
    this.prints = []; this.next = 0;
    this.matrix = new THREE.Matrix4(); this.color = new THREE.Color();
  }

  /**
   * Command. Lays one print in the ground if the material is soft.
   * @param {number[]} at - [x, y, z] of the body (y the feet)
   * @param {number} yaw - facing
   * @param {string} material - the ground material (sfx/materials.js)
   * @param {boolean} left - which foot
   * @param {number} light - 0..1 light at the spot (a print in a dark place is dark)
   * @param {boolean} [wet] - the foot is wet or the ground damp: a hard floor then takes a dark print that dries up
   */
  step([x, y, z], yaw, material, left, light, wet = false) {
    const kind = printKind(material, wet);
    if (kind === null) return;
    const slot = this.next;
    this.next = (slot + 1) % PRINT_SLOTS;
    const [fx, fz] = footSpot(x, z, yaw, left);
    this.prints[slot] = {x: fx, y: y + PRINT_LIFT, z: fz, yaw, age: 0, life: kind === "wet" ? WET_LIFE : PRINT_LIFE};
    this.mesh.count = Math.max(this.mesh.count, slot + 1);
    this.mesh.setColorAt(slot, this.color.setRGB(...SOFT_GROUND[kind].map(c => c * light)));
    this.mesh.instanceColor.needsUpdate = true;
    this.place(slot);
  }

  /** Command. Writes the matrix of one print into the mesh. */
  place(slot) {
    const p = this.prints[slot], s = printScale(p.age, p.life);
    this.matrix.compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), new THREE.Vector3(s, s, s));
    this.mesh.setMatrixAt(slot, this.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Command. Ages the prints; the old ones shrink away. */
  update(dt) {
    for (let slot = 0; slot < this.mesh.count; slot++) {
      const p = this.prints[slot];
      if (p.age >= p.life) continue;
      p.age += dt;
      if (p.age > p.life - PRINT_FADE) this.place(slot);
    }
  }

  /** Command. Forgets every print (a world stopped). */
  clear() { this.mesh.count = 0; this.prints.length = 0; this.next = 0; }
}
