/**
 * Rib Halls (owner msg 301: "so many lame underground areas that don't really feel special"; it was a lava sea with basalt arches). Now it is the inside of something dead and enormous: a calm
 * lava sea with the Great Beast lying on its back over it, and white ribs of bone everywhere else.
 *
 *  - Landmark: the Great Beast (rib_geom.js), one at the middle of every lens. A spine road of bone on vertebra pillars runs 150 blocks over the lava from a thin tail to a skull with red eyes. Ribs
 *    arch over the road every seven blocks, 30 high, joined by a ridge of bone. Two lungs and a stomach of sinew hang on the sides, with doors onto the road, and at the middle of the road the heart
 *    stands on a dais, a mass of glowing muscle with arteries up to the ridge. You can see its red light from across the cavern.
 *  - Mechanic: the heartbeat (heartbeat.js). The heart still beats, a thump you can hear and feel from far off, with red motes from it. The Rib Warden that keeps it takes double damage just after a
 *    thump and half the rest of the beat, so the way to win is to wait for the beat, hit, step back. A hoard chest lies in the skull.
 *  - Creature: the Rib Warden (bestiary/underground/ribwarden.js). Drops Warden Ribs; three and some sinew make a Rib Cuirass.
 *  - Sound: the bed `rib_heart` (wind across the ribs, the groan of the beast); the thump is the heart's own.
 * Cost class 2D for the sea and the ribs (Underworld numbers per column); the beast is written only into windows that hold part of it, and each cell of it is a pure function of the seed and the cell.
 */
import {ID} from "../../blocks.js";
import {CS, colIndex} from "../../constants.js";
import {SEA_Y} from "../underworld.js";
import {AIR} from "./kit.js";
import {RIB, UW_WIDE_GROUP, uwPlace} from "./uwkit.js";
import {towardNumbers} from "./uwregions.js";
import {lensPlan, nearColumn, planOf} from "./lens_kit.js";
import {put} from "./nook_props.js";
import {warpFor, warpedOrigin} from "./field.js";
import {beastHeading, beastFrame, beastBlock, ROAD, SKULL, HEART} from "./rib_geom.js";

/** The numbers the Underworld takes on in the Rib Halls (underworld.js): more sea than land (higher is less land, so the beast has open lava under it), arches everywhere, ribs in many bands. */
const NUMBERS = {land: 0.5, arches: 1, spires: 0.1, ribs: [6, 10]};
/**
 * The lens: radius range (blocks), and `first`. The beast is 190 blocks long and needs the ground round its middle, and the old region (radius 250 to 600, last in priority) was
 * almost all covered by the Ash Dunes and the others, so no middle was ever the region's own. Now the lens is smaller and wins where lenses meet (field.js `first`).
 */
const BEAST_LENS = [150, 240], PLACE_FIRST = true;
/** The mask code of lava (deep/shape.js LAVA; a biome module must not import shape.js, tests/deep_ash_delta.mjs checks that the codes agree). */
const LAVA = 2;
/** Share of the region's own ribs that are sinew, not bone. */
const SINEW_SHARE = 0.1;
/** How far (blocks) from the heart a window can hold part of the beast: the skull's far edge and a margin. */
const REACH = ROAD.skull + SKULL.size[0] + 2;
/** Where the Rib Warden stands (u, v in the beast's frame: on the dais beside the heart) and where the hoard chest stands (the middle of the skull). */
const WARDEN_AT = [6, 0], CHEST_AT = [SKULL.u, 0];
/** Places probes: the road this far (blocks) either side of the heart, along u, and this far off its axis (so a probe stands beside the ridge of bone that runs over it). */
const PROBE_U = [-14, 14], PROBE_V = 2.5;
/** Lowest and highest sea-relative y a beast cell can have; the lowest is the sea bed (pillars end on rock, never past it). */
const REL_TOP = 40;

/** Pure function. The world cell (floor) at the middle of a lens's beast: its heart. @example heartCell({x: 10.7, z: -3.2}) // {x: 10, z: -4} */
export const heartCell = lens => ({x: Math.floor(lens.x), z: Math.floor(lens.z)});

/**
 * Pure function. The world position of a cell of the beast's own frame (u along the spine, v across it), at the middle of its cell.
 *
 * @param {{x: number, z: number}} heart - heartCell @param {number} heading @param {number} u @param {number} v
 * @returns {{x: number, z: number}}
 * @example beastToWorld({x: 0, z: 0}, 0, 5, 2) // {x: 5.5, z: 2.5}
 */
export const beastToWorld = (heart, heading, u, v) => ({x: heart.x + 0.5 + u * Math.cos(heading) - v * Math.sin(heading), z: heart.z + 0.5 + u * Math.sin(heading) + v * Math.cos(heading)});

