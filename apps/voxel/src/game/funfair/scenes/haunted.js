/**
 * The haunted park: the ghost train (a dark ride through a building with a skull over its door), the haunted house (a manor with a tower whose lift carries riders up and drops them,
 * bats circling) and the graveyard maze (hedges and gravestones, ghosts floating over it). Purple and black plaster, slate, bone, lanterns and pumpkins.
 */
import {ID} from "../../blocks.js";
import {rng} from "../../noise.js";
import {towerAt} from "../cycle.js";
import {makePath, paintPath} from "../frame.js";
import {Drift, clockOf} from "../drive.js";
import {cells, plaster, seat, trainSpecs, mazeOf, MIDDLE} from "./kit.js";

/* ---------- the ghost train ---------- */
/** The building: half length (u) and half width (v), the wall height; the facade's height at the middle and the portal's half width. */
const HOUSE = {u: 17, v: 11, wall: 4, facade: 11, portal: 3};
/** The track's centre line: the station on the walk side (u 13, v 0), then round the building. */
const TRAIN_LOOP = [[13, 1, 0], [13, 1, 7], [-13, 1, 7], [-13, 1, -7], [13, 1, -7]];
/** The skull over the portal, as rows from the top (y 10) down: B bone, o eye, n nose, t teeth (bone and black in turn), . nothing; the columns run over v -3..3. */
const SKULL = ["..BBB..", ".BBBBB.", "BooBooB", "BBBnBBB", ".BtBtB."];

/** Pure function. A ghost train car: a purple body, a skull on the nose, two seats. The nose is -z, the floor layer y = 0 around cell (0, 0). */
function ghostCar({main, accent}) {
  const {put, fill, list} = cells();
  fill(-1, 0, -2, 1, 0, 2, ID.plaster_black); fill(-1, 1, -1, -1, 1, 2, plaster(main)); fill(1, 1, -1, 1, 1, 2, plaster(main)); fill(-1, 1, 2, 1, 1, 2, plaster(main));
  fill(-1, 1, -2, 1, 1, -2, plaster(main)); put(0, 1, -2, ID.bone_block); put(0, 2, -2, ID.lantern); put(0, 0, -3, plaster(accent)); put(0, 1, 0, seat("red")); put(0, 1, 1, seat("red"));
  return list();
}

const ghosttrain = {
  /** Command. A dark building with a slate roof, a gable and a skull over the portal, a station platform, blue lights, coffins, bone piles, webs and a crypt in the middle; the track runs inside. */
  draw(F, look) {
    const {main, trim, accent} = look.colours, {u: HU, v: HV, wall, facade, portal} = HOUSE;
    F.fill(-HU, 0, -HV, HU, 0, HV, ID.slate_tile);
    for (let y = 1; y <= wall; y++) {
      const id = y === wall ? plaster(trim) : plaster(main);
      F.fill(-HU, y, -HV, HU, y, -HV, id); F.fill(-HU, y, HV, HU, y, HV, id); F.fill(-HU, y, -HV, -HU, y, HV, id);
    }
    F.fill(-HU, 5, -HV, HU, 5, HV, ID.plaster_black);
    for (let k = 0; k < 4; k++) F.fill(-HU + 1 + k, 6 + k, -HV + 1 + k, HU - 2 - k, 6 + k, HV - 1 - k, ID.slate_tile); // the roof rises in four steps behind the facade
    for (let v = -HV; v <= HV; v++) { // the facade, two blocks thick, higher in the middle
      const h = Math.max(5, facade - (Math.abs(v) >> 1));
      for (const u of [HU - 1, HU]) F.fill(u, 1, v, u, h, v, (v + 12) % 4 < 2 ? plaster(main) : plaster(trim));
    }
    for (const u of [HU - 1, HU]) F.fill(u, 1, -portal, u, wall, portal, 0);
    SKULL.forEach((row, i) => [...row].forEach((c, j) => {
      if (c === ".") return;
      F.set(HU + 1, 10 - i, j - 3, c === "B" ? ID.bone_block : c === "t" ? (j & 1 ? ID.plaster_black : ID.bone_block) : ID.plaster_black);
    }));
    F.fill(HU - 4, 0, -portal - 1, HU - 2, 0, portal + 1, ID.flagstone); // the platform
    F.set(HU - 2, 1, -portal - 1, ID.fence); F.set(HU - 2, 1, portal + 1, ID.fence);
    for (let u = -HU + 4; u <= HU - 4; u += 6) for (const v of [-HV + 1, HV - 1]) F.set(u, 3, v, ID.fairy_blue);
    for (const [u, v] of [[-15, -10], [-15, 10], [-6, -10], [-6, 10], [4, -10], [4, 10]]) F.set(u, 1, v, ID.coffin);
    for (const [u, v] of [[-14, -9], [-14, 9], [9, -9], [9, 9]]) { F.set(u, 1, v, ID.bone_block); F.set(u + 1, 1, v, ID.bone_block); F.set(u, 2, v, ID.bone_block); F.set(u, 4, v, ID.web); }
    for (const [u, v] of [[-16, -10], [-16, 10], [HU - 2, -10], [HU - 2, 10]]) F.set(u, 4, v, ID.web);
    F.fill(-2, 1, -1, 2, 1, 1, ID.stone_brick); F.set(0, 2, 0, ID.coffin); F.fill(-2, 2, -1, -2, 3, -1, ID.bone_block); F.fill(2, 2, 1, 2, 3, 1, ID.bone_block); F.set(0, 3, 0, ID.lantern);
    for (const u of [-9, 9]) { F.fill(u, 1, 0, u, 3, 0, plaster("white")); F.set(u, 2, 0 + 0, plaster("white")); F.set(u, 4, 0, ID.fairy_blue); } // pale ghosts standing in the middle, each under a light
    for (const v of [-9, -5, 5, 9]) { F.set(HU + 1, 1, v, ID.pumpkin); F.set(HU + 1, 2, v, ID.lantern); } // pumpkins with lanterns at the front
    paintPath(F, makePath(TRAIN_LOOP, {closed: true, rounds: 3}), {half: 1, floor: ID.plaster_gray, wall: plaster(accent), wallHeight: 0});
  },
  /** Query. Three cars on the loop: they wait at the platform, then run through the building and back (belted while they move). */
  rides(R) {
    const path = makePath(TRAIN_LOOP, {closed: true, rounds: 3});
    return {assemblies: trainSpecs(R, {path, cycle: {kind: "loop", length: path.length, speed: 4, dwell: 12}, cars: 3, gap: 6, make: () => ghostCar(R.look.colours), kind: "funfair_ghosttrain", name: "Ghost train", seats: "belt"}), steppers: []};
  },
};

