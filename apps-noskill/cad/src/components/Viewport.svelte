<script>
  import { onMount, untrack } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
  import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
  import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
  import { app } from '../lib/app.svelte.js';
  import { analysisOf, meshOf } from '../lib/model.js';
  import { analyzeMesh, matchChain } from '../lib/meshprep.js';
  import { sketchCurves } from '../lib/sketchgeom.js';
  import ViewCube from './ViewCube.svelte';

  let host;
  let canvas;
  let glError = $state('');
  let hoverText = $state('');
  let labels = $state.raw([]); // measure labels {x,y,text}
  let camQuat = $state.raw([0, 0, 0, 1]);

  let renderer, scene, persp, ortho, camera, controls, raf = 0, needs = true;
  const bodyGroup = new THREE.Group();
  const overlayGroup = new THREE.Group();
  const sketchGroup = new THREE.Group();
  const gridGroup = new THREE.Group();
  const pickGroup = new THREE.Group();
  const measureGroup = new THREE.Group();
  let bodies = []; // {id, mesh, an, triMap}
  let sceneBox = new THREE.Box3(new THREE.Vector3(-50, -50, 0), new THREE.Vector3(50, 50, 50));
  let hoverFace = null;
  let hoverChain = null;
  let chainsCache = []; // {chain, bodyId}
  let size = { w: 800, h: 600 };
  const raycaster = new THREE.Raycaster();
  let lineMats = [];

  const request = () => { needs = true; };

  function initGL() {
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch (e) {
      glError = 'WebGL is not available in this browser, so the 3D view cannot be shown. (' + (e.message || e) + ') Sketching, parameters and exports that do not need rendering still work.';
      return false;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.localClippingEnabled = true;
    scene = new THREE.Scene();
    persp = new THREE.PerspectiveCamera(35, 1, 0.5, 20000);
    persp.up.set(0, 0, 1);
    ortho = new THREE.OrthographicCamera(-100, 100, 100, -100, -20000, 20000);
    ortho.up.set(0, 0, 1);
    camera = persp;
    persp.position.set(140, -170, 120);
    controls = new OrbitControls(persp, canvas);
    controls.enableDamping = false;
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    controls.screenSpacePanning = true;
    controls.addEventListener('change', request);
    scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x39424f, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(0.6, -1, 1.3);
    key.name = 'key';
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9fc4ff, 0.5);
    fill.position.set(-1, 0.8, 0.3);
    scene.add(fill);
    scene.add(gridGroup, bodyGroup, sketchGroup, overlayGroup, pickGroup, measureGroup);
    buildGrid(100);
    return true;
  }

  function buildGrid(extent) {
    gridGroup.clear();
    const s = Math.max(100, Math.ceil(extent / 50) * 100);
    const step = s >= 400 ? 20 : s >= 200 ? 10 : 10;
    const g = new THREE.GridHelper(s * 2, (s * 2) / step, 0x4b6a85, 0x2b3f52);
    g.rotation.x = Math.PI / 2;
    g.material.transparent = true;
    g.material.opacity = 0.5;
    g.position.z = -0.02;
    gridGroup.add(g);
    const mk = (a, b, c) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
      return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: c }));
    };
    gridGroup.add(mk([0, 0, 0], [s * 0.35, 0, 0], 0xe5484d), mk([0, 0, 0], [0, s * 0.35, 0], 0x46c36b), mk([0, 0, 0], [0, 0, s * 0.35], 0x4c8dff));
    gridGroup.visible = app.viewOpts.grid;
  }

  function geomFrom(an, filter) {
    const g = new THREE.BufferGeometry();
    if (!filter) {
      g.setAttribute('position', new THREE.BufferAttribute(an.flatPositions, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(an.smoothNormals, 3));
      return { g, triMap: null };
    }
    const tris = [];
    for (let t = 0; t < an.nTri; t++) if (filter(t)) tris.push(t);
    const pos = new Float32Array(tris.length * 9), nor = new Float32Array(tris.length * 9);
    tris.forEach((t, i) => { pos.set(an.flatPositions.subarray(t * 9, t * 9 + 9), i * 9); nor.set(an.smoothNormals.subarray(t * 9, t * 9 + 9), i * 9); });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return { g, triMap: tris };
  }

  function disposeGroup(grp) {
    for (const c of [...grp.children]) {
      c.traverse?.((o) => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose?.()); });
      grp.remove(c);
    }
  }

  function sectionPlane() {
    const s = app.section;
    const n = s.axis === 'X' ? [1, 0, 0] : s.axis === 'Y' ? [0, 1, 0] : [0, 0, 1];
    const sg = s.flip ? -1 : 1;
    return { n: n.map((v) => v * sg), d: s.offset * sg };
  }

  function rebuildBodies() {
    disposeGroup(bodyGroup);
    bodies = [];
    chainsCache = [];
    const res = app.result;
    if (!res) return request();
    const inSketch = app.mode === 'sketch';
    const box = new THREE.Box3();
    const sec = app.section.on && !inSketch ? sectionPlane() : null;
    for (const b of res.bodies) {
      let m = b.m, tmp = null;
      let an;
      if (sec) {
        try {
          tmp = b.m.trimByPlane([-sec.n[0], -sec.n[1], -sec.n[2]], -sec.d);
          if (tmp.isEmpty()) { tmp.delete(); continue; }
          const mm = meshOf(tmp);
          an = analyzeMesh(mm.positions, mm.indices);
          m = tmp;
        } catch (e) { console.warn('section failed', e); an = analysisOf(b.m).an; }
      } else an = analysisOf(b.m).an;
      // box from original geometry
      const bb = b.m.boundingBox();
      box.expandByPoint(new THREE.Vector3(...bb.min));
      box.expandByPoint(new THREE.Vector3(...bb.max));
      const color = new THREE.Color(b.color);
      const mat = new THREE.MeshStandardMaterial({
        color, roughness: 0.48, metalness: 0.12, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
        transparent: inSketch, opacity: inSketch ? 0.38 : 1, depthWrite: !inSketch, side: THREE.FrontSide, wireframe: app.viewOpts.wire,
      });
      let capSet = null;
      if (sec) {
        capSet = new Set();
        for (const f of an.faces) {
          const dn = f.normal[0] * sec.n[0] + f.normal[1] * sec.n[1] + f.normal[2] * sec.n[2];
          if (dn > 0.999 && Math.abs(f.d - sec.d) < 1e-3) f.tris.forEach((t) => capSet.add(t));
        }
      }
      const { g, triMap } = geomFrom(an, capSet && capSet.size ? (t) => !capSet.has(t) : null);
      const mesh = new THREE.Mesh(g, mat);
      mesh.userData = { bodyId: b.id };
      bodyGroup.add(mesh);
      bodies.push({ id: b.id, mesh, an, triMap });
      if (capSet && capSet.size) {
        const cg = geomFrom(an, (t) => capSet.has(t));
        const cm = new THREE.Mesh(cg.g, new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
        bodyGroup.add(cm);
      }
      if (app.viewOpts.edges && an.edgeLines.length) {
        const eg = new THREE.BufferGeometry();
        eg.setAttribute('position', new THREE.BufferAttribute(an.edgeLines, 3));
        bodyGroup.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: inSketch ? 0x5d7a93 : 0x0c141b, transparent: true, opacity: inSketch ? 0.6 : 0.85 })));
      }
      for (const ch of an.chains) chainsCache.push({ chain: ch, bodyId: b.id });
      if (tmp) tmp.delete();
    }
    if (!box.isEmpty()) {
      sceneBox = box;
      const ext = Math.max(box.max.x, box.max.y, -box.min.x, -box.min.y);
      if (!rebuildBodies.lastExt || Math.abs(rebuildBodies.lastExt - ext) > ext * 0.5) { buildGrid(ext); rebuildBodies.lastExt = ext; }
    }
    updateSketches();
    updatePickOverlay();
    request();
  }

  function frameToMatrix(f) {
    const m = new THREE.Matrix4();
    m.makeBasis(new THREE.Vector3(...f.x), new THREE.Vector3(...f.y), new THREE.Vector3(...f.n));
    m.setPosition(f.o[0], f.o[1], f.o[2]);
    return m;
  }

  function updateSketches() {
    disposeGroup(sketchGroup);
    const res = app.result;
    if (!res || !app.viewOpts.sketches) return request();
    const consumed = new Set(app.project.features.filter((f) => f.sketch).map((f) => f.sketch));
    for (const f of app.project.features) {
      if (f.type !== 'sketch' || f.hidden) continue;
      const info = res.sk[f.id];
      if (!info || (app.mode === 'sketch' && f.id === app.sketchId)) continue;
      const selected = app.selId === f.id;
      if (consumed.has(f.id) && !selected) continue;
      const M = frameToMatrix(info.frame);
      const grp = new THREE.Group();
      grp.applyMatrix4(M);
      const pos = [];
      const addPoly = (pts, closed) => {
        for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          pos.push(a[0], a[1], 0.05, b[0], b[1], 0.05);
        }
      };
      for (const c of sketchCurves(f, { construction: false })) {
        if (c.kind === 'line') pos.push(c.x1, c.y1, 0.05, c.x2, c.y2, 0.05);
        else if (c.kind === 'circle') { const n = 64; const p = []; for (let i = 0; i < n; i++) p.push([c.cx + c.r * Math.cos((i / n) * Math.PI * 2), c.cy + c.r * Math.sin((i / n) * Math.PI * 2)]); addPoly(p, true); }
        else if (c.kind === 'arc') { const n = 32; const p = []; for (let i = 0; i <= n; i++) { const a = c.a0 + ((c.a1 - c.a0) * i) / n; p.push([c.cx + c.r * Math.cos(a), c.cy + c.r * Math.sin(a)]); } addPoly(p, false); }
        else if (c.kind === 'poly') addPoly(c.pts, c.closed);
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        grp.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: selected ? 0xffb74d : 0x4fc3f7, depthTest: false, transparent: true, opacity: 0.95 })));
      }
      if (selected || !consumed.has(f.id)) {
        for (const r of info.regions) {
          const shape = new THREE.Shape(r.outer.map((p) => new THREE.Vector2(p[0], p[1])));
          for (const h of r.holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
          const sg = new THREE.ShapeGeometry(shape);
          grp.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })));
        }
      }
      grp.renderOrder = 5;
      sketchGroup.add(grp);
    }
    request();
  }

  // ---- picking overlays ----
  function toLine2(points, color, width) {
    const g = new LineSegmentsGeometry();
    g.setPositions(points);
    const mat = new LineMaterial({ color, linewidth: width, depthTest: false, transparent: true });
    mat.resolution.set(size.w, size.h);
    lineMats.push(mat);
    const l = new LineSegments2(g, mat);
    l.renderOrder = 20;
    return l;
  }
  function chainSegs(ch) {
    const out = [];
    const n = ch.pts.length;
    for (let i = 0; i < (ch.closed ? n : n - 1); i++) out.push(...ch.pts[i], ...ch.pts[(i + 1) % n]);
    return out;
  }

  function updatePickOverlay() {
    disposeGroup(pickGroup);
    lineMats = lineMats.filter(() => false);
    const pk = app.pick;
    if (pk && pk.kind === 'edges') {
      const feat = app.featureById(pk.featId);
      const sel = [];
      for (const { chain, bodyId } of chainsCache) {
        const picked = feat?.edges?.some((r) => matchChain([chain], r));
        void bodyId;
        if (picked) sel.push(...chainSegs(chain));
      }
      // faint candidates
      const all = [];
      for (const { chain } of chainsCache) all.push(...chainSegs(chain));
      if (all.length) pickGroup.add(toLine2(all, 0x7cc8ff, 2));
      if (sel.length) pickGroup.add(toLine2(sel, 0xff8f1f, 5));
      if (hoverChain) pickGroup.add(toLine2(chainSegs(hoverChain), 0xffe27a, 5));
    }
    if (pk && pk.kind === 'measure' && pk.mode === 'edge' && hoverChain) pickGroup.add(toLine2(chainSegs(hoverChain), 0xffe27a, 5));
    if (hoverFace && pk && pk.kind === 'face') {
      const b = bodies.find((x) => x.id === hoverFace.bodyId);
      if (b) {
        const g = new THREE.BufferGeometry();
        const pos = new Float32Array(hoverFace.face.tris.length * 9);
        hoverFace.face.tris.forEach((t, i) => pos.set(b.an.flatPositions.subarray(t * 9, t * 9 + 9), i * 9));
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffa726, transparent: true, opacity: 0.55, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        pickGroup.add(m);
      }
    }
    request();
  }

  function updateMeasureOverlay() {
    disposeGroup(measureGroup);
    const pts = app.measure.pts;
    if (!pts.length) { labels = []; return request(); }
    const sp = new THREE.SphereGeometry(Math.max(0.6, sceneBox.getSize(new THREE.Vector3()).length() / 220), 12, 8);
    for (const p of pts) {
      const m = new THREE.Mesh(sp, new THREE.MeshBasicMaterial({ color: 0xffd54f, depthTest: false }));
      m.position.set(...p);
      m.renderOrder = 30;
      measureGroup.add(m);
    }
    if (pts.length >= 2) {
      const l = toLine2([...pts[0], ...pts[1]], 0xffd54f, 2.5);
      measureGroup.add(l);
    }
    request();
  }

  // ---- camera ----
  function setCamera(c) {
    camera = c;
    controls.object = c;
    request();
  }
  function fitView(dirVec) {
    const box = sceneBox.clone();
    const center = box.getCenter(new THREE.Vector3());
    const diag = Math.max(box.getSize(new THREE.Vector3()).length(), 20);
    const dir = (dirVec || camera.position.clone().sub(controls.target)).clone().normalize();
    if (dir.lengthSq() < 1e-6) dir.set(1, -1, 0.8).normalize();
    const dist = (diag / 2 / Math.tan((persp.fov * Math.PI) / 360)) * 1.55;
    controls.target.copy(center);
    persp.position.copy(center).addScaledVector(dir, dist);
    ortho.position.copy(persp.position);
    persp.up.set(0, Math.abs(dir.z) > 0.999 ? 1 : 0, Math.abs(dir.z) > 0.999 ? 0 : 1);
    ortho.up.copy(persp.up);
    if (Math.abs(dir.z) > 0.999) persp.up.set(0, dir.z > 0 ? 1 : -1, 0);
    ortho.up.copy(persp.up);
    persp.lookAt(center); ortho.lookAt(center);
    syncOrtho();
    controls.update();
    request();
  }
  function syncOrtho() {
    const dist = persp.position.distanceTo(controls.target);
    const hh = dist * Math.tan((persp.fov * Math.PI) / 360);
    const asp = size.w / Math.max(1, size.h);
    ortho.left = -hh * asp; ortho.right = hh * asp; ortho.top = hh; ortho.bottom = -hh;
    ortho.zoom = 1;
    ortho.updateProjectionMatrix();
  }
  const VIEWS = {
    front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0], top: [0, 0, 1], bottom: [0, 0, -1], iso: [1, -1.15, 0.95],
  };
  function runView(cmd) {
    if (!renderer || !cmd) return;
    if (app.mode === 'sketch') return;
    if (cmd.name === 'fit') fitView(null);
    else if (VIEWS[cmd.name]) fitView(new THREE.Vector3(...VIEWS[cmd.name]));
    else if (cmd.name === 'ortho') applyProjection();
  }
  function applyProjection() {
    if (!renderer || app.mode === 'sketch') return;
    if (app.viewOpts.ortho && camera !== ortho) {
      ortho.position.copy(persp.position); ortho.up.copy(persp.up); ortho.quaternion.copy(persp.quaternion);
      syncOrtho();
      setCamera(ortho);
    } else if (!app.viewOpts.ortho && camera !== persp) {
      persp.position.copy(ortho.position); persp.quaternion.copy(ortho.quaternion);
      setCamera(persp);
    }
    controls.update();
  }

  function applySketchCamera() {
    const info = app.sketchInfo(app.sketchId);
    if (!info || !renderer) return;
    const f = info.frame, v = app.sketchView;
    const X = new THREE.Vector3(...f.x), Y = new THREE.Vector3(...f.y), N = new THREE.Vector3(...f.n), O = new THREE.Vector3(...f.o);
    const tgt = O.clone().addScaledVector(X, v.cx).addScaledVector(Y, v.cy);
    ortho.position.copy(tgt).addScaledVector(N, 3000);
    ortho.up.copy(Y);
    ortho.lookAt(tgt);
    ortho.left = -v.w / 2 / v.scale; ortho.right = v.w / 2 / v.scale; ortho.top = v.h / 2 / v.scale; ortho.bottom = -v.h / 2 / v.scale;
    ortho.zoom = 1;
    ortho.near = -10000; ortho.far = 10000;
    ortho.updateProjectionMatrix();
    ortho.updateMatrixWorld();
    if (camera !== ortho) setCamera(ortho);
    request();
  }

  function resize() {
    if (!renderer || !host) return;
    const r = host.getBoundingClientRect();
    size = { w: Math.max(50, Math.floor(r.width)), h: Math.max(50, Math.floor(r.height)) };
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size.w, size.h, false);
    canvas.style.width = size.w + 'px';
    canvas.style.height = size.h + 'px';
    persp.aspect = size.w / size.h;
    persp.updateProjectionMatrix();
    syncOrtho();
    lineMats.forEach((m) => m.resolution.set(size.w, size.h));
    if (app.mode === 'sketch') {
      const v = app.sketchView;
      if (v.w !== size.w || v.h !== size.h) app.sketchView = { ...v, w: size.w, h: size.h };
    }
    request();
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!needs || !renderer) return;
    needs = false;
    const key = scene.getObjectByName('key');
    if (key) { key.position.copy(camera.position).sub(controls.target).normalize().add(new THREE.Vector3(0.3, -0.2, 0.5)); key.target.position.copy(controls.target); }
    renderer.render(scene, camera);
    const q = camera.quaternion;
    camQuat = [q.x, q.y, q.z, q.w];
    if (app.measure.pts.length) {
      labels = measureLabels();
    } else if (labels.length) labels = [];
  }

  function measureLabels() {
    const pts = app.measure.pts;
    if (!pts.length || !app.measure.text) return [];
    let p;
    if (pts.length >= 2) p = pts[0].map((v, i) => (v + pts[1][i]) / 2); else p = pts[0];
    const v = new THREE.Vector3(...p).project(camera);
    return [{ x: ((v.x + 1) / 2) * size.w, y: ((1 - v.y) / 2) * size.h, text: app.measure.text }];
  }

  // ---- interaction ----
  function ndc(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1, px: e.clientX - r.left, py: e.clientY - r.top };
  }
  function rayHit(e) {
    const n = ndc(e);
    raycaster.setFromCamera({ x: n.x, y: n.y }, camera);
    const hits = raycaster.intersectObjects(bodies.map((b) => b.mesh), false);
    if (!hits.length) return null;
    const h = hits[0];
    const b = bodies.find((x) => x.mesh === h.object);
    const tri = b.triMap ? b.triMap[h.faceIndex] : h.faceIndex;
    return { point: h.point, body: b, tri, face: b.an.faces[b.an.triFace[tri]] };
  }
  function screenOf(p) {
    const v = new THREE.Vector3(p[0], p[1], p[2]).project(camera);
    return { x: ((v.x + 1) / 2) * size.w, y: ((1 - v.y) / 2) * size.h, z: v.z };
  }
  function nearestChain(px, py, maxPx = 9) {
    let best = null, bd = maxPx;
    for (const c of chainsCache) {
      const ch = c.chain;
      const n = ch.pts.length;
      for (let i = 0; i < (ch.closed ? n : n - 1); i++) {
        const a = screenOf(ch.pts[i]), b = screenOf(ch.pts[(i + 1) % n]);
        const dx = b.x - a.x, dy = b.y - a.y;
        const l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2));
        const d = Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
        if (d < bd) { bd = d; best = c; }
      }
    }
    return best;
  }
  function snapVertex(px, py, maxPx = 12) {
    let best = null, bd = maxPx;
    for (const c of chainsCache) {
      for (const p of c.chain.pts) {
        const s = screenOf(p);
        const d = Math.hypot(s.x - px, s.y - py);
        if (d < bd) { bd = d; best = p; }
      }
    }
    return best;
  }

  let down = null;
  function onDown(e) { down = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button }; }
  function onUp(e) {
    if (!down || e.button !== 0) { down = null; return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 4 || app.mode === 'sketch') return;
    onClick(e);
  }
  function chainRef(ch) { return { p: ch.p.map((v) => +v.toFixed(4)), q: ch.q.map((v) => +v.toFixed(4)), len: +ch.len.toFixed(4) }; }
  function onClick(e) {
    const pk = app.pick;
    const n = ndc(e);
    if (pk && pk.kind === 'face') {
      const h = rayHit(e);
      if (h) pk.cb({ normal: h.face.normal, centroid: h.face.centroid, area: h.face.area, bodyId: h.body.id });
      else app.toast('No face there. Click on the solid.', 'info', 2000);
      return;
    }
    if (pk && pk.kind === 'edges') {
      const c = nearestChain(n.px, n.py);
      if (c) app.toggleEdge(pk.featId, chainRef(c.chain));
      return;
    }
    if (pk && pk.kind === 'measure') {
      if (pk.mode === 'edge') {
        const c = nearestChain(n.px, n.py);
        if (!c) { app.toast('Click on an edge of the model.', 'info', 2000); return; }
        const ch = c.chain;
        let text;
        if (ch.closed) {
          const cen = ch.p;
          const rs = ch.pts.map((p) => Math.hypot(p[0] - cen[0], p[1] - cen[1], p[2] - cen[2]));
          const r = rs.reduce((a, b) => a + b, 0) / rs.length;
          const dev = Math.max(...rs.map((v) => Math.abs(v - r))) / r;
          text = dev < 0.02 ? `⌀ ${(2 * r).toFixed(3)}  R ${r.toFixed(3)}  (loop length ${ch.len.toFixed(3)})` : `closed edge loop, length ${ch.len.toFixed(3)}`;
        } else text = ch.straight ? `edge length ${ch.len.toFixed(3)} mm` : `edge chain length ${ch.len.toFixed(3)} mm`;
        app.measure = { pts: [ch.pts[0], ch.pts[ch.pts.length - 1]], text };
        return;
      }
      let p = snapVertex(n.px, n.py);
      if (!p) { const h = rayHit(e); if (h) p = [h.point.x, h.point.y, h.point.z]; }
      if (!p) return;
      let pts = app.measure.pts.length >= 2 ? [] : app.measure.pts.slice();
      pts.push(p);
      let text = 'Click the second point';
      if (pts.length === 2) {
        const d = pts[1].map((v, i) => v - pts[0][i]);
        text = `d ${Math.hypot(...d).toFixed(3)} mm   Δx ${d[0].toFixed(2)}  Δy ${d[1].toFixed(2)}  Δz ${d[2].toFixed(2)}`;
      }
      app.measure = { pts, text };
    }
  }
  function onMove(e) {
    if (app.mode === 'sketch') return;
    const pk = app.pick;
    const n = ndc(e);
    if (!pk) { hoverText = ''; return; }
    if (pk.kind === 'face') {
      const h = rayHit(e);
      const nf = h ? { bodyId: h.body.id, face: h.face } : null;
      if ((nf && nf.face) !== (hoverFace && hoverFace.face)) { hoverFace = nf; updatePickOverlay(); }
      hoverText = h ? `Face · area ${h.face.area.toFixed(1)} mm²` : '';
    } else if (pk.kind === 'edges' || (pk.kind === 'measure' && pk.mode === 'edge')) {
      const c = nearestChain(n.px, n.py);
      const nc = c ? c.chain : null;
      if (nc !== hoverChain) { hoverChain = nc; updatePickOverlay(); }
      hoverText = nc ? `${nc.convex ? 'Convex' : 'Concave'} edge · length ${nc.len.toFixed(2)} mm${nc.closed ? ' (loop)' : ''}` : '';
    } else hoverText = '';
  }

  onMount(() => {
    if (!initGL()) return;
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    loop();
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('wheel', request);
    window.__vp = { fit: () => fitView(null), get bodies() { return bodies; }, get camera() { return camera; } };
    return () => { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); };
  });

  $effect(() => {
    app.resultRev; app.section.on; app.section.axis; app.section.offset; app.section.flip; app.viewOpts.edges; app.viewOpts.wire; app.mode;
    untrack(() => { if (renderer) rebuildBodies(); });
  });
  $effect(() => {
    app.rev; app.viewOpts.sketches; app.selId; app.resultRev;
    untrack(() => { if (renderer) updateSketches(); });
  });
  $effect(() => {
    app.pick; app.rev;
    untrack(() => { hoverFace = null; hoverChain = null; hoverText = ''; if (renderer) updatePickOverlay(); });
  });
  $effect(() => {
    app.measure;
    untrack(() => { if (renderer) updateMeasureOverlay(); });
  });
  $effect(() => {
    const c = app.viewCmd;
    untrack(() => runView(c));
  });
  $effect(() => {
    app.viewOpts.ortho; app.mode;
    untrack(() => { if (renderer && app.mode !== 'sketch') applyProjection(); });
  });
  $effect(() => {
    app.viewOpts.grid;
    untrack(() => { gridGroup.visible = app.viewOpts.grid; request(); });
  });
  $effect(() => {
    app.sketchView; app.mode; app.resultRev;
    untrack(() => { if (renderer && app.mode === 'sketch') applySketchCamera(); });
  });
  let prevMode = 'model';
  $effect(() => {
    const m = app.mode;
    untrack(() => {
      if (!renderer) return;
      controls.enabled = m !== 'sketch';
      if (m === 'model' && prevMode === 'sketch') { applyProjection(); if (camera === persp) { persp.up.set(0, 0, 1); persp.lookAt(controls.target); } fitView(null); }
      prevMode = m;
    });
  });
  // fit on first result
  let fitted = false;
  $effect(() => {
    app.resultRev;
    untrack(() => { if (renderer && !fitted && app.result && app.result.bodies.length) { fitted = true; setTimeout(() => fitView(new THREE.Vector3(...VIEWS.iso)), 0); } });
  });

  // exposed for the section slider range
  export function bbox() { return sceneBox; }
