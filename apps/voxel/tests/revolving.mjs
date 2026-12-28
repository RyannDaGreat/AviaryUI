// Revolving door without a browser: a body that walks straight through the drum with forward held gets through in a few seconds, from every
// door phase, both directions and off the middle line. The door's own code runs as it is (multiblock/manager.js updateSpins and boxes) on a stub game,
// the body moves with physics.moveBody. Before the wings carried bodies, a straight walk was swept back out of the drum and never got through.
// Usage: node tests/revolving.mjs   (from apps/voxel; exit code 1 when a walk does not get through)
import {ID} from "../src/game/blocks.js";
import {partsOf, KINDS, multiblockInfo} from "../src/game/multiblock/define.js";
import {MultiBlocks} from "../src/game/multiblock/manager.js";
import {moveBody} from "../src/game/physics.js";
import {PLAYER} from "../src/game/player.js";

/** Floor height, step (s), longest walk (s), start distance before the middle (blocks), distance past the middle that counts as through (blocks). */
const FLOOR = 40, DT = 1 / 60, LIMIT_S = 8, APPROACH = 2.2, THROUGH = 2;
/** Door phases (degrees; the wings repeat every 90), sideways offsets from the middle line (blocks). */
const PHASES_DEG = [0, 30, 60], OFFSETS = [-0.4, 0, 0.4];
/** The door's anchor cell; facing 0 has its passage along z, facing 1 along x. */
const ANCHOR = [10, FLOOR, 10], FACINGS = [{facing: 0, axis: 2}, {facing: 1, axis: 0}];
const KIND = KINDS.get("door_revolving");

/**
 * Command. Walks a body through a revolving door and returns the seconds it took, or Infinity when it never got through within LIMIT_S.
 *
 * @param {number} facing @param {number} axis - passage axis (0 x, 2 z) of that facing
 * @param {number} phaseDeg - the wings' angle at the start
 * @param {number} dir - 1 or -1: the side the walk starts on
 * @param {number} offset - sideways offset from the middle line
 * @returns {number}
 */
function walk(facing, axis, phaseDeg, dir, offset) {
  const cells = {};
  for (const [x, y, z, id] of partsOf("door_revolving", ...ANCHOR, facing, 0, 0)) cells[`${x},${y},${z}`] = id;
  const body = {x: 0, y: FLOOR, z: 0, w: PLAYER.width, h: PLAYER.height, vx: 0, vy: 0, vz: 0, onGround: true};
  const world = {getBlock: (x, y, z) => cells[`${x},${y},${z}`] ?? (y < FLOOR ? ID.stone : 0), animBoxes: null};
  const mb = Object.create(MultiBlocks.prototype);
  Object.assign(mb, {g: {world, player: {body}, mobs: {list: []}}, anims: new Map(), specials: new Map(), cellAnim: new Map()});
  mb.addSpecial(KIND, ANCHOR, multiblockInfo(cells[ANCHOR.join(",")]));
  const door = [...mb.specials.values()][0];
  door.angle = phaseDeg * Math.PI / 180;
  world.animBoxes = (lo, hi, out) => mb.boxes(lo, hi, out);
  const mid = [ANCHOR[0] + 1.5, ANCHOR[2] + 1.5], along = axis === 0 ? 0 : 1, across = 1 - along;
  body[axis === 0 ? "x" : "z"] = mid[along] + dir * APPROACH;
  body[axis === 0 ? "z" : "x"] = mid[across] + offset;
  for (let t = 0; t < LIMIT_S; t += DT) {
    mb.updateSpins(DT);
    const v = -dir * PLAYER.walk;
    body.vx = axis === 0 ? v : 0; body.vz = axis === 2 ? v : 0;
    moveBody(world, body, body.vx * DT, 0, body.vz * DT, {step: PLAYER.stepHeight});
    if (((axis === 0 ? body.x : body.z) - mid[along]) * dir < -THROUGH) return t;
  }
  return Infinity;
}

let walks = 0, stuck = 0, slowest = 0;
for (const {facing, axis} of FACINGS) for (const phase of PHASES_DEG) for (const dir of [1, -1]) for (const offset of OFFSETS) {
  const t = walk(facing, axis, phase, dir, offset);
  walks++;
  if (t === Infinity) { stuck++; console.log(`FAIL facing ${facing} phase ${phase} dir ${dir} offset ${offset}: not through in ${LIMIT_S} s`); } else slowest = Math.max(slowest, t);
}
console.log(`${walks} walks, ${stuck} never got through, slowest ${slowest.toFixed(2)} s`);
process.exitCode = stuck ? 1 : 0;
