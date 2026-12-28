import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MODEL_KINDS, buildModel } from '../../src/lib/models.js';

function normalise(group) {
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const s = 2 / Math.max(size.x, size.y, size.z);
  const wrap = new THREE.Group();
  wrap.add(group);
  group.scale.setScalar(s);
  group.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(group);
  const c = b2.getCenter(new THREE.Vector3());
  group.position.set(-c.x, -b2.min.y, -c.z);
  return wrap;
}

function countTris(obj) {
  let t = 0;
  obj.traverse((o) => {
    if (o.isMesh) {
      const g = o.geometry;
      t += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });
  return Math.round(t);
}

const VIEWS = {
  '3q': [1.5, 0.9, 2.1],
  '3qb': [-1.8, 1.1, -1.8],
  '3ql': [-1.9, 0.9, 1.7],
  side: [3, 0.4, 0],
  front: [0, 0.35, 3],
  back: [0, 0.6, -3],
  top: [0.0, 3.2, 0.9],
  low: [1.2, 0.2, 2.4],
  close: [0.9, 0.7, 1.2],
};

window.MODEL_KINDS = MODEL_KINDS;
window.triReport = (kind, n = 12) => {
  const g = buildModel(kind, { color: '#d9482b' });
  const rows = [];
  g.traverse((o) => { if (o.isMesh) { const ge = o.geometry; rows.push([(ge.index ? ge.index.count : ge.attributes.position.count) / 3, ge.type, o.position.toArray().map((v) => +v.toFixed(2)).join(',')]); } });
  rows.sort((a, b) => b[0] - a[0]);
  return rows.slice(0, n).map((r) => r.join(' '));
};

window.renderSheet = function (o) {
  const kinds = o.kinds && o.kinds.length ? o.kinds : MODEL_KINDS;
  const views = o.views || ['3q'];
  const cell = o.cell || 400;
  const colors = o.colors || ['#d9482b'];
  const items = [];
  for (const k of kinds) for (const c of colors) for (const v of views) items.push({ k, c, v });
  const cols = o.cols || Math.min(items.length, 4);
  const rows = Math.ceil(items.length / cols);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(cell, cell);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const sheet = document.createElement('canvas');
  sheet.width = cols * cell;
  sheet.height = rows * cell;
  const ctx = sheet.getContext('2d');
  const info = [];

  items.forEach((it, i) => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(o.bg || '#c4c8cd');
    scene.environment = env;
    scene.environmentIntensity = 0.9;
    const dl = new THREE.DirectionalLight(0xffffff, 1.6);
    dl.position.set(2.5, 5, 3);
    dl.castShadow = true;
    dl.shadow.mapSize.set(1024, 1024);
    const sc = dl.shadow.camera;
    sc.left = -2.5; sc.right = 2.5; sc.top = 2.5; sc.bottom = -2.5; sc.near = 0.5; sc.far = 12;
    dl.shadow.bias = -0.0005;
    scene.add(dl);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.28 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    let g;
    try {
      g = buildModel(it.k, { color: it.c, accent: o.accent, label: o.label });
    } catch (e) {
      console.error('ERR', it.k, e.stack || e);
      g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 'red' })));
    }
    const wrap = normalise(g);
    scene.add(wrap);
    wrap.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(wrap);
    const ctr = bb.getCenter(new THREE.Vector3());
    const rad = bb.getSize(new THREE.Vector3()).length() / 2;
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    const dir = new THREE.Vector3(...(VIEWS[it.v] || VIEWS['3q'])).normalize();
    const zoom = o.zoom || 1;
    cam.position.copy(ctr).addScaledVector(dir, (rad / Math.sin((30 * Math.PI) / 360)) * 0.95 / zoom);
    cam.lookAt(ctr);
    renderer.render(scene, cam);
    const x = (i % cols) * cell, y = Math.floor(i / cols) * cell;
    ctx.drawImage(renderer.domElement, x, y);
    const tris = countTris(g);
    ctx.fillStyle = 'rgba(0,0,0,.65)';
    ctx.font = '14px monospace';
    ctx.fillText(`${it.k} [${it.v}] ${tris}t ${it.c}`, x + 8, y + 18);
    info.push({ kind: it.k, tris });
    scene.traverse((ob) => { if (ob.isMesh && ob.material && ob.material.map) { /* keep */ } });
  });
  renderer.dispose();
  document.body.removeChild(renderer.domElement);
  return { url: sheet.toDataURL('image/png'), info };
};
window.ready = true;
