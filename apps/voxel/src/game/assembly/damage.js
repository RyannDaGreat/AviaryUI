/**
 * Harm to moving blocks: explosions break the blocks of assemblies (Ferris wheel and carousel parts, platforms, island pieces, boats) the way they break
 * the blocks of the world, and shots and rockets stop on them instead of flying through. Mining is in interact.js; this file is the blast and the shot ray.
 */
import {blocks, ID} from "../blocks.js";
import {spillContainer} from "./interact.js";
import {blastVehicle} from "../vehicles/armor.js";

/** Blocks harder than this survive a blast (the same rule as a blast in the world, combat.js explodeAt). */
const BLAST_MAX_HARDNESS = 5;
/** A blast's harm to a vehicle is its damage times this (a person's health is tens of points, a tank's hundreds). */
export const VEHICLE_BLAST_SCALE = 4;
/** Share of the blast radius from which the edge of the sphere is ragged: a block there is spared with a chance that grows to the rim (explodeAt). */
const RAGGED_FROM = 0.7, RAGGED_GAIN = 2.2;

/**
 * Pure function. Whether a block at distance `d` from the centre of a blast of `radius` goes, given a roll 0..1: soft enough, and not spared on the ragged rim.
 *
 * @param {number} hardness - block hardness
 * @param {number} d - distance from the centre
 * @param {number} radius
 * @param {number} roll - random number in [0, 1)
 * @returns {boolean}
 *
 * @example blastBreaks(1.5, 1, 4, 0.5) // true (soft, near the middle)
 * @example blastBreaks(6, 1, 4, 0.5) // false (too hard)
 * @example blastBreaks(1.5, 3.9, 4, 0.1) // false (on the ragged rim a low roll spares it)
 */
export function blastBreaks(hardness, d, radius, roll) {
  if (hardness > BLAST_MAX_HARDNESS || d > radius) return false;
  const edge = d / radius;
  return !(edge > RAGGED_FROM && roll < (edge - RAGGED_FROM) * RAGGED_GAIN);
}

/**
 * Command. A blast at a world point breaks the blocks of every assembly it reaches: containers spill, some blocks drop their items, chips fly.
 *
 * @param {object} game - needs assemblies, particles, sound(), dropBlock(), containers
 * @param {number} x @param {number} y @param {number} z - centre, world
 * @param {number} radius - blocks
 * @param {number} dropChance - share of broken blocks that drop their item (combat.js BLAST_DROP_CHANCE)
 * @param {number} [harm] - the blast's harm to a vehicle at its middle (before armour); VEHICLE_BLAST_SCALE times the shell's damage
 * @returns {number} blocks broken
 */
export function blastAssemblies(game, x, y, z, radius, dropChance, harm = 0) {
  let broken = 0;
  for (const asm of game.assemblies.list) {
    const c = asm.sphereCentre;
    const away = Math.hypot(c[0] - x, c[1] - y, c[2] - z);
    if (!asm.grid.box || away > radius + asm.sphereRadius) continue;
    if (asm.vehicle && harm > 0) blastVehicle(asm, harm, Math.max(0, away - asm.sphereRadius), radius); // a vehicle takes the blast as harm to its health, besides the blocks it loses
    const l = asm.toLocal([x, y, z]), b = asm.grid.box, reach = Math.ceil(radius);
    for (let ly = Math.max(b.y0, Math.floor(l[1]) - reach); ly <= Math.min(b.y1, Math.floor(l[1]) + reach); ly++) {
      for (let lz = Math.max(b.z0, Math.floor(l[2]) - reach); lz <= Math.min(b.z1, Math.floor(l[2]) + reach); lz++) {
        for (let lx = Math.max(b.x0, Math.floor(l[0]) - reach); lx <= Math.min(b.x1, Math.floor(l[0]) + reach); lx++) {
          const id = asm.blockAt(lx, ly, lz);
          if (id <= 0 || id === ID.bedrock || blocks[id].liquid) continue;
          const d = Math.hypot(lx + 0.5 - l[0], ly + 0.5 - l[1], lz + 0.5 - l[2]);
          if (!blastBreaks(blocks[id].hardness, d, radius, Math.random())) continue;
          const w = asm.toWorld([lx + 0.5, ly + 0.5, lz + 0.5]);
          if (blocks[id].container) spillContainer(game, asm, {x: lx, y: ly, z: lz}, w);
          if (Math.random() < dropChance && blocks[id].drop !== null) game.dropBlock(w[0] - 0.5, w[1] - 0.5, w[2] - 0.5, id);
          asm.setBlock(lx, ly, lz, 0);
          broken++;
        }
      }
    }
  }
  return broken;
}

/**
 * Query. The first thing a shot meets along a ray, a block of the world or of an assembly (whichever is nearer): the world's hit record with the face normal in world space, `asm` set and x, y, z the world cell at the hit for an assembly (`lx`, `ly`, `lz` are the cell in the assembly's own frame).
 *
 * @param {object} game - needs world and assemblies
 * @param {number[]} origin @param {number[]} dir - unit @param {number} len
 * @returns {{x: number, y: number, z: number, id: number, nx: number, ny: number, nz: number, t: number, asm?: object}|null}
 */
export function rayShot(game, origin, dir, len) {
  const world = game.world.raycast(origin, dir, len);
  let best = world;
  for (const asm of game.assemblies.list) {
    const hit = asm.raycast(origin, dir, best ? Math.min(len, best.t) : len);
    if (!hit || (best && hit.t >= best.t)) continue;
    const [nx, ny, nz] = asm.dirToWorld([hit.nx, hit.ny, hit.nz]);
    best = {...hit, lx: hit.x, ly: hit.y, lz: hit.z, nx, ny, nz, x: Math.floor(origin[0] + dir[0] * hit.t), y: Math.floor(origin[1] + dir[1] * hit.t), z: Math.floor(origin[2] + dir[2] * hit.t)}; // x, y, z: the world cell at the hit, so code that reads them as world cells stays harmless
  }
  return best;
}

