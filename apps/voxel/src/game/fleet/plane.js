/**
 * Planes: assemblies you board, take off in from the carrier's deck and fly with the mouse. One registry of types (PLANES), one flight model
 * (planeStep, pure), one controller. The plane stays level as an assembly (like the spaceship's air regime, space/ship.js: riders stand on an
 * exact floor); the mouse is the stick: the nose turns toward where you look, speed comes from the throttle (W more, S less, R boost) and lift from speed.
 *
 * Local frame: the nose points to -z (yaw 0 faces north), x is across, the floor is the layer y = 0 (you stand at y = 1). A plane rests with its
 * floor layer one block above the surface it stands on. The pilot console (`pilot_seat`, a helm block) is at the type's `pilot` cell.
 */
import {addRotors} from "./rotors.js";
import {addSeats, ejectCrew, crewKind} from "../vehicles/seats.js";
import {SETTLE_SHARE} from "../hijack/index.js";
import {Assembly} from "../assembly/assembly.js";
import {VoxelGrid} from "../assembly/grid.js";
import {quatFromYaw} from "../assembly/math.js";
import {ID, SOLID, blocks} from "../blocks.js";
import {angleDiff} from "../space/flight.js";
import {emitExhaust} from "../space/ship.js";
import {fireGuns, hurtPlane} from "./combat.js";
import {deckZone, deckSpeed} from "./deck.js";
import {SEA} from "../constants.js";
import {PALETTE} from "./palette.js";
import {camoCells, PLAYER_LIVERY} from "./livery.js";
import {biplaneBlocks, gliderBlocks, blimpBlocks, vtolBlocks, BIPLANE_PILOT, BIPLANE_THRUSTERS, GLIDER_PILOT, BLIMP_PILOT, BLIMP_THRUSTERS} from "./aircraft.js";
export {PALETTE};

/** Kind name of a plane assembly (assembly/index.js registers its restore function). */
export const PLANE_KIND = "plane";
/** How fast the throttle lever moves (share of full per second). */
const THROTTLE_RATE = 0.6;
/**
 * Climbing costs speed and diving gains it: blocks per second squared per unit of sine of the pitch (a plane whose accel is under this keeps a steep climb only down to speed zero:
 * the fighter holds 37 degrees at full throttle, the bomber 25). Below the stall the plane sinks at up to this many blocks per second (gravity).
 */
const CLIMB_DRAG = 36, SINK = 20;
/** The VTOL jet's lift jets (jump held): blocks per second up, and the sink rate when sneak is held instead. */
const VTOL = {climb: 12, descend: 7};
/** A stalled plane flies again only once it is this share over its stall speed (a dive is needed: the nose has to drop and the speed to build). */
const STALL_RECOVER = 1.2;
/** The nose cannot point more steeply than this (radians) up or down. */
const MAX_PITCH = 1.15;
/** A ground roll steers at this share of the air turn rate. */
const GROUND_STEER = 0.25;
/** Probe heights (local y) checked at each probe point of a plane: just over the floor, the cabin, the roof. */
const PROBE_Y = [0.1, 2, 3.5];
/** Bisection steps that find where a plane touches down (the contact is found to within a 64th of a step's fall). */
const TOUCHDOWN_STEPS = 6;
/** A plane whose floor is within this height of the ground and not climbing counts as landed. */
const LANDED_GAP = 0.15;
/** A hit this fast (blocks per second) against a solid is a crash; slower, the plane just stops. */
export const CRASH_SPEED = 30;

/**
 * What damage does (hurtPlane in combat.js feeds it; the controller keeps the state).
 * fireAt: health share under which an engine catches fire; fireBleed: share of the full health an engine fire burns per second; fireTop: the top speed of a burning engine; the fire
 * goes out after putOut seconds of a dive (nose under putOutPitch radians, speed over putOutSpeed of the top) or on the ground. wingAt, wingHit: a single hit of at least wingHit
 * when the health is under the wingAt share tears off a wing. A plane with a wing gone: wingStall: the stall speed grows by this factor; wingTop, wingTurn: the top speed and the turn
 * rate shrink by it; wingYaw: it yaws toward the lost wing at this many radians per second; wingSink: it sinks this many blocks per second more. bailHold: seconds the bail-out
 * keys are held. mendAt: the deck crew mends fire and wing once the hull is over this share.
 */
export const DAMAGE = {fireAt: 0.45, fireBleed: 0.02, fireTop: 0.75, putOut: 1.5, putOutPitch: -0.3, putOutSpeed: 0.9, wingAt: 0.4, wingHit: 25, wingStall: 1.35, wingTop: 0.8, wingTurn: 0.6, wingYaw: 0.5, wingSink: 6, bailHold: 0.8, mendAt: 0.95};

/**
 * Pure function. A plane type as damage leaves it: a burning engine lowers the top speed and takes the boost; a lost wing raises the stall speed and lowers the top speed and the turn rate.
 *
 * @param {object} type - a PLANES entry @param {{fire: boolean, wing: number}} damage - fire, and the side of a lost wing (-1 left, 1 right, 0 none)
 * @returns {object} the type itself when nothing is damaged, else a changed copy
 * @example damagedType(PLANES.fighter, {fire: false, wing: 0}) === PLANES.fighter // true
 * @example damagedType(PLANES.fighter, {fire: true, wing: 0}).top // 52.5
 * @example Math.round(damagedType(PLANES.fighter, {fire: false, wing: 1}).stall * 10) // 324
 */
export function damagedType(type, {fire, wing}) {
  if (!fire && !wing) return type;
  return {...type, top: type.top * (fire ? DAMAGE.fireTop : 1) * (wing ? DAMAGE.wingTop : 1), boost: fire ? 1 : type.boost, stall: type.stall * (wing ? DAMAGE.wingStall : 1), turn: type.turn * (wing ? DAMAGE.wingTurn : 1)};
}


/** Pure function. A fighter's blocks as [x, y, z, id] local cells: a chunky delta-wing jet with a glass canopy, a tail fin, twin thrusters and landing gear. */
export function fighterBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team];
  const cells = new Map();
  const put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  const half = z => z <= -7 ? 0 : z <= -4 ? 1 : z <= 4 ? 2 : 1; // half width of the fuselage along its length
  for (let z = -9; z <= 7; z++) {
    const hw = half(z);
    for (let x = -hw; x <= hw; x++) {
      put(x, 0, z, ID.hull_floor);
      const wall = Math.abs(x) === hw, cockpit = z >= -5 && z <= -1;
      if (z >= -8 || wall) for (let y = 1; y <= (z <= -7 ? 1 : 2); y++) { if (wall || z === -9) put(x, y, z, z >= -6 && z <= -1 && y === 2 ? ID.ship_glass : body); } // a low nose: the pilot sees over it
      if (z >= -5) put(x, 3, z, cockpit ? ID.ship_glass : body);
    }
  }
  for (const y of [1, 2]) { put(-2, y, -2, 0); put(2, y, -3, 0); } // doors by the cockpit, open to the wings (an id of 0 clears the cell)
  for (let z = -2; z <= 4; z++) { const reach = 7 - Math.round(Math.abs(z - 1) * 0.8); for (let x = 3; x <= reach; x++) { put(x, 0, z, wing); put(-x, 0, z, wing); } }
  put(7, 0, 1, mark); put(-7, 0, 1, mark); put(0, 1, -9, mark);
  for (let y = 4; y <= 6; y++) put(0, y, 8 - (y - 3), mark); // tail fin
  put(0, 4, 5, mark); put(0, 4, 6, mark); put(0, 5, 6, mark); put(0, 5, 7, mark);
  for (const x of [-3, -2, 2, 3]) { put(x, 1, 6, wing); put(x, 1, 7, wing); }
  for (const [x, y, z] of FIGHTER_THRUSTERS) put(x, y, z, ID.ship_thruster);
  put(...FIGHTER_PILOT, ID.pilot_seat); put(-1, 1, -4, ID.hull_console); put(1, 1, -4, ID.hull_console);
  for (const [x, z] of [[-2, 2], [2, 2], [0, -7]]) put(x, -1, z, ID.hull_dark); // landing gear (it sits inside the deck when parked)
  return [...cells.values()];
}

