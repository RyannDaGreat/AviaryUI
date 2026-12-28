/**
 * Toolpath renderer: every extrusion segment of the parsed G-code is one instance of a unit box, stretched and oriented
 * by the vertex shader (start, end, width, height). One draw call for millions of segments. Travel moves are one LineSegments.
 * The playhead is a segment index: the first `n` instances are drawn (instances are in print order).
 */
import {BoxGeometry, BufferAttribute, BufferGeometry, Color, InstancedBufferAttribute, InstancedBufferGeometry, LineBasicMaterial, LineSegments, Mesh, ShaderMaterial, Vector3} from "three";
import {FEATURES} from "../engine/settings.js";

/** One colour per feature (index = feature id). Data colours: they must stay distinct from each other, not follow the theme. */
export const FEATURE_COLORS = ["#7a869a", "#ff6b57", "#ffb347", "#ffe45e", "#7bd88f", "#4cc9f0", "#7a7cff", "#c77dff", "#ff8fb1", "#a0a8b8"];
export const COLOR_MODES = [
  {id: "feature", label: "Feature", unit: ""},
  {id: "speed", label: "Speed", unit: "mm/s"},
  {id: "width", label: "Line width", unit: "mm"},
  {id: "flow", label: "Flow", unit: "mm3/s"},
  {id: "layer", label: "Layer", unit: ""},
];

const TRAVEL = 0;
const END_EXTENSION = 0.8;  // each box is this many line widths longer than its segment, so corners close without gaps
const TRAVEL_OPACITY = 0.55;
const HIGHLIGHT_OTHER_LAYERS = 0.82;  // layers below the top one are drawn this much darker, so the layer being built stands out

