/**
 * Cargo of the transport helicopter: a vehicle parked beside it is loaded when you take the controls (up to the type's `bay`) and set down behind it when you let go
 * on the ground. A loaded vehicle leaves the world (its assembly is removed and its save data kept here), so it costs nothing in the air. Cargo is not saved: the
 * helicopter is not either; a helicopter that is shot down takes its cargo with it.
 */

/** A vehicle is loaded when it is this close (blocks, flat) to the helicopter's middle and within CARGO_HEIGHT of its floor (the jeep drives up the ramp from here). */
export const CARGO_REACH = 24, CARGO_HEIGHT = 6;
/** A vehicle is set down this many blocks behind the helicopter's middle (just past the ramp). */
export const UNLOAD_BEHIND = 10;

/**
 * Query. The vehicles that can be loaded: not driven, within reach of the plane, nearest first, at most `room` of them.
 *
 * @param {object[]} vehicles - assemblies with `pos` and `vehicle` @param {object|null} driven - the vehicle someone drives
 * @param {number[]} at - [x, y, z] the plane's floor middle @param {number} room - bay places left
 * @returns {object[]}
 * @example loadable([{pos: [10, 40, 0]}, {pos: [100, 40, 0]}], null, [0, 40, 0], 2).length // 1
 * @example loadable([{pos: [10, 40, 0]}, {pos: [5, 40, 0]}], null, [0, 40, 0], 1)[0].pos[0] // 5
 */
export function loadable(vehicles, driven, at, room) {
  const gap = a => Math.hypot(a.pos[0] - at[0], a.pos[2] - at[2]);
  return vehicles.filter(a => a !== driven && gap(a) < CARGO_REACH && Math.abs(a.pos[1] - at[1]) < CARGO_HEIGHT).sort((a, b) => gap(a) - gap(b)).slice(0, Math.max(0, room));
}

/**
 * Pure function. Where a vehicle is set down: behind the plane's middle along its heading (yaw 0 faces -z).
 * @param {number[]} at - [x, y, z] @param {number} yaw @param {number} index - the number of the vehicle set down, 0 first (each further one is a bay length farther)
 * @returns {number[]} [x, y, z]
 * @example unloadPoint([0, 40, 0], 0, 0).map(Math.round) // [0, 40, 10]
 * @example unloadPoint([0, 40, 0], Math.PI / 2, 0).map(Math.round) // [10, 40, 0]
 */
export function unloadPoint(at, yaw, index) {
  const d = UNLOAD_BEHIND + index * UNLOAD_BEHIND;
  return [at[0] + Math.sin(yaw) * d, at[1], at[2] + Math.cos(yaw) * d];
}

/**
 * Command. Loads the vehicles beside a transport into its hold: they are removed from the world and kept as save data. Mutates `hold` (pushes) and removes assemblies.
 *
 * @param {object} game @param {object} plane - the helicopter assembly @param {object[]} hold - the cargo so far (assembly JSON of each vehicle) @param {number} bay - places in all
 * @returns {number} vehicles loaded
 */
export function loadCargo(game, plane, hold, bay) {
  const found = loadable(game.military.vehicles.all, game.military.vehicles.driven, plane.pos, bay - hold.length);
  for (const v of found) { hold.push(v.toJSON()); game.assemblies.remove(v); }
  return found.length;
}

/**
 * Command. Sets the cargo down behind the plane and empties the hold. Adds assemblies.
 * @param {object} game @param {object} plane @param {object[]} hold @returns {number} vehicles set down
 */
export function unloadCargo(game, plane, hold) {
  const n = hold.length;
  hold.splice(0).forEach((json, i) => {
    const at = unloadPoint(plane.pos, plane.controller.yaw, i); // a vehicle's controller owns its pose (vehicles/drive.js: `centre`, `yaw`), and moves the assembly to it
    json.controller = {...json.controller, centre: at, yaw: plane.controller.yaw}; json.pos = at; json.vel = [0, 0, 0]; json.angVel = [0, 0, 0];
    game.assemblies.kinds.get(json.kind)(json, game.assemblies);
  });
  return n;
}
