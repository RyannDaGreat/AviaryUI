/**
 * The co-op wing of the Larkspur Deep Annex (agents/plans/coop_chambers.md has the design notes and the written solutions). Three rows of
 * chambers run parallel to the first three tiers, north of them, each with a lobby at its west end (cases with Portal Guns, one per player)
 * and an end room at its east end; a corridor joins each lobby and each end room to the tier beside it:
 *   row 0 (tier 1 level): chambers 16 to 18, for one player: the devices of co-op (doors held by buttons) met alone, with a cube to help;
 *   row 1 (tier 2 level): chambers 19 to 21, for two players: one holds, the other crosses, then the other way round;
 *   row 2 (tier 3 level): chamber 22 for two players, chambers 23 and 24 for three.
 * The co-op chambers use no cubes and no mirrors: buttons pressed by players (site.js counts the other players' bodies too), doors held
 * open by buttons, bridges held by buttons, launch pads and portals; so they work the same on every player's screen.
 * Chamber frame as in chambers.js: cu 0 at the entry to 16, cv -7 (north) .. 7, y up from the floor; the rows run east (no mirroring).
 */
import {CH_H, PIT_DEPTH, TIER_Y, MID_V, DOOR_H, MIN_GROUND} from "./constants.js";
import {buildChamber, pit, strip, button, hatch, emitter, pad} from "./chambers.js";

/** How far north (v) the middle of a co-op row lies from the tier's middle: a row's rooms span COOP_V +- 7, its hull COOP_V +- 9. */
export const COOP_V = -26;
/** The first chamber number of the wing (1 to 15 are the tiers'), and the rows: chamber numbers and the players each chamber is for. */
export const COOP_FIRST = 16;
export const COOP_ROWS = [
  {tier: 0, chambers: [[16, 1], [17, 1], [18, 1]]},
  {tier: 1, chambers: [[19, 2], [20, 2], [21, 2]]},
  {tier: 2, chambers: [[22, 2], [23, 3], [24, 3]]},
];
/** Local u of a row's rooms: the lobby (west), the chambers (chamberU of plan.js with the same stride), the end room (east). */
const LOBBY = [-4, 4], END = [79, 85], FIRST_CH_U = 6, STRIDE = 27, CH_W = 17, REST_W = 7, EXIT_WALL = 2;
/** Corridors from the tier's end rooms (their north wall at v -8) to the row's rooms (south wall at COOP_V + 8): u of their middle, half width, height. */
const LINK_U = {west: 0, east: 82}, LINK_HALF = 1, LINK_H = 3;
/** Hull of a row (local u, v from COOP_V). */
const HULL_U = [-6, 87], HULL_HALF_V = 9;
/** Ground samples over the wing (u from, to, step; v from, to, step): the wing is only built where the ground covers it like the tiers. */
const SAMPLE_U = [-8, 88, 12], SAMPLE_V = [COOP_V - 10, COOP_V + 8, 9];
/** The ceiling row of a chamber interior (chambers.js TOP) and a door's half width. */
const TOP = 6, DOOR_HALF = 1;
/** Top row of the low glass wall of chamber 17: too high to jump, low enough to shoot over (rows 0..3), and a drop of 3 from the portal over it is safe (player.js safeFall 3.2). */
const LOW_WALL = 3;

/**
 * Pure function. Whether the ground over the wing is high enough everywhere to cover it (MIN_GROUND), so the wing never breaks the surface.
 *
 * @param {(x: number, z: number) => number} groundY - ground height at a column
 * @param {number} ox @param {number} oz - the annex origin
 * @returns {boolean}
 *
 * @example wingFits(() => 60, 0, 0) // true
 * @example wingFits(() => 40, 0, 0) // false
 */
export function wingFits(groundY, ox, oz) {
  for (let u = SAMPLE_U[0]; u <= SAMPLE_U[1]; u += SAMPLE_U[2]) for (let v = SAMPLE_V[0]; v <= SAMPLE_V[1]; v += SAMPLE_V[2]) if (groundY(ox + u, oz + v) < MIN_GROUND) return false;
  return true;
}

/**
 * Pure function. The rectangle (x0, z0, x1, z1) the wing covers, hull included.
 *
 * @example wingRect(0, 0) // [-6, -35, 87, -17]
 */
export const wingRect = (ox, oz) => [ox + HULL_U[0], oz + COOP_V - HULL_HALF_V, ox + HULL_U[1], oz + COOP_V + HULL_HALF_V];

