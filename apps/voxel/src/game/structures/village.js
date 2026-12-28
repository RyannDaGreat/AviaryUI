/**
 * Gnome villages. A village is a plan made from (seed, centre, ground level): a flattened disc, a paved square with a well, houses
 * and farm plots on rings around it, a market stall, dirt paths to every door, lamp posts and a fence ring with four gates.
 * `planVillage` is a pure layout (no column data); the returned parts draw themselves into whichever column they touch.
 */
import {requireInteger} from "../finite.js";
import {ID} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {drawFlagpole, pickFlag} from "../flags/blocks.js";
import {makeFrame, rotateOffset, localRect, rectsOverlap, growRect, facingToward, randInt, pick, levelTerrain, footing} from "./kit.js";
import {drawHouse, drawWell, drawLamp, drawFarm, HOUSE_HEIGHTS} from "./buildings.js";
import {frontSpec, drawFront} from "../shops/fronts.js";
import {lookFor, paletteAt} from "../doors/palettes.js";
import {SHOP_KEYS} from "../trades.js";
/** Bit shift of a stall's seed that picks its shop theme. */
const STALL_SHOP_SHIFT = 5;

/** The flagpole beside the well: cells, the flag top included, and the salt of its flag pick. */
const VILLAGE_POLE = 7, FLAG_SALT = 4410;

/** Salt for village layout hashes. */
/** Share of houses that take the look's accent wall instead of its main wall. */
const ACCENT_WALL_CHANCE = 0.3;
const SALT = 7100;
/** Plateau radius is the fence radius plus this (flat ground reaches past the fence). */
const PLATEAU_MARGIN = 3;
/** Width of the blend from the plateau back into natural terrain. */
const BLEND = 6;
/** Blocks above the new ground that are cleared (trees, plants, water). */
const CLEAR_ABOVE = 24;
/** Radius of the paved square around the well. */
const SQUARE_RADIUS = 5;
/** Lots keep out of this square half size around the centre (well, square, lamp posts). */
const CENTER_KEEP_OUT = 7;
/** Arc length per lot slot on a ring. */
const SLOT_ARC = 10;
/** House sizes: half widths and depths. */
const HALF_WIDTHS = [2, 2, 3], DEPTHS = [5, 5, 7, 7, 9];

/**
 * Pure function. Lot rectangle (world) a house or farm needs: the building plus eaves, a margin and front yard.
 *
 * @param {number} ox - frame origin x
 * @param {number} oz - frame origin z
 * @param {number} rot - rotation
 * @param {number} hw - half width
 * @param {number} d - depth
 * @returns {number[]} [x0, z0, x1, z1]
 *
 * @example lotRect(10, 10, 0, 2, 5) // [7, 8, 13, 15]
 */
export const lotRect = (ox, oz, rot, hw, d) => localRect(ox, oz, rot, -hw - 1, -2, hw + 1, d);

/**
 * Pure function. Half-size of the flat disc a village of fence radius `fenceR` levels.
 * @example plateauRadius(24) // 27
 */
export const plateauRadius = fenceR => fenceR + PLATEAU_MARGIN;

/**
 * Query. Plans a village: layout and drawing parts. Pure in (gen seed, centre, level) apart from reading the generator.
 *
 * @param {object} gen - terrain generator (seed, hashAt)
 * @param {number} cx - village centre x
 * @param {number} cz - village centre z
 * @param {number} L - ground level (y of the top ground block) over the whole village
 * @param {number} fenceR - radius of the fence ring (24 natural, 27 forced)
 * @param {number} [maxHouses] - cap on houses (12 default)
 * @returns {{rect: number[], parts: Array<{rect: number[], draw: (b: object) => void}>, houses: number}}
 */
