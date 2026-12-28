/**
 * The Pipe Tunnels: cramped maintenance tunnels cut through a solid block north of the well. They are drawn as swept paths: a list of waypoints
 * (x, z, standing height) joined by straight runs, some of them at 45 degrees, so the passage is a voxel diagonal; the floor follows the run in half
 * blocks (slab, block, slab, block), so a descending run is a walkable ramp. Four blocks wide and four high, with pipes along the ceiling edge,
 * fittings on the walls, a sodium lamp every few blocks, grating floors here and there, and a double steel door at every mouth.
 * Pure geometry first (the paths, `tunnelAt`), then the drawing (a Command, through the column).
 */
import {B} from "../../frame.js";
import {partsOf} from "../../../multiblock/define.js";
import {TUNNELS, FLOORS, ROOF, roll} from "./terrain.js";

/** Radius of a tunnel (blocks from its centre line, to the cell's centre): four blocks wide on a straight run. */
export const HALF_WIDTH = 2;
/** Free rows above the floor in a tunnel. */
const HEADROOM = 4;
/** The steepest a run may be (rise over run): a half block per block, the slope of a walkable ramp. */
const MAX_SLOPE = 0.5;
/** Spacing of the sodium lamps along a tunnel (blocks of its length), the share of the walls with a fitting on them, the share of grating floor. */
const LAMP_EVERY = 8, FITTING_SHARE = 0.22, GRATE_SHARE = 0.25;
/** The width a lamp takes: it hangs where the centre line is this close (blocks). */
const LAMP_WIDTH = 0.9;

/**
 * The tunnels: each a list of waypoints [x, z, standing height]. A path starts and ends outside the block on a deck's floor (its ends are cut by the
 * block's faces). Heights are those of a deck's floor (FLOORS[k] + 1) at the ends. Hand-made: the runs are checked for slope when the module loads.
 */
export const PATHS = [
  {name: "south to north", points: [[-50, -95, 109], [-50, -115, 109], [-32, -133, 109], [-32, -153, 99], [-50, -171, 94], [-50, -193, 94]]},
  {name: "east down to west", points: [[32, -110, 137], [10, -110, 137], [-6, -126, 137], [-6, -146, 127], [-20, -160, 120], [-40, -160, 110], [-56, -142, 100], [-76, -142, 90], [-94, -124, 82], [-115, -124, 82]]},
  {name: "branch to the west", points: [[-50, -115, 109], [-68, -133, 109], [-76, -141, 109], [-115, -141, 109]]},
];
/** The doors: {axis ("z": the tunnel runs along z; "x"), plane (the coordinate the door wall stands on), centre (the other coordinate of the tunnel's line), facing}. */
export const MOUTHS = [
  {axis: "z", plane: TUNNELS.z1 - 2, centre: -50, facing: 0}, {axis: "z", plane: TUNNELS.z0 + 2, centre: -50, facing: 0},
  {axis: "x", plane: TUNNELS.x1 - 2, centre: -110, facing: 1}, {axis: "x", plane: TUNNELS.x0 + 2, centre: -124, facing: 1}, {axis: "x", plane: TUNNELS.x0 + 2, centre: -141, facing: 1},
];

/**
 * Pure function. The straight runs of a list of paths: {ax, az, ay, bx, bz, by, len, s0 (length of the path before this run)}.
 *
 * @throws {Error} when a run is steeper than MAX_SLOPE
 * @example runsOf([{name: "t", points: [[0, 0, 5], [10, 0, 5], [10, 10, 2]]}]).length // 2
 */
export function runsOf(paths) {
  const out = [];
  for (const p of paths) {
    let s0 = 0;
    for (let i = 0; i + 1 < p.points.length; i++) {
      const [ax, az, ay] = p.points[i], [bx, bz, by] = p.points[i + 1], len = Math.hypot(bx - ax, bz - az);
      if (Math.abs(by - ay) > len * MAX_SLOPE + 1e-9) throw new Error(`utility: tunnel "${p.name}" run ${i} falls ${Math.abs(by - ay)} over ${len.toFixed(1)} blocks (steeper than ${MAX_SLOPE})`);
      out.push({ax, az, ay, bx, bz, by, len, s0});
      s0 += len;
    }
  }
  return out;
}
export const RUNS = runsOf(PATHS);

/**
 * Pure function. The nearest tunnel to a point: {d (distance to its centre line), y (the floor's standing height, in half blocks), s (length along the path), slope (rise over run of the run)}, or null when no run is within HALF_WIDTH.
 *
 * @param {object[]} runs - from runsOf
 * @example tunnelAt(runsOf([{name: "t", points: [[0, 0, 5], [10, 0, 5]]}]), 5.5, 0.5) // {d: 0.5, y: 5, s: 5.5, slope: 0}
 */
