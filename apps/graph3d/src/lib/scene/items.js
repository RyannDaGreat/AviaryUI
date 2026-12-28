// Render items -> three.js objects. One handle per item:
//   {math, world, update(item), layout(), traceTargets, valueAt(hit), dispose()}
// `math` objects sit in the math group (math coordinates), `world` objects in world space (instanced shapes,
// which a non-uniform scale would distort). build* allocate GPU buffers; update() only touches materials,
// uniforms and per-instance data, so it is cheap.
import * as THREE from "three";
import {contourUniforms, createSurfaceMaterial, createFloorContourMaterial, setSurfaceFeatures} from "./materials.js";
import {fatSegments, disposeTree} from "./lines.js";
import {boundsList, mathToWorld, displayScale, worldHalfExtents, DISPLAY_SIZE} from "./transform.js";
import {contourLevels, finiteRange} from "./colors.js";

/** Look shared by points and arrows: same clearcoat sheen as surfaces, so all items read as one material family. */
const SOLID_LOOK = {roughness: 0.5, metalness: 0, specularIntensity: 0.45, clearcoat: 0.12, clearcoatRoughness: 0.5};
/** Point `style.size` is a diameter in CSS px at the default framing, where the display cube is ~600 px tall. */
const WORLD_PER_PX = DISPLAY_SIZE / 600;
/** Grid lines / wireframe on a surface: the surface colour darkened by this factor. */
const LINE_INK = 0.45;
const GRID_LINE_PX = 1;
const WIRE_OPACITY = 0.35;
/** Arrows: longest arrow is this fraction of a lattice cell (a small gap keeps neighbours apart); shaft and head proportions of a unit arrow. */
const ARROW_FILL = 0.9;
const ARROW_THICK = 0.09; // shaft+head width as a fraction of the cell, fixed so short arrows stay visible
const SHAFT_RADIUS = 0.16; // of the arrow width
const HEAD_RADIUS = 0.5;
const HEAD_LENGTH = 0.32; // of the arrow length
/** Projected floor contours sit this fraction of the z span above the floor, so they win against the floor grid. */
const FLOOR_LIFT = 0.002;
const SPHERE_DETAIL = [24, 16]; // width/height segments: smooth at the sizes points are drawn

/**
 * Command (allocates scene objects). Builds the handle for one render item.
 *
 * @param {object} item - render item (see View.js)
 * @param {object} ctx - shared view context {resolution, bounds, aspect, clipPlanes(), colormapTexture(name), colorize(values, name, range), pixelRatio}
 * @returns {object} handle
 */
export function buildItem(item, ctx) {
  const builders = {mesh: buildMesh, lines: buildLines, points: buildPoints, arrows: buildArrows};
  if (!builders[item.type]) throw new Error(`unknown render item type '${item.type}' (id ${item.id})`);
  const handle = builders[item.type](item, ctx);
  handle.update(item);
  return handle;
}

/**
 * Command (sets clipping planes, colour, opacity on a material).
 *
 * @param {THREE.Material} material
 * @param {object} item
 * @param {object} ctx
 * @param {THREE.Color} [color] - overrides item.color
 */
function styleMaterial(material, item, ctx, color) {
  material.color?.copy(color ?? new THREE.Color(item.color));
  material.opacity = item.opacity ?? 1;
  const transparent = material.opacity < 1;
  if (material.transparent !== transparent) Object.assign(material, {transparent, depthWrite: !transparent, needsUpdate: true});
  material.clippingPlanes = ctx.clipPlanes();
}

/**
 * Pure function. The item's value range: item.valueRange, or the finite min/max of `values` when absent.
 *
 * @example itemRange({valueRange: [0, 2]}, null) // [0, 2]
 */
function itemRange(item, values) {
  return item.valueRange ?? finiteRange(values);
}

/**
 * Command (allocates). Surfaces, implicit surfaces and tubes.
 * item.mesh = {positions [N*3], normals [N*3], indices Uint32Array [T*3], values [N]}.
 */
