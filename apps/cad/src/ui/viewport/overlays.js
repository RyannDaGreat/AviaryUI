/**
 * Sketches drawn in 3D (screen-space lines, dashed construction, square points) and the translucent plane quads used
 * to choose a sketch plane. A sketch is drawn twice: fully where it is visible, faintly where a body hides it, so a
 * sketch inside or behind a part is never lost.
 */
import * as THREE from "three";
import {Line2} from "three/examples/jsm/lines/Line2.js";
import {LineGeometry} from "three/examples/jsm/lines/LineGeometry.js";
import {LineSegments2} from "three/examples/jsm/lines/LineSegments2.js";
import {LineSegmentsGeometry} from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import {LineMaterial} from "three/examples/jsm/lines/LineMaterial.js";

const SKETCH_PX = 1.75;  // sketch curve width
const SELECTED_SKETCH_PX = 2.75;  // selected sketch curves stand out
const POINT_PX = 5;  // sketch point square size
const HIDDEN_OPACITY = 0.22;  // the part of a sketch hidden by a body
const DIM_OPACITY = 0.4;  // a dimmed polyline (dim: true)
const DASH_PX = 6;  // construction dash length, CSS px (dash sizes are rescaled every frame from world units)
const GAP_PX = 4;  // construction gap length, CSS px
const PLANE_FILL = {rest: 0.07, hovered: 0.16, selected: 0.24};  // plane quad fill opacity by state
const PLANE_OUTLINE_PX = {rest: 1, hovered: 2, selected: 2};  // plane outline width by state

/**
 * Pure function. A sketch point to world coordinates on a frame.
 *
 * @param {{origin: number[], xDir: number[], yDir: number[]}} frame
 * @param {number} x
 * @param {number} y
 * @returns {number[]} [x, y, z]
 *
 * @example frameToWorld({origin: [0, 0, 5], xDir: [1, 0, 0], yDir: [0, 0, 1]}, 2, 3) // [2, 0, 8]
 */
export function frameToWorld(frame, x, y) {
  return [0, 1, 2].map(i => frame.origin[i] + x * frame.xDir[i] + y * frame.yDir[i]);
}

/**
 * Command. Builds one sketch overlay. Returns its group and the dashed materials (their dash size follows the zoom).
 *
 * @param {{id: string, frame: Object, polylines: {points: number[][], construction?: boolean, selected?: boolean, dim?: boolean}[],
 *   points?: number[][], color?: string}} overlay
 * @param {Object} palette
 * @returns {{group: THREE.Group, dashed: LineMaterial[], dispose: () => void}}
 */
export function buildOverlay(overlay, palette) {
  const group = new THREE.Group();
  const dashed = [];
  const disposables = [];
  const base = overlay.color ? new THREE.Color(overlay.color) : palette.sketch.color;
  for (const line of overlay.polylines) {
    if (line.points.length < 2) continue;
    const positions = line.points.flatMap(([x, y]) => frameToWorld(overlay.frame, x, y));
    const geometry = new LineGeometry().setPositions(positions);
    disposables.push(geometry);
    const color = line.selected ? palette.accent.color : line.construction ? palette.muted.color : base;
    for (const hidden of [false, true]) {
      const material = new LineMaterial({
        color, toneMapped: false, linewidth: line.selected ? SELECTED_SKETCH_PX : SKETCH_PX, worldUnits: false, transparent: true,
        opacity: (line.dim ? DIM_OPACITY : 1) * (hidden ? HIDDEN_OPACITY : 1), dashed: !!line.construction,
        depthFunc: hidden ? THREE.GreaterDepth : THREE.LessEqualDepth, depthWrite: false,
        // pulls the sketch toward the camera so a sketch lying on a face wins over that face
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      });
      disposables.push(material);
      const object = new Line2(geometry, material);
      if (line.construction) { object.computeLineDistances(); dashed.push(material); }
      object.renderOrder = hidden ? 4 : 5;
      object.raycast = () => {};
      group.add(object);
    }
  }
  if (overlay.points?.length) {
    const geometry = new THREE.BufferGeometry().setAttribute("position",
      new THREE.Float32BufferAttribute(overlay.points.flatMap(([x, y]) => frameToWorld(overlay.frame, x, y)), 3));
    const material = new THREE.PointsMaterial({color: base, size: POINT_PX, sizeAttenuation: false, depthTest: false,
      transparent: true, toneMapped: false});
    disposables.push(geometry, material);
    const points = new THREE.Points(geometry, material);
    points.renderOrder = 6;
    points.raycast = () => {};
    group.add(points);
  }
  return {group, dashed, dispose: () => disposables.forEach(d => d.dispose())};
}

/**
 * Command. Sets construction dash lengths for the current zoom (mutates materials).
 *
 * @param {LineMaterial[]} materials
 * @param {number} worldPerPixel - at the view target
 */
export function updateDashes(materials, worldPerPixel) {
  for (const m of materials) {
    m.dashSize = DASH_PX * worldPerPixel;
    m.gapSize = GAP_PX * worldPerPixel;
  }
}

/**
 * Pure function. Corners of a square plane quad of a frame, counter-clockwise from (−size/2, −size/2).
 *
 * @param {{origin: number[], xDir: number[], yDir: number[]}} frame
 * @param {number} size
 * @returns {number[][]} 4 × [x, y, z]
 *
 * @example planeCorners({origin: [0, 0, 0], xDir: [1, 0, 0], yDir: [0, 1, 0]}, 2) // [[-1,-1,0], [1,-1,0], [1,1,0], [-1,1,0]]
 */
export function planeCorners(frame, size) {
  const h = size / 2;
  return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => frameToWorld(frame, x, y));
}

/**
 * Command. Builds one selectable plane: a translucent quad (raycastable, userData.planeId) and its outline.
 *
 * @param {{id: string, frame: Object, size: number}} plane
 * @returns {{group: THREE.Group, quad: THREE.Mesh, outline: LineSegments2, dispose: () => void}}
 */
export function buildPlane(plane) {
  const corners = planeCorners(plane.frame, plane.size);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners.flat(), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeBoundingSphere();
  const quad = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({transparent: true, depthWrite: false,
    side: THREE.DoubleSide, toneMapped: false}));
  quad.userData.planeId = plane.id;
  quad.renderOrder = 2;
  const outline = new LineSegments2(new LineSegmentsGeometry().setPositions(
    [0, 1, 2, 3].flatMap(i => [...corners[i], ...corners[(i + 1) % 4]])),
  new LineMaterial({worldUnits: false, transparent: true, toneMapped: false}));
  outline.renderOrder = 3;
  outline.raycast = () => {};
  const group = new THREE.Group();
  group.add(quad, outline);
  const dispose = () => [geometry, quad.material, outline.geometry, outline.material].forEach(d => d.dispose());
  return {group, quad, outline, dispose};
}

/**
 * Command. Colours a plane for its state (mutates its materials).
 *
 * @param {Object} built - from buildPlane
 * @param {"rest"|"hovered"|"selected"} state
 * @param {Object} palette
 */
export function stylePlane(built, state, palette) {
  const lit = state !== "rest";
  built.quad.material.color.copy(lit ? palette.accent.color : palette.muted.color);
  built.quad.material.opacity = PLANE_FILL[state];
  built.outline.material.color.copy(lit ? palette.accent.color : palette.muted.color);
  built.outline.material.linewidth = PLANE_OUTLINE_PX[state];
}