export function tunnelAt(runs, px, pz) {
  let best = null;
  for (const r of runs) {
    const dx = r.bx - r.ax, dz = r.bz - r.az, t = Math.max(0, Math.min(1, ((px - r.ax) * dx + (pz - r.az) * dz) / (r.len * r.len)));
    const d = Math.hypot(px - (r.ax + dx * t), pz - (r.az + dz * t));
    if (d <= HALF_WIDTH && (!best || d < best.d)) best = {d, y: Math.round((r.ay + (r.by - r.ay) * t) * 2) / 2, s: r.s0 + t * r.len, slope: (r.by - r.ay) / r.len};
  }
  return best;
}

/**
 * Pure function. The block layer a floor of a standing height is made in, and whether it is a half-block slab there.
 *
 * @example floorLayer(109) // {layer: 108, slab: false}
 * @example floorLayer(108.5) // {layer: 108, slab: true}
 */
export function floorLayer(y) {
  const n = Math.round(y * 2);
  return {layer: Math.floor((n - 1) / 2), slab: n % 2 === 1};
}

let cached = null;
/** Query. The block ids the tunnels use. */
function tunnelIds() {
  const keys = {dark: "lvl_conc_dark", floor: "lvl_floor", ramp: "lvl_ramp", rampSlab: "lvl_ramp_slab", grating: "iron_grating", plate: "iron_plate", pipe: "lvl_pipe_rust", rust: "lvl_rust", sodium: "lvl_sodium", pipeY: "lim_pipe_y"};
  return Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, B(key)]));
}

/** Command. Draws the tunnel block into a column: the solid, then every tunnel cell carved with its floor, pipes, lamps and doors. */
export function drawTunnels(c, seed) {
  const ids = (cached ??= tunnelIds()), near = RUNS.filter(r => Math.min(r.ax, r.bx) - HALF_WIDTH <= c.x1 && Math.max(r.ax, r.bx) + HALF_WIDTH >= c.x0 && Math.min(r.az, r.bz) - HALF_WIDTH <= c.z1 && Math.max(r.az, r.bz) + HALF_WIDTH >= c.z0);
  c.box(TUNNELS.x0, FLOORS[0], TUNNELS.z0, TUNNELS.x1, ROOF - 2, TUNNELS.z1, ids.dark);
  for (let z = Math.max(c.z0, TUNNELS.z0); z <= Math.min(c.z1, TUNNELS.z1); z++) for (let x = Math.max(c.x0, TUNNELS.x0); x <= Math.min(c.x1, TUNNELS.x1); x++) {
    const hit = tunnelAt(near, x + 0.5, z + 0.5);
    if (hit) cell(c, seed, x, z, hit, ids);
  }
}

/** Command. One tunnel cell: the floor, the free rows, the fittings on the walls and ceiling, a lamp, or the wall of a door. */
function cell(c, seed, x, z, hit, ids) {
  const {layer, slab} = floorLayer(hit.y), sloped = hit.slope !== 0, top = layer + HEADROOM;
  const grate = !sloped && !slab && roll(seed, Math.floor(hit.s / 6), 0, 41) < GRATE_SHARE;
  c.box(x, layer - 1, z, x, top, z, 0);
  c.set(x, layer, z, grate ? ids.grating : slab ? ids.rampSlab : sloped ? ids.ramp : ids.floor);
  if (!grate) c.set(x, layer - 1, z, ids.dark);
  const mouth = MOUTHS.find(m => (m.axis === "z" ? z : x) === m.plane && Math.abs((m.axis === "z" ? x : z) + 0.5 - m.centre) <= HALF_WIDTH + 1);
  if (mouth) { bulkhead(c, x, z, layer, mouth, ids); return; }
  if (hit.d > HALF_WIDTH - 1) c.set(x, top, z, ids.pipe); // the pipes along the ceiling edge
  if (hit.d > HALF_WIDTH - 1 && roll(seed, x, z, 43) < FITTING_SHARE) c.box(x, layer + 1, z, x, layer + 2, z, roll(seed, x, z, 47) < 0.5 ? ids.rust : ids.pipeY);
  if (hit.d < LAMP_WIDTH && Math.floor(hit.s) % LAMP_EVERY === 0) c.set(x, top + 1, z, ids.sodium);
}

/** Command. The wall of a double steel door across a tunnel's mouth: plates, and two doors in the middle of the passage. */
function bulkhead(c, x, z, layer, mouth, ids) {
  const along = mouth.axis === "z" ? x : z;
  if (Math.abs(along + 0.5 - mouth.centre) >= 1) { c.box(x, layer + 1, z, x, layer + HEADROOM, z, ids.plate); return; }
  for (const [px, py, pz, id] of partsOf("door_iron", x, layer + 1, z, mouth.facing)) c.set(px, py, pz, id);
  c.box(x, layer + 3, z, x, layer + HEADROOM, z, ids.plate); // the wall over the doors (a door is two high)
}