/**
 * Pure function. A bomber's blocks as [x, y, z, id] local cells: a long, fat fuselage (7 wide) with a glass nose, straight wings with two engines each,
 * a tall tail and a bomb bay (crates of bombs along the floor). Bigger and slower than the fighter.
 */
export function bomberBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team];
  const cells = new Map();
  const put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  const half = z => z <= -12 ? 0 : z <= -10 ? 1 : z <= -8 ? 2 : z <= 8 ? 3 : z <= 10 ? 2 : 1;
  for (let z = -13; z <= 12; z++) {
    const hw = half(z);
    for (let x = -hw; x <= hw; x++) {
      put(x, 0, z, ID.hull_floor);
      const wall = Math.abs(x) === hw, nose = z <= -8;
      if (wall || z === -13) for (let y = 1; y <= 3; y++) put(x, y, z, nose && y >= 2 ? ID.ship_glass : y === 2 && z % 5 === 0 && !nose ? ID.ship_glass : body);
      put(x, 4, z, nose ? ID.ship_glass : body);
    }
  }
  for (const y of [1, 2, 3]) { put(-3, y, -6, 0); put(3, y, -6, 0); } // doors amidships, open to the wings
  for (let z = -4; z <= 6; z++) for (let x = 4; x <= 8; x++) { put(x, 0, z, wing); put(-x, 0, z, wing); }
  for (const x of [-8, 8]) { put(x, 0, 1, mark); put(x, 0, 2, mark); }
  for (const x of [-7, 7]) for (let z = 7; z <= 9; z++) for (let y = 1; y <= 2; y++) put(x, y, z, wing); // engine nacelles on the wings
  for (let y = 5; y <= 9; y++) for (let z = 8 + Math.floor((y - 5) / 2); z <= 12; z++) put(0, y, z, y > 7 ? mark : body); // tail fin
  for (let x = 1; x <= 5; x++) for (let z = 10; z <= 12; z++) { put(x, 3, z, wing); put(-x, 3, z, wing); } // tailplane
  for (const [x, y, z] of BOMBER_THRUSTERS) put(x, y, z, ID.ship_thruster);
  put(...BOMBER_PILOT, ID.pilot_seat); put(-1, 1, -10, ID.hull_console); put(1, 1, -10, ID.hull_console);
  for (let z = -2; z <= 4; z += 2) { put(-2, 1, z, ID.crate); put(2, 1, z, ID.crate); } // the bomb bay
  for (const [x, z] of [[-3, 2], [3, 2], [0, -11]]) put(x, -1, z, ID.hull_dark); // landing gear
  return [...cells.values()];
}

/** Query. A cell map from a block list, to edit: the key is "x,y,z". */
const cellMap = list => new Map(list.map(c => [`${c[0]},${c[1]},${c[2]}`, c]));

/**
 * Pure function. An attack jet's blocks: the fighter's airframe with four missile pylons (a white missile with a team-coloured tip under each wing) and twin tail fins.
 * Heavier armour, slower turn, and its `drop` key fires a homing missile (combat.js Missiles).
 */
export function attackJetBlocks(team = "player") {
  const {mark} = PALETTE[team], cells = cellMap(fighterBlocks(team));
  const put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  for (const x of [-6, -4, 4, 6]) { put(x, -1, 0, ID.hull_dark); put(x, -1, 1, ID.tile_white); put(x, -1, 2, ID.tile_white); put(x, -1, -1, mark); }
  for (const x of [-2, 2]) for (let y = 4; y <= 5; y++) put(x, y, 6, mark); // twin tail fins
  return [...cells.values()];
}

/**
 * Pure function. A stealth jet's blocks: the fighter's airframe in matt dark hull all over (body, wings and marking alike), no tail fin (two low canted fins), and
 * wider, flatter wings. Planes see it only at 40% of the range (combat.js STEALTH_SHARE).
 */
export function stealthBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team], cells = cellMap(fighterBlocks(team));
  const put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  for (const [k, c] of cells) {
    if (c[1] >= 4 && c[0] === 0) { cells.delete(k); continue; } // the tall fin
    if ([body, wing, mark].includes(c[3])) cells.set(k, [c[0], c[1], c[2], ID.hull_dark]);
  }
  for (const x of [-2, 2]) put(x, 4, 6, ID.hull_dark);
  for (const x of [8, -8]) for (let z = 1; z <= 3; z++) put(x, 0, z, ID.hull_dark);
  return [...cells.values()];
}

/**
 * Pure function. A seaplane's blocks: the fighter's airframe without wheels, on two long pontoons under the wings (the pontoons float it: it takes off from and lands on water).
 */
export function seaplaneBlocks(team = "player") {
  const cells = cellMap(fighterBlocks(team).filter(c => c[1] !== -1));
  const put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  for (const x of [-4, 4]) for (let z = -4; z <= 5; z++) put(x, -1, z, z === -4 || z === 5 ? ID.hull_dark : ID.hull_plate);
  return [...cells.values()];
}

/** The spinning rotors of the helicopter types (fleet/rotors.js `addRotors`): hub centre in the assembly's cells (on top of the mast) and half the blade span in blocks. */
const ROTORS = {helicopter: [{at: [0.5, 6.5, 0.5], radius: 6}], transport_heli: [{at: [0.5, 7.5, -3.5], radius: 5}, {at: [0.5, 9.5, 4.5], radius: 5}]};

/** Pilot console cell and thruster cells (on the cabin roof behind the mast) of the helicopter. */
const HELI_PILOT = [0, 1, -2], HELI_THRUSTERS = [[-1, 3, 3], [1, 3, 3]];

/**
 * Pure function. A helicopter's blocks: a small glass-nosed cabin (5 wide, doors open on both sides for the door gunner), a tail boom with a tail fin, skids, and a main
 * rotor (a mast; the blades are a spinning part, fleet/rotors.js, `ROTORS`).
 */
