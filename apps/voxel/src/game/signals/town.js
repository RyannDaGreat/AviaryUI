/**
 * Decor for towns: outside every gate stands a sign post and a banner post, and two flower pots flank the road. Only decor blocks are placed here
 * (signs, banners, pots keep no facing of their own beyond the block id, so they survive world generation); the runtime fills in their text and colours
 * when the column arrives (defaults.js). Part blocks (lamps, levers) are NOT generated: the light net reads their facing from the player's look.
 */
import {ID} from "../blocks.js";
import {ruleApplies, NAMED_GATE} from "../signs/rule.js";

/** Cells outward of the gate for the posts and for the pots, and the sideways offset of all of them (the road is 3 wide: its edge is at 1). */
const POST_OUT = 2, POT_OUT = 3, SIDE = 2;
const FACING_OF = {"0,-1": "n", "1,0": "e", "0,1": "s", "-1,0": "w"};

/**
 * Query. The parts a town adds for its signs, banners and pots (the shape planTown's other parts have).
 *
 * @param {{L: number, gates: Array<{x: number, z: number, dx: number, dz: number}>}} town - L is the ground level, gates see town.js `planTown`
 * @returns {Array<{rect: number[], draw: (b: object) => void}>}
 *
 * @example signalTownParts({L: 40, gates: [{x: 0, z: 0, dx: 0, dz: -1}]}).length // 1
 */
export function signalTownParts({L, gates, name}) {
  return gates.map((g, n) => ({
    rect: [g.x - 6, g.z - 6, g.x + 6, g.z + 6],
    draw: b => drawGateDecor(b, g, L, ruleApplies(b.era) ? (n === NAMED_GATE ? name.toUpperCase() : null) : undefined),
  }));
}

/**
 * Command. Writes the decor of one gate. A cell only gets its block when the ground below is solid and the cell is air (the stub of a street
 * ends in terrain that is not always flat); `b.get` returns -1 outside the column, so another column draws that cell.
 */
function drawGateDecor(b, {x, z, dx, dz}, L, signName) {
  const face = FACING_OF[`${dx},${dz}`], side = [-dz, dx];
  const at = (out, s) => [x + dx * out + side[0] * s, z + dz * out + side[1] * s];
  const put = ([px, pz], id) => { const ok = b.get(px, L, pz) > 0 && b.get(px, L + 1, pz) === 0; if (ok) b.set(px, L + 1, pz, id); return ok; };
  // before ERA_SIGNS every gate has a sign post (its words are random, defaults.js); later a town names itself at one gate and the other gates have none (signs/rule.js)
  if (signName !== null) {
    const [px, pz] = at(POST_OUT, -SIDE);
    if (put([px, pz], ID[`sign_post_${face}`]) && signName !== undefined) b.spawn("@prop", px, L + 1, pz, {prop: "sign_text", lines: [signName]});
  }
  put(at(POST_OUT, SIDE), ID[`banner_post_${face}`]);
  put(at(POT_OUT, -SIDE), ID.flower_pot);
  put(at(POT_OUT, SIDE), ID.flower_pot);
}
