// Text labels as canvas-texture sprites of constant pixel size. Sprites (unlike CSS labels) end up in PNG export.
import * as THREE from "three";

/** Canvas padding around the glyphs, in CSS px, so antialiased edges are not cut by the texture border. */
const PAD_PX = 2;

/**
 * Command (allocates a canvas texture and a sprite). A text sprite; size it each frame with sizeLabel.
 *
 * @param {string} text
 * @param {{font: string, sizePx: number, color: string, weight?: number, pixelRatio: number}} style
 * @returns {THREE.Sprite} with userData {widthPx, heightPx}
 */
export function createLabel(text, style) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({sizeAttenuation: false, depthTest: false, depthWrite: false, toneMapped: false, transparent: true}));
  sprite.renderOrder = 10; // labels draw over everything, like Desmos
  setLabel(sprite, text, style);
  return sprite;
}

/**
 * Command (redraws the sprite's texture). Changes text and/or style of a label.
 *
 * @param {THREE.Sprite} sprite
 * @param {string} text
 * @param {{font: string, sizePx: number, color: string, weight?: number, pixelRatio: number}} style
 */
export function setLabel(sprite, text, {font, sizePx, color, weight = 500, pixelRatio}) {
  const key = [text, font, sizePx, color, weight, pixelRatio].join("|");
  if (sprite.userData.key === key) return;
  const fontCss = `${weight} ${sizePx * pixelRatio}px ${font}`;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = fontCss;
  const widthPx = Math.ceil(ctx.measureText(text).width / pixelRatio) + 2 * PAD_PX;
  const heightPx = Math.ceil(sizePx * 1.3) + 2 * PAD_PX; // 1.3 line height fits descenders
  canvas.width = widthPx * pixelRatio;
  canvas.height = heightPx * pixelRatio;
  ctx.font = fontCss;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  sprite.material.map?.dispose();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearFilter; // no mipmaps: the label is always drawn at its native pixel size
  sprite.material.map = map;
  sprite.material.needsUpdate = true;
  Object.assign(sprite.userData, {key, widthPx, heightPx});
}

/**
 * Command (sets sprite.scale and center). Makes the label exactly its native pixel size on screen for the
 * given camera, anchored at `center` (0..1 within the label; [0.5, 0.5] = centred, [1, 0.5] = right-aligned).
 * Uses sizeAttenuation=false, where the sprite's screen height is scale.y * P[1][1] * viewportHeight / 2.
 *
 * @param {THREE.Sprite} sprite
 * @param {THREE.Camera} camera
 * @param {number} viewportHeightPx - CSS px
 * @param {number[]} center - [cx, cy]
 */
export function sizeLabel(sprite, camera, viewportHeightPx, center = [0.5, 0.5]) {
  const perPx = 2 / (viewportHeightPx * camera.projectionMatrix.elements[5]);
  sprite.scale.set(sprite.userData.widthPx * perPx, sprite.userData.heightPx * perPx, 1);
  sprite.center.set(center[0], center[1]);
}

/**
 * Command (frees GPU resources of a label).
 *
 * @param {THREE.Sprite} sprite
 */
export function disposeLabel(sprite) {
  sprite.material.map?.dispose();
  sprite.material.dispose();
}