export function heliBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team];
  const cells = new Map();
  const put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  for (let z = -4; z <= 3; z++) for (let x = -2; x <= 2; x++) {
    put(x, 0, z, ID.hull_floor);
    const wall = Math.abs(x) === 2 || z === -4 || z === 3;
    for (let y = 1; y <= 2; y++) if (wall) put(x, y, z, z <= -3 || (y === 2 && z % 2) ? ID.ship_glass : body);
    put(x, 3, z, body);
  }
  for (const y of [1, 2]) for (const z of [-1, 0, 1]) { put(-2, y, z, 0); put(2, y, z, 0); } // the doors, open
  for (let z = 4; z <= 11; z++) { put(0, 2, z, body); put(0, 1, z, z < 8 ? body : 0); } // tail boom
  for (let y = 3; y <= 4; y++) put(0, y, 11, mark); put(1, 4, 11, mark); put(-1, 4, 11, mark); // tail fin
  for (let y = 4; y <= 5; y++) put(0, y, 0, wing); // mast
  for (const x of [-3, 3]) for (let z = -3; z <= 2; z++) put(x, -1, z, ID.hull_dark); // skids
  for (const x of [-2, 2]) for (const z of [-2, 2]) put(x === -2 ? -3 : 3, 0, z, wing); // skid struts
  for (const [x, y, z] of HELI_THRUSTERS) put(x, y, z, ID.ship_thruster);
  put(...HELI_PILOT, ID.pilot_seat); put(-1, 1, -3, ID.hull_console); put(1, 1, -3, ID.hull_console);
  return [...cells.values()];
}

/** Pilot console cell and thruster cells of the transport helicopter. */
const TRANSPORT_PILOT = [0, 1, -4], TRANSPORT_THRUSTERS = [[-3, 3, 6], [3, 3, 6]];

/**
 * Pure function. The transport helicopter's blocks: a 7 wide, 13 long cargo cabin with a glass nose, side windows and a rear ramp left open (a jeep drives in), a
 * cockpit forward, two rotor masts (the rear one higher; the blades spin, fleet/rotors.js) and wheels.
 */
export function transportBlocks(team = "player") {
  const {body, wing, mark} = PALETTE[team];
  const cells = new Map();
  const put = (x, y, z, id) => cells.set(`${x},${y},${z}`, [x, y, z, id]);
  for (let z = -6; z <= 6; z++) for (let x = -3; x <= 3; x++) {
    put(x, 0, z, ID.hull_floor);
    const wall = Math.abs(x) === 3 || z === -6;
    for (let y = 1; y <= 3; y++) if (wall) put(x, y, z, z <= -5 && y >= 2 ? ID.ship_glass : y === 2 && Math.abs(x) === 3 && z % 3 === 0 ? ID.ship_glass : body);
    put(x, 4, z, z > 3 ? mark : body);
  }
  for (const x of [-3, 3]) for (const y of [1, 2, 3]) for (const z of [-1, 0, 1]) put(x, y, z, 0); // the side doors, open
  for (let y = 5; y <= 6; y++) put(0, y, -4, wing); // front mast
  for (let y = 5; y <= 8; y++) put(0, y, 4, wing); // rear mast
  for (const x of [-3, 3]) for (const z of [-5, 0, 5]) put(x, -1, z, ID.hull_dark); // wheels
  for (const [x, y, z] of TRANSPORT_THRUSTERS) put(x, y, z, ID.ship_thruster);
  put(...TRANSPORT_PILOT, ID.pilot_seat); put(-1, 1, -5, ID.hull_console); put(1, 1, -5, ID.hull_console);
  return [...cells.values()];
}

/** Pilot console cell and thruster cells (the engines on the wings) of the bomber. */
const BOMBER_PILOT = [0, 1, -9], BOMBER_THRUSTERS = [[-7, 1, 10], [-7, 2, 10], [7, 1, 10], [7, 2, 10]];

/** Pilot console cell and thruster cells (their +z faces glow) of the fighter. */
const FIGHTER_PILOT = [0, 1, -3], FIGHTER_THRUSTERS = [[-1, 1, 8], [1, 1, 8], [-1, 2, 8], [1, 2, 8]];

/**
 * The plane registry: every type of plane. A type gives its blocks (local cells), the pilot console cell, where the pilot stands, its thrusters, the
 * hull's probe points (local x, z checked against the terrain) and flight numbers: stall (speed under which lift fails), takeoff, top and boost speeds
 * (blocks per second), accel and brake (blocks per second squared), turn and pitch rates (radians per second).
 */
/** Rockets in one salvo of a plane's pods (X fires them; fleet/combat.js Rockets): the jets, the attack jet, helicopters, the blimp gunship and the biplane. */
const ROCKET_PODS = {jet: 4, attack: 6, heli: 6, blimp: 4, biplane: 2};

