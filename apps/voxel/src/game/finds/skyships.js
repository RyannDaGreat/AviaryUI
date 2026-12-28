/**
 * Sky traffic: in some regions an airship or a sleek starship flies a slow circle high above the land, far above the highest peak. A ship is a
 * pure function of the world clock (its place on its circle), so it is at the same spot after a reload. Purely visual: nothing can be touched.
 *
 * A world without air (space/air.js `airless`: the Moon, the Orbital Station) has no airships and no starships. Its sky holds a few small space
 * probes on the same lanes instead (`vacuum` lanes). A probe is DRAWN ONLY, so it flies at least PROBE_HEIGHT_MIN blocks up: hundreds of blocks over
 * the highest crater rim, out of reach on foot and in a jump of any gravity. (A creative-mode flyer can still climb to one; the real probes on
 * the ground are the block structures of space/moonsites.js.)
 *
 * Ships are seen from far: the view range is only a few hundred blocks, so a ship farther than that is drawn closer and smaller along the same
 * line of sight (it looks the same from where the player stands) and without fog.
 */
import * as THREE from "three";
import {shadedBox} from "../animals.js";
import {skinnedBox, skinBasicMaterial} from "../skins/index.js";
import "../skins/specs.js"; // registers the skins of the ships
import {hash3} from "../noise.js";
import {airshipBoxes, starshipBoxes, probeBoxes} from "./shipdata.js";
import {airless} from "../space/air.js";

/** Side of a sky cell in blocks. Each cell may hold one ship that circles around the cell's middle. */
const SKY_CELL = 1536;
/** Radius of the circle a ship flies, in blocks (smaller than half a cell, so the circles of neighbours stay apart). */
const TRACK_RADIUS = 480;
/** Height range of the flight, in blocks (the world is 128 high, so this is above every peak). */
const HEIGHT_MIN = 150, HEIGHT_RANGE = 70;
/** Ships farther than this from the player are not built (blocks). */
const DISPLAY_RANGE = 1500;
/** Share of regions (percent) that have sky traffic, and the share of cells (percent) in such a region that hold a ship. */
const REGION_PERCENT = 40, CELL_PERCENT = 65;
/** Share of ships (percent) that are starships; the rest are airships. */
const STARSHIP_PERCENT = 35;
/** Speed along the circle in blocks per second, by kind: airships drift, starships glide. */
const SPEED = {airship: 5, starship: 16, probe: 3};
/** Size of the models relative to the box lists (a ship is big, so it reads from far). */
const MODEL_SCALE = {airship: 3, starship: 3, probe: 10}; // a probe is far (1000 blocks and more away), so its 2 block body is drawn 20 blocks wide to read as a speck of foil with wings
/** Space probes of an airless sky: the share of cells (percent) that hold one (a few are in sight), and their height range in blocks (see the header: well out of reach). */
const PROBE_CELL_PERCENT = 55, PROBE_HEIGHT_MIN = 320, PROBE_HEIGHT_RANGE = 200;
/** Seconds of a slow bob and its height in blocks. */
const BOB_PERIOD = 9, BOB_HEIGHT = 1.5;
/** Starships bank into the turn by this many radians. */
const BANK = 0.25;
/** Darkest a ship hull is drawn at night (0..1), and the share of the view range a squashed ship is drawn at. */
const MIN_LIGHT = 0.5, DRAW_SHARE = 0.85;
/** Salts of the hashes. */
const SALT_REGION = 8801, SALT_CELL = 8802, SALT_KIND = 8803, SALT_PHASE = 8804, SALT_HEIGHT = 8805, SALT_DIR = 8806, SALT_PROBE = 8807;

/**
 * Pure function. Whether a region has sky traffic.
 *
 * @param {number} seed
 * @param {number} regionId
 * @returns {boolean}
 *
 * @example regionHasTraffic(1, 8) // true (about two regions in five have traffic)
 * @example regionHasTraffic(1, 0) // false
 */
export const regionHasTraffic = (seed, regionId) => hash3(seed, regionId, 0, SALT_REGION) % 100 < REGION_PERCENT;

