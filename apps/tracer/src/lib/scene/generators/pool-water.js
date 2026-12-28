/**
 * Pool water: a closed water volume whose top is rippled by a sum of sine waves, so refracted sunlight focuses into
 * caustics on the floor. The volume reaches `margin` past the pool walls and below the floor, so its sides and bottom
 * hide behind the opaque tiles: rays only ever meet the rippled top, never an air gap at a wall.
 */
import * as THREE from "three";

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));  // spreads wave directions evenly round the compass
const DIRECTION_JITTER = 0.5;  // radians of random turn on top, so the pattern never looks combed

/**
 * Near-pure function (returns a stateful generator). A seeded random number generator (mulberry32), [0, 1).
 *
 * Examples:
 *   >>> // const rand = seededRandom(7); rand() -> 0.37... (the same sequence for the same seed)
 */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. A set of directional sine waves with wavelengths spread between two bounds (geometrically) and
 * the same steepness, so short ripples are as sloped as long swells, which is what makes a caustic network.
 *
 * Args:
 *   seed (number): changes directions and phases
 *   count (number): number of waves
 *   shortest, longest (number): wavelength range in metres
 *   steepness (number): peak slope of each wave (amplitude * wavenumber)
 *
 * Returns:
 *   [{kx, kz, amplitude, phase}]: wave vectors in radians per metre
 *
 * Examples:
 *   >>> // makeWaves(3, 6, 0.2, 1.0, 0.05).length -> 6
 *   >>> // makeWaves(3, 6, 0.2, 1.0, 0.05)[0].amplitude -> 0.05 / (2π / 0.2) ≈ 0.0016
 */
export function makeWaves(seed, count, shortest, longest, steepness) {
  const rand = seededRandom(seed), start = rand() * 2 * Math.PI;
  return Array.from({length: count}, (_, i) => {
    const wavelength = shortest * Math.pow(longest / shortest, count > 1 ? i / (count - 1) : 0);
    const k = 2 * Math.PI / wavelength, angle = start + i * GOLDEN_ANGLE + (rand() - 0.5) * DIRECTION_JITTER;
    return {kx: k * Math.cos(angle), kz: k * Math.sin(angle), amplitude: steepness / k, phase: rand() * 2 * Math.PI};
  });
}

/**
 * Pure function. Height and slope of the wave sum at a point.
 *
 * Args:
 *   waves ([{kx, kz, amplitude, phase}])
 *   x, z (number): metres
 *
 * Returns:
 *   [height, dh/dx, dh/dz]
 *
 * Examples:
 *   >>> // waveSurface([{kx: Math.PI, kz: 0, amplitude: 0.01, phase: 0}], 0.5, 0) -> [0.01, ~0, 0]
 */
export function waveSurface(waves, x, z) {
  let height = 0, dx = 0, dz = 0;
  for (const {kx, kz, amplitude, phase} of waves) {
    const angle = kx * x + kz * z + phase, slope = amplitude * Math.cos(angle);
    height += amplitude * Math.sin(angle);
    dx += slope * kx;
    dz += slope * kz;
  }
  return [height, dx, dz];
}

/**
 * Near-pure function (allocates). Collects triangles, wound so each faces its given outward normal.
 */
class MeshBuilder {
  constructor() { this.positions = []; this.normals = []; this.uvs = []; this.indices = []; }

  /** Command. Adds a vertex and returns its index. */
  vertex(position, normal, uv) {
    this.positions.push(...position); this.normals.push(...normal); this.uvs.push(...uv);
    return this.positions.length / 3 - 1;
  }

  /** Command. Adds triangle a, b, c, flipped if needed so its winding faces `outward`. */
  triangle(a, b, c, outward) {
    const p = i => new THREE.Vector3().fromArray(this.positions, i * 3);
    const face = p(b).sub(p(a)).cross(p(c).sub(p(a)));
    if (face.dot(new THREE.Vector3(...outward)) >= 0) this.indices.push(a, b, c); else this.indices.push(a, c, b);
  }