/** What the fighter and the jets built on its airframe share. */
const JET = {wingRoot: 2, nose: 9, pilot: FIGHTER_PILOT, stand: [0.5, 1, -1.5], thrusters: FIGHTER_THRUSTERS, probes: [[0, -9], [0, 7], [-7, 1], [7, 1], [-3, -2], [3, -2], [-5, 3], [5, 3], [0, 0]], salvo: 1, pods: ROCKET_PODS.jet};
export const PLANES = {
  fighter: {...JET, name: "Fighter", hp: 60, blocks: fighterBlocks, stall: 24, top: 70, boost: 1.6, accel: 22, brake: 30, turn: 1.5, pitchRate: 1.4},
  attack_jet: {...JET, name: "Attack Jet", hp: 95, blocks: attackJetBlocks, ordnance: "missile", pods: ROCKET_PODS.attack, stall: 27, top: 62, boost: 1.35, accel: 20, brake: 28, turn: 1.15, pitchRate: 1.05},
  stealth_jet: {...JET, name: "Stealth Jet", hp: 50, blocks: stealthBlocks, stealth: true, pods: 0, stall: 23, top: 80, boost: 1.7, accel: 25, brake: 32, turn: 1.7, pitchRate: 1.5},
  seaplane: {...JET, name: "Seaplane", hp: 55, blocks: seaplaneBlocks, floats: true, probes: [[0, -9], [0, 7], [-7, 1], [7, 1], [-4, -4], [4, -4], [-4, 5], [4, 5], [0, 0]], stall: 20, top: 58, boost: 1.4, accel: 17, brake: 26, turn: 1.3, pitchRate: 1.2},
  helicopter: {
    name: "Helicopter", hp: 80, nose: 4, blocks: heliBlocks, pilot: HELI_PILOT, stand: [0.5, 1, -0.5], thrusters: HELI_THRUSTERS, rotor: true, salvo: 1, pods: ROCKET_PODS.heli,
    probes: [[0, -4], [0, 11], [-3, 0], [3, 0], [-6, 0], [6, 0], [0, 6], [0, -6], [0, 0]], muzzles: [[-3.5, 1.5, -1], [3.5, 1.5, -1]],
    stall: 0, top: 36, boost: 1.4, accel: 14, brake: 22, turn: 1.4, pitchRate: 1, climb: 14, strafe: 12,
  },
  transport_heli: {
    name: "Transport Helicopter", hp: 160, nose: 6, blocks: transportBlocks, pilot: TRANSPORT_PILOT, stand: [0.5, 1, -2.5], thrusters: TRANSPORT_THRUSTERS, rotor: true, salvo: 1, unarmed: true,
    // bay: vehicles it carries (cargo.js): the cabin is 7 wide and 13 long, a jeep is 3 by 5
    bay: 1,
    probes: [[0, -8], [0, 8], [-4, 0], [4, 0], [-4, -6], [4, -6], [-4, 6], [4, 6], [0, 0]],
    stall: 0, top: 30, boost: 1.3, accel: 9, brake: 18, turn: 0.9, pitchRate: 1, climb: 10, strafe: 8,
  },
  vtol_jet: {...JET, name: "VTOL Jet", hp: 70, blocks: team => vtolBlocks(team, fighterBlocks(team)), vtol: true, stall: 26, top: 66, boost: 1.5, accel: 21, brake: 30, turn: 1.4, pitchRate: 1.3,
    hint: "Pilot: W adds throttle, S cuts it, R boosts, the mouse steers, left click fires, Q drops bombs, X fires rockets. Hold Space to light the lift jets: it climbs and hovers at any speed; Shift sinks gently. Space and Shift together bail out"},
  // The biplane is light: it lifts off at low speed and turns tightly, but it is slow and fragile. tail: how far behind its middle its tail ends (the tow rope's start).
  biplane: {name: "Biplane", hp: 45, wingRoot: 1, nose: 7, tail: 7, blocks: biplaneBlocks, pilot: BIPLANE_PILOT, stand: [0.5, 1, -1], thrusters: BIPLANE_THRUSTERS, salvo: 1, pods: ROCKET_PODS.biplane,
    probes: [[0, -7], [0, 6], [-6, 0], [6, 0], [-3, -3], [3, -3], [-5, -1], [5, -1], [0, 0]], stall: 14, top: 46, boost: 1.25, accel: 14, brake: 20, turn: 1.9, pitchRate: 1.6},
  // The glider has no engine: speed comes from diving (and a biplane's tow), it sinks slowly (sink) and slows in the air (drag, a share of the speed per second) and on the ground (roll).
  glider: {name: "Glider", hp: 35, wingRoot: 1, nose: 6, blocks: gliderBlocks, pilot: GLIDER_PILOT, stand: [0.5, 1, -0.5], thrusters: [], salvo: 0, unarmed: true, glider: true, drag: 0.05, sink: 0.8, roll: 3,
    probes: [[0, -6], [0, 8], [-12, 0], [12, 0], [-6, 0], [6, 0], [0, 0]], stall: 11, top: 55, boost: 1, accel: 0, brake: 0, turn: 1.1, pitchRate: 1.1,
    hint: "Glider: no engine. A biplane waits ahead of you: press W and it tows you up. Q lets go of the rope. Dive to gain speed, level out to glide, hold Space to bail out"},
  // The blimp gunship flies like a helicopter, slowly (rotor), and fires both guns together (twin).
  blimp: {name: "Blimp Gunship", hp: 320, nose: 4, blocks: blimpBlocks, pilot: BLIMP_PILOT, stand: [0.5, 1, -2], bail: [5, 0, 0], thrusters: BLIMP_THRUSTERS, rotor: true, twin: true, salvo: 2, pods: ROCKET_PODS.blimp,
    probes: [[0, -5], [0, 5], [-3, 0], [3, 0], [0, 0]], muzzles: [[-3, 1.5, -3.5], [3, 1.5, -3.5]], stall: 0, top: 12, boost: 1.3, accel: 3, brake: 5, turn: 0.45, pitchRate: 1, climb: 5, strafe: 0,
    hint: "Airship: W and S fly forward and back, Space climbs, Shift descends, the mouse turns and aims the twin guns, left click fires, Q drops bombs, X fires rockets, Space and Shift together bail out"},
  bomber: {
    name: "Bomber", hp: 140, wingRoot: 3, nose: 13, blocks: bomberBlocks, pilot: BOMBER_PILOT, stand: [0.5, 1, -7.5], thrusters: BOMBER_THRUSTERS,
    probes: [[0, -13], [0, 12], [-8, 1], [8, 1], [-4, -4], [4, -4], [-6, 6], [6, 6], [0, 0], [0, 6]],
    stall: 22, top: 52, boost: 1.4, accel: 15, brake: 25, turn: 0.85, pitchRate: 0.8, salvo: 3,
  },
};

/** Pure function. A plane type by id (throws for an unknown one). @example planeType("fighter").name // "Fighter" */
export function planeType(id) {
  const t = PLANES[id];
  if (!t) throw new Error(`fleet: unknown plane type ${id}`);
  return t;
}

/** Pure function. Moves `value` toward `target` by at most `step`. @example approachBy(0, 10, 3) // 3 @example approachBy(9, 10, 3) // 10 */
export const approachBy = (value, target, step) => value < target ? Math.min(target, value + step) : Math.max(target, value - step);

/**
 * Pure function. One step of the flight model. The nose turns toward the aim (the look) at the type's rates, speed follows the throttle (climbing
 * costs speed, diving gives it), and lift follows speed: under the stall the nose sinks and the plane falls. On the ground the plane rolls: it cannot
 * point its nose below the horizon, and it cannot lift before the takeoff speed.
 *
 * Gliders (type.glider) have no engine and sink; a VTOL (type.vtol) with k.climb set hovers or climbs on its lift jets.
 * @param {{yaw: number, pitch: number, speed: number, throttle: number, stalled?: boolean, wing?: number}} s - state (yaw 0 faces -z; pitch positive climbs; stalled: it was stalled last step, and flies again only over STALL_RECOVER times the stall speed; wing: side of a lost wing, -1 left, 1 right)
 * @param {{throttle: number, turn: number, boost: number, aim?: {yaw: number, pitch: number}}} k - keys: throttle -1..1, turn -1 right .. 1 left, boost 0 or 1, the look
 * @param {object} type - a PLANES entry
 * @param {boolean} grounded - wheels on a surface
 * @param {number} dt - seconds
 * @returns {{yaw: number, pitch: number, speed: number, throttle: number, vel: number[], lift: number, stalled: boolean}} vel: [vx, vy, vz] blocks per second
 * @example planeStep({yaw: 0, pitch: 0, speed: 0, throttle: 1}, {throttle: 1, turn: 0, boost: 0}, PLANES.fighter, true, 1).speed // 22
 * @example planeStep({yaw: 0, pitch: 0.5, speed: 60, throttle: 1}, {throttle: 1, turn: 0, boost: 0, aim: {yaw: 0, pitch: 0.5}}, PLANES.fighter, false, 1).vel[1] > 20 // true
 */
