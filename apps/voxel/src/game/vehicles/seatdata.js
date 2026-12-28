/**
 * Seat data: who sits where in every machine that somebody drives or flies (owner msg 295: "Why is the tank operating itself and shooting at me? There's no gnome inside of it").
 * Data only: seats.js turns it into figures. A kind with more seats than crew leaves the last seats empty; a seat table is a list, so a later seat (a loader, a copilot) is a new row.
 *
 * A seat is {role, at, pose, grip, ...}:
 *   role   "driver", "pilot", "gunner", "copilot", "bombardier"...: the first seat is the one that drives, the others fill in order
 *   at     [x, y, z] in the frame the seat is `on`: the point on the floor (or on the seat block) under the hips of a sitter, or the feet of a standing one. Frames: the hull's own
 *          local frame (cell (0, 0, 0) spans 0..1, so a cell's middle is x + 0.5), the nose points to -z
 *   on     "hull" (default) or "turret" (the figure turns with the turret: tank and walker gunners stand in the open hatch)
 *   pose   "sit" or "stand"
 *   seat   height (blocks) of a cushion drawn under a sitter. 0: the block under `at` is already a seat
 *   grip   what the hands hold (seats.js GRIPS): "wheel", "stick", "gun", "rim", "lap"
 *   face   heading of the body from the hull's nose (radians, 0 ahead; a door gunner faces -PI / 2, to the right). The head turns on its own, toward targets
 *   deck   true: sits out in the open on deck (a submarine's deck gunner goes below when it dives)
 */
import {MECH_ROWS, mechKind} from "./mechs.js";
import {VEHICLES} from "./models.js";

/** A figure's head turns at most this far (radians) from the body each way: a neck turns about this far, then the whole body would have to. */
export const NECK_TURN = 1.4;

/** Height of a gnome's feet over the floor when it stands in an open hatch: the torso comes out above the rim (the body of a gnome is 0.4 to 0.85 over its feet). */
const HATCH_DEPTH = 0.7;

/** Seats of the cars of the street (traffic.js, sedan, hatch, sports): one driver, on a low cushion in the windscreen row under the roof. */
const CAR = [{role: "driver", at: [-0.5, 1, 0.5], pose: "sit", seat: 0.15, grip: "wheel"}]; // behind the windscreen, on the left

/** Seats of the jet family: the pilot sits behind the console under the canopy. */
const JET = [{role: "pilot", at: [0.5, 1, -1.5], pose: "sit", seat: 0.55, grip: "stick"}];

/**
 * Pure function. The gunner's seat of a machine with a turret: standing in the open hatch of the turret, so that the torso comes out over the rim (the turret's frame, models.js `turret.hatch`).
 *
 * @param {object} turret - a spec's `turret` (body half sizes, hatch)
 * @returns {object} a seat
 *
 * @example turretSeat(VEHICLES.tank.turret).at // [0, 0.25, 0.5]
 * @example turretSeat(VEHICLES.tank.turret).on // "turret"
 */
export const turretSeat = turret => ({role: "gunner", at: [turret.hatch.at[0], turret.body[1] - HATCH_DEPTH, turret.hatch.at[1]], on: "turret", pose: "stand", grip: "rim"});

/**
 * Pure function. The seats of a walker of a size: the driver stands in the cab behind the console, the gunner in the open hatch of the turret on the roof.
 *
 * @param {number} tier - 1.. (a row of MECH_ROWS)
 * @returns {object[]} seats
 *
 * @example mechSeats(1)[0].at // [0.5, 3, 0.5]
 * @example mechSeats(1)[1].on // "turret"
 */
export const mechSeats = tier => [{role: "driver", at: [0.5, MECH_ROWS[tier - 1].legLen + 1, -MECH_ROWS[tier - 1].hl + 2.5], pose: "stand", grip: "wheel"}, turretSeat(VEHICLES[mechKind(tier)].turret)];