const VERTEX = /* glsl */`
attribute vec3 aStart; attribute vec3 aEnd; attribute vec4 aInfo; attribute vec2 aMeta;
uniform vec3 uFeature[${FEATURES.length}]; uniform float uVisible[${FEATURES.length}];
uniform int uMode; uniform vec2 uRange; uniform float uLayerMin; uniform float uTopLayer; uniform float uDim;
varying vec3 vColor;
vec3 turbo(float t) {  // polynomial approximation of the turbo colour map
  t = clamp(t, 0.0, 1.0);
  vec4 v4 = vec4(1.0, t, t * t, t * t * t); vec2 v2 = v4.zw * v4.z;
  return clamp(vec3(dot(v4, vec4(0.13572138, 4.61539260, -42.66032258, 132.13108234)) + dot(v2, vec2(-152.94239396, 59.28637943)),
    dot(v4, vec4(0.09140261, 2.19418839, 4.84296658, -14.18503333)) + dot(v2, vec2(4.27729857, 2.82956604)),
    dot(v4, vec4(0.10667330, 12.64194608, -60.58204836, 110.36276771)) + dot(v2, vec2(-89.90310912, 27.34824973))), 0.0, 1.0);
}
void main() {
  int feature = int(aInfo.x + 0.5);
  float layer = aMeta.x;
  if (uVisible[feature] < 0.5 || layer < uLayerMin) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vColor = vec3(0.0); return; }
  vec3 d = aEnd - aStart; float len = length(d);
  vec3 u = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  vec3 s = abs(u.z) > 0.99 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 0.0, 1.0), u));
  vec3 v = cross(u, s);
  float w = aInfo.z, h = aInfo.w;
  vec3 centre = (aStart + aEnd) * 0.5 - vec3(0.0, 0.0, h * 0.5);
  vec3 p = centre + u * (position.x * (len + w * ${END_EXTENSION.toFixed(2)})) + s * (position.y * w) + v * (position.z * h);
  vec3 n = normalize(u * normal.x + s * normal.y + v * normal.z);
  vec3 base;
  if (uMode == 0) base = uFeature[feature];
  else {
    float value = uMode == 1 ? aInfo.y : uMode == 2 ? w : uMode == 3 ? aInfo.y * w * h : layer;
    base = turbo((value - uRange.x) / max(uRange.y - uRange.x, 1e-6));
  }
  float light = 0.42 + 0.58 * max(dot(n, normalize(vec3(0.35, -0.55, 0.85))), 0.0) + 0.12 * n.z;
  float dim = layer < uTopLayer ? uDim : 1.0;
  vColor = base * light * dim;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAGMENT = /* glsl */`varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 1.0); }`;

/** Pure function. [min, max] of values over the given indices (all of them when `indices` is null). @example range(Float32Array.of(1, 9, 5), null) // [1, 9] */
function range(values, indices) {
  let lo = Infinity, hi = -Infinity;
  const count = indices ? indices.length : values.length;
  for (let k = 0; k < count; k++) { const v = values[indices ? indices[k] : k]; if (v < lo) lo = v; if (v > hi) hi = v; }
  return lo === Infinity ? [0, 1] : [lo, hi];
}

/** Pure function. Index of the first element of sorted `values` that is >= x (binary search). @example lowerBound(Uint32Array.of(1, 3, 5), 4) // 2 */
export function lowerBound(values, x) {
  let lo = 0, hi = values.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (values[mid] < x) lo = mid + 1; else hi = mid; }
  return lo;
}

export class Toolpath {
  /**
   * Command. Builds GPU buffers from the parse result (see gcode/parse.js).
   * @param {object} parsed typed arrays: pos (6 per segment), feature, speed, width, height, layer, n, layerFirstSeg
   */
  constructor(parsed) {
    this.parsed = parsed;
    const {n, pos, feature, speed, width, height, layer} = parsed;
    let extrudedCount = 0;
    for (let i = 0; i < n; i++) if (feature[i] !== TRAVEL) extrudedCount++;
    const extruded = new Uint32Array(extrudedCount), travel = new Uint32Array(n - extrudedCount);
    for (let i = 0, e = 0, t = 0; i < n; i++) { if (feature[i] === TRAVEL) travel[t++] = i; else extruded[e++] = i; }
    this.instanceSegment = extruded;  // segment index of each instance (sorted)
    const count = extrudedCount;
    const start = new Float32Array(count * 3), end = new Float32Array(count * 3), info = new Float32Array(count * 4), meta = new Float32Array(count * 2);
    for (let k = 0; k < count; k++) {  // plain loops: millions of segments must not allocate per segment
      const seg = extruded[k], o = seg * 6;
      start[k * 3] = pos[o]; start[k * 3 + 1] = pos[o + 1]; start[k * 3 + 2] = pos[o + 2];
      end[k * 3] = pos[o + 3]; end[k * 3 + 1] = pos[o + 4]; end[k * 3 + 2] = pos[o + 5];
      info[k * 4] = feature[seg]; info[k * 4 + 1] = speed[seg]; info[k * 4 + 2] = width[seg]; info[k * 4 + 3] = height[seg];
      meta[k * 2] = layer[seg]; meta[k * 2 + 1] = seg;
    }
    const box = new BoxGeometry(1, 1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = box.index;
    geometry.setAttribute("position", box.getAttribute("position"));
    geometry.setAttribute("normal", box.getAttribute("normal"));
    geometry.setAttribute("aStart", new InstancedBufferAttribute(start, 3));
    geometry.setAttribute("aEnd", new InstancedBufferAttribute(end, 3));
    geometry.setAttribute("aInfo", new InstancedBufferAttribute(info, 4));
    geometry.setAttribute("aMeta", new InstancedBufferAttribute(meta, 2));
    geometry.instanceCount = count;
    this.material = new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: {
        uFeature: {value: FEATURE_COLORS.map(hex => new Color(hex))}, uVisible: {value: FEATURE_COLORS.map(() => 1)},
        uMode: {value: 0}, uRange: {value: [0, 1]}, uLayerMin: {value: 0}, uTopLayer: {value: 0}, uDim: {value: 1},
      },
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;  // the vertex shader moves the boxes; the unit box's bounds are meaningless
    const travelPositions = new Float32Array(travel.length * 6);
    for (let k = 0; k < travel.length; k++) for (let a = 0; a < 6; a++) travelPositions[k * 6 + a] = pos[travel[k] * 6 + a];
    const travelGeometry = new BufferGeometry();
    travelGeometry.setAttribute("position", new BufferAttribute(travelPositions, 3));
    this.travelSegment = travel;
    this.travel = new LineSegments(travelGeometry, new LineBasicMaterial({color: FEATURE_COLORS[TRAVEL], transparent: true, opacity: TRAVEL_OPACITY}));
    this.travel.frustumCulled = false;
    this.ranges = {
      speed: range(speed, extruded), width: range(width, extruded), layer: [0, Math.max(1, parsed.layerCount - 1)],
      flow: range(Float32Array.from(extruded, seg => speed[seg] * width[seg] * height[seg]), null),
    };
  }

  /**
   * Command. Applies the preview state.
   * @param {{head: number, colorBy: string, showTravel: boolean, singleLayer: boolean, hidden: number[]}} state head = segment index (float)
   * @returns {{layer: number}} the layer the playhead is in
   */
  update(state) {
    const {parsed} = this, seg = Math.min(parsed.n, Math.max(0, Math.floor(state.head)));
    const layer = seg >= parsed.n ? parsed.layerCount - 1 : parsed.layer[seg];
    this.mesh.geometry.instanceCount = lowerBound(this.instanceSegment, seg + 1);
    const travelCount = lowerBound(this.travelSegment, seg + 1);
    this.travel.geometry.setDrawRange(0, travelCount * 2);
    this.travel.visible = state.showTravel;
    const uniforms = this.material.uniforms, mode = COLOR_MODES.findIndex(m => m.id === state.colorBy);
    uniforms.uMode.value = Math.max(0, mode);
    uniforms.uRange.value = this.ranges[state.colorBy] ?? [0, 1];
    uniforms.uLayerMin.value = state.singleLayer ? layer : 0;
    uniforms.uTopLayer.value = layer;
    uniforms.uDim.value = HIGHLIGHT_OTHER_LAYERS;
    uniforms.uVisible.value = FEATURE_COLORS.map((_, id) => state.hidden.includes(id) ? 0 : 1);
    return {layer};
  }

  /** Query. Nozzle position at a fractional segment index (interpolated along that segment), as a Vector3 in bed mm. */
  headPosition(head) {
    const {pos, n} = this.parsed, seg = Math.min(n - 1, Math.max(0, Math.floor(head))), t = Math.min(1, Math.max(0, head - seg));
    const o = seg * 6;
    return new Vector3(pos[o] + (pos[o + 3] - pos[o]) * t, pos[o + 1] + (pos[o + 4] - pos[o + 1]) * t, pos[o + 2] + (pos[o + 5] - pos[o + 2]) * t);
  }

  /** Command. Frees GPU memory. */
  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.travel.geometry.dispose();
    this.travel.material.dispose();
  }
}
