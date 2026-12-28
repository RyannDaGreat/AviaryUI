/**
 * What the sky shows of the belt: the cube worlds (and the home world) as textured cubes with their pillars, the orbital station, square stars,
 * and the sky itself fading from air to black space with height. Main thread only (three.js).
 *
 * The bodies are thousands of blocks away, beyond the camera's far plane, so each is drawn shrunk toward the camera by a factor that puts its far
 * side inside the far plane: a scaling about the eye does not change what the eye sees. They are drawn right after the sky dome, with no depth test,
 * so the land (drawn after) always covers them, as it should: everything of the belt lies beyond the loaded land. A cube is convex, so back-face
 * culling orders its faces; a pillar arm is drawn before the cube when its face is turned away (the cube then covers it) and after when its face faces the eye.
 */
import * as THREE from "three";
import {keepAcrossWorlds} from "../scope.js";
import {blocks, ID} from "../blocks.js";
import {canonFrame, NORMALS} from "./cube.js";
import {qrot, sub, add, len, scale, vdot} from "./belt.js";
import {smoothstep} from "../noise.js";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {BodySampler} from "./sampler.js";
import {roundedNormal, faceStops} from "./rounded.js";
import {unfoldMatrices} from "./unfold.js";
import {STATION_DEFENCE} from "./combatrules.js"; // where the station's turrets stand (the same mounts shoot, combat.js)

/** Texels per face side of a body's texture: each texel is N / FACE_TEXELS blocks (a power of two, like N, so texels cover whole blocks). */
export const FACE_TEXELS = 128;
/** Draw order: just after the sky dome (-100), before the land (0). */
const BELT_ORDER = -99;
/** Draw order offset of a pillar arm from its cube (a body's step is 0.01, so a body's arms never reach the next body's order). */
const PILLAR_STEP = 0.003;
/** A body is shrunk so its far side lies at this share of the camera's far plane. */
const FAR_SHARE = 0.8;
/** Stars: how many, their size in pixels, their distance as a share of the far plane. */
const STAR_COUNT = 2400, STAR_SIZE = 2, STAR_SHARE = 0.9;
/**
 * Sky discs. From the ground, and from a ship that has only just left the air, the other worlds are small discs of this angular radius (radians;
 * the Moon of our own sky is about 0.004, so this is about three times its width): a world is a place to go to, not a wall in the sky. In space a
 * world grows to its true size as the ship comes close: full size within `full` face widths of its surface, a disc beyond `far` face widths.
 */
export const DISC = {radius: 0.013, full: 0.5, far: 4};

/**
 * Pure function. The share of its true size a world is drawn at (the drawing is scaled about the world's own centre, so it keeps its direction).
 *
 * @param {number} d - distance from the eye to the world's centre (blocks)
 * @param {number} N - the world's face size (blocks)
 * @param {number} grow - 0 from the ground (always a disc) .. 1 in space (true size when close, a disc when far); it eases from 0 to 1 after a ship leaves the air
 * @returns {number} 0..1
 * @example discScale(31000, 2048, 0).toFixed(2) // "0.23" (the Moon from home: a disc)
 * @example discScale(31000, 2048, 1).toFixed(2) // "0.23" (the Moon far off in space: the same disc)
 * @example discScale(2500, 2048, 1).toFixed(2) // "0.99" (the Moon close by: nearly full size)
 * @example discScale(2500, 2048, 0).toFixed(2) // "0.02" (a ship just left the air near it: still a disc)
 * @example discScale(1e7, 2048, 0) // 1 (so far off that a disc is bigger than the world: never enlarged)
 */
export function discScale(d, N, grow) {
  const R = N * 0.87, h = Math.max(0, d - N / 2), disc = Math.min(1, DISC.radius * d / R);
  const t = 1 - grow * (1 - smoothstep(DISC.full * N, DISC.far * N, h));
  return 1 - t * (1 - disc);
}

/**
 * Star streaks at cruise speed: each star becomes a line that reaches this far (a share of the way to the point the ship flies toward) at full
 * streak; they come in between STREAK_SPEED[0] and STREAK_SPEED[1] blocks per second (the manual top speed is 6000, a boost 30000, a cruise up to 90000).
 */
