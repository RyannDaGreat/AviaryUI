/**
 * The blueprint of a building under way (or of a repair): thin outlines, in the places the next blocks will stand, of the course being laid (a block still to be taken out is outlined red on the block that is
 * there), so that anyone who walks up to a building site can read what the builders are making next. Only the course being laid is drawn, and only its edges: a plan that hides nothing (the builder, the
 * armful and the hammer are seen through and past it). The outline of a block goes the moment the builders set it. The picture is only the list of the job's remaining ops (crew.js): nothing here decides anything.
 * The outlines are an invention (a first version drew translucent boxes over every block still to lay, which covered the builder and the block in the arms), not approved by owner.
 *
 * Glossary: course = the blocks of one layer (one y) of a building; ops = [x, y, z, id, take] (the blocks of a job: set `id` there, or, when `take`, take the block out).
 */
import * as THREE from "three";

/** Edge of an outline box (a hair over a block, so the outline of a block over a standing block does not flicker against its faces), its colours, and its opacity. */
const OUTLINE_SIZE = 1.02, SET_COLOUR = 0xcfe6ff, TAKE_COLOUR = 0xff7a6f, OUTLINE_OPACITY = 0.9;
/** The twelve edges of a unit cube as pairs of corners (a corner is the bits of its index: x, y, z). */
const CUBE_EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

/**
 * Pure function. The ops that are outlined: the blocks to set in the lowest course still to be laid, and every block to be taken out.
 *
 * @param {number[][]} missing - [x, y, z, id, take] the job's blocks still to lay @returns {number[][]} some of the ops
 * @example blueprintCourse([[0, 5, 0, 1], [1, 5, 0, 1], [0, 6, 0, 1]]).length // 2 (the course at y 5; the course above waits)
 * @example blueprintCourse([[0, 5, 0, 1, 1], [0, 7, 0, 1], [0, 8, 0, 1]]).map(o => o[1]).join() // "5,7" (the take, and the lowest course to set)
 * @example blueprintCourse([]) // []
 */
export function blueprintCourse(missing) {
  let low = Infinity;
  for (const o of missing) if (!o[4] && o[1] < low) low = o[1];
  return missing.filter(o => (o[4] ? true : o[1] === low));
}

export class Blueprint {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene; this.key = "";
    this.mesh = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({vertexColors: true, transparent: true, opacity: OUTLINE_OPACITY}));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false;
    scene.add(this.mesh);
    this.set = new THREE.Color(SET_COLOUR); this.take = new THREE.Color(TAKE_COLOUR);
  }

  /**
   * Command. Draws the outlines of the given ops (replaces the last picture; nothing is rebuilt when the list is the same as last time).
   * @param {number[][]} ops - [x, y, z, id, take] to draw
   */
  show(ops) {
    const key = ops.length + ":" + ops.reduce((a, o) => a + o[0] * 31 + o[1] * 7 + o[2] * 17 + (o[4] ? 1000003 : 0), 0);
    this.mesh.visible = ops.length > 0;
    if (key === this.key) return;
    this.key = key;
    const pos = new Float32Array(ops.length * CUBE_EDGES.length * 6), col = new Float32Array(pos.length), half = OUTLINE_SIZE / 2;
    ops.forEach((o, i) => {
      const c = o[4] ? this.take : this.set;
      CUBE_EDGES.forEach(([a, b], e) => [a, b].forEach((corner, end) => {
        const at = (i * CUBE_EDGES.length + e) * 6 + end * 3;
        pos[at] = o[0] + 0.5 + (corner & 1 ? half : -half); pos[at + 1] = o[1] + 0.5 + (corner & 2 ? half : -half); pos[at + 2] = o[2] + 0.5 + (corner & 4 ? half : -half);
        col[at] = c.r; col[at + 1] = c.g; col[at + 2] = c.b;
      }));
    });
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.BufferGeometry();
    this.mesh.geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.mesh.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }

  /** Command. Takes the outlines out of the scene (leaving the world). */
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
