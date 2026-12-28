/**
 * The block designs of the lighter and stranger aircraft: the biplane (a tug and a dogfighter), the glider (towed up by a biplane), the blimp gunship (an airship with a gondola and twin guns) and
 * the VTOL jet (the fighter with lift nozzles). plane.js holds the registry (PLANES) and the flight code; the designs live here so that file stays about the flight.
 * Local frame as there: the nose points to -z, x is across, the floor is the layer y = 0. Every design is a list of [x, y, z, id] cells; an id of 0 clears the cell.
 */
import {ID} from "../blocks.js";
import {PALETTE} from "./palette.js";

/** Query helper: a cell map with a `put` that writes cells by key (a later write wins). */
const cells = () => { const m = new Map(); return {m, put: (x, y, z, id) => m.set(`${x},${y},${z}`, [x, y, z, id])}; };

/** Pilot console cells, standing places and thruster cells of the designs below (read by the registry in plane.js). */
export const BIPLANE_PILOT = [0, 1, -2], GLIDER_PILOT = [0, 1, -2], BLIMP_PILOT = [0, 1, -3];
export const BIPLANE_THRUSTERS = [[-1, 1, -4], [1, 1, -4]], BLIMP_THRUSTERS = [[-3, 2, 3], [3, 2, 3]];

/**
 * Pure function. A biplane's blocks: a slim open-cockpit fuselage (3 wide), a propeller on the nose, two pairs of wings (a low pair at the floor, a high pair 4 over it, joined by struts),
 * a tail fin and tailplane, and fixed landing gear. Light: it lifts off at low speed and turns tightly.
 *
 * @param {string} [team] @returns {number[][]} [x, y, z, id] cells
 * @example biplaneBlocks().some(c => c[3] === ID.pilot_seat) // true
 */
export function biplaneBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team], {m, put} = cells();
  for (let z = -6; z <= 6; z++) {
    const wide = z >= -4 && z <= 3;
    for (let x = wide ? -1 : 0; x <= (wide ? 1 : 0); x++) put(x, 0, z, ID.hull_floor);
    if (z <= -4) for (let x = -1; x <= 1; x++) put(x, 1, z, body); // the engine cowling, low: the pilot sees over it
    else if (z <= 3) for (const x of [-1, 1]) { put(x, 1, z, body); if (z > 0) put(x, 2, z, body); } // low sides; the cockpit (z -3..0) is open above
    else { put(0, 1, z, body); if (z <= 5) put(0, 2, z, body); }
  }
  for (let i = -2; i <= 2; i++) { put(i, 1, -7, ID.hull_dark); if (i < 0) put(0, 1 + i, -7, ID.hull_dark); } // the propeller at rest, blades across and down (nothing at the pilot's eye height)
  for (let z = -2; z <= 1; z++) for (let x = 2; x <= 6; x++) { put(x, 0, z, x === 6 ? mark : wing); put(-x, 0, z, x === 6 ? mark : wing); } // the low wings
  for (let z = -3; z <= 0; z++) for (let x = 0; x <= 6; x++) { put(x, 4, z, x === 6 ? mark : wing); put(-x, 4, z, x === 6 ? mark : wing); } // the high wings
  for (const x of [-4, 4]) for (let y = 1; y <= 3; y++) { put(x, y, -2, ID.hull_dark); put(x, y, 0, ID.hull_dark); } // the struts
  for (const x of [-1, 1]) put(x, 3, -1, ID.hull_dark); // the cabane struts up to the high wing
  for (let x = 1; x <= 3; x++) { put(x, 1, 5, wing); put(-x, 1, 5, wing); put(x, 1, 6, wing); put(-x, 1, 6, wing); } // the tailplane
  for (let y = 2; y <= 4; y++) put(0, y, 6, mark); put(0, 3, 5, mark); // the fin
  for (const [x, z] of [[-2, -2], [2, -2], [0, 5]]) put(x, -1, z, ID.hull_dark); // the gear
  for (const [x, y, z] of BIPLANE_THRUSTERS) put(x, y, z, ID.ship_thruster);
  put(...BIPLANE_PILOT, ID.pilot_seat); put(-1, 1, -3, ID.hull_console); put(1, 1, -3, ID.hull_console);
  return [...m.values()];
}

/**
 * Pure function. A glider's blocks: very long thin wings (27 across) on the roof of a small glass-topped cabin, a boom and a T-tail, one wheel and a nose skid. No engine: a biplane tows it up.
 *
 * @param {string} [team] @returns {number[][]} [x, y, z, id] cells
 * @example gliderBlocks().filter(c => c[3] === ID.ship_thruster).length // 0
 */
