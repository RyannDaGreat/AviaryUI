// Box edges, floor grid, back walls, axes with arrowheads, axis names and tick numbers.
// Lines live in the math group (math coordinates); labels and arrowheads live in world space so the
// non-uniform display scale cannot distort them.
import * as THREE from "three";
import {boundsList, mathToWorld, worldToMath, worldHalfExtents, DISPLAY_SIZE} from "./transform.js";
import {niceStep, tickValues, formatTick} from "./ticks.js";
import {boxEdges, planeGrid, axisSegments, axisAnchor, gridCoords, nearSides, withAxis} from "./guideMath.js";
import {fatSegments, hairSegments, disposeTree} from "./lines.js";
import {createLabel, sizeLabel} from "./labels.js";

/** About this many major ticks along an axis that spans the full display cube; shorter axes get proportionally fewer. */
const TICK_TARGET = 6;
/** Minor grid lines per major interval. */
const MINOR_DIV = 5;
/** World direction of math +x, +y, +z (see transform.js). */
const WORLD_AXIS = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
/** World-unit gap between a box edge and its tick labels (the display cube is DISPLAY_SIZE wide). */
const LABEL_GAP = 0.07 * DISPLAY_SIZE;
/** Hide an axis' tick labels when its edge points this close to straight at the camera (they would pile up). */
const EDGE_ON_COS = 0.97;
/** Minimum free space between neighbouring tick labels, CSS px. */
const LABEL_SPACING_PX = 10;
const TICK_FONT_PX = 11;
const AXIS_NAME_FONT_PX = 15;
const BOX_WIDTH_PX = 1.25;
const AXIS_WIDTH_PX = 2;
/** Arrowhead cone size in world units. */
const ARROW_RADIUS = 0.013 * DISPLAY_SIZE;
const ARROW_LENGTH = 0.04 * DISPLAY_SIZE;
/** Opacity of the box edges and axes over the background; the theme `line` colour is used as is for the grid. */
const BOX_OPACITY = 0.38;
const AXIS_OPACITY = 0.8;
/** How far the minor grid and the walls fade from the line colour toward the background (0 = line, 1 = invisible). */
const MINOR_FADE = 0.55;
const WALL_FADE = 0.45;

/**
 * Pure function. Mixes two CSS colours in linear space.
 *
 * @param {string} a
 * @param {string} b
 * @param {number} t - 0 = a, 1 = b
 * @returns {THREE.Color}
 *
 * @example mixColor('#000000', '#ffffff', 0).getHexString() // "000000"
 */
export function mixColor(a, b, t) {
  return new THREE.Color(a).lerp(new THREE.Color(b), t);
}

/**
 * Command (allocates scene objects). The guides of the graph box; call rebuild on bounds/option changes and
 * update before every render (tick labels follow the camera).
 *
 * @param {{value: THREE.Vector2}} resolution - shared fat-line resolution uniform
 * @returns {{mathGroup: THREE.Group, worldGroup: THREE.Group, rebuild: Function, update: Function, dispose: Function}}
 */
