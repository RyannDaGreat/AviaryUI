/**
 * The character designer's parts: hats, hair, beards, faces, tops, bottoms, aprons, belts, boots, capes, scarves, glasses, bags, tools, badges,
 * face paint and small personal quirks. Every part is a list of boxes written in GNOME UNITS (the proportions of the village gnome: head 0.4 x 0.36 x 0.36,
 * body 0.5 x 0.45 x 0.32, legs and arms 0.4 long) in the frame of the body part it hangs on; designer.js scales them to any body (a taller human, a child).
 *
 * A box is `[host, [w, h, d], [x, y, z], hex, flags?]`. Frames: `head` has y = 0 at the chin and y = 0.36 at the crown; `body` has y = 0 at the hip and 0.45 at the
 * shoulder line; `legL`/`legR`/`armL`/`armR` hang from their pivot (y = 0 at the hip or shoulder, y = -0.4 at the foot or hand). The front is -z. x is toward the wearer's left
 * on `armL`/`legL` (negative).  `flags`: {top: true} marks hair that a hat covers; {glow: true} makes a separate glowing part (a flame); {both: true} puts a mirrored copy on the other limb.
 *
 * All the tables are plain data. Colours come in `k`, the resolved colour set of one person (see appearance.js): top, bottom, accent, hat, hat2, trim, boots, skin, nose, hair, beard,
 * cape, apron, belt, scarf, bag, metal, wood.
 */

/** Gnome crown height: hat boxes are written from it. */
const T = 0.36;

/** Pure function. Darkens (t < 0) or lightens (t > 0, toward white) a #rrggbb colour. @example shade("#808080", 0.5) // "#c0c0c0"  @example shade("#808080", -0.5) // "#404040" */
export function shade(hex, t) {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t));
  return `#${c.map(v => v.toString(16).padStart(2, "0")).join("")}`;
}

