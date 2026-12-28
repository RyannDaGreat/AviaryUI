/**
 * Scenes for meadows and woods: a tire swing, a hammock, a treehouse, a forgotten garden, a blanket on a hill, a kite caught in a tree,
 * washing on a line, a scarecrow. Palette: oak and plank brown, leaf green, cream, one warm red (a blanket, a scarf, a flag).
 * Local coordinates: see scene.js. Facings: 0 n, 1 e, 2 s, 3 w.
 */
import {ID} from "../blocks.js";
import {hillTop, groundSite, levelFacings} from "./probe.js";
import {scatter, ring, bench, MEADOW} from "./scenery.js";
import {hash3} from "../noise.js";

/** Pure function. Whether a hash of a cell falls under a chance. @example chanceOf(1, 2, 3, 1) // true */
const chanceOf = (seed, u, v, p) => hash3(seed, u + 1000, v + 1000, 8300) / 4294967296 < p;

export const TIRE_SWING = {
  key: "tire_swing", name: "Tire swing on a lone tree", weight: 5, reach: 8, view: [2, -9], pitch: 0,
  site: (sv, rnd) => sv.find(rnd, (x, z) => {
    const top = hillTop(sv, x, z, 10, 1);
    return top ? {x, z, L: top.L, rot: Math.floor(rnd() * 4)} : null;
  }),
  draw(s) {
    s.pad(4, 4);
    s.clear(-8, -8, 8, 8, 16);
    s.tree({u: 0, v: 0, h: 7, trunk: 2, rx: 5.5, ry: 4, salt: 5});
    s.clear(-2, -5, 2, -2, 4); // free room under the branch, where the tire swings
    s.fill(0, 5, -1, 0, 5, -4, ID.oak_log);
    s.fill(-1, 0, -4, 1, 0, -2, ID.dirt, id => id !== 0); // the ground is worn bare under it
    s.entity("vg_tire", 0, 1.5, -3, {len: 3.5, act: "sit", say: "The rope creaks. The ground goes round slowly under you."});
    scatter(s, [-6, -6, 6, 6], MEADOW, 0.12, 5);
    s.set(3, 1, -2, ID.rock_small);
  },
};

export const HAMMOCK = {
  key: "hammock", name: "Hammock between two trees", weight: 4, reach: 8, view: [0, -9], pitch: -0.02,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 4, spread: 2}),
  draw(s) {
    s.pad(5, 3);
    s.clear(-8, -8, 8, 8, 14);
    s.tree({u: -3, v: 0, h: 6, trunk: 1, rx: 3.6, ry: 3.2, salt: 7});
    s.tree({u: 3, v: 0, h: 6, trunk: 1, rx: 3.6, ry: 3.2, salt: 8});
    s.clear(-2, -2, 2, 2, 4);
    s.entity("vg_hammock", 0, 2.1, 0, {span: 5, cloth: "#c8503a", act: "lie", say: "You swing a little. A leaf lets go somewhere above you."});
    s.set(1, 1, -2, ID.barrel);
    s.set(-1, 1, -3, ID.flower_poppy); s.set(2, 1, -3, ID.flower_daisy);
    scatter(s, [-6, -5, 6, 5], MEADOW, 0.14, 7);
  },
};

export const TREEHOUSE = {
  key: "treehouse", name: "Treehouse with a rope ladder", weight: 3, reach: 9, view: [3, -10], pitch: 0.12,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 4, spread: 2}),
  draw(s) {
    s.pad(5, 3);
    s.clear(-8, -8, 8, 8, 18);
    s.tree({u: 0, v: 0, h: 11, trunk: 2, rx: 6, ry: 4.2, salt: 6});
    s.clear(-3, -4, 4, 4, 4);
    s.fill(-2, 5, -2, 3, 5, 3, ID.oak_planks);
    // rails around the floor, open where the rope comes up
    for (let u = -2; u <= 3; u++) for (const v of [-2, 3]) if (!(v === -2 && u === 0)) s.set(u, 6, v, ID.fence);
    for (let v = -1; v <= 2; v++) for (const u of [-2, 3]) s.set(u, 6, v, ID.fence);
    for (const [u, v] of [[-2, -2], [3, -2], [-2, 3], [3, 3]]) s.fill(u, 6, v, u, 8, v, ID.oak_log);
    s.fill(-3, 9, -3, 4, 9, 4, ID.oak_planks_slab);
    for (let du = 0; du < 2; du++) for (let dv = 0; dv < 2; dv++) s.fill(du, 9, dv, du, 9, dv, ID.oak_log); // the trunk goes on through the roof
    s.fill(0, 1, -3, 0, 6, -3, ID.rope); // the rope ladder
    s.set(3, 7, -2, ID.hang_lantern);
    s.set(-1, 6, 2, ID.barrel); s.set(2, 6, 2, ID.fluff_red);
    s.entity("vg_note", -1, 6.1, 0, {act: "read", note: {key: "treehouse_sign", title: "Nailed to the trunk",
      text: "KEEP OUT. This means grown-ups.\nIt does not mean you, if you climbed the rope.\nPlease wipe your feet. There is a cookie tin under the red cushion, and it is empty, sorry."}});
    scatter(s, [-6, -6, 6, 6], MEADOW, 0.1, 6);
  },
};