export function createGuides(resolution) {
  const mathGroup = new THREE.Group();
  const worldGroup = new THREE.Group();
  let s = null; // state of the last rebuild

  /**
   * Command (replaces every guide object). Rebuilds for new bounds, aspect or options.
   *
   * @param {{bounds: object, aspect: string, options: object, pixelRatio: number}} args
   */
  function rebuild({bounds, aspect, options, pixelRatio}) {
    clear();
    const b = boundsList(bounds);
    const {colors, font} = options;
    const ext = worldHalfExtents(bounds, aspect);
    const worldLen = [2 * ext[0], 2 * ext[2], 2 * ext[1]]; // per math axis
    const steps = b.map(([lo, hi], i) => niceStep(hi - lo, TICK_TARGET * worldLen[i] / DISPLAY_SIZE));
    const grids = b.map(([lo, hi], i) => gridCoords(lo, hi, steps[i], MINOR_DIV));
    const add = (group, obj, visible) => (obj.visible = visible, group.add(obj), obj);

    add(mathGroup, fatSegments(boxEdges(b), {width: BOX_WIDTH_PX, color: colors.text, opacity: BOX_OPACITY}, resolution), options.box);
    const major = grids.map((g) => g.major), minor = grids.map((g) => g.minor);
    const minorColor = mixColor(colors.line, colors.background, MINOR_FADE);
    add(mathGroup, hairSegments(planeGrid(b, 2, b[2][0], minor), {color: minorColor}), options.grid);
    add(mathGroup, hairSegments(planeGrid(b, 2, b[2][0], major), {color: colors.line}), options.grid);
    const wallColor = mixColor(colors.line, colors.background, WALL_FADE);
    const walls = [0, 1].flatMap((axis) => b[axis].map((value) => {
      const wall = add(mathGroup, hairSegments(planeGrid(b, axis, value, major), {color: wallColor}), false);
      return Object.assign(wall, {userData: {axis, value}});
    }));

    const axisLabels = [];
    if (options.axes) {
      add(mathGroup, fatSegments(axisSegments(b), {width: AXIS_WIDTH_PX, color: colors.text, opacity: AXIS_OPACITY}, resolution), true);
      const anchor = axisAnchor(b);
      for (let a = 0; a < 3; a++) {
        const tip = new THREE.Vector3(...mathToWorld(withAxis(anchor, a, b[a][1]), bounds, aspect));
        const dir = new THREE.Vector3(...WORLD_AXIS[a]);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(ARROW_RADIUS, ARROW_LENGTH, 24),
          new THREE.MeshBasicMaterial({color: colors.text, toneMapped: false, transparent: true, opacity: AXIS_OPACITY}));
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        cone.position.copy(tip).addScaledVector(dir, ARROW_LENGTH / 2);
        worldGroup.add(cone);
        const name = createLabel("xyz"[a], {font, sizePx: AXIS_NAME_FONT_PX, color: colors.text, weight: "italic 600", pixelRatio});
        name.position.copy(tip).addScaledVector(dir, ARROW_LENGTH + LABEL_GAP * 0.6);
        axisLabels.push(add(worldGroup, name, true));
      }
    }

    const ticks = b.map(([lo, hi], a) => tickValues(lo, hi, steps[a]).map((value) => {
      const label = createLabel(formatTick(value, steps[a]), {font, sizePx: TICK_FONT_PX, color: colors.text, pixelRatio});
      return {value, label: add(worldGroup, label, options.labels)};
    }));
    s = {bounds, aspect, b, steps, ticks, walls, axisLabels, options};
  }

  /**
   * Command (moves/hides tick labels, toggles walls, sizes labels). Call before each render.
   *
   * @param {THREE.Camera} camera
   * @param {number} width - viewport CSS px
   * @param {number} height - viewport CSS px
   */
  function update(camera, width, height) {
    if (!s) return;
    const {bounds, aspect, b, steps, ticks, walls, axisLabels, options} = s;
    const cam = worldToMath(camera.position.toArray(), bounds, aspect);
    const near = nearSides(cam, b);
    for (const wall of walls) wall.visible = options.walls && wall.userData.value !== near[wall.userData.axis];
    for (const label of axisLabels) sizeLabel(label, camera, height);
    if (!options.labels) return;

    const view = camera.getWorldDirection(new THREE.Vector3());
    const toScreen = (w) => {
      const p = new THREE.Vector3(...w).project(camera);
      return [(p.x + 1) * width / 2, (1 - p.y) * height / 2];
    };
    const zCorner = verticalEdgeCorner(b, (p) => toScreen(mathToWorld(p, bounds, aspect)));
    for (let a = 0; a < 3; a++) {
      // Edge carrying axis a's ticks, and the world-space outward push away from the box.
      const base = a === 2 ? [zCorner[0], zCorner[1], 0] : withAxis(withAxis([0, 0, 0], 2, b[2][0]), 1 - a, near[1 - a]);
      const out = new THREE.Vector3();
      for (const o of a === 2 ? [0, 1] : [1 - a]) {
        const sign = base[o] === b[o][0] ? -1 : 1;
        out.addScaledVector(new THREE.Vector3(...WORLD_AXIS[o]), sign);
      }
      out.normalize().multiplyScalar(LABEL_GAP);
      const edgeOn = Math.abs(new THREE.Vector3(...WORLD_AXIS[a]).dot(view)) > EDGE_ON_COS;
      const positions = ticks[a].map(({value}) => new THREE.Vector3(...mathToWorld(withAxis(base, a, value), bounds, aspect)).add(out));
      const stride = labelStride(ticks[a], positions.map((p) => toScreen(p.toArray())));
      ticks[a].forEach(({value, label}, i) => {
        label.position.copy(positions[i]);
        label.visible = !edgeOn && Math.round(value / steps[a]) % stride === 0;
        sizeLabel(label, camera, height);
      });
    }
  }

  /** Command (removes and frees all guide objects). */
  function clear() {
    for (const g of [mathGroup, worldGroup]) {
      disposeTree(g);
      g.clear();
    }
    s = null;
  }

  return {mathGroup, worldGroup, rebuild, update, dispose: clear};
}

/**
 * Pure function. The (x, y) corner whose vertical edge is leftmost on screen: a silhouette edge, so its
 * labels never cross the box.
 *
 * @param {number[][]} b - bounds
 * @param {(p: number[]) => number[]} toScreen - math point -> [px, py]
 * @returns {number[]} [x, y]
 *
 * @example verticalEdgeCorner([[0, 1], [0, 1], [0, 1]], (p) => [p[0] - p[1], 0]) // [0, 1]
 */
export function verticalEdgeCorner(b, toScreen) {
  const corners = b[0].flatMap((x) => b[1].map((y) => [x, y]));
  const zMid = (b[2][0] + b[2][1]) / 2;
  return corners.reduce((best, c) => (toScreen([...c, zMid])[0] < toScreen([...best, zMid])[0] ? c : best));
}

/**
 * Pure function. Show every `stride`-th tick label so neighbours do not overlap on screen.
 *
 * @param {{label: {userData: {widthPx: number, heightPx: number}}}[]} ticks
 * @param {number[][]} screen - [px, py] per tick
 * @returns {number} stride >= 1
 *
 * @example labelStride([{label: {userData: {widthPx: 30, heightPx: 15}}}, {label: {userData: {widthPx: 30, heightPx: 15}}}], [[0, 0], [20, 0]]) // 2
 */
export function labelStride(ticks, screen) {
  if (ticks.length < 2) return 1;
  const [dx, dy] = [screen[1][0] - screen[0][0], screen[1][1] - screen[0][1]];
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return ticks.length;
  const w = Math.max(...ticks.map((t) => t.label.userData.widthPx));
  const h = ticks[0].label.userData.heightPx;
  const need = (Math.abs(dx) * w + Math.abs(dy) * h) / dist + LABEL_SPACING_PX;
  return Math.max(1, Math.ceil(need / dist));
}