/** Hats. `covers`: the top of the hair is hidden. */
export const HATS = {
  none: {boxes: () => []},
  floppy_cone: {covers: true, boxes: k => [["head", [0.46, 0.08, 0.44], [0, 0.38, 0], k.hat], ["head", [0.32, 0.2, 0.3], [0, 0.48, 0], k.hat], ["head", [0.18, 0.2, 0.17], [0, 0.66, 0], k.hat], ["head", [0.08, 0.14, 0.08], [0, 0.81, 0], k.hat2]]},
  // the gnome signature: a brim and a cone of six layers (each 0.12 tall, 0.11 apart so no two faces are coplanar, each narrower so no two sides are) that leans back toward a tip
  pointy_hat: {covers: true, boxes: k => [["head", [0.5, 0.04, 0.48], [0, 0.37, 0], k.hat], ["head", [0.4, 0.12, 0.38], [0, 0.44, 0], k.hat], ["head", [0.33, 0.12, 0.31], [0, 0.55, 0.005], k.hat], ["head", [0.26, 0.12, 0.25], [0, 0.66, 0.012], k.hat],
    ["head", [0.2, 0.12, 0.19], [0, 0.77, 0.025], k.hat], ["head", [0.14, 0.12, 0.13], [0.004, 0.88, 0.045], k.hat], ["head", [0.09, 0.12, 0.08], [0.01, 0.99, 0.075], k.hat2], ["head", [0.05, 0.1, 0.05], [0.025, 1.09, 0.115], k.hat2]]},
  bent_cone: {covers: true, boxes: k => [["head", [0.46, 0.08, 0.44], [0, 0.38, 0], k.hat], ["head", [0.32, 0.2, 0.3], [0, 0.48, 0], k.hat], ["head", [0.18, 0.2, 0.17], [0.03, 0.66, 0.02], k.hat], ["head", [0.09, 0.16, 0.09], [0.09, 0.8, 0.05], k.hat2], ["head", [0.06, 0.1, 0.06], [0.16, 0.87, 0.07], k.hat2]]},
  bobble_beanie: {covers: true, boxes: k => [["head", [0.44, 0.16, 0.42], [0, 0.43, 0], k.hat], ["head", [0.4, 0.1, 0.38], [0, 0.54, 0], k.hat], ["head", [0.46, 0.06, 0.44], [0, 0.37, 0], k.trim], ["head", [0.12, 0.12, 0.12], [0, 0.64, 0], k.trim]]},
  straw_wide: {covers: true, boxes: k => [["head", [0.8, 0.04, 0.8], [0, 0.38, 0], k.hat], ["head", [0.34, 0.16, 0.34], [0, 0.48, 0], k.hat], ["head", [0.36, 0.04, 0.36], [0, 0.41, 0], k.trim]]},
  flat_cap: {covers: true, boxes: k => [["head", [0.44, 0.1, 0.42], [0, 0.41, 0], k.hat], ["head", [0.3, 0.03, 0.16], [0, 0.38, -0.26], k.hat], ["head", [0.06, 0.03, 0.06], [0, 0.47, 0], k.trim]]},
  turban: {covers: true, boxes: k => [["head", [0.46, 0.14, 0.44], [0, 0.42, 0], k.hat], ["head", [0.4, 0.12, 0.38], [0, 0.53, 0], k.hat2], ["head", [0.3, 0.1, 0.3], [0, 0.62, 0], k.hat], ["head", [0.08, 0.08, 0.05], [0, 0.45, -0.23], k.trim]]},
  hood: {covers: true, boxes: k => [["head", [0.46, 0.2, 0.44], [0, 0.4, 0], k.hat], ["head", [0.46, 0.5, 0.12], [0, 0.18, 0.2], k.hat], ["head", [0.04, 0.3, 0.3], [-0.22, 0.2, 0], k.hat], ["head", [0.04, 0.3, 0.3], [0.22, 0.2, 0], k.hat]]},
  pot_helm: {covers: true, boxes: k => [["head", [0.44, 0.2, 0.42], [0, 0.43, 0], k.metal], ["head", [0.46, 0.04, 0.44], [0, 0.35, 0], shade(k.metal, -0.2)], ["head", [0.05, 0.16, 0.03], [0, 0.3, -0.2], k.metal]]},
  soldier_helm: {covers: true, boxes: k => [["head", [0.44, 0.18, 0.42], [0, 0.43, 0], k.metal], ["head", [0.46, 0.04, 0.44], [0, 0.35, 0], shade(k.metal, -0.2)], ["head", [0.04, 0.12, 0.3], [0, 0.55, 0], k.hat2], ["head", [0.04, 0.2, 0.04], [0, 0.3, -0.2], k.metal]]},
  toque: {covers: true, boxes: k => [["head", [0.34, 0.12, 0.34], [0, 0.4, 0], k.hat], ["head", [0.4, 0.24, 0.4], [0, 0.56, 0], k.hat]]},
  mushroom_cap: {covers: true, boxes: k => [["head", [0.62, 0.1, 0.6], [0, 0.4, 0], k.hat], ["head", [0.5, 0.12, 0.48], [0, 0.5, 0], k.hat], ["head", [0.3, 0.08, 0.3], [0, 0.58, 0], k.hat], ["head", [0.07, 0.03, 0.07], [0.15, 0.57, -0.1], k.trim], ["head", [0.07, 0.03, 0.07], [-0.12, 0.62, 0.05], k.trim]]},
  leaf_brim: {covers: true, boxes: k => [["head", [0.5, 0.05, 0.5], [0, 0.37, 0], k.hat], ["head", [0.36, 0.1, 0.36], [0, 0.44, 0], k.hat], ["head", [0.14, 0.14, 0.04], [0.2, 0.46, -0.16], k.trim], ["head", [0.14, 0.14, 0.04], [-0.2, 0.46, -0.16], k.trim]]},
  miner_helmet: {covers: true, boxes: k => [["head", [0.44, 0.14, 0.42], [0, 0.42, 0], k.hat], ["head", [0.48, 0.04, 0.46], [0, 0.36, 0], shade(k.hat, -0.25)], ["head", [0.09, 0.09, 0.06], [0, 0.44, -0.22], "#ffe9a0"]]},
  hardhat: {covers: true, boxes: k => [["head", [0.44, 0.14, 0.42], [0, 0.42, 0], k.hat], ["head", [0.5, 0.03, 0.5], [0, 0.36, 0], k.hat], ["head", [0.06, 0.04, 0.3], [0, 0.5, 0], shade(k.hat, -0.2)]]},
  top_hat: {covers: true, boxes: k => [["head", [0.5, 0.04, 0.5], [0, 0.37, 0], k.hat], ["head", [0.3, 0.3, 0.3], [0, 0.54, 0], k.hat], ["head", [0.32, 0.06, 0.32], [0, 0.43, 0], k.trim]]},
  plumed_cap: {covers: true, boxes: k => [["head", [0.44, 0.1, 0.42], [0, 0.41, 0], k.hat], ["head", [0.3, 0.03, 0.16], [0, 0.38, -0.26], k.hat], ["head", [0.04, 0.2, 0.06], [0.17, 0.55, 0], k.trim], ["head", [0.06, 0.08, 0.1], [0.17, 0.68, 0.04], k.trim]]},
  flower_crown: {boxes: k => [["head", [0.44, 0.05, 0.42], [0, 0.38, 0], "#4a8a3a"], ["head", [0.08, 0.08, 0.08], [0.2, 0.42, -0.08], k.hat], ["head", [0.08, 0.08, 0.08], [-0.18, 0.42, -0.12], k.hat2], ["head", [0.08, 0.08, 0.08], [0, 0.42, -0.21], k.trim], ["head", [0.08, 0.08, 0.08], [0.1, 0.42, 0.2], k.hat2], ["head", [0.08, 0.08, 0.08], [-0.2, 0.42, 0.1], k.hat]]},
  headband: {boxes: k => [["head", [0.43, 0.07, 0.41], [0, 0.31, 0], k.hat], ["head", [0.06, 0.07, 0.04], [0.16, 0.31, 0.22], k.hat], ["head", [0.04, 0.14, 0.04], [0.19, 0.22, 0.23], k.hat]]},
  wizard_cone: {covers: true, boxes: k => [["head", [0.8, 0.04, 0.8], [0, 0.38, 0], k.hat], ["head", [0.42, 0.05, 0.42], [0, 0.42, 0], k.trim], ["head", [0.4, 0.2, 0.4], [0, 0.52, 0], k.hat], ["head", [0.28, 0.2, 0.28], [0, 0.72, 0.01], k.hat], ["head", [0.16, 0.2, 0.16], [0.01, 0.92, 0.03], k.hat], ["head", [0.08, 0.16, 0.08], [0.05, 1.1, 0.06], k.hat], ["head", [0.05, 0.1, 0.05], [0.1, 1.23, 0.08], k.hat]]},
  beret: {covers: true, boxes: k => [["head", [0.5, 0.06, 0.46], [0, 0.4, 0], k.hat], ["head", [0.42, 0.06, 0.4], [0.02, 0.46, 0], k.hat], ["head", [0.05, 0.06, 0.05], [0.03, 0.51, 0], k.hat]]},
  sailor_cap: {covers: true, boxes: k => [["head", [0.44, 0.1, 0.42], [0, 0.41, 0], k.hat], ["head", [0.46, 0.04, 0.44], [0, 0.37, 0], k.hat2], ["head", [0.06, 0.06, 0.06], [0, 0.48, 0], k.trim]]},
  jester: {covers: true, boxes: k => [["head", [0.44, 0.1, 0.42], [0, 0.4, 0], k.hat], ["head", [0.12, 0.16, 0.12], [-0.14, 0.52, 0], k.hat], ["head", [0.1, 0.16, 0.1], [-0.22, 0.66, 0], k.hat], ["head", [0.06, 0.06, 0.06], [-0.27, 0.78, 0], k.trim], ["head", [0.12, 0.16, 0.12], [0.14, 0.52, 0], k.hat2], ["head", [0.1, 0.16, 0.1], [0.22, 0.66, 0], k.hat2], ["head", [0.06, 0.06, 0.06], [0.27, 0.78, 0], k.trim]]},
  crown: {boxes: k => [["head", [0.44, 0.1, 0.42], [0, 0.41, 0], k.trim], ...[-0.15, -0.05, 0.05, 0.15].map(x => ["head", [0.06, 0.09, 0.06], [x, 0.5, -0.17], k.trim]), ["head", [0.07, 0.07, 0.03], [0, 0.42, -0.22], k.hat]]},
  coif: {covers: true, boxes: k => [["head", [0.44, 0.14, 0.42], [0, 0.39, 0], k.hat], ["head", [0.44, 0.2, 0.08], [0, 0.2, 0.2], k.hat], ["head", [0.04, 0.12, 0.04], [-0.2, 0.18, -0.15], k.hat], ["head", [0.04, 0.12, 0.04], [0.2, 0.18, -0.15], k.hat]]},
  bandana: {covers: true, boxes: k => [["head", [0.44, 0.08, 0.42], [0, 0.35, 0], k.hat], ["head", [0.42, 0.04, 0.4], [0, 0.4, 0], k.hat], ["head", [0.08, 0.1, 0.06], [0.1, 0.28, 0.22], k.hat]]},
  fez: {covers: true, boxes: k => [["head", [0.28, 0.18, 0.28], [0, 0.45, 0], k.hat], ["head", [0.03, 0.14, 0.03], [0.14, 0.4, 0.02], k.trim], ["head", [0.1, 0.03, 0.1], [0, 0.55, 0], k.trim]]},
  pith: {covers: true, boxes: k => [["head", [0.52, 0.06, 0.52], [0, 0.38, 0], k.hat], ["head", [0.4, 0.16, 0.4], [0, 0.48, 0], k.hat], ["head", [0.42, 0.04, 0.42], [0, 0.42, 0], k.trim]]},
  derby: {covers: true, boxes: k => [["head", [0.46, 0.04, 0.46], [0, 0.37, 0], k.hat], ["head", [0.34, 0.2, 0.34], [0, 0.48, 0], k.hat], ["head", [0.28, 0.06, 0.28], [0, 0.6, 0], k.hat], ["head", [0.35, 0.04, 0.35], [0, 0.42, 0], k.trim]]},
  sou_wester: {covers: true, boxes: k => [["head", [0.46, 0.1, 0.46], [0, 0.4, 0], k.hat], ["head", [0.3, 0.04, 0.12], [0, 0.37, -0.26], k.hat], ["head", [0.46, 0.03, 0.34], [0, 0.26, 0.22], k.hat]]},
  aviator_cap: {covers: true, boxes: k => [["head", [0.44, 0.12, 0.42], [0, 0.41, 0], k.hat], ["head", [0.3, 0.03, 0.14], [0, 0.38, -0.25], k.hat], ["head", [0.1, 0.08, 0.04], [-0.08, 0.39, -0.21], k.metal], ["head", [0.1, 0.08, 0.04], [0.08, 0.39, -0.21], k.metal], ["head", [0.08, 0.06, 0.05], [-0.08, 0.39, -0.23], "#bfe0f0"], ["head", [0.08, 0.06, 0.05], [0.08, 0.39, -0.23], "#bfe0f0"]]},
  bee_veil: {covers: true, boxes: k => [["head", [0.8, 0.04, 0.8], [0, 0.38, 0], k.hat], ["head", [0.36, 0.16, 0.36], [0, 0.48, 0], k.hat], ["head", [0.03, 0.34, 0.42], [-0.22, 0.2, 0], shade(k.hat, -0.1)], ["head", [0.03, 0.34, 0.42], [0.22, 0.2, 0], shade(k.hat, -0.1)], ["head", [0.44, 0.34, 0.03], [0, 0.2, 0.22], shade(k.hat, -0.1)]]},
  nightcap: {covers: true, boxes: k => [["head", [0.44, 0.14, 0.42], [0, 0.42, 0], k.hat], ["head", [0.3, 0.14, 0.3], [0, 0.54, 0.05], k.hat], ["head", [0.18, 0.14, 0.18], [0, 0.6, 0.14], k.hat], ["head", [0.1, 0.1, 0.1], [0, 0.54, 0.26], k.trim]]},
  monk_cowl: {boxes: k => [["head", [0.4, 0.18, 0.2], [0, 0.08, 0.2], k.hat], ["body", [0.56, 0.1, 0.4], [0, 0.42, 0], k.hat]]},
};

