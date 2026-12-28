// Layer geometry on the GPU side. The conventions and the transform itself live in model/geometry.js (the single source
// of truth, shared with the viewer's gizmo); this file only turns a resolved layer into a shader matrix.

import {layerUV} from "../../model/geometry.js";

/**
 * Pure function. A resolved layer (model/geometry.js layerTransform shape) that sits untransformed in the frame centre.
 *
 * @param {number} frameWidth - Project width
 * @param {number} frameHeight - Project height
 * @param {number} [width] - Fitted layer width (default: the frame)
 * @param {number} [height] - Fitted layer height (default: the frame)
 * @returns {{cx: number, cy: number, width: number, height: number, scale: number, angle: number, anchorX: number, anchorY: number}}
 *
 * @example centredLayer(1920, 1080).cx // 960
 * @example centredLayer(1920, 1080, 1080, 1080).width // 1080
 */
export const centredLayer = (frameWidth, frameHeight, width = frameWidth, height = frameHeight) =>
  ({cx: frameWidth / 2, cy: frameHeight / 2, width, height, scale: 1, angle: 0, anchorX: 0, anchorY: 0});

/**
 * Pure function (writes only into `out`). The affine map from an output fragment (gl_FragCoord: output pixels, y up)
 * to a layer's texture coordinates, as a column-major mat3 for GLSL: uv = M · (fx, fy, 1).
 *
 * @param {Float32Array} out - 9 floats, overwritten and returned
 * @param {object} layer - Resolved layer (model/geometry.js layerTransform, or centredLayer); its scale must be non-zero
 * @param {number} frameWidth - Project width (project pixels)
 * @param {number} outWidth - Output width (pixels)
 * @param {number} outHeight - Output height (pixels)
 * @param {boolean} topDown - Texture row 0 is the image's top (uploaded images, video, canvases); false for render targets
 * @returns {Float32Array} out
 *
 * @example
 * // a full-frame layer of a 1920x1080 project drawn at 960x540 into a render target: one output pixel = 1/960 of u
 * uvMatrix(new Float32Array(9), centredLayer(1920, 1080), 1920, 960, 540, false)
 * // ≈ [0.0010417, 0, 0, 0, 0.0018519, 0, 0, 0, 1]
 */
export function uvMatrix(out, layer, frameWidth, outWidth, outHeight, topDown) {
  const k = outWidth / frameWidth;
  const at = (fx, fy) => {
    const [u, v] = layerUV(layer, fx / k, (outHeight - fy) / k);
    return [u, topDown ? v : 1 - v];
  };
  const [u0, v0] = at(0, 0), [u1, v1] = at(1, 0), [u2, v2] = at(0, 1);
  out[0] = u1 - u0; out[1] = v1 - v0; out[2] = 0;
  out[3] = u2 - u0; out[4] = v2 - v0; out[5] = 0;
  out[6] = u0; out[7] = v0; out[8] = 1;
  return out;
}
