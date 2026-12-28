/**
 * Kernel bodies as three.js objects: one indexed mesh per body whose geometry groups are re-assigned to show hover
 * and selection per face (no geometry copies), crisp screen-space feature edges, and the lookups that turn a ray hit
 * or a pointer position into a face id or an edge id.
 *
 * Kernel mesh units (replicad's): faceGroups start/count count INDEX entries of `triangles` (3 per triangle);
 * edgeGroups start/count count POINTS of `lines` (2 points = 1 segment, 3 floats per point).
 */
import * as THREE from "three";
import {LineSegments2} from "three/examples/jsm/lines/LineSegments2.js";
import {LineSegmentsGeometry} from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import {LineMaterial} from "three/examples/jsm/lines/LineMaterial.js";
import {computeBoundsTree, disposeBoundsTree, acceleratedRaycast} from "three-mesh-bvh";

export const EDGE_PX = 1.25;  // feature edge width: crisp but quiet
export const HOVER_EDGE_PX = 3;  // pre-highlighted edge: clearly thicker than its neighbours
export const SELECTED_EDGE_PX = 3.5;  // selected edges read even on dark bodies
const XRAY_OPACITY = 0.18;  // xray bodies: enough to see the volume, clear enough to see every edge behind
const XRAY_EDGE_OPACITY = 0.55;  // xray edges, all drawn through the bodies

/** Material slots of a body mesh; a face group's materialIndex is one of these. */
export const SLOT = {base: 0, hover: 1, selected: 2, bodySelected: 3};
const HOVER_MIX = 0.35;  // a hovered face: this much of the hover colour over the body colour
const BODY_SELECTED_MIX = 0.3;  // a selected body tints all its faces this much toward the accent

/**
 * Command. Builds the three.js objects of one kernel body (computes its raycast BVH).
 *
 * @param {Object} body - kernel body: {id, mesh: {vertices: Float32Array [N*3], normals: Float32Array [N*3],
 *   triangles: Uint32Array [T*3], faceGroups}, edges: {lines: Float32Array [S*6], edgeGroups}, faces, edgeInfo}
 * @returns {Object} {id, body, group, mesh, edges, faceById, edgeById, faceStarts}
 */
export function buildBody(body) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(body.mesh.vertices), 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(Float32Array.from(body.mesh.normals), 3));
  geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(body.mesh.triangles), 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  computeBoundsTree.call(geometry);
  const materials = Object.keys(SLOT).map(() => new THREE.MeshStandardMaterial({
    metalness: 0.08, roughness: 0.48, side: THREE.DoubleSide,
    // pushes faces a little back so the edges drawn on them always win the depth test
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  }));
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.raycast = acceleratedRaycast;
  mesh.userData.bodyId = body.id;
  const faceGroups = [...body.mesh.faceGroups].sort((a, b) => a.start - b.start);
  const edgeGroups = body.edges?.edgeGroups ?? [];
  const lines = Float32Array.from(body.edges?.lines ?? []);
  const edges = new LineSegments2(new LineSegmentsGeometry().setPositions(lines),
    new LineMaterial({linewidth: EDGE_PX, transparent: true, worldUnits: false, toneMapped: false}));
  edges.renderOrder = 1;
  const group = new THREE.Group();
  group.add(mesh, edges);
  return {
    id: body.id, body, group, mesh, edges, materials, lines, faceGroups, edgeGroups,
    faceStarts: faceGroups.map(g => g.start),
    faceById: new Map((body.faces ?? []).map(f => [f.id, f])),
    edgeById: new Map((body.edgeInfo ?? []).map(e => [e.id, e])),
    highlight: null,  // LineSegments2 of highlighted edges, rebuilt when they change
  };
}

/**
 * Command. Frees the GPU and BVH memory of a built body.
 *
 * @param {Object} built - from buildBody
 */
export function disposeBody(built) {
  disposeBoundsTree.call(built.mesh.geometry);
  built.mesh.geometry.dispose();
  built.materials.forEach(m => m.dispose());
  built.edges.geometry.dispose();
  built.edges.material.dispose();
  disposeHighlight(built);
}

/**
 * Command. Frees a body's highlighted-edge lines.
 *
 * @param {Object} built
 */
function disposeHighlight(built) {
  if (!built.highlight) return;
  built.group.remove(built.highlight);
  built.highlight.geometry.dispose();
  built.highlight.material.dispose();
  built.highlight = null;
}

/**
 * Pure function. The face id of a triangle, from face groups sorted by start (binary search).
 *
 * @param {{start: number, count: number, faceId: number}[]} faceGroups - sorted by start, index units
 * @param {number[]} faceStarts - faceGroups' starts
 * @param {number} triangle - triangle index
 * @returns {number|null}
 *
 * @example faceIdOfTriangle([{start: 0, count: 6, faceId: 0}, {start: 6, count: 6, faceId: 1}], [0, 6], 2) // 1
 */
