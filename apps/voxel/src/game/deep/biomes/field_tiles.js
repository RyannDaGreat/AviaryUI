/**
 * Tile painters of the Geode Field blocks (field_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * Nothing here has a bright speck (owner msg 295): every light mark is a line or a whole facet, and every tile is matt (`materialAll(0, 0)`).
 * `fieldTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, cells, tones, surface, OCT_SOFT} from "../../textures/core.js";
import {lighten} from "../../textures/color.js";

/** A lump: its rounded bumps (Voronoi cells per tile side), the tone steps from a bump's dark foot to its lit crown, and the tones of the crack that runs across every face. */
const BUMPS = 3, SEAM_GAIN = 1.2, LUMP_D = [-0.5, -0.25, 0, 0.22], CRACK_D = -0.8, CRACK_WOBBLE = 2, CRACK_ROW = N / 2;
/** The open half: the width (texels) of its rim, the tone steps of the rim (shadow, body, lit), the pitch (texels) of the facet lines inside and the steps of the cavity (body, lit line, shadow edge). */
const RIM = 3, RIM_D = [-0.45, 0, 0.2], FACET_PITCH = 5, CAVITY_D = [-0.2, 0.3, -0.55];
/** How far the cavity of a rich geode leans toward white (its glow). */
const GLOW = 0.3;

/**
 * Command. A lump of agate: round bumps lit from their crown, and one thin dark crack that wanders across the face, the same on every grade (the tap tells the grades apart, not the look).
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function lump(t, c, r) {
  const cl = cells(r, BUMPS), sh = tones(c, LUMP_D), phase = r() * Math.PI * 2;
  t.each((x, y) => {
    const i = y * N + x;
    return sh[Math.min(sh.length - 1, Math.floor((cl.d2[i] - cl.d1[i]) * SEAM_GAIN))]; // the darkest tone on a seam between two bumps, the lit crown well inside one
  });
  const [crack] = tones(c, [CRACK_D]);
  for (let x = 0; x < N; x++) t.set(x, Math.round(CRACK_ROW + Math.sin(x * 0.7 + phase) * CRACK_WOBBLE), crack);
  t.materialAll(0, 0);
}

/**
 * Command. The top of an open geode: an agate rim round a cavity of crystal facets (diagonal lines, a lit and a shadowed edge). `c` is the colour of the crystal; the rim is a grey agate.
 * A rich geode (`glow`) has its cavity leaning toward white, since it also gives light.
 *
 * @param {number[]} c - the crystal's colour @param {boolean} glow
 */
const openTop = glow => (t, c, r) => {
  const rim = tones([150, 140, 156], RIM_D), crystal = tones(glow ? lighten(c, GLOW) : c, CAVITY_D), mid = (N - 1) / 2, edge = N / 2 - RIM;
  surface(t, r, c, {oct: OCT_SOFT, amp: 0.2});
  t.each((x, y) => {
    const d = Math.max(Math.abs(x - mid), Math.abs(y - mid));
    if (d > edge) return rim[d > edge + RIM - 1 ? 0 : d > edge + 1 ? 1 : 2];
    if (d > edge - 1) return crystal[2];
    return (x + y) % FACET_PITCH === 0 ? crystal[1] : crystal[0];
  });
  t.materialAll(0, 0);
};

/** Query. Tile name to painter for the blocks of the Geode Field. */
export const fieldTileRecipes = () => ({geode_lump: lump, geode_open_a: openTop(false), geode_open_b: openTop(false), geode_open_c: openTop(true)});