export function gliderBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team], {m, put} = cells();
  for (let z = -5; z <= 8; z++) {
    const cabin = z >= -4 && z <= 0;
    for (let x = cabin ? -1 : 0; x <= (cabin ? 1 : 0); x++) put(x, 0, z, ID.hull_floor);
    if (cabin) { for (const x of [-1, 1]) { put(x, 1, z, body); put(x, 2, z, ID.ship_glass); } for (let x = -1; x <= 1; x++) put(x, 3, z, ID.ship_glass); }
    else if (z < -4) { put(0, 1, z, body); put(0, 2, z, ID.ship_glass); }
    else if (z <= 8) put(0, 1, z, body); // the boom
  }
  for (let z = -1; z <= 1; z++) for (let x = 2; x <= 13; x++) { put(x, 3, z, x >= 12 ? mark : wing); put(-x, 3, z, x >= 12 ? mark : wing); } // the wings, on the roof
  for (let y = 2; y <= 5; y++) put(0, y, 8, mark); // the fin
  for (let x = 1; x <= 3; x++) { put(x, 5, 8, wing); put(-x, 5, 8, wing); put(x, 5, 7, wing); put(-x, 5, 7, wing); } // the tailplane on top
  put(0, -1, 0, ID.hull_dark); put(0, -1, -5, ID.hull_dark); put(0, -1, 7, ID.hull_dark); // wheel, skid, tail skid
  put(...GLIDER_PILOT, ID.pilot_seat); put(-1, 1, -3, ID.hull_console); put(1, 1, -3, ID.hull_console);
  return [...m.values()];
}

/** The balloon of the blimp: centre height over the gondola's floor, half sizes along x, y and z, and where the fins start along z. */
const BALLOON = {y: 11, rx: 7, ry: 6, rz: 15, finFrom: 9};

/**
 * Pure function. A blimp gunship's blocks: a hollow ellipsoid balloon (30 long, 14 wide) with four tail fins, hung over a glass-nosed gondola (5 wide) with a pilot console, two propeller pods
 * on its sides and a gun on each side of the nose. Big, slow and tough.
 *
 * @param {string} [team] @returns {number[][]} [x, y, z, id] cells
 * @example blimpBlocks().length > 700 // true
 */
export function blimpBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team], {m, put} = cells(), {y: cy, rx, ry, rz, finFrom} = BALLOON, skin = team === "enemy" ? wing : ID.tile_white; // a light envelope for friends: the dark wing colour would vanish into the sky's shadow
  for (let z = -4; z <= 4; z++) for (let x = -2; x <= 2; x++) {
    put(x, 0, z, ID.hull_floor);
    const wall = Math.abs(x) === 2 || z === -4 || z === 4;
    for (let y = 1; y <= 2; y++) if (wall) put(x, y, z, y === 2 && (z === -4 || Math.abs(x) === 2 && z > -4 && z < 4) ? ID.ship_glass : body); // glass in the nose and in the side windows
    put(x, 3, z, body);
  }
  for (let y = 4; y <= 6; y++) for (const x of [-2, 2]) for (const z of [-3, 3]) put(x, y, z, ID.hull_dark); // the struts up into the balloon
  for (let z = -rz; z <= rz; z++) for (let y = cy - ry; y <= cy + ry; y++) for (let x = -rx; x <= rx; x++) {
    const n = (x / rx) ** 2 + ((y - cy) / ry) ** 2 + (z / rz) ** 2;
    if (n <= 1 && n >= 0.78) put(x, y, z, Math.abs(x) <= 1 && y > cy ? mark : skin); // the envelope: a shell one block thick, a stripe along the top
  }
  for (let z = finFrom; z <= rz - 1; z++) {
    const k = Math.sqrt(1 - (z / rz) ** 2);
    for (let d = 0; d <= 2; d++) { put(0, cy + Math.round(ry * k) + d, z, mark); put(0, cy - Math.round(ry * k) - d, z, mark); for (const s of [-1, 1]) put(s * (Math.round(rx * k) + d), cy, z, mark); }
  }
  for (const [x, y, z] of BLIMP_THRUSTERS) { put(x, y, z, ID.ship_thruster); put(x < 0 ? x + 1 : x - 1, y, z - 1, ID.hull_dark); put(x, y, z - 1, ID.hull_dark); }
  for (const x of [-3, 3]) put(x, 1, -3, ID.hull_dark); // the gun mounts
  put(...BLIMP_PILOT, ID.pilot_seat); put(-1, 1, -3, ID.hull_console); put(1, 1, -3, ID.hull_console);
  return [...m.values()];
}

/**
 * Pure function. A VTOL jet's blocks: the fighter's airframe with two lift nozzles under the wing roots (a dark pod and a thruster each) and a tan belly. Hold jump to light the lift jets.
 *
 * @param {string} team @param {number[][]} fighter - the fighter's cells (plane.js fighterBlocks(team)) @returns {number[][]} [x, y, z, id] cells
 * @example vtolBlocks("player", [[0, 0, 0, 1]]).some(c => c[0] === 3 && c[1] === -1 && c[3] === ID.ship_thruster) // true
 */
export function vtolBlocks(team, fighter) {
  const {wing} = PALETTE[team], map = new Map(fighter.map(c => [`${c[0]},${c[1]},${c[2]}`, c]));
  const put = (x, y, z, id) => map.set(`${x},${y},${z}`, [x, y, z, id]);
  for (const s of [-1, 1]) { put(s * 3, -1, 1, ID.ship_thruster); for (const z of [0, 2]) put(s * 3, -1, z, ID.hull_dark); put(s * 4, 0, 1, wing); }
  return [...map.values()];
}
