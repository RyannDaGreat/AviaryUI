/**
 * One brush stroke: stamps dabs along the path (with X/Y/Z mirror copies), refines topology under the brush when
 * dynamic topology is on, drags vertices for grab and snake hook, and produces one undo entry at the end.
 */
import {StrokeRecord} from "./history.js";
import {applyDab, brushById, falloff} from "./brushes.js";
import {refine} from "./dyntopo.js";

/**
 * Pure function. Every mirror sign triple for the enabled symmetry axes (the identity first).
 *
 * @param {{x: boolean, y: boolean, z: boolean}} symmetry
 * @returns {number[][]}
 *
 * @example mirrors({x: true, y: false, z: false}) // [[1, 1, 1], [-1, 1, 1]]
 * @example mirrors({x: true, y: true, z: false}).length // 4
 */
export function mirrors(symmetry) {
  let out = [[1, 1, 1]];
  ["x", "y", "z"].forEach((axis, k) => {
    if (symmetry[axis]) out = out.flatMap(m => [m, m.map((s, j) => (j === k ? -s : s))]);
  });
  return out;
}

/** Pure function. Component-wise product. @example mul([1, 2, 3], [-1, 1, 1]) // [-1, 2, 3] */
const mul = (a, m) => [a[0] * m[0], a[1] * m[1], a[2] * m[2]];

export class Stroke {
  /**
   * Command. Begin a stroke on the editor's mesh.
   * @param {object} o
   * @param {import('./sculpt-mesh.js').SculptMesh} o.mesh
   * @param {ReturnType<import('./history.js').makeScratch>} o.scratch
   * @param {string} o.brush - Brush id
   * @param {{strength: number, falloff: string, dyntopo: boolean, detail: number, color: number[], symmetry: object}} o.settings
   * @param {boolean} o.invert
   */
  constructor({mesh, scratch, brush, settings, invert}) {
    this.mesh = mesh;
    this.brush = brushById(brush);
    this.settings = settings;
    this.invert = invert;
    this.curve = falloff(settings.falloff);
    this.mirrors = mirrors(settings.symmetry);
    this.record = new StrokeRecord(mesh, scratch);
    this.verts = [];
    this.tris = [];
    this.grabSets = null;
  }

  /** Query. Does this stroke refine topology? */
  get refining() { return this.settings.dyntopo && this.brush.topology; }

  /**
   * Command. Refine the mesh around c (dynamic topology), then fill this.verts with the vertices in the sphere.
   * @param {number[]} c - Centre; @param {number} radius
   */
  gather(c, radius) {
    const mesh = this.mesh, center = {x: c[0], y: c[1], z: c[2]};
    if (this.refining) {
      mesh.querySphere(center, radius, this.verts, this.tris);
      const added = [];
      refine(mesh, this.tris, center, radius, radius * this.settings.detail, this.record, added);
      if (added.length) mesh.updateNormals(added);
    }
    mesh.querySphere(center, radius, this.verts);
  }

  /**
   * Command. One dab at a surface point (dab-kind brushes), with its mirror copies.
   * @param {object} d
   * @param {number[]} d.point - Mesh-space hit point
   * @param {number} d.radius - World radius
   * @param {number} d.strength - Strength after pressure
   * @param {number[]} d.tangent - Unit stroke direction
   */
  dab({point, radius, strength, tangent}) {
    for (const m of this.mirrors) {
      const c = mul(point, m);
      this.gather(c, radius);
      const moved = applyDab({mesh: this.mesh, record: this.record, brush: this.brush.id, verts: this.verts, center: c, radius, strength,
        curve: this.curve, invert: this.invert, tangent: mul(tangent, m), color: this.settings.color});
      if (moved.length) this.mesh.updateNormals(moved);
    }
    this.afterStep();
  }

  /**
   * Command. Capture the vertices a grab stroke will drag (with their falloff weights).
   * @param {number[]} point - Mesh-space hit point; @param {number} radius
   */
  grabStart(point, radius) {
    const mesh = this.mesh, P = mesh.pos;
    this.grabSets = this.mirrors.map(m => {
      const c = mul(point, m);
      mesh.querySphere({x: c[0], y: c[1], z: c[2]}, radius, this.verts);
      const verts = Uint32Array.from(this.verts), weights = new Float32Array(verts.length);
      verts.forEach((v, i) => {
        this.record.touchVert(v);
        weights[i] = this.curve(Math.min(1, Math.hypot(P[v * 3] - c[0], P[v * 3 + 1] - c[1], P[v * 3 + 2] - c[2]) / radius)) * (1 - mesh.mask[v]);
      });
      return {m, verts, weights};
    });
  }

  /**
   * Command. Move the grabbed vertices by `delta` (mesh space) from where they were when the stroke began.
   * @param {number[]} delta
   */
  grabMove(delta) {
    const mesh = this.mesh, P = mesh.pos, S = this.record.scratch.pos, gain = this.settings.strength;
    for (const {m, verts, weights} of this.grabSets) {
      const d = mul(delta, m);
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i], w = weights[i] * gain;
        P[v * 3] = S[v * 3] + d[0] * w; P[v * 3 + 1] = S[v * 3 + 1] + d[1] * w; P[v * 3 + 2] = S[v * 3 + 2] + d[2] * w;
        mesh.markVert(v);
      }
      mesh.updateNormals(verts);
    }
    this.afterStep();
  }

  /**
   * Command. Snake hook: pull the vertices around `from` along to `to` (refining first so the pulled strand stays
   * smooth).
   * @param {number[]} from - Previous brush centre (mesh space); @param {number[]} to - New centre
   * @param {number} radius; @param {number} strength
   */
  snake(from, to, radius, strength) {
    const mesh = this.mesh, P = mesh.pos;
    for (const m of this.mirrors) {
      const c = mul(from, m), d = mul([to[0] - from[0], to[1] - from[1], to[2] - from[2]], m);
      this.gather(c, radius);
      const moved = [];
      for (const v of this.verts) {
        const w = this.curve(Math.min(1, Math.hypot(P[v * 3] - c[0], P[v * 3 + 1] - c[1], P[v * 3 + 2] - c[2]) / radius)) * strength * (1 - mesh.mask[v]);
        if (w <= 0) continue;
        this.record.touchVert(v);
        P[v * 3] += d[0] * w; P[v * 3 + 1] += d[1] * w; P[v * 3 + 2] += d[2] * w;
        mesh.markVert(v); moved.push(v);
      }
      if (moved.length) mesh.updateNormals(moved);
    }
    this.afterStep();
  }

  /** Command. Keep the BVH usable between dabs. */
  afterStep() {
    const mesh = this.mesh;
    mesh.refit();
    if (mesh.needsRebuild()) mesh.rebuildBVH();
    mesh.touch(this.record.topologyChanged);
  }

  /**
   * Command. Finish: rebuild the BVH if topology changed and return the undo entry (or null if nothing changed).
   * @returns {object|null}
   */
  end() {
    const mesh = this.mesh;
    if (this.record.topologyChanged) mesh.rebuildBVH();
    else mesh.bvh.refit();  // a whole refit tightens every box moved during the stroke
    mesh.touch(this.record.topologyChanged);
    return this.record.finish();
  }
}