/** Hair styles. Boxes flagged `top` are hidden under a hat that covers. */
const CAP = (k, w = 0.42) => ["head", [w, 0.1, 0.4], [0, 0.33, 0], k.hair, {top: true}];
export const HAIRS = {
  bald: () => [],
  // the Doctor (tardis/crewlook.js): long hair swept back off the brow, over the ears and down to the collar, with a quiff at the front
  swept_back: k => [CAP(k, 0.44), ["head", [0.46, 0.34, 0.12], [0, 0.18, 0.2], k.hair], ["head", [0.05, 0.22, 0.3], [-0.235, 0.22, 0.02], k.hair], ["head", [0.05, 0.22, 0.3], [0.235, 0.22, 0.02], k.hair], ["head", [0.4, 0.1, 0.08], [0, 0.4, -0.15], k.hair, {top: true}]],
  // the Schoolteacher (tardis/crewlook.js): a 1960s set: a high crown, a fringe, a flick that curls out at the ends
  bouffant: k => [CAP(k, 0.44), ["head", [0.46, 0.14, 0.44], [0, 0.42, 0.02], k.hair, {top: true}], ["head", [0.38, 0.06, 0.04], [0, 0.32, -0.19], k.hair, {top: true}], ["head", [0.48, 0.28, 0.1], [0, 0.2, 0.2], k.hair],
    ["head", [0.06, 0.26, 0.34], [-0.24, 0.2, 0.02], k.hair], ["head", [0.06, 0.26, 0.34], [0.24, 0.2, 0.02], k.hair], ["head", [0.1, 0.06, 0.12], [-0.27, 0.06, 0.16], k.hair], ["head", [0.1, 0.06, 0.12], [0.27, 0.06, 0.16], k.hair]],
  crop: k => [CAP(k), ["head", [0.42, 0.18, 0.04], [0, 0.27, 0.19], k.hair]],
  tuft: k => [["head", [0.14, 0.12, 0.14], [0, 0.4, -0.02], k.hair, {top: true}], ["head", [0.3, 0.14, 0.04], [0, 0.27, 0.19], k.hair]],
  bowl: k => [CAP(k, 0.44), ["head", [0.44, 0.22, 0.06], [0, 0.24, 0.2], k.hair], ["head", [0.4, 0.06, 0.04], [0, 0.31, -0.19], k.hair, {top: true}]],
  mop: k => [CAP(k, 0.44), ["head", [0.1, 0.1, 0.1], [0.2, 0.4, 0.05], k.hair, {top: true}], ["head", [0.1, 0.1, 0.1], [-0.15, 0.42, -0.1], k.hair, {top: true}], ["head", [0.44, 0.16, 0.05], [0, 0.26, 0.2], k.hair]],
  // front locks: two hang past the chin beside the face (0.07 wide, to y = -0.1) and two fall over the chest (z -0.19, just clear of the body's front at -0.16), so long hair reads from the front and not only from behind
  long: k => [CAP(k, 0.44), ["head", [0.46, 0.62, 0.1], [0, 0.07, 0.2], k.hair], ["head", [0.07, 0.46, 0.3], [-0.235, 0.12, 0.03], k.hair], ["head", [0.07, 0.46, 0.3], [0.235, 0.12, 0.03], k.hair], ["head", [0.3, 0.05, 0.03], [0, 0.31, -0.19], k.hair, {top: true}],
    ["head", [0.08, 0.3, 0.06], [-0.15, -0.12, -0.19], k.hair], ["head", [0.08, 0.3, 0.06], [0.15, -0.12, -0.19], k.hair]],
  // one braid falls over the shoulder in front (x 0.21, z -0.19: just clear of the body's front at -0.16) so it shows from the front, and one hangs at the back
  braid: k => [CAP(k), ["head", [0.44, 0.3, 0.1], [0, 0.24, 0.2], k.hair], ["head", [0.1, 0.42, 0.1], [0, 0.0, 0.23], k.hair], ["head", [0.12, 0.05, 0.12], [0, -0.2, 0.23], k.trim],
    ["head", [0.06, 0.42, 0.2], [0.235, 0.14, 0.04], k.hair], ["head", [0.1, 0.3, 0.1], [0.21, -0.15, -0.19], k.hair], ["head", [0.12, 0.05, 0.12], [0.21, -0.32, -0.19], k.trim]],
  bun: k => [CAP(k), ["head", [0.44, 0.2, 0.06], [0, 0.24, 0.2], k.hair], ["head", [0.16, 0.16, 0.16], [0, 0.45, 0.1], k.hair, {top: true}]],
  topknot: k => [CAP(k), ["head", [0.1, 0.14, 0.1], [0, 0.47, 0], k.hair, {top: true}], ["head", [0.12, 0.03, 0.12], [0, 0.41, 0], k.trim, {top: true}]],
  pigtails: k => [CAP(k), ["head", [0.44, 0.2, 0.06], [0, 0.24, 0.2], k.hair], ["head", [0.1, 0.3, 0.1], [-0.27, 0.12, 0.05], k.hair], ["head", [0.1, 0.3, 0.1], [0.27, 0.12, 0.05], k.hair], ["head", [0.12, 0.04, 0.12], [-0.27, 0.27, 0.05], k.trim], ["head", [0.12, 0.04, 0.12], [0.27, 0.27, 0.05], k.trim]],
  curls: k => [["head", [0.52, 0.2, 0.5], [0, 0.38, 0], k.hair, {top: true}], ["head", [0.52, 0.34, 0.12], [0, 0.2, 0.2], k.hair], ["head", [0.06, 0.2, 0.3], [-0.26, 0.24, 0], k.hair], ["head", [0.06, 0.2, 0.3], [0.26, 0.24, 0], k.hair]],
  bob: k => [CAP(k, 0.44), ["head", [0.5, 0.26, 0.1], [0, 0.2, 0.2], k.hair], ["head", [0.06, 0.26, 0.34], [-0.24, 0.2, 0.02], k.hair], ["head", [0.06, 0.26, 0.34], [0.24, 0.2, 0.02], k.hair], ["head", [0.4, 0.05, 0.04], [0, 0.31, -0.19], k.hair, {top: true}]],
  mohawk: k => [["head", [0.08, 0.14, 0.34], [0, 0.43, 0], k.hair, {top: true}], ["head", [0.08, 0.12, 0.08], [0, 0.3, 0.2], k.hair]],
  ponytail: k => [CAP(k), ["head", [0.44, 0.2, 0.06], [0, 0.24, 0.2], k.hair], ["head", [0.1, 0.3, 0.1], [0, 0.2, 0.26], k.hair], ["head", [0.12, 0.04, 0.12], [0, 0.34, 0.24], k.trim], ["head", [0.07, 0.2, 0.26], [-0.235, 0.22, 0.04], k.hair], ["head", [0.07, 0.2, 0.26], [0.235, 0.22, 0.04], k.hair]],
};

/** Beards (front of the lower face; `long` runs down onto the chest). */
export const BEARDS = {
  none: () => [],
  stubble: k => [["head", [0.36, 0.12, 0.02], [0, 0.08, -0.185], shade(k.beard, -0.2)]],
  short: k => [["head", [0.34, 0.16, 0.08], [0, 0.08, -0.2], k.beard]],
  long: k => [["head", [0.34, 0.26, 0.1], [0, 0.1, -0.2], k.beard], ["head", [0.3, 0.22, 0.08], [0, -0.12, -0.21], k.beard], ["head", [0.22, 0.18, 0.06], [0, -0.28, -0.2], k.beard]],
  braided: k => [["head", [0.34, 0.18, 0.08], [0, 0.08, -0.2], k.beard], ["head", [0.07, 0.34, 0.07], [-0.08, -0.14, -0.2], k.beard], ["head", [0.07, 0.34, 0.07], [0.08, -0.14, -0.2], k.beard], ["head", [0.09, 0.04, 0.09], [-0.08, -0.3, -0.2], k.trim], ["head", [0.09, 0.04, 0.09], [0.08, -0.3, -0.2], k.trim]],
  forked: k => [["head", [0.34, 0.16, 0.08], [0, 0.08, -0.2], k.beard], ["head", [0.12, 0.24, 0.07], [-0.09, -0.1, -0.2], k.beard], ["head", [0.12, 0.24, 0.07], [0.09, -0.1, -0.2], k.beard]],
  side_whiskers: k => [["head", [0.05, 0.22, 0.3], [-0.2, 0.14, -0.02], k.beard], ["head", [0.05, 0.22, 0.3], [0.2, 0.14, -0.02], k.beard], ["head", [0.22, 0.06, 0.05], [0, 0.12, -0.2], k.beard]],
  moustache: k => [["head", [0.24, 0.06, 0.06], [0, 0.12, -0.2], k.beard], ["head", [0.04, 0.07, 0.05], [-0.13, 0.1, -0.2], k.beard], ["head", [0.04, 0.07, 0.05], [0.13, 0.1, -0.2], k.beard]],
  goatee: k => [["head", [0.1, 0.13, 0.06], [0, 0.04, -0.2], k.beard], ["head", [0.2, 0.04, 0.05], [0, 0.12, -0.2], k.beard]],
  waxed_moustache: k => [["head", [0.3, 0.04, 0.05], [0, 0.13, -0.2], k.beard], ["head", [0.04, 0.09, 0.05], [-0.17, 0.17, -0.2], k.beard], ["head", [0.04, 0.09, 0.05], [0.17, 0.17, -0.2], k.beard]],
};

