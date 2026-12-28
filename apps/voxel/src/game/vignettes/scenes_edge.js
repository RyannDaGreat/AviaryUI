/**
 * Scenes for edges and high places: a swing set at a cliff facing the sunset, a bench under a lamp at a viewpoint, a hilltop telescope,
 * a path of lanterns up to a lone tree, a balanced cairn on a ridge. Facings: 0 n, 1 e, 2 s, 3 w. The sun sets in the west (a little south,
 * see skyState in render.js), so "facing 3" looks at the sunset.
 */
import {ID} from "../blocks.js";
import {STEP} from "../structures/kit.js";
import {edgeAhead, openView, flatPad, hillTop} from "./probe.js";
import {SEA} from "../constants.js";
import {scatter, lampPost, bench, FLOWERS, MEADOW} from "./scenery.js";

/** West: the direction of the sunset. */
export const WEST = 3;
/** The cliff must drop at least this far; the view past it must stay at least this far below the standing ground at each distance. */
const CLIFF_DROP = 6, VIEW_CLEAR = 2, VIEW_DISTANCES = [8, 16, 32];
/** Blocks between the middle of a scene and the first cell of the drop. */
const EDGE_GAP = 4;
/** Longest walk from a lattice point to the edge it looks for, in blocks (also the distance of the cheap lattice test). */
const EDGE_SEARCH = 9, EDGE_PREFILTER = 8;
/** The most the ground under a pad may differ before levelling (the pad is levelled and blended). */
const PAD_SPREAD = 3;
/** A cliff top stands at least this far above the sea. */
const CLIFF_MIN_HEIGHT = SEA + 6;

/**
 * Query. Finds a flat pad of `r` close to a cliff edge that looks onto an open view toward `facing`: the middle ends up `gap` cells before
 * the first lower cell. Returns the site or null.
 */
export function cliffSite(sv, x, z, facing, r, gap) {
  const h0 = sv.y(x, z), [dx, dz] = STEP[facing];
  if (h0 < CLIFF_MIN_HEIGHT || sv.y(x + dx * EDGE_PREFILTER, z + dz * EDGE_PREFILTER) > h0 - CLIFF_DROP) return null;
  const edge = edgeAhead(sv, x, z, facing, EDGE_SEARCH, CLIFF_DROP);
  if (!edge) return null;
  const cx = x + dx * (edge.steps - gap), cz = z + dz * (edge.steps - gap), pad = flatPad(sv, cx, cz, Math.min(r, gap - 1), PAD_SPREAD); // the ring must stay on the land side of the drop
  if (!pad || !openView(sv, cx, cz, pad.L, facing, VIEW_DISTANCES, VIEW_CLEAR)) return null;
  // the edge must run sideways too, so the scene does not sit in a notch
  const [sx, sz] = STEP[(facing + 1) % 4];
  for (const side of [-r, r]) if (!edgeAhead(sv, cx + sx * side, cz + sz * side, facing, EDGE_SEARCH, CLIFF_DROP - 2)) return null;
  return {x: cx, z: cz, L: pad.L, rot: facing};
}

/** Query. A site on a cliff toward a list of facings, scanning the survey in a shuffled order. */
export const anyCliff = (sv, rnd, r, gap, facings) => sv.find(rnd, (x, z) => {
  for (const f of facings(rnd)) { const site = cliffSite(sv, x, z, f, r, gap); if (site) return site; }
  return null;
});

/** Pure function. All four facings in a random order. */
export const anyFacing = rnd => [0, 1, 2, 3].sort(() => rnd() - 0.5);

/** Pure function. Facings to try: west first, then the others in a random order. */
export const westFirst = rnd => [WEST, ...[0, 1, 2].sort(() => rnd() - 0.5)];

export const SWING_CLIFF = {
  key: "swing_cliff", name: "Swing set at the cliff", weight: 5, reach: 8, view: [3, 8], pitch: -0.05,
  site: (sv, rnd) => sv.find(rnd, (x, z) => cliffSite(sv, x, z, WEST, 4, EDGE_GAP)),
  draw(s) {
    s.pad(5, 3, (u, v) => v >= -EDGE_GAP + 1);
    s.clear(-6, -3, 6, 6, 12);
    const wood = ID.oak_log;
    for (const u of [-3, 3]) { s.fill(u, 1, 0, u, 4, 0, wood); s.set(u, 1, -1, s.stair("oak_planks", 2)); s.set(u, 1, 1, s.stair("oak_planks", 0)); s.set(u, 2, -1, s.stair("oak_planks", 2)); s.set(u, 2, 1, s.stair("oak_planks", 0)); }
    s.fill(-3, 4, 0, 3, 4, 0, wood);
    for (const u of [-1, 1]) s.entity("vg_swing", u, 1.55, 0, {face: 0, len: 2.45, act: "sit", say: "The sun is going down in front of you. Nobody is in a hurry."});
    // the rail along the edge, open in front of the swings
    s.fill(-5, 1, -3, -3, 1, -3, ID.rope_rail); s.fill(3, 1, -3, 5, 1, -3, ID.rope_rail);
    lampPost(s, 5, -2, 3); lampPost(s, -5, -2, 3);
    scatter(s, [-5, -2, 5, 5], FLOWERS, 0.12, 1);
    s.fill(-1, 0, 1, 1, 0, 3, ID.dirt, id => id !== 0); // a worn patch behind the swings
  },
};