function buildMesh(item, ctx) {
  const {positions, normals, indices, values} = item.mesh;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("value", new THREE.BufferAttribute(values ?? new Float32Array(positions.length / 3), 1));
  if (indices) geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();

  const uniforms = contourUniforms();
  const surface = new THREE.Mesh(geometry, createSurfaceMaterial(uniforms));
  const floor = new THREE.Mesh(geometry, createFloorContourMaterial(uniforms));
  floor.renderOrder = 1; // after the opaque floor grid
  floor.frustumCulled = false; // its vertices are moved to the floor in the shader, so the bounding sphere is wrong
  const wire = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({wireframe: true, transparent: true, toneMapped: false}));
  const math = new THREE.Group().add(surface, floor, wire);
  let grid = null, gridSource = null, current = item;

  function update(it) {
    current = it;
    const style = it.style ?? {};
    const range = itemRange(it, values);
    const contours = style.contours ?? {};
    styleMaterial(surface.material, it, ctx);
    if (surface.material.flatShading !== (style.shading === "flat"))
      Object.assign(surface.material, {flatShading: style.shading === "flat", needsUpdate: true});
    setSurfaceFeatures(surface.material, {valueColor: it.colorMode === "value", contours: !!contours.on});
    const levels = contourLevels(range, contours.count ?? 10);
    uniforms.uColormap.value = ctx.colormapTexture(it.colormap);
    uniforms.uValueRange.value.set(range[0], range[1]);
    uniforms.uContourStart.value = levels.start;
    uniforms.uContourStep.value = levels.step;
    uniforms.uContourRange.value.set(...levels.range);
    uniforms.uContourWidth.value = ctx.contourWidthPx * ctx.pixelRatio;
    uniforms.uOpacity.value = it.opacity ?? 1;
    const [, , [zlo, zhi]] = boundsList(ctx.bounds);
    uniforms.uFloorZ.value = zlo + FLOOR_LIFT * (zhi - zlo);
    floor.material.clippingPlanes = ctx.clipPlanes();
    floor.visible = !!(contours.on && contours.project);

    const ink = new THREE.Color(it.color).multiplyScalar(LINE_INK);
    styleMaterial(wire.material, it, ctx, ink);
    wire.material.opacity = WIRE_OPACITY * (it.opacity ?? 1);
    wire.visible = !!style.wireframe;
    if (style.gridLines !== gridSource) {
      if (grid) (math.remove(grid), disposeTree(grid));
      gridSource = style.gridLines;
      grid = gridSource ? math.add(fatSegments(gridSource, {width: GRID_LINE_PX, color: ink}, ctx.resolution)).children.at(-1) : null;
    }
    if (grid) {
      grid.material.color.copy(ink);
      grid.material.clippingPlanes = ctx.clipPlanes();
    }
    math.visible = it.visible !== false;
  }

  function valueAt(hit) {
    const {a, b, c} = hit.face;
    const v = geometry.getAttribute("value");
    return v.getX(a) * hit.barycoord.x + v.getX(b) * hit.barycoord.y + v.getX(c) * hit.barycoord.z;
  }

  return {math, world: null, update, layout: () => update(current), traceTargets: [surface], valueAt, positions, indices,
    dispose: () => disposeTree(math)};
}

/**
 * Command (allocates). Fat polylines. item.segments [S*2*3], optional item.values [S*2], style.width px.
 */
function buildLines(item, ctx) {
  const math = new THREE.Group();
  let line = null, colorKey = null;

  function update(it) {
    const style = it.style ?? {};
    const byValue = it.colorMode === "value" && !!it.values;
    const range = byValue ? itemRange(it, it.values) : null;
    const key = byValue ? [it.colormap, ...range].join("|") : "solid";
    if (key !== colorKey) { // vertex colours live in the geometry, so a colour-mode change rebuilds the line (cheap)
      if (line) (math.remove(line), disposeTree(line));
      const colors = byValue ? ctx.colorize(it.values, it.colormap, range) : undefined;
      line = fatSegments(it.segments, {width: style.width ?? 2, color: "#ffffff", colors}, ctx.resolution);
      math.add(line);
      colorKey = key;
    }
    styleMaterial(line.material, it, ctx, byValue ? new THREE.Color(1, 1, 1) : undefined);
    line.material.linewidth = style.width ?? 2;
    math.visible = it.visible !== false;
  }

  return {math, world: null, update, layout: () => {}, traceTargets: [], valueAt: () => null, dispose: () => disposeTree(math)};
}

/**
 * Command (allocates). Lit spheres (InstancedMesh) plus an optional polyline. item.points [M*3], style {size px, connect}.
 */
function buildPoints(item, ctx) {
  const points = item.points;
  const count = points.length / 3;
  const spheres = new THREE.InstancedMesh(new THREE.SphereGeometry(1, ...SPHERE_DETAIL), new THREE.MeshPhysicalMaterial(SOLID_LOOK), count);
  const world = new THREE.Group().add(spheres);
  const math = new THREE.Group();
  const path = count > 1 ? fatSegments(polyline(points), {width: 2, color: item.color}, ctx.resolution) : null;
  if (path) math.add(path);
  let current = item;

  function layout() {
    const r = ((current.style?.size ?? 8) / 2) * WORLD_PER_PX;
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const w = mathToWorld([points[3 * i], points[3 * i + 1], points[3 * i + 2]], ctx.bounds, ctx.aspect);
      spheres.setMatrixAt(i, m.makeScale(r, r, r).setPosition(...w));
    }
    spheres.instanceMatrix.needsUpdate = true;
    spheres.computeBoundingSphere();
  }

  function update(it) {
    current = it;
    styleMaterial(spheres.material, it, ctx);
    if (path) {
      styleMaterial(path.material, it, ctx);
      path.visible = !!it.style?.connect;
    }
    world.visible = math.visible = it.visible !== false;
    layout();
  }

  return {math, world, update, layout, traceTargets: [spheres], valueAt: () => null,
    dispose: () => (disposeTree(world), disposeTree(math))};
}

