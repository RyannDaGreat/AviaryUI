/**
 * A miner does what a player does in a long tunnel (main's ruling, not approved by the owner): a torch lights the face he works at, not every column he ever dug, so when his pack holds no torch he takes down the torches
 * of the side tunnels that are too far behind his face to light it, with the player's break verb, and hangs them again where he works. The torches of the trunk stay: they are what he walks in and out by.
 *
 * Glossary: hung = the torches this miner put up (cell -> the tunnel number he stood in: 0 the trunk, heading.js tunnelCell); reach = how many blocks a torch lights well enough to work by.
 */
import {blocks} from "../../blocks.js";
import {DARK_SPAWN} from "../../enemies/night.js";
import {idOf} from "./paint.js";

/** The trunk is tunnel 0 (heading.js tunnelCell): its torches are kept. */
const TRUNK = 0;

/**
 * Pure function. How many blocks of cells a torch lights well enough to work by: light falls 1 per block, and work needs more than the game's DARK_SPAWN (bodies.js seesToWork).
 * @param {number} torchLight - the block's own light @param {number} darkSpawn - the level at or under which it is too dark
 * @returns {number}
 * @example torchReach(14, 4) // 10 (a torch lights a face up to 9 blocks away)
 */
export const torchReach = (torchLight, darkSpawn) => torchLight - darkSpawn;

/** Query. The reach of the game's torch block. @returns {number} @example TORCH_REACH // 10 */
export const TORCH_REACH = torchReach(blocks[idOf("torch")].light, DARK_SPAWN);

/**
 * Pure function. The hung torches a miner takes down: those of side tunnels (not the trunk) that are TOO FAR from his face to light it (Manhattan distance, light falls 1 per block), nearest to the face first.
 * @param {Map<string, number>} hung - "x,y,z" -> tunnel number @param {{x: number, y: number, z: number}} face - the block he works at next @param {number} reach - blocks a torch lights (torchReach)
 * @returns {Array<{x: number, y: number, z: number}>}
 * @example torchesBehind(new Map([["5,36,0", 0], ["25,36,1", 1], ["40,36,1", 1], ["12,36,0", 3]]), {x: 12, y: 36, z: 0}, 10).map(c => c.x) // [25, 40]  (the trunk torch at 5 stays; the one at 12 lights the face)
 */
export function torchesBehind(hung, face, reach) {
  const dist = c => Math.abs(c.x - face.x) + Math.abs(c.y - face.y) + Math.abs(c.z - face.z);
  return [...hung].filter(([, tunnel]) => tunnel !== TRUNK).map(([key]) => { const [x, y, z] = key.split(",").map(Number); return {x, y, z}; }).filter(c => dist(c) >= reach).sort((p, q) => dist(p) - dist(q));
}
