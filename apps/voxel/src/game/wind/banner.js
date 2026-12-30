/**
 * Banners in the wind (plan A11): the cloth picture of a banner (signals/decor.js) billows out from its board, more toward the bottom edge,
 * by the size of the wind field's sway at the banner (wind/index.js windSway: the lean, the gusts rolling over and the slow flutter). It only
 * ever moves outward, away from the board, so the board never shows through and the cloth never cuts into a wall.
 */
import {FRAME_GLSL} from "../shaders/frame.js";
import {WIND_GLSL} from "./index.js";
import {bindFog} from "../shaders/fog.js";

/** Outward billow of the bottom edge in blocks per unit of sway (a gale gust is about 2.5 units: about 0.12 blocks), and how the billow grows down the cloth (power of the share from the top). */
const BILLOW = 0.05, BILLOW_POWER = 1.5;
/** Rows of the banner plane, so the billow bends instead of tilting. */
export const BANNER_ROWS = 6;

/**
 * Command. Makes a banner picture's material billow in the wind. The material must draw a plane whose uv.y is 1 at the top edge (three's
 * PlaneGeometry) and whose +z faces away from the board.
 *
 * @param {THREE.MeshBasicMaterial} mat - with a map (so the shader has uv)
 * @param {Record<string, {value: any}>} shared - the renderer's uniforms (uTime, uWindDir and the wind field's), read live
 */
export function billowInWind(mat, shared) {
  const names = ["uTime", "uWindDir", "uWindStrength", "uGustDrift", "uCamLocal", "uOrigin"];
  for (const n of names) if (!shared[n]) throw new Error(`banner: renderer uniform ${n} is missing (the wind field makes the wind ones, wind/index.js)`);
  mat.onBeforeCompile = shader => {
    bindFog(shader);
    for (const n of names) shader.uniforms[n] = shared[n];
    shader.vertexShader = `${FRAME_GLSL}\nuniform float uTime;\nuniform vec2 uWindDir;\n${WIND_GLSL}\n` + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
  vec3 bannerAt = frameFromView((modelViewMatrix * vec4(position, 1.0)).xyz); // the frame position (shaders/frame.js), not a float32 world position
  transformed.z += pow(1.0 - uv.y, ${BILLOW_POWER.toFixed(2)}) * ${BILLOW.toFixed(3)} * length(windSway(bannerAt).xz);`);
  };
  mat.customProgramCacheKey = () => "banner-billow";
}
