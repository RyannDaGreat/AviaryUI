/**
 * The space park: a rocket drop (the drop tower's ring on a rocket), the orbit ride (pods on arms that turn), the flying saucer (hovers and turns), and the star tunnel (a
 * dark ride through a starfield on a slow train). Plaster in grey, blue and purple on black, moon lamps for stars.
 */
import {ID} from "../../blocks.js";
import {disc, ring, makePath, paintPath} from "../frame.js";
import {SpinRide} from "../drive.js";
import {TOWER} from "../cycle.js";
import {RING, towerRingBlocks, TowerController} from "../rides.js";
import {cells, plaster, slab, seat, trainSpecs, MIDDLE} from "./kit.js";

/** Pure function. The cells of a flat disc into a block list builder: cells within `r` of the middle of cell (0, 0). @example (() => { const c = cells(); discCells(c.put, 1, 0, 5); return c.list().length; })() // 5 */
function discCells(put, r, y, id) {
  const R = Math.ceil(r);
  for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (Math.hypot(x, z) <= r) put(x, y, z, id);
}
/** Command. A flat ring of cells into a block list builder: from radius r0 to r1. */
function ringCells(put, r0, r1, y, id) {
  const R = Math.ceil(r1);
  for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const d = Math.hypot(x, z); if (d >= r0 && d <= r1) put(x, y, z, id); }
}
/** Pure function. The four quarter turns of a cell offset: (x, z) -> (-z, x). @example turned([8, 1], 1) // [-1, 8] */
const turned = ([x, z], k) => { let p = [x, z]; for (let i = 0; i < k; i++) p = [-p[1], p[0]]; return p; };

/** Rocket: the ring's rise comes from the tower's cycle; the body is a cylinder of radius BODY inside the ring's hole (the ring starts 4 cells from the middle). */
const BODY = 3.3, BODY_TOP = TOWER.rise + RING.outer - 2, BAND_GAP = 8;

const rocket = {
  /** Command. A pit for the ring, a rocket 7 wide (white with blue bands, round windows, a purple nose cone and four fins) that the ring climbs and drops down, and lamp posts at the corners. */
  draw(F, look) {
    const {main, trim, accent} = look.colours;
    F.fill(-RING.outer, 0, -RING.outer, RING.outer, 0, RING.outer, 0); F.fill(-RING.outer, -1, -RING.outer, RING.outer, -1, RING.outer, ID.basalt_brick);
    for (let y = 0; y <= BODY_TOP; y++) {
      const band = y % BAND_GAP < 2, id = y < 7 ? plaster(main) : band ? plaster(trim) : ID.plaster_white;
      ring(F, 0, 0, 2, BODY, y, y, id);
    }
    for (const y of [14, 26, 38]) for (const [u, v] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) F.set(u, y, v, ID.glass_blue);
    disc(F, 0, 0, BODY, BODY_TOP + 1, BODY_TOP + 1, plaster(trim));
    [[2.7, 2], [1.9, 3], [1.2, 4], [0.7, 5]].forEach(([r, up]) => disc(F, 0, 0, r, BODY_TOP + up, BODY_TOP + up, plaster(accent)));
    F.fill(0, BODY_TOP + 6, 0, 0, BODY_TOP + 7, 0, ID.moonlamp);
    for (const [u, v] of [[3, 3], [-3, 3], [3, -3], [-3, -3]]) F.fill(u, 0, v, u, 4, v, plaster(accent));
    for (const [u, v] of [[7, 7], [-7, 7], [7, -7], [-7, -7]]) { F.fill(u, 1, v, u, 4, v, ID.iron_plate); F.set(u, 5, v, ID[look.lamp]); }
  },
  /** Query. The drop tower's ring (same cycle as the drop tower: it loads, climbs, hangs, drops and brakes). Riders are belted while it moves. */
  rides(R) {
    const {O, centre} = R.frame, at = [O[0] + centre[0], O[1], O[2] + centre[1]];
    return {assemblies: [{kind: "funfair_tower", name: "Rocket drop", cells: towerRingBlocks(R.look.colours), pivot: [0, 0, 0], seats: "belt", at, controller: new TowerController(at, R.now)}], steppers: []};
  },
};

/** Orbit ride: arms of ARM cells (from the hub's middle to a pod's middle), the pod floor, the arms' height over the pod floor, the chain hangers' length. */
const ARM = 8, ARM_UP = 5;

