/**
 * The cloud layer (plan A9, owner msg 159): blocky clouds that are things in the world, not a picture on the sky. A slab of box cells
 * (clouds/cells.js) from CLOUD_BASE_Y up, the same height the weather's far rain falls from, drifting with the wind (wind/index.js moves uCloudDrift). You can fly up to one,
 * land on its look from above, and fly into it: inside, the camera's fog turns cloud white (`fog` below, read by the renderer).
 *
 * Drawing: one draw of the VISIBLE FACES of the cloud cells (a quad each, in one buffer). Which cells are cloud lives in a GRID x GRID texture used as a
 * torus (cell (cx, cz) in texel (cx mod GRID, cz mod GRID)); the CPU fills the texels whose cell changed, refreshes REFRESH per frame for the
 * weather, and lists the faces (tops, bottoms, walls whose neighbour is lower) of the cells within reach whenever a texel or the window changed.
 * The layer turns see-through toward the edge of the grid and as the camera climbs far above it (from high up the grid would be a disc of
 * cloud under the camera). Its depth is held inside the far plane, so it reaches the same distance at any view distance setting. Everything is anchored in world space; nothing depends on the screen.
 */
import * as THREE from "three";
import {smoothstep} from "../noise.js";
import {SKY_GLSL} from "../shaders/common.js";
import {CLOUD_BASE_Y} from "../weather/dome.js";
import {CELL, STEP, LEVELS, GRID, FADE_FROM, FADE_TO, HIGH_FROM, HIGH_TO, RAIN_GREY, BYTE, FAIR_COVER, CLOUD_FOG_DENSITY, cellDensity, coverThreshold, cellLevel, cellThickness, cloudDepth, hash2} from "./cells.js";
import {VolumeClouds} from "./volume.js";
import {FRAME_GLSL} from "../shaders/frame.js"; // RENDER ORIGIN: the faces are placed as frame positions (origin.js)

/** Texels refreshed per frame for weather changes (a lap in 32 frames). */
const REFRESH = 128;
/** Cells (a margin on the fade-out reach) that are still drawn: the eye moves up to a cell between two packs of the face list. */
const FACE_MARGIN = 1.5;
/** A cloud cell is a box of FACES faces; a face is a quad of four vertices (corners (0,0) (1,0) (1,1) (0,1), two triangles) placed by the vertex shader. */
const FACES = 6, MAX_FACES = GRID * GRID * FACES, QUAD_CORNERS = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], QUAD_INDEX = [0, 1, 2, 0, 2, 3];
/** Faces by number: the neighbour cell (texel offset) that hides a wall; the top (2) and the bottom (3) are never hidden. */
const FACE_NEIGHBOUR = [[1, 0], [-1, 0], null, null, [0, 1], [0, -1]];
/** Inside a cloud: the depth (blocks) over which the fog comes in as you enter. */
const FOG_RAMP = 1.5;