/**
 * Pure function. The ship of one sky cell, or null: its kind, circle and speed.
 *
 * @param {number} seed
 * @param {number} cx @param {number} cz - sky cell
 * @param {number} regionId - region at the cell's middle
 * @param {boolean} [vacuum] - the world has no air: only probes, never an airship or a starship
 * @returns {{kind: string, x: number, z: number, height: number, phase: number, rate: number}|null} rate in radians per second (negative: the other way round)
 *
 * @example laneOf(7, 3, 0, 3) // {kind: "starship", x: 5376, z: 768, height: 188.01, phase: 3.341, rate: 0.0333...}
 * @example laneOf(1, 3, 0, 0) // null (region 0 has no traffic)
 * @example [0, 1, 2, 3, 4, 5, 6, 7].map(cx => laneOf(1, cx, 0, 0, true)?.kind ?? "-").join(" ") // "- probe - - probe - - -" (some cells, only probes, whatever the region)
 */
export function laneOf(seed, cx, cz, regionId, vacuum = false) {
  const held = vacuum ? hash3(seed, cx, cz, SALT_PROBE) % 100 < PROBE_CELL_PERCENT : regionHasTraffic(seed, regionId) && hash3(seed, cx, cz, SALT_CELL) % 100 < CELL_PERCENT;
  if (!held) return null;
  const kind = vacuum ? "probe" : hash3(seed, cx, cz, SALT_KIND) % 100 < STARSHIP_PERCENT ? "starship" : "airship";
  const dir = hash3(seed, cx, cz, SALT_DIR) % 2 ? 1 : -1, unit = (hash3(seed, cx, cz, SALT_HEIGHT) % 1000) / 1000;
  return {
    kind, x: (cx + 0.5) * SKY_CELL, z: (cz + 0.5) * SKY_CELL,
    height: vacuum ? PROBE_HEIGHT_MIN + unit * PROBE_HEIGHT_RANGE : HEIGHT_MIN + unit * HEIGHT_RANGE,
    phase: (hash3(seed, cx, cz, SALT_PHASE) % 6283) / 1000,
    rate: dir * SPEED[kind] / TRACK_RADIUS,
  };
}

/**
 * Pure function. Where a ship is at a world clock: position, heading (radians about y; the model's nose points to -z) and bank.
 *
 * @param {{kind: string, x: number, z: number, height: number, phase: number, rate: number}} lane
 * @param {number} clock - world clock in seconds
 * @returns {{x: number, y: number, z: number, yaw: number, roll: number}}
 *
 * @example shipPose({kind: "airship", x: 0, z: 0, height: 160, phase: 0, rate: 0.01}, 0) // {x: 480, y: 160, z: 0, yaw: 3.14159..., roll: 0} (at the east point of its circle it flies toward +z)
 */
export function shipPose(lane, clock) {
  const a = lane.phase + clock * lane.rate, dir = Math.sign(lane.rate);
  const heading = Math.atan2(dir * Math.sin(a), -dir * Math.cos(a)); // tangent of the circle, as a yaw for a model facing -z
  return {
    x: lane.x + Math.cos(a) * TRACK_RADIUS, z: lane.z + Math.sin(a) * TRACK_RADIUS,
    y: lane.height + Math.sin(clock * 6.283 / BOB_PERIOD + lane.phase) * BOB_HEIGHT,
    yaw: heading, roll: lane.kind === "starship" ? -dir * BANK : 0,
  };
}

/**
 * Pure function. Draws a far point closer along the line of sight: the point, the scale to give the model, both for a viewer at `eye`.
 *
 * @param {number[]} eye - [x, y, z]
 * @param {number[]} at - [x, y, z]
 * @param {number} limit - the farthest distance to draw at
 * @returns {{pos: number[], scale: number}}
 *
 * @example squash([0, 0, 0], [600, 0, 0], 300) // {pos: [300, 0, 0], scale: 0.5}
 * @example squash([0, 0, 0], [100, 0, 0], 300) // {pos: [100, 0, 0], scale: 1}
 */
export function squash(eye, at, limit) {
  const d = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]), k = d > limit ? limit / d : 1;
  return {pos: at.map((v, i) => eye[i] + (v - eye[i]) * k), scale: k};
}