export function faceIdOfTriangle(faceGroups, faceStarts, triangle) {
  const index = triangle * 3;
  let lo = 0, hi = faceStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (faceStarts[mid] <= index) lo = mid; else hi = mid - 1;
  }
  const g = faceGroups[lo];
  return g && index >= g.start && index < g.start + g.count ? g.faceId : null;
}

/**
 * Pure function. Geometry groups for a highlight: each face group gets a material slot, and neighbouring groups with
 * the same slot merge (fewer draw calls).
 *
 * @param {{start: number, count: number, faceId: number}[]} faceGroups - sorted by start
 * @param {(faceId: number) => number} slotOf - SLOT value per face
 * @returns {{start: number, count: number, materialIndex: number}[]}
 *
 * @example highlightGroups([{start: 0, count: 6, faceId: 0}, {start: 6, count: 6, faceId: 1}, {start: 12, count: 3, faceId: 2}], id => id === 2 ? 2 : 0)
 *   // [{start: 0, count: 12, materialIndex: 0}, {start: 12, count: 3, materialIndex: 2}]
 */
export function highlightGroups(faceGroups, slotOf) {
  const out = [];
  for (const g of faceGroups) {
    const slot = slotOf(g.faceId);
    const last = out[out.length - 1];
    if (last && last.materialIndex === slot && last.start + last.count === g.start) last.count += g.count;
    else out.push({start: g.start, count: g.count, materialIndex: slot});
  }
  return out;
}

/**
 * Pure function. The line positions of some edges, as segment pairs.
 *
 * @param {Float32Array} lines - [P*3] xyz, point pairs
 * @param {{start: number, count: number, edgeId: number}[]} edgeGroups - point units
 * @param {Set<number>} ids
 * @returns {Float32Array} [K*3] xyz point pairs
 *
 * @example edgeLines(new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,2,0]), [{start: 0, count: 2, edgeId: 7}, {start: 2, count: 2, edgeId: 8}], new Set([8]))
 *   // Float32Array [0,1,0, 0,2,0]
 */
export function edgeLines(lines, edgeGroups, ids) {
  const parts = edgeGroups.filter(g => ids.has(g.edgeId)).map(g => lines.subarray(g.start * 3, (g.start + g.count) * 3));
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) { out.set(p, offset); offset += p.length; }
  return out;
}

/**
 * Command. Applies colours, display mode and highlight to a built body (mutates its materials, groups and edges).
 *
 * @param {Object} built - from buildBody
 * @param {Object} o
 * @param {Object} o.palette - readPalette result
 * @param {{color?: string, hidden?: boolean, opacity?: number}} o.style - bodyStyle entry
 * @param {string} o.displayMode - "shaded-edges" | "shaded" | "wireframe" | "xray"
 * @param {Set<number>} o.selectedFaces
 * @param {Set<number>} o.selectedEdges
 * @param {boolean} o.bodySelected
 * @param {number|null} o.hoverFace
 * @param {number|null} o.hoverEdge
 * @param {THREE.Plane[]} o.clipping - section planes (empty = none)
 */
