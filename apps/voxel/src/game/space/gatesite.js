/**
 * Ancient ring gates on the cube worlds (owner msg 289, gates289 part 4): a rare site of space/moonsites.js's site system, kind "gate". A whole ring of Gate Ring
 * blocks stands on a worn paved plaza with a Gate Dialer beside it, two broken pillars, rubble and a lit post at each end: the same ruin the home world has
 * (structures/gateruin.js), here a stamp in the site's own frame (+du east, +dv south) that the chart turns with the site (moonsites.js `siteBlocks`). The ring
 * stands in the plane dv = 0 and faces north and south; the gate finder (gates/frame.js) reads the blocks in either axis, so a site turned by the chart still works.
 * The gate works: right click the dialer and pick a world.
 *
 * Which worlds hold gates is the World Profile's `structure:gate_site` (universe/profiles.js); the plan is a hash roll per face quarter. On the Moon only a quarter
 * its hardware plan leaves empty can hold one. Pure functions only (no DOM, no three.js): the world workers and the node tests import them.
 */
import {hash3} from "../noise.js";
import {RING_CELLS, DIALER_A} from "../gates/frame.js";

/** The site kind, as moonsites.js and terrain.js name it. */
export const GATE_KIND = "gate";
/** The site's size as the Moon hardware kinds give theirs (moonsites.js SITE_KINDS): the land is level out to `flat` blocks from the middle, blends back over `blend`, and may differ by `range` over the flat part. The plaza reaches 7 blocks. */
export const GATE_SPEC = {flat: 10, blend: 12, range: 4, label: "Ancient ring gate"};
/** One face quarter in this many holds a gate (24 quarters in a world: a few per world, never wallpaper), and the hash salts of the roll and the paving. */
export const GATE_ONE_IN = 6, SALT_ROLL = 0x6d36, SALT_PAVING = 0x6d37;
/** The paved plaza: cells from the middle [du0, dv0, du1, dv1]; the polished apron under the ring; one paving block in this many is mossy, one in this many missing. */
const PLAZA = [-7, -7, 7, 6], APRON = {du: 3, dv: 1}, MOSS_ONE_IN = 4, GAP_ONE_IN = 14;
/** Broken pillars: [du, dv, blocks standing]; posts with a light at each end of the ring's plane: du. */
const PILLARS = [[-5, -3, 3], [5, 3, 2], [-6, 4, 1]], LAMP_POSTS = [-6, 6];
/** Cells past the apron's polished floor under the lintel row: the ring's feet stand on the plaza (du). */
const FEET = [-2, 2];

/**
 * Pure function. Whether a face quarter holds a gate site (before the land is asked whether it suits one).
 *
 * @param {number} seed - the world's integer seed
 * @param {number} face - 0..5
 * @param {number} quarter - 0..3
 * @returns {boolean}
 * @example typeof rollsGate(7, 2, 0) // "boolean"
 * @example [...Array(24).keys()].filter(i => rollsGate(7, i >> 2, i & 3)).length < 10 // true (a few of 24 quarters)
 */
export const rollsGate = (seed, face, quarter) => hash3(seed, face, quarter, SALT_ROLL) % GATE_ONE_IN === 0;

/**
 * Command. Draws the gate ruin into a stamp (moonsites.js `drawing()`: `put(du, dy, dv, key)`, `fill(...)`): dy 0 is the flattened ground, the plaza.
 *
 * @param {{put: Function, fill: Function}} s
 */
export function gateRuin(s) {
  const [du0, dv0, du1, dv1] = PLAZA;
  for (let dv = dv0; dv <= dv1; dv++) for (let du = du0; du <= du1; du++) {
    const apron = Math.abs(du) <= APRON.du && Math.abs(dv) <= APRON.dv, h = hash3(du, dv, 0, SALT_PAVING);
    if (!apron && h % GAP_ONE_IN === 0) continue; // a gap: the ground shows
    s.put(du, 0, dv, apron ? "polished" : h % MOSS_ONE_IN === 0 ? "mossy_brick" : "stone_brick");
  }
  for (const [a, row] of RING_CELLS) s.put(a, row, 0, "gate_ring");
  for (const a of FEET) s.put(a, 0, 0, "gate_ring");
  s.fill(-1, 0, 0, 1, 0, 0, "polished");
  s.put(DIALER_A, 1, 0, "gate_dialer");
  for (const [du, dv, stand] of PILLARS) {
    for (let dy = 1; dy <= stand; dy++) s.put(du, dy, dv, "pillar");
    s.put(du, stand + 1, dv, "mossy_brick"); s.put(du + (du < 0 ? 1 : -1), 1, dv, "rubble");
  }
  for (const du of LAMP_POSTS) { s.put(du, 1, 0, "pillar"); s.put(du, 2, 0, "lumen"); }
}