/** Pure function. The turning part of the orbit ride: a hub column, four arms and four hanging pods (a 3 by 3 floor, a fence with a gap toward the hub, one seat). Floor layer y = 0 around cell (0, 0). */
function orbitCells({main, trim, accent}) {
  const {put, fill, list} = cells(), keys = [main, accent, trim, accent];
  fill(-1, 0, -1, 1, ARM_UP, 1, plaster(main)); fill(-2, ARM_UP + 1, -2, 2, ARM_UP + 1, 2, plaster(trim)); put(0, ARM_UP + 2, 0, ID.moonlamp);
  for (let k = 0; k < 4; k++) {
    const at = ([x, z], y) => { const [rx, rz] = turned([x, z], k); return [rx, y, rz]; };
    for (let x = 2; x < ARM; x++) put(...at([x, 0], ARM_UP), plaster(trim));
    for (let x = ARM - 1; x <= ARM + 1; x++) for (let z = -1; z <= 1; z++) {
      put(...at([x, z], 0), plaster(keys[k]));
      if ((Math.abs(z) === 1 || x !== ARM - 1) && !(x === ARM - 1 && z === 0)) put(...at([x, z], 1), ID.fence);
    }
    put(...at([ARM, 0], 1), seat(["red", "blue", "green", "red"][k]));
    put(...at([ARM, 0], ARM_UP), plaster(trim));
    for (const z of [-1, 1]) { put(...at([ARM, z], ARM_UP), plaster(trim)); fill(...at([ARM, z], 2), ...at([ARM, z], ARM_UP - 1), ID.chain); }
  }
  return list();
}

const orbit = {
  /** Command. A round black plate (the ride's floor), lamp posts at the corners and a ring of moon lamps in the plate; the pods that turn above it are an assembly. */
  draw(F, look) {
    const {main, accent} = look.colours;
    disc(F, 0, 0, 10, 0, 0, ID.plaster_black); ring(F, 0, 0, 9.2, 9.8, 0, 0, plaster(accent)); disc(F, 0, 0, 2.5, 0, 0, plaster(main));
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; F.set(Math.round(7 * Math.cos(a)), 0, Math.round(7 * Math.sin(a)), ID.moonlamp); }
    for (const [u, v] of [[10, 10], [-10, 10], [10, -10], [-10, -10]]) { F.fill(u, 1, v, u, 4, v, ID.iron_plate); F.set(u, 5, v, ID[look.lamp]); }
  },
  /** Query. The hub and four pods turn about the middle: they stop to load, then speed up, turn and slow down. */
  rides(R) {
    const {O, centre, front} = R.frame, pos = [O[0] + centre[0] + 0.5, O[1] + 1, O[2] + centre[1] + 0.5];
    void front;
    return {assemblies: [{kind: "funfair_orbit", name: "Orbit ride", cells: orbitCells(R.look.colours), pivot: MIDDLE, seats: "belt", at: pos, controller: new SpinRide({spin: 1, load: 12, run: 26, pos, pivot: MIDDLE, now: R.now})}], steppers: []};
  },
};

/** The saucer: floor radius, hover height over the pad (blocks), bob (blocks), seats on a ring of SEAT_R. */
const SAUCER_R = 6.5, HOVER = 0.5, BOB = 0.2, SEAT_R = 4.3, SEAT_COUNT = 6;

/** Pure function. The flying saucer: a grey disc with a blue slab rim, a console in the middle, six seats, six window frames and a glass dome with a lamp on top. Floor layer y = 0 around cell (0, 0). */
function saucerCells({main, trim, accent}) {
  const {put, list} = cells();
  discCells(put, SAUCER_R, 0, plaster(main)); ringCells(put, 5.6, SAUCER_R, 1, slab(trim)); ringCells(put, 2.4, 3, 0, plaster(accent));
  discCells(put, 1.6, 1, plaster("black")); put(0, 2, 0, ID.moonlamp);
  for (let k = 0; k < SEAT_COUNT; k++) { const a = k * 2 * Math.PI / SEAT_COUNT; put(Math.round(SEAT_R * Math.cos(a)), 1, Math.round(SEAT_R * Math.sin(a)), seat("blue")); }
  for (let k = 0; k < SEAT_COUNT; k++) { const a = (k + 0.5) * 2 * Math.PI / SEAT_COUNT; put(Math.round(5.5 * Math.cos(a)), 2, Math.round(5.5 * Math.sin(a)), plaster(trim)); }
  [[5.9, 3], [5.0, 4], [4.0, 5], [3.0, 6]].forEach(([r, y]) => ringCells(put, r - 0.9, r, y, ID.glass_blue));
  discCells(put, 2.2, 7, ID.glass_blue); put(0, 8, 0, ID.moonlamp);
  return list();
}

const ufo = {
  /** Command. A landing pad: a dug round pad with a ring of moon lamps, blue and white stripes, two boarding steps and lamp posts. */
  draw(F, look) {
    const {main, trim, accent} = look.colours;
    disc(F, 0, 0, 8.2, 0, 0, 0); disc(F, 0, 0, 8.2, -1, -1, ID.plaster_black); ring(F, 0, 0, 7.4, 8.2, -1, -1, plaster(trim)); ring(F, 0, 0, 6.6, 7.2, -1, -1, plaster(accent));
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; F.set(Math.round(7.8 * Math.cos(a)), -1, Math.round(7.8 * Math.sin(a)), ID.moonlamp); }
    ring(F, 0, 0, 8.3, 9.6, 0, 0, plaster(main));
    for (const [u, v] of [[10, 10], [-10, 10], [10, -10], [-10, -10]]) { F.fill(u, 1, v, u, 4, v, ID.iron_plate); F.set(u, 5, v, ID[look.lamp]); }
  },
  /** Query. The saucer hovers over the pad, bobbing, and turns once the riders are in (it stops to load). */
  rides(R) {
    const {O, centre} = R.frame, pos = [O[0] + centre[0] + 0.5, O[1] + HOVER, O[2] + centre[1] + 0.5];
    return {assemblies: [{kind: "funfair_ufo", name: "Flying saucer", cells: saucerCells(R.look.colours), pivot: MIDDLE, seats: "belt", at: pos, controller: new SpinRide({spin: 1.4, load: 14, run: 24, bob: BOB, pos: [pos[0], pos[1] + BOB + 0.05, pos[2]], pivot: MIDDLE, now: R.now})}], steppers: []};
  },
};

