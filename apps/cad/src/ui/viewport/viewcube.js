/**
 * The view cube: a small labelled cube in its own scene that turns with the main camera. Each of its 26 regions
 * (6 faces, 12 edges, 8 corners) is a view direction: the region under the pointer lights up, a click turns the main
 * view to look from there. One shader draws faces, label textures, region hover and the cube's crisp outline.
 */
import * as THREE from "three";

const EDGE_BAND = 0.2;  // a hit within this distance (cube size 1) of a cube edge picks the edge or corner region
const OUTLINE_WIDTH = 0.012;  // cube outline thickness in cube units
const LABEL_TEXTURE_PX = 256;  // label texture size: sharp at the cube's on-screen size on a 2x display
const LABEL_FONT_FRACTION = 0.2;  // label cap height relative to the face
const CAMERA_DISTANCE = 3;  // the cube camera sits this far from the cube centre (orthographic, so only for depth)
const CUBE_FRAME = 0.9;  // cube orthographic half-size: the cube's diagonal (√3/2 ≈ 0.87) fits at every angle

/**
 * Cube faces in BoxGeometry material order, after the geometry is turned a quarter turn about X so that its upright
 * labels stand Z-up: BoxGeometry's (+X, −X, +Y, −Y, +Z, −Z) become our (+X, −X, +Z, −Z, −Y, +Y). Front looks along +Y.
 */
const FACES = [
  {label: "RIGHT", normal: [1, 0, 0]}, {label: "LEFT", normal: [-1, 0, 0]}, {label: "TOP", normal: [0, 0, 1]},
  {label: "BOTTOM", normal: [0, 0, -1]}, {label: "FRONT", normal: [0, -1, 0]}, {label: "BACK", normal: [0, 1, 0]},
];