export const STREAK = {reach: 0.3, speed: [3000, 40000]};

/**
 * A body's materials blend by their opacity while staying in the opaque pass (a transparent material is drawn after the land, and these have no depth test: they would cover it).
 * Custom blending also turns off three.js's forced alpha of 1 for opaque materials, so `opacity` counts: the home cube comes in under the land of a climbing ship (place, `opacity`).
 */
const FADEABLE = {blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor};

/** Face shading: light of a face turned away from the sun, and of one facing it. */
const SHADE_DARK = 0.12, SHADE_LIT = 1.05;
/** Anisotropic filtering of the face textures (three.js lowers it to what the GPU has): a face seen at a slant, a world seen from the next one over, stays clear. */
const FACE_ANISOTROPY = 8;
/** A face's light is worked out again when the sun's direction (in the body's frame) has moved by this much: it changes the light by under one grey level of 255 (1 / 255 / (SHADE_LIT - SHADE_DARK)). */
const SHADE_REDO = 1 / 255 / (SHADE_LIT - SHADE_DARK);
/** Pure function. A block's colour as [r, g, b] 0..255. @example blockRgb("stone").length // 3 */
const blockRgb = key => { const c = blocks[ID[key]]?.color ?? "#808080"; return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); };

/**
 * Pure function (fills `out`). The light of every vertex of a face by the rounded cube (rounded.js): `SHADE_DARK` away from the sun, `SHADE_LIT` facing it, smoothly
 * between, also across the edges, where a flat face would change at once.
 *
 * @param {Float32Array} positions - vertex positions (xyz), cube centred on the origin
 * @param {number} half - half the cube's width
 * @param {number[]} sun - unit direction of the sun in the same frame
 * @param {Float32Array} out - rgb per vertex (grey)
 * @returns {Float32Array} out
 * @example // faceShade(new Float32Array([0, 8, 0]), 8, [0, 1, 0], new Float32Array(3))[0] is 1.05 (the face turned to the sun)
 */
export function faceShade(positions, half, sun, out) {
  const p = [0, 0, 0];
  for (let i = 0; i < positions.length / 3; i++) {
    p[0] = positions[i * 3]; p[1] = positions[i * 3 + 1]; p[2] = positions[i * 3 + 2];
    const n = roundedNormal(p, half), lit = Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]), v = SHADE_DARK + (SHADE_LIT - SHADE_DARK) * lit;
    out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = v;
  }
  return out;
}

/**
 * Pure function (fills `out`). The light of every vertex of a flat-sided solid (a pillar arm) by its own normal: `SHADE_DARK` away from the sun, `SHADE_LIT` facing it.
 *
 * @param {Float32Array} normals - vertex normals (xyz), unit, in the same frame as `sun`
 * @param {number[]} sun - unit direction of the sun
 * @param {Float32Array} out - rgb per vertex (grey)
 * @returns {Float32Array} out
 * @example // pillarShade(new Float32Array([0, 1, 0, 0, -1, 0]), [0, 1, 0], new Float32Array(6)) is [1.05, 1.05, 1.05, 0.12, 0.12, 0.12]
 */
export function pillarShade(normals, sun, out) {
  for (let i = 0; i < normals.length / 3; i++) {
    const lit = Math.max(0, normals[i * 3] * sun[0] + normals[i * 3 + 1] * sun[1] + normals[i * 3 + 2] * sun[2]);
    out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = SHADE_DARK + (SHADE_LIT - SHADE_DARK) * lit;
  }
  return out;
}

/**
 * Command (allocates a three.js group). A body's cube: six textured faces (filled in later by the texture worker, sampler.worker.js) and a box per pillar.
 *
 * @param {object} body - BODIES row (N)
 * @param {object|null} W - the cube world row (pillars), null for home
 * @returns {{group: THREE.Group, faces: THREE.Mesh[], textures: THREE.DataTexture[], pillars: Array<{mesh: THREE.Mesh, face: number}>}} `pillars`: six meshes, the four arms that point out of one face (face index 0..5) merged
 */
