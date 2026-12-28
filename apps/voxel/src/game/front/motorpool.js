/**
 * The Front's motor pool: the jeeps that wait at the start of each mission road and the rowboat moored off the Landing Beach. They use the game's own jeep (vehicles/) and
 * rowboat (boats/), so driving, fuel and rowing are the game's. `ensureMotorPool` is called when a mission starts and puts back what is missing (the player may have driven a jeep
 * off or lost it). Another agent adds a vehicle by adding a row to JEEPS or BOATS.
 */
import {centreZ} from "./route.js";
import {SEA_Y, RUNWAY} from "./age.js";
import {buildPlane, PLANE_KIND} from "../fleet/plane.js";
import {A3} from "./act3.js";
import {A4, AIRFIELD, airfieldPlanes} from "./act4.js";

/** Jeeps by the mission they wait for: x along the road, and how far (blocks) to the side of the road's middle (so the road itself stays open). */
export const JEEPS = [
  {mission: "landing", x: 40, side: 6},
  {mission: "harrow", x: 312, side: 6},
  {mission: "bridge", x: 652, side: -6},
  {mission: "compound", x: 1292, side: 6},
  {mission: "citadel", x: 1612, side: -6},
  {mission: "convoy", x: A3.convoy + 20, side: 6},
  {mission: "viaduct", x: A3.viaduct + 20, side: -6},
  {mission: "skyhammer", x: A3.strike + 20, side: 6},
  {mission: "ironhold", x: A3.ironhold + 20, side: -6},
  {mission: "lifeline", x: A4.lifeline + 20, side: 6},
  {mission: "kestrel", x: A4.kestrel + 20, side: -6},
  {mission: "blackout", x: A4.blackout + 20, side: 6},
];
/** Rowboats: local position (the sea is at x < 0) and heading; yaw 0 faces north, -PI/2 faces east (inland). */
export const BOATS = [{key: "landing", x: -22, z: -10, yaw: -Math.PI / 2}];
/**
 * Fighters parked on the runway, by the mission they wait for: x along the strip, the type and their heading (they face east, the way to take off). They are the fleet's planes (fleet/plane.js),
 * on the player's side, so the fleet's own controls fly them. A plane is flown by taking its helm (right click the console).
 */
export const PLANES = [
  {mission: "airbase", type: "fighter", x: 3470},
  {mission: "airbase", type: "fighter", x: 3495},
  {mission: "airbase", type: "attack_jet", x: 3520},
];
/** A plane this near its parking spot (blocks) counts as the waiting one: a fighter is about 19 long and 15 across. */
const PLANE_RADIUS = 12;

/** A jeep this near a spot (blocks) counts as the waiting one. */
const WAITING_RADIUS = 40;
/** The jeep is about 3 wide and 5 long: its footprint is sampled this far (blocks) around its middle for the highest ground under it. */
const FOOTPRINT = 3;
/** The rowboat floats on the sea's surface: one block over the water's level. */
const SURFACE_OFFSET = 1;
/** A jeep or a plane faces east, along the road (yaw -PI/2: yaw 0 faces -z; fleet/ai.js bearing() gives the same yaw for a heading east). */
const EAST = -Math.PI / 2;

/**
 * Query. The highest ground within a square of the given half width around a cell.
 * @param {(x: number, z: number) => number} groundAt @param {number} x @param {number} z @param {number} reach
 * @returns {number}
 * @example highestAround((x, z) => x, 5, 0, 2) // 7
 */
export function highestAround(groundAt, x, z, reach) {
  let top = -Infinity;
  for (const dx of [-reach, 0, reach]) for (const dz of [-reach, 0, reach]) top = Math.max(top, groundAt(x + dx, z + dz));
  return top;
}

/**
 * Pure function. The planes parked for a mission: {type, x, z} with x along the strip and z across it (the middle of its runway). Greystrip's are parked from the start; Kestrel Field's (the types
 * of the Military Airbase's apron, act4.js) come once the field is `captured`.
 * @param {string} missionId @param {boolean} captured - the mission's capture step is done
 * @example planeRows("airbase", false).length // 3
 * @example planeRows("kestrel", false).length // 0
 * @example planeRows("kestrel", true).map(r => r.type).join() // "fighter,fighter,attack_jet,bomber,vtol_jet,helicopter"
 */
export const planeRows = (missionId, captured) => {
  const mid = r => Math.round((r.z0 + r.z1) / 2);
  return [...PLANES.filter(r => r.mission === missionId).map(r => ({type: r.type, x: r.x, z: mid(RUNWAY)})), ...(missionId === "kestrel" && captured ? airfieldPlanes().map(p => ({...p, z: mid(AIRFIELD)})) : [])];
};

/**
 * Command. Puts the parked planes of a mission where they are missing (see PLANES and planeRows). Mutates the game's assemblies.
 * @param {object} g @param {{gen: object, origin: number[]}} site @param {string} missionId @param {boolean} [captured] - the airfield of the mission is taken (planes that wait for the capture park now)
 * @returns {number} how many were added
 */
export function ensurePlanes(g, site, missionId, captured = false) {
  const {origin} = site;
  let added = 0;
  for (const [i, row] of planeRows(missionId, captured).entries()) {
    const wx = row.x + origin[0] + 0.5, wz = row.z + origin[1] + 0.5, y = site.gen.groundAt(row.x, row.z) + 1;
    if (g.assemblies.list.some(a => a.kind === PLANE_KIND && Math.hypot(a.pos[0] - wx, a.pos[2] - wz) < PLANE_RADIUS)) continue;
    const asm = buildPlane({x: wx - 0.5, y, z: wz - 0.5, yaw: EAST, state: {type: row.type, team: "player"}});
    asm.owner = "fleet"; asm.netKey = `front:plane:${missionId}:${i}`; // the fleet owns it (not saved, made again by the mission); the same plane on every machine online
    g.assemblies.add(asm);
    added++;
  }
  return added;
}

/**
 * Command. Puts the jeeps of a mission, and the boats when it is the first mission, where they are missing. Mutates the world's assemblies and boats.
 * @param {object} g - the game @param {{gen: object, origin: number[]}} site - the Front's generator and where its local (0, 0) lies in the world ([x, z])
 * @param {string} missionId @param {boolean} [captured] - see ensurePlanes @returns {number} how many were added
 */
export function ensureMotorPool(g, site, missionId, captured = false) {
  const {gen, origin} = site;
  let added = 0;
  for (const j of JEEPS.filter(row => row.mission === missionId)) {
    const z = Math.round(centreZ(j.x) + j.side), wx = j.x + origin[0] + 0.5, wz = z + origin[1] + 0.5;
    if (g.military.vehicles.all.some(a => a.kind === "jeep" && Math.hypot(a.pos[0] - wx, a.pos[2] - wz) < WAITING_RADIUS)) continue;
    g.military.vehicles.spawn("jeep", [wx, highestAround(gen.groundAt, j.x, z, FOOTPRINT) + 1, wz], EAST, "forest", `front:jeep:${j.mission}`);
    added++;
  }
  if (missionId === "landing") for (const b of BOATS) {
    const id = `front:boat:${b.key}`;
    if (g.boats.list.some(o => o.id === id)) continue;
    g.boats.spawn({id, key: id, x: b.x + origin[0], z: b.z + origin[1], y: SEA_Y + SURFACE_OFFSET, yaw: b.yaw});
    added++;
  }
  return added + ensurePlanes(g, site, missionId, captured);
}
