/**
 * The builders' pile at a building site: the sim takes the materials of a project out of the town's store when it decides to build (v8 sim.js reserve: the project is `ready` when it holds all of them), so
 * the materials of a project lie at its work, and the builders lift each block they set from that pile, right beside the place it goes. The pile is drawn as a few cubes: each stands for a share of the
 * job's blocks still to lay (the number of cubes is the picture's shape, not a rule on the job). The sim decides nothing here: how many blocks are left to lay is the job's list (crew.js).
 * Every number here is invented, not approved by owner.
 *
 * Glossary: pile = the cubes of one good at one site; stack = the blocks a builder holds in the arms (one trip's worth, up to ARMS_HOLD, two wide, two high, two deep).
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {PROPS, MOUNT} from "./activities.js";

/** The block in the arms: edge (blocks), and where it is held (body part, offset) so it rests against the belly. The pile's cubes are the same size. */
export const UNIT_SIZE = 0.34, UNIT_AT = {part: "body", at: [0, 0.08, -0.55]};
/** Cubes in a pile at most: the pile is drawn in courses of four and three courses are within a builder's reach (a drawing shape; the job's blocks are counted by crew.js, not by these). */
export const SITE_PILE_SLOTS = 12;
/** Blocks one builder carries in one armful: two side by side, two high, two deep (a hod's worth). A trip lifts at most this many; fewer walks to the pile means more of the working time is spent setting. */
export const ARMS_HOLD = 8;
const COURSE_SLOTS = [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]];

/**
 * Command. Registers the prop of an armful (a small cube of each block's own colour, two side by side, stacked two high and two deep) once, and returns its name.
 * @param {string[]} hexes - colours of the blocks held, 1..ARMS_HOLD @returns {string}
 * @example stackProp(["#aa8855"]) // "stack_#aa8855"
 */
export function stackProp(hexes) {
  const name = `stack_${hexes.join("_")}`;
  PROPS[name] ??= hexes.map((hex, i) => ({size: [UNIT_SIZE, UNIT_SIZE, UNIT_SIZE], at: [hexes.length === 1 ? 0 : (i % 2 - 0.5) * UNIT_SIZE, (Math.floor(i / 2) % 2) * UNIT_SIZE, Math.floor(i / 4) * UNIT_SIZE], hex}));
  MOUNT[name] ??= UNIT_AT;
  return name;
}

/**
 * Pure function. How many cubes a pile shows: its share of the blocks still to lay, in cubes (a pile with any block left shows at least one).
 *
 * @param {number} left - blocks of the pile's good still to be lifted @param {number} all - blocks of the whole job still to lay or in the arms @returns {number} 0..SITE_PILE_SLOTS
 * @example cubesShown(252, 252) // 12
 * @example cubesShown(1, 252) // 1
 * @example cubesShown(0, 252) // 0
 * @example cubesShown(60, 240) // 3
 */
export const cubesShown = (left, all) => (left <= 0 ? 0 : Math.max(1, Math.min(SITE_PILE_SLOTS, Math.round(SITE_PILE_SLOTS * left / Math.max(1, all)))));

/**
 * Pure function. Where the cubes of a pile stand: offsets from the pile's centre on the ground (x, z) and above it (y, the cube's middle), course by course.
 *
 * @param {number} n - cubes @returns {Array<{x: number, y: number, z: number}>}
 * @example cubeSlots(0) // []
 * @example cubeSlots(5)[4].y // 0.51 (the first cube of the second course: one cube and a half above the ground)
 * @example cubeSlots(100).length // 12
 */
export function cubeSlots(n) {
  return Array.from({length: Math.min(n, SITE_PILE_SLOTS)}, (_, i) => ({x: COURSE_SLOTS[i % COURSE_SLOTS.length][0], z: COURSE_SLOTS[i % COURSE_SLOTS.length][1], y: (Math.floor(i / COURSE_SLOTS.length) + 0.5) * UNIT_SIZE}));
}

export class SitePiles {
  /** @param {THREE.Scene} scene */
  constructor(scene) { this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.piles = new Map(); this.material = new THREE.MeshBasicMaterial({vertexColors: true}); }

  /**
   * Command. Draws or redraws a pile when the number of cubes shown changed.
   * @param {string} key @param {{at: number[], y: number, hex: string, count: number}} pile - at: [x, z] of the cell's middle; y: the ground's top; count: cubes to show
   */
  show(key, {at, y, hex, count}) {
    const have = this.piles.get(key);
    if (have && have.n === count && have.hex === hex) return;
    if (have) this.group.remove(have.node);
    const node = new THREE.Group(), prop = stackProp([hex]);
    for (const s of cubeSlots(count)) { const m = boxGroup(PROPS[prop], this.material); m.position.set(s.x, s.y, s.z); node.add(m); }
    node.position.set(at[0], y, at[1]);
    this.group.add(node); this.piles.set(key, {node, n: count, hex});
  }

  /** Command. Takes the piles of the given keys out of the picture (their site is not near). @param {string[]} keys */
  remove(keys) { for (const k of keys) { const have = this.piles.get(k); if (have) { this.group.remove(have.node); this.piles.delete(k); } } }

  /** Query. The keys of the piles drawn. @returns {string[]} */
  keys() { return [...this.piles.keys()]; }

  /** Command. Removes everything (leaving the world). */
  clear() { this.scene.remove(this.group); this.group.clear(); this.piles.clear(); }
}
