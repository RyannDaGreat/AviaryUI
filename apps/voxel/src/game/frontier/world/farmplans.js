/**
 * The farmer's plans on the rig (rigplan.js): fetch a tool from the rack outside the field's gate, plough, reap or sow with it so that its head is on the soil of the cell, hang it back, lift a cut
 * sheaf from the ground in both arms, carry it to the stack and lay it on the stack. farmround.js lays these out as the steps of a stretch (rounds.js); `planOfTimeline` turns a stretch's timeline
 * into ONE plan, so the figure, the things in the hands and the sounds all follow the same seconds as the field's blocks (farmfx.js).
 *
 * Glossary: rack = the rail outside the gate (rigthings.js rackOf; the same cell as places.js's painted tool post) where a farmer's hoe, scythe and seed bag hang, four pegs to a farmer;
 * stand = where the feet are for a step; head = the working end of a tool (the hoe's blade, the scythe's blade, the bag's spout); stack = the rick of sheaves by the gate (rigpile.js), one sheaf a unit of the town's grain.
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {rackOf, frontageOf, lyingAt, PEGS_PER_CELL} from "./rigthings.js";
import {rickOf, slotOf, rowsWithin, RICK_STACKS, RICK_COURSES, RICK_SIDE, COLUMN_STEP} from "./rigpile.js";
import {faceYaw, stationAt, LIFT_STAND} from "./woodplans.js";
import {thingOf, THINGS, hitTimes, TAKE_SECONDS} from "./rigacts.js";
import {stepSeconds, lineOf, TURN_SECONDS} from "./rigplan.js";
import {levelOf} from "./paint.js";

/** The tool each field op is done with, and the order tools hang in on a farmer's four pegs. */
export const OP_TOOL = {plough: "hoe", reap: "scythe", sow: "seedbag"};
export const TOOL_PEGS = ["hoe", "scythe", "seedbag"];
/** Strokes of each op on one cell (the cell changes on the last: its blow lands, the sound plays on every blow). Not approved by owner. */
export const OP_STROKES = {plough: 2, reap: 2, sow: 1};
/** The styles (strikes.js) of the ops, the sounds [name, volume] of a blow (sfx/town.js recordings and the dig sounds), and of a sheaf laid on the stack. */
export const OP_STYLE = {plough: "hoe", reap: "reap", sow: "sow"};
export const OP_SOUND = {plough: ["dig_dirt", 0.3], reap: ["town_scythe", 1], sow: ["town_sow", 1]};
/** The puff at a landed blow, per op: soil from the hoe, seed from the bag, chaff from the scythe. rgb 0..1, speed in blocks/s, life in seconds. Invented, not approved by owner. */
export const PUFF = {
  plough: {rgb: [0.42, 0.3, 0.18], count: 16, speed: 1.6, size: 0.09, life: 0.6, gravity: 7},
  sow: {rgb: [0.96, 0.85, 0.3], count: 18, speed: 1.2, size: 0.1, life: 0.7, gravity: 6},
  reap: {rgb: [0.85, 0.78, 0.3], count: 10, speed: 2, size: 0.08, life: 0.6, gravity: 5},
};
export const SHEAF_SOUND = ["crate_thump", 0.25];
/** Blocks above the soil of the plane the seed bag's spout is swung to (the seeds fall from there), and of the stubble the scythe cuts at. Not approved by owner. */
export const SEED_PLANE = 0.3, STUBBLE = 0.1;
/**
 * Where the head of each tool is when its blow lands, measured on four bodies (probe_farm.mjs; tests/rig_farm.mjs checks it again): blocks ahead of the feet, and to the person's right.
 * The farmer stands so that this is the middle of the cell.
 */
export const HEAD = {hoe: {ahead: 1.09, side: 0.2}, scythe: {ahead: 1.31, side: -0.65}, seedbag: {ahead: 0.87, side: 0.2}};

/** The way a farmer faces to work a cell: south (yaw 0 faces -z), along the furrow rows, so the head offsets of HEAD are measured straight ahead of and beside the person. */
const SOUTH = Math.PI;

/** Pure function. The key of a thing in the plans and on the stage: a tool of one farmer of one field. @example toolId({x0: 4, z0: 8}, 1, "hoe") // "farm:4,8:1:hoe" */
export const toolId = (lot, turn, tool) => `farm:${lot.x0},${lot.z0}:${turn}:${tool}`;