/* ---------- the haunted house ---------- */
/** The tower: its centre (u), half width, height; the lift's shaft is 5 wide inside it. The main hall: u from -10 to 2, v from -9 to 9, walls to y 7. */
const TOWER = {u: 6, half: 3, height: 18, lift: 14};
/** The bats circle the hall's roof this high over the ground (above the ridge and the chimney). */
const BAT_Y = 18;
/** The lift's cycle: like the drop tower's, only shorter and gentler. */
const LIFT = {rise: TOWER.lift, load: 14, lift: 9, hold: 3, unload: 7, brake: 0.35};

/** Pure function. The lift's cage: a 3 by 3 floor, a fence round it open on the side toward the door (+x), two seats. Floor layer y = 0 around cell (0, 0). */
function cageCells({main}) {
  const {put, fill, list} = cells();
  fill(-1, 0, -1, 1, 0, 1, plaster(main));
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if ((x || z) && !(x === 1 && z === 0)) fill(x, 1, z, x, 2, z, ID.fence);
  put(-1, 1, -1, seat("red")); put(-1, 1, 1, seat("red")); put(-1, 3, 0, ID.lantern);
  return list();
}

/** Controller of the lift's cage: the drop tower's cycle on a shorter shaft (it loads, climbs, hangs, drops and brakes). */
class Lift {
  /** @param {number[]} at - world [x, y, z] of the cage at the bottom @param {() => number} [now] */
  constructor(at, now = Date.now) { this.at = at; this.now = now; }

  /** Query. The cycle now: {height, phase, belted}. */
  state() { return towerAt(LIFT, clockOf(this.now)); }

  /** Command. Puts the cage at its height. */
  update(dt, asm) { void dt; asm.pos = [this.at[0], this.at[1] + this.state().height, this.at[2]]; }
}

/** Pure function. A bat: a black body with two wings. Floor layer y = 0 around cell (0, 0). */
function batCells() {
  const {put, fill, list} = cells();
  put(0, 0, 0, ID.plaster_black); put(0, 1, 0, ID.plaster_black); fill(-2, 0, 0, -1, 0, 0, ID.plaster_black_slab); fill(1, 0, 0, 2, 0, 0, ID.plaster_black_slab);
  return list();
}

