// Helpers of the mesher tests (shape_merge.mjs, box_cull.mjs): mesh a one-column test region with the real mesher, and read every face of the result as 1/16 block samples.
import {ID} from "../src/game/blocks.js";
import {computeLight, RSY} from "../src/game/light.js";
import {meshColumn, regionIndex, MESH_OPTIONS} from "../src/game/mesher.js";
import {CS, LEGACY_H} from "../src/game/constants.js";

/** Height of the stone floor of the test region (top block). */
export const GROUND = 39;
/** Samples per block along each side of a face. */
const SAMPLES = 16;

/** Command. Sets block `key` at (x, y, z) of a test region. */
export const set = (region, x, y, z, key) => { region[regionIndex(x, y, z)] = ID[key]; };

/**
 * Command (switches MESH_OPTIONS for the call, then restores them). Meshes a region of a stone floor with whatever `place` adds, using the real mesher and light.
 * @param {(region: Uint16Array) => void} place @param {object} options - MESH_OPTIONS overrides
 * @returns {object[]} the geometry of every section layer (pos, uvw, lt, ed, idx)
 */
export function meshOf(place, options) {
  const saved = {...MESH_OPTIONS};
  Object.assign(MESH_OPTIONS, options);
  const region = new Uint16Array(RSY * LEGACY_H);
  for (let y = 0; y <= GROUND; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) region[regionIndex(x, y, z)] = ID.stone;
  place(region);
  const {sky, blk} = computeLight(region, LEGACY_H, null, GROUND + 14);
  const out = [];
  for (const sec of meshColumn(region, sky, blk, {y0: 0, syLo: 0, syHi: 3, floorY: 0})) for (const m of Object.values(sec ?? {})) if (m?.pos) out.push(m);
  Object.assign(MESH_OPTIONS, saved);
  return out;
}

/** Pure function. Triangles of meshes from meshOf. */
export const trisOf = meshes => meshes.reduce((n, m) => n + m.pos.length / 12 * 2, 0);

/**
 * Pure function. Every 1/16 block sample of every quad: key "axis|plane|x,y,z|facing" -> "tile coordinates, light, soft edge band" (the shader's bevel band: within one texel of a soft side).
 * @param {object[]} meshes @returns {Map<string, string>}
 */
export function samplesOf(meshes) {
  const out = new Map();
  for (const m of meshes) for (let k = 0; k < m.pos.length / 12; k++) {
    const P = i => [0, 1, 2].map(a => m.pos[(k * 4 + i) * 3 + a]), T = i => [0, 1, 2].map(a => m.uvw[(k * 4 + i) * 3 + a]);
    const L = i => [0, 1, 2, 3].map(a => m.lt[(k * 4 + i) * 4 + a]), E = i => [0, 1, 2, 3].map(a => m.ed[(k * 4 + i) * 4 + a]);
    const [a, b, c, d] = [0, 1, 2, 3].map(P), flat = [0, 1, 2].find(i => a[i] === b[i] && a[i] === d[i]);
    const iu = [0, 1, 2].find(i => i !== flat && b[i] !== a[i]), iv = [0, 1, 2].find(i => i !== flat && i !== iu), du = b[iu] - a[iu], dv = d[iv] - a[iv];
    const t0 = [m.idx[k * 6], m.idx[k * 6 + 1], m.idx[k * 6 + 2]].map(j => [0, 1, 2].map(x => m.pos[j * 3 + x])); // the first triangle's winding says which way the quad faces
    const e1 = [0, 1, 2].map(x => t0[1][x] - t0[0][x]), e2 = [0, 1, 2].map(x => t0[2][x] - t0[0][x]);
    const normal = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], facing = Math.sign(normal[flat]);
    void c;
    for (let su = 0; su < Math.round(Math.abs(du) * SAMPLES); su++) for (let sv = 0; sv < Math.round(Math.abs(dv) * SAMPLES); sv++) {
      const fu = (su + 0.5) / (Math.abs(du) * SAMPLES), fv = (sv + 0.5) / (Math.abs(dv) * SAMPLES), p = [0, 0, 0];
      p[flat] = a[flat]; p[iu] = a[iu] + du * fu; p[iv] = a[iv] + dv * fv;
      const mix = f => f(0).map((_, ch) => (1 - fu) * (1 - fv) * f(0)[ch] + fu * (1 - fv) * f(1)[ch] + fu * fv * f(2)[ch] + (1 - fu) * fv * f(3)[ch]);
      const band = mix(E).map(v => v * 16 < 1);
      const face = `${flat}|${a[flat]}|${p.map(v => Math.round(v * 1000)).join(",")}|${facing}`, key = out.has(face) ? face + "|again" : face;
      out.set(key, [mix(T).map(v => v.toFixed(3)).join(), mix(L).map(v => v.toFixed(2)).join(), band.join()].join(" "));
    }
  }
  return out;
}