/** Pure function. The world y of the soles of a person on a field (its ground block's top). @example soilY({y: 40}) // 41 */
export const soilY = lot => levelOf(lot) + 1;

/**
 * Pure function. Where a farmer's tool hangs: the rack of the field's door with the pegs of farmer `turn` (the tool's grip is at the peg; hoe and scythe hang pole up).
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number} turn @param {string} tool - TOOL_PEGS entry
 * @returns {{rack: ReturnType<typeof rackOf>, place: {pos: number[], rot: number[]}}} place = the tool's world frame on its peg
 * @example pegOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}, 0, "hoe").place.rot[0] // 3.14159 (pole up)
 */
export function pegOf(lot, turn, tool) {
  const rack = rackOf(frontageOf(lot), turn * PEGS_PER_CELL + TOOL_PEGS.indexOf(tool), soilY(lot));
  return {rack, place: {pos: rack.peg, rot: [thingOf(tool) === "scythe" ? THINGS.scythe.holdRot.one_hand[0] : 0, rack.yaw, 0]}};
}

/** Pure function. The station of a person at a rack: standing where the tool is taken, facing the peg. */
export const rackStation = rack => ({x: rack.stand[0], z: rack.stand[1], yaw: rack.yaw});

/**
 * Pure function. The centre of a crop cell, in blocks. @param {{x: number, z: number}} cell @example centreOf({x: 2, z: 4}) // [2.5, 4.5]
 */
export const centreOf = cell => [cell.x + 0.5, cell.z + 0.5];

/**
 * Pure function. Where a farmer stands to work a cell with a tool: in the furrow north of it, facing south, so that the tool head's measured place (HEAD) is the cell's middle.
 * @param {{x: number, z: number}} cell @param {string} tool @returns {number[]} [x, z]
 * @example standFor({x: 2, z: 4}, "hoe") // [2.7, 3.41]
 */
export function standFor(cell, tool) {
  const [cx, cz] = centreOf(cell), h = HEAD[tool];
  return [cx + h.side, cz - h.ahead]; // facing south (+z): ahead is +z, the person's right is -x
}

/**
 * Pure function. The step that strikes a cell: the farmer at `stand` works the cell's soil with the tool `strokes` times.
 * @param {string} op - OP_TOOL key @param {{x: number, z: number}} cell @param {number} ground - world y of the soil's surface @param {string} id - the tool's thing id
 * @returns {object} rigplan strike step
 */
export function strikeStep(op, cell, ground, id) {
  const tool = OP_TOOL[op], stand = standFor(cell, tool), plane = op === "sow" ? SEED_PLANE : op === "reap" ? STUBBLE : 0;
  return {kind: "strike", tag: op, sound: OP_SOUND[op], id, tool, strikes: OP_STROKES[op], st: {x: stand[0], z: stand[1], yaw: SOUTH}, style: OP_STYLE[op], surface: {n: [0, 1, 0], d: ground + plane}};
}

/** Blocks from the cell's near (north) edge to the middle of the cut sheaf: it is gathered to the edge, so the person lifting it stands in the furrow and not on a crop. Not approved by owner. */
const SHEAF_EDGE = 0.2;

/** Pure function. Where the cut sheaf of a cell lies, [x, z]. @example sheafSpot({x: 2, z: 4}) // [2.5, 4.2] */
export const sheafSpot = cell => [cell.x + 0.5, cell.z + SHEAF_EDGE];

/** Pure function. The world place of a sheaf lying on a cell: along x (across a person standing north of it), turned so that the hand grips are the right way round for that person (who faces south). */
export const sheafOnCell = (cell, ground) => lyingAt("sheaf", sheafSpot(cell), ground, Math.PI);

/** Pure function. The step that lifts the sheaf lying on a cell into both arms: the person stands LIFT_STAND north of it, in the furrow (it is then ahead of the feet where every body reaches it). */
export const gatherStep = (cell, ground, id) => {
  const [sx, sz] = sheafSpot(cell);
  return {kind: "take", tag: "gather", id, thing: "sheaf", hold: "two_hands", place: sheafOnCell(cell, ground), st: stationAt([sx, sz - LIFT_STAND], [sx, sz])};
};

