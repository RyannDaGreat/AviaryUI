// Layer geometry in project pixel space: origin at the frame's top-left, +x right, +y down. A layer of source size
// (sw, sh) is first fitted inside the frame (fit = min(W/sw, H/sh)); its anchor (anchorX, anchorY), in fitted-layer pixels
// from the layer centre, lands at (W/2 + x, H/2 + y); scale and rotation (degrees, clockwise on screen) act about it.
import {valueAt} from "./anim.js";

/**
 * Pure function. The source size of a clip's layer: the media's pixel size for video and image, else the project size.
 *
 * @param {{width: number, height: number}} project
 * @param {object} clip
 * @param {object|null} media
 * @returns {[number, number]}
 *
 * @example sourceSize({width: 1920, height: 1080}, {kind: "media"}, {kind: "image", width: 800, height: 800}) // [800, 800]
 * @example sourceSize({width: 1920, height: 1080}, {kind: "title"}, null) // [1920, 1080]
 */
export function sourceSize(project, clip, media) {
  if (clip.kind === "media" && media && (media.kind === "video" || media.kind === "image") && media.width && media.height) return [media.width, media.height];
  return [project.width, project.height];
}

/**
 * Pure function. The resolved transform of a layer at local time t: centre, fitted size, scale, rotation (radians), anchor.
 *
 * @param {object} project
 * @param {object} clip
 * @param {object|null} media
 * @param {number} t - Seconds from the clip's start
 * @returns {{cx: number, cy: number, width: number, height: number, scale: number, angle: number, anchorX: number, anchorY: number}}
 *
 * @example layerTransform({width: 1920, height: 1080}, {kind: "title", transform: {x: 100, y: 0, scale: 0.5, rotation: 0, anchorX: 0, anchorY: 0}}, null, 0).cx // 1060
 */
export function layerTransform(project, clip, media, t) {
  const [sw, sh] = sourceSize(project, clip, media);
  const fit = Math.min(project.width / sw, project.height / sh);
  const transform = clip.transform;
  return {
    cx: project.width / 2 + valueAt(transform.x, t), cy: project.height / 2 + valueAt(transform.y, t),
    width: sw * fit, height: sh * fit, scale: valueAt(transform.scale, t), angle: valueAt(transform.rotation, t) * Math.PI / 180,
    anchorX: valueAt(transform.anchorX, t), anchorY: valueAt(transform.anchorY, t),
  };
}

/**
 * Pure function. Maps a point of the layer (u, v in 0..1, v down) to project pixels.
 *
 * @param {ReturnType<typeof layerTransform>} layer
 * @param {number} u
 * @param {number} v
 * @returns {[number, number]}
 *
 * @example layerPoint({cx: 960, cy: 540, width: 1920, height: 1080, scale: 1, angle: 0, anchorX: 0, anchorY: 0}, 0, 0) // [0, 0]
 */
export function layerPoint(layer, u, v) {
  const lx = ((u - 0.5) * layer.width - layer.anchorX) * layer.scale;
  const ly = ((v - 0.5) * layer.height - layer.anchorY) * layer.scale;
  const cos = Math.cos(layer.angle), sin = Math.sin(layer.angle);
  return [layer.cx + lx * cos - ly * sin, layer.cy + lx * sin + ly * cos];
}

/**
 * Pure function. The inverse of layerPoint: project pixels to layer (u, v).
 *
 * @param {ReturnType<typeof layerTransform>} layer
 * @param {number} x
 * @param {number} y
 * @returns {[number, number]}
 *
 * @example layerUV({cx: 960, cy: 540, width: 1920, height: 1080, scale: 1, angle: 0, anchorX: 0, anchorY: 0}, 960, 540) // [0.5, 0.5]
 */
export function layerUV(layer, x, y) {
  const dx = x - layer.cx, dy = y - layer.cy;
  const cos = Math.cos(-layer.angle), sin = Math.sin(-layer.angle);
  const lx = (dx * cos - dy * sin) / layer.scale + layer.anchorX, ly = (dx * sin + dy * cos) / layer.scale + layer.anchorY;
  return [lx / layer.width + 0.5, ly / layer.height + 0.5];
}

/**
 * Pure function. The four corners of a layer at local time t (top-left, top-right, bottom-right, bottom-left).
 *
 * @param {object} project
 * @param {object} clip
 * @param {object|null} media
 * @param {number} t
 * @returns {Array<[number, number]>}
 *
 * @example layerCorners({width: 1920, height: 1080}, {kind: "solid", transform: {x: 0, y: 0, scale: 0.5, rotation: 0, anchorX: 0, anchorY: 0}}, null, 0)[0] // [480, 270]
 */
export function layerCorners(project, clip, media, t) {
  const layer = layerTransform(project, clip, media, t);
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => layerPoint(layer, u, v));
}
