/**
 * Procedural lighting environments for the PBR sculpt material: a gradient dome plus emissive light panels,
 * baked through PMREMGenerator into an image-based-lighting texture for scene.environment.
 *
 * Each environment is plain data in the same direction-space format the matcap core uses
 * ({zenith, horizon, groundHorizon, ground, horizonBlur, panels}), so its UI thumbnail is simply a
 * chrome ball rendered by matcaps.js and always matches the 3D bake. Colours are LINEAR rgb.
 */
import * as THREE from 'three';
import { panelFrame, skyGradient, renderMatcapPixels, pixelsToDataURL } from './matcaps.js';

const DOME_RADIUS = 50;              // inside PMREM's default far plane (100), outside every panel
const DOME_WIDTH_SEGMENTS = 64;      // enough vertices for a smooth vertex-colour horizon
const DOME_HEIGHT_SEGMENTS = 96;
const PANEL_DISTANCE = 20;           // panels sit inside the dome; their size scales with this distance
const PMREM_SIGMA = 0.02;            // tiny pre-blur: removes aliasing of panel edges in the mirror-sharp mip
const THUMBNAIL_TILT = 0.35;         // radians: chrome-ball thumbnail camera looks down so the horizon curves

/** Lighting environments. `background` is an sRGB hex colour for the viewport that suits the lighting. */
export const ENVIRONMENTS = [
  { id: 'studio', name: 'Studio', background: '#2a2c31', env: {
    zenith: [0.45, 0.47, 0.5], horizon: [0.18, 0.19, 0.21], groundHorizon: [0.05, 0.05, 0.05], ground: [0.12, 0.11, 0.1],
    horizonBlur: 0.06,
    panels: [
      { dir: [-0.55, 0.6, 0.6], halfSize: [0.5, 0.35], color: [1.0, 0.96, 0.9], intensity: 5 },
      { dir: [0.9, 0.05, 0.45], halfSize: [0.1, 0.7], color: [0.8, 0.88, 1.0], intensity: 3 },
      { dir: [0.6, 0.45, -0.65], halfSize: [0.12, 0.55], color: [1.0, 1.0, 1.0], intensity: 5 },
      { dir: [0.0, 1.0, 0.0], halfSize: [0.6, 0.6], color: [1.0, 1.0, 1.0], intensity: 0.8 },
    ] } },
  { id: 'sunset', name: 'Sunset', background: '#2b2027', env: {
    zenith: [0.06, 0.1, 0.28], horizon: [1.0, 0.42, 0.18], groundHorizon: [0.3, 0.14, 0.08], ground: [0.05, 0.035, 0.03],
    horizonBlur: 0.18,
    panels: [
      { dir: [-0.85, 0.12, 0.4], halfSize: [0.07, 0.07], color: [1.0, 0.62, 0.32], intensity: 80 },
      { dir: [-0.8, 0.25, 0.3], halfSize: [0.45, 0.2], color: [1.0, 0.5, 0.3], intensity: 2.5 },
      { dir: [0.7, 0.35, -0.5], halfSize: [0.6, 0.35], color: [0.55, 0.4, 0.9], intensity: 1.2 },
    ] } },
  { id: 'overcast', name: 'Overcast', background: '#3a3d42', env: {
    zenith: [1.0, 1.02, 1.06], horizon: [0.72, 0.74, 0.77], groundHorizon: [0.3, 0.3, 0.28], ground: [0.16, 0.16, 0.15],
    horizonBlur: 0.35,
    panels: [
      { dir: [-0.2, 1.0, 0.2], halfSize: [1.2, 1.2], color: [1.0, 1.0, 1.0], intensity: 1.6 },
    ] } },
  { id: 'night', name: 'Night', background: '#0e121d', env: {
    zenith: [0.03, 0.05, 0.11], horizon: [0.08, 0.1, 0.2], groundHorizon: [0.02, 0.022, 0.03], ground: [0.008, 0.008, 0.012],
    horizonBlur: 0.1,
    panels: [
      { dir: [0.5, 0.7, 0.45], halfSize: [0.08, 0.08], color: [0.65, 0.78, 1.0], intensity: 70 },
      { dir: [-0.65, 0.3, -0.7], halfSize: [0.08, 0.6], color: [0.3, 0.45, 1.0], intensity: 5 },
      { dir: [-0.8, -0.05, 0.6], halfSize: [0.5, 0.25], color: [0.2, 0.25, 0.4], intensity: 1.6 },
    ] } },
];

/**
 * Query. Look up an environment entry by id (reads ENVIRONMENTS).
 *
 * @param {string} id
 * @returns {{id: string, name: string, background: string, env: object}}
 */