/** Face parts: eyes, brows, mouth, nose. Feminine faces also get lashes and a coloured lip (see FACE_EXTRA). */
export const EYES = {
  dot: () => [[0.06, 0.06, 0.03, 0.1, 0.22]],
  wide: () => [[0.07, 0.08, 0.03, 0.1, 0.22]],
  big: () => [[0.09, 0.1, 0.03, 0.1, 0.22]],
  sleepy: () => [[0.07, 0.03, 0.03, 0.1, 0.21]],
  squint: () => [[0.08, 0.025, 0.03, 0.1, 0.22]],
  round: () => [[0.07, 0.07, 0.03, 0.11, 0.22]],
};
export const BROWS = {flat: [0.1, 0.025], raised: [0.08, 0.025, 0.02], bushy: [0.12, 0.05], thin: [0.09, 0.015], none: null};
export const MOUTHS = {smile: [0.12, 0.025], line: [0.1, 0.02], grin: [0.16, 0.035], small: [0.07, 0.025], open: [0.08, 0.06]};
export const NOSES = {
  button: k => [["head", [0.08, 0.08, 0.1], [0, 0.17, -0.2], k.nose]],
  long: k => [["head", [0.09, 0.14, 0.14], [0, 0.16, -0.21], k.nose]],
  round: k => [["head", [0.12, 0.12, 0.12], [0, 0.16, -0.2], k.nose]],
  hooked: k => [["head", [0.09, 0.12, 0.12], [0, 0.17, -0.2], k.nose], ["head", [0.07, 0.06, 0.06], [0, 0.1, -0.22], k.nose]],
  pointed: k => [["head", [0.07, 0.07, 0.16], [0, 0.17, -0.22], k.nose]],
};
export const EARS = {
  round: k => [["head", [0.04, 0.09, 0.08], [-0.22, 0.19, 0], k.skin], ["head", [0.04, 0.09, 0.08], [0.22, 0.19, 0], k.skin]],
  pointed: k => [["head", [0.05, 0.14, 0.09], [-0.225, 0.22, 0], k.skin], ["head", [0.04, 0.08, 0.06], [-0.24, 0.3, 0], k.skin], ["head", [0.05, 0.14, 0.09], [0.225, 0.22, 0], k.skin], ["head", [0.04, 0.08, 0.06], [0.24, 0.3, 0], k.skin]],
  big: k => [["head", [0.06, 0.16, 0.12], [-0.23, 0.2, 0], k.skin], ["head", [0.06, 0.16, 0.12], [0.23, 0.2, 0], k.skin]],
};

/** Tops: the colour of the body and what sits on it. `sleeves`: "long" (arms in the top colour), "rolled" (bare forearms), "short" (bare below the elbow-and-up, a sleeve stub). */
export const TOPS = {
  // the Doctor: a long dark frock coat with split tails, lapels, a waistcoat with a watch chain and a stand-up collar
  frock_coat: k => [["body", [0.56, 0.36, 0.37], [0, 0.2, 0], k.top], ["body", [0.58, 0.3, 0.39], [0, -0.13, 0], k.top], ["body", [0.4, 0.3, 0.06], [0, -0.14, 0.22], shade(k.top, -0.12)], ["body", [0.4, 0.06, 0.34], [0, 0.44, 0], k.top],
    ["body", [0.22, 0.34, 0.04], [0, 0.22, -0.19], k.accent], ["body", [0.1, 0.18, 0.045], [0, 0.33, -0.2], "#f2eee4"], ["body", [0.09, 0.2, 0.05], [-0.1, 0.32, -0.195], shade(k.top, 0.14)], ["body", [0.09, 0.2, 0.05], [0.1, 0.32, -0.195], shade(k.top, 0.14)],
    ["body", [0.06, 0.28, 0.03], [-0.15, -0.12, -0.2], shade(k.top, -0.15)], ["body", [0.06, 0.28, 0.03], [0.15, -0.12, -0.2], shade(k.top, -0.15)], ...[0.3, 0.2, 0.1].map(y => ["body", [0.03, 0.03, 0.03], [0, y, -0.215], k.metal]), ["body", [0.1, 0.015, 0.02], [0.07, 0.17, -0.215], "#e8c040"]],
  // the Schoolteacher: a buttoned cardigan over a white blouse with a round collar and a patch pocket
  cardigan: k => [["body", [0.54, 0.34, 0.36], [0, 0.2, 0], k.top], ["body", [0.56, 0.05, 0.38], [0, 0.03, 0], shade(k.top, -0.1)], ["body", [0.05, 0.34, 0.04], [0, 0.2, -0.19], shade(k.top, -0.15)], ...[0.36, 0.27, 0.18, 0.09].map(y => ["body", [0.035, 0.035, 0.03], [0, y, -0.205], k.trim]),
    ["body", [0.3, 0.06, 0.3], [0, 0.43, 0], "#f2eee6"], ["body", [0.12, 0.12, 0.03], [0, 0.36, -0.19], "#f2eee6"], ["body", [0.06, 0.1, 0.03], [-0.08, 0.37, -0.19], "#f2eee6"], ["body", [0.06, 0.1, 0.03], [0.08, 0.37, -0.19], "#f2eee6"], ["body", [0.1, 0.09, 0.03], [0.15, 0.12, -0.19], shade(k.top, -0.08)]],
  tunic: k => [["body", [0.52, 0.05, 0.34], [0, 0.03, 0], k.trim], ["body", [0.3, 0.05, 0.2], [0, 0.43, -0.02], k.trim]],
  smock: k => [["body", [0.56, 0.3, 0.36], [0, 0.17, 0], k.top], ["body", [0.4, 0.05, 0.05], [0, 0.4, -0.17], k.trim], ["body", [0.04, 0.04, 0.03], [0, 0.34, -0.19], k.trim], ["body", [0.04, 0.04, 0.03], [0, 0.26, -0.19], k.trim]],
  vest: k => [["body", [0.2, 0.4, 0.04], [-0.14, 0.22, -0.17], k.accent], ["body", [0.2, 0.4, 0.04], [0.14, 0.22, -0.17], k.accent], ["body", [0.5, 0.4, 0.04], [0, 0.22, 0.17], k.accent], ["body", [0.04, 0.36, 0.34], [-0.25, 0.22, 0], k.accent], ["body", [0.04, 0.36, 0.34], [0.25, 0.22, 0], k.accent]],
  jacket: k => [["body", [0.22, 0.34, 0.04], [-0.13, 0.25, -0.17], k.accent], ["body", [0.22, 0.34, 0.04], [0.13, 0.25, -0.17], k.accent], ["body", [0.06, 0.16, 0.05], [-0.16, 0.36, -0.18], k.trim], ["body", [0.06, 0.16, 0.05], [0.16, 0.36, -0.18], k.trim], ["body", [0.52, 0.2, 0.08], [0, 0.04, 0.17], k.accent], ["body", [0.04, 0.04, 0.03], [0, 0.28, -0.19], k.metal], ["body", [0.04, 0.04, 0.03], [0, 0.18, -0.19], k.metal]],
  robe: k => [["body", [0.62, 0.46, 0.4], [0, -0.2, 0], k.top], ["body", [0.52, 0.06, 0.34], [0, 0.04, 0], k.trim], ["body", [0.3, 0.06, 0.2], [0, 0.43, -0.02], k.trim], ["body", [0.1, 0.4, 0.03], [0, 0.22, -0.175], k.trim]],
  tabard: k => [["body", [0.32, 0.4, 0.04], [0, 0.2, -0.17], k.accent], ["body", [0.32, 0.4, 0.04], [0, 0.2, 0.17], k.accent], ["body", [0.12, 0.12, 0.03], [0, 0.3, -0.19], k.trim]],
  cuirass: k => [["body", [0.54, 0.32, 0.35], [0, 0.26, 0], k.metal], ["body", [0.56, 0.05, 0.37], [0, 0.1, 0], shade(k.metal, -0.25)], ["body", [0.2, 0.08, 0.22], [-0.33, 0.4, 0], k.metal], ["body", [0.2, 0.08, 0.22], [0.33, 0.4, 0], k.metal], ["body", [0.04, 0.04, 0.03], [-0.12, 0.34, -0.18], shade(k.metal, 0.4)], ["body", [0.04, 0.04, 0.03], [0.12, 0.34, -0.18], shade(k.metal, 0.4)]],
  poncho: k => [["body", [0.66, 0.1, 0.46], [0, 0.38, 0], k.accent], ["body", [0.58, 0.24, 0.42], [0, 0.2, 0], k.accent], ["body", [0.4, 0.06, 0.04], [0, 0.4, -0.22], k.trim]],
  fur_mantle: k => [["body", [0.66, 0.1, 0.44], [0, 0.4, 0], k.accent], ["body", [0.1, 0.14, 0.1], [-0.28, 0.33, -0.18], k.accent], ["body", [0.1, 0.14, 0.1], [0.28, 0.33, -0.18], k.accent], ["body", [0.1, 0.14, 0.1], [0, 0.33, -0.22], k.accent]],
  jersey: k => [0.1, 0.22, 0.34].map(y => ["body", [0.52, 0.05, 0.34], [0, y, 0], k.accent]),
  labcoat: k => [["body", [0.54, 0.34, 0.36], [0, -0.1, 0], k.top], ["body", [0.12, 0.34, 0.03], [-0.07, 0.28, -0.18], shade(k.top, -0.1)], ["body", [0.12, 0.34, 0.03], [0.07, 0.28, -0.18], shade(k.top, -0.1)], ["body", [0.06, 0.1, 0.04], [0.14, 0.26, -0.18], shade(k.top, -0.15)]],
  parka: k => [["body", [0.6, 0.5, 0.42], [0, 0.2, 0], k.top], ["body", [0.46, 0.1, 0.44], [0, 0.45, 0], k.accent], ["body", [0.6, 0.05, 0.42], [0, -0.03, 0], k.accent]],
  shirt: k => [["body", [0.2, 0.06, 0.04], [0, 0.42, -0.17], k.trim]],
};