export const SUNDIAL_GARDEN = {
  key: "sundial_garden", name: "Forgotten garden with a sundial", weight: 3, reach: 9, view: [0, -9], pitch: 0.1,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 6, spread: 3}),
  draw(s) {
    s.pad(7, 3);
    s.clear(-8, -8, 8, 8, 8);
    // a hedge ring with a gate in front, thin in places where nobody has trimmed it
    ring(s, 0, 0, 7, (u, v, i) => {
      if (v < -5 && Math.abs(u) < 2) return;
      if (chanceOf(s.seed, u, v, 0.16)) return;
      const h = chanceOf(s.seed, v, u, 0.3) ? 3 : 2;
      s.fill(u, 1, v, u, h, v, ID.oak_leaves_deep);
    });
    for (const u of [-2, 2]) s.fill(u, 1, -7, u, 3, -7, ID.mossy_brick);
    // gravel paths: a cross
    s.fill(-1, 0, -6, 1, 0, 6, ID.gravel); s.fill(-6, 0, -1, 6, 0, 1, ID.gravel);
    // the sundial: a stone post, a flat top, a fin for the shadow
    s.fill(0, 1, 0, 0, 1, 0, ID.mossy_brick); s.set(0, 2, 0, ID.polished_slab); s.set(0, 3, 0, ID.stone_brick_stair_n);
    s.entity("", 0, 1.9, 0, {act: "inspect", hit: [0.7, 0.9, 0.7, 0.5], say: "The shadow of the fin has crept toward a number. The numbers are worn, but they look right."});
    // beds gone wild: lavender, foxglove, violet, daisies
    const wild = [ID.flower_lavender, ID.flower_foxglove, ID.flower_violet, ID.flower_allium, ID.flower_daisy, ID.fern_big];
    for (const [u0, v0, u1, v1] of [[-6, -6, -2, -2], [2, -6, 6, -2], [-6, 2, -2, 6], [2, 2, 6, 6]]) {
      s.fill(u0, 0, v0, u1, 0, v1, ID.turf_lush, id => id !== 0);
      scatter(s, [u0, v0, u1, v1], wild, 0.62, u0 + v0, new Set([ID.turf_lush, ID.grass, ID.dirt]));
    }
    bench(s, -5, -3, 1, "oak_planks"); // an old bench in the back-left bed (its fence legs are the only thing still straight)
    s.set(5, 1, 5, ID.moss_patch);
  },
};

export const BLANKET_HILL = {
  key: "blanket_hill", name: "Blanket on a hill", weight: 4, reach: 6, view: [0, -7], pitch: 0.18,
  site: (sv, rnd) => sv.find(rnd, (x, z) => {
    const top = hillTop(sv, x, z, 8, 2), facings = top ? levelFacings(sv, x, z, top.L, 7) : []; // a visitor stands 7 blocks in front: on a slope, not under a cliff
    return facings.length ? {x, z, L: top.L, rot: facings[Math.floor(rnd() * facings.length)]} : null;
  }),
  draw(s) {
    s.pad(3, 4);
    s.clear(-5, -5, 5, 5, 8);
    // the blanket lies flush with the ground: red and cream squares
    for (let v = -1; v <= 2; v++) for (let u = -2; u <= 2; u++) s.set(u, 0, v, (u + v) & 1 ? ID.fluff_white : ID.fluff_red);
    s.set(3, 1, 0, ID.barrel);
    s.set(-3, 1, 1, ID.lantern);
    s.entity("", 0, 1, 0, {act: "lie", hit: [2.2, 0.5, 1.6, 0.3], say: "The sky is much bigger from down here."});
    scatter(s, [-5, -5, 5, 5], MEADOW, 0.1, 9);
  },
};

