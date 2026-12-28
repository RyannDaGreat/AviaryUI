// Line helpers: fat screen-space lines (Line2 family, width in CSS px) and 1 px hairlines.
import * as THREE from "three";
import {LineSegments2} from "three/examples/jsm/lines/LineSegments2.js";
import {LineSegmentsGeometry} from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import {LineMaterial} from "three/examples/jsm/lines/LineMaterial.js";

/**
 * Command (allocates geometry + material). Fat line segments whose width stays `width` CSS px at any zoom.
 *
 * @param {Float32Array|number[]} segments - [S*2*3] (x, y, z) pairs
 * @param {{width: number, color: string|THREE.Color, opacity?: number, colors?: Float32Array}} style - colors [S*2*3] linear rgb per vertex
 * @param {{value: THREE.Vector2}} resolution - shared uniform holding the viewport size in CSS px
 * @returns {LineSegments2}
 */
export function fatSegments(segments, {width, color, opacity = 1, colors}, resolution) {
  const geometry = new LineSegmentsGeometry().setPositions(segments);
  if (colors) geometry.setColors(colors);
  const material = new LineMaterial({linewidth: width, color, opacity, transparent: opacity < 1, vertexColors: !!colors, toneMapped: false});
  material.uniforms.resolution = resolution; // shared object: one resize updates every line
  return new LineSegments2(geometry, material);
}

/**
 * Command (allocates geometry + material). 1 px line segments (grids, drop lines).
 *
 * @param {Float32Array|number[]} segments - [S*2*3]
 * @param {{color: string|THREE.Color, opacity?: number}} style
 * @returns {THREE.LineSegments}
 */
export function hairSegments(segments, {color, opacity = 1}) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(segments, 3));
  const material = new THREE.LineBasicMaterial({color, opacity, transparent: opacity < 1, toneMapped: false});
  return new THREE.LineSegments(geometry, material);
}

/**
 * Command (frees every geometry, material and texture under `root`).
 *
 * @param {THREE.Object3D} root
 */
export function disposeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat().filter(Boolean)) {
      m.map?.dispose();
      m.dispose();
    }
  });
}
