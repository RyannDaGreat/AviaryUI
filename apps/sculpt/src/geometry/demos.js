/**
 * Showpiece demo sculpts: procedurally generated, painted (linear vertex colours), welded and watertight MeshData.
 * Each entry's `build()` runs in a few hundred milliseconds, in the main thread or a Web Worker (no DOM, no three.js).
 *
 * Camera convention: azimuth / elevation in degrees, distance in model units, orbiting the origin with Y up;
 * azimuth 0, elevation 0 looks at the model's front from +Z. Positive azimuth moves the camera towards +X.
 */

import { buildCaptain } from './demo-captain.js';
import { buildGolem } from './demo-golem.js';
import { buildVase } from './demo-vase.js';
import { buildPenguin } from './demo-penguin.js';
import { buildStump } from './demo-stump.js';

export const DEMOS = [
  {
    id: 'captain',
    name: 'Old Sea Captain',
    description: 'A grumpy old sea captain bust: bulbous nose, heavy brow, bushy beard, a clay pipe and a weathered cap.',
    build: buildCaptain,
    material: { kind: 'pbr', matcap: 'skin', color: [1, 1, 1], roughness: 0.6, metalness: 0, clearcoat: 0.1 },
    camera: { azimuth: 20, elevation: 8, distance: 3.4 },
  },
  {
    id: 'golem',
    name: 'Moss Golem',
    description: 'A craggy rock golem with cracks, glowing seams and patches of moss.',
    build: buildGolem,
    material: { kind: 'pbr', matcap: 'grey-clay', color: [1, 1, 1], roughness: 0.85, metalness: 0, clearcoat: 0 },
    camera: { azimuth: 25, elevation: 10, distance: 3.6 },
  },
  {
    id: 'vase',
    name: 'Ornate Vase',
    description: 'A glazed lathe vase with fluting, relief bands of leaves, scallops and beads, and two handles.',
    build: buildVase,
    material: { kind: 'pbr', matcap: 'porcelain', color: [1, 1, 1], roughness: 0.25, metalness: 0, clearcoat: 0.8 },
    camera: { azimuth: 15, elevation: 12, distance: 3.2 },
  },
  {
    id: 'penguin',
    name: 'Penguin Figurine',
    description: 'The Penguin Suite mascot as a cute glazed figurine.',
    build: buildPenguin,
    material: { kind: 'pbr', matcap: 'pearl', color: [1, 1, 1], roughness: 0.35, metalness: 0, clearcoat: 0.6 },
    camera: { azimuth: 25, elevation: 10, distance: 3.6 },
  },
  {
    id: 'stump',
    name: 'Mushroom Stump',
    description: 'A mossy tree stump with growth rings, bark ridges and a cluster of toadstools.',
    build: buildStump,
    material: { kind: 'pbr', matcap: 'red-clay', color: [1, 1, 1], roughness: 0.7, metalness: 0, clearcoat: 0.1 },
    camera: { azimuth: 30, elevation: 22, distance: 2.7 },
  },
];

/**
 * Near-pure function (output is deterministic; only timing varies). Builds a demo sculpt by id.
 *
 * @param {string} id - one of DEMOS[].id
 * @returns {{positions: Float32Array, indices: Uint32Array, colors: Float32Array}} MeshData
 *
 * @example buildDemo('vase').indices.length / 3 // ~ 200000
 */
export function buildDemo(id) {
  const demo = DEMOS.find((d) => d.id === id);
  if (!demo) throw new Error(`buildDemo: unknown demo "${id}" (known: ${DEMOS.map((d) => d.id).join(', ')})`);
  return demo.build();
}