const hauntedhouse = {
  /** Command. A manor with a slate gable roof, lit windows, a chimney, a hall inside (coffins, a chandelier, webs), a tower with a pointed roof, a lift shaft in it and a yard with gravestones and dead trees. */
  draw(F, look) {
    const {main, trim, accent} = look.colours, {u: TU, half, height} = TOWER;
    F.fill(-10, 0, -9, 2, 0, 9, ID.slate_tile);
    for (let y = 1; y <= 7; y++) {
      const id = y === 7 ? plaster(trim) : y < 2 ? plaster("black") : plaster(main);
      F.fill(-10, y, -9, 2, y, -9, id); F.fill(-10, y, 9, 2, y, 9, id); F.fill(-10, y, -9, -10, y, 9, id); F.fill(2, y, -9, 2, y, 9, id);
    }
    for (let k = 0; k < 7; k++) F.fill(-10 + k, 8 + k, -9, 2 - k, 8 + k, 9, ID.slate_tile); // the gable roof along v
    for (const y of [3, 4]) for (let v = -7; v <= 7; v += 4) { F.set(-10, y, v, ID.lantern_paper_warm); F.set(2, y, v, ID.lantern_paper_warm); }
    for (const u of [-8, -4, 0]) for (const y of [3, 4]) { F.set(u, y, -9, ID.lantern_paper_warm); F.set(u, y, 9, ID.lantern_paper_warm); }
    F.fill(-8, 8, 4, -8, 16, 4, ID.stone_brick); F.fill(-7, 8, 4, -7, 12, 4, ID.stone_brick); // the chimney
    
    for (const [u, v] of [[-9, -6], [-9, 6], [-9, 0], [1, -8], [1, 8]]) F.set(u, 1, v, ID.coffin);
    for (const [u, v] of [[-9, -8], [-9, 8], [2, -8], [2, 8]]) F.set(u, 7, v, ID.web);
    F.fill(-4, 5, 0, -4, 7, 0, ID.chain); F.set(-4, 4, 0, ID.lantern); F.set(-5, 4, 0, ID.lantern); F.set(-3, 4, 0, ID.lantern); F.fill(-4, 1, -3, -4, 1, -2, ID.counter_white); F.set(-4, 2, -3, ID.pumpkin);
    // the tower
    for (let y = 1; y <= height; y++) {
      const id = y % 6 < 2 ? plaster(trim) : plaster(main);
      F.fill(TU - half, y, -half, TU + half, y, -half, id); F.fill(TU - half, y, half, TU + half, y, half, id); F.fill(TU - half, y, -half, TU - half, y, half, id); F.fill(TU + half, y, -half, TU + half, y, half, id);
    }
    F.fill(TU + half, 1, -1, TU + half, 3, 1, 0); F.fill(TU - half, 1, -1, TU - half, 3, 1, 0); F.fill(2, 1, -1, 2, 3, 1, 0); // the lift's door toward the walk, and the doors to the hall
    for (const y of [15, 16]) for (const [u, v] of [[TU, -half], [TU, half], [TU + half, 0]]) F.set(u, y, v, ID.glass);
    F.fill(TU - half, height + 1, -half, TU + half, height + 1, half, ID.plaster_black);
    for (let k = 0; k < 4; k++) F.fill(TU - half + 1 + k, height + 2 + k, -half + 1 + k, TU + half - 1 - k, height + 2 + k, half - 1 - k, ID.slate_tile);
    F.fill(TU, height + 6, 0, TU, height + 8, 0, ID.fence); F.set(TU + 1, height + 8, 0, plaster("black"));
    F.fill(TU - half + 1, 0, -half + 1, TU + half - 1, 0, half - 1, 0); F.fill(TU - half + 1, -1, -half + 1, TU + half - 1, -1, half - 1, ID.basalt_brick); // the lift's pit: the cage's floor lies level with the walk
    F.set(TU + half + 1, 1, -2, ID.pumpkin); F.set(TU + half + 1, 1, 2, ID.pumpkin);
    for (const [u, v] of [[6, 6], [9, 7], [6, -7], [9, -6]]) { F.fill(u, 1, v, u, 2, v, ID.stone_brick); F.set(u, 3, v, ID.stone_brick_slab); F.set(u, 1, v + 1, ID.moss_patch); }
    for (const [u, v] of [[9, 9], [9, -9]]) { F.fill(u, 1, v, u, 5, v, ID.snag_log); F.fill(u - 1, 4, v, u - 1, 5, v, ID.snag_log); F.set(u - 2, 5, v, ID.snag_log); }
    F.fill(-10, 1, -10, -10, 3, -10, ID.cage_bars); F.set(-10, 4, -10, ID[look.lamp]); F.fill(-10, 1, 10, -10, 3, 10, ID.cage_bars); F.set(-10, 4, 10, ID[look.lamp]);
    void accent;
  },
  /** Query. The lift's cage rises in the tower with its riders, hangs and drops, and three bats circle the tower's top. */
  rides(R) {
    const {O, centre, front} = R.frame, at = [O[0] + centre[0] + front * TOWER.u, O[1], O[2] + centre[1]];
    const cage = {kind: "funfair_lift", name: "Haunted lift", cells: cageCells(R.look.colours), pivot: [0, 0, 0], seats: "belt", at, controller: new Lift(at, R.now)};
    const bats = [0, 2.1, 4.2].map(phase => {
      const pos = [O[0] + centre[0] - front * 3 + 0.5, O[1] + BAT_Y, O[2] + centre[1] + 0.5];
      return {kind: "funfair_bat", name: "Bat", cells: batCells(), pivot: MIDDLE, seats: null, at: pos, controller: new Drift({pos, radius: 4, spin: 0.8, bob: 0.8, phase, pivot: MIDDLE, now: R.now})};
    });
    return {assemblies: [cage, ...bats], steppers: []};
  },
};