/**
 * Command. Builds the co-op wing into the plan: the three rows, their lobbies with Portal Gun cases, rest rooms, end rooms and the corridors
 * to the tiers. Appends rooms to `k.lab.rooms` (kinds "lobby", "chamber", "rest", "coop_end", "link") and chambers to `k.lab.chambers`.
 *
 * @param {object} k - plan.js plan context {lab, X, Z, op, lbox, lput}
 * @returns {void}
 */
export function buildCoopWing(k) {
  const {lab, X, Z} = k;
  lab.doors = lab.doors ?? [];
  lab.cases = lab.cases ?? [];
  for (const row of COOP_ROWS) {
    const F = TIER_Y[row.tier];
    // the row's frame: v measured from its middle line
    const rk = {...k, Z: v => Z(v + COOP_V), lbox: (u0, y0, v0, u1, y1, v1, key) => k.lbox(u0, y0, v0 + COOP_V, u1, y1, v1 + COOP_V, key)};
    rk.lput = (u, y, v, key) => rk.lbox(u, y, v, u, y, v, key);
    rk.lbox(HULL_U[0], F - PIT_DEPTH - 2, -HULL_HALF_V, HULL_U[1], F + CH_H, HULL_HALF_V, "lab_panel_dark");
    const room = (kind, u0, u1, extra = {}) => {
      rk.lbox(u0, F, -MID_V, u1, F + CH_H - 1, MID_V, "air");
      rk.lbox(u0, F - 1, -MID_V, u1, F - 1, MID_V, kind === "chamber" ? "lab_floor" : "lab_floor_white");
      rk.lbox(u0, F + CH_H, -MID_V, u1, F + CH_H, MID_V, "lab_ceiling");
      for (let u = u0 + 3; u <= u1 - 1; u += 5) for (const v of [-4, 0, 4]) rk.lput(u, F + CH_H, v, "lab_light");
      const r = {kind, tier: row.tier, coop: true, y0: F, y1: F + CH_H - 1, x0: X(u0), x1: X(u1), z0: rk.Z(-MID_V), z1: rk.Z(MID_V), ...extra};
      lab.rooms.push(r);
      return r;
    };
    const players = Math.max(...row.chambers.map(([, p]) => p));
    lobby(rk, room("lobby", LOBBY[0], LOBBY[1], {players}), F, players);
    row.chambers.forEach(([n, p], i) => {
      const u0 = FIRST_CH_U + STRIDE * i, r = room("chamber", u0, u0 + CH_W - 1, {n});
      buildChamber(rk, {n, t: row.tier, F, dir: 1, u0, room: r, build: COOP_BUILDS[n], players: p});
      rk.lput(u0 - 1, F + 5, 0, `lab_players_${p}`); // under the chamber number: how many it is for
      if (i < row.chambers.length - 1) { const ru0 = u0 + CH_W + EXIT_WALL; room("rest", ru0, ru0 + REST_W - 1); rk.lput(ru0 + 3, F, -6, "bench_oak@2"); rk.lput(ru0 + 1, F, 6, "plant_fern"); }
    });
    room("coop_end", END[0], END[1]);
    rk.lput(END[0] + 3, F, -6, "plant_monstera");
    link(k, F, LINK_U.west, row.tier); link(k, F, LINK_U.east, row.tier);
  }
}

/**
 * Command. A row's lobby: a case with a Portal Gun for each player on the north wall (on a dark plinth), the players sign over the door.
 *
 * @param {object} rk - the row's plan context
 * @param {object} r - the lobby's room record
 * @param {number} F - floor y
 * @param {number} players - how many cases
 */
function lobby(rk, r, F, players) {
  const CASE_V = -6, CASE_GAP = 4; // cases stand CASE_GAP apart, centred on the lobby (cells: two cases at u -2 and 2)
  for (let i = 0; i < players; i++) {
    const u = (LOBBY[0] + LOBBY[1]) / 2 + (i - (players - 1) / 2) * CASE_GAP;
    rk.lput(u, F, CASE_V, "lab_panel_dark"); rk.lput(u, F + 1, CASE_V, "lab_case");
    rk.lab.cases.push([rk.X(u), F + 1, rk.Z(CASE_V)]);
  }
  rk.lput(0, F + 3, MID_V + 1, `lab_players_${players}`);
}

/**
 * Command. A corridor from a tier's end room north to the co-op row beside it, through both hulls (lined with dark panels), with a light.
 *
 * @param {object} k - plan context (tier frame)
 * @param {number} F - floor y
 * @param {number} uc - middle u
 * @param {number} tier
 */