export const BENCH_LAMP = {
  key: "bench_lamp", name: "Bench under a lamp", weight: 5, reach: 6, view: [-3, 5], pitch: -0.1,
  site: (sv, rnd) => anyCliff(sv, rnd, 3, 3, westFirst),
  draw(s) {
    s.pad(4, 3, (u, v) => v >= -2);
    s.clear(-5, -2, 5, 5, 10);
    bench(s, -1, 1, -1);
    s.fill(-3, 0, -2, 3, 0, 2, ID.gravel);
    s.fill(-2, 0, -2, 2, 0, 1, ID.polished);
    lampPost(s, 3, 0, 4);
    s.entity("", 0, 1.5, -1, {act: "sit", hit: [1.6, 0.5, 0.6, 0.5], say: "From here the whole valley is in front of you."});
    scatter(s, [-4, 2, 4, 4], MEADOW, 0.15, 2);
  },
};

export const TELESCOPE = {
  key: "telescope", name: "Hilltop telescope", weight: 4, reach: 6, view: [0, -6], pitch: 0.1,
  site: (sv, rnd) => sv.find(rnd, (x, z) => {
    const top = hillTop(sv, x, z, 8, 3);
    return top ? {x, z, L: top.L, rot: Math.floor(rnd() * 4)} : null;
  }),
  draw(s) {
    s.pad(4, 4);
    s.clear(-4, -4, 4, 4, 8);
    s.fill(-2, 0, -2, 2, 0, 2, ID.polished);
    s.fill(-1, 0, -1, 1, 0, 1, ID.slate_tile);
    for (const [u, v] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { s.fill(u, 1, v, u, 2, v, ID.stone_wall); }
    for (let i = -1; i <= 1; i++) { s.set(i, 1, 2, ID.stone_wall); s.set(2, 1, i, ID.stone_wall); s.set(-2, 1, i, ID.stone_wall); }
    s.entity("vg_telescope", 0, 1, 0, {face: 0});
    s.entity("", 0, 1, 0, {act: "look", eye: 1.3, hit: [0.8, 0.9, 0.8, 0.9], hint: "Right click to look through it", say: "Everything far away is suddenly near."});
    scatter(s, [-4, -4, 4, 4], MEADOW, 0.1, 3);
  },
};

export const LANTERN_PATH = {
  key: "lantern_path", name: "Lantern path to a lone tree", weight: 3, reach: 14, view: [0, -16], pitch: 0.05,
  site: (sv, rnd) => sv.find(rnd, (x, z) => {
    const top = hillTop(sv, x, z, 12, 2);
    return top ? {x, z, L: top.L, rot: Math.floor(rnd() * 4)} : null;
  }),
  draw(s) {
    s.pad(3, 5);
    s.clear(-4, -4, 4, 4, 14);
    s.tree({u: 0, v: 0, h: 8, trunk: 2, rx: 5.2, ry: 4, salt: 2});
    // lanterns on short posts every few blocks along the path up the hill (front side, -v)
    for (let v = -4; v >= -14; v -= 3) for (const u of [-2, 2]) {
      const y = Math.max(0, s.groundAt(u, v) - s.L);
      s.fill(u, y + 1, v, u, y + 1, v, ID.fence); s.set(u, y + 2, v, ID.lantern);
    }
    for (let v = -3; v >= -14; v--) { const y = s.groundAt(0, v) - s.L; s.set(0, y, v, ID.gravel); s.set(1, y, v, ID.gravel); s.set(-1, y, v, ID.gravel); }
  },
};

export const CAIRN = {
  key: "cairn", name: "Balanced stones on a ridge", weight: 3, reach: 4, view: [0, -6], pitch: 0,
  site: (sv, rnd) => sv.find(rnd, (x, z) => {
    const top = hillTop(sv, x, z, 8, 1);
    return top ? {x, z, L: top.L, rot: 0} : null;
  }),
  draw(s) {
    s.pad(2, 2);
    s.clear(-3, -3, 3, 3, 8);
    const layers = [[[-1, -1, 1, 1], ID.stone], [[0, 0, 1, 1], ID.mossstone], [[0, 0, 0, 0], ID.stone]];
    layers.forEach(([[u0, v0, u1, v1], id], i) => s.fill(u0, 1 + i, v0, u1, 1 + i, v1, id));
    s.set(0, 4, 0, ID.rubble); s.set(0, 5, 0, ID.stone_wall);
    s.set(2, 1, 1, ID.rubble); s.set(-2, 1, 0, ID.stone_brick_slab);
    scatter(s, [-3, -3, 3, 3], FLOWERS, 0.1, 4);
    s.entity("", 0, 1, 0, {act: "inspect", hit: [1.2, 2.2, 1.2, 2.2], say: "Stones set one on another by people who passed. You add nothing, and leave them be."});
  },
};

export const EDGE_SCENES = [SWING_CLIFF, BENCH_LAMP, TELESCOPE, LANTERN_PATH, CAIRN];