/** Bottoms: `legs` is what the legs are (a colour key), and the boxes on top. */
export const BOTTOMS = {
  // the Doctor: check trousers: a bar of the accent colour down each leg and three across it
  checked: {legs: "bottom", boxes: k => ["legL", "legR"].flatMap(leg => [[leg, [0.04, 0.4, 0.235], [0, -0.2, 0], k.accent], ...[-0.1, -0.22, -0.34].map(y => [leg, [0.215, 0.04, 0.235], [0, y, 0], k.accent])])},
  // the Schoolteacher: a knee-length tweed skirt with vertical bands
  tweed_skirt: {legs: "skin", boxes: k => [["body", [0.6, 0.26, 0.4], [0, -0.09, 0], k.bottom], ["body", [0.62, 0.03, 0.42], [0, -0.21, 0], shade(k.bottom, -0.12)], ...[-0.19, 0, 0.19].map(x => ["body", [0.035, 0.24, 0.41], [x, -0.09, 0], k.accent])]},
  trousers: {legs: "bottom", boxes: () => []},
  patched: {legs: "bottom", boxes: k => [["legL", [0.08, 0.08, 0.02], [0, -0.18, -0.115], k.accent], ["legR", [0.07, 0.07, 0.02], [0, -0.1, -0.115], k.trim]]},
  shorts: {legs: "skin", boxes: k => [["legL", [0.22, 0.16, 0.24], [0, -0.08, 0], k.bottom], ["legR", [0.22, 0.16, 0.24], [0, -0.08, 0], k.bottom]]},
  bloomers: {legs: "bottom", boxes: k => [["legL", [0.26, 0.24, 0.28], [0, -0.12, 0], k.bottom], ["legR", [0.26, 0.24, 0.28], [0, -0.12, 0], k.bottom], ["legL", [0.2, 0.03, 0.22], [0, -0.25, 0], k.trim], ["legR", [0.2, 0.03, 0.22], [0, -0.25, 0], k.trim]]},
  skirt: {legs: "skin", boxes: k => [["body", [0.6, 0.22, 0.4], [0, -0.07, 0], k.bottom], ["body", [0.62, 0.04, 0.42], [0, -0.17, 0], k.trim]]},
  long_skirt: {legs: "skin", boxes: k => [["body", [0.62, 0.34, 0.42], [0, -0.13, 0], k.bottom], ["body", [0.64, 0.04, 0.44], [0, -0.28, 0], k.trim]]},
  kilt: {legs: "skin", boxes: k => [["body", [0.58, 0.24, 0.38], [0, -0.08, 0], k.bottom], ["body", [0.6, 0.04, 0.4], [0, -0.04, 0], k.accent], ["body", [0.04, 0.2, 0.02], [-0.1, -0.08, -0.2], k.accent], ["body", [0.04, 0.2, 0.02], [0.1, -0.08, -0.2], k.accent], ["body", [0.08, 0.1, 0.05], [0, -0.04, -0.22], k.bag]]},
  robe_skirt: {legs: "bottom", boxes: () => []},
};

export const BOOTS = {
  boot: k => both("leg", [0.22, 0.14, 0.26], [0, -0.33, -0.02], k.boots),
  tall_boot: k => [...both("leg", [0.22, 0.24, 0.25], [0, -0.28, -0.01], k.boots), ...both("leg", [0.23, 0.04, 0.26], [0, -0.16, -0.01], shade(k.boots, 0.2))],
  shoes: k => both("leg", [0.21, 0.08, 0.26], [0, -0.36, -0.03], k.boots),
  bare: k => both("leg", [0.2, 0.07, 0.25], [0, -0.365, -0.03], k.skin),
  sandals: k => [...both("leg", [0.2, 0.05, 0.25], [0, -0.375, -0.03], k.boots), ...both("leg", [0.21, 0.04, 0.05], [0, -0.3, -0.1], k.boots)],
  clogs: k => both("leg", [0.22, 0.12, 0.28], [0, -0.34, -0.04], k.wood),
  wellies: k => both("leg", [0.23, 0.28, 0.26], [0, -0.26, -0.02], k.boots),
  socks: k => [...both("leg", [0.21, 0.16, 0.23], [0, -0.32, 0], k.accent), ...both("leg", [0.22, 0.12, 0.26], [0, -0.34, -0.02], k.boots)],
};
/** Pure function. The same box on both legs (or arms). @example both("leg", [1, 1, 1], [0, 0, 0], "#fff").map(b => b[0]) // ["legL", "legR"] */
function both(limb, size, at, hex) { return [[`${limb}L`, size, at, hex], [`${limb}R`, size, [-at[0], at[1], at[2]], hex]]; }

export const APRONS = {
  none: () => [],
  apron: k => [["body", [0.4, 0.34, 0.04], [0, 0.17, -0.17], k.apron], ["body", [0.3, 0.14, 0.03], [0, 0.38, -0.17], k.apron], ["body", [0.52, 0.04, 0.34], [0, 0.34, 0], k.apron], ["body", [0.04, 0.1, 0.03], [-0.11, 0.43, -0.16], k.apron], ["body", [0.04, 0.1, 0.03], [0.11, 0.43, -0.16], k.apron]],
  long_apron: k => [["body", [0.42, 0.62, 0.04], [0, 0.0, -0.18], k.apron], ["body", [0.3, 0.14, 0.03], [0, 0.38, -0.18], k.apron], ["body", [0.08, 0.1, 0.03], [-0.12, 0.17, -0.2], shade(k.apron, -0.15)], ["body", [0.08, 0.1, 0.03], [0.12, 0.17, -0.2], shade(k.apron, -0.15)]],
  leather_apron: k => [["body", [0.44, 0.56, 0.04], [0, 0.04, -0.18], "#5a3a22"], ["body", [0.3, 0.14, 0.03], [0, 0.38, -0.18], "#5a3a22"], ["body", [0.12, 0.1, 0.03], [0, 0.0, -0.2], "#4a2e1a"], ["body", [0.04, 0.1, 0.03], [-0.1, 0.43, -0.16], "#4a2e1a"], ["body", [0.04, 0.1, 0.03], [0.1, 0.43, -0.16], "#4a2e1a"]],
  pocket_apron: k => [["body", [0.42, 0.36, 0.04], [0, 0.14, -0.17], k.apron], ["body", [0.12, 0.1, 0.03], [-0.1, 0.08, -0.19], k.accent], ["body", [0.12, 0.1, 0.03], [0.1, 0.08, -0.19], k.accent], ["body", [0.3, 0.12, 0.03], [0, 0.37, -0.17], k.apron]],
};