export const KITE_TREE = {
  key: "kite_tree", name: "Kite stuck in a tree", weight: 3, reach: 7, view: [3, -8], pitch: 0.15,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 3, spread: 2}),
  draw(s) {
    s.pad(4, 3);
    s.clear(-6, -6, 6, 6, 12);
    s.tree({u: 0, v: 0, h: 5, trunk: 1, rx: 3.4, ry: 2.6, salt: 11});
    s.entity("vg_kite", 0, 5.2, -3, {cloth: "#e0503a", face: 0, act: "inspect", hit: [1.6, 1.4, 1.6, 0.5],
      say: "Somebody's kite, caught since spring. The string runs down into the grass and stops at a wooden spool."});
    s.set(-3, 1, -3, ID.oak_planks_slab); // the spool
    scatter(s, [-5, -5, 5, 5], MEADOW, 0.14, 11);
  },
};

export const CLOTHESLINE = {
  key: "clothesline", name: "Washing on a line", weight: 3, reach: 7, view: [0, -8], pitch: 0,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 4, spread: 2}),
  draw(s) {
    s.pad(5, 3);
    s.clear(-7, -6, 7, 6, 8);
    for (const u of [-4, 4]) s.fill(u, 1, 0, u, 4, 0, ID.oak_log);
    s.fill(-3, 4, 0, 3, 4, 0, ID.rope_rail);
    s.entity("vg_laundry", 0, 3.6, 0, {span: 6, act: "inspect", hit: [3, 1, 0.7, -0.2],
      say: "Sheets and one blue shirt, dry as paper. They smell of sun."});
    s.set(0, 1, -2, ID.barrel);
    scatter(s, [-6, -5, 6, 5], MEADOW, 0.12, 12);
  },
};

export const SCARECROW = {
  key: "scarecrow", name: "Scarecrow in a small field", weight: 3, reach: 7, view: [0, -8], pitch: 0.05,
  site: (sv, rnd) => groundSite(sv, rnd, {r: 5, spread: 2}),
  draw(s) {
    s.pad(6, 3);
    s.clear(-7, -7, 7, 7, 8);
    // a field of three kinds of crop in rows, a fence along the front
    const crops = [ID.crop_wheat, ID.crop_cabbage, ID.crop_sunflower];
    for (let v = -4; v <= 4; v++) for (let u = -5; u <= 5; u++) {
      if (Math.abs(u) <= 1 && Math.abs(v) <= 1) continue;
      s.set(u, 0, v, ID.tilled);
      if (v % 2 === 0 && chanceOf(s.seed, u, v, 0.9)) s.set(u, 1, v, crops[Math.floor((v + 4) / 3) % crops.length]);
    }
    for (let u = -5; u <= 5; u++) if (u !== 0) s.set(u, 1, -6, ID.fence);
    // a patch of melons and pumpkins at the back of the field
    for (const u of [-4, -2, 2, 4]) s.set(u, 0, 6, ID.tilled);
    s.set(-4, 1, 6, ID.pumpkin); s.set(-2, 1, 6, ID.watermelon_x); s.set(2, 1, 6, ID.watermelon_z); s.set(4, 1, 6, ID.pumpkin);
    // the scarecrow: post, hay body in a red shirt, arms, a head, a hat
    s.set(0, 1, 0, ID.fence); s.set(0, 2, 0, ID.fluff_red); s.set(-1, 2, 0, ID.fence); s.set(1, 2, 0, ID.fence);
    s.set(0, 3, 0, ID.hay_bale); s.set(0, 4, 0, ID.hay_bale);
    for (const u of [-1, 0, 1]) s.set(u, 5, 0, ID.oak_planks_slab);
    s.set(0, 6, 0, ID.fluff_black);
    s.entity("", 0, 2, 0, {act: "inspect", hit: [1.2, 2.2, 0.7, 2.2], say: "His hat is too big for him. Something small has been living in it for a while."});
    scatter(s, [-6, -6, 6, 6], [ID.grass_short, ID.flower_marigold], 0.08, 13);
  },
};

export const MEADOW_SCENES = [TIRE_SWING, HAMMOCK, TREEHOUSE, SUNDIAL_GARDEN, BLANKET_HILL, KITE_TREE, CLOTHESLINE, SCARECROW];
