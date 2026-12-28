/**
 * Name tags over the gnomes near you ("Pell the scribe"): a few pooled sprites, one texture per text. Only the gnomes the runtime hands over
 * (the nearest few, chosen once a second) are followed each frame.
 */
import * as THREE from "three";

/** Tag canvas: pixels per text pixel row, padding, and the world height of a tag in blocks. */
const FONT_PX = 22, PAD_X = 10, PAD_Y = 6, TAG_HEIGHT = 0.3;
const FONT = `${FONT_PX}px "Jersey 10", "Micro 5", monospace`;
/** Tags drawn at most at once (the sprites are pooled); the runtime hands over no more than this many. */
export const TAG_POOL = 6;
/** Lift of a tag above the top of the gnome (blocks): the hat tip reaches about 0.7 above the body box. */
const LIFT = 0.75;

export class Tags {
  /** @param {THREE.Scene} scene */
  constructor(scene) {
    this.scene = scene;
    this.pool = [];
    this.textures = new Map();
  }

  /** Command (allocates once per text). The texture and the aspect ratio (width / height) of a tag text. */
  textureFor(text) {
    let hit = this.textures.get(text);
    if (hit) return hit;
    const probe = document.createElement("canvas").getContext("2d");
    probe.font = FONT;
    const width = Math.ceil(probe.measureText(text).width) + PAD_X * 2, height = FONT_PX + PAD_Y * 2;
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const g = canvas.getContext("2d");
    g.fillStyle = "rgba(24, 18, 12, 0.72)"; g.fillRect(0, 0, width, height);
    g.strokeStyle = "#d8b878"; g.lineWidth = 2; g.strokeRect(1, 1, width - 2, height - 2);
    g.font = FONT; g.textBaseline = "middle"; g.fillStyle = "#f6ecd4";
    g.fillText(text, PAD_X, height / 2 + 1, width - PAD_X * 2); // maxWidth squeezes the text if the font that draws it is wider than the one that measured it (a web font that loads late)
    const map = new THREE.CanvasTexture(canvas);
    map.magFilter = map.minFilter = THREE.NearestFilter; map.colorSpace = THREE.SRGBColorSpace;
    hit = {map, aspect: width / height};
    this.textures.set(text, hit);
    return hit;
  }

  /**
   * Command. Shows one tag over each of the given gnomes (and hides the spare sprites).
   * @param {Array<{body: {x: number, y: number, z: number, h: number}, job: {tag: string}}>} gnomes - at most TAG_POOL
   */
  show(gnomes) {
    while (this.pool.length < gnomes.length) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({depthWrite: false, transparent: true, fog: false}));
      sprite.renderOrder = 5;
      this.scene.add(sprite); this.pool.push(sprite);
    }
    this.pool.forEach((sprite, i) => {
      const m = gnomes[i];
      sprite.visible = !!m;
      if (!m) return;
      const {map, aspect} = this.textureFor(m.job.tag);
      if (sprite.material.map !== map) { sprite.material.map = map; sprite.material.needsUpdate = true; }
      sprite.scale.set(TAG_HEIGHT * aspect, TAG_HEIGHT, 1);
      sprite.position.set(m.body.x, m.body.y + m.body.h + LIFT, m.body.z);
    });
  }

  /** Command. Frees the sprites and textures (a world is leaving). */
  dispose() {
    for (const s of this.pool) { this.scene.remove(s); s.material.dispose(); }
    for (const t of this.textures.values()) t.map.dispose();
    this.pool = []; this.textures.clear();
  }
}