export const BELTS = {
  none: () => [],
  belt: k => [["body", [0.52, 0.07, 0.34], [0, 0.12, 0], k.belt], ["body", [0.07, 0.06, 0.03], [0, 0.12, -0.175], k.metal]],
  sash: k => [["body", [0.52, 0.08, 0.34], [0, 0.12, 0], k.accent], ["body", [0.08, 0.16, 0.06], [0.2, 0.06, -0.17], k.accent], ["body", [0.06, 0.12, 0.05], [0.24, 0.05, -0.17], shade(k.accent, -0.15)]],
  rope: k => [["body", [0.52, 0.04, 0.34], [0, 0.12, 0], "#c8b078"], ["body", [0.05, 0.12, 0.04], [0.1, 0.06, -0.17], "#c8b078"]],
  wide_leather: k => [["body", [0.52, 0.12, 0.34], [0, 0.12, 0], k.belt], ["body", [0.08, 0.08, 0.03], [0, 0.12, -0.175], k.metal], ["body", [0.1, 0.1, 0.08], [0.24, 0.1, -0.08], shade(k.belt, -0.1)]],
  tool_belt: k => [["body", [0.52, 0.07, 0.34], [0, 0.12, 0], k.belt], ["body", [0.04, 0.16, 0.04], [-0.2, 0.04, -0.16], k.wood], ["body", [0.1, 0.05, 0.04], [-0.2, -0.04, -0.16], k.metal], ["body", [0.06, 0.12, 0.05], [0.2, 0.06, -0.16], k.belt]],
  keys: k => [["body", [0.52, 0.07, 0.34], [0, 0.12, 0], k.belt], ["body", [0.07, 0.06, 0.03], [0, 0.12, -0.175], k.metal], ["body", [0.06, 0.1, 0.03], [0.22, 0.05, -0.12], k.metal], ["body", [0.04, 0.08, 0.03], [0.19, 0.04, -0.12], k.metal]],
};

export const CAPES = {
  none: () => [],
  short_cape: k => [["body", [0.5, 0.35, 0.04], [0, 0.25, 0.19], k.cape], ["body", [0.06, 0.06, 0.04], [0, 0.42, -0.16], k.trim]],
  long_cloak: k => [["body", [0.56, 0.6, 0.06], [0, 0.04, 0.2], k.cape], ["body", [0.58, 0.06, 0.08], [0, 0.42, 0.18], shade(k.cape, 0.15)], ["body", [0.06, 0.06, 0.04], [0, 0.42, -0.16], k.trim]],
  mantle: k => [["body", [0.62, 0.12, 0.42], [0, 0.38, 0], k.cape], ["body", [0.7, 0.04, 0.46], [0, 0.31, 0], k.trim]],
  shawl: k => [["body", [0.58, 0.08, 0.38], [0, 0.4, 0], k.cape], ["body", [0.32, 0.14, 0.04], [0, 0.31, -0.18], k.cape], ["body", [0.14, 0.12, 0.04], [0, 0.2, -0.18], k.cape]],
};

export const SCARVES = {
  none: () => [],
  // the Doctor: a high white wing collar with a wide cravat, knotted and pinned
  cravat: k => [["body", [0.38, 0.08, 0.32], [0, 0.44, 0], "#f4f0e8"], ["body", [0.16, 0.12, 0.05], [0, 0.38, -0.18], k.scarf], ["body", [0.22, 0.12, 0.04], [0, 0.28, -0.19], k.scarf], ["body", [0.03, 0.03, 0.03], [0, 0.34, -0.215], "#e8c040"]],
  scarf: k => [["body", [0.4, 0.09, 0.34], [0, 0.43, 0], k.scarf], ["body", [0.08, 0.3, 0.03], [0.12, 0.27, -0.17], k.scarf], ["body", [0.08, 0.04, 0.035], [0.12, 0.14, -0.17], shade(k.scarf, 0.3)]],
  long_scarf: k => [["body", [0.4, 0.09, 0.34], [0, 0.43, 0], k.scarf], ["body", [0.08, 0.4, 0.03], [0.12, 0.2, -0.17], k.scarf], ["body", [0.08, 0.5, 0.03], [-0.1, 0.12, 0.17], k.scarf]],
  neckerchief: k => [["body", [0.36, 0.08, 0.3], [0, 0.44, 0], k.scarf], ["body", [0.12, 0.1, 0.03], [0, 0.36, -0.15], k.scarf]],
};

export const GLASSES = {
  none: () => [],
  round: k => [["head", [0.12, 0.12, 0.02], [-0.1, 0.22, -0.19], k.metal], ["head", [0.12, 0.12, 0.02], [0.1, 0.22, -0.19], k.metal], ["head", [0.085, 0.085, 0.025], [-0.1, 0.22, -0.19], "#cfe8f4"], ["head", [0.085, 0.085, 0.025], [0.1, 0.22, -0.19], "#cfe8f4"], ["head", [0.08, 0.015, 0.02], [0, 0.24, -0.19], k.metal]],
  half_moon: k => [["head", [0.12, 0.05, 0.02], [-0.1, 0.19, -0.19], k.metal], ["head", [0.12, 0.05, 0.02], [0.1, 0.19, -0.19], k.metal], ["head", [0.1, 0.035, 0.025], [-0.1, 0.19, -0.19], "#cfe8f4"], ["head", [0.1, 0.035, 0.025], [0.1, 0.19, -0.19], "#cfe8f4"], ["head", [0.08, 0.015, 0.02], [0, 0.2, -0.19], k.metal]],
  goggles: k => [["head", [0.13, 0.11, 0.05], [-0.1, 0.25, -0.2], k.metal], ["head", [0.13, 0.11, 0.05], [0.1, 0.25, -0.2], k.metal], ["head", [0.09, 0.07, 0.055], [-0.1, 0.25, -0.2], "#9ad0e0"], ["head", [0.09, 0.07, 0.055], [0.1, 0.25, -0.2], "#9ad0e0"], ["head", [0.43, 0.04, 0.38], [0, 0.25, 0], "#3a2a1a"]],
  monocle: k => [["head", [0.12, 0.12, 0.02], [0.1, 0.22, -0.19], k.trim], ["head", [0.085, 0.085, 0.025], [0.1, 0.22, -0.19], "#cfe8f4"], ["head", [0.01, 0.16, 0.01], [0.17, 0.12, -0.19], k.trim]],
  eyepatch: k => [["head", [0.11, 0.1, 0.03], [-0.1, 0.22, -0.19], "#1a1a1e"], ["head", [0.4, 0.015, 0.38], [0, 0.26, 0], "#1a1a1e"]],
};

export const BAGS = {
  none: () => [],
  // the Schoolteacher: a boxy handbag hung from the left hand by a short strap
  handbag: k => [["armL", [0.2, 0.14, 0.08], [0, -0.42, -0.1], k.bag], ["armL", [0.21, 0.025, 0.09], [0, -0.36, -0.1], shade(k.bag, -0.2)], ["armL", [0.025, 0.1, 0.025], [-0.06, -0.31, -0.1], k.bag], ["armL", [0.025, 0.1, 0.025], [0.06, -0.31, -0.1], k.bag], ["armL", [0.04, 0.03, 0.02], [0, -0.37, -0.15], k.metal]],
  satchel: k => [["body", [0.06, 0.46, 0.35], [0.1, 0.22, 0], k.bag], ["body", [0.18, 0.15, 0.1], [-0.27, 0.06, 0.04], k.bag], ["body", [0.19, 0.04, 0.11], [-0.27, 0.14, 0.04], shade(k.bag, -0.2)]],
  backpack: k => [["body", [0.36, 0.36, 0.14], [0, 0.24, 0.24], k.bag], ["body", [0.4, 0.08, 0.16], [0, 0.46, 0.24], shade(k.bag, 0.15)], ["body", [0.04, 0.3, 0.35], [-0.13, 0.24, 0], k.belt], ["body", [0.04, 0.3, 0.35], [0.13, 0.24, 0], k.belt]],
  sack: k => [["body", [0.3, 0.3, 0.2], [0, 0.3, 0.26], k.bag], ["body", [0.18, 0.08, 0.14], [0, 0.48, 0.26], k.bag], ["body", [0.2, 0.03, 0.15], [0, 0.44, 0.26], k.belt]],
  quiver: k => [["body", [0.1, 0.36, 0.1], [0.1, 0.3, 0.22], k.bag], ["body", [0.02, 0.12, 0.02], [0.08, 0.54, 0.22], k.trim], ["body", [0.02, 0.1, 0.02], [0.11, 0.53, 0.2], k.trim], ["body", [0.02, 0.1, 0.02], [0.13, 0.52, 0.24], k.trim]],
  pouch: k => [["body", [0.11, 0.11, 0.09], [-0.23, 0.07, -0.12], k.bag], ["body", [0.12, 0.03, 0.1], [-0.23, 0.13, -0.12], shade(k.bag, -0.2)]],
  tote: k => [["armL", [0.2, 0.24, 0.06], [-0.02, -0.26, 0.1], k.bag], ["armL", [0.02, 0.14, 0.02], [-0.04, -0.12, 0.09], k.bag], ["armL", [0.1, 0.1, 0.02], [-0.02, -0.26, 0.135], k.accent]],
  basket: k => [["armL", [0.24, 0.12, 0.2], [0, -0.34, -0.1], k.bag], ["armL", [0.02, 0.18, 0.02], [-0.1, -0.26, -0.1], k.bag], ["armL", [0.02, 0.18, 0.02], [0.1, -0.26, -0.1], k.bag], ["armL", [0.2, 0.02, 0.02], [0, -0.17, -0.1], k.bag]],
};