export function styleBody(built, {palette, style, displayMode, selectedFaces, selectedEdges, bodySelected, hoverFace, hoverEdge, clipping}) {
  const custom = style.color ?? built.body.color;
  const color = custom ? new THREE.Color(custom) : palette.body.color.clone();
  const opacity = style.opacity ?? 1;
  const xray = displayMode === "xray";
  const colors = {
    [SLOT.base]: color,
    [SLOT.hover]: color.clone().lerp(palette.hover.color, HOVER_MIX),
    [SLOT.selected]: palette.accent.color,
    [SLOT.bodySelected]: color.clone().lerp(palette.accent.color, BODY_SELECTED_MIX),
  };
  built.materials.forEach((m, slot) => {
    m.color.copy(colors[slot]);
    m.visible = displayMode !== "wireframe";
    m.transparent = xray || opacity < 1;
    m.opacity = xray ? XRAY_OPACITY * opacity : opacity;
    m.depthWrite = !xray;
    m.clippingPlanes = clipping;
    const programKey = `${m.transparent}:${m.depthWrite}:${clipping.length}`;  // what changes the compiled shader or its state
    if (m.userData.programKey !== programKey) { m.userData.programKey = programKey; m.needsUpdate = true; }
  });
  built.group.visible = !style.hidden;
  const geometry = built.mesh.geometry;
  geometry.clearGroups();
  const slotOf = id => selectedFaces.has(id) ? SLOT.selected : id === hoverFace ? SLOT.hover : bodySelected ? SLOT.bodySelected : SLOT.base;
  for (const g of highlightGroups(built.faceGroups, slotOf)) geometry.addGroup(g.start, g.count, g.materialIndex);

  const edgeMat = built.edges.material;
  built.edges.visible = displayMode !== "shaded";
  edgeMat.color.copy(displayMode === "wireframe" || xray ? palette.text.color : palette.edge.color);
  edgeMat.opacity = xray ? XRAY_EDGE_OPACITY : 1;
  edgeMat.depthTest = !xray && displayMode !== "wireframe";
  edgeMat.linewidth = EDGE_PX;
  edgeMat.clippingPlanes = clipping;

  disposeHighlight(built);
  const ids = new Set(selectedEdges);
  if (hoverEdge != null) ids.add(hoverEdge);
  if (!ids.size) return;
  const selectedPart = edgeLines(built.lines, built.edgeGroups, selectedEdges);
  const hoverPart = hoverEdge != null && !selectedEdges.has(hoverEdge)
    ? edgeLines(built.lines, built.edgeGroups, new Set([hoverEdge])) : new Float32Array(0);
  const positions = new Float32Array(selectedPart.length + hoverPart.length);
  positions.set(selectedPart, 0);
  positions.set(hoverPart, selectedPart.length);
  const pointColors = new Float32Array(positions.length);
  const hoverColor = palette.accent.color.clone().lerp(palette.hover.color, HOVER_MIX);
  for (let i = 0; i < positions.length / 3; i++) {
    const c = i * 3 < selectedPart.length ? palette.accent.color : hoverColor;
    pointColors.set([c.r, c.g, c.b], i * 3);
  }
  const lineGeometry = new LineSegmentsGeometry().setPositions(positions);
  lineGeometry.setColors(pointColors);
  built.highlight = new LineSegments2(lineGeometry, new LineMaterial({
    linewidth: selectedPart.length ? SELECTED_EDGE_PX : HOVER_EDGE_PX, vertexColors: true, worldUnits: false, toneMapped: false,
    depthTest: !xray && displayMode !== "wireframe", clippingPlanes: clipping,
  }));
  built.highlight.renderOrder = 2;
  built.group.add(built.highlight);
}

/**
 * Pure function. Closest point on segment ab to point p, in 2D, with its parameter and squared distance.
 *
 * @param {number} px @param {number} py @param {number} ax @param {number} ay @param {number} bx @param {number} by
 * @returns {{t: number, d2: number}}
 *
 * @example closestOnSegment2(5, 3, 0, 0, 10, 0) // {t: 0.5, d2: 9}
 */
export function closestOnSegment2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  const ex = ax + t * dx - px, ey = ay + t * dy - py;
  return {t, d2: ex * ex + ey * ey};
}

/**
 * Pure function. Edge candidates near a screen point, nearest first: projects every edge segment of a body.
 *
 * @param {Object} built - from buildBody
 * @param {THREE.Matrix4} viewProjection - camera.projectionMatrix × camera.matrixWorldInverse
 * @param {number} width - viewport CSS px
 * @param {number} height
 * @param {number} x - pointer CSS px from the viewport's left
 * @param {number} y
 * @param {number} radius - CSS px
 * @returns {{edgeId: number, point: THREE.Vector3, distance: number}[]} best point per edge
 *
 * @example edgeCandidates(box, vp, 800, 600, 400, 300, 6) // [{edgeId: 3, point: Vector3, distance: 1.2}]
 */
export function edgeCandidates(built, viewProjection, width, height, x, y, radius) {
  const best = new Map();
  const a = new THREE.Vector4(), b = new THREE.Vector4();
  const toScreen = (v) => [(v.x / v.w + 1) * width / 2, (1 - v.y / v.w) * height / 2];
  const L = built.lines;
  for (const g of built.edgeGroups) {
    for (let p = g.start; p < g.start + g.count; p += 2) {
      a.set(L[p * 3], L[p * 3 + 1], L[p * 3 + 2], 1).applyMatrix4(viewProjection);
      b.set(L[p * 3 + 3], L[p * 3 + 4], L[p * 3 + 5], 1).applyMatrix4(viewProjection);
      if (a.w <= 0 || b.w <= 0) continue;  // behind the camera
      const [ax, ay] = toScreen(a), [bx, by] = toScreen(b);
      const {t, d2} = closestOnSegment2(x, y, ax, ay, bx, by);
      if (d2 > radius * radius || d2 >= (best.get(g.edgeId)?.distance ?? Infinity) ** 2) continue;
      const point = new THREE.Vector3(L[p * 3], L[p * 3 + 1], L[p * 3 + 2])
        .lerp(new THREE.Vector3(L[p * 3 + 3], L[p * 3 + 4], L[p * 3 + 5]), t);  // screen t ≈ world t for short segments
      best.set(g.edgeId, {edgeId: g.edgeId, point, distance: Math.sqrt(d2)});
    }
  }
  return [...best.values()].sort((p, q) => p.distance - q.distance);
}
