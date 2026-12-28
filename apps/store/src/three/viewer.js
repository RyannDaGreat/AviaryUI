/**
 * The interactive 3D product view: a three.js scene with studio lighting, an environment map for reflections, a soft
 * contact shadow and orbit controls. three.js loads on first use (dynamic import), so the shop opens without it.
 * Store model modules (src/data/stores/<id>/models.js) build the objects; this file only stages them.
 */
import {MODELS} from "../data/stores/index.js";
import {hashString, seeded} from "../art/kit.js";

const FIT_SIZE = 1.6;  // the largest side of every product, in scene units, so the camera framing is the same for all
const CAMERA_FOV = 32;  // degrees: a slightly long lens, like product photography
const ENV_BLUR = 0.04;  // sigma of the environment map blur: soft studio reflections
const SHADOW_MAP = 2048;  // shadow texture size: sharp enough at the viewer's largest size
const SHADOW_OPACITY = 0.28;  // the contact shadow's darkness on the invisible floor
const AUTO_ROTATE_SPEED = 2;  // OrbitControls units: 2 is one turn per 30 s at 60 fps, a slow showroom turntable
const MAX_PIXEL_RATIO = 2;  // sharper than 2x costs GPU time with no visible gain
const VIEW_DIRECTION = [1.2, 0.75, 2.2];  // the camera's default direction: front-right, a little above, like a 3/4 product shot

/**
 * Query (loads modules). three.js, its orbit controls, the room environment and the store's model module.
 *
 * Returns:
 *     Promise<{THREE, OrbitControls, RoomEnvironment, models}>
 */
export async function loadThree(storeId) {
  if (!MODELS[storeId]) throw new Error(`No 3D models for store "${storeId}"`);
  const [THREE, {OrbitControls}, {RoomEnvironment}, models] = await Promise.all([
    import("three"), import("three/examples/jsm/controls/OrbitControls.js"), import("three/examples/jsm/environments/RoomEnvironment.js"), MODELS[storeId](),
  ]);
  return {THREE, OrbitControls, RoomEnvironment, models};
}

/**
 * Query. True when the browser can make a WebGL2 context.
 */
export function hasWebGL() {
  return Boolean(document.createElement("canvas").getContext("webgl2"));
}

/**
 * Command. Free the GPU memory of an object's geometries, materials and textures.
 */
function dispose(object) {
  object.traverse(node => {
    node.geometry?.dispose();
    for (const material of [node.material].flat().filter(Boolean)) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
  });
}

/**
 * Command. Make a viewer in a container element. Resolves to its controls.
 *
 * Args:
 *     container (HTMLElement): Fills it; follows its size
 *     storeId (string): Whose model module builds the products
 *     onTakeOver (Function): Called when the shopper grabs the view and the turntable stops
 *
 * Returns:
 *     Promise<{show(product, colour), reset(), setAutoRotate(on), snapshot(angle), dispose()}>
 */
export async function createViewer(container, storeId, onTakeOver = () => {}) {
  const {THREE, OrbitControls, RoomEnvironment, models} = await loadThree(storeId);
  const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true});  // preserved: snapshot() reads the canvas
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.append(renderer.domElement);
  Object.assign(renderer.domElement.style, {display: "block", width: "100%", height: "100%", touchAction: "none"});

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), ENV_BLUR).texture;

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.01, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, {enableDamping: true, autoRotate: true, autoRotateSpeed: AUTO_ROTATE_SPEED, minDistance: FIT_SIZE * 0.8, maxDistance: FIT_SIZE * 6, maxPolarAngle: Math.PI * 0.55});
  controls.addEventListener("start", () => { controls.autoRotate = false; onTakeOver(); });  // the shopper took over

  const key = new THREE.DirectionalLight(0xffffff, 2.2);  // key light, top-left as in the 2D art
  key.position.set(-2.5, 4, 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  Object.assign(key.shadow.camera, {left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12});
  key.shadow.radius = 6;
  key.shadow.bias = -0.0005;
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0x8a7f72, 0.6));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({opacity: SHADOW_OPACITY}));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  let current = null, height = FIT_SIZE;
  /** Command. Put the camera back to the 3/4 view, framing the product. */
  function reset() {
    const [x, y, z] = VIEW_DIRECTION, distance = FIT_SIZE * 2.6;
    const length = Math.hypot(x, y, z);
    camera.position.set(x / length * distance, y / length * distance + height / 2, z / length * distance);
    controls.target.set(0, height / 2, 0);
    controls.update();
  }

  /**
   * Command. Replace the shown product: build its model in a colour, centre it, scale it to FIT_SIZE, stand it on the floor.
   * Throws when the store has no builder for the product's model kind.
   */
  function show(product, colour) {
    const kind = models.kinds[product.model.kind];
    if (!kind) throw new Error(`No 3D model kind "${product.model.kind}" in store "${storeId}"`);
    const object = kind.build(THREE, product.model.params ?? {}, {colour, rng: seeded(hashString(product.id)), product});
    object.traverse(node => { if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; } });
    const box = new THREE.Box3().setFromObject(object), size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
    const scale = FIT_SIZE / Math.max(size.x, size.y, size.z);
    const holder = new THREE.Group();
    object.position.sub(new THREE.Vector3(centre.x, box.min.y, centre.z));
    holder.add(object);
    holder.scale.setScalar(scale);
    if (current) { scene.remove(current); dispose(current); }
    scene.add(holder);
    current = holder;
    height = size.y * scale;
  }

  /** Command. Follow the container's size. */
  function resize() {
    const {width, height: h} = container.getBoundingClientRect();
    if (!width || !h) return;
    renderer.setSize(width, h, false);
    camera.aspect = width / h;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  let frame = 0;
  /** Command. Render every animation frame (damping and auto-rotate need it). */
  const loop = () => { frame = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); };
  loop();

  return {
    show(product, colour) { show(product, colour); },
    reset,
    setAutoRotate(on) { controls.autoRotate = on; },
    get autoRotate() { return controls.autoRotate; },
    /** Command. Render from an orbit angle (radians around the product) and return a PNG data URL (the lab's contact sheets). */
    snapshot(angle) {
      const distance = FIT_SIZE * 2.6;
      camera.position.set(Math.sin(angle) * distance * 0.85, distance * 0.35 + height / 2, Math.cos(angle) * distance * 0.85);
      controls.target.set(0, height / 2, 0);
      camera.lookAt(controls.target);
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL("image/png");
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      if (current) dispose(current);
      scene.environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