function link(k, F, uc, tier) {
  const {lab, X, Z, lbox, lput} = k, v0 = COOP_V + MID_V + 1, v1 = -MID_V - 1;
  lbox(uc - LINK_HALF - 1, F - 1, v0, uc + LINK_HALF + 1, F + LINK_H, v1, "lab_panel_dark");
  lbox(uc - LINK_HALF, F, v0, uc + LINK_HALF, F + LINK_H - 1, v1, "air");
  lbox(uc - LINK_HALF, F - 1, v0, uc + LINK_HALF, F - 1, v1, "lab_floor");
  lput(uc, F + LINK_H, (v0 + v1) >> 1, "lab_light");
  for (const v of [v0, v1]) { lbox(uc - LINK_HALF - 1, F + LINK_H, v, uc + LINK_HALF + 1, F + LINK_H, v, "lab_hazard"); }
  lab.rooms.push({kind: "link", tier, coop: true, y0: F, y1: F + LINK_H - 1, x0: X(uc - LINK_HALF), x1: X(uc + LINK_HALF), z0: Z(v0), z1: Z(v1)});
}

/* ------------------------------------------------------------------ devices of the wing */

/**
 * Command. A glass wall across the room at column cu, from cv0 to cv1, from the floor up to row `top` (the ceiling unless lower).
 *
 * @param {object} c - chamber context (chambers.js buildChamber)
 */
function glassWall(c, cu, cv0, cv1, top = TOP) { c.cb(cu, 0, cv0, cu, top, cv1, "lab_glass"); }

/**
 * Command. A door of light bars in column cu (or along row cv when `alongCv`), cells cv0..cv1 (cu0..cu1), DOOR_H tall: open while any of
 * `buttons` is pressed (site.js). Returns nothing; the door goes to `lab.doors`.
 *
 * @param {object} c - chamber context
 * @param {number[]} a - [cu0, cu1] columns of the door cells
 * @param {number[]} b - [cv0, cv1] rows of the door cells
 * @param {string[]} buttons - button ids
 */
function door(c, [cu0, cu1], [cv0, cv1], buttons) {
  const cells = [];
  for (let cu = cu0; cu <= cu1; cu++) for (let cv = cv0; cv <= cv1; cv++) for (let y = 0; y < DOOR_H; y++) {
    const [x, z] = c.pt(cu, cv);
    cells.push([x, c.F + y, z]);
  }
  c.cb(cu0, 0, cv0, cu1, DOOR_H - 1, cv1, "lab_gate");
  c.lab.doors.push({chamber: c.n, cells, buttons});
}

/**
 * The co-op wing's chambers, by number. Each gets the context of `buildChamber` and must set `c.ch.need`. The written solutions are in
 * agents/plans/coop_chambers.md; `SOLUTIONS` below holds each one as steps for the scripted playtests.
 */
