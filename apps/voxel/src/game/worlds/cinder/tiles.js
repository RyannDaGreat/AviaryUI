/**
 * Tile art of the Cinderlands: 16 x 16 painters in the style of textures/ (a calm base, darker and lighter clumps, one bold detail), in the world's palette: coal black,
 * rust red, ember orange, flame yellow, bone white, ash grey. `cinderTileRecipes()` plugs into textures/recipes.js; painters receive (tile, baseColour, rng).
 * Square shapes only.
 */
import {mix, lighten, darken, shade} from "../../textures/color.js";

const COAL = [46, 34, 34], RUST = [74, 46, 42], RED = [122, 42, 34], ASH = [106, 98, 92], BONE = [230, 220, 196], EMBER = [255, 138, 42], FLAME = [255, 214, 96];
/** Ember Crystal alpha: the body, and the solid rim with the highlights (the transparency test allows at most 3 alpha values per blend tile). */
const CRYSTAL_ALPHA = 150, CRYSTAL_RIM_ALPHA = 235;
const STEM = [106, 58, 42], BRICK = [122, 42, 34], FLAG = [58, 42, 40], BRASS = [200, 150, 58], ORE = [168, 66, 30], CRYSTAL = [255, 106, 58], GLOWGREEN = [200, 100, 30];

/** Command. A base colour with soft clumps of a darker and a lighter shade. */
function ground(t, r, c, amp = 0.25, dark = 0.14, light = 0.88) {
  const d = shade(c, -amp), l = shade(c, amp * 0.8);
  t.each(() => { const v = r(); return v < dark ? d : v > light ? l : c; });
}

/** Command. One pixel frame: light top and left, dark bottom and right. */
function bevel(t, c) {
  for (let i = 0; i < 16; i++) { t.set(i, 0, lighten(c, 0.2)); t.set(0, i, lighten(c, 0.15)); t.set(i, 15, darken(c, 0.3)); t.set(15, i, darken(c, 0.25)); }
}

/** Command. `n` live embers: single bright pixels scattered over the tile. */
function embers(t, r, n, c = EMBER) { for (let k = 0; k < n; k++) t.set((r() * 16) | 0, (r() * 16) | 0, k % 3 ? c : FLAME); }

/** Command. Brick courses: mortar lines every 4 rows, joints staggered every other course. */
function courses(t, c, mortar) {
  for (let y = 0; y < 16; y += 4) {
    t.rect(0, y + 3, 16, 1, mortar);
    for (let x = (y / 4) % 2 * 4; x < 16; x += 8) t.rect(x, y, 1, 3, mortar);
  }
  t.rect(0, 0, 16, 1, lighten(c, 0.12));
}