export function makeBodyMesh(body, W) {
  const N = body.N, h = N / 2, group = new THREE.Group(), faces = [], textures = [], pillars = [];
  const fallback = body.colour ? [1, 3, 5].map(i => parseInt(body.colour.slice(i, i + 2), 16)) : [128, 128, 128];
  const stops = faceStops(), S = stops.length;
  for (let f = 0; f < 6; f++) {
    const {n, A, B} = canonFrame(f), data = new Uint8Array(FACE_TEXELS * FACE_TEXELS * 4);
    for (let i = 0; i < FACE_TEXELS * FACE_TEXELS; i++) data.set([...fallback, 255], i * 4);
    const tex = new THREE.DataTexture(data, FACE_TEXELS, FACE_TEXELS);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = FACE_ANISOTROPY; // blocky up close; a far or slanted face is averaged, not sampled in rows and columns (the lines on the Moon)
    tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
    const point = (a, b) => [0, 1, 2].map(i => n[i] * h + A[i] * (a * N - h) + B[i] * (b * N - h));
    // a grid, close together where the shading normal turns (rounded.js), so the light of the face is a smooth function over it and across its edges
    const pos = [], uv = [], index = [], flip = dotCross(A, B, n) > 0;
    for (const b of stops) for (const a of stops) { pos.push(...point(a, b)); uv.push(a, b); }
    for (let j = 0; j < S - 1; j++) for (let i = 0; i < S - 1; i++) { // outward facing: (A x B) = -n for these frames, so the winding is chosen from the normal
      const v00 = j * S + i, v10 = v00 + 1, v01 = v00 + S, v11 = v01 + 1;
      index.push(...(flip ? [v00, v10, v11, v00, v11, v01] : [v00, v11, v10, v00, v01, v11]));
    }
    const geo = new THREE.BufferGeometry(), colour = new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3);
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute("color", colour); geo.setIndex(index);
    const mat = new THREE.MeshBasicMaterial({map: tex, vertexColors: true, depthTest: false, depthWrite: false, fog: false, side: THREE.FrontSide, ...FADEABLE});
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = BELT_ORDER; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; // its matrix is the fold (place)
    group.add(mesh); faces.push(mesh); textures.push(tex);
  }
  if (W) {
    // a pillar stands on each of the three faces round its corner: from the corner R into the face along both edges, and H out along the normal. The arms that point out of
    // one face (one per corner of it) make one mesh: whether that face is turned to the eye decides if the arms are drawn after the cube (in front of it) or before (behind it; place)
    const colour = new THREE.Color(...blockRgb(W.pillar.wall).map(c => c / 255)).convertSRGBToLinear(), R = W.pillar.half, H = W.pillar.height;
    const mat = new THREE.MeshBasicMaterial({color: colour, vertexColors: true, depthTest: false, depthWrite: false, fog: false, ...FADEABLE});
    for (let fi = 0; fi < 6; fi++) {
      const k = fi >> 1, out = fi & 1 ? -1 : 1, boxes = [];
      for (let c = 0; c < 4; c++) {
        const size = [R, R, R], at = [0, 1, 2].filter(i => i !== k).reduce((acc, i, j) => { acc[i] = (c >> j & 1 ? 1 : -1) * (h - R / 2); return acc; }, [0, 0, 0]);
        size[k] = H; at[k] = out * (h + H / 2);
        boxes.push(new THREE.BoxGeometry(...size).translate(...at));
      }
      const geo = mergeGeometries(boxes);
      geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
      boxes.forEach(b => b.dispose());
      group.add(mesh);
      pillars.push({mesh, face: fi});
    }
  }
  return {group, faces, textures, pillars};
}

/** Pure function. (a x b) . c. @example dotCross([1, 0, 0], [0, 1, 0], [0, 0, 1]) // 1 */
const dotCross = (a, b, c) => (a[1] * b[2] - a[2] * b[1]) * c[0] + (a[2] * b[0] - a[0] * b[2]) * c[1] + (a[0] * b[1] - a[1] * b[0]) * c[2];

