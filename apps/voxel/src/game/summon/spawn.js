/**
 * Putting one summoned thing into the world: where it can stand (`standY`, `waterY`), and `spawnOne`, which makes a creature, vehicle, aircraft, ship or boat of an entry for a team.
 *
 * Teams: creatures see teams.js. Ground vehicles and walkers: the enemy team has a crew at the controls (vehicles/crew.js: it waits until it sees you or is hit, then fights, and a nearly
 * dead vehicle loses its crew); friendly and neutral ones are empty and yours to drive. The hull is painted by team (friendly forest green, enemy desert, neutral snow) on the kinds that have a paint
 * scheme. Aircraft: enemy planes take off at once as raiders over the spot; friendly and neutral ones are parked, empty. Ships: enemy ones patrol, friendly ones guard, neutral ones lie at anchor.
 */
import {findStandSpot} from "../animals.js";
import {surfaceY} from "../waterline.js";
import {blocks} from "../blocks.js";
import {KINDS} from "../mobs.js";
import {VEHICLES, vehicleBlocks} from "../vehicles/models.js";
import {buildPlane, planeType} from "../fleet/plane.js";
import {buildShip, shipType} from "../fleet/ship.js";
import {PlaneBrain} from "../fleet/ai.js";
import {ShipBrain} from "../fleet/shipai.js";
import {SEA} from "../constants.js";
import {CREW_KIND, CREW_SIZE, TEAM_PALETTE, ENEMY_AIR_HEIGHT, ENEMY_AIR_SPEED_OVER_STALL, WALL_GAP, PLANE_TEAM, SHIP_TEAM, SHIP_ROLE, FLY_HEIGHT, SWIM_DEPTH} from "./settings.js";

/**
 * Query. The height a body can stand at near `y` over the cell column (x, z), or null when no standing cell is loaded there.
 *
 * @param {object} world @param {number} x @param {number} z - world position @param {number} y - a height near the ground
 * @returns {number|null}
 */
export const standY = (world, x, z, y) => findStandSpot(world, Math.floor(x), Math.floor(y), Math.floor(z));

/**
 * Query. The water surface height near `y` over (x, z), or null when no water is loaded there.
 *
 * @param {object} world @param {number} x @param {number} z @param {number} y
 * @returns {number|null}
 */
export function waterY(world, x, z, y) {
  const idAt = (a, b, c) => Math.max(0, world.getBlock(a, b, c));
  return surfaceY(idAt, x, z, y, 2);
}

/**
 * Query. The spot a ray meets: the first block (liquids count), as a standing point on top of it, and whether it is water.
 *
 * @param {object} world @param {number[]} eye @param {number[]} dir - unit @param {number} reach - blocks
 * @returns {{x: number, y: number, z: number, water: boolean}|null} x, z: the point on the surface; y: the surface height
 */
export function groundPoint(world, eye, dir, reach) {
  const hit = world.raycast(eye, dir, reach, true);
  if (!hit) return null;
  const x = eye[0] + dir[0] * hit.t, z = eye[2] + dir[2] * hit.t;
  if (blocks[hit.id].liquid === "water") {
    const surface = waterY(world, x, z, hit.y);
    if (surface !== null) return {x, y: surface, z, water: true};
  }
  // the top of a block: stand on it; the side of a wall: half a block out from it, level with the hit; the underside of a ceiling: a block under it
  return {x: x + hit.nx * WALL_GAP, y: hit.ny > 0 ? hit.y + 1 : hit.ny < 0 ? hit.y - 1 : hit.y, z: z + hit.nz * WALL_GAP, water: false};
}

/**
 * Pure function. The span (blocks) of the largest dimension of a list of [x, y, z, id] cells in the ground plane, plus one.
 *
 * @param {number[][]} cells
 * @returns {number}
 *
 * @example footprint([[0, 0, 0, 1], [4, 1, 0, 1], [0, 0, -9, 1]]) // 10
 */
export function footprint(cells) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, , z] of cells) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return Math.max(x1 - x0, z1 - z0) + 1;
}

/** Cache of footprints by entry id (the block lists are big: built once). */
const FOOTPRINTS = new Map();