const VERT = `
in vec3 aFace; // the visible face this vertex belongs to: window offset of its cell (x, y) and which face (z): +x, -x, +y, -y, +z, -z
uniform highp sampler2D uCells;
uniform vec2 uBase, uDrift, uBaseFrame; // uBase: the window's first cell (texel lookup); uBaseFrame: the same place as a frame position (render origin)
uniform float uBaseY, uDay;
out vec3 vWorld;
out vec3 vCol;
${SKY_GLSL}
${FRAME_GLSL}
void main() {
  vec2 c = uBase + aFace.xy;
  vec4 t = texelFetch(uCells, ivec2(mod(c, ${GRID}.0)), 0);
  float level = floor(t.r * ${(BYTE / 64).toFixed(4)} + 0.5);
  if (level < 0.5) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; } // outside the clip volume: the face is dropped
  // the quad's corner (0..1, 0..1) on the face: its axis a is fixed at s (0 or 1), the other two axes take the corner
  int f = int(aFace.z + 0.5), a = f / 2;
  float s = f == 2 * a ? 1.0 : 0.0, front = a == 1 ? 1.0 - s : s; // front: the corner order is counter-clockwise seen from outside (else mirrored)
  vec2 uv = vec2(front > 0.5 ? position.x : 1.0 - position.x, position.y);
  vec3 l = a == 0 ? vec3(s, uv.x, uv.y) : a == 1 ? vec3(uv.x, s, uv.y) : vec3(uv.x, uv.y, s);
  vec3 nrm = vec3(0.0); nrm[a] = 2.0 * s - 1.0;
  vWorld = vec3(uBaseFrame.x + (aFace.x + l.x) * ${CELL.toFixed(1)} + uDrift.x, uBaseY + l.y * level * ${STEP.toFixed(1)}, uBaseFrame.y + (aFace.y + l.z) * ${CELL.toFixed(1)} + uDrift.y); // a frame position (shaders/frame.js)
  // the colour of the face, worked out here and interpolated: it is linear in the height up a wall
  vec3 lit = mix(vec3(1.0), uHorizon * 1.4 + 0.1, uDusk * 0.6);
  vec3 shade = mix(lit * vec3(0.72, 0.78, 0.92), uZenith * 2.0, 0.15);
  // tops in the light, bottoms in shade, walls between (brighter toward the sun) and darker toward their foot: the slab reads as a volume
  float sunSide = max(dot(nrm.xz, normalize(uSunDir.xz + 1e-4)), 0.0);
  float face = nrm.y > 0.5 ? 1.0 : nrm.y < -0.5 ? 0.12 : (0.45 + 0.35 * sunSide) * mix(0.75, 1.0, l.y);
  vec3 col = mix(shade, lit, face) * (0.97 + 0.06 * t.b);
  col = mix(col, vec3(${RAIN_GREY.join(", ")}), t.g);
  vCol = col * mix(1.0, 0.04, uNight) * (0.55 + 0.45 * uDay + 0.3 * uDusk);
  vec4 p = projectionMatrix * vec4(viewFromFrame(vWorld), 1.0);
  if (p.w > 0.0) p.z = min(p.z, p.w * 0.99999); // held inside the far plane (the layer reaches past a short view distance)
  gl_Position = p;
}`;

const FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform float uReach, uCloudFog, uFlash, uBaseY, uShare;
uniform vec3 uCloudFogColor, uFlashDir;
in vec3 vWorld;
in vec3 vCol;
${FRAME_GLSL}
void main() {
  vec3 toEye = uCamLocal - vWorld;
  // see-through toward the edge of the grid and from far above, so what is behind (sky or land) shows
  float above = uCamLocal.y - uBaseY - ${(LEVELS * STEP).toFixed(1)};
  float alpha = (1.0 - smoothstep(uReach * ${FADE_FROM}, uReach * ${FADE_TO}, length(toEye.xz))) * (1.0 - smoothstep(${HIGH_FROM.toFixed(1)}, ${HIGH_TO.toFixed(1)}, above));
  alpha *= uShare; // how much of the clouds is seen (they fade out as a ship climbs into space)
  if (alpha < 0.004) discard;
  vec3 col = vCol;
  if (uFlash > 0.0) { // lightning: every cloud a little, those toward the strike strongly
    col += vec3(0.72, 0.8, 1.0) * uFlash * (0.35 + 1.4 * pow(max(dot(normalize(-toEye), uFlashDir), 0.0), 5.0));
  }
  if (uCloudFog > 0.0) col = mix(col, uCloudFogColor, uCloudFog * (1.0 - exp(-length(toEye) * ${CLOUD_FOG_DENSITY}))); // from inside a cloud everything fades into it
  outColor = vec4(col, alpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/**
 * Pure function. Darkness of a cloud from the weather map's texel there: rain and charge make it grey.
 *
 * @param {{precip: number, charge: number}} s - weather/map.js sampleAt
 * @param {number} stormDark - 0..1 extra darkness (the player is in a storm)
 * @returns {number} 0..1
 *
 * @example cloudDarkness({precip: 0, charge: 0}, 0) // 0
 * @example cloudDarkness({precip: 1, charge: 1}, 0) // 1
 */
export const cloudDarkness = (s, stormDark) => Math.min(1, s.precip * 0.85 + s.charge * 0.5 + stormDark);

/**
 * Pure function. The colour of the fog inside a cloud: the lit cloud colour of this time of day, dimmed at night.
 *
 * @param {{horizon: {x: number, y: number, z: number}, dusk: number, night: number, day: number}} s - render.js skyState
 * @param {number} dark - 0..1 rain grey
 * @returns {number[]} [r, g, b]
 *
 * @example cloudFogColour({horizon: {x: 0.6, y: 0.7, z: 0.9}, dusk: 0, night: 0, day: 1}, 0) // [1, 1, 1]
 */
export function cloudFogColour(s, dark) {
  const k = (1 - 0.96 * s.night) * Math.min(1, 0.55 + 0.45 * s.day + 0.3 * s.dusk);
  return [s.horizon.x, s.horizon.y, s.horizon.z].map((h, i) => {
    const lit = 1 + (h * 1.4 + 0.1 - 1) * s.dusk * 0.6;
    return (lit + (RAIN_GREY[i] - lit) * dark) * k;
  });
}

/** Map precipitation (0..1) where the cloud cover starts to be forced up to full, and where it is full: a rainy texel is always under a deck. */
const PRECIP_CLOUD_FROM = 0.02, PRECIP_CLOUD_FULL = 0.15;

export class CloudLayer {
  /**
   * @param {THREE.Scene} scene
   * @param {Record<string, {value: any}>} sharedUniforms - the renderer's uniforms (sun, sky, time of day; uCloudFog and uCloudFogColor are added)
   */
  constructor(scene, sharedUniforms) {
    this.data = new Uint8Array(GRID * GRID * 4);
    this.texture = new THREE.DataTexture(this.data, GRID, GRID, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter; // the blocky faces read exact texels (texelFetch); the volume (volume.js) blends them
    this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping; // the torus
    this.scene = scene; this.volume = null; this.volumetric = false;
    this.texture.needsUpdate = true;
    this.owner = new Float64Array(GRID * GRID * 2).fill(NaN); // the cell each texel holds
    sharedUniforms.uCloudDrift ??= {value: new THREE.Vector2()}; // blocks the clouds have moved downwind; the wind field (wind/index.js) moves it
    this.drift = sharedUniforms.uCloudDrift.value;
    this.cursor = 0;
    this.weather = null;
    sharedUniforms.uCloudFog ??= {value: 0};
    sharedUniforms.uCloudFogColor ??= {value: new THREE.Vector3(1, 1, 1)};
    this.fog = sharedUniforms.uCloudFog; this.fogColour = sharedUniforms.uCloudFogColor;
    this.uniforms = {...sharedUniforms, uCells: {value: this.texture}, uBase: {value: new THREE.Vector2()}, uBaseFrame: {value: new THREE.Vector2()}, uDrift: sharedUniforms.uCloudDrift,
      uBaseY: {value: CLOUD_BASE_Y}, uReach: {value: (GRID / 2 - 1) * CELL}, uFlash: {value: 0}, uFlashDir: {value: new THREE.Vector3(0, 1, 0)}, uShare: {value: 1}};
    const geo = new THREE.BufferGeometry(), corners = new Float32Array(MAX_FACES * 4 * 3), index = new Uint32Array(MAX_FACES * 6);
    for (let f = 0; f < MAX_FACES; f++) { corners.set(QUAD_CORNERS, f * 12); QUAD_INDEX.forEach((v, k) => { index[f * 6 + k] = f * 4 + v; }); }
    geo.index = new THREE.BufferAttribute(index, 1);
    geo.setAttribute("position", new THREE.BufferAttribute(corners, 3));
    this.faces = new Float32Array(MAX_FACES * 4 * 3); // aFace of each vertex of the faces to draw (packFaces); empty cells, hidden walls and far corners cost nothing
    this.faceAttr = new THREE.BufferAttribute(this.faces, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aFace", this.faceAttr);
    geo.setDrawRange(0, 0);
    this.base = [NaN, NaN];
    this.material = new THREE.ShaderMaterial({glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true}); // drawn after the terrain: its faded parts blend over it
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false; // the faces are placed in the shader
    scene.add(this.mesh);
  }

  /**
   * Command. The weather the clouds follow this frame, or null when the weather is off (fair clouds, a light breeze).
   *
   * @param {{map: {sampleAt: Function}, stormDark: number, flash: number, flashDir: number[]}|null} w - flash (0..1) and flashDir (unit, toward the strike) come from the lightning
   */
  setWeather(w) {
    if (!!w !== !!this.weather) this.owner.fill(NaN); // cover rules changed: fill every texel again
    this.weather = w;
  }

  /** Query. The cloud cover (0..1) over a cloud cell under the current weather. Where the map has precipitation there is always a cloud (rain never falls from a clear sky). */
  coverOf(cx, cz) {
    const w = this.weather;
    if (!w) return FAIR_COVER;
    const texel = w.map.sampleAt((cx + 0.5) * CELL + this.drift.x, (cz + 0.5) * CELL + this.drift.y);
    return Math.max(texel.cover, smoothstep(PRECIP_CLOUD_FROM, PRECIP_CLOUD_FULL, texel.precip));
  }

  /** Query. The level of a cloud cell under the current weather. */
  levelOf(cx, cz) { return cellLevel(cellDensity(cx, cz), coverThreshold(this.coverOf(cx, cz))); }

  /**
   * Command. Writes one cell into its texel.
   *
   * @returns {boolean} whether the texel or the cell it holds changed
   */
  fillCell(cx, cz) {
    const tx = ((cx % GRID) + GRID) % GRID, tz = ((cz % GRID) + GRID) % GRID, slot = tz * GRID + tx, w = this.weather, d = this.data;
    const dark = w ? cloudDarkness(w.map.sampleAt((cx + 0.5) * CELL + this.drift.x, (cz + 0.5) * CELL + this.drift.y), w.stormDark) : 0;
    const density = cellDensity(cx, cz), threshold = coverThreshold(this.coverOf(cx, cz));
    const level = cellLevel(density, threshold) * 64, grey = Math.round(dark * BYTE), tint = Math.round(hash2(cz, cx) * BYTE), thick = Math.round(cellThickness(density, threshold) * BYTE);
    const changed = d[slot * 4] !== level || d[slot * 4 + 1] !== grey || d[slot * 4 + 2] !== tint || d[slot * 4 + 3] !== thick || this.owner[slot * 2] !== cx || this.owner[slot * 2 + 1] !== cz;
    d[slot * 4] = level; d[slot * 4 + 1] = grey; d[slot * 4 + 2] = tint; d[slot * 4 + 3] = thick; // alpha: the smooth thickness the volume blends (the blocky faces read the level)
    this.owner[slot * 2] = cx; this.owner[slot * 2 + 1] = cz;
    return changed;
  }

  /**
   * Command. Lists the visible faces into the vertex buffer: for each cloud cell within reach of the eye (the grid's corners are past the point
   * where the layer has faded out) its top, its bottom and the walls whose neighbour cell is lower.
   *
   * @param {number} bx @param {number} bz - the window's first cell
   * @param {number} ex @param {number} ez - the eye in cells, relative to the cloud drift
   */
  packFaces(bx, bz, ex, ez) {
    const maxR = (GRID / 2 - 1) * FADE_TO + FACE_MARGIN, maxR2 = maxR * maxR, d = this.data, out = this.faces; // the eye moves up to a cell between two packs
    const wrap = t => ((t % GRID) + GRID) % GRID, levelAt = (tx, tz) => d[(wrap(tz) * GRID + wrap(tx)) * 4];
    let n = 0;
    for (let slot = 0; slot < GRID * GRID; slot++) {
      const level = d[slot * 4];
      if (level === 0) continue;
      const tx = slot % GRID, tz = Math.floor(slot / GRID), i = wrap(tx - bx), j = wrap(tz - bz);
      const dx = bx + i + 0.5 - ex, dz = bz + j + 0.5 - ez;
      if (dx * dx + dz * dz > maxR2) continue;
      for (let f = 0; f < FACES; f++) {
        const off = FACE_NEIGHBOUR[f];
        if (off && levelAt(tx + off[0], tz + off[1]) >= level) continue; // a neighbour at least as tall hides this wall
        for (let v = 0; v < 4; v++) { const k = (n * 4 + v) * 3; out[k] = i; out[k + 1] = j; out[k + 2] = f; }
        n++;
      }
    }
    this.mesh.geometry.setDrawRange(0, n * 6);
    this.faceAttr.clearUpdateRanges();
    if (n > 0) { this.faceAttr.addUpdateRange(0, n * 12); this.faceAttr.needsUpdate = true; } // only the used part is uploaded
  }

  /**
   * Command. Brings the cell texture up to date around the eye (the drift has moved the clouds on) and sets the fog of being inside a cloud.
   *
   * @param {number[]} eye - [x, y, z]
   * @param {number} share - how much of the clouds is seen, 0..1 (0: the Clouds setting is off or deep underground; space/sky.js cloudShare fades it over a climb into space)
   * @param {ReturnType<import("../render.js").skyState>} s - this frame's sky
   */
  update(eye, share, s) {
    const shown = share > 0 && eye[1] < CLOUD_BASE_Y + LEVELS * STEP + HIGH_TO; // from far above it is see-through: not drawn at all
    this.uniforms.uShare.value = share;
    this.mesh.visible = shown && !this.volumetric;
    if (this.volume) this.volume.mesh.visible = shown && this.volumetric;
    if (!shown) { this.fog.value = 0; return; }
    const w = this.weather;
    const bx = Math.floor((eye[0] - this.drift.x) / CELL) - GRID / 2, bz = Math.floor((eye[2] - this.drift.y) / CELL) - GRID / 2;
    let changed = false;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const cx = bx + ((i - bx) % GRID + GRID) % GRID, cz = bz + ((j - bz) % GRID + GRID) % GRID, slot = j * GRID + i; // the cell of the window in texel (i, j)
      if (this.owner[slot * 2] !== cx || this.owner[slot * 2 + 1] !== cz) { changed = this.fillCell(cx, cz) || changed; }
    }
    if (w) for (let n = 0; n < REFRESH; n++) { // the weather's cover moves slowly: refresh a few texels each frame
      const slot = this.cursor; this.cursor = (this.cursor + 1) % (GRID * GRID);
      changed = this.fillCell(this.owner[slot * 2], this.owner[slot * 2 + 1]) || changed;
    }
    if (changed) this.texture.needsUpdate = true;
    this.uniforms.uBase.value.set(bx, bz);
    const origin = this.uniforms.uOrigin.value;
    this.uniforms.uBaseFrame.value.set(bx * CELL - origin.x, bz * CELL - origin.z); // float64 here, small numbers for the GPU
    if (changed || bx !== this.base[0] || bz !== this.base[1]) { this.packFaces(bx, bz, (eye[0] - this.drift.x) / CELL, (eye[2] - this.drift.y) / CELL); this.base = [bx, bz]; }
    this.uniforms.uFlash.value = w?.flash ?? 0;
    if (w) this.uniforms.uFlashDir.value.set(w.flashDir[0], w.flashDir[1], w.flashDir[2]);
    // inside a cloud: the volume's fog is its own density at the eye (the same field it draws); the blocky layer's is the depth to the nearest open face
    const inside = this.volumetric && this.volume ? this.volume.update(eye, changed) : Math.min(1, cloudDepth([eye[0] - this.drift.x, eye[1], eye[2] - this.drift.y], CLOUD_BASE_Y, (cx, cz) => this.levelOf(cx, cz)) / FOG_RAMP);
    this.fog.value = inside * share;
    const here = w ? cloudDarkness(w.map.sampleAt(eye[0], eye[2]), w.stormDark) : 0;
    this.fogColour.value.set(...cloudFogColour(s, here));
  }

  /**
   * Command. Chooses how the clouds are drawn: the blocky faces (default) or the soft raymarched volume (volume.js, the "Volumetric clouds" graphics option).
   * The volume is made the first time it is wanted, so its shader is only compiled for the players who switch it on. Both read the same cells.
   *
   * @param {boolean} on
   */
  setVolumetric(on) {
    this.volumetric = !!on;
    if (this.volume) this.volume.dirty = true; // the cells changed while it was off
    if (this.volumetric) this.volume ??= new VolumeClouds(this.scene, this);
  }

  /** Command. Removes the layer and frees its buffers. */
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); this.texture.dispose(); this.volume?.dispose(); }
}
