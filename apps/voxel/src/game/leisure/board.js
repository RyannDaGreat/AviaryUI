/**
 * A small score board that hangs in the air over a table: a sprite with a few lines of text on a dark panel. The text is drawn once per change, so a board
 * costs one draw call and nothing per frame.
 */
import * as THREE from "three";

/** Pixels: the width of the panel, the height of one line of text, the margin round the text, and the font. */
const PANEL_W = 384, LINE_PX = 18, MARGIN_PX = 8, FONT = "bold 14px monospace";
/** Blocks of world per pixel of the panel. */
const BLOCKS_PER_PX = 1 / 256;
/** Panel and text colours. */
const PANEL = "rgba(20, 16, 12, 0.78)", RIM = "#d8b878", INK = "#f6ecd4";

export class Board {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene; this.text = null;
    this.canvas = document.createElement("canvas");
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.magFilter = this.map.minFilter = THREE.NearestFilter; this.map.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: this.map, transparent: true, depthWrite: false, fog: false}));
    this.sprite.center.set(0.5, 0); this.sprite.renderOrder = 5; this.sprite.visible = false;
    scene.add(this.sprite);
  }

  /** Command. Puts the board at a world position (the bottom middle of the panel). */
  place(x, y, z) { this.sprite.position.set(x, y, z); }

  /** Command. Shows these lines (a new canvas only when the text changed); an empty list hides the board. */
  set(lines) {
    const text = lines.join("\n");
    if (text === this.text) return;
    this.text = text;
    this.sprite.visible = lines.length > 0;
    if (!lines.length) return;
    const height = lines.length * LINE_PX + MARGIN_PX * 2, c = this.canvas;
    c.width = PANEL_W; c.height = height;
    const g = c.getContext("2d");
    g.fillStyle = PANEL; g.fillRect(0, 0, PANEL_W, height);
    g.strokeStyle = RIM; g.lineWidth = 2; g.strokeRect(1, 1, PANEL_W - 2, height - 2);
    g.font = FONT; g.textBaseline = "middle"; g.fillStyle = INK;
    lines.forEach((line, i) => g.fillText(line, MARGIN_PX, MARGIN_PX + LINE_PX * (i + 0.5), PANEL_W - MARGIN_PX * 2));
    this.map.dispose(); this.map.needsUpdate = true; // a new size: the texture is uploaded again
    this.sprite.scale.set(PANEL_W * BLOCKS_PER_PX, height * BLOCKS_PER_PX, 1);
  }

  /** Command. Frees the sprite and its texture. */
  dispose() {
    this.scene.remove(this.sprite); this.sprite.material.dispose(); this.map.dispose();
  }
}