/**
 * Query (cached). How many blocks across an entry is at its widest, for spacing a formation.
 *
 * @param {{id: string, category: string, kind: string}} entry
 * @returns {number}
 */
export function sizeOf(entry) {
  if (FOOTPRINTS.has(entry.id)) return FOOTPRINTS.get(entry.id);
  let size;
  if (entry.category === "creature") size = Math.max(...KINDS[entry.kind].size);
  else if (entry.category === "vehicle") size = footprint(vehicleBlocks(entry.kind));
  else if (entry.category === "aircraft") size = footprint(planeType(entry.kind).blocks("player"));
  else if (entry.category === "ship") size = footprint(shipType(entry.kind).blocks("player"));
  else size = 3; // the rowboat's hull
  FOOTPRINTS.set(entry.id, size);
  return size;
}

/**
 * Command. Makes one thing of an entry at a spot and returns what it made (a creature, or an assembly, or a boat).
 *
 * @param {object} game
 * @param {{id: string, category: string, kind: string, name: string}} entry
 * @param {{x: number, y: number, z: number}} at - x, z: the middle; y: the standing height (ground), or the water surface for ships and boats
 * @param {number} yaw - heading (0 faces -z)
 * @param {string} team - "enemy", "friendly" or "neutral"
 * @returns {object}
 * @throws {Error} for an unknown category
 */
export function spawnOne(game, entry, at, yaw, team) {
  const {x, y, z} = at;
  if (entry.category === "creature") {
    const def = KINDS[entry.kind];
    const m = game.mobs.spawn(entry.kind, x, def.fly ? y + FLY_HEIGHT : def.water ? y - SWIM_DEPTH : y, z, {});
    m.yaw = m.dir = yaw;
    if (team !== "enemy") m.team = team;
    return m;
  }
  if (entry.category === "vehicle") {
    const crew = team === "enemy" ? {crew: {kind: CREW_KIND, size: CREW_SIZE}} : undefined;
    return game.military.vehicles.spawn(entry.kind, [x, y, z], yaw, TEAM_PALETTE[team], undefined, crew);
  }
  if (entry.category === "aircraft") {
    if (team === "enemy") {
      const stall = planeType(entry.kind).stall, speed = stall ? stall + ENEMY_AIR_SPEED_OVER_STALL : 0;
      return game.fleet.spawnFlyer({type: entry.kind, team: PLANE_TEAM[team], name: `Enemy ${entry.name}`, x: x - 0.5, y: y + ENEMY_AIR_HEIGHT, z: z - 0.5, yaw, speed, mission: true,
        brain: new PlaneBrain({role: "raider", anchor: [x, 0, z]})});
    }
    return game.assemblies.add(buildPlane({x: x - 0.5, y, z: z - 0.5, yaw, state: {type: entry.kind, team: PLANE_TEAM[team]}}));
  }
  if (entry.category === "ship") {
    const asm = buildShip({x: x - 0.5, z: z - 0.5, yaw, state: {type: entry.kind, team: SHIP_TEAM[team]}});
    if (SHIP_ROLE[team]) asm.controller.brain = new ShipBrain({role: SHIP_ROLE[team], anchor: [x, SEA, z]});
    if (team === "enemy") asm.mission = true; // not a raid ship: the fleet's raid manager leaves it alone
    return game.assemblies.add(asm);
  }
  if (entry.category === "boat") return game.boats.spawn({x, z, y, yaw});
  throw new Error(`summon: unknown category "${entry.category}" for ${entry.id}`);
}


/** Pure function. Whether an entry needs open water under it (ships and boats). @example needsWater({category: "ship"}) // true */
export const needsWater = entry => entry.category === "ship" || entry.category === "boat" || (entry.category === "creature" && !!KINDS[entry.kind].water);
/** Pure function. Whether an entry can only live in water. */
export const waterOnly = entry => entry.category === "ship" || entry.category === "boat";
/** The ids the ground vehicle table knows, for the test that every vehicle kind is spawnable. */
export const VEHICLE_KINDS = Object.keys(VEHICLES).filter(k => !VEHICLES[k].noEgg);
