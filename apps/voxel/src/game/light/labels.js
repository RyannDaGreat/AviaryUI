/**
 * Bend labels for the placement ghost: a small pixel-font number floating at each bend and end of the previewed beam, in lumens.
 * Sprites are pooled (one per label in use) and textures are shared by text.
 */
import * as THREE from "three";
import {fmtLm} from "./parts.js";

/** Label canvas size in pixels and the world size of the sprite in blocks. */
const CANVAS_W = 64, CANVAS_H = 28, SPRITE_W = 0.8, SPRITE_H = SPRITE_W * CANVAS_H / CANVAS_W;
const FONT = "bold 22px monospace";
/** Lift above the bend so the number does not sit inside the beam. */
const LABEL_LIFT = 0.45;

export class BendLabels {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    this.textures = new Map();
  }

  /** Command. A shared texture for a text. */
  textureFor(text) {
    let tex = this.textures.get(text);
    if (tex) return tex;
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_W; canvas.height = CANVAS_H;
    const g = canvas.getContext("2d");
    g.fillStyle = "rgba(10, 14, 20, 0.78)"; g.fillRect(0, 0, CANVAS_W, CANVAS_H);
    g.strokeStyle = "#7fe8ee"; g.lineWidth = 2; g.strokeRect(1, 1, CANVAS_W - 2, CANVAS_H - 2);
    g.font = FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#e8fbff";
    g.fillText(text, CANVAS_W / 2, CANVAS_H / 2 + 1);
    tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.set(text, tex);
    return tex;
  }

  /**
   * Command. Shows one label per bend (and hides spare sprites).
   * @param {Array<{x: number, y: number, z: number, mlm: number}>} bends
   */
  show(bends) {
    while (this.pool.length < bends.length) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({depthTest: false, transparent: true, fog: false}));
      sprite.renderOrder = 6; sprite.scale.set(SPRITE_W, SPRITE_H, 1);
      this.scene.add(sprite); this.pool.push(sprite);
    }
    this.pool.forEach((sprite, i) => {
      const b = bends[i];
      sprite.visible = !!b;
      if (!b) return;
      sprite.position.set(b.x, b.y + LABEL_LIFT, b.z);
      sprite.material.map = this.textureFor(`${fmtLm(b.mlm)} lm`);
      sprite.material.needsUpdate = true;
    });
  }

  dispose() {
    for (const s of this.pool) { this.scene.remove(s); s.material.dispose(); }
    for (const t of this.textures.values()) t.dispose();
  }
}