/**
 * Pure function. Segment list joining consecutive points.
 *
 * @param {Float32Array} points - [M*3]
 * @returns {Float32Array} [(M-1)*2*3]
 *
 * @example polyline(new Float32Array([0,0,0, 1,0,0, 1,1,0])) // Float32Array [0,0,0, 1,0,0, 1,0,0, 1,1,0]
 */
export function polyline(points) {
  const m = points.length / 3;
  const out = new Float32Array(Math.max(0, m - 1) * 6);
  for (let i = 0; i + 1 < m; i++) out.set(points.subarray(3 * i, 3 * i + 6), 6 * i);
  return out;
}

/**
 * Command (allocates). Unit arrow along +Y from y = 0 to y = 1, width 1: cylinder shaft + cone head.
 *
 * @returns {THREE.BufferGeometry}
 */
function arrowGeometry() {
  const shaftLen = 1 - HEAD_LENGTH;
  const shaft = new THREE.CylinderGeometry(SHAFT_RADIUS, SHAFT_RADIUS, shaftLen, 16).translate(0, shaftLen / 2, 0);
  const head = new THREE.ConeGeometry(HEAD_RADIUS, HEAD_LENGTH, 24).translate(0, shaftLen + HEAD_LENGTH / 2, 0);
  const merged = mergeGeometries([shaft, head]);
  shaft.dispose();
  head.dispose();
  return merged;
}

/**
 * Command (allocates). Concatenates non-indexed copies of geometries (position + normal only).
 *
 * @param {THREE.BufferGeometry[]} list
 * @returns {THREE.BufferGeometry}
 */
function mergeGeometries(list) {
  const parts = list.map((g) => g.toNonIndexed());
  const join = (name) => {
    const arrays = parts.map((g) => g.getAttribute(name).array);
    const out = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    arrays.reduce((offset, a) => (out.set(a, offset), offset + a.length), 0);
    return new THREE.BufferAttribute(out, 3);
  };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", join("position"));
  geometry.setAttribute("normal", join("normal"));
  parts.forEach((g) => g.dispose());
  return geometry;
}

/**
 * Command (allocates). Vector-field arrows. item.arrows = {origins [K*3], vectors [K*3], magnitudes [K], maxMagnitude}.
 * Each arrow is centred on its origin (fieldArrows puts origins at lattice cell centres), so the longest
 * (on screen), at ARROW_FILL of one cell, never reaches a neighbour or the box faces.
 */
function buildArrows(item, ctx) {
  const {origins, vectors, magnitudes, maxMagnitude} = item.arrows;
  const count = origins.length / 3;
  const mesh = new THREE.InstancedMesh(arrowGeometry(), new THREE.MeshPhysicalMaterial(SOLID_LOOK), count);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
  const world = new THREE.Group().add(mesh);
  function layout() {
    const [sx, sy, sz] = displayScale(ctx.bounds, ctx.aspect);
    const [hx, hy, hz] = worldHalfExtents(ctx.bounds, ctx.aspect);
    const cell = Math.cbrt((8 * hx * hy * hz) / count); // lattice spacing of `count` arrows filling the box
    const dirs = Array.from({length: count}, (_, i) => new THREE.Vector3(sx * vectors[3 * i], sz * vectors[3 * i + 2], -sy * vectors[3 * i + 1]));
    const longest = Math.max(...dirs.map((d) => d.length()).filter(Number.isFinite), 0);
    const k = longest > 0 ? (ARROW_FILL * cell) / longest : 0;
    const width = ARROW_THICK * cell;
    const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const len = dirs[i].length();
      const ok = Number.isFinite(len) && len > 0;
      if (ok) q.setFromUnitVectors(up, dirs[i].clone().divideScalar(len));
      const pos = new THREE.Vector3(...mathToWorld([origins[3 * i], origins[3 * i + 1], origins[3 * i + 2]], ctx.bounds, ctx.aspect));
      if (ok) pos.addScaledVector(dirs[i], -k / 2); // shift back half its length: centred on the origin
      m.compose(pos, q, ok ? new THREE.Vector3(width, len * k, width) : new THREE.Vector3(0, 0, 0));
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }

  function update(it) {
    const byValue = it.colorMode === "value";
    styleMaterial(mesh.material, it, ctx, byValue ? new THREE.Color(1, 1, 1) : undefined);
    const colors = byValue ? ctx.colorize(magnitudes, it.colormap, it.valueRange ?? [0, maxMagnitude]) : new Float32Array(count * 3).fill(1);
    mesh.instanceColor.array.set(colors);
    mesh.instanceColor.needsUpdate = true;
    world.visible = it.visible !== false;
    layout();
  }

  return {math: null, world, update, layout, traceTargets: [], valueAt: () => null, dispose: () => disposeTree(world)};
}