export function planeStep(s, k, type, grounded, dt) {
  const throttle = Math.max(0, Math.min(1, s.throttle + k.throttle * THROTTLE_RATE * dt));
  const top = type.top * (k.boost ? type.boost : 1) * throttle;
  const hover = type.vtol ? k.climb ?? 0 : 0; // the lift jets of a VTOL carry it at any speed
  const stallSpeed = type.stall * (s.stalled ? STALL_RECOVER : 1), lift = hover ? 1 : Math.max(0, Math.min(1, (s.speed - stallSpeed * 0.5) / (stallSpeed * 0.5)));
  let speed = s.speed < top ? Math.min(top, s.speed + type.accel * dt) : Math.max(top, s.speed - type.brake * dt * (k.throttle < 0 ? 1 : 0.3));
  const steer = grounded ? GROUND_STEER : lift, wing = grounded ? 0 : s.wing ?? 0;
  const wantYaw = k.aim ? angleDiff(k.aim.yaw, s.yaw) : k.turn * type.turn, yaw = s.yaw + Math.max(-1, Math.min(1, wantYaw * (k.aim ? 3 : 1))) * type.turn * steer * dt - wing * DAMAGE.wingYaw * dt;
  let wantPitch = k.aim ? Math.max(-MAX_PITCH, Math.min(MAX_PITCH, k.aim.pitch)) : 0;
  if (lift < 1) wantPitch = Math.min(wantPitch, -0.6 * (1 - lift)); // under the stall the nose drops
  if (grounded) wantPitch = s.speed < type.stall ? 0 : Math.max(0, wantPitch);
  const pitch = approachBy(s.pitch, wantPitch, type.pitchRate * dt);
  speed = Math.max(0, speed - Math.sin(pitch) * CLIMB_DRAG * dt);
  if (type.drag) speed = Math.max(0, speed - type.drag * speed * dt); // a glider slows in the air by itself
  if (type.roll && grounded) speed = Math.max(0, speed - type.roll * dt); // and on the ground
  const flat = Math.cos(pitch) * speed, vy = Math.sin(pitch) * speed - (1 - lift) * SINK * (grounded ? 0 : 1) - Math.abs(wing) * DAMAGE.wingSink - (grounded ? 0 : type.sink ?? 0) + (hover > 0 ? VTOL.climb : hover < 0 ? -VTOL.descend : 0);
  return {yaw, pitch, speed, throttle, lift, stalled: !grounded && lift < 1, vel: [-Math.sin(yaw) * flat, grounded && vy < 0 ? 0 : vy, -Math.cos(yaw) * flat]};
}

/**
 * Pure function. One step of the helicopter flight model: no stall, no pitch. W and S set the forward speed (a slow back), A and D slide sideways, jump climbs and sneak
 * descends (nothing held: it hovers), and the nose turns toward the look (the door gun fires where you look, the body follows). On the ground it cannot sink.
 *
 * @param {{yaw: number, speed: number, throttle: number, vy?: number}} s - state (speed negative: backing)
 * @param {{throttle: number, turn: number, boost: number, climb?: number, aim?: {yaw: number, pitch: number}}} k - keys
 * @param {object} type - a PLANES entry with `rotor` @param {boolean} grounded @param {number} dt
 * @returns {{yaw: number, pitch: number, speed: number, throttle: number, vy: number, lift: number, vel: number[]}}
 * @example heliStep({yaw: 0, speed: 0, throttle: 0}, {throttle: 0, turn: 0, boost: 0, climb: 1}, PLANES.helicopter, false, 1).vel[1] // 14
 * @example heliStep({yaw: 0, speed: 0, throttle: 0, vy: 0}, {throttle: 0, turn: 0, boost: 0}, PLANES.helicopter, false, 1).vel // [0, 0, 0]
 */
export function heliStep(s, k, type, grounded, dt) {
  const throttle = approachBy(s.throttle, k.throttle > 0 ? 1 : k.throttle < 0 ? -BACK_SHARE : 0, THROTTLE_RATE * 3 * dt);
  const want = throttle * type.top * (k.boost && throttle > 0 ? type.boost : 1);
  const speed = approachBy(s.speed, want, (Math.abs(want) > Math.abs(s.speed) ? type.accel : type.brake) * dt);
  const yaw = s.yaw + Math.max(-1, Math.min(1, (k.aim ? angleDiff(k.aim.yaw, s.yaw) * 2 : k.turn * 1))) * type.turn * dt;
  const slide = k.aim ? k.turn * type.strafe : 0, vyWant = (k.climb ?? 0) * type.climb;
  const vy = approachBy(s.vy ?? 0, vyWant, type.climb * 2 * dt);
  const f = [-Math.sin(yaw), -Math.cos(yaw)], l = [-Math.cos(yaw), Math.sin(yaw)];
  return {yaw, pitch: 0, speed, throttle, vy, lift: 1, vel: [f[0] * speed + l[0] * slide, grounded && vy < 0 ? 0 : vy, f[1] * speed + l[1] * slide]};
}
/** A helicopter backs at this share of its forward speed. */
const BACK_SHARE = 0.4;

/** Pure function. A plane type's design cells in a livery (livery.js): the type's blocks, repainted for friendly planes in a camouflage scheme. */
export const planeCells = (type, team, livery) => camoCells(type.blocks(team), team, livery);

/** Query. A plane type's block grid (failing loudly on a missing block id). */
function planeGrid(type, team, livery) {
  const grid = new VoxelGrid(VoxelGrid.yOffsetFor(-1));
  for (const [x, y, z, id] of planeCells(type, team, livery)) {
    if (id === undefined) throw new Error("fleet: a plane block has no id");
    grid.set(x, y, z, id);
  }
  return grid;
}

/**
 * Pure function. The hint shown when you take the controls of a plane type.
 * @param {object} type - a PLANES entry
 * @example pilotHint(PLANES.fighter).startsWith("Pilot: W adds throttle") // true
 * @example pilotHint(PLANES.transport_heli).includes("jeep") // true
 */
export function pilotHint(type) {
  if (type.hint) return type.hint;
  if (type.unarmed) return "Pilot: W and S fly forward and back, A and D slide, Space climbs, Shift descends, the mouse turns, right click lets go. Your squad and a jeep beside the helicopter ride in the cabin";
  if (type.rotor) return "Pilot: W and S fly forward and back, A and D slide, Space climbs, Shift descends, the mouse turns and aims the door gun, left click fires, Q drops bombs, X fires rockets, right click lets go, Space and Shift together bail out";
  return "Pilot: W adds throttle, S cuts it, R boosts, the mouse steers, left click fires, Q drops bombs (the attack jet fires a missile), X fires rockets, right click lets go, hold Space to bail out. Take off at speed with the nose up";
}