export function planVillage(gen, cx, cz, L, fenceR, maxHouses = 12) {
  const rnd = rng(hash3(gen.seed, cx, cz, SALT));
  const look = lookFor(paletteAt(gen, cx, cz), hash3(gen.seed, cx, cz, SALT + 11)); // one look for the whole village (doors/palettes.js)
  const plateau = plateauRadius(fenceR), full = plateau + BLEND;
  const rect = [cx - full, cz - full, cx + full, cz + full];
  const parts = [], lots = [], bodies = [];
  const keepOut = [cx - CENTER_KEEP_OUT, cz - CENTER_KEEP_OUT, cx + CENTER_KEEP_OUT, cz + CENTER_KEEP_OUT];
  const fits = r => [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]].every(([x, z]) => Math.hypot(x - cx, z - cz) <= fenceR - 1)
    && !rectsOverlap(r, keepOut) && !lots.some(o => rectsOverlap(r, o));

  /* ---------- lots on rings ---------- */
  const rings = [0.42, 0.72, 0.93].map(k => k * fenceR);
  const target = Math.min(maxHouses, randInt(rnd(), 5, 12));
  const slots = [];
  for (const [ri, r] of rings.entries()) {
    const n = Math.max(3, Math.floor(2 * Math.PI * r / SLOT_ARC)), off = rnd() * Math.PI * 2;
    const ring = Array.from({length: n}, (_, i) => off + i * 2 * Math.PI / n).map(a => ({a, r, ri, k: rnd()}));
    ring.sort((p, q) => p.k - q.k);
    slots.push(...ring);
  }
  const houses = [];
  for (const slot of slots) {
    if (houses.length >= target) break;
    const px = Math.round(cx + Math.cos(slot.a) * slot.r), pz = Math.round(cz + Math.sin(slot.a) * slot.r);
    const rot = facingToward(px, pz, cx, cz);
    const hw = pick(HALF_WIDTHS, Math.floor(rnd() * 100)), d = pick(DEPTHS, Math.floor(rnd() * 100));
    const o = rotateOffset(0, (d - 1) / 2, rot), ox = px - o[0], oz = pz - o[1];
    const r = lotRect(ox, oz, rot, hw, d);
    if (!fits(r)) continue;
    lots.push(r);
    bodies.push(localRect(ox, oz, rot, -hw - 1, -1, hw + 1, d));
    houses.push({ox, oz, rot, hw, d, rect: r, body: bodies[bodies.length - 1], seed: Math.floor(rnd() * 4294967296)});
  }
  // farm plots and one market stall on slots that are still free
  const extra = [];
  for (const slot of slots) {
    if (extra.length >= 3) break;
    const px = Math.round(cx + Math.cos(slot.a) * slot.r), pz = Math.round(cz + Math.sin(slot.a) * slot.r);
    const rot = facingToward(px, pz, cx, cz), isStall = extra.length === 0 && slot.ri === 0;
    const hw = isStall ? 2 : 4, d = isStall ? 3 : 7;
    const o = rotateOffset(0, (d - 1) / 2, rot), ox = px - o[0], oz = pz - o[1];
    const r = lotRect(ox, oz, rot, hw, d);
    if (!fits(r)) continue;
    lots.push(r); bodies.push(localRect(ox, oz, rot, -hw - 1, -1, hw + 1, d));
    extra.push({ox, oz, rot, hw, d, isStall, rect: r, body: bodies[bodies.length - 1], seed: Math.floor(rnd() * 4294967296)});
  }
  const blocked = (x, z) => bodies.some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);

  /* ---------- paths ---------- */
  const pathCells = new Map();
  const addPath = (x, z) => { if (!blocked(x, z) && Math.hypot(x - cx, z - cz) <= fenceR) pathCells.set(`${x},${z}`, [x, z]); };
  for (const it of [...houses, ...extra]) {
    const [fu, fv] = rotateOffset(0, -2, it.rot);
    let x = it.ox + fu, z = it.oz + fv;
    const xFirst = rnd() < 0.5;
    requireInteger("planVillage", x, z, cx, cz); // walkAxis steps by 1 until it equals the centre: a fraction is stepped over for ever
    const walkAxis = axis => { while ((axis === 0 ? x !== cx : z !== cz) && Math.hypot(x - cx, z - cz) > SQUARE_RADIUS - 1) { if (axis === 0) x += Math.sign(cx - x); else z += Math.sign(cz - z); addPath(x, z); } };
    addPath(x, z); addPath(it.ox + rotateOffset(0, -1, it.rot)[0], it.oz + rotateOffset(0, -1, it.rot)[1]);
    walkAxis(xFirst ? 0 : 1); walkAxis(xFirst ? 1 : 0);
  }
  const pathList = [...pathCells.values()];
  const pathRect = [Math.min(...pathList.map(p => p[0]), cx), Math.min(...pathList.map(p => p[1]), cz), Math.max(...pathList.map(p => p[0]), cx), Math.max(...pathList.map(p => p[1]), cz)];

  /* ---------- drawing parts ---------- */
  parts.push({rect, draw: b => levelTerrain(b, (x, z, g) => {
    const dist = Math.hypot(x - cx, z - cz);
    if (dist <= plateau) return L;
    if (dist >= full) return null;
    const t = (dist - plateau) / BLEND, s = t * t * (3 - 2 * t);
    return Math.round(L + (g - L) * s);
  }, CLEAR_ABOVE)});

  parts.push({rect: [cx - SQUARE_RADIUS, cz - SQUARE_RADIUS, cx + SQUARE_RADIUS, cz + SQUARE_RADIUS], draw: b => {
    for (let z = cz - SQUARE_RADIUS; z <= cz + SQUARE_RADIUS; z++) for (let x = cx - SQUARE_RADIUS; x <= cx + SQUARE_RADIUS; x++) {
      if (!b.inside(x, z) || Math.hypot(x - cx, z - cz) > SQUARE_RADIUS + 0.4) continue;
      const h = gen.hashAt(x, L, z, 3) % 5;
      b.set(x, L, z, h === 0 ? ID.gravel : h === 1 ? ID.rubble : ID.rubble_brick);
    }
    drawWell(makeFrame(b, cx, cz, 0), L);
    for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) drawLamp(makeFrame(b, cx + dx, cz + dz, 0), 0, L, 0);
    drawFlagpole((x, y, z, id) => b.set(x, y, z, id), ID, cx + 2, L + 1, cz + 2, VILLAGE_POLE, pickFlag(gen.hashAt(cx, L, cz, FLAG_SALT))); // a flag beside the well (flags/)
    for (const [dx, dz] of [[-3, 2], [3, -2]]) b.spawn("gnome", cx + dx, L + 1, cz + dz);
  }});

  parts.push({rect: pathRect, draw: b => {
    for (const [x, z] of pathList) {
      if (!b.inside(x, z)) continue;
      const h = gen.hashAt(x, L, z, 4) % 7;
      b.set(x, L, z, h < 4 ? ID.dirt : h < 6 ? ID.gravel : ID.rubble);
    }
  }});

  // fence ring with gates on the four axes and lamp posts beside them
  const ringRect = [cx - fenceR - 1, cz - fenceR - 1, cx + fenceR + 1, cz + fenceR + 1];
  parts.push({rect: ringRect, draw: b => {
    for (let z = Math.max(b.z0, ringRect[1]); z <= Math.min(b.z1, ringRect[3]); z++) for (let x = Math.max(b.x0, ringRect[0]); x <= Math.min(b.x1, ringRect[2]); x++) {
      const dx = x - cx, dz = z - cz, dist = Math.hypot(dx, dz);
      if (dist < fenceR - 0.5 || dist >= fenceR + 0.5) continue;
      if (Math.abs(dx) <= 1 || Math.abs(dz) <= 1) continue;
      b.set(x, L + 1, z, ID.fence);
    }
    for (const [ax, az, sx, sz] of [[1, 0, 0, 2], [-1, 0, 0, 2], [0, 1, 2, 0], [0, -1, 2, 0]]) {
      for (const s of [-1, 1]) {
        const x = cx + ax * fenceR + s * sx, z = cz + az * fenceR + s * sz;
        if (b.inside(x, z)) { footing(b, x, L, z, ID.dirt); drawLamp(makeFrame(b, x, z, 0), 0, L, 0); }
      }
    }
  }});

  /* ---------- houses, farms, stall ---------- */
  for (const h of houses) parts.push({rect: growRect(h.rect, 2), draw: b => {
    const r = rng(h.seed), f = makeFrame(b, h.ox, h.oz, h.rot);
    const H = pick(HOUSE_HEIGHTS, Math.floor(r() * 100));
    drawHouse(f, {L, hw: h.hw, d: h.d, H, wall: look.walls[r() < ACCENT_WALL_CHANCE ? 1 : 0], beam: look.beam, floor: look.floor, door: look.door, roof: look.gable,
      variant: Math.floor(r() * 3), flowers: r() < 0.6, chimney: r() < 0.45});
    const lampSide = r() < 0.5 ? -1 : 1;
    if (r() < 0.6) drawLamp(f, lampSide * (h.hw + 2), L, -1);
    f.set(-lampSide * (h.hw + 1), L + 1, -1, r() < 0.4 ? ID.crate : 0);
    f.spawn("gnome", 0, L + 1, Math.floor(h.d / 2));
    if (r() < 0.55) f.spawn("gnome", 0, L + 1, -3);
  }});
  for (const e of extra) parts.push({rect: growRect(e.rect, 2), draw: b => {
    const f = makeFrame(b, e.ox, e.oz, e.rot), r = rng(e.seed);
    if (e.isStall) drawFront(f, L, frontSpec(pick(SHOP_KEYS, e.seed >>> STALL_SHOP_SHIFT), e.seed, "village")); // a seller in a stall, booth, tent or cart of its own, with a shop theme: the village workers bring their goods to it (occupations/)
    else drawFarm(f, L, e.hw, e.d, Math.floor(r() * 3));
  }});
  return {rect, parts, houses: houses.length, centre: [cx, cz], radius: full, level: L, flag: pickFlag(gen.hashAt(cx, L, cz, FLAG_SALT)), // flag: the one the well's pole flies (themes.js)
     layout: houses.map(h => ({ox: h.ox, oz: h.oz, rot: h.rot, hw: h.hw, d: h.d}))};
}
