/**
 * Draws the wall marks of marks.js: small hand-made strokes (tally marks, arrows) on a wall face. One plane per mark with a shared texture per
 * glyph and colour, drawn over the wall with a depth offset, so no block tile layer is used. Main thread only (it builds three.js objects
 * and canvases); nothing runs per frame: the planes stand still until the player is far from their exit.
 */
import * as THREE from "three";
import {FACING} from "./marks.js";

/** Size of a mark (blocks), the gap it floats off the wall (blocks, against z-fighting), and its opacity (faint on purpose). */
const MARK_SIZE = 0.85, OFFSET = 0.012, OPACITY = 0.6;
/** Pixels of a glyph texture, and the width of a stroke in them. */
const TEXTURE = 64, STROKE = 4;
/** Depth offset that pulls the plane in front of the wall it lies on. */
const DEPTH_PULL = -2;

/**
 * Pure function of its arguments (draws to the given canvas context). A glyph's strokes, slightly wobbly so no two marks of a kind match.
 * `glyph`: "tally" is four upright strokes and one across; "arrow" is a shaft with a head pointing right.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} glyph
 * @param {() => number} r - a source of numbers in [0, 1)
 */
function strokes(ctx, glyph, r) {
  const wob = a => a + (r() - 0.5) * 3;
  const line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(wob(x0), wob(y0)); ctx.lineTo(wob(x1), wob(y1)); ctx.stroke(); };
  if (glyph === "tally") {
    for (let i = 0; i < 4; i++) line(14 + i * 9, 14, 15 + i * 9, 50);
    line(8, 44, 56, 18);
  } else if (glyph === "arrow") {
    line(8, 32, 54, 32); line(54, 32, 40, 20); line(54, 32, 40, 44);
  } else throw new Error(`chalk: no glyph "${glyph}"`);
}

/** Query (allocates). A texture of one glyph in one colour: strokes on a transparent ground. */
function glyphTexture(glyph, colour, seed) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TEXTURE;
  const ctx = canvas.getContext("2d");
  ctx.strokeStyle = colour; ctx.lineWidth = STROKE; ctx.lineCap = "round";
  let s = seed >>> 0;
  strokes(ctx, glyph, () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter;
  return t;
}

export class ChalkMarks {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group(); scene.add(this.group);
    this.geometry = new THREE.PlaneGeometry(MARK_SIZE, MARK_SIZE);
    this.materials = new Map(); // "glyph|colour|variant" -> material
    this.byKey = new Map();     // an exit spot's id -> its meshes
  }

  /** Query (memoized). The material of a glyph in a colour; three variants of each so the marks of one place differ. */
  material(glyph, colour, variant) {
    const k = `${glyph}|${colour}|${variant}`;
    if (!this.materials.has(k)) this.materials.set(k, new THREE.MeshBasicMaterial({map: glyphTexture(glyph, colour, variant * 7919 + glyph.length), transparent: true, opacity: OPACITY, depthWrite: false, polygonOffset: true, polygonOffsetFactor: DEPTH_PULL, polygonOffsetUnits: DEPTH_PULL}));
    return this.materials.get(k);
  }

  /** Query. Whether the marks of a spot are drawn. */
  has(id) { return this.byKey.has(id); }

  /**
   * Command. Draws the marks of one exit spot (replacing any it had).
   *
   * @param {string} id - the spot's id
   * @param {{x: number, y: number, z: number, facing: number, glyph: string, side: number}[]} marks - from marks.js `planMarks`
   * @param {string} colour - a CSS colour: the level's chalk
   */
  set(id, marks, colour) {
    this.clear(id);
    const meshes = marks.map((m, i) => {
      const [nx, nz] = FACING[m.facing], mesh = new THREE.Mesh(this.geometry, this.material(m.glyph, colour, i % 3));
      mesh.position.set(m.x + 0.5 + nx * (0.5 + OFFSET), m.y + 0.5, m.z + 0.5 + nz * (0.5 + OFFSET));
      mesh.rotation.y = Math.atan2(nx, nz); // a plane faces +z; turn it to face out of the wall
      mesh.scale.x = m.glyph === "arrow" ? -m.side : 1; // the texture's right is world (nz, -nx), the opposite of the tangent (-nz, nx) that `side` is measured on, so an arrow toward +tangent is mirrored
      mesh.renderOrder = 2;
      this.group.add(mesh);
      return mesh;
    });
    this.byKey.set(id, meshes);
  }

  /** Command. Removes the marks of a spot. */
  clear(id) {
    for (const m of this.byKey.get(id) ?? []) this.group.remove(m);
    this.byKey.delete(id);
  }

  /** Command. Frees everything. */
  dispose() {
    this.scene.remove(this.group);
    this.geometry.dispose();
    for (const m of this.materials.values()) { m.map.dispose(); m.dispose(); }
    this.materials.clear(); this.byKey.clear();
  }
}