const ALONG = {n: [1, 0], s: [1, 0], e: [0, 1], w: [0, 1]};
/** The faces in the order round the lot (clockwise from north). */
const FACES = ["n", "e", "s", "w"];
/** Cells of clear ground round a field lot that are the field's own: the margin the painter clears (paint.js: the lot's box grows by one on every side; lanes are two wide, so a neighbour's margin never overlaps it). Technical: beyond it the ground is a lane, another lot's margin or a road. */
const MARGIN = 1;
/** Cells along the doorstep row, from the door, where a person walks in and out (the door, and one each side) and the rack stands (three along the other way): no stack stands there. */
const GATE_CLEAR = 1;

/**
 * Pure function. The places on a field's own ground where its farmers' sheaves are stacked: the doorstep row beside the gate first, then the margin along each of the other three sides, each a rick (rigpile.js) leaning
 * on the fence, as many stacks to a row as the strip holds, as many rows as the margin is deep (rowsWithin). A place is full before the next is used; when all are full the field has no more clear ground (nothing is stacked over a path, fence, crop or another lot).
 * @param {{face: string, x0: number, z0: number, x1: number, z1: number}} lot
 * @returns {Array<{rick: ReturnType<typeof rickOf>, capacity: number}>} `rick.columns` = stacks to a row; capacity = pieces the place holds
 * @example stackPlaces({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}).map(p => p.capacity) // [12, 42, 42, 42] (the gate side has two stacks' room beside the gate; the others seven)
 */
export function stackPlaces(lot) {
  const front = frontageOf(lot), ground = soilY(lot), rows = rowsWithin(MARGIN), mid = [Math.floor((lot.x0 + lot.x1) / 2), Math.floor((lot.z0 + lot.z1) / 2)];
  const centreOf = {n: [mid[0], lot.z0 - MARGIN], s: [mid[0], lot.z1 + MARGIN], e: [lot.x1 + MARGIN, mid[1]], w: [lot.x0 - MARGIN, mid[1]]};
  const order = [front.face, ...[1, 2, 3].map(i => FACES[(FACES.indexOf(front.face) + i) % FACES.length])];
  return order.map(face => {
    const along = ALONG[face], gate = face === front.face, run = gate ? (lot.x1 - lot.x0 + 1 - 1 - 2 * GATE_CLEAR) / 2 : lot.x1 - lot.x0 + 1; // cells of strip: beside the gate, the half of the side left when the door and its neighbours are kept clear
    const columns = Math.min(RICK_STACKS, Math.floor(run / COLUMN_STEP)), shift = gate ? GATE_CLEAR + 1 + (run - 1) / 2 : 0; // the gate side's place stands on the run of cells after the door's neighbour
    const cell = gate ? [front.door[0] + along[0] * shift, front.door[1] + along[1] * shift] : centreOf[face];
    const rick = {...rickOf({face, door: [cell[0] - along[0] * RICK_SIDE, cell[1] - along[1] * RICK_SIDE]}, ground), columns};
    return {rick, capacity: columns * rows * RICK_COURSES};
  });
}

/** Pure function. The pieces all the places of a field hold together. @example stackCapacity({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}) // 138 */
export const stackCapacity = lot => stackPlaces(lot).reduce((sum, p) => sum + p.capacity, 0);

/**
 * Pure function. Where a field's n-th sheaf of a farmer lies. The farmers of a field fill the places together, turn and turn about (the farmer's n-th sheaf is the field's piece `turn + farmers * n`), so no
 * stack is one farmer's alone. Null when that piece is past the clear ground (every place is full).
 * @param {object} lot @param {number} turn @param {number} farmers @param {number} n - the farmer's own sheaf number, 0-based
 * @returns {ReturnType<typeof slotOf>|null}
 * @example stackSlot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}, 0, 1, 0).place.pos // [5.575, 41.155, 7.44] (the first sheaf: beside the gate, to the right of the door at x 3.5, against the fence at z 7)
 * @example stackSlot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}, 0, 1, 138) // null (the field's ground is full)
 */
export function stackSlot(lot, turn, farmers, n) {
  let piece = turn + farmers * n;
  for (const {rick, capacity} of stackPlaces(lot)) { if (piece < capacity) return slotOf(rick, piece, "sheaf"); piece -= capacity; }
  return null;
}

