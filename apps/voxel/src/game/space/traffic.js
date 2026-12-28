/**
 * Ships overhead: shuttles cross the sky of every world with air, high over the land, on straight lanes. They are drawn only (no blocks, no
 * collisions), so the sky can be busy without cost. Lanes are fixed to squares of the world (TRAFFIC.cell), not to the player: a ship keeps its
 * course when you walk, and the squares round you all send ships, so one can come from any side. Main thread only (three.js).
 */
import * as THREE from "three";
import {blocks, ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {hash3, rand01, seedToInt, smoothstep} from "../noise.js";
import {quatFromYaw} from "../assembly/math.js";
import {shuttleBlocks, shipType} from "./ship.js";

export const TRAFFIC = {
  /** Lanes per square. Two per 4096-block square puts a ship in sight about half the time. */
  lanes: 2,
  /** Side of a square of lanes (blocks). A lane runs from one side of its square's neighbourhood to the other (2 cells long). */
  cell: 4096,
  /** Height over sea level (blocks): over the tallest ordinary mountains of the tall world, under the top of the air. */
  height: [700, 1400],
  /** Speed range (blocks per second): a shuttle cruising, slower than a ship's top speed near the ground at that height. */
  speed: [90, 220],
  /** Seconds between two ships on one lane. */
  gap: [30, 120],
};
/**
 * Ships farther than this share of the camera's far plane are drawn shrunk toward the eye to it (same size on screen, inside the far plane). Just
 * inside it, so any land the far plane lets through is nearer and hides the ship, as it hides the real one.
 */
const NEAR_SHARE = 0.95;
/**
 * Ships farther than this (blocks) sideways are not drawn: at a few pixels they read as noise. Sideways only: height never hides a ship (a ship
 * 3000 blocks above a cave floor is as big on the screen as one 3000 blocks away), so the view from a pit or a cave mouth has them too.
 */
const SIGHT = 6000;
/** Ships nearer than this (blocks, in 3D) are drawn with every block; farther ones with blocks twice the size, 4 times fewer (a few pixels long). */
const FINE_RANGE = 2500, COARSE_SIZE = 2;
/**
 * The ground fog of the game does not touch ships: it is a haze of the low air (the fog distance shrinks in forests and bogs, and under the ground
 * the far land is off and the fog comes in to a hundred blocks), and a ship is above all of it. A ship wears its own haze: this share of the horizon
 * colour at SIGHT, none up close, and weather shortens the sight (see hazeShare).
 */
const HAZE_FAR = 0.7;
/** Face shades of the drawn ships: top, sides, bottom (no lighting pass; the shade gives them their shape). */
const SHADE_TOP = 1, SHADE_SIDE = 0.78, SHADE_BOTTOM = 0.55;
/** A cruising shuttle's flames: one cell per colour behind each thruster, white-hot at the nozzle and redder farther back (hex colours; the drawn ship has no lighting, so they read as glowing). */
const FLAME_COLOURS = ["#fff0b0", "#ffc860", "#ff9a3a", "#e0601a"];
/** Squares on each side of the eye's square whose lanes are looked at (1 = the 3 x 3 squares round you: a lane is 2 squares long). */
const REACH = 1;

/**
 * Pure function. Where the ships of the squares round a place are at a time.
 *
 * @param {number} t - belt time (seconds)
 * @param {number} x @param {number} z - the place (world blocks)
 * @param {number|string} seed - lanes differ per world
 * @returns {Array<{x: number, y: number, z: number, yaw: number, lane: string}>} - yaw 0 flies toward -z
 * @example trafficAt(1000, 0, 0, "home").length // 8 (of at most 18: 2 lanes in each of 9 squares, a ship on a lane part of the time)
 * @example trafficAt(1000, 0, 0, "home")[0] // {x: -3638.13, y: 919.79, z: -1146.58, yaw: 1.39, lane: "-1,-1,1"} (rounded)
 */
export function trafficAt(t, x, z, seed) {
  const s = seedToInt(seed), out = [], C = TRAFFIC.cell, cx = Math.floor(x / C), cz = Math.floor(z / C);
  const pick = (h, [lo, hi]) => lo + (hi - lo) * rand01(h);
  for (let i = cx - REACH; i <= cx + REACH; i++) for (let j = cz - REACH; j <= cz + REACH; j++) for (let k = 0; k < TRAFFIC.lanes; k++) {
    const h = n => hash3(s, i * 64 + k, j, n);
    const angle = 2 * Math.PI * rand01(h(1)), across = (rand01(h(2)) - 0.5) * C, speed = pick(h(3), TRAFFIC.speed), gap = pick(h(4), TRAFFIC.gap);
    const length = 2 * C, cycle = length / speed + gap, phase = ((t + rand01(h(5)) * cycle) % cycle + cycle) % cycle;
    if (phase * speed > length) continue; // between two ships
    const dx = Math.cos(angle), dz = Math.sin(angle), along = phase * speed - C;
    const mx = (i + 0.5) * C - dz * across, mz = (j + 0.5) * C + dx * across;
    out.push({x: mx + dx * along, y: SEA + pick(h(6), TRAFFIC.height), z: mz + dz * along, yaw: Math.atan2(-dx, -dz), lane: `${i},${j},${k}`});
  }
  return out;
}

/**
 * Pure function. The share of the horizon colour a ship at a distance is drawn in: none close, HAZE_FAR at SIGHT, and at least what weather
 * (or an Age's fog) takes from the clear view.
 *
 * @param {number} distance - from the eye to the ship (blocks)
 * @param {number} clarity - 1 in clear air; less in rain, snow and fog (the renderer's fogCut)
 * @returns {number} 0..1
 * @example hazeShare(0, 1) // 0
 * @example hazeShare(SIGHT, 1) // 0.7
 * @example hazeShare(1500, 1).toFixed(2) // "0.11" (a ship overhead, clear: sharp)
 * @example hazeShare(1500, 0.16).toFixed(2) // "0.84" (the same ship in a blizzard: a ghost)
 */
export const hazeShare = (distance, clarity) => Math.max(1 - clarity, HAZE_FAR * smoothstep(0, SIGHT, distance));

/**
 * Pure function. Blocks merged into blocks `size` times as wide: one per occupied square of `size` cells (the first block's key and colour in it).
 * The ships far away are drawn from these, since four times fewer faces look the same at a few pixels.
 *
 * @param {Array<[number, number, number, string, string?]>} cells - [x, y, z, blockKey, colour]
 * @param {number} size - cells per side of a merged block
 * @returns {Array<[number, number, number, string, string?]>} cells in units of `size`
 * @example coarseCells([[0, 0, 0, "a"], [1, 1, 1, "b"], [2, 0, 0, "c"]], 2) // [[0, 0, 0, "a"], [1, 0, 0, "c"]]
 * @example coarseCells([[-1, 0, 0, "a"]], 2) // [[-1, 0, 0, "a"]]
 */
export function coarseCells(cells, size) {
  const merged = new Map();
  for (const [x, y, z, key, colour] of cells) {
    const g = [Math.floor(x / size), Math.floor(y / size), Math.floor(z / size)], id = g.join(",");
    if (!merged.has(id)) merged.set(id, [...g, key, colour]);
  }
  return [...merged.values()];
}

/** The faces of a unit cube in the order of THREE.BoxGeometry (6 vertices each, non-indexed), with the cell step toward each. */
const FACE_STEP = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/**
 * Pure function (allocates). One geometry of a ship's blocks: a cube per block, coloured by the block's colour and shaded per face. A face
 * between two blocks is left out (nobody sees it), which is 3 in 5 of the faces of the shuttle.
 *
 * @param {Array<[number, number, number, string, string?]>} cells - [x, y, z, blockKey, colour]; a colour (hex) overrides the block's own
 * @param {number} [size] - width of a block in world units (cells are in units of it)
 * @returns {THREE.BufferGeometry}
 * @example shipGeometry([[0, 0, 0, "hull_plate"]]).attributes.position.count // 36
 * @example shipGeometry([[0, 0, 0, "hull_plate"], [1, 0, 0, "hull_plate"]]).attributes.position.count // 60 (not 72: the two faces that touch are gone)
 * @example shipGeometry([[0, 0, 0, "hull_plate", "#ff0000"]]).attributes.color.getY(0) // 0 (red has no green)
 */
export function shipGeometry(cells, size = 1) {
  const base = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = base.attributes.position, n = base.attributes.normal;
  const pos = [], col = [], c = new THREE.Color(), has = new Set(cells.map(([x, y, z]) => `${x},${y},${z}`));
  for (const [x, y, z, key, colour] of cells) {
    c.set(colour ?? blocks[ID[key]]?.color ?? "#808080");
    FACE_STEP.forEach(([dx, dy, dz], f) => {
      if (has.has(`${x + dx},${y + dy},${z + dz}`)) return;
      for (let i = 6 * f; i < 6 * f + 6; i++) {
        pos.push((p.getX(i) + x + 0.5) * size, (p.getY(i) + y + 0.5) * size, (p.getZ(i) + z + 0.5) * size);
        const ny = n.getY(i), k = ny > 0.5 ? SHADE_TOP : ny < -0.5 ? SHADE_BOTTOM : SHADE_SIDE;
        col.push(c.r * k, c.g * k, c.b * k);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  base.dispose();
  return g;
}

/**
 * Pure function. The flame cells of a ship's thrusters (behind each, toward +z), to draw with the hull.
 *
 * @param {number[][]} thrusters - local cells [x, y, z] of the thrusters
 * @returns {Array<[number, number, number, string, string]>} cells for shipGeometry
 * @example flameCells([[2, 1, 9]]).length // 4
 * @example flameCells([[2, 1, 9]])[0] // [2, 1, 10, "hull_lit", "#fff0b0"]
 */
export const flameCells = thrusters => thrusters.flatMap(([x, y, z]) => FLAME_COLOURS.map((colour, i) => [x, y, z + 1 + i, "hull_lit", colour]));

/**
 * Command. The material of the ships: flat colours (no lighting pass) and no scene fog; instead each ship is mixed toward the fog colour by its own
 * share (`aHaze`, from hazeShare), and wholly while the eye is under water or lava (`uMedium`). Shared by both levels of detail.
 *
 * @param {{uHazeColor: {value: THREE.Color}, uMedium: {value: number}}} uniforms - one set, written every frame by the mesh's onBeforeRender
 * @returns {THREE.MeshBasicMaterial}
 */
function shipMaterial(uniforms) {
  const material = new THREE.MeshBasicMaterial({vertexColors: true, fog: false});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aHaze;\nvarying float vHaze;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHaze = aHaze;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uHazeColor;\nuniform float uMedium;\nvarying float vHaze;")
      .replace("#include <fog_fragment>", "gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeColor, max(vHaze, uMedium));"); // where the scene fog would be mixed in
  };
  return material;
}

/** One level of detail of the ships: an instanced mesh of one geometry, with a haze share per instance. */
class ShipLevel {
  /**
   * @param {THREE.BufferGeometry} geometry
   * @param {THREE.Material} material
   * @param {number} capacity - most ships at once
   * @param {() => void} beforeRender - called when the mesh is about to be drawn
   */
  constructor(geometry, material, capacity, beforeRender) {
    this.haze = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    geometry.setAttribute("aHaze", this.haze);
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.onBeforeRender = beforeRender;
  }

  /** Command. Draws these `count` instances (their matrices and haze shares are already written). */
  show(count) { this.mesh.count = count; this.mesh.instanceMatrix.needsUpdate = this.haze.needsUpdate = true; this.mesh.visible = count > 0; }
}

/** The ships overhead as drawn: the shuttle as two instanced meshes, whole blocks for the near ships and blocks twice as wide for the far ones. */
export class Traffic {
  /** @param {object} renderer - the game's Renderer */
  constructor(renderer) {
    this.renderer = renderer;
    const most = (2 * REACH + 1) ** 2 * TRAFFIC.lanes, cells = [...shuttleBlocks(), ...flameCells(shipType("shuttle").thrusters)];
    const uniforms = {uHazeColor: {value: new THREE.Color()}, uMedium: {value: 0}};
    const beforeRender = () => { // after the renderer wrote this frame's fog colour and medium
      uniforms.uHazeColor.value.copy(renderer.scene.fog.color);
      uniforms.uMedium.value = renderer.uniforms.uUnder.value > 0 ? 1 : 0;
    };
    const material = shipMaterial(uniforms);
    /** The shader uniforms the meshes write when drawn: the haze colour and whether the eye is in water or lava (tests read them). */
    this.uniforms = uniforms;
    this.fine = new ShipLevel(shipGeometry(cells), material, most, beforeRender);
    this.coarse = new ShipLevel(shipGeometry(coarseCells(cells, COARSE_SIZE), COARSE_SIZE), material, most, beforeRender);
    /** The mesh of the near ships (tests read it). */
    this.mesh = this.fine.mesh;
    renderer.scene.add(this.fine.mesh, this.coarse.mesh);
    this.matrix = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
    /** The ships drawn last frame (the radar and tests read them). */
    this.ships = [];
  }

  /**
   * Command. Places the ships for this frame: those within SIGHT sideways, each pulled toward the eye to inside the far plane (same size on the
   * screen), with its haze, in the fine or the coarse mesh by its distance. The work is a few operations per ship, and there are at most 18.
   * @param {number} t - belt time @param {number[]} eye - camera position @param {number} far - camera far plane @param {number|string} seed - lanes differ per world
   * @param {number} [clarity] - 1 in clear air, less in weather (renderer.fogCut)
   */
  place(t, eye, far, seed, clarity = 1) {
    this.ships = trafficAt(t, eye[0], eye[2], seed).filter(s => Math.hypot(s.x - eye[0], s.z - eye[2]) < SIGHT);
    const counts = [0, 0];
    for (const s of this.ships) {
      const d = Math.hypot(s.x - eye[0], s.y - eye[1], s.z - eye[2]), k = Math.min(1, NEAR_SHARE * far / d), level = d < FINE_RANGE ? this.fine : this.coarse;
      const i = counts[level === this.fine ? 0 : 1]++;
      this.q.set(...quatFromYaw(s.yaw));
      this.v.set(eye[0] + (s.x - eye[0]) * k, eye[1] + (s.y - eye[1]) * k, eye[2] + (s.z - eye[2]) * k);
      level.mesh.setMatrixAt(i, this.matrix.compose(this.v, this.q, this.one.setScalar(k)));
      level.haze.setX(i, hazeShare(d, clarity));
    }
    this.fine.show(counts[0]); this.coarse.show(counts[1]);
  }

  /** Command. Hides the ships (in space, in a world without air). */
  hide() { this.fine.show(0); this.coarse.show(0); this.ships = []; }

  /** Command. Frees the meshes. */
  dispose() {
    for (const level of [this.fine, this.coarse]) { this.renderer.scene.remove(level.mesh); level.mesh.geometry.dispose(); }
    this.fine.mesh.material.dispose();
  }
}