/** Star tunnel: the line the train runs along (u from -15 to 15 at v 0), and the starfield's density: one star in this many ceiling cells. */
const TUNNEL = {half: 15, wallV: 6, roof: 8, starGap: 7};
const TRACK = [[-TUNNEL.half, 1, 0], [TUNNEL.half, 1, 0]];

/** Pure function. A deterministic 0..1 value of two integers (the star pattern: the same in every chunk column). @example hash2(3, 4) === hash2(3, 4) // true */
const hash2 = (a, b) => { let h = Math.imul(a * 374761393 + b * 668265263, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Pure function. A tunnel train car: 3 wide by 5 long, a blue floor with a black skirt, two seats side by side, a nose; the front is -z. Floor layer y = 0. */
function trainCar({main, accent}) {
  const {put, fill, list} = cells();
  fill(-1, 0, -2, 1, 0, 2, plaster(main)); fill(-1, 1, 2, 1, 1, 2, plaster(accent)); put(-1, 1, -2, plaster(accent)); put(1, 1, -2, plaster(accent)); put(0, 0, -3, plaster(accent));
  fill(-1, 1, -1, -1, 1, 1, ID.fence); fill(1, 1, -1, 1, 1, 1, ID.fence); put(-0, 1, 0, seat("blue")); put(0, 1, 1, seat("blue"));
  put(0, 2, 2, ID.moonlamp);
  return list();
}

const startunnel = {
  /** Command. A tunnel 31 long (the wall, ceiling and floor of black and blue plaster) with an arch at each end, a ceiling of stars (moon lamps among black plaster), planets hung on chains, glow strips along the floor and a track down the middle. */
  draw(F, look) {
    const {trim, accent, main} = look.colours, {half, wallV, roof, starGap} = TUNNEL, end = half + 2;
    for (let u = -end; u <= end; u++) {
      for (const v of [-wallV - 1, wallV + 1]) F.fill(u, 0, v, u, roof - 1, v, ID.plaster_black);
      for (let v = -wallV - 1; v <= wallV + 1; v++) {
        F.set(u, 0, v, (v & 1) ? ID.iron_plate : ID.plaster_black);
        const star = hash2(u, v) * starGap < 1;
        F.set(u, roof, v, star ? ID.moonlamp : ID.plaster_black);
      }
      if (u % 4 === 0) for (const v of [-wallV, wallV]) F.set(u, 0, v, ID.moonlamp);
    }
    for (const u of [-end, end]) { // the arches at the ends: a frame of trim and accent round the opening
      for (const v of [-wallV - 1, wallV + 1]) F.fill(u, 0, v, u, roof, v, plaster(trim));
      for (let v = -wallV - 1; v <= wallV + 1; v++) F.set(u, roof, v, plaster(accent));
      for (let v = -2; v <= 2; v++) F.set(u, roof - 1, v, plaster(main));
    }
    const planets = [[-9, -3, 4, "red", 1.5], [-2, 3, 5, "orange", 2], [6, -2, 4, "teal", 1.5], [11, 3, 5, "purple", 1.2]];
    for (const [u, v, y, key, r] of planets) {
      disc(F, u, v, r, y, y, plaster(key)); disc(F, u, v, r - 0.6, y + 1, y + 1, plaster(key)); disc(F, u, v, r - 0.6, y - 1, y - 1, plaster(key));
      F.fill(u, y + 2, v, u, roof - 1, v, ID.chain);
    }
    paintPath(F, makePath(TRACK, {rounds: 0}), {half: 1, floor: plaster(main), wall: plaster(trim), wallHeight: 0});
  },
  /** Query. A two-car train that runs the length of the tunnel and back, waiting at each end for riders (belted while it moves). */
  rides(R) {
    const path = makePath(TRACK, {rounds: 0}), cycle = {kind: "ping", length: path.length, speed: 3.2, dwell: 10};
    return {assemblies: trainSpecs(R, {path, cycle, cars: 1, gap: 0, make: () => trainCar(R.look.colours), kind: "funfair_train", name: "Star train", seats: "belt"}), steppers: []};
  },
};

export const SPACE_SCENES = {rocket, orbit, ufo, startunnel};