/**
 * Command. Writes the part of a beast that lies in the window of a chunk column: every cell whose frame cell has a block, written into air and lava only (never over rock), and the warden and
 * chest of the beast when their cell lies in the window.
 */
function drawBeast(env, lens) {
  const {w, wy0, wy1, x0, z0} = env, heart = heartCell(lens), heading = beastHeading(lens.h);
  if (!nearColumn(x0, z0, CS, heart.x, heart.z, REACH)) return;
  const top = Math.min(wy1 - 2, SEA_Y + REL_TOP);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const {u, v} = beastFrame(x0 + x + 0.5 - (heart.x + 0.5), z0 + z + 0.5 - (heart.z + 0.5), heading);
    if (u < ROAD.tail - 1 || u > REACH || Math.abs(v) > 28) continue;
    for (let y = wy0 + 1; y <= top; y++) {
      const key = beastBlock(u, v, y - SEA_Y);
      if (key === null) continue;
      const c = env.code(x, y, z), i = colIndex(x, y - wy0, z);
      if (c === AIR && w[i] === 0 || c === LAVA) w[i] = ID[key];
    }
  }
  const at = (u, v) => beastToWorld(heart, heading, u, v), floor = SEA_Y + ROAD.high + 1;
  const warden = at(...WARDEN_AT), chest = at(...CHEST_AT);
  if (warden.x >= x0 && warden.x < x0 + CS && warden.z >= z0 && warden.z < z0 + CS) env.spawns.push({kind: "rib_warden", x: warden.x, y: floor, z: warden.z});
  put(env, Math.floor(chest.x) - x0, floor, Math.floor(chest.z) - z0, ID.hoard_chest);
}

export const RIB_HALLS = {
  id: "rib_halls", name: "Rib Halls", layer: "underworld", danger: 2, place: {...uwPlace(BEAST_LENS, UW_WIDE_GROUP.id), first: PLACE_FIRST},
  /** Pure function. The underworld numbers of a column (column.js underworldBiome), blended in by w. */
  uw: (u, w) => towardNumbers(u, w, NUMBERS),
  /**
   * Pure function. The ribs and spires of the region are bone, with an odd one of sinew (paint.js): they were basalt.
   *
   * @example RIB_HALLS.wall({r: 0.5, y: 0}, RIB) === ID.bone_block // true
   * @example RIB_HALLS.wall({r: 0.05, y: 0}, RIB) === ID.sinew // true
   * @example RIB_HALLS.wall({r: 0.5, y: 0}, 4) // 0 (islands keep the layer's own rock)
   */
  wall: (c, code) => code === RIB ? (c.r < SINEW_SHARE ? ID.sinew : ID.bone_block) : 0,
  innerAt: (code) => code === RIB ? "bone_block" : null,
  plan: lensPlan("rib_halls"),
  /** Command. The Great Beast at the middle of each lens. */
  decorateColumn(env) {
    for (const lens of planOf(env, "rib_halls")?.lenses ?? []) drawBeast(env, lens);
  },
  /** Query. The columns Places tries first: on the road either side of the heart (the lens is warped, so the middle is the warped origin of the blob). */
  probes: ({blob, seed}) => {
    const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z), heart = heartCell({x: cx, z: cz}), heading = beastHeading(blob.h);
    return PROBE_U.map(u => { const p = beastToWorld(heart, heading, u, PROBE_V); return [Math.floor(p.x), Math.floor(p.z)]; });
  },
  /** Query (generates blocks). A spot is good when the lens has its heart (the heart tissue stands at the middle of the beast). */
  spot: (w, x, y, z, {blob, seed}) => { const [cx, cz] = warpedOrigin(warpFor(seed), blob.x, blob.z), h = heartCell({x: cx, z: cz}); return w.getBlock(h.x, SEA_Y + HEART.y, h.z) === ID.heart_tissue; },
  /** Query. What a visitor looks at on arrival: the heart. */
  lookAt: ({blob, seed}) => { const [x, z] = warpedOrigin(warpFor(seed), blob.x, blob.z); return {x, z}; },
  fog: [0.090, 0.026, 0.012],
  bed: "rib_heart",
  blurb: "The inside of something dead and enormous. A road of bone runs over the lava between ribs as tall as houses, past lungs of sinew, to a heart that still beats and the Rib Warden that keeps it.",
  inspect: [
    "A rib of bone, as thick as a tree, arching over the road and out of reach.",
    "Sinew, grey-pink, stretched taut between two bones. It hums a little.",
    "Far down the road, something red lights the ribs from below, once every few seconds.",
    "A skull the size of a house, with two red eyes. The mouth is open.",
  ],
};