const vertexShader = /* glsl */ `
  varying vec3 vLocal; varying vec2 vUv;
  void main() { vLocal = position; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const fragmentShader = /* glsl */ `
  uniform sampler2D uLabel; uniform vec3 uFace; uniform vec3 uHoverColor; uniform vec3 uOutline; uniform vec3 uHover;
  uniform float uHoverOn; uniform vec3 uFaceNormal;
  varying vec3 vLocal; varying vec2 vUv;
  vec3 region(vec3 p) { return vec3(abs(p.x) > ${(0.5 - EDGE_BAND).toFixed(3)} ? sign(p.x) : 0.0,
    abs(p.y) > ${(0.5 - EDGE_BAND).toFixed(3)} ? sign(p.y) : 0.0, abs(p.z) > ${(0.5 - EDGE_BAND).toFixed(3)} ? sign(p.z) : 0.0); }
  void main() {
    vec3 shade = uFace * (0.86 + 0.14 * dot(uFaceNormal, normalize(vec3(0.3, -0.5, 1.0))));  // a soft key light from front-top
    vec3 color = shade;
    if (uHoverOn > 0.5 && region(vLocal) == uHover) color = mix(shade, uHoverColor, 0.75);
    vec4 label = texture2D(uLabel, vUv);
    color = mix(color, label.rgb, label.a);
    vec3 a = abs(vLocal);
    float edges = float(a.x > ${(0.5 - OUTLINE_WIDTH).toFixed(3)}) + float(a.y > ${(0.5 - OUTLINE_WIDTH).toFixed(3)}) + float(a.z > ${(0.5 - OUTLINE_WIDTH).toFixed(3)});
    if (edges >= 2.0) color = uOutline;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }`;

/**
 * Near-pure function (draws on a fresh canvas). A label texture: the word centred, in a font token, on transparent.
 *
 * @param {string} text
 * @param {string} font - CSS font family list
 * @param {string} color - CSS colour
 * @returns {THREE.CanvasTexture}
 *
 * @example labelTexture("TOP", "Futura PT Medium", "rgb(228, 232, 240)") // texture with "TOP" centred
 */
function labelTexture(text, font, color) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = LABEL_TEXTURE_PX;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  ctx.font = `${Math.round(LABEL_TEXTURE_PX * LABEL_FONT_FRACTION)}px ${font}`;
  ctx.letterSpacing = `${Math.round(LABEL_TEXTURE_PX * 0.02)}px`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, LABEL_TEXTURE_PX / 2, LABEL_TEXTURE_PX / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Command. Makes the view cube scene.
 *
 * @returns {{scene: THREE.Scene, camera: THREE.OrthographicCamera, cube: THREE.Mesh, materials: THREE.ShaderMaterial[]}}
 */
export function createViewCube() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-CUBE_FRAME, CUBE_FRAME, CUBE_FRAME, -CUBE_FRAME, 0.1, CAMERA_DISTANCE * 2);
  const shared = {uFace: {value: new THREE.Color()}, uHoverColor: {value: new THREE.Color()}, uOutline: {value: new THREE.Color()},
    uHover: {value: new THREE.Vector3()}, uHoverOn: {value: 0}};
  const materials = FACES.map(({normal}) => new THREE.ShaderMaterial({vertexShader, fragmentShader, toneMapped: false,
    uniforms: {...shared, uLabel: {value: null}, uFaceNormal: {value: new THREE.Vector3(...normal)}}}));
  const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).rotateX(Math.PI / 2), materials);
  scene.add(cube);
  return {scene, camera, cube, materials, shared};
}

/**
 * Command. Recolours the cube and redraws its labels from the palette and the label font (mutates materials).
 *
 * @param {Object} viewCube - from createViewCube
 * @param {Object} palette
 * @param {string} font - CSS font family list (the --font-label token)
 */
export function themeViewCube(viewCube, palette, font) {
  viewCube.shared.uFace.value.copy(palette.raised.color);
  viewCube.shared.uHoverColor.value.copy(palette.accent.color);
  viewCube.shared.uOutline.value.copy(palette.strongLine.color);
  viewCube.materials.forEach((m, i) => {
    m.uniforms.uLabel.value?.dispose();
    m.uniforms.uLabel.value = labelTexture(FACES[i].label, font, palette.text.css);
  });
}

/**
 * Command. Turns the cube camera to match the main view orientation.
 *
 * @param {Object} viewCube
 * @param {THREE.Quaternion} quaternion - main camera orientation
 */
export function orientViewCube(viewCube, quaternion) {
  viewCube.camera.position.set(0, 0, CAMERA_DISTANCE).applyQuaternion(quaternion);
  viewCube.camera.quaternion.copy(quaternion);
  viewCube.camera.updateMatrixWorld(true);
}

/**
 * Pure function. The region of a point on the cube surface: each coordinate −1, 0 or 1 (a face has one non-zero
 * coordinate, an edge two, a corner three). This is also the view direction (from the cube to the camera).
 *
 * @param {number[]} p - local hit point, cube size 1
 * @returns {number[]}
 *
 * @example cubeRegion([0.1, -0.5, 0.05]) // [0, -1, 0]: the FRONT face
 * @example cubeRegion([0.45, -0.5, 0.42]) // [1, -1, 1]: the front-right-top corner
 */
export function cubeRegion(p) {
  return p.map(c => (Math.abs(c) > 0.5 - EDGE_BAND ? Math.sign(c) : 0));
}

/**
 * Query. The cube region under a pointer, or null.
 *
 * @param {Object} viewCube
 * @param {number} ndcX - pointer in the cube viewport's normalized device coordinates (−1..1)
 * @param {number} ndcY
 * @returns {number[]|null}
 */
export function pickViewCube(viewCube, ndcX, ndcY) {
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), viewCube.camera);
  const hit = raycaster.intersectObject(viewCube.cube)[0];
  return hit ? cubeRegion(hit.point.toArray()) : null;
}

/**
 * Command. Lights up a region (or none).
 *
 * @param {Object} viewCube
 * @param {number[]|null} region
 */
export function hoverViewCube(viewCube, region) {
  viewCube.shared.uHoverOn.value = region ? 1 : 0;
  if (region) viewCube.shared.uHover.value.set(...region);
}

/**
 * Command. Frees the cube's GPU resources.
 *
 * @param {Object} viewCube
 */
export function disposeViewCube(viewCube) {
  viewCube.materials.forEach(m => { m.uniforms.uLabel.value?.dispose(); m.dispose(); });
  viewCube.cube.geometry.dispose();
}
