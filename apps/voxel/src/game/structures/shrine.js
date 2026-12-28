/**
 * Sky-island shrines: a small round platform on a floating island with a ring of pillars (some broken), an altar with a lumen
 * light on top, and a loot crate. The island's centre and top height come from the generator's island function, so every column agrees.
 */
import {ID} from "../blocks.js";
import {hash3, rand01} from "../noise.js";
import {randInt} from "./kit.js";

/** Platform radius, pillar ring radius, pillar count. */
const PLATFORM_R = 5.4, PILLAR_R = 4, PILLARS = 8;
/** Pillar heights range; the sky above the platform is cleared this high. */
const PILLAR_MIN = 2, PILLAR_MAX = 5, CLEAR_HEIGHT = 8;
const SALT = 7600;
/** Island kinds to platform material. */
const MATERIAL = {meadow: "chalk_brick", frost: "snow_brick", bloom: "polished"};

/**
 * Query. Plans a shrine on an island.
 *
 * @param {object} gen
 * @param {{cx: number, cz: number, kind: string, id: number}} isl - island record from gen.islandAt(...).isl
 * @param {number} top - y of the island's top block at its centre
 * @returns {{rect: number[], parts: object[], kind: string}}
 */
export function planShrine(gen, isl, top) {
  const x0 = Math.round(isl.cx), z0 = Math.round(isl.cz), reach = Math.ceil(PLATFORM_R) + 1;
  const rect = [x0 - reach, z0 - reach, x0 + reach, z0 + reach];
  const mat = MATERIAL[isl.kind] ?? "stone_brick";
  const h = (x, y, z, s) => rand01(hash3(gen.seed + SALT + s, x, y, z));
  const pillars = Array.from({length: PILLARS}, (_, i) => {
    const a = i * Math.PI * 2 / PILLARS, x = Math.round(x0 + Math.cos(a) * PILLAR_R), z = Math.round(z0 + Math.sin(a) * PILLAR_R);
    return {x, z, height: randInt(h(x, 0, z, 1), PILLAR_MIN, PILLAR_MAX)};
  });
  const draw = b => {
    for (let z = Math.max(b.z0, rect[1]); z <= Math.min(b.z1, rect[3]); z++) for (let x = Math.max(b.x0, rect[0]); x <= Math.min(b.x1, rect[2]); x++) {
      const d = Math.hypot(x - x0, z - z0);
      if (d > PLATFORM_R) continue;
      b.fill(x, top + 1, z, x, top + CLEAR_HEIGHT, z, 0, id => id !== 0);
      b.set(x, top, z, ID[h(x, 0, z, 2) < 0.2 ? "mossy_brick" : mat]);
    }
    for (const p of pillars) {
      if (!b.inside(p.x, p.z)) continue;
      for (let y = top + 1; y <= top + p.height; y++) b.set(p.x, y, p.z, ID.pillar);
      if (p.height >= PILLAR_MAX - 1) b.set(p.x, top + p.height + 1, p.z, ID[`${mat}_slab`]);
    }
    b.set(x0, top + 1, z0, ID[mat]); b.set(x0, top + 2, z0, ID.lumen);
    b.set(x0 + 2, top + 1, z0 - 1, ID.crate);
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) b.set(x0 + dx, top + 1, z0 + dz, ID[`${mat}_slab`]);
  };
  return {kind: "shrine", rect, top, parts: [{rect, draw}]};
}
