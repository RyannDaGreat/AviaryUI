// Product imagery: renders the procedural 3D models to still images (shared offscreen WebGL renderer),
// cached and queued so the catalogue stays responsive. Falls back to a vector poster without WebGL.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildModel } from './models.js';
import { posterDataURI } from './art.js';

export function webglSupported() {
  if (webglSupported._v !== undefined) return webglSupported._v;
  try {
    const c = document.createElement('canvas');
    webglSupported._v = !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) {
    webglSupported._v = false;
  }
  return webglSupported._v;
}

/** Build a model, centre it and scale its longest side to 2 units, sitting on y = 0. */
export function makeModel(kind, color, accent, label) {
  const inner = buildModel(kind, { color, accent: accent || undefined, label });
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const s = 2 / Math.max(size.x, size.y, size.z, 1e-6);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  const wrap = new THREE.Group();
  wrap.add(inner);
  wrap.scale.setScalar(s);
  wrap.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(wrap);
  return { object: wrap, box: b2, size: b2.getSize(new THREE.Vector3()) };
}

const envCache = new WeakMap();
/** Studio lighting shared by stills and the interactive viewer. */
export function lightStudio(renderer, scene, { shadowSize = 2048 } = {}) {
  let env = envCache.get(renderer);
  if (!env) {
    const pm = new THREE.PMREMGenerator(renderer);
    env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    envCache.set(renderer, env);
  }
  scene.environment = env;
  scene.environmentIntensity = 0.85;
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3.2, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  key.shadow.camera.left = -3;
  key.shadow.camera.right = 3;
  key.shadow.camera.top = 3;
  key.shadow.camera.bottom = -3;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 16;
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight(0xbfd8ff, 0.9);
  rim.position.set(-4, 3, -3);
  scene.add(key, rim);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  // soft contact blob
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, opacity: 0.8 }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.002;
  scene.add(blob);
  return { key, rim, ground, blob };
}

export const VIEWS = {
  // az: azimuth deg, el: elevation deg, zoom: >1 closer, ty: target height as fraction of model height, ox: horizontal shift
  hero: { az: 32, el: 16, zoom: 1.0, ty: 0.5 },
  scene: { az: -34, el: 7, zoom: 1.0, ty: 0.55, shift: -0.04 },
  side: { az: 90, el: 5, zoom: 1.0, ty: 0.5 },
  top: { az: 18, el: 62, zoom: 1.05, ty: 0.3 },
  detail: { az: 38, el: 14, zoom: 1.9, ty: 0.62 },
};

export function placeCamera(camera, size, view) {
  const v = VIEWS[view] || VIEWS.hero;
  const radius = Math.max(size.x, size.y, size.z) * 0.62;
  const fov = 28;
  camera.fov = fov;
  camera.aspect = 1;
  const dist = (radius / Math.sin((fov * Math.PI) / 360)) * (1 / v.zoom);
  const az = (v.az * Math.PI) / 180, el = (v.el * Math.PI) / 180;
  const ty = size.y * v.ty;
  camera.position.set(Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(0, ty, 0);
  camera.updateProjectionMatrix();
}

let R = null;
let failed = false;
function ensure() {
  if (R || failed) return R;
  try {
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(720, 720, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      R = null;
    });
    const scene = new THREE.Scene();
    const lights = lightStudio(renderer, scene);
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
    R = { renderer, scene, camera, canvas, lights, holder: null };
  } catch (e) {
    console.warn('WebGL unavailable, using vector posters', e);
    failed = true;
    R = null;
  }
  return R;
}

const cache = new Map(); // key -> url
const pending = new Map(); // key -> Promise<url>
const queue = [];
let pumping = false;

export const keyOf = (o) => [o.kind, o.color, o.accent || '', o.label || '', o.view].join('|');
export const peekImage = (o) => cache.get(keyOf(o)) || null;

async function renderOne(o) {
  const r = ensure();
  if (!r) return posterDataURI(o.color, o.label || o.kind);
  if (r.holder) {
    r.scene.remove(r.holder);
    r.holder = null;
  }
  const { object, size } = makeModel(o.kind, o.color, o.accent, o.label);
  const blobScale = Math.max(size.x, size.z) * 1.15;
  r.lights.blob.scale.set(blobScale, blobScale, 1);
  r.scene.add(object);
  r.holder = object;
  placeCamera(r.camera, size, o.view);
  r.renderer.render(r.scene, r.camera);
  const blob = await new Promise((res) => r.canvas.toBlob(res, 'image/webp', 0.92));
  // free per-model GPU resources
  object.traverse((n) => {
    if (n.geometry) n.geometry.dispose();
    if (n.material) [].concat(n.material).forEach((m) => (m.map && m.map.dispose(), m.dispose()));
  });
  r.scene.remove(object);
  r.holder = null;
  if (!blob) return posterDataURI(o.color, o.label || o.kind);
  return URL.createObjectURL(blob);
}

async function pump() {
  if (pumping) return;
  pumping = true;
  while (queue.length) {
    const job = queue.shift();
    try {
      const url = await renderOne(job.o);
      cache.set(job.key, url);
      job.resolve(url);
    } catch (e) {
      console.warn('render failed', e);
      const url = posterDataURI(job.o.color, job.o.label || job.o.kind);
      cache.set(job.key, url);
      job.resolve(url);
    }
    pending.delete(job.key);
    await new Promise((r) => setTimeout(r, 0));
  }
  pumping = false;
}

/** Request a rendered still. o = { kind, color, accent?, label?, view } */
export function requestImage(o, priority = false) {
  const key = keyOf(o);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (pending.has(key)) {
    if (priority) {
      const i = queue.findIndex((j) => j.key === key);
      if (i > 0) queue.unshift(queue.splice(i, 1)[0]);
    }
    return pending.get(key);
  }
  if (!webglSupported()) {
    const url = posterDataURI(o.color, o.label || o.kind);
    cache.set(key, url);
    return Promise.resolve(url);
  }
  const p = new Promise((resolve) => {
    const job = { key, o, resolve };
    if (priority) queue.unshift(job);
    else queue.push(job);
  });
  pending.set(key, p);
  pump();
  return p;
}