/**
 * Pure function. How many of a farmer's `count` sheaves have a place on the field's ground (the rest do not show: every place is full).
 * @example stacked({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}, 0, 2, 1000) // 69
 */
export const stacked = (lot, turn, farmers, count) => Math.min(count, Math.max(0, Math.ceil((stackCapacity(lot) - turn) / farmers)));

/** Pure function. The step that lays a farmer's n-th sheaf on the stack: the person stands before the slot facing the wall and puts it down there. Null when the ground is full. */
export function stackStep(lot, turn, farmers, n, id) {
  const slot = stackSlot(lot, turn, farmers, n);
  return slot && {kind: "put", tag: "stack", sound: SHEAF_SOUND, id, thing: "sheaf", hold: "two_hands", place: slot.place, st: {x: slot.stand[0], z: slot.stand[1], yaw: slot.yaw}};
}

/**
 * Pure function. The step that lifts a farmer's n-th sheaf (the top of the stack) off the stack in both arms: the person stands before the slot facing the wall.
 * @param {object} lot @param {number} turn @param {number} farmers @param {number} n - the farmer's own sheaf number, 0-based @param {string} id - the sheaf's id in the plan
 * @returns {object|null} null when that sheaf has no place (it was never laid)
 */
export function unstackStep(lot, turn, farmers, n, id) {
  const slot = stackSlot(lot, turn, farmers, n);
  return slot && {kind: "take", tag: "unstack", id, thing: "sheaf", hold: "two_hands", place: slot.place, st: {x: slot.stand[0], z: slot.stand[1], yaw: slot.yaw}};
}

/**
 * Pure function. The step that lays a sheaf on the plinth of the town's grain pile (marketcarry.js pileSpot); the sheaf is gone into the pile once the hand opens (the pile is drawn from the stock).
 * @param {{stand: number[], yaw: number, place: object}} spot @param {string} id @returns {object}
 */
export const deliverStep = (spot, id) => ({kind: "put", tag: "deliver", sound: SHEAF_SOUND, id, thing: "sheaf", hold: "two_hands", place: spot.place, st: {x: spot.stand[0], z: spot.stand[1], yaw: spot.yaw}, consumed: true});

/** Pure function. The id of the sheaf a farmer carries from the stack to the town's pile: the stack's n-th. */
export const carriedId = (lot, turn, n) => `carry:${lot.x0},${lot.z0}:${turn}:${n}`;

/** Pure function. The step that takes a tool from its peg. */
export const fetchStep = (lot, turn, tool) => { const {rack, place} = pegOf(lot, turn, tool); return {kind: "take", tag: "fetch", id: toolId(lot, turn, tool), thing: thingOf(tool), hold: "one_hand", place, st: rackStation(rack)}; };
/** Pure function. The step that hangs a tool back on its peg. */
export const stowStep = (lot, turn, tool) => { const {rack, place} = pegOf(lot, turn, tool); return {kind: "put", tag: "stow", id: toolId(lot, turn, tool), thing: thingOf(tool), hold: "one_hand", place, st: rackStation(rack)}; };

/**
 * Pure function. The things of the plans of a farmer's field: each tool on its peg (a tool is `model` = its TOOLS name).
 * @param {object} lot @param {number} turn @returns {Record<string, object>} plan objects
 */
export const toolObjects = (lot, turn) => Object.fromEntries(TOOL_PEGS.map(tool => [toolId(lot, turn, tool), {thing: thingOf(tool), model: tool, place: pegOf(lot, turn, tool).place, hold: "one_hand"}]));

/**
 * Pure function. The step of a person who stands at a station and does nothing (until the plan is replaced), `dur` seconds.
 * @param {{x: number, z: number, yaw: number}} st @param {number} dur @returns {object}
 */
export const restStep = (st, dur) => ({kind: "hold", st, dur});

/**
 * Pure function. The seconds a plan step takes (the turn to face the work, then the step itself).
 * @param {object} step - not a walk @returns {number}
 * @example seconds({kind: "take"}) // 1.8
 */
export const seconds = step => stepSeconds(step);