export const SEATS = {
  // ground vehicles (vehicles/models.js)
  tank: [
    {role: "driver", at: [0.5, 2, 2.5], pose: "stand", grip: "wheel"}, // the cab's one free cell, behind the console
    turretSeat(VEHICLES.tank.turret), // up in the open hatch of the turret
  ],
  jeep: [
    {role: "driver", at: [0.5, 1, 1.5], pose: "sit", seat: 0.5, grip: "wheel"},
    {role: "gunner", at: [1.5, 1.5, 0.5], pose: "sit", seat: 0, grip: "gun"}, // the right front seat
  ],
  police_car: [
    {role: "driver", at: [0.5, 1, 0.5], pose: "sit", seat: 0.45, grip: "wheel"},
    {role: "officer", at: [0.5, 1.5, 1.5], pose: "sit", seat: 0, grip: "lap"}, // the back seat block
  ],
  rover: [
    {role: "driver", at: [-0.5, 1.5, 0.5], pose: "sit", seat: 0, grip: "wheel"},
    {role: "passenger", at: [1.5, 1.5, 0.5], pose: "sit", seat: 0, grip: "lap"},
  ],
  car: CAR,
  ...Object.fromEntries(MECH_ROWS.map((r, i) => [mechKind(i + 1), mechSeats(i + 1)])),

  // planes (fleet/plane.js PLANES): the jets share the fighter's cockpit
  fighter: JET, attack_jet: JET, stealth_jet: JET, seaplane: JET, vtol_jet: JET,
  biplane: [{role: "pilot", at: [0.5, 1, -0.5], pose: "sit", seat: 0.5, grip: "stick"}],
  glider: [{role: "pilot", at: [0.5, 1, -0.5], pose: "sit", seat: 0.4, grip: "stick"}],
  helicopter: [
    {role: "pilot", at: [0.5, 1, -0.5], pose: "sit", seat: 0.45, grip: "stick"},
    {role: "gunner", at: [1.5, 1, 0.5], pose: "stand", grip: "gun", face: -Math.PI / 2}, // at the open door on the right, behind the door gun
  ],
  transport_heli: [
    {role: "pilot", at: [0.5, 1, -2.5], pose: "sit", seat: 0.5, grip: "stick"},
    {role: "copilot", at: [-1.2, 1, -2.5], pose: "sit", seat: 0.5, grip: "lap"},
  ],
  blimp: [
    {role: "pilot", at: [0.5, 1, -1.5], pose: "sit", seat: 0.45, grip: "wheel"},
    {role: "gunner", at: [-1.5, 1, -1.5], pose: "stand", grip: "gun"},
  ],
  bomber: [
    {role: "pilot", at: [0.5, 1, -7.5], pose: "sit", seat: 0.55, grip: "stick"},
    {role: "bombardier", at: [0.5, 1, -11.5], pose: "stand", grip: "rim"}, // in the glass nose
  ],

  // ships (fleet/ship.js SHIPS)
  gunboat: [
    {role: "helmsman", at: [0.5, 1, 2.5], pose: "stand", grip: "wheel"},
    {role: "gunner", at: [0.5, 1, -1.5], pose: "stand", grip: "gun", deck: true},
  ],
  destroyer: [
    {role: "helmsman", at: [0.5, 1, 2.5], pose: "stand", grip: "wheel"},
    {role: "gunner", at: [0.5, 1, -5.5], pose: "stand", grip: "gun", deck: true},
  ],
  landing_craft: [{role: "helmsman", at: [0.5, 1, 6.5], pose: "stand", grip: "wheel"}],
  submarine: [
    {role: "helmsman", at: [0.5, 1, 3.5], pose: "stand", grip: "wheel"},
    {role: "gunner", at: [0.5, 1, -4.5], pose: "stand", grip: "gun", deck: true},
  ],

  // player-built craft (assembly/): they have no brain, so a figure shows only when a crew is put aboard
  airship: [{role: "helmsman", at: [0.5, 2, 6.5], pose: "stand", grip: "wheel"}],
  balloon: [{role: "pilot", at: [0.5, 1, 0.5], pose: "stand", grip: "rim"}],
};

/** The creature a crew of a team becomes when it leaves its machine (a key of the creature table; "marine" is fleet/marines.js MARINE_KIND). */
export const CREW_KINDS = {enemy: "bandit_rifleman", ally: "marine", civilian: "gnome"};

/** A crew leaving a moving machine keeps this share of its speed (the same share as the player's own bail-out, fleet/chute.js CHUTE.keep). */
export const KEEP_SPEED = 0.7;

/**
 * What a figure of a team wears: tunic and hat colours, several each, so a crew is not a row of clones. A seat picks by a hash of the machine and the seat number. The hook for gnome faces and
 * personalities (people295): `look` options of seats.js `seatFigure` take everything `gnomeParts` takes, plus `parts` (extra parts appended to the gnome) and `face`.
 */
export const CREW_LOOKS = {
  enemy: [{tunic: "#5a2f2f", hat: "#26262a", beard: "#d8d4cc"}, {tunic: "#4a4a2c", hat: "#7a2a22", beard: "#b8a888"}, {tunic: "#3a3a44", hat: "#a63a2c", beard: "#e6e2da"}],
  ally: [{tunic: "#3a6fc4", hat: "#d8d0b0", beard: "#f2f2ee"}, {tunic: "#2f7a4a", hat: "#e0c060", beard: "#e0dccf"}, {tunic: "#4a5a9a", hat: "#d84a3a", beard: "#cfcabb"}],
  civilian: [{tunic: "#c8a040", hat: "#d84a3a", beard: "#f2f2ee"}, {tunic: "#8a5a9a", hat: "#3a8a5a", beard: "#d8d0b0"}, {tunic: "#7a8a8a", hat: "#c84a4a", beard: "#e6e2da"}, {tunic: "#3a7a8a", hat: "#e0b040", beard: "#cfcabb"}],
};