  /** Command. Adds quad a, b, c, d (in order round the edge) facing `outward`. */
  quad(a, b, c, d, outward) { this.triangle(a, b, c, outward); this.triangle(a, c, d, outward); }

  /** Pure function. The collected mesh. */
  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    return geometry;
  }
}

export default {
  name: "pool-water",
  hidden: true,  // a part of its demo scene, not something to add on its own
  label: "Pool water",
  params: {width: 4.5, length: 7, depth: 1, level: -0.1, margin: 0.06, cell: 0.025, waves: 10, shortest: 0.22, longest: 1.1, steepness: 0.13, seed: 4},  // steepness 0.13: the ripples focus sunlight about 0.7 m down, so a 1 m deep floor gets a full caustic network
  /**
   * Pure function. The water body of a pool whose rim is at y = 0: a closed box from below the floor up to the
   * rippled surface at y = level, `margin` wider than the pool on every side.
   *
   * Args:
   *   width, length, depth (number): the pool inside, metres (same as pool-basin)
   *   level (number): mean water height, metres (negative: below the rim)
   *   margin (number): how far the volume reaches past the walls and floor, metres
   *   cell (number): grid spacing of the rippled top, metres (smaller than a fifth of `shortest`)
   *   waves, shortest, longest, steepness, seed: see makeWaves
   *
   * Returns:
   *   THREE.BufferGeometry: about 2 * (width / cell) * (length / cell) triangles
   *
   * Examples:
   *   >>> // build({...defaults}).index.count / 3 -> about 2 * 185 * 285 ≈ 105k triangles
   */
  build({width, length, depth, level, margin, cell, waves, shortest, longest, steepness, seed}) {
    const list = makeWaves(seed, waves, shortest, longest, steepness);
    const halfW = width / 2 + margin, halfL = length / 2 + margin, bottom = -depth - margin;
    const columns = Math.ceil(2 * halfW / cell), rows = Math.ceil(2 * halfL / cell);
    const mesh = new MeshBuilder(), up = [0, 1, 0];
    const top = [];  // top[row][column] -> vertex index
    for (let row = 0; row <= rows; row++) {
      top.push([]);
      for (let column = 0; column <= columns; column++) {
        const x = -halfW + 2 * halfW * column / columns, z = -halfL + 2 * halfL * row / rows;
        const [height, dx, dz] = waveSurface(list, x, z), norm = Math.hypot(dx, 1, dz);
        top[row].push(mesh.vertex([x, level + height, z], [-dx / norm, 1 / norm, -dz / norm], [x, z]));
      }
    }
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) mesh.quad(top[row][column], top[row][column + 1], top[row + 1][column + 1], top[row + 1][column], up);
    const side = (edge, outward) => {  // a wall from the rippled edge down to the bottom, its own flat-shaded vertices
      for (let i = 0; i < edge.length - 1; i++) {
        const corners = [edge[i], edge[i + 1]].map(index => mesh.positions.slice(index * 3, index * 3 + 3));
        const [a, b] = corners.map(position => mesh.vertex(position, outward, [position[0] + position[2], position[1]]));
        const [c, d] = corners.reverse().map(([x, , z]) => mesh.vertex([x, bottom, z], outward, [x + z, bottom]));
        mesh.quad(a, b, c, d, outward);
      }
    };
    side(top[0], [0, 0, -1]);
    side(top[rows], [0, 0, 1]);
    side(top.map(row => row[0]), [-1, 0, 0]);
    side(top.map(row => row[columns]), [1, 0, 0]);
    const floor = [[-halfW, -halfL], [halfW, -halfL], [halfW, halfL], [-halfW, halfL]].map(([x, z]) => mesh.vertex([x, bottom, z], [0, -1, 0], [x, z]));
    mesh.quad(...floor, [0, -1, 0]);
    return mesh.geometry();
  },
};