/**
 * Pure function. The moment, in seconds into a strike step, at which its last blow lands (the cell changes then).
 * @param {{strikes: number}} strike @returns {number}
 * @example lastHit({strikes: 1}) // 1.12 (the turn 0.4, the raise 0.5, the swing 0.22)
 */
export const lastHit = strike => TURN_SECONDS + hitTimes(strike.strikes).at(-1);

/**
 * Pure function. The yaw of the heading of the first moving leg of a path.
 * @param {number[]} from @param {number[][]} path @returns {number} yaw (0 faces -z)
 * @example headingOf([0, 0], [[0, -3]]) // 0
 */
export function headingOf(from, path) {
  let at = from;
  for (const p of path) { if (Math.hypot(p[0] - at[0], p[1] - at[1]) > 0) return faceYaw(at, p); at = p; }
  return 0;
}

/**
 * Pure function. One plan from the timeline of a stretch (rounds.js roundTimeline): the walks are the plan's walks (the same paths at the same pace), every act is the plan step its timeline step carries
 * (`step.rig = {step, objects}`; its seconds are the timeline step's own), and the things the steps name are the plan's things. A strike that cuts a sheaf loose (objects with `appearsAtThis`) makes
 * the sheaf exist from its last blow. The plan lasts exactly as long as the timeline's segments up to and including the first lap of the loop: a plan second is a stretch second.
 *
 * @param {{segs: object[]}} timeline @returns {{start: {x: number, z: number, yaw: number}, objects: Record<string, object>, steps: object[]}}
 */
export function planOfTimeline(timeline) {
  const steps = [], objects = {};
  let start = null;
  for (const seg of timeline.segs) {
    if (seg.kind === "walk") {
      start ??= {x: seg.from[0], z: seg.from[1], yaw: headingOf(seg.from, seg.path)};
      steps.push({kind: "walk", path: seg.path, speed: seg.len / seg.seconds});
      continue;
    }
    const rig = seg.step.rig;
    if (!rig) throw new Error(`farmplans: the ${seg.step.act} step has no rig plan step`);
    start ??= {x: rig.step.st.x, z: rig.step.st.z, yaw: rig.step.st.yaw};
    for (const [id, o] of Object.entries(rig.objects)) { const {appearsAtThis, ...rest} = o; objects[id] = appearsAtThis ? {...rest, hidden: true, appearsAtHit: steps.length} : rest; }
    steps.push(rig.step);
  }
  return {start, objects, steps};
}

/**
 * Pure function. How many of a stretch's sheaves are not yet laid on the stack `t` seconds in (not yet cut, lying on the ground, or in the arms): the stack shows the town's grain less these.
 * @param {{objects: Record<string, object>, steps: object[]}} plan - from planOfTimeline @param {number} t - seconds into the plan @returns {number}
 * @example pendingAt({start: {x: 0, z: 0, yaw: 0}, objects: {"sheaf:a": {}}, steps: []}, 5) // 1 (never laid: no put step)
 */
export function pendingAt(plan, t) {
  const line = lineOf(plan);
  return Object.keys(plan.objects).filter(id => id.startsWith("sheaf:") && !line.some(e => e.step.kind === "put" && e.step.id === id && t >= e.start + TURN_SECONDS + TAKE_SECONDS.open)).length;
}

/**
 * Pure function. How many sheaves the farmer's stack holds `t` seconds into a stretch's plan: what it held when the stretch began (`plan.base`), plus the sheaves laid on it so far (the hand has opened),
 * less the ones lifted off it to be carried to the town's pile (the hand has closed). The stack is drawn with this many.
 * @param {{base: number, steps: object[], start: object}} plan - from planOfTimeline, with the `base` farmround.js byDay gives @param {number} t - seconds into the plan @returns {number}
 * @example stackCountAt({base: 4, start: {x: 0, z: 0, yaw: 0}, objects: {}, steps: []}, 9) // 4
 */
export function stackCountAt(plan, t) {
  const line = lineOf(plan), done = (kind, tag, moment) => line.filter(e => e.step.kind === kind && e.step.tag === tag && t >= e.start + TURN_SECONDS + moment).length;
  return plan.base + done("put", "stack", TAKE_SECONDS.open) - done("take", "unstack", TAKE_SECONDS.close);
}

export {faceYaw};
