/**
 * Scenes for the water's edge: a picnic by the water, a little dock with a fishing rod, a rowboat you can sit in, a sunken rowboat, a beach chair
 * under a parasol. Every one faces the water (front is -v), found by walking from a random land point toward the sea.
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {STEP} from "../structures/kit.js";
import {waterAhead, ringPoints, medianOf, spreadOf} from "./probe.js";
import {scatter, lampPost, SHORE_GROUND, FLOWERS} from "./scenery.js";

/** How far from the shore a lattice point may be (blocks) and how much open water must lie beyond the first water cell. */
const SHORE_REACH = 10, OPEN_WATER = 14;
/** Ground samples of a shore pad must stand at least this high (a pad is on land) and at most SHORE_MAX (a pier or a blanket on a cliff is not a shore). */
const LAND_MIN = SEA, SHORE_MAX = SEA + 3;
/** The most the ground of a shore pad may differ. */
const SHORE_SPREAD = 2;

/**
 * Query. A shore site: a land pad of radius `r` whose middle is `gap` cells from the first water cell toward a facing.
 *
 * @returns {{x: number, z: number, L: number, rot: number}|null}
 */
export function shoreSite(sv, x, z, facing, gap, r) {
  const k = waterAhead(sv, x, z, facing, SHORE_REACH, OPEN_WATER);
  if (!k) return null;
  const [dx, dz] = STEP[facing], cx = x + dx * (k - gap), cz = z + dz * (k - gap), ys = [];
  for (const [px, pz] of ringPoints(cx, cz, Math.min(r, gap - 1))) { // the ring stays on the land side of the water
    const p = sv.gen.profile(px, pz), y = sv.y(px, pz);
    if (p.canF > 0 || p.isl || y < LAND_MIN || y > SHORE_MAX) return null;
    ys.push(y);
  }
  if (spreadOf(ys) > SHORE_SPREAD) return null;
  return {x: cx, z: cz, L: medianOf(ys), rot: facing};
}

/** Query. A shore site toward any of the four facings: lattice points that stand low on land are tried first-hand. `keep(site)` may refuse a site (default: keep all). */
export const anyShore = (sv, rnd, gap, r, keep = () => true) => sv.find(rnd, (x, z) => {
  const y = sv.y(x, z);
  if (y < LAND_MIN || y > SHORE_MAX + 2) return null;
  const first = Math.floor(rnd() * 4);
  for (let i = 0; i < 4; i++) { const site = shoreSite(sv, x, z, (first + i) % 4, gap, r); if (site && keep(site)) return site; }
  return null;
});

/**
 * Query. Whether the first water cell of a shore site (`gap` cells out from its middle, toward its facing) is ice: a boat cannot row on ice.
 * @param {Survey} sv @param {{x: number, z: number, rot: number}} site @param {number} gap - the gap the site was found with
 */
export const frozenShore = (sv, site, gap) => {
  const [dx, dz] = STEP[site.rot];
  return sv.gen.lodSample(site.x + dx * gap, site.z + dz * gap).frozen;
};

export const PICNIC = {
  key: "picnic", name: "Picnic by the water", weight: 5, reach: 6, view: [3, 7], pitch: -0.12,
  site: (sv, rnd) => anyShore(sv, rnd, 4, 3),
  draw(s) {
    s.pad(4, 3, (u, v) => v >= -3);
    s.clear(-5, -3, 5, 5, 8);
    s.layer(0, -1, -1, ["rwr", "wrw", "rwr"], {r: ID.fluff_red, w: ID.fluff_white});
    s.entity("vg_basket", 1, 1, 0, {face: 1, act: "take", hint: "Right click to open the basket", give: [["trail_loaf", 1]], say: "Bread, two apples and a note: \"For whoever sits here.\"", after: "The basket is empty now. The note is still there."});
    s.entity("", 0, 1, 1, {act: "sit", eye: 0.6, hit: [1.6, 0.4, 1.0, 0.5], say: "Warm sun on the blanket. The water goes on and on."});
    s.set(-3, 1, 1, ID.lantern);
    scatter(s, [-4, -3, 4, -1], [ID.reed, ID.cattail], 0.3, 5, SHORE_GROUND);
    scatter(s, [-4, 2, 4, 5], FLOWERS, 0.18, 6);
  },
};

export const DOCK = {
  key: "dock", name: "Little dock with a fishing rod", weight: 5, reach: 11, view: [4, 6], pitch: -0.1,
  site: (sv, rnd) => anyShore(sv, rnd, 1, 2),
  draw(s) {
    s.pad(3, 3, (u, v) => v >= -2);
    s.clear(-4, -2, 4, 4, 8);
    const length = 8;
    for (let v = -1; v >= -length - 1; v--) {
      for (const u of [0, 1]) s.set(u, 0, v, ID.oak_planks);
      if (v % 3 === 0 || v === -length - 1) for (const u of [-1, 2]) s.foot(u, v, ID.oak_log, 10, 0);
      if (v % 3 === 0) { s.foot(0, v, ID.oak_log, 10, -1); s.foot(1, v, ID.oak_log, 10, -1); }
    }
    for (const v of [-2, -5, -8]) { s.set(-1, 1, v, ID.fence); s.set(2, 1, v, ID.fence); }
    s.set(2, 2, -length - 1, ID.lantern); s.set(2, 1, -length - 1, ID.fence);
    s.set(-1, 1, -length, ID.barrel);
    s.entity("vg_rod", 1, 1, -length - 1, {face: 0});
    s.entity("", 0, 1, -length - 1, {act: "sit", eye: 0.75, hit: [0.9, 0.5, 0.8, 0.5], say: "The line is out. Nothing bites, and it does not matter."});
    scatter(s, [-4, 0, 4, 4], FLOWERS, 0.1, 7);
  },
};