/** Command. A model of a ship from its box list. Returns {group, lit, bright}: the lit material follows the daylight, the bright one never dims (lamps, engines, canopy). */
export function makeModel(kind) {
  const lit = Object.assign(skinBasicMaterial(), {fog: false}), bright = new THREE.MeshBasicMaterial({vertexColors: true, fog: false});
  const group = new THREE.Group(), model = new THREE.Group();
  group.add(model);
  const boxes = ({airship: airshipBoxes, starship: starshipBoxes, probe: probeBoxes})[kind](MODEL_SCALE[kind]);
  for (const [x, y, z, w, h, d, hex, glow] of boxes) {
    const mesh = new THREE.Mesh(glow ? shadedBox([w, h, d], hex) : skinnedBox(`skyship_${kind}`, [w, h, d], hex), glow ? bright : lit); // the hull is painted from its ship's skin (airship: canvas, starship and probe: metal)
    mesh.position.set(x, y, z);
    model.add(mesh);
  }
  return {group, model, lit, bright};
}

export class SkyShips {
  /**
   * @param {THREE.Scene} scene
   * @param {object} terrain - the world's terrain (seed, regionAt)
   * @param {THREE.Camera} camera - for the far plane
   */
  constructor(scene, terrain, camera) {
    this.terrain = terrain; this.camera = camera;
    /** Whether the world has no air (space/air.js): its sky holds probes, never an airship. */
    this.vacuum = airless(terrain);
    this.group = new THREE.Group();
    scene.add(this.group);
    /** @type {Map<string, {lane: object|null, live: object|null}>} */
    this.cells = new Map();
    this.daylight = 1;
  }

  /** Query (cached). The lane of a sky cell, or null. */
  laneAt(cx, cz) {
    const key = `${cx},${cz}`;
    if (!this.cells.has(key)) {
      const regionId = this.terrain.regionAt((cx + 0.5) * SKY_CELL, (cz + 0.5) * SKY_CELL).region.id;
      this.cells.set(key, {lane: laneOf(this.terrain.seed, cx, cz, regionId, this.vacuum), live: null});
    }
    return this.cells.get(key);
  }

  /**
   * Command. Moves the ships for the clock: builds the ones near, frees the ones gone far, lights them for the time of day.
   *
   * @param {number} clock - world clock, seconds
   * @param {number[]} eye - camera position [x, y, z]
   * @param {number} daylight - 0 night .. 1 noon
   */
  update(clock, eye, daylight) {
    const limit = Math.max(40, (this.camera.far - 20)) * DRAW_SHARE, tint = Math.max(MIN_LIGHT, daylight);
    const c0x = Math.floor((eye[0] - DISPLAY_RANGE) / SKY_CELL), c1x = Math.floor((eye[0] + DISPLAY_RANGE) / SKY_CELL);
    const c0z = Math.floor((eye[2] - DISPLAY_RANGE) / SKY_CELL), c1z = Math.floor((eye[2] + DISPLAY_RANGE) / SKY_CELL);
    const near = new Set();
    for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
      const cell = this.laneAt(cx, cz);
      if (!cell.lane) continue;
      near.add(cell);
      if (!cell.live) { cell.live = makeModel(cell.lane.kind); this.group.add(cell.live.group); }
      const pose = shipPose(cell.lane, clock), {pos, scale} = squash(eye, [pose.x, pose.y, pose.z], limit), live = cell.live;
      live.group.position.set(...pos);
      live.group.scale.setScalar(scale);
      live.model.rotation.set(0, pose.yaw, 0, "YXZ");
      live.model.rotation.z = pose.roll;
      live.lit.color.setScalar(tint);
    }
    for (const cell of this.cells.values()) if (cell.live && !near.has(cell)) this.release(cell);
  }

  /** Command. Frees the model of a cell. */
  release(cell) {
    this.group.remove(cell.live.group);
    cell.live.group.traverse(o => o.geometry?.dispose());
    cell.live.lit.dispose(); cell.live.bright.dispose();
    cell.live = null;
  }

  /** Command. Removes everything (leaving a world). */
  dispose() {
    for (const cell of this.cells.values()) if (cell.live) this.release(cell);
    this.cells.clear();
    this.group.removeFromParent();
  }
}