const painters = {
  cn_cinderstone: (t, c, r) => { ground(t, r, RUST, 0.22); for (let k = 0; k < 3; k++) t.rect((r() * 13) | 0, (r() * 15) | 0, 3, 1, darken(RUST, 0.3)); embers(t, r, 2, [200, 80, 30]); },
  cn_ash_top: (t, c, r) => { ground(t, r, ASH, 0.2); for (let k = 0; k < 4; k++) t.rect((r() * 12) | 0, (r() * 15) | 0, 4, 1, lighten(ASH, 0.18)); embers(t, r, 3); },
  cn_ash_side: (t, c, r) => { ground(t, r, RUST, 0.2); t.rect(0, 0, 16, 4, ASH); for (let x = 0; x < 16; x++) if (r() < 0.5) t.set(x, 4, ASH); embers(t, r, 1); },
  cn_glow_top: (t, c, r) => { ground(t, r, ASH, 0.18); for (let k = 0; k < 7; k++) { const x = (r() * 13) | 0, y = (r() * 13) | 0; t.rect(x, y, 3, 2, GLOWGREEN); t.set(x + 1, y, FLAME); } },
  cn_bone_dust: (t, c, r) => { ground(t, r, BONE, 0.1); for (let k = 0; k < 5; k++) t.rect((r() * 13) | 0, (r() * 15) | 0, 3, 1, darken(BONE, 0.15)); },
  cn_stem_top: (t, c, r) => { t.fill(darken(STEM, 0.2)); t.rect(2, 2, 12, 12, STEM); t.rect(5, 5, 6, 6, lighten(STEM, 0.2)); t.rect(7, 7, 2, 2, EMBER); },
  cn_stem_side: (t, c, r) => { ground(t, r, STEM, 0.18); for (const x of [2, 7, 12]) t.rect(x, 0, 1, 16, darken(STEM, 0.3)); for (let y = 3; y < 16; y += 6) t.rect((r() * 10) | 0, y, 4, 1, GLOWGREEN); },
  cn_ember_cap: (t, c, r) => { ground(t, r, [214, 96, 30], 0.2); for (let k = 0; k < 9; k++) { const x = (r() * 13) | 0, y = (r() * 13) | 0; t.rect(x, y, 3, 3, EMBER); t.rect(x + 1, y + 1, 1, 1, FLAME); } },
  cn_gill: t => { t.each(() => null); for (const x of [3, 6, 9, 12]) { const h = 6 + ((x * 7) % 5); t.rect(x, 0, 1, h, [255, 176, 74]); t.set(x, h, FLAME); } },
  cn_spore_bud: t => { t.each(() => null); t.rect(7, 6, 2, 10, [90, 60, 40]); t.rect(5, 3, 6, 4, [255, 176, 74]); t.rect(6, 2, 4, 1, [255, 176, 74]); t.rect(7, 4, 2, 2, FLAME); t.set(4, 8, [90, 60, 40]); },
  cn_ember_crystal: t => { t.each((x, y) => [...mix(CRYSTAL, FLAME, Math.max(0, 1 - Math.hypot(x - 7.5, y - 7.5) / 8)), x === 0 || y === 0 || x === 15 || y === 15 ? CRYSTAL_RIM_ALPHA : CRYSTAL_ALPHA]); t.rect(3, 3, 3, 1, [255, 240, 200], CRYSTAL_RIM_ALPHA); t.rect(3, 4, 1, 3, [255, 240, 200], CRYSTAL_RIM_ALPHA); t.rect(10, 10, 3, 3, [255, 220, 120], CRYSTAL_RIM_ALPHA); },
  cn_cinder_ore: (t, c, r) => { ground(t, r, RUST, 0.22); for (let k = 0; k < 5; k++) { const x = (r() * 12) | 0, y = (r() * 12) | 0; t.rect(x, y, 3, 2, ORE); t.set(x + 1, y, lighten(ORE, 0.4)); t.rect(x, y + 2, 2, 1, darken(ORE, 0.3)); } },
  cn_keep_brick: (t, c, r) => { ground(t, r, BRICK, 0.16); courses(t, BRICK, darken(BRICK, 0.5)); embers(t, r, 1, [200, 80, 30]); },
  cn_keep_floor: (t, c, r) => { ground(t, r, FLAG, 0.16); bevel(t, FLAG); t.rect(7, 0, 1, 16, darken(FLAG, 0.4)); t.rect(0, 7, 16, 1, darken(FLAG, 0.4)); if (r() < 0.5) t.rect(9, 9, 4, 3, darken(FLAG, 0.5)); },
  cn_ember_lamp: (t, c, r) => { t.fill(darken(COAL, 0.2)); t.rect(2, 2, 12, 12, EMBER); t.rect(4, 4, 8, 8, FLAME); t.rect(6, 6, 4, 4, [255, 246, 200]); for (const x of [2, 7, 13]) t.rect(x, 0, 1, 16, COAL); t.rect(0, 7, 16, 1, COAL); },
  cn_reliquary_top: (t, c, r) => { t.fill(darken(BRICK, 0.3)); t.rect(1, 1, 14, 14, BRICK); t.rect(2, 2, 12, 12, darken(BRICK, 0.15)); t.rect(6, 7, 4, 3, BRASS); t.rect(7, 8, 2, 1, darken(BRASS, 0.5)); },
  cn_reliquary_side: (t, c, r) => { ground(t, r, BRICK, 0.14); t.rect(0, 0, 16, 3, darken(BRICK, 0.3)); t.rect(6, 5, 4, 4, BRASS); t.rect(7, 6, 2, 2, darken(BRASS, 0.5)); },
  cn_frame: (t, c, r) => { ground(t, r, [90, 42, 34], 0.2); bevel(t, [90, 42, 34]); t.rect(2, 2, 12, 12, darken([90, 42, 34], 0.15)); t.rect(3, 3, 10, 1, EMBER); t.rect(3, 12, 10, 1, EMBER); t.rect(3, 3, 1, 10, EMBER); t.rect(12, 3, 1, 10, EMBER); t.rect(7, 7, 2, 2, FLAME); },
  cn_gate: (t, c, r) => { t.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5) / 8, ring = Math.sin(d * 9 + ((x + y) % 3) * 0.5); return [...mix([255, 96, 30], FLAME, Math.max(0, ring) * (1 - d * 0.5)), 175]; }); },
};

/** Tiles with fully clear pixels (alpha-tested). */
export const CINDER_CUTOUT = new Set(["cn_gill", "cn_spore_bud"]);
/** Tiles that are partly clear (alpha-blended). */
export const CINDER_BLEND = new Set(["cn_ember_crystal", "cn_gate"]);

/** Pure function (builds painters). Every tile painter of the world. @example Object.keys(cinderTileRecipes()).includes("cn_gate") // true */
export const cinderTileRecipes = () => ({...painters});