export function getEnvironment(id) {
  const entry = ENVIRONMENTS.find((environment) => environment.id === id);
  if (!entry) throw new Error(`Unknown environment "${id}". Known: ${ENVIRONMENTS.map((environment) => environment.id).join(', ')}`);
  return entry;
}

/**
 * Query. sRGB hex viewport background colour that suits environment `id`.
 *
 * @param {string} id
 * @returns {string} e.g. '#2a2c31'
 */
export function environmentBackgroundColor(id) {
  return getEnvironment(id).background;
}

/**
 * Pure function. Matcap spec of a mirror chrome ball reflecting env: the environment's thumbnail.
 *
 * @param {object} env - environment data (see ENVIRONMENTS)
 * @returns {object} matcap spec for renderMatcapPixels
 *
 * @example environmentThumbnailSpec(ENVIRONMENTS[0].env).metal // true
 */
export function environmentThumbnailSpec(env) {
  return { metal: true, albedo: [1, 1, 1], f0: [0.92, 0.92, 0.92], roughness: 0.04, lights: [], envStrength: 1, env: { ...env, tilt: THUMBNAIL_TILT } };
}

/**
 * Command. Build the THREE.Scene of an environment: a vertex-coloured gradient dome and emissive panels.
 * Panels use the same tangent frame as matcaps.js (panelFrame), so the bake matches the thumbnail.
 *
 * @param {object} env - environment data
 * @returns {THREE.Scene} caller disposes its geometries and materials
 */
export function buildEnvironmentScene(env) {
  const scene = new THREE.Scene();
  const dome = new THREE.SphereGeometry(DOME_RADIUS, DOME_WIDTH_SEGMENTS, DOME_HEIGHT_SEGMENTS);
  const positions = dome.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) colors.set(skyGradient(env, positions.getY(i) / DOME_RADIUS, env.horizonBlur), i * 3);
  dome.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  for (const panel of env.panels) {
    const { w, u, v } = panelFrame(panel.dir);
    const geometry = new THREE.PlaneGeometry(2 * panel.halfSize[0] * PANEL_DISTANCE, 2 * panel.halfSize[1] * PANEL_DISTANCE);
    const color = new THREE.Color().setRGB(...panel.color.map((c) => c * panel.intensity), THREE.LinearSRGBColorSpace);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    mesh.matrixAutoUpdate = false;
    mesh.matrix.makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...w))
      .setPosition(w[0] * PANEL_DISTANCE, w[1] * PANEL_DISTANCE, w[2] * PANEL_DISTANCE);
    scene.add(mesh);
  }
  return scene;
}

const pmremCache = new WeakMap();   // renderer -> Map(id -> texture)

/**
 * Command. PMREM environment texture for `id` (bakes once per renderer, then cached). Use as scene.environment.
 * Do not dispose the result yourself; call disposeEnvironments(renderer) when tearing the renderer down.
 *
 * @param {THREE.WebGLRenderer} renderer
 * @param {string} id - an ENVIRONMENTS id
 * @returns {THREE.Texture}
 */
export function createEnvironment(renderer, id) {
  if (!pmremCache.has(renderer)) pmremCache.set(renderer, new Map());
  const cache = pmremCache.get(renderer);
  if (!cache.has(id)) {
    const scene = buildEnvironmentScene(getEnvironment(id).env);
    const generator = new THREE.PMREMGenerator(renderer);
    cache.set(id, generator.fromScene(scene, PMREM_SIGMA).texture);
    generator.dispose();
    scene.traverse((object) => { if (object.isMesh) { object.geometry.dispose(); object.material.dispose(); } });
  }
  return cache.get(id);
}

/**
 * Command. Dispose every cached PMREM texture baked for renderer.
 *
 * @param {THREE.WebGLRenderer} renderer
 */
export function disposeEnvironments(renderer) {
  for (const texture of (pmremCache.get(renderer) ?? new Map()).values()) texture.dispose();
  pmremCache.delete(renderer);
}

const thumbnailCache = new Map();

/**
 * Near-pure function (memoized in a module cache; uses a DOM canvas). Chrome-ball thumbnail of environment
 * `id` as a PNG data URL (antialiased disk on transparent background), for square tile buttons.
 *
 * @param {string} id - an ENVIRONMENTS id
 * @param {number} [size=64]
 * @returns {string} data URL
 */
export function environmentThumbnailURL(id, size = 64) {
  const key = `${id}@${size}`;
  if (!thumbnailCache.has(key)) {
    const pixels = renderMatcapPixels(environmentThumbnailSpec(getEnvironment(id).env), size, { outside: 'transparent', samplesPerAxis: 4 });
    thumbnailCache.set(key, pixelsToDataURL(pixels, size));
  }
  return thumbnailCache.get(key);
}