/** The flight controller of a plane: reads the pilot's keys and the look, flies the assembly, puffs exhaust. */
export class PlaneController {
  /** @param {object} [state] - saved state (toJSON) */
  constructor(state = {}) {
    this.type = state.type ?? "fighter";
    this.yaw = state.yaw ?? 0; this.pitch = 0; this.speed = 0; this.throttle = 0; this.lift = 0; this.landed = true;
    this.keys = {throttle: 0, turn: 0, boost: 0, fire: 0, bomb: 0, rocket: 0};
    /** Set each step by the Fleet runtime while the pilot is at the controls: {yaw, pitch} of the look. */
    this.aim = null;
    /** "player" (the plane you fly, or a parked one), "ally" (a wingman) or "enemy" (a raider). A brain (ai.js) flies planes nobody pilots. */
    this.team = state.team ?? "player"; this.brain = null;
    /** The camouflage scheme the plane was built in (livery.js; "none" keeps the team palette); a plane keeps it for life, wing repairs included. */
    this.livery = state.livery ?? (this.team === "enemy" ? "none" : PLAYER_LIVERY.name);
    this.missileClock = 0; this.flareClock = 0; this.rocketClock = 0; this.vy = 0; this.gunYaw = null; this.gunPitch = null;
    this.maxHp = planeType(this.type).hp;
    this.hp = state.hp ?? this.maxHp; this.dying = false; this.deathClock = 0; this.gunClock = 0; this.muzzle = false; this.smokeClock = 0;
    this.hint = pilotHint(planeType(this.type));
    this.exhaustClock = 0;
    /** Damage (DAMAGE): an engine fire, the side of a lost wing (-1 left, 1 right), seconds of a dive or of rest that count against the fire, seconds the bail-out keys were held, last step's stall. */
    this.fire = false; this.wing = 0; this.putOut = 0; this.bailClock = 0; this.stalled = false;
    /** The crew left the plane (hijack/index.js): nobody flies it, so it glides down. A saved plane in the air keeps flying (landed, speed). */
    this.crewGone = false;
    if (state.landed === false) { this.landed = false; this.speed = state.speed ?? 0; }
    /** The tow: a glider's tug (the plane that pulls it) or a tug's glider (not saved: both belong to the fleet). */
    this.tug = null; this.towing = null;
  }

  /**
   * Command. Reads the pilot's keys. A dying plane takes no orders: only the bail-out keys count (hold jump; in a craft where jump climbs, jump and sneak together).
   */
  drive(dt, input) {
    const down = a => input.isDown(a) ? 1 : 0, type = planeType(this.type);
    this.keys = this.dying ? {throttle: 0, turn: 0, boost: 0, fire: 0, bomb: 0, rocket: 0} : {rocket: down("reload"), throttle: down("forward") - down("back"), turn: down("left") - down("right"), boost: down("sprint"), climb: down("jump") - down("sneak"), fire: down("attack"), bomb: down("drop")};
    this.bailClock = down("jump") && (!usesClimbKeys(type) || down("sneak")) ? this.bailClock + dt : 0;
  }

  /** Query. Whether the pilot has held the bail-out keys long enough. */
  get wantsBail() { return this.bailClock >= DAMAGE.bailHold; }

  /**
   * Query. The instrument reading of this plane (hud.js flightInfo).
   * @param {object} asm @param {number|null} ground - blocks over the ground, or null when it is not loaded
   */
  reading(asm, ground) {
    const type = damagedType(planeType(this.type), this);
    return {speed: this.speed, top: type.top, ground, sea: asm.pos[1] - SEA, vy: asm.vel[1], yaw: this.yaw, throttle: this.throttle, hp: this.hp, maxHp: this.maxHp, landed: this.landed,
      stalling: this.stalled, rotor: !!type.rotor, fire: this.fire, wing: this.wing, dying: this.dying, takeoff: type.stall};
  }

  /** Query. The pilot's seat in the plane's frame (feet point): the pilot is pinned there while at the helm (assembly/pilot.js). */
  get seat() { return planeType(this.type).stand; }

  /** Command. The pilot let go: the throttle is cut and the plane rolls to a stop if it can. */
  release() { this.keys = {throttle: 0, turn: 0, boost: 0, fire: 0, bomb: 0, rocket: 0}; this.aim = null; this.throttle = 0; this.bailClock = 0; }

  /** Query. Whether the hull would touch solid terrain at a pose (probe points round the hull). */
  blockedAt(world, x, y, z, yaw) {
    const s = Math.sin(yaw), c = Math.cos(yaw), floats = !!planeType(this.type).floats;
    for (const [lx, lz] of planeType(this.type).probes) {
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      for (const ly of PROBE_Y) { const id = world.getBlock(Math.floor(wx), Math.floor(y + ly), Math.floor(wz)); if (SOLID[id] || (floats && blocks[id]?.liquid)) return true; } // a seaplane rests on water
    }
    return false;
  }

  /** Command. One step of flight (the assembly calls it before it moves). */
  update(dt, asm) {
    const type = damagedType(planeType(this.type), this), world = asm.manager.world, [px, py, pz] = asm.pos;
    if (this.brain && !this.crewGone) this.brain.think(dt, asm, this); // a plane whose pilot has left flies itself no more
    if (this.crewGone && !this.dying && type.rotor && asm !== asm.manager.g.assemblies.helm) this.keys.climb = -SETTLE_SHARE; // a helicopter nobody flies settles down (hijack/index.js); a plane with the throttle cut stalls and sinks by itself
    if (this.dying) this.spinDown(dt, asm);
    else if (this.fire) this.tendFire(dt, asm);
    if (this.tug) { if (this.keys.bomb) this.unhitch(asm.manager.g, asm); if (this.tug && this.followTug(dt, asm)) return; }
    if (this.landed && !this.keys.throttle && !this.keys.climb && this.throttle === 0 && Math.abs(this.speed) < 0.05 && !this.aim) { asm.vel = [0, 0, 0]; return; } // parked: costs nothing
    const g = asm.manager.g;
    if (this.keys.fire && !this.dying && !type.unarmed) fireGuns(g, asm, dt); else this.gunClock = 0;
    this.missileClock = Math.max(0, this.missileClock - dt); this.flareClock = Math.max(0, this.flareClock - dt); this.rocketClock = Math.max(0, this.rocketClock - dt);
    if (this.keys.rocket && !this.dying && type.pods) g.fleet.rockets.fire(asm);
    if (this.keys.bomb && !this.dying && !type.unarmed) { if (type.ordnance === "missile") g.fleet.missiles.fire(asm); else g.fleet.bombs.drop(asm); }
    const keys = {...this.keys, aim: this.aim ?? undefined};
    const rolling = this.landed && !type.rotor ? deckSpeed(deckZone(px, py, pz), this.speed, this.throttle, type.stall, dt) : this.speed; // the catapult and the arrestor wires
    const step = type.rotor ? heliStep({yaw: this.yaw, speed: this.speed, throttle: this.throttle, vy: this.vy}, keys, type, this.landed, dt) : planeStep({yaw: this.yaw, pitch: this.pitch, speed: rolling, throttle: this.throttle, stalled: this.stalled, wing: this.wing}, keys, type, this.landed, dt);
    this.yaw = step.yaw; this.pitch = step.pitch; this.speed = step.speed; this.throttle = step.throttle; this.lift = step.lift; this.vy = step.vy ?? 0;
    if (step.stalled && !this.stalled && asm === g.assemblies.helm) g.say("Stall: nose down and add throttle");
    this.stalled = !!step.stalled;
    if (type.rotor) { this.gunYaw = this.aim?.yaw ?? this.yaw; this.gunPitch = this.aim?.pitch ?? 0; } // the door gun follows the look, not the nose
    let [vx, vy, vz] = step.vel;
    const dx = vx * dt, dy = vy * dt, dz = vz * dt;
    if (this.blockedAt(world, px + dx, py + dy, pz + dz, this.yaw)) { // slide along whatever part of the move is free, vertical first
      if (!this.blockedAt(world, px, py + dy, pz, this.yaw)) { if (this.speed > CRASH_SPEED && this.lift >= 1) this.crash(asm, Math.abs(this.speed)); vx = 0; vz = 0; this.speed = 0; if (this.dying) this.explode(asm); }
      else if (!this.blockedAt(world, px + dx, py, pz + dz, this.yaw)) { vy = dy < 0 ? this.touchdown(world, px + dx, py, pz + dz, dy) / dt : 0; this.pitch = Math.min(this.pitch, 0); }
      else { vx = vy = vz = 0; this.speed = 0; this.pitch = 0; if (this.dying) this.explode(asm); }
    }
    this.landed = vy <= 0 && this.blockedAt(world, px, py - LANDED_GAP, pz, this.yaw);
    asm.vel = [vx, vy, vz];
    asm.quat = quatFromYaw(this.yaw);
    this.animate(dt, asm);
  }