/* ---------- the graveyard maze ---------- */
/** The maze: rooms across and down, and the height of the hedge. The ghosts float this high over it (the hedge and the stones are lower). */
const YARD = {cols: 8, rows: 5, hedge: 3, ghostY: 5};

/** Pure function. A ghost: a white sheet 3 by 3 with a wavy hem, two black eyes and a mouth on the nose side (-z). Floor layer y = 0 around cell (0, 0). */
function ghostCells() {
  const {put, fill, list} = cells();
  fill(-1, 1, -1, 1, 1, 1, ID.plaster_white); fill(-1, 2, -1, 1, 2, 1, ID.plaster_white_slab);
  for (const [x, z] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) put(x, 0, z, ID.plaster_white); // the hem has no corners
  put(-1, 1, -1, ID.plaster_black); put(1, 1, -1, ID.plaster_black); put(0, 0, -1, ID.plaster_black);
  return list();
}

const graveyard = {
  /** Command. A maze of hedges on a dirt floor with gravestones and wooden crosses in the rooms, pumpkins, an iron gate with lanterns at the entrance on the south side and one gap at the north for the way out. */
  draw(F, look, ctx) {
    const maze = mazeOf(YARD.cols, YARD.rows, rng(ctx.seed | 0)), du = (maze.width - 1) >> 1, dv = (maze.height - 1) >> 1, rnd = rng((ctx.seed | 0) + 17);
    for (let v = 0; v < maze.height; v++) for (let u = 0; u < maze.width; u++) {
      F.set(u - du, 0, v - dv, ID.dirt);
      if (maze.wall(u, v)) { F.fill(u - du, 1, v - dv, u - du, YARD.hedge, v - dv, ID.oak_leaves); if (u % 3 === 0 && v % 3 === 0) F.set(u - du, YARD.hedge + 1, v - dv, ID.lantern); }
    }
    for (let r = 0; r < YARD.rows; r++) for (let c = 0; c < YARD.cols; c++) {
      const u = c * 3 + 1 - du, v = r * 3 + 1 - dv, pick = rnd();
      if (pick < 0.4) { F.fill(u, 1, v, u, 2, v, ID.stone_brick); F.set(u, 3, v, ID.stone_brick_slab); F.set(u + 1, 1, v, ID.moss_patch); }
      else if (pick < 0.65) { F.fill(u, 1, v, u, 3, v, ID.snag_log); F.set(u - 1, 3, v, ID.snag_log); F.set(u + 1, 3, v, ID.snag_log); }
      else if (pick < 0.8) F.set(u, 1, v, ID.pumpkin);
      else if (pick < 0.9) { F.set(u, 1, v, ID.bone_block); F.set(u + 1, 1, v, ID.bone_block); }
    }
    const gate = -du + 1, row = YARD.rows * 3 - dv; // the gate stands in the entrance in the south wall (first room)
    for (const u of [gate - 1, gate + 2]) { F.fill(u, 1, row, u, 4, row, ID.stone_brick); F.set(u, 5, row, ID.lantern); }
    F.fill(gate, 4, row, gate + 1, 4, row, ID.cage_bars);
    for (const [u, v] of [[-14, -10], [14, -10], [-14, 10], [14, 10]]) { F.fill(u, 1, v, u, 3, v, ID.fence); F.set(u, 4, v, ID[look.lamp]); }
  },
  /** Query. Two ghosts float over the maze on slow circles and bob (nobody rides them). */
  rides(R) {
    const {O, centre} = R.frame, middle = [O[0] + centre[0] + 0.5, O[1] + YARD.ghostY, O[2] + centre[1] + 0.5];
    return {assemblies: [[5, 0], [9, 3.1]].map(([radius, phase]) => ({kind: "funfair_ghost", name: "Ghost", cells: ghostCells(), pivot: MIDDLE, seats: null, at: middle, controller: new Drift({pos: middle, radius, spin: 0.35, bob: 0.5, phase, pivot: MIDDLE, now: R.now})})), steppers: []};
  },
};

export const HAUNTED_SCENES = {ghosttrain, hauntedhouse, graveyard};
