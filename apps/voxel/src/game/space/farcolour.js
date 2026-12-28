/**
 * The colours of a body's cube faces as the land really looks from above: the same far land colours the world's own far terrain is drawn in (lod/sample.js: the
 * average colour of each block's tiles, the plants, the trees as expected cover, snow, sea and ice), not one fixed colour per block. A cube world answers with
 * its own `lodPoint` (space/terrain.js) under a chart centred on each face; the home world with the far land sampler round the launch anchor.
 * Runs in the belt texture worker (sampler.worker.js) and in node tests: no three.js.
 */
import {createSampler} from "../lod/sample.js";
import {toSrgbByte, srgbByteToLinear} from "../lod/mesh.js";
import {makeChart} from "./cube.js";

/** Linear colour of lava (the Ember Cube's sea: the far land's palette has none, its sampler draws every sea as water). */
const LAVA = [1, 0.15, 0.013];
/** Linear light of every sRGB byte. */
const SRGB_TO_LINEAR = Float32Array.from({length: 256}, (_, b) => srgbByteToLinear(b));
/** Samples per side of the lattice averaged over one texel of a cube world (a cube world's sample costs 4 microseconds). The home world takes one: its sample costs 100 to 200. */
export const CUBE_LATTICE = 2;

/**
 * Pure function. The colour of a texel: the mean, in linear light, of a lattice of samples across it, as sRGB bytes.
 *
 * @param {(u: number, v: number) => number[]} linearAt - linear [r, g, b] of a face point (blocks)
 * @param {number} u0 @param {number} v0 - the texel's corner (blocks)
 * @param {number} size - the texel's width (blocks)
 * @param {number} k - samples per side (1: the middle only)
 * @returns {number[]} [r, g, b] bytes
 * @example texelColour((u, v) => [u < 1 ? 1 : 0, 0, 0], 0, 0, 2, 2) // [188, 0, 0] (half the lattice is red: half of the light is a brighter byte than half of 255)
 * @example texelColour(() => [0.2159, 0.2159, 0.2159], 0, 0, 16, 1) // [128, 128, 128]
 */
export function texelColour(linearAt, u0, v0, size, k) {
  const sum = [0, 0, 0];
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const c = linearAt(u0 + (i + 0.5) * size / k, v0 + (j + 0.5) * size / k); for (let m = 0; m < 3; m++) sum[m] += c[m]; }
  return sum.map(v => toSrgbByte(v / (k * k)));
}

/**
 * Query (sets `terrain.chart`). A cube world's face point as a linear far-land colour, from its generator under a chart centred on the face.
 *
 * @param {object} terrain - the cube world's generator (space/terrain.js: `lodPoint`, `heightAt`, `chart`)
 * @param {object} W - the world row (N, faces)
 * @param {object} palette - lod/palette.js
 * @returns {(face: number, u: number, v: number) => number[]} linear [r, g, b]; the face point in blocks from the face's corner
 */
export function cubeLinearAt(terrain, W, palette) {
  const charts = [0, 1, 2, 3, 4, 5].map(f => makeChart(W.N, f)), half = W.N / 2, lava = W.faces.some(f => f.sea === "lava_8");
  return (face, u, v) => {
    terrain.chart = charts[face];
    const x = Math.floor(u - half), z = Math.floor(v - half), p = terrain.lodPoint(x, z, palette);
    return p.water && lava && terrain.heightAt(charts[face], x, z).row.sea === "lava_8" ? LAVA : p.rgb;
  };
}

/**
 * Near-pure function (the sampler keeps caches). The home world's face point as a linear far-land colour: the land of the endless home world round the face's middle.
 *
 * @param {object} terrain - the home generator
 * @param {object} palette - lod/palette.js
 * @param {number[]} anchor - launch anchor [x, z]
 * @param {(face: number) => number[]} offsetOf - face middle offset [x, z] (belt.js homeFaceOffset)
 * @param {number} N - the home cube's face size
 * @returns {(face: number, u: number, v: number) => number[]} linear [r, g, b] (a shared array: copy what you keep)
 */
export function homeLinearAt(terrain, palette, anchor, offsetOf, N) {
  const sampler = createSampler(terrain, palette);
  return (face, u, v) => { const [ox, oz] = offsetOf(face); return sampler.point(Math.floor(anchor[0] + ox + u - N / 2), Math.floor(anchor[1] + oz + v - N / 2)).rgb; };
}

/**
 * Pure function (fills `data`). Smooths a face's texels with a 1-2-1 kernel along each axis, in linear light (the texel at the border repeats itself). The home cube's
 * texels are 256 blocks wide and come from one sample each: a flower, a drift of snow or a pond in a sample would be a bright dot, where the land it stands for is an
 * average of them; the kernel brings a texel to the average of its neighbourhood.
 *
 * @param {Uint8Array} data - RGBA bytes, n x n texels, row after row (alpha is left as it is)
 * @param {number} n - texels per side
 * @returns {Uint8Array} data
 * @example // a white texel in the middle of a black 3 x 3 face falls to a quarter of its light in linear light: the middle byte goes 255 to 137, a texel beside it 0 -> 99, a corner texel 0 -> 71 (tests/space_farcolour.mjs)
 * @example blurFace(Uint8Array.from([90, 90, 90, 255]), 1)[0] // 90 (a single texel stays as it is)
 */
export function blurFace(data, n) {
  const lin = new Float32Array(n * n * 3), tmp = new Float32Array(n * n * 3);
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) lin[i * 3 + c] = SRGB_TO_LINEAR[data[i * 4 + c]];
  const pass = (from, to, step, along) => { // `step` floats to the next texel along an axis, `along` texels on that axis
    for (let i = 0; i < n * n; i++) {
      const pos = along === 1 ? i % n : Math.floor(i / n);
      for (let c = 0; c < 3; c++) {
        const mid = from[i * 3 + c], lo = pos > 0 ? from[(i - step) * 3 + c] : mid, hi = pos < n - 1 ? from[(i + step) * 3 + c] : mid;
        to[i * 3 + c] = (lo + 2 * mid + hi) / 4;
      }
    }
  };
  pass(lin, tmp, 1, 1); pass(tmp, lin, n, n);
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = toSrgbByte(lin[i * 3 + c]);
  return data;
}