/** Things in the right hand (the left for a shield). The hand is at y = -0.34 on the arm; poles reach above it. Boxes may carry {glow: true}: a flame, drawn as its own bright part. */
export const TOOLS = {
  none: () => [],
  // the Doctor: a black walking stick with a silver knob and tip
  walking_stick: k => [["armR", [0.03, 0.52, 0.03], [0, -0.17, -0.09], "#2a2420"], ["armR", [0.09, 0.05, 0.05], [0.02, 0.1, -0.09], k.metal], ["armR", [0.04, 0.03, 0.04], [0, -0.43, -0.09], k.metal]],
  // the Schoolteacher: a thin notebook and a pencil in the right hand
  notebook: k => [["armR", [0.12, 0.16, 0.035], [0, -0.32, -0.13], k.accent], ["armR", [0.1, 0.14, 0.015], [0, -0.32, -0.15], "#f4eed8"], ["armR", [0.015, 0.14, 0.015], [0.07, -0.3, -0.12], "#e8c040"]],
  staff: k => [["armR", [0.04, 1.0, 0.04], [0, -0.04, -0.09], k.wood], ["armR", [0.09, 0.09, 0.09], [0, 0.5, -0.09], k.trim]],
  cane: k => [["armR", [0.03, 0.5, 0.03], [0, -0.17, -0.09], k.wood], ["armR", [0.1, 0.03, 0.03], [0.03, 0.09, -0.09], k.wood]],
  crook: k => [["armR", [0.04, 0.95, 0.04], [0, -0.0, -0.09], k.wood], ["armR", [0.12, 0.04, 0.04], [0.04, 0.47, -0.09], k.wood], ["armR", [0.04, 0.1, 0.04], [0.09, 0.43, -0.09], k.wood]],
  hammer: k => [["armR", [0.05, 0.34, 0.05], [0, -0.3, -0.09], k.wood], ["armR", [0.2, 0.11, 0.11], [0, -0.14, -0.09], k.metal]],
  pick: k => [["armR", [0.05, 0.5, 0.05], [0, -0.2, -0.09], k.wood], ["armR", [0.4, 0.07, 0.07], [0, 0.04, -0.09], k.metal]],
  spear: k => [["armR", [0.05, 1.1, 0.05], [0, -0.04, -0.1], "#7a5a32"], ["armR", [0.09, 0.18, 0.09], [0, 0.58, -0.1], "#c4c8cc"]],
  sword: k => [["armR", [0.04, 0.4, 0.02], [0, 0.0, -0.1], "#c4c8cc"], ["armR", [0.14, 0.03, 0.04], [0, -0.2, -0.1], k.trim], ["armR", [0.04, 0.08, 0.04], [0, -0.26, -0.1], k.belt]],
  shield: k => [["armL", [0.04, 0.34, 0.28], [-0.1, -0.22, -0.06], k.accent], ["armL", [0.05, 0.1, 0.1], [-0.13, -0.22, -0.06], k.metal], ["armL", [0.05, 0.36, 0.04], [-0.1, -0.22, -0.06], k.trim]],
  broom: k => [["armR", [0.04, 0.9, 0.04], [0, -0.05, -0.12], k.wood], ["armR", [0.16, 0.22, 0.16], [0, -0.55, -0.12], "#c8b078"]],
  ladle: k => [["armR", [0.03, 0.32, 0.03], [0, -0.28, -0.1], k.metal], ["armR", [0.09, 0.05, 0.09], [0, -0.45, -0.1], k.metal]],
  peel: k => [["armR", [0.04, 0.46, 0.04], [0, -0.25, -0.1], k.wood], ["armR", [0.22, 0.04, 0.2], [0, -0.52, -0.1], k.wood]],
  torch: k => [["armR", [0.05, 0.5, 0.05], [0, -0.1, -0.1], k.wood], ["armR", [0.1, 0.14, 0.1], [0, 0.17, -0.1], "#ff9a2a", {glow: true}], ["armR", [0.05, 0.08, 0.05], [0, 0.2, -0.1], "#fff2a0", {glow: true}]],
  fire_staff: k => [["armR", [0.04, 1.0, 0.04], [0, -0.04, -0.1], k.wood], ["armR", [0.11, 0.16, 0.11], [0, 0.55, -0.1], "#ff9a2a", {glow: true}], ["armR", [0.05, 0.1, 0.05], [0, 0.6, -0.1], "#fff2a0", {glow: true}], ["armR", [0.11, 0.16, 0.11], [0, -0.57, -0.1], "#ff7a1a", {glow: true}]],
  book: k => [["armL", [0.2, 0.05, 0.16], [0.0, -0.36, -0.12], k.accent], ["armL", [0.17, 0.035, 0.14], [0.01, -0.355, -0.12], "#f4eed8"]],
  scroll: k => [["armR", [0.06, 0.06, 0.24], [0, -0.35, -0.14], "#f4eed8"], ["armR", [0.07, 0.07, 0.03], [0, -0.35, -0.26], k.trim]],
  flute: k => [["armR", [0.03, 0.03, 0.3], [0, -0.34, -0.2], k.wood]],
  lute: k => [["armL", [0.16, 0.26, 0.06], [0, -0.28, -0.14], k.wood], ["armL", [0.03, 0.3, 0.03], [0, -0.02, -0.14], k.wood], ["armL", [0.07, 0.07, 0.07], [0, 0.14, -0.14], k.trim]],
  pitchfork: k => [["armR", [0.04, 0.9, 0.04], [0, -0.04, -0.1], k.wood], ["armR", [0.16, 0.03, 0.03], [0, 0.42, -0.1], k.metal], ["armR", [0.025, 0.12, 0.025], [-0.07, 0.49, -0.1], k.metal], ["armR", [0.025, 0.12, 0.025], [0, 0.49, -0.1], k.metal], ["armR", [0.025, 0.12, 0.025], [0.07, 0.49, -0.1], k.metal]],
  brush: k => [["armR", [0.025, 0.2, 0.025], [0, -0.3, -0.12], k.wood], ["armR", [0.04, 0.06, 0.04], [0, -0.42, -0.12], k.accent], ["armL", [0.2, 0.02, 0.14], [0, -0.36, -0.1], "#a8844a"], ["armL", [0.04, 0.025, 0.04], [-0.05, -0.34, -0.1], "#d84a3a"], ["armL", [0.04, 0.025, 0.04], [0.03, -0.34, -0.12], "#3a7ad8"]],
  pail: k => [["armR", [0.17, 0.14, 0.17], [0, -0.44, -0.1], k.metal], ["armR", [0.02, 0.1, 0.02], [0, -0.35, -0.1], k.metal]],
  juggling: k => [["armR", [0.075, 0.075, 0.075], [-0.04, -0.3, -0.18], k.accent], ["armR", [0.075, 0.075, 0.075], [0.07, -0.18, -0.2], k.trim], ["armR", [0.075, 0.075, 0.075], [0, -0.04, -0.22], k.hat], ["armL", [0.075, 0.075, 0.075], [0.02, -0.26, -0.18], k.hat2]],
  drum: k => [["body", [0.28, 0.14, 0.28], [0, 0.04, -0.24], k.accent], ["body", [0.3, 0.03, 0.3], [0, 0.11, -0.24], "#f4eed8"], ["body", [0.04, 0.4, 0.34], [0.1, 0.26, 0], k.belt]],
  net: k => [["armR", [0.04, 0.9, 0.04], [0, -0.05, -0.11], k.wood], ["armR", [0.26, 0.02, 0.26], [0, 0.48, -0.11], "#c8b078"], ["armR", [0.22, 0.06, 0.02], [0, 0.45, -0.2], "#c8b078"]],
  lantern: k => [["armR", [0.14, 0.18, 0.14], [0, -0.46, -0.1], "#ffd070", {glow: true}], ["armR", [0.16, 0.03, 0.16], [0, -0.55, -0.1], k.metal], ["armR", [0.16, 0.03, 0.16], [0, -0.37, -0.1], k.metal]],
  flag: k => [["armR", [0.03, 1.0, 0.03], [0, -0.04, -0.1], k.wood], ["armR", [0.3, 0.2, 0.02], [0.16, 0.42, -0.1], k.accent], ["armR", [0.1, 0.2, 0.025], [0.06, 0.42, -0.1], k.trim]],
};