/** Command (allocates). Square stars round the origin at unit distance (scaled by the caller). */
function makeStars() {
  const pos = new Float32Array(STAR_COUNT * 3), col = new Float32Array(STAR_COUNT * 3);
  let seed = 7;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < STAR_COUNT; i++) {
    const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z), b = 0.5 + r() * 0.5, warm = r();
    pos.set([s * Math.cos(a), z, s * Math.sin(a)], i * 3);
    col.set([b * (0.85 + 0.15 * warm), b * 0.92, b * (1 - 0.15 * warm)], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  // square points: gl_PointSize squares, no round sprite (NO ROUND THINGS)
  // opaque pass, added light: drawn right after the sky and before the cubes and the land, so a ship's floor or the Moon hides them (a
  // transparent material would be drawn after everything, over the hull); faded by darkening, which adds nothing to a bright sky
  const mat = new THREE.PointsMaterial({size: STAR_SIZE, sizeAttenuation: false, vertexColors: true, depthTest: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending});
  const pts = new THREE.Points(geo, mat); pts.renderOrder = BELT_ORDER - 0.5; pts.frustumCulled = false;
  pts.userData.streaks = makeStreaks(pos, col);
  return pts;
}

/**
 * Command (allocates). The star streaks: one line per star from the star toward the point the ship flies toward (set each frame by the uniform
 * uForward, reaching uLen of the way), bright at the star and dark at the far end. Lines are one pixel wide; square by nature.
 * @param {Float32Array} pos - star directions (xyz) @param {Float32Array} col - star colours (rgb)
 */
function makeStreaks(pos, col) {
  const n = pos.length / 3, p = new Float32Array(n * 6), c = new Float32Array(n * 6), tail = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    p.set(pos.subarray(i * 3, i * 3 + 3), i * 6); p.set(pos.subarray(i * 3, i * 3 + 3), i * 6 + 3);
    c.set(col.subarray(i * 3, i * 3 + 3), i * 6); c.set(col.subarray(i * 3, i * 3 + 3), i * 6 + 3);
    tail[i * 2] = 0; tail[i * 2 + 1] = 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(p, 3)); geo.setAttribute("aColor", new THREE.BufferAttribute(c, 3)); geo.setAttribute("aTail", new THREE.BufferAttribute(tail, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {uForward: {value: new THREE.Vector3(0, 0, -1)}, uLen: {value: 0}},
    vertexShader: "attribute vec3 aColor; attribute float aTail; uniform vec3 uForward; uniform float uLen; varying vec3 vCol;\nvoid main() { vec3 p = position + (uForward - position) * uLen * aTail; vCol = aColor * (1.0 - aTail); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }",
    fragmentShader: "varying vec3 vCol;\nvoid main() { gl_FragColor = vec4(vCol, 1.0); }",
    depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const lines = new THREE.LineSegments(geo, mat); lines.renderOrder = BELT_ORDER - 0.4; lines.frustumCulled = false; lines.visible = false;
  return lines;
}

/**
 * Pure function. How much of the star streaks show at a ship speed (0 none .. 1 full).
 * @param {number} speed - blocks per second
 * @example streakShare(1000) // 0
 * @example streakShare(90000) // 1
 * @example streakShare(21500).toFixed(2) // "0.50"
 */
export const streakShare = speed => smoothstep(STREAK.speed[0], STREAK.speed[1], speed);

/**
 * Command (allocates). The orbital station seen from outside: a square ring on four spokes round a hub, with panels and lights (boxes only),
 * merged into one mesh with a colour per vertex: one draw call.
 * @param {number} size - edge length of the ring (blocks)
 * @returns {THREE.Mesh}
 */
export function makeStationMesh(size) {
  const HULL = 0x8a94a6, DARK = 0x3a4250, LIT = 0xffe08a, PANEL = 0x2a4c8a, TRIM_ROCKET = 0xff8a3a, parts = [];
  const box = (w, h, d, x, y, z, hex) => {
    const geo = new THREE.BoxGeometry(w, h, d).translate(x, y, z), c = new THREE.Color(hex), n = geo.attributes.position.count;
    geo.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({length: n}, () => [c.r, c.g, c.b]).flat(), 3));
    parts.push(geo);
  };
  const s = size / 2, t = size * 0.08;
  for (const [x, z, w, d] of [[0, -s, size, t], [0, s, size, t], [-s, 0, t, size], [s, 0, t, size]]) box(w, t, d, x, 0, z, HULL);
  box(t * 0.5, t * 0.5, size, 0, 0, 0, DARK); box(size, t * 0.5, t * 0.5, 0, 0, 0, DARK);
  box(t * 2, t * 2.5, t * 2, 0, 0, 0, HULL); box(t * 0.6, t * 0.6, t * 0.6, 0, t * 1.6, 0, LIT);
  for (const sx of [-1, 1]) box(size * 0.5, t * 0.1, t * 2.4, sx * (s + size * 0.3), 0, 0, PANEL);
  for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s]]) box(t * 0.7, t * 0.7, t * 0.7, x, t * 0.6, z, LIT);
  for (const [x, y, z] of STATION_DEFENCE.guns.mounts) { // a gun turret: a dark base and a barrel that points out from the middle
    const px = x * size, pz = z * size, out = [Math.sign(x), Math.sign(z)];
    box(t * 0.8, t * 0.4, t * 0.8, px, y * size, pz, DARK); box(t * 0.15, t * 0.15, t * 1.1, px + out[0] * t * 0.3, y * size + t * 0.3, pz + out[1] * t * 0.3, HULL);
  }
  for (const [x, y, z] of STATION_DEFENCE.rockets.mounts) { // a rocket battery: a dark box with two tubes pointing outwards
    const px = x * size, pz = z * size, out = Math.sign(z);
    box(t * 1.2, t * 0.5, t * 0.8, px, y * size, pz, DARK); for (const tx of [-0.3, 0.3]) box(t * 0.25, t * 0.25, t * 1.2, px + tx * t, y * size + t * 0.35, pz + out * t * 0.3, TRIM_ROCKET);
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({vertexColors: true, depthTest: false, depthWrite: false, fog: false}));
  parts.forEach(g => g.dispose());
  mesh.renderOrder = BELT_ORDER + 1; mesh.frustumCulled = false;
  return mesh;
}

