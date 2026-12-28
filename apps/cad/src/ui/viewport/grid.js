/**
 * The ground grid on the world XY plane: decade spacing chosen per pixel (cells never get denser than a few pixels, so
 * there is no moiré at the horizon), minor lines blending into major lines as the view zooms, the X and Y axes drawn
 * in the same pass, and a soft fade with distance from the view target. One quad, one shader.
 */
import * as THREE from "three";

const MIN_CELL_PX = 8;  // a decade of lines appears once its cells are at least this many pixels wide
const FULL_CELL_PX = 80;  // ...and reaches full strength at this size (a decade later: smooth 10x blending)
const LINE_PX = 1;  // grid line width in device pixels: one crisp hairline
const AXIS_PX = 1.6;  // axis lines read a little stronger than grid lines
const FADE_START = 0.45;  // fraction of the fade radius where the grid starts fading out

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
    #include <logdepthbuf_vertex>
  }`;

const fragmentShader = /* glsl */ `
  uniform vec3 uMinor; uniform vec3 uMajor; uniform vec3 uAxisX; uniform vec3 uAxisY;
  uniform float uMinorAlpha; uniform float uMajorAlpha; uniform float uShowGrid; uniform float uShowAxes;
  uniform vec2 uCenter; uniform float uFade;
  varying vec3 vWorld;

  // Coverage (0..1) of grid lines of a spacing at this fragment, antialiased by the pixel footprint.
  float gridLine(vec2 p, float spacing) {
    vec2 q = p / spacing;
    vec2 d = abs(fract(q - 0.5) - 0.5) / max(fwidth(q), vec2(1e-6));
    return 1.0 - min(min(d.x, d.y) / ${LINE_PX.toFixed(2)}, 1.0);
  }
  // Strength of a decade whose cells are cellPx pixels wide.
  float decadeStrength(float cellPx) { return smoothstep(${MIN_CELL_PX.toFixed(1)}, ${FULL_CELL_PX.toFixed(1)}, cellPx); }
  float axisLine(float coord) { return 1.0 - min(abs(coord) / max(fwidth(coord), 1e-6) / ${AXIS_PX.toFixed(2)}, 1.0); }

  void main() {
    vec2 p = vWorld.xy;
    float pixelWorld = max(length(fwidth(p)), 1e-9) * 0.7071;  // world units per pixel along one axis
    float level = floor(log(pixelWorld * ${MIN_CELL_PX.toFixed(1)}) / log(10.0));
    vec3 color = uMinor; float alpha = 0.0;
    for (int i = 0; i < 3; i++) {
      float spacing = pow(10.0, level + float(i));
      float strength = decadeStrength(spacing / pixelWorld);
      float a = gridLine(p, spacing) * mix(uMinorAlpha, uMajorAlpha, strength) * strength;
      if (a > alpha) { alpha = a; color = mix(uMinor, uMajor, strength); }
    }
    alpha *= uShowGrid;
    float ax = axisLine(p.y) * uShowAxes; float ay = axisLine(p.x) * uShowAxes;
    if (ax > alpha * 0.5) { color = uAxisX; alpha = max(alpha, ax); }
    if (ay > alpha * 0.5 && ay >= ax) { color = uAxisY; alpha = max(alpha, ay); }
    float fade = 1.0 - smoothstep(uFade * ${FADE_START.toFixed(2)}, uFade, length(p - uCenter));
    gl_FragColor = vec4(color, alpha * fade);
    #include <colorspace_fragment>
  }`;

/**
 * Command. Makes the grid mesh (add it to the scene; call updateGrid when the view or theme changes).
 *
 * @returns {THREE.Mesh}
 */
export function createGrid() {
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    // pushed behind coplanar faces, so a body's bottom face at z = 0 hides the grid instead of fighting it
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
    uniforms: {
      uMinor: {value: new THREE.Color()}, uMajor: {value: new THREE.Color()}, uAxisX: {value: new THREE.Color()},
      uAxisY: {value: new THREE.Color()}, uMinorAlpha: {value: 1}, uMajorAlpha: {value: 1}, uShowGrid: {value: 1},
      uShowAxes: {value: 1}, uCenter: {value: new THREE.Vector2()}, uFade: {value: 1},
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.renderOrder = -1;  // drawn first among the transparent things: sketches and planes draw over it
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Command. Sets the grid colours from the palette (mutates the material uniforms).
 *
 * @param {THREE.Mesh} grid
 * @param {Object} palette - from readPalette
 */
export function themeGrid(grid, palette) {
  const u = grid.material.uniforms;
  u.uMinor.value.copy(palette.gridMinor.color);
  u.uMajor.value.copy(palette.gridMajor.color);
  u.uMinorAlpha.value = palette.gridMinor.alpha;
  u.uMajorAlpha.value = palette.gridMajor.alpha;
  u.uAxisX.value.copy(palette.axisX.color);
  u.uAxisY.value.copy(palette.axisY.color);
}

/**
 * Command. Centres and sizes the grid for a view (mutates the mesh).
 *
 * @param {THREE.Mesh} grid
 * @param {THREE.Vector3} target - view target
 * @param {number} viewHeight - world height of the view at the target
 * @param {{grid: boolean, axes: boolean}} show
 */
export function updateGrid(grid, target, viewHeight, show) {
  const FADE_VIEWS = 2.5;  // the grid fades out this many view heights from the target: it frames the model, never a horizon wall
  const radius = viewHeight * FADE_VIEWS + Math.abs(target.z);
  const u = grid.material.uniforms;
  u.uCenter.value.set(target.x, target.y);
  u.uFade.value = radius;
  u.uShowGrid.value = show.grid ? 1 : 0;
  u.uShowAxes.value = show.axes ? 1 : 0;
  grid.visible = show.grid || show.axes;
  grid.position.set(target.x, target.y, 0);
  grid.scale.set(radius, radius, 1);
}
