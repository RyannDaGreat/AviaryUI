/**
 * The airport at run time: the real, flyable aircraft that stand on it (AIRCRAFT in layout.js). Plan code runs in the world workers and cannot make assemblies, so the main thread makes
 * them here, once per visit, when the player is near: a biplane and a helicopter at the gates, a biplane in one hangar and a transport helicopter in the other, and at the flight
 * school a biplane tug with a glider hitched behind it (the scenic flight: fly the tug, the glider is let go by Q, see fleet/plane.js). The planes are the player's (`team: "player"`).
 * Any world seed: it does not depend on the universe seed, unlike the airbase (fleet/baseops.js).
 */
import {planAt} from "../structures.js";
import {PLANE_KIND, buildPlane, hitch} from "../fleet/plane.js";
import {AIRCRAFT, airYaw} from "./layout.js";
import {localToWorld, GRID} from "./site.js";

/** The airport is made when the player is within this many blocks (flat) of the pad's middle (the world loads about 150 round the player, the pad is 184 wide). */
const NEAR = 200;
/** A slot counts as taken when a plane is this close (blocks). */
const TAKEN = 6;
/** Cells round the player's that are searched for an airport: the plan anchor is up to 400 blocks outside its own cell. */
const CELL_RING = 1;

/** Pure function. The grid cell of a world position. @example cellOf(-1, 601) // [-1, 1] */
export const cellOf = (x, z) => [Math.floor(x / GRID.cell), Math.floor(z / GRID.cell)];

/** Pure function. The world slots of a plan's aircraft: {key, x, y, z, yaw, type, livery, glider}. y is one over the pad. @example aircraftSlots({x: 0, z: 0, rot: 0, L: 40}).length // 5 */
export const aircraftSlots = plan => AIRCRAFT.map(a => {
  const [x, z] = localToWorld(plan, a.u, a.v);
  return {key: `airport/${plan.x},${plan.z}/${a.key}`, x, y: plan.L + 1, z, yaw: airYaw(a.face, plan.rot), type: a.type, livery: a.livery, glider: !!a.glider};
});

/** Query. Whether a plane stands within TAKEN of a slot. */
const taken = (game, slot) => game.assemblies.list.some(a => a.kind === PLANE_KIND && Math.hypot(a.pos[0] - slot.x, a.pos[2] - slot.z) < TAKEN);

/** Command. Makes a plane at a slot (the ground there must be loaded). @returns {object|null} the assembly, or null while the ground is not loaded */
function makePlane(game, slot, type, extra = {}) {
  if (!game.world.getBlock(Math.floor(slot.x), slot.y - 1, Math.floor(slot.z))) return null;
  const asm = buildPlane({x: slot.x - 0.5, y: slot.y, z: slot.z - 0.5, yaw: slot.yaw, state: {type, team: "player", livery: slot.livery, ...extra}});
  asm.owner = "fleet";
  asm.netKey = slot.key; // the same plane on every machine online (net/vehicles.js)
  return game.assemblies.add(asm);
}

/** Command. Makes the aircraft of one airport that are missing. @returns {number} made */
function fillAirport(game, plan, made) {
  let n = 0;
  for (const slot of aircraftSlots(plan)) {
    if (made.has(slot.key) || taken(game, slot)) { made.add(slot.key); continue; }
    const tug = makePlane(game, slot, slot.type);
    if (!tug) continue;
    made.add(slot.key); n++;
    if (slot.glider) {
      const glider = buildPlane({x: slot.x, y: slot.y, z: slot.z, yaw: slot.yaw, state: {type: "glider", team: "player", livery: slot.livery}});
      glider.owner = "fleet";
      game.assemblies.add(glider);
      hitch(glider, tug);
      n++;
    }
  }
  return n;
}

/**
 * Command. One look, once a second (fleet/runtime.js): plans one cell round the player per call, walking over the cells near the player (a city cell can take about a second to plan, so the
 * work is spread), and makes the missing aircraft of every airport within NEAR. Keeps its state on `game.fleet.airports` (not saved: a visit's planes are saved with the assemblies).
 * @param {object} game @returns {number} aircraft made
 */
export function placeAirports(game) {
  if (!game.world.terrain) return 0; // a linked world (an Age, a cube world) has no surface generator, so no airports
  const b = game.player.body, state = game.fleet.airports ??= {cell: null, queue: [], plans: [], made: new Set()};
  const [cx, cz] = cellOf(b.x, b.z), key = `${cx},${cz}`;
  if (state.cell !== key) {
    state.cell = key;
    state.queue = [];
    state.plans = [];
    for (let dz = -CELL_RING; dz <= CELL_RING; dz++) for (let dx = -CELL_RING; dx <= CELL_RING; dx++) state.queue.push([cx + dx, cz + dz]);
  }
  if (state.queue.length) {
    const [ix, iz] = state.queue.shift(), plan = planAt(game.world.terrain, "airport", ix, iz);
    if (plan) state.plans.push(plan);
  }
  let n = 0;
  for (const plan of state.plans) if (Math.hypot(b.x - plan.x, b.z - plan.z) < NEAR) n += fillAirport(game, plan, state.made);
  return n;
}
