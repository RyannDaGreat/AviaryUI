/**
 * Section view: one clipping plane on an axis, with filled caps where it cuts each solid. Caps use the stencil
 * buffer: per body, its back faces increment and its front faces decrement the stencil (both clipped), so the cut
 * region of a closed solid is left non-zero; a quad on the plane then paints there (hatched in the body colour) and
 * resets the stencil to zero as it goes, ready for the next body.
 */
import * as THREE from "three";
import {LineSegments2} from "three/examples/jsm/lines/LineSegments2.js";
import {LineSegmentsGeometry} from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import {LineMaterial} from "three/examples/jsm/lines/LineMaterial.js";

const STENCIL_ORDER = 10;  // render order of the first body's stencil pass: after every opaque body (order 0)
const HATCH_SPACING_PX = 7;  // distance between hatch lines on a cap, CSS px
const HATCH_WIDTH_PX = 1.2;  // hatch line width, CSS px
const CAP_TINT = 0.55;  // cap fill = this much of the cap colour over the body colour; hatch lines in the full body colour
const OUTLINE_PX = 1.5;  // section plane outline width
const OUTLINE_MARGIN = 0.06;  // the outline sits this fraction of the model size outside the model's bounds

/** Unit vector per section axis. */
export const AXES = {X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1]};

/**
 * Pure function. The clipping plane of a section. three.js keeps the side where normal·p + constant ≥ 0; by default
 * the section keeps the material below the offset (p·axis ≤ offset), flip keeps the material above it.
 *
 * @param {{axis: "X"|"Y"|"Z", offset: number, flip?: boolean}} section
 * @returns {THREE.Plane}
 *
 * @example sectionPlane({axis: "Z", offset: 5}) // normal (0, 0, -1), constant 5: keeps z ≤ 5
 */
export function sectionPlane(section) {
  const axis = new THREE.Vector3(...AXES[section.axis]);
  const sign = section.flip ? 1 : -1;
  return new THREE.Plane(axis.multiplyScalar(sign), -sign * section.offset);
}

const capVertex = /* glsl */ `
  #include <common>
  void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const capFragment = /* glsl */ `
  uniform vec3 uFill; uniform vec3 uHatch; uniform float uPixelRatio;
  void main() {
    float spacing = ${HATCH_SPACING_PX.toFixed(1)} * 1.41421 * uPixelRatio;  // along x + y, so lines are SPACING apart
    float t = fract((gl_FragCoord.x + gl_FragCoord.y) / spacing);
    float dist = min(t, 1.0 - t) * spacing * 0.70711;  // perpendicular device px to the nearest 45° line
    float halfWidth = ${(HATCH_WIDTH_PX / 2).toFixed(2)} * uPixelRatio;
    float line = 1.0 - smoothstep(halfWidth - 0.5, halfWidth + 0.5, dist);
    gl_FragColor = vec4(mix(uFill, uHatch, line), 1.0);
    #include <colorspace_fragment>
  }`;

/**
 * Command. Makes the stencil passes and the cap of one body (add `group` to the body's group).
 *
 * @param {THREE.BufferGeometry} geometry - the body's closed mesh (shared, not copied)
 * @param {number} index - body order, so each body's passes run after the previous body's cap
 * @returns {{group: THREE.Group, cap: THREE.Mesh, passes: THREE.Mesh[]}}
 */
export function createCap(geometry, index) {
  const pass = (side, op) => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true,
    stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: op, stencilFail: op, stencilZFail: op,
  }));
  const passes = [pass(THREE.BackSide, THREE.IncrementWrapStencilOp), pass(THREE.FrontSide, THREE.DecrementWrapStencilOp)];
  passes.forEach(p => { p.renderOrder = STENCIL_ORDER + 2 * index; });
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    vertexShader: capVertex, fragmentShader: capFragment, side: THREE.DoubleSide, toneMapped: false,
    uniforms: {uFill: {value: new THREE.Color()}, uHatch: {value: new THREE.Color()}, uPixelRatio: {value: 1}},
    stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
  }));
  cap.renderOrder = STENCIL_ORDER + 2 * index + 1;
  cap.raycast = () => {};  // caps are not pickable geometry
  passes.forEach(p => { p.raycast = () => {}; });
  const group = new THREE.Group();
  group.add(...passes, cap);
  return {group, cap, passes};
}

/**
 * Command. Positions, colours and enables one body's cap (mutates it).
 *
 * @param {Object} capObj - from createCap
 * @param {Object} o
 * @param {THREE.Plane|null} o.plane - null hides the cap
 * @param {THREE.Box3} o.box - bounds of all bodies
 * @param {THREE.Color} o.bodyColor
 * @param {Object} o.palette
 * @param {number} o.pixelRatio
 */
export function updateCap(capObj, {plane, box, bodyColor, palette, pixelRatio}) {
  capObj.group.visible = !!plane;
  if (!plane) return;
  capObj.passes.forEach(p => {
    p.material.clippingPlanes = [plane];
    p.material.needsUpdate = true;
  });
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length() * 2 + 1;  // larger than any cut of the model
  plane.projectPoint(center, capObj.cap.position);
  capObj.cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), plane.normal);
  capObj.cap.scale.set(size, size, 1);
  const u = capObj.cap.material.uniforms;
  u.uHatch.value.copy(bodyColor);
  u.uFill.value.copy(bodyColor).lerp(palette.cap.color, CAP_TINT);
  u.uPixelRatio.value = pixelRatio;
}

/**
 * Pure function. The rectangle where a section plane crosses a box, grown by a margin, as segment pairs.
 *
 * @param {{axis: "X"|"Y"|"Z", offset: number}} section
 * @param {THREE.Box3} box
 * @returns {Float32Array} [4*6] xyz point pairs
 *
 * @example sectionOutline({axis: "Z", offset: 5}, new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 10, 10)))
 *   // 4 segments at z = 5 around x, y in [-1.04, 11.04]
 */
export function sectionOutline(section, box) {
  const k = "XYZ".indexOf(section.axis);
  const [u, v] = [0, 1, 2].filter(i => i !== k);
  const margin = box.getSize(new THREE.Vector3()).length() * OUTLINE_MARGIN;
  const min = box.min.toArray(), max = box.max.toArray();
  const corner = (a, b) => { const p = [0, 0, 0]; p[k] = section.offset; p[u] = a; p[v] = b; return p; };
  const [u0, u1, v0, v1] = [min[u] - margin, max[u] + margin, min[v] - margin, max[v] + margin];
  const c = [corner(u0, v0), corner(u1, v0), corner(u1, v1), corner(u0, v1)];
  return new Float32Array([0, 1, 2, 3].flatMap(i => [...c[i], ...c[(i + 1) % 4]]));
}

/**
 * Command. Makes the section plane outline object (positions set by updateOutline).
 *
 * @returns {LineSegments2}
 */
export function createOutline() {
  const outline = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({linewidth: OUTLINE_PX, worldUnits: false,
    transparent: true, toneMapped: false}));
  outline.renderOrder = 3;
  outline.raycast = () => {};
  return outline;
}

/**
 * Command. Updates the outline for a section (replaces its geometry).
 *
 * @param {LineSegments2} outline
 * @param {Object|null} section - null or disabled hides it
 * @param {THREE.Box3} box
 * @param {THREE.Color} color
 */
export function updateOutline(outline, section, box, color) {
  outline.visible = !!section?.enabled && !box.isEmpty();
  if (!outline.visible) return;
  outline.geometry.dispose();
  outline.geometry = new LineSegmentsGeometry().setPositions(sectionOutline(section, box));
  outline.material.color.copy(color);
}
