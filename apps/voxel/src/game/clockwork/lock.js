/**
 * The lock of the Clockwork Ruins' vault: three linked dials on the plinth. Right click a dial and it turns a quarter, and each dial next to it turns a quarter back (`press` in
 * deep/biomes/clockwork_geom.js); a lamp on a post behind each dial burns while that dial shows one pip. A reference dial over the vault door shows the way it must read. When all three
 * show one pip the gate of the vault rises, and the vault's warden wakes.
 *
 * Nothing is stored: a dial IS its block (`steam_dial_0` to `steam_dial_3`, one to four pips) and the gate is its blocks (`iron_gate`, or air once open), so the lock saves, loads and
 * shares with the world like any build. The generator draws it scrambled by a seeded run of presses, so it can always be solved (clockwork_geom.js `dialsOf`).
 */
import {ID} from "../blocks.js";
import {LEVEL, dialsOf, doorCells, VAULT} from "../deep/biomes/clockwork_geom.js";
import {pressDial, dialsOff} from "./rules.js";

/** The dial blocks by position: one pip to four. */
const DIAL_IDS = () => [ID.steam_dial_0, ID.steam_dial_1, ID.steam_dial_2, ID.steam_dial_3];
/** Height of a lamp over the floor of the plinth (cells): it sits on a post of brass pipe. */
const LAMP_HEIGHT = 2;
/** The warden stands this many cells in from the door, inside the vault. */
const WARDEN_DEPTH = 4;

/**
 * Pure function. The world cells of a ruin's lock: the dials, the lamps over them and the cells of the vault gate.
 *
 * @param {{cx: number, cz: number, mid: number}} h - a ruin's heart (clockwork_ruins.js `heartOf`) @param {number} seed
 * @returns {{dials: number[][], lamps: number[][], door: number[][]}} cells [x, y, z]
 * @example lockCells({cx: 100, cz: 200, mid: -300}, 1).dials.length // 3
 * @example lockCells({cx: 100, cz: 200, mid: -300}, 1).door.length // 12
 * @example lockCells({cx: 0, cz: 0, mid: 0}, 1).dials[0][1] // -22
 */
export function lockCells(h, seed) {
  const {dials, lamps} = dialsOf(seed), floor = h.mid + LEVEL.floor;
  return {
    dials: dials.map(d => [h.cx + d.dx, floor, h.cz + d.dz]),
    lamps: lamps.map(d => [h.cx + d.dx, floor + LAMP_HEIGHT, h.cz + d.dz]),
    door: doorCells().map(d => [h.cx + d.dx, h.mid + d.rel, h.cz + d.dz]),
  };
}

/**
 * Query (reads blocks). The dial positions of a lock now, from the blocks (-1 for a cell that is no dial: the dial was dug out or built over).
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world @param {{dials: number[][]}} cells
 * @returns {number[]} 0 to 3 each
 */
export const readDials = (world, cells) => cells.dials.map(([x, y, z]) => DIAL_IDS().indexOf(world.getBlock(x, y, z)));

/**
 * Query (reads blocks). Whether the vault gate stands: the first cell of it is still an iron gate.
 *
 * @example gateStands({getBlock: () => 0}, {door: [[0, 0, 0]]}) // false
 */
export const gateStands = (world, cells) => cells.door.some(([x, y, z]) => world.getBlock(x, y, z) === ID.iron_gate);

/**
 * Command. Presses dial `i` of a ruin: turns it and its neighbours, lights the lamps, and when the lock comes true raises the gate (blocks to air), shakes the view, plays the boom
 * and wakes the warden. Edits blocks through `g.sim.set`, plays sounds, says a line, spawns a creature.
 *
 * @param {object} g - the Game @param {{h: object, cells: object}} ruin - {h: heart, cells: lockCells(...)} @param {number} i - which dial
 * @returns {boolean} true when a dial was pressed
 */
export function pressLock(g, ruin, i) {
  const {cells} = ruin, state = readDials(g.world, cells);
  if (state.includes(-1)) { g.say("A dial is missing. The lock cannot turn."); return false; }
  const stands = gateStands(g.world, cells), {state: next, open} = pressDial(state, i);
  next.forEach((s, k) => { const [x, y, z] = cells.dials[k]; if (s !== state[k]) g.sim.set(x, y, z, DIAL_IDS()[s]); });
  next.forEach((s, k) => { const [x, y, z] = cells.lamps[k]; g.sim.set(x, y, z, s === 0 ? ID.steam_lamp_on : ID.steam_lamp_off); });
  const [px, py, pz] = cells.dials[i];
  g.sound("ug_dial_click", px + 0.5, py + 0.5, pz + 0.5);
  if (!ruin.told) { ruin.told = true; g.say("The dials are linked. Turn one and its neighbours turn back. Make all three match the dial over the vault door."); }
  else if (!open) g.say(dialsOff(next) === 1 ? "One dial is off." : `${dialsOff(next)} dials are off.`);
  if (open && stands) openGate(g, ruin);
  return true;
}

/**
 * Command. Raises the gate of the vault (its cells become air), with a boom and a shake, and sets the warden at the back of the vault. Edits blocks, plays a sound, spawns one creature.
 *
 * @param {object} g - the Game @param {{h: object, cells: object}} ruin
 */
function openGate(g, ruin) {
  const {h, cells} = ruin;
  for (const [x, y, z] of cells.door) g.sim.set(x, y, z, 0);
  const [mx, my, mz] = cells.door[0];
  g.sound("ug_vault_boom", mx + 1.5, my + 1, mz + 0.5);
  g.shakeView(0.5);
  g.say("The vault door rises. Something inside begins to wind.");
  const y = h.mid + LEVEL.floor, x = h.cx + 0.5, z = h.cz + 0.5 + VAULT.door - WARDEN_DEPTH;
  g.mobs.spawn("clockwork_warden", x, y, z, {home: [x, z]});
}

/**
 * Query. The dial of a ruin's lock that a pointed-at cell is, or -1.
 *
 * @param {{dials: number[][]}} cells @param {{x: number, y: number, z: number}} t - the targeted cell
 * @returns {number}
 * @example dialAt({dials: [[1, 2, 3], [4, 5, 6]]}, {x: 4, y: 5, z: 6}) // 1
 * @example dialAt({dials: [[1, 2, 3]]}, {x: 0, y: 0, z: 0}) // -1
 */
export const dialAt = (cells, t) => cells.dials.findIndex(([x, y, z]) => x === t.x && y === t.y && z === t.z);