export const BADGES = {
  none: () => [],
  star: k => [["body", [0.1, 0.1, 0.03], [0.14, 0.32, -0.175], k.trim], ["body", [0.04, 0.14, 0.03], [0.14, 0.32, -0.175], k.trim]],
  cross: k => [["body", [0.14, 0.14, 0.025], [0.0, 0.3, -0.17], "#f4eee4"], ["body", [0.1, 0.035, 0.03], [0.0, 0.3, -0.175], "#c8302a"], ["body", [0.035, 0.1, 0.03], [0.0, 0.3, -0.175], "#c8302a"]],
  emblem: k => [["body", [0.12, 0.12, 0.03], [0, 0.3, -0.175], k.trim], ["body", [0.06, 0.06, 0.035], [0, 0.3, -0.18], k.accent]],
  medal: k => [["body", [0.035, 0.1, 0.03], [-0.12, 0.34, -0.175], k.accent], ["body", [0.08, 0.08, 0.03], [-0.12, 0.27, -0.175], "#e8c040"]],
  plaque: k => [["body", [0.14, 0.05, 0.03], [-0.1, 0.32, -0.175], k.metal]],
  chevrons: k => [["armL", [0.15, 0.03, 0.17], [0, -0.04, 0], k.trim], ["armL", [0.15, 0.03, 0.17], [0, -0.09, 0], k.trim]],
  clan_stripe: k => [["body", [0.52, 0.035, 0.34], [0, 0.31, 0], k.trim], ["body", [0.52, 0.035, 0.34], [0, 0.25, 0], k.accent]],
};

export const PAINTS = {
  none: () => [],
  cheek_stripes: k => [-1, 1].flatMap(s => [0.11, 0.15, 0.19].map(y => ["head", [0.07, 0.015, 0.02], [s * 0.14, y - 0.02, -0.185], k.trim])),
  clown: k => [["head", [0.34, 0.28, 0.02], [0, 0.17, -0.183], "#f4f0ea"], ["head", [0.1, 0.1, 0.1], [0, 0.16, -0.21], "#d8302a"], ["head", [0.1, 0.04, 0.025], [-0.1, 0.29, -0.19], k.accent], ["head", [0.1, 0.04, 0.025], [0.1, 0.29, -0.19], k.accent], ["head", [0.14, 0.03, 0.025], [0, 0.06, -0.19], "#d8302a"]],
  war_stripes: k => [-1, 1].flatMap(s => [["head", [0.12, 0.03, 0.02], [s * 0.1, 0.15, -0.185], k.trim], ["head", [0.12, 0.03, 0.02], [s * 0.1, 0.1, -0.185], k.trim]]),
  star_cheek: k => [["head", [0.05, 0.05, 0.02], [0.14, 0.15, -0.185], k.trim], ["head", [0.02, 0.09, 0.02], [0.14, 0.15, -0.186], k.trim]],
  half_mask: k => [["head", [0.36, 0.09, 0.025], [0, 0.22, -0.187], k.accent], ["head", [0.04, 0.06, 0.03], [0.17, 0.3, -0.187], k.trim]],
  soot: k => [["head", [0.1, 0.06, 0.02], [0.1, 0.1, -0.185], "#3a3430"], ["head", [0.14, 0.04, 0.02], [-0.06, 0.32, -0.185], "#3a3430"]],
  // the kimono folk of Kyoto: a white-powdered face with a small red mouth and two dark brow marks
  white_face: () => [["head", [0.34, 0.3, 0.02], [0, 0.16, -0.183], "#f6f2ea"], ["head", [0.07, 0.03, 0.025], [0, 0.07, -0.195], "#c8283a"], ["head", [0.07, 0.025, 0.025], [-0.09, 0.22, -0.195], "#2a2024"], ["head", [0.07, 0.025, 0.025], [0.09, 0.22, -0.195], "#2a2024"]],
  flour: k => [["head", [0.06, 0.05, 0.02], [-0.12, 0.13, -0.185], "#f4f0e6"], ["head", [0.05, 0.04, 0.02], [0.1, 0.27, -0.185], "#f4f0e6"], ["head", [0.08, 0.06, 0.02], [0.13, 0.12, -0.185], "#f4f0e6"]],
  freckles: k => [-1, 1].flatMap(s => [[0.08, 0.13], [0.13, 0.15], [0.11, 0.1]].map(([x, y]) => ["head", [0.02, 0.02, 0.02], [s * x, y, -0.185], shade(k.skin, -0.3)])),
};

/** Small personal things, each a function of the colours, added on top of the outfit. They make two people in one outfit differ. */
export const QUIRKS = {
  freckles: PAINTS.freckles,
  signet_ring: k => [["armL", [0.045, 0.045, 0.045], [0.055, -0.355, -0.07], "#f0c840"]],
  pearls: k => [["body", [0.26, 0.03, 0.03], [0, 0.4, -0.18], "#f4f0e8"], ["body", [0.04, 0.04, 0.03], [0, 0.37, -0.2], "#f4f0e8"], ["body", [0.04, 0.04, 0.03], [-0.07, 0.385, -0.195], "#f4f0e8"], ["body", [0.04, 0.04, 0.03], [0.07, 0.385, -0.195], "#f4f0e8"]],
  pipe: k => [["head", [0.05, 0.04, 0.14], [0.08, 0.07, -0.27], k.wood], ["head", [0.07, 0.08, 0.07], [0.08, 0.1, -0.34], k.wood]],
  flower_behind_ear: k => [["head", [0.06, 0.06, 0.06], [-0.24, 0.27, -0.03], k.trim], ["head", [0.03, 0.03, 0.03], [-0.25, 0.27, -0.03], "#f4e070"]],
  earring: k => [["head", [0.03, 0.06, 0.03], [0.235, 0.12, 0], "#e8c040"]],
  scar: k => [["head", [0.02, 0.12, 0.02], [-0.12, 0.2, -0.185], "#b07060"]],
  bandage: k => [["head", [0.1, 0.06, 0.025], [0.12, 0.12, -0.187], "#f0e8d8"]],
  knee_patch: k => [["legL", [0.1, 0.1, 0.025], [0, -0.17, -0.12], k.accent]],
  pocket_watch: k => [["body", [0.02, 0.14, 0.02], [0.1, 0.12, -0.175], "#e8c040"], ["body", [0.06, 0.06, 0.025], [0.1, 0.05, -0.175], "#e8c040"]],
  ink_fingers: k => [["armR", [0.15, 0.06, 0.17], [0, -0.35, 0], "#2a2a50"]],
  sailor_tattoo: k => [["armR", [0.145, 0.07, 0.165], [0, -0.18, 0], "#3a5a8a"]],
  feather_in_hat: k => [["head", [0.03, 0.22, 0.05], [0.2, 0.5, 0.0], k.trim], ["head", [0.03, 0.08, 0.06], [0.22, 0.62, 0.02], k.trim]],
  bright_socks: k => [["legL", [0.21, 0.07, 0.23], [0, -0.26, 0], "#e04a8a"], ["legR", [0.21, 0.07, 0.23], [0, -0.26, 0], "#4ac0d0"]],
  rosy_cheeks: k => [-1, 1].map(s => ["head", [0.07, 0.05, 0.02], [s * 0.14, 0.13, -0.185], "#e8908a"]),
  kerchief_pocket: k => [["body", [0.07, 0.07, 0.025], [-0.14, 0.33, -0.175], k.accent]],
  spectacle_chain: k => [["head", [0.01, 0.2, 0.01], [-0.19, 0.12, -0.18], k.metal]],
  tiny_cup: k => [["armL", [0.08, 0.07, 0.08], [0, -0.37, -0.13], "#f4f0ea"], ["armL", [0.07, 0.01, 0.07], [0, -0.335, -0.13], "#6a4a2a"]],
  wooden_leg: k => [["legL", [0.1, 0.22, 0.1], [0, -0.29, 0], k.wood], ["legL", [0.12, 0.04, 0.12], [0, -0.4, -0.01], k.belt]],
  ear_trumpet: k => [["head", [0.04, 0.04, 0.1], [-0.27, 0.2, -0.04], k.metal], ["head", [0.1, 0.1, 0.03], [-0.27, 0.2, -0.1], k.metal]],
};