</script>

<div class={['vp', { 'sketching': app.mode === 'sketch' }]} bind:this={host}>
  <canvas bind:this={canvas} data-testid="viewport-canvas"></canvas>
  {#if glError}
    <div class="glerr"><b>3D view unavailable</b><p>{glError}</p></div>
  {/if}
  {#each labels as l}
    <div class="mlabel" style="left:{l.x}px;top:{l.y}px">{l.text}</div>
  {/each}
  {#if app.mode !== 'sketch'}
    <ViewCube quat={camQuat} />
  {/if}
  {#if app.pick && app.mode !== 'sketch'}
    <div class="pickbar">
      <span>{app.pick.hint}</span>
      {#if app.pick.kind === 'measure'}
        <button class={[{ 'on': app.pick.mode !== 'edge' }]} onclick={() => { app.pick = { ...app.pick, mode: 'point', hint: 'Click two points (vertices snap) to measure' }; app.measure = { pts: [], text: '' }; }}>Point–point</button>
        <button class={[{ 'on': app.pick.mode === 'edge' }]} onclick={() => { app.pick = { ...app.pick, mode: 'edge', hint: 'Click an edge to get its length, diameter or radius' }; app.measure = { pts: [], text: '' }; }}>Edge / Ø</button>
      {/if}
      <button onclick={() => { app.cancelPick(); app.measure = { pts: [], text: '' }; }}>{app.pick.kind === 'edges' ? 'Done' : 'Cancel'}</button>
    </div>
  {/if}
  {#if hoverText && app.mode !== 'sketch'}<div class="hover">{hoverText}</div>{/if}
</div>

<style>
  .vp { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 35%, #2b4258 0%, #182736 55%, #101b26 100%); overflow: hidden; }
  .vp.sketching { background: radial-gradient(ellipse at 50% 35%, #223447 0%, #162330 70%, #111c27 100%); }
  canvas { display: block; touch-action: none; outline: none; }
  .glerr { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; padding: 40px; color: #ffcc80; }
  .mlabel { position: absolute; transform: translate(-50%, -140%); background: #0f1a24ee; color: #ffe082; border: 1px solid #ffd54f88; padding: 3px 8px; border-radius: 4px; font-size: 12px; pointer-events: none; white-space: nowrap; }
  .pickbar { position: absolute; top: 12px; left: 50%; transform: translateX(-50%); background: #0f1a24ee; border: 1px solid #ffa72688; color: #ffe0b2; padding: 6px 10px; border-radius: 6px; display: flex; gap: 8px; align-items: center; font-size: 13px; z-index: 5; }
  .pickbar button { background: #26394b; border: 1px solid #3f5a73; color: #e6eef5; padding: 3px 9px; border-radius: 4px; cursor: pointer; }
  .pickbar button.on { background: #ff9800; color: #1b1000; border-color: #ff9800; }
  .hover { position: absolute; left: 12px; bottom: 12px; background: #0f1a24dd; color: #cfe3f3; padding: 3px 8px; border-radius: 4px; font-size: 12px; pointer-events: none; }
</style>