const COOP_BUILDS = {
  // 16. Hold the Door (1): a glass wall with a door; the button that holds the door is on your side; a cube holds it while you go through
  16: c => {
    glassWall(c, 9, -MID_V, MID_V);
    const hold = button(c, 4, 4, "door");
    door(c, [9, 9], [-DOOR_HALF, DOOR_HALF], [hold]);
    hatch(c, 2, -4);
    c.ch.need = {buttons: [button(c, 15, 0, "gate")]};
  },
  // 17. Two Doors, One Cube (1): two glass walls, each door held by a button before it; one cube; portals carry the cube past the first wall
  // (it is LOW_WALL high, so a shot flies over it to the strip high on the wall behind it; you come out of that portal and drop to the floor)
  17: c => {
    glassWall(c, 6, -MID_V, MID_V, LOW_WALL); glassWall(c, 11, -MID_V, MID_V);
    const a = button(c, 3, 4, "door"), b = button(c, 8, 4, "door");
    door(c, [6, 6], [-DOOR_HALF, DOOR_HALF], [a]); door(c, [11, 11], [-DOOR_HALF, DOOR_HALF], [b]);
    hatch(c, 2, -4);
    strip(c, "n", 1, 3); strip(c, "n", 7, 9, LOW_WALL);
    c.ch.need = {buttons: [button(c, 15, 0, "gate")]};
  },
  // 18. Bridge Freight (1): an always-on bridge points the wrong way; portals bend it over the pit; carry the cube across it to the button that
  // holds the door to the exit
  18: c => {
    pit(c, 5, 12);
    strip(c, "s", 1, 5); strip(c, "w", 2, 6);
    emitter(c, 3, -MID_V, 0, 1, {always: true});
    hatch(c, 1, -4);
    glassWall(c, 14, -MID_V, MID_V);
    const hold = button(c, 13, -4, "door");
    door(c, [14, 14], [-DOOR_HALF, DOOR_HALF], [hold]);
    c.ch.need = {buttons: [button(c, 15, 0, "gate")]};
  },
  // 19. Hold It Open (2): a glass wall with a door; a button on each side holds it; both must stand on the exit buttons
  19: c => {
    glassWall(c, 8, -MID_V, MID_V);
    const near = button(c, 4, 5, "door"), far = button(c, 12, -5, "door");
    door(c, [8, 8], [-DOOR_HALF, DOOR_HALF], [near, far]);
    c.ch.need = {buttons: [button(c, 15, -3, "gate"), button(c, 15, 3, "gate")]};
  },
  // 20. Two Bridges (2): one player holds the near button and the other crosses on its bridge; the far button (an exit button too) lights a
  // bridge back the other way
  20: c => {
    pit(c, 5, 12);
    const nearHold = button(c, 2, -6, "bridge");
    emitter(c, 4, -3, 1, 0, {button: nearHold});
    const farHold = button(c, 15, -6, "gate"); // off the first bridge's lanes (cv -4..-2), which run on to the far wall
    emitter(c, 13, 3, -1, 0, {button: farHold});
    c.ch.need = {buttons: [farHold, button(c, 15, 6, "gate")]};
  },
  // 21. Keep the Alcove Open (2): portals take you over the pit into a glass alcove whose door is held from the near side or from the far side
  21: c => {
    pit(c, 5, 12);
    strip(c, "n", 1, 3); strip(c, "n", 13, 15);
    c.cb(13, 0, -4, 16, TOP, -4, "lab_glass"); // the alcove's south wall (its west side opens onto the pit)
    const near = button(c, 2, 5, "door"), far = button(c, 15, 4, "gate");
    door(c, [14, 14], [-4, -4], [near, far]);
    c.ch.need = {buttons: [far, button(c, 13, 1, "gate")]};
  },
  // 22. Everybody Across (2): a pad throws one player onto an island; the island button lights a bridge for the other; the far button lights a
  // bridge off the island
  22: c => {
    const {cb} = c;
    pit(c, 4, 13);
    cb(8, -PIT_DEPTH - 1, -MID_V, 9, -2, MID_V, "lab_panel_dark"); cb(8, -1, -MID_V, 9, -1, MID_V, "lab_floor"); // the island
    pad(c, 2, 0, 9, -4);
    const island = button(c, 8, 2, "bridge");
    emitter(c, 3, 5, 1, 0, {button: island});
    const far = button(c, 14, -5, "gate");
    emitter(c, 9, -1, 1, 0, {button: far});
    c.ch.need = {buttons: [far, button(c, 15, 3, "gate")]};
  },
  // 23. Three Keys (3): two glass walls, each door held from either side; three exit buttons
  23: c => {
    glassWall(c, 6, -MID_V, MID_V); glassWall(c, 11, -MID_V, MID_V);
    const a = button(c, 3, 5, "door"), b = button(c, 8, -5, "door"), cc = button(c, 9, 5, "door"), d = button(c, 14, -5, "door");
    door(c, [6, 6], [-DOOR_HALF, DOOR_HALF], [a, b]); door(c, [11, 11], [-DOOR_HALF, DOOR_HALF], [cc, d]);
    c.ch.need = {buttons: [button(c, 15, -2, "gate"), button(c, 15, 2, "gate"), button(c, 13, 5, "gate")]};
  },
  // 24. Bridge Chain (3): two pits; the near button lights the first bridge, the middle button the second; two far buttons light the bridges
  // back; three exit buttons. Each pair of bridges over a pit uses its own lanes, and a kerb stops a bridge at the middle floor (a bridge's lanes
  // run on until something stops each one), so no bridge crosses both pits.
  24: c => {
    pit(c, 3, 6); pit(c, 10, 13);
    const near = button(c, 0, -6, "bridge"), mid = button(c, 8, -6, "bridge"), f1 = button(c, 15, 6, "gate"), f2 = button(c, 16, -6, "gate");
    c.cb(9, 0, -5, 9, 0, -3, "lab_panel_dark"); c.cb(7, 0, 3, 7, 0, 5, "lab_panel_dark"); // the kerbs
    emitter(c, 2, -4, 1, 0, {button: near}); // lanes -5..-3 over pit 1, stopped by the kerb at cu 9
    emitter(c, 9, -1, 1, 0, {button: mid}); // lanes -2..0 over pit 2
    emitter(c, 7, 1, -1, 0, {button: f1}); // lanes 0..2 back over pit 1
    emitter(c, 14, 4, -1, 0, {button: f2}); // lanes 3..5 back over pit 2, stopped by the kerb at cu 7
    c.ch.need = {buttons: [f1, f2, button(c, 15, -4, "gate")]};
  },
};