export const ROWBOAT = {
  key: "rowboat", name: "Rowboat tied at the shore", weight: 4, reach: 6, view: [3, 6], pitch: -0.12,
  site: (sv, rnd) => anyShore(sv, rnd, 2, 2, site => !frozenShore(sv, site, 2)), // a frozen lake holds the boat in ice: it cannot be rowed
  draw(s) {
    s.pad(3, 3, (u, v) => v >= -1);
    s.clear(-4, -2, 4, 4, 8);
    lampPost(s, 2, 0, 2);
    s.set(2, 1, -1, ID.rope_rail);
    const waterTop = SEA + 1 - s.L;
    s.entity("", 0, waterTop, -4, {face: 0, act: "boat", hit: [0.7, 0.5, 1.4, 0.3]}); // a real boat (boats/): the spot puts it on the water, then it is rowed with W S A D
    scatter(s, [-4, -1, 4, 4], [ID.reed, ID.cattail], 0.2, 8, SHORE_GROUND);
  },
};

export const SUNKEN_BOAT = {
  key: "sunken_boat", name: "Sunken rowboat in the shallows", weight: 3, reach: 5, view: [0, 8], pitch: -0.2,
  site: (sv, rnd) => sv.find(rnd, (x, z) => {
    if (sv.y(x, z) < LAND_MIN || sv.y(x, z) > SHORE_MAX + 2) return null;
    for (let f = 0; f < 4; f++) {
      const k = waterAhead(sv, x, z, f, SHORE_REACH, OPEN_WATER);
      if (!k) continue;
      const [dx, dz] = STEP[f], cx = x + dx * (k + 3), cz = z + dz * (k + 3), y = sv.y(cx, cz);
      if (y < SEA - 4 || y > SEA - 2) continue;
      const around = ringPoints(cx, cz, 3).map(([px, pz]) => sv.y(px, pz));
      if (spreadOf(around) > 1 || Math.max(...around) >= SEA) continue;
      return {x: cx, z: cz, L: y, rot: (f + 1) % 4};
    }
    return null;
  }),
  draw(s) {
    const waterTop = SEA + 1 - s.L;
    // a hull lying on its side-slope: planks on the floor, ribs and the bow standing out of the water
    s.fill(-1, 1, -2, 1, 1, 2, ID.oak_planks);
    s.fill(-1, 2, -2, -1, 2, 2, ID.fence); s.fill(1, 2, -2, 1, 2, 2, ID.fence);
    s.fill(-1, 1, -2, 1, 1, -2, ID.oak_planks_slab);
    for (const v of [-1, 1]) { s.set(-1, 3, v, ID.fence); s.set(1, 3, v, ID.fence); }
    s.set(0, 2, -2, s.stair("oak_planks", 0));
    s.fill(0, 2, 1, 0, waterTop + 1, 1, ID.fence);
    s.set(0, waterTop + 1, 2, ID.fence);
    s.fill(-2, 1, -3, 2, 1, -3, ID.gravel, id => id !== 0); s.set(0, 1, 3, ID.seaweed);
    s.set(2, 1, 0, ID.seaweed); s.set(-2, 1, 1, ID.kelp);
    s.entity("", 0, waterTop + 1, 0, {act: "inspect", hit: [1.5, 1.4, 2.4, 0.6], say: "An old rowboat, half under. The oars are gone and the paint is mostly gone too."});
  },
};

export const BEACH_CHAIR = {
  key: "beach_chair", name: "Beach chair and parasol", weight: 4, reach: 6, view: [3, 7], pitch: -0.1,
  site: (sv, rnd) => anyShore(sv, rnd, 3, 3),
  draw(s) {
    s.pad(4, 3, (u, v) => v >= -2);
    s.clear(-5, -3, 5, 6, 10);
    s.set(0, 1, 0, s.stair("oak_planks", 2));
    s.set(-1, 1, 0, s.slab("oak_planks")); s.set(1, 1, 0, s.slab("oak_planks"));
    s.fill(2, 1, 1, 2, 4, 1, ID.fence);
    for (let v = -1; v <= 3; v++) for (let u = 0; u <= 4; u++) { const d = Math.hypot(u - 2, v - 1); if (d <= 2.3) s.set(u, 5, v, d < 0.8 || ((u + v) % 2 === 0) ? ID.fluff_red : ID.fluff_white); }
    s.layer(0, -3, 1, ["bb", "ww"], {b: ID.fluff_blue, w: ID.fluff_white});
    s.fill(3, 1, -2, 4, 1, -1, ID.sand); s.fill(3, 2, -2, 3, 2, -2, ID.sand); s.set(3, 3, -2, ID.torch);
    s.entity("", 0, 1.5, 0, {act: "sit", eye: 0.8, hit: [0.9, 0.5, 0.9, 0.4], say: "Salt on the air and the sun on your shoulders."});
    scatter(s, [-5, 2, 5, 6], [ID.beach_shells, ID.driftwood, ID.rock_small], 0.12, 9, SHORE_GROUND);
  },
};

export const SHORE_SCENES = [PICNIC, DOCK, ROWBOAT, SUNKEN_BOAT, BEACH_CHAIR];
