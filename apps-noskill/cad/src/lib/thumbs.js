// Renders small preview images of the demo models (offscreen WebGL) for the start screen.
import * as THREE from 'three';
import { rebuild, disposeResult, analysisOf } from './model.js';
import { makeDemo } from './demos.js';

export async function renderDemoThumbs(ids, onThumb) {
  let renderer;
  try {
    const canvas = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return; // no WebGL: cards fall back to text-only
  }
  const W = 360, H = 220;
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  for (const id of ids) {
    try {
      const p = makeDemo(id);
      const res = rebuild(p);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x39424f, 1.2));
      const key = new THREE.DirectionalLight(0xffffff, 1.7);
      key.position.set(1, -1.4, 1.8);
      scene.add(key);
      const box = new THREE.Box3();
      for (const b of res.bodies) {
        const an = analysisOf(b.m).an;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(an.flatPositions, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(an.smoothNormals, 3));
        scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.5, metalness: 0.12, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
        const eg = new THREE.BufferGeometry();
        eg.setAttribute('position', new THREE.BufferAttribute(an.edgeLines, 3));
        scene.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x0c141b, transparent: true, opacity: 0.8 })));
        const bb = b.m.boundingBox();
        box.expandByPoint(new THREE.Vector3(...bb.min));
        box.expandByPoint(new THREE.Vector3(...bb.max));
      }
      const cam = new THREE.PerspectiveCamera(32, W / H, 1, 5000);
      cam.up.set(0, 0, 1);
      const c = box.getCenter(new THREE.Vector3());
      const diag = box.getSize(new THREE.Vector3()).length();
      cam.position.copy(c).add(new THREE.Vector3(1, -1.15, 0.9).normalize().multiplyScalar((diag / 2 / Math.tan((32 * Math.PI) / 360)) * 1.18));
      cam.lookAt(c);
      renderer.render(scene, cam);
      onThumb(id, renderer.domElement.toDataURL('image/png'), res.bodies.length);
      scene.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      disposeResult(res);
    } catch (e) {
      console.warn('thumb failed', id, e);
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  renderer.dispose();
  renderer.forceContextLoss?.();
}
