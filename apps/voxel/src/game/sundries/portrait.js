/**
 * Creature pictures for the Field Guide: a creature's own box model drawn once into a small render target on the game's renderer, read back
 * and kept as an image URL. The model is lit by its baked face shading (flat colour material), seen from the front-left and a little above.
 */
import * as THREE from "three";
import {Mob} from "../mobs.js";

/** Picture size in pixels (square), and the camera's field of view (degrees). */
const PORTRAIT_PX = 128, FOV = 30;
/** View direction from the model to the camera (front-left, above), and the share of the picture the model's bounding sphere fills. */
const VIEW_DIR = new THREE.Vector3(-0.55, 0.35, -1).normalize(), FILL = 0.92;

/** URL of each kind's picture, made on first use. */
const cache = new Map();

/**
 * Command. The picture of a creature kind as an image URL (drawn on first call, then cached). Uses the game's renderer for one draw into its
 * own render target and gives the renderer back as it was.
 *
 * @param {THREE.WebGLRenderer} gl - the game's renderer (render.js `gl`)
 * @param {string} kind - a key of mobs.js KINDS
 * @returns {string} PNG data URL, PORTRAIT_PX square
 */
export function creaturePortrait(gl, kind) {
  if (cache.has(kind)) return cache.get(kind);
  const mob = new Mob(kind, 0, 0, 0), model = mob.model.group;
  model.rotation.set(0, Math.PI, 0); // the models face -z; turn the face toward the camera
  const scene = new THREE.Scene(), flat = new THREE.MeshBasicMaterial({vertexColors: true});
  scene.overrideMaterial = flat;
  scene.add(model);
  model.updateMatrixWorld(true);
  const sphere = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
  const camera = new THREE.PerspectiveCamera(FOV, 1, sphere.radius / 50, sphere.radius * 50);
  const distance = sphere.radius / Math.sin(THREE.MathUtils.degToRad(FOV / 2)) / FILL;
  camera.position.copy(sphere.center).addScaledVector(VIEW_DIR, distance);
  camera.lookAt(sphere.center);
  const target = new THREE.WebGLRenderTarget(PORTRAIT_PX, PORTRAIT_PX, {colorSpace: THREE.SRGBColorSpace});
  const before = {target: gl.getRenderTarget(), clear: gl.getClearColor(new THREE.Color()), alpha: gl.getClearAlpha()};
  gl.setRenderTarget(target); gl.setClearColor(0x000000, 0); gl.clear();
  gl.render(scene, camera);
  const pixels = new Uint8Array(PORTRAIT_PX * PORTRAIT_PX * 4);
  gl.readRenderTargetPixels(target, 0, 0, PORTRAIT_PX, PORTRAIT_PX, pixels);
  gl.setRenderTarget(before.target); gl.setClearColor(before.clear, before.alpha);
  target.dispose(); flat.dispose(); model.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); mob.model.release?.();
  mob.model.lit.dispose(); mob.model.bright.dispose();
  const url = pixelsToUrl(pixels, PORTRAIT_PX);
  cache.set(kind, url);
  return url;
}

/**
 * Command. RGBA pixels read from WebGL (bottom row first) as a PNG data URL (top row first). Uses a throwaway canvas.
 * @param {Uint8Array} pixels - size * size * 4
 * @param {number} size
 * @returns {string}
 */
function pixelsToUrl(pixels, size) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d"), img = ctx.createImageData(size, size), row = size * 4;
  for (let y = 0; y < size; y++) img.data.set(pixels.subarray((size - 1 - y) * row, (size - y) * row), y * row);
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}