/**
 * The belt as drawn: bodies, the station and stars, positioned each frame from a mapping of belt space to the camera's view.
 */
/**
 * Pure function (allocates). Where the middle of a face and its outward normal are after a fold matrix (unfold.js), in the cube's frame.
 * @param {THREE.Matrix4} m @param {number} face - index @param {number} h - half the cube's width
 * @returns {{centre: number[], normal: number[]}}
 * @example // faceFolded(new THREE.Matrix4(), 2, 8) is {centre: [0, 8, 0], normal: [0, 1, 0]}
 */
export function faceFolded(m, face, h) {
  const n = new THREE.Vector3(...NORMALS[face]);
  return {centre: n.clone().multiplyScalar(h).applyMatrix4(m).toArray(), normal: n.transformDirection(m).toArray()};
}

export class BeltView {
  /**
   * @param {object} renderer - the game's Renderer
   * @param {object} palette - the far land's palette (lod/palette.js): the texture worker colours the faces with it, so a cube seen from space has the colours of the land
   */
  constructor(renderer, palette) {
    this.renderer = renderer; this.palette = palette;
    this.group = keepAcrossWorlds(new THREE.Group()); this.group.visible = false; // the Space system owns the view and rebuilds it itself (a cube world's start): not the world's to sweep (scope.js)
    renderer.scene.add(this.group);
    this.stars = makeStars(); this.group.add(this.stars, this.stars.userData.streaks);
    /** @type {Map<string, object>} body id -> {mesh, body, sampler} */
    this.bodies = new Map();
    this.station = null;
    /** The texture worker (sampler.js), made at the first request. */
    this.sampler = null;
  }