  /**
   * Command. Follows the tug on a tow rope: the glider is pulled to the point TOW.rope behind the tug's tail (a spring: its speed is the tug's plus a pull toward that point), and takes
   * the tug's heading, climb and speed. A tug that is gone or going down lets the glider go.
   * @param {number} dt @param {object} asm @returns {boolean} whether it is still towed
   */
  followTug(dt, asm) {
    const tug = this.tug, tc = tug.controller;
    if (tug.disposed || tc.dying) { this.unhitch(asm.manager.g, asm); return false; }
    const want = tug.toWorld(towPoint(planeType(tc.type), planeType(this.type))), [px, py, pz] = asm.pos;
    asm.vel = [tug.vel[0] + (want[0] - px) * TOW.pull, tug.vel[1] + (want[1] - py) * TOW.pull, tug.vel[2] + (want[2] - pz) * TOW.pull];
    this.yaw = tc.yaw; this.pitch = tc.pitch; this.speed = tc.speed; this.landed = tc.landed; this.lift = 1; this.stalled = false;
    asm.quat = quatFromYaw(this.yaw);
    return true;
  }

  /**
   * Command. Lets go of the tow rope (the pilot's Q, or a tug that is gone): both planes are free.
   * @param {object} g - the game @param {object} asm - the glider
   */
  unhitch(g, asm) {
    const tug = this.tug;
    this.tug = null;
    if (tug) tug.controller.towing = null;
    if (asm === g.assemblies.helm) g.say("You let go of the tow rope");
  }

  /**
   * Query. How far (a negative number, blocks) a plane that wants to move down by `dy` can go before its hull touches the surface: the move is cut at the contact,
   * so a plane that comes down faster than LANDED_GAP per step rests on the deck (counts as landed) and does not stop in the air above it.
   * @param {object} world @param {number} x @param {number} y @param {number} z - the pose after the sideways move @param {number} dy - the wanted move, below 0
   */
  touchdown(world, x, y, z, dy) {
    if (!this.blockedAt(world, x, y + dy, z, this.yaw)) return dy;
    let free = 0, blocked = 1; // shares of dy: free is known clear, blocked is known to touch
    for (let i = 0; i < TOUCHDOWN_STEPS; i++) {
      const mid = (free + blocked) / 2;
      if (this.blockedAt(world, x, y + dy * mid, z, this.yaw)) blocked = mid; else free = mid;
    }
    return dy * free;
  }

  /** Command. A hard hit against terrain: the plane takes as much harm as its speed in blocks per second, and the view shakes. */
  crash(asm, speed) {
    const g = asm.manager.g;
    if (asm === g.assemblies.helm) g.say("Crash! Ease off before you hit a wall");
    g.shakeView(0.6);
    hurtPlane(asm, speed);
  }

  /**
   * Command. The plane was hit (hurtPlane, combat.js) and is still alive: under DAMAGE.fireAt of its health an engine catches fire; a single hit of DAMAGE.wingHit or more under DAMAGE.wingAt
   * tears off a wing (a plane with wings: wingRoot in its type).
   * @param {object} asm @param {number} amount - the harm of this hit
   */
  damaged(asm, amount) {
    const type = planeType(this.type), g = asm.manager.g, mine = asm === g.assemblies.helm;
    if (!this.fire && this.hp <= this.maxHp * DAMAGE.fireAt) { this.fire = true; this.putOut = 0; if (mine) g.say("Engine fire! Dive to put it out, or hold jump to bail out"); }
    if (!this.wing && type.wingRoot !== undefined && amount >= DAMAGE.wingHit && this.hp <= this.maxHp * DAMAGE.wingAt) this.loseWing(asm, Math.random() < 0.5 ? -1 : 1);
  }

  /**
   * Command. Tears off the wing on one side: every block of the type's design farther out than the fuselage on that side is cleared from the assembly, with a burst of debris.
   * @param {object} asm @param {number} side - -1 the left wing (local x < 0), 1 the right
   */
  loseWing(asm, side) {
    const type = planeType(this.type), g = asm.manager.g;
    this.wing = side;
    for (const [x, y, z] of planeCells(type, this.team, this.livery)) if (x * side > type.wingRoot) asm.setBlock(x, y, z, 0);
    g.particles?.burst(asm.toWorld([side * (type.wingRoot + 3), 0.5, 0]), DEBRIS_RGB, 24, 7, 0.9, 1.2, 8);
    g.sound("explosion_small", asm.pos[0], asm.pos[1], asm.pos[2]);
    if (asm === g.assemblies.helm) g.say(`Your ${side < 0 ? "left" : "right"} wing was torn off! Hold jump to bail out`);
  }

  /**
   * Command. The deck crew mends the plane: the fire is out and a lost wing is built again.
   * @param {object} asm
   */
  mend(asm) {
    this.fire = false;
    if (!this.wing) return;
    const type = planeType(this.type);
    for (const [x, y, z, id] of planeCells(type, this.team, this.livery)) if (x * this.wing > type.wingRoot) asm.setBlock(x, y, z, id);
    this.wing = 0;
  }

  /**
   * Command. An engine fire for one step: it burns hull away (DAMAGE.fireBleed of the full health a second; at zero the plane goes down), and goes out when the plane dives fast enough for
   * DAMAGE.putOut seconds or has stood on the ground that long.
   * @param {number} dt @param {object} asm
   */
  tendFire(dt, asm) {
    const g = asm.manager.g, type = planeType(this.type);
    this.hp -= this.maxHp * DAMAGE.fireBleed * dt;
    if (this.hp <= 0) { this.startDying(asm); return; }
    const diving = this.pitch < DAMAGE.putOutPitch && this.speed > damagedType(type, this).top * DAMAGE.putOutSpeed;
    this.putOut = this.landed || diving ? this.putOut + dt : Math.max(0, this.putOut - dt);
    if (this.putOut >= DAMAGE.putOut) { this.fire = false; this.putOut = 0; if (asm === g.assemblies.helm) g.say("The fire is out"); }
  }