  /**
   * Command. Makes (once) the mesh of a body and asks the texture worker for its faces.
   * @param {object} body @param {object|null} W @param {object|null} job - what to sample (sampler.worker.js: kind, seed, world or anchor); null leaves the plain colour
   */
  ensureBody(body, W, job) {
    if (this.bodies.has(body.id)) return this.bodies.get(body.id);
    const mesh = makeBodyMesh(body, W);
    this.group.add(mesh.group);
    const entry = {mesh, body};
    this.bodies.set(body.id, entry);
    if (job) this.sample(body.id, job);
    return entry;
  }

  /** Command. Re-samples a body's textures (the home cube after a new launch anchor). */
  resample(id, job) { if (this.bodies.has(id)) this.sample(id, job); }

  /** Command. Sends a body's sampling to the texture worker; each face that comes back is copied into the body's texture and uploaded. */
  sample(bodyId, job) {
    this.sampler ??= new BodySampler((id, face, data) => {
      const tex = this.bodies.get(id)?.mesh.textures[face];
      if (!tex) return; // the body is gone
      tex.image.data.set(data); tex.needsUpdate = true;
    });
    this.sampler.request({bodyId, palette: this.palette, ...job});
  }

  /**
   * Command. Places everything for this frame.
   *
   * @param {object} f
   * @param {number[]} f.eye - camera world position
   * @param {number} f.far - camera far plane (blocks)
   * @param {number[]} f.eyeBelt - the camera's belt position
   * @param {number[]} f.toView - quaternion turning belt directions into world directions
   * @param {Array<{body: object, centre: number[], quat: number[], hidden?: boolean, grow?: number, opacity?: number}>} f.bodies - where each body is now and how it is turned (body to belt); `grow` 0 from the ground .. 1 in space: how far it may grow beyond a disc (discScale; default 1); `opacity` 0..1 (default 1) fades the whole body (sky.js ownBodyShare); `fold` 0 a flat net .. 1 a cube (unfold.js; default 1) round the face `top` (default 2); `toView` turns this body's belt directions into world directions where f.toView would not (the home cube under a climbing ship stands level: the day's turn of the rest of the belt is not its own)
   * @param {{centre: number[], size: number}|null} f.station
   * @param {number[]} f.sun - world direction of the sun (shading)
   * @param {number} f.starAlpha - 0..1
   * @param {{forward: number[], share: number}} [f.streak] - star streaks: the unit belt direction the ship flies toward and how much of the streaks show (streakShare)
   */
  place(f) {
    this.group.visible = true;
    const toView = new THREE.Quaternion(...f.toView), eye = new THREE.Vector3(...f.eye);
    this.stars.position.copy(eye); this.stars.quaternion.copy(toView); this.stars.scale.setScalar(f.far * STAR_SHARE);
    this.stars.material.color.setScalar(f.starAlpha); this.stars.visible = f.starAlpha > 0.01;
    const lines = this.stars.userData.streaks, share = f.streak?.share ?? 0;
    lines.visible = share > 0.01 && f.starAlpha > 0.01;
    if (lines.visible) { lines.position.copy(eye); lines.quaternion.copy(toView); lines.scale.setScalar(f.far * STAR_SHARE); lines.material.uniforms.uForward.value.set(...f.streak.forward); lines.material.uniforms.uLen.value = STREAK.reach * share; }
    const sun = new THREE.Vector3(...f.sun).normalize();
    const order = [];
    for (const b of f.bodies) {
      const e = this.bodies.get(b.body.id);
      if (!e) continue;
      const rel = sub(b.centre, f.eyeBelt), d = len(rel), reach = d + b.body.N * 0.87 + (b.W ? b.W.pillar.height * 1.6 : 0);
      e.mesh.group.visible = !b.hidden && d > 1;
      if (!e.mesh.group.visible) continue;
      const opacity = b.opacity ?? 1;
      for (const m of e.mesh.faces) m.material.opacity = opacity;
      for (const {mesh} of e.mesh.pillars) mesh.material.opacity = opacity;
      const bodyToView = b.toView ?? f.toView, k = FAR_SHARE * f.far / reach, wrel = qrot(bodyToView, rel);
      e.mesh.group.position.set(eye.x + wrel[0] * k, eye.y + wrel[1] * k, eye.z + wrel[2] * k);
      const disc = discScale(d, b.body.N, b.grow ?? 1);
      e.mesh.group.quaternion.set(...bodyToView).multiply(new THREE.Quaternion(...b.quat)); e.mesh.group.scale.setScalar(k * disc);
      // shade each face by the sun; only faces turned to the eye are drawn (a cube is convex), and a pillar shows when a face of its corner faces the eye
      const facing = [], q = e.mesh.group.quaternion, sunLocal = sun.clone().applyQuaternion(q.clone().invert()).toArray(); // the sun in the body's own frame: the faces are shaded there
      const fold = b.fold ?? 1, folds = fold < 1 || e.folded ? unfoldMatrices(b.top ?? 2, fold, b.body.N / 2) : null; // a body that is not a cube yet lies as a net
      if (folds) { e.folded = fold < 1; for (let fi = 0; fi < 6; fi++) { e.mesh.faces[fi].matrix.copy(folds[fi]); for (const p of e.mesh.pillars) if (p.face === fi) p.mesh.matrix.copy(folds[fi]); } }
      for (let fi = 0; fi < 6; fi++) {
        const face = e.mesh.faces[fi], local = folds ? faceFolded(folds[fi], fi, b.body.N / 2) : {centre: scale(NORMALS[fi], b.body.N / 2), normal: NORMALS[fi]}; // the face's centre and normal in the cube's frame, folded
        const nBelt = qrot(b.quat, local.normal), toEye = sub(f.eyeBelt, add(b.centre, scale(qrot(b.quat, local.centre), disc)));
        facing[fi] = vdot(toEye, nBelt) > 0;
        face.visible = facing[fi];
        const done = face.userData.shadedFor;
        if (facing[fi] && !(done && len(sub(done, sunLocal)) < SHADE_REDO)) { // the light of a face is redone when the sun has moved on the face by a shade (one grey level) or more
          const colour = face.geometry.attributes.color; faceShade(face.geometry.attributes.position.array, b.body.N / 2, sunLocal, colour.array); colour.needsUpdate = true; face.userData.shadedFor = sunLocal;
        }
      }
      for (const p of e.mesh.pillars) { // lit by the sun like the faces
        p.front = facing[p.face];
        const done = p.mesh.userData.shadedFor;
        if (!(done && len(sub(done, sunLocal)) < SHADE_REDO)) {
          const colour = p.mesh.geometry.attributes.color; pillarShade(p.mesh.geometry.attributes.normal.array, sunLocal, colour.array); colour.needsUpdate = true; p.mesh.userData.shadedFor = sunLocal;
        }
      }
      order.push([e, d]);
    }
    order.sort((a, b) => b[1] - a[1]).forEach(([e], i) => {
      for (const m of e.mesh.faces) m.renderOrder = BELT_ORDER + i * 0.01;
      for (const p of e.mesh.pillars) p.mesh.renderOrder = BELT_ORDER + i * 0.01 + (p.front ? PILLAR_STEP : -PILLAR_STEP); // an arm behind the cube is drawn first, so the cube covers it
    });
    if (f.station) {
      if (!this.station) { this.station = makeStationMesh(f.station.size); this.group.add(this.station); }
      const rel = sub(f.station.centre, f.eyeBelt), d = len(rel), k = Math.min(1, FAR_SHARE * f.far / (d + f.station.size)), wrel = qrot(f.toView, rel);
      this.station.position.set(eye.x + wrel[0] * k, eye.y + wrel[1] * k, eye.z + wrel[2] * k);
      this.station.quaternion.copy(toView); this.station.scale.setScalar(k); this.station.visible = true;
    } else if (this.station) this.station.visible = false;
  }

  /** Command. Hides the belt (inside a world with no sky of space, or an Age). */
  hide() { this.group.visible = false; }

  /** Command. Frees everything. */
  dispose() {
    this.sampler?.dispose();
    this.renderer.scene.remove(this.group);
    this.group.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); });
  }
}