  /** Command. Out of health: no more pilot, the nose drops and the plane burns down until it hits something. */
  startDying(asm) {
    this.dying = true; this.keys = {throttle: 0, turn: 0, boost: 0, fire: 0, bomb: 0, rocket: 0};
    this.deathYaw = this.yaw;
    const g = asm.manager.g;
    if (this.brain) for (const m of ejectCrew(asm, g, {kind: crewKind(this.team)})) g.fleet.drops.add(m); // the crew bails out under canopies
    if (g.assemblies.helm === asm) g.say("Your plane is going down: hold jump to bail out");
    g.sound("explosion_small", asm.pos[0], asm.pos[1], asm.pos[2]);
  }

  /** Command. A dying plane: the throttle is held, the nose is pulled down and round, and smoke and fire trail from it. */
  spinDown(dt, asm) {
    this.aim = {yaw: this.deathYaw + SPIN_YAW, pitch: SPIN_PITCH}; this.throttle = 0.5;
    if (planeType(this.type).rotor) this.keys.climb = -1; // a helicopter with a dead engine drops
    this.deathClock += dt;
    if (this.deathClock > DEATH_SECONDS) this.explode(asm);
  }

  /** Command. The wreck blows up where it is and the assembly is removed. */
  explode(asm) {
    const g = asm.manager.g, [x, y, z] = asm.pos;
    g.explode(x, y + 1, z, WRECK_BLAST, {});
    g.assemblies.remove(asm);
  }

  /** Command. Exhaust from the thrusters, more of it at more throttle. */
  animate(dt, asm) {
    const g = asm.manager.g, power = Math.max(this.throttle, 0.2);
    if (this.dying || this.fire) this.burn(dt, asm, g);
    if (!g.particles || this.throttle === 0) return;
    this.exhaustClock += dt * power;
    if (this.exhaustClock < EXHAUST_PERIOD) return;
    this.exhaustClock = 0;
    emitExhaust(g, {thrusters: planeType(this.type).thrusters, toWorld: p => asm.toWorld(p), back: asm.dirToWorld([0, 0, 1]), vel: asm.speed, thrust: power});
  }

  /** Command. Smoke and sparks from a dying plane. */
  burn(dt, asm, g) {
    this.smokeClock -= dt;
    if (this.smokeClock > 0) return;
    this.smokeClock = BURN_PERIOD;
    const at = asm.toWorld([0.5, 2, 3]);
    g.particles.add(at, [0, 1.5, 0], Math.random() < 0.4 ? FIRE_RGB : SMOKE_RGB, BURN_SIZE, BURN_LIFE, -0.3);
  }

  /** Query. The name of the plane's type ("Fighter"), for the captured plane's name (hijack/index.js). */
  get label() { return planeType(this.type).name; }

  toJSON() { return {type: this.type, yaw: this.yaw, team: this.team, livery: this.livery, hp: this.hp, landed: this.landed, speed: this.speed}; }
}

/** A dying plane turns this far (radians) from where it was heading and noses down to this pitch; it blows up with this blast radius. */
const SPIN_YAW = 1.2, SPIN_PITCH = -0.9, WRECK_BLAST = 5;
/** Debris colour of a torn-off wing. */
const DEBRIS_RGB = [0.5, 0.52, 0.56];

/** Pure function. Whether a type is flown with jump and sneak as climb and descend (so the bail-out needs both keys). @example usesClimbKeys(PLANES.helicopter) // true @example usesClimbKeys(PLANES.fighter) // false */
export const usesClimbKeys = type => !!type.rotor || !!type.vtol;
/**
 * A wreck blows up after this many seconds even if it has hit nothing: over land that is not loaded the world has no blocks to hit, so without
 * this limit it would fall for ever (a hard technical reason, not a game rule).
 */
const DEATH_SECONDS = 6;
/** Wreck smoke: seconds between puffs, size, life, colours. */
const BURN_PERIOD = 0.06, BURN_SIZE = 1.1, BURN_LIFE = 1.4, SMOKE_RGB = [0.2, 0.2, 0.22], FIRE_RGB = [1, 0.5, 0.12];
/** Seconds between two exhaust puffs at full power (space/ship.js uses 0.05 for the shuttle). */
const EXHAUST_PERIOD = 0.05;

/**
 * Command. Builds a plane assembly (not added to the manager yet).
 *
 * @param {{x: number, y: number, z: number, yaw?: number, id?: number, state?: object}} o - world position of local (0, 0, 0): the corner of the floor cell under the plane's middle; state may name the `type`
 * @returns {Assembly}
 */
export function buildPlane({x, y, z, yaw = 0, id, state}) {
  const controller = new PlaneController({yaw, ...state}), type = planeType(controller.type);
  const asm = new Assembly({grid: planeGrid(type, controller.team, controller.livery), pos: [x, y, z], quat: quatFromYaw(controller.yaw), kind: PLANE_KIND, name: type.name, id});
  asm.controller = controller;
  asm.shadowPeriod = 0.3;
  asm.regen = {name: PLANE_KIND};
  if (ROTORS[controller.type]) addRotors(asm, ROTORS[controller.type]);
  addSeats(asm, controller.type); // the pilot you see at the controls of a plane nobody on your side flies (seats.js)
  return asm;
}

/**
 * The tow: rope: the free length of rope (blocks) between the tug's tail and the glider's nose; pull: how hard (per second) the glider is pulled to its place behind the tug;
 * height: how high over its field (blocks) a tug takes a glider before it lets go; speed: the tug's speed while it tows (blocks per second, over the glider's stall).
 */
export const TOW = {rope: 12, pull: 5, height: 140, speed: 30};

/**
 * Pure function. Where a glider hangs behind its tug: the tug's local point (its middle line, level with its floor) the tail's length plus the rope plus the glider's nose behind the tug's middle.
 *
 * @param {{tail: number}} tug - a type with `tail` @param {{nose: number}} glider
 * @returns {number[]} local [x, y, z] in the tug's frame
 * @example towPoint({tail: 7}, {nose: 6}) // [0, 0, 25]
 */
export const towPoint = (tug, glider) => {
  if (tug.tail === undefined) throw new Error("fleet: a tug type needs a tail length");
  return [0, 0, tug.tail + TOW.rope + glider.nose];
};

/**
 * Command. Hitches a glider behind a tug (both planes' controllers learn of each other) and puts the glider at its place on the rope.
 * @param {object} glider - plane assembly of a type with `glider` @param {object} tug - plane assembly of a type with `tail`
 */
export function hitch(glider, tug) {
  const gt = planeType(glider.controller.type), tt = planeType(tug.controller.type);
  if (!gt.glider) throw new Error(`fleet: ${gt.name} is not a glider`);
  glider.setPose(tug.toWorld(towPoint(tt, gt)), tug.quat);
  glider.controller.yaw = tug.controller.yaw;
  glider.controller.tug = tug; tug.controller.towing = glider;
}

/** Command. Restores a saved plane (registered with the assembly manager as kind "plane"). */
export function restorePlane(json, assemblies) {
  const asm = buildPlane({x: json.pos[0], y: json.pos[1], z: json.pos[2], id: json.id, state: json.controller ?? undefined});
  asm.setPose(json.pos, json.quat);
  return assemblies.add(asm);
}
