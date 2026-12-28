<!--
  The 3D view of Penguin CAD (three.js). Fills its parent. Draws kernel bodies with studio lighting and crisp edges,
  sketches and planes in 3D, a fading ground grid, a section plane with filled caps, a measure tool and a view cube.
  Renders on demand only. API (props, callbacks, methods) is documented in agents/.scratchpad/cad/SPEC.md (viewport).
-->
<script>
  import {onMount, untrack} from "svelte";
  import * as THREE from "three";
  import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
  import {LineSegments2} from "three/examples/jsm/lines/LineSegments2.js";
  import {LineSegmentsGeometry} from "three/examples/jsm/lines/LineSegmentsGeometry.js";
  import {LineMaterial} from "three/examples/jsm/lines/LineMaterial.js";
  import * as cam from "./camera.js";
  import {readPalette, watchTheme} from "./theme.js";
  import {createGrid, themeGrid, updateGrid} from "./grid.js";
  import {buildBody, disposeBody, styleBody, faceIdOfTriangle, edgeCandidates} from "./bodies.js";
  import {createCap, updateCap, sectionPlane, createOutline, updateOutline} from "./section.js";
  import {buildOverlay, updateDashes, buildPlane, stylePlane, frameToWorld} from "./overlays.js";
  import {measureItems} from "./measure.js";
  import {createViewCube, themeViewCube, orientViewCube, pickViewCube, hoverViewCube, disposeViewCube} from "./viewcube.js";

  const ANIMATION_MS = 480;  // standard views, fit, sketch lock: long enough to follow, short enough not to wait
  const CLICK_SLOP_PX = 4;  // a press that moves less than this is a click, not a drag
  const ORBIT_RAD_PER_PX = 0.0085;  // about 370 px of drag turns the view half round
  const WHEEL_ZOOM_PER_PX = 0.0016;  // one mouse wheel notch (100 px) zooms by about 15%
  const PINCH_ZOOM_PER_PX = 0.012;  // trackpad pinch deltas are small; this makes pinch track the fingers
  const LINE_PX = 16;  // a wheel "line" (deltaMode 1) in pixels, as browsers scroll text
  const MOUSE_WHEEL_MIN_STEP = 40;  // integer vertical-only deltas at least this big come from a notched mouse wheel, not a trackpad (whose deltas are small or fractional): a wheel zooms, a trackpad two-finger scroll pans
  const EDGE_PICK_PX = 6;  // an edge within this many pixels of the pointer is picked before the face under it
  const VERTEX_PICK_PX = 9;  // measure mode snaps to an edge end this close
  const OCCLUSION_TOLERANCE_PX = 2.5;  // an edge point this close (in pixels of depth) behind the surface still counts as visible
  const EMPTY_RADIUS = 60;  // an empty scene frames a 120 mm region around the origin
  const ENVIRONMENT_INTENSITY = 0.85;  // the soft studio room; the key light adds shape on top
  const KEY_LIGHT_INTENSITY = 1.6;  // the camera-attached key light from the upper left
  const KEY_LIGHT_DIRECTION = [-0.55, 0.9, 0.75];  // camera space (right, up, back): light from upper left, in front
  const Z_AXIS_VIEW_FRACTION = 0.3;  // the Z axis line is this fraction of the view height long
  const AXIS_PX = 1.6;  // Z axis width, matching the grid's X and Y axes
  const MEASURE_PX = 2;  // measure dimension line width
  const MEASURE_POINT_PX = 7;  // measure end markers
  const VIEW_NAMES = ["front", "back", "top", "bottom", "left", "right", "iso"];
  const EMPTY_SELECTION = {faces: [], edges: [], bodies: []};

  let {
    bodies = [], bodyStyle = {}, overlays = [], planes = [], pickMode = "face+edge", selection = EMPTY_SELECTION,
    displayMode = "shaded-edges", projection = "perspective", section = null, lockedView = null, animate = true,
    showGrid = true, showAxes = true, onpick, onhover, onmeasure, onview,
  } = $props();

  let root, canvas, cubeEl, probe;
  let labels = $state([]);

  // three.js state lives outside Svelte's reactivity (proxies would slow every access)
  let renderer, scene, cameras, camera, grid, zAxis, keyLight, viewCube, outline, measureGroup, environment;
  let palette = null;
  let builtBodies = [];  // [{...buildBody(), cap}]
  let builtOverlays = [];
  let builtPlanes = [];
  let dashed = [];
  let contentBox = new THREE.Box3();
  let view = cam.viewState({target: new THREE.Vector3(), quaternion: new THREE.Quaternion(), height: 1, persp: 1},
    cam.STANDARD_VIEWS.iso.back);
  let anim = null;  // {from, to, start}
  let locked = null;  // the lockedView being shown
  let preLock = null;  // the free view to return to when the lock ends
  let size = {width: 1, height: 1};
  let cubeRect = {x: 0, y: 0, width: 0, height: 0};
  let frameRequest = 0, hoverRequest = 0;
  let drag = null;
  let pointer = null;  // last pointer position over the canvas (CSS px) and shift state, for hover
  let hover = null;  // current pick under the pointer
  let cubeHover = null;
  let measured = [];  // measure items
  let lastViewKey = "";
  let fittedOnce = false;
  let ready = false;

  /**
   * Pure function. A stable text key of any JSON-able value; reading it subscribes an $effect to every nested field.
   *
   * @param {any} value
   * @returns {string}
   *
   * @example keyOf({a: [1, 2]}) // '{"a":[1,2]}'
   */
  function keyOf(value) {
    return JSON.stringify(value) ?? "";
  }

  /** Command. Schedules one render on the next animation frame (render on demand). */
  function requestRender() {
    if (!frameRequest && ready) frameRequest = requestAnimationFrame(render);
  }

  /**
   * Query. Bounds of what the view shows (bodies that are not hidden, sketches, planes).
   *
   * @returns {THREE.Box3}
   */
  function visibleBounds() {
    const box = new THREE.Box3();
    for (const b of builtBodies) if (b.group.visible) box.union(b.mesh.geometry.boundingBox);
    for (const o of builtOverlays) box.expandByObject(o.group);
    for (const p of builtPlanes) box.expandByObject(p.group);
    return box;
  }

  /**
   * Query. Sphere around the content for near/far planes: the content, the empty-scene region and the grid's reach.
   *
   * @returns {THREE.Sphere}
   */
  function contentSphere() {
    const sphere = contentBox.isEmpty() ? new THREE.Sphere(new THREE.Vector3(), EMPTY_RADIUS) : contentBox.getBoundingSphere(new THREE.Sphere());
    return sphere.union(new THREE.Sphere(view.target.clone(), grid.material.uniforms.uFade.value));
  }

  /**
   * Command. Draws one frame: advances an animation, places the camera, the grid, the light and the labels, renders
   * the scene and the view cube, and reports a changed view through onview.
   *
   * @param {{cube?: boolean}} [options] - cube false leaves the view cube out (screenshots)
   */
  function render(options = {}) {
    frameRequest = 0;
    if (anim) {
      const t = Math.min(1, (performance.now() - anim.start) / ANIMATION_MS);
      view = t >= 1 ? cam.cloneState(anim.to) : cam.lerpState(anim.from, anim.to, cam.easeInOutCubic(t));
      if (t >= 1) anim = null; else requestRender();
    }
    const aspect = size.width / size.height;
    updateGrid(grid, view.target, view.height, {grid: showGrid && !locked, axes: showAxes && !locked});
    camera = cam.placeCamera(view, cameras, aspect, contentSphere());
    const {right, up, back} = cam.cameraBasis(view);
    const [kr, ku, kb] = KEY_LIGHT_DIRECTION;
    keyLight.position.copy(view.target).addScaledVector(right, kr).addScaledVector(up, ku).addScaledVector(back, kb);
    keyLight.target.position.copy(view.target);
    zAxis.visible = showAxes && !locked;
    zAxis.scale.setScalar(view.height * Z_AXIS_VIEW_FRACTION);
    updateDashes(dashed, view.height / size.height);
    renderer.setViewport(0, 0, size.width, size.height);
    renderer.clear();
    renderer.render(scene, camera);
    if (options.cube !== false && !locked) renderCube();
    updateLabels();
    const json = getCameraState();
    const key = keyOf(json);
    if (key !== lastViewKey) { lastViewKey = key; onview?.(json); }
  }

  /** Command. Draws the view cube into its corner of the canvas. */
  function renderCube() {
    if (!cubeRect.width) measureCube();  // the cube area was hidden (locked view) when last measured
    if (!cubeRect.width) return;
    const {x, y, width, height} = cubeRect;
    const bottom = size.height - y - height;  // WebGL viewports count from the bottom
    orientViewCube(viewCube, view.quaternion);
    renderer.setScissorTest(true);
    renderer.setViewport(x, bottom, width, height);
    renderer.setScissor(x, bottom, width, height);
    renderer.clearDepth();
    renderer.render(viewCube.scene, viewCube.camera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, size.width, size.height);
  }

  /**
   * Query. A world point in viewport CSS pixels.
   *
   * @param {number[]} p - [x, y, z]
   * @returns {{x: number, y: number, visible: boolean}}
   */
  function toScreen(p) {
    const v = new THREE.Vector3(...p).project(camera);
    return {x: (v.x + 1) / 2 * size.width, y: (1 - v.y) / 2 * size.height, visible: v.z > -1 && v.z < 1};
  }

  /** Command. Recomputes the HTML labels (plane names, measure text) for the current camera. */
  function updateLabels() {
    const next = [];
    for (const {plane, state} of builtPlanes) {
      const h = plane.size / 2;
      const at = toScreen(frameToWorld(plane.frame, -h, h));
      if (at.visible && plane.label) next.push({id: `plane:${plane.id}`, kind: `plane ${state}`, text: plane.label, x: at.x, y: at.y});
    }
    const result = measureItems(measured);
    if (result.label) {
      const at = toScreen(result.label);
      if (at.visible) next.push({id: "measure", kind: "measure", text: result.text, x: at.x, y: at.y});
    }
    if (keyOf(next) !== keyOf(labels)) labels = next;
  }

  /**
   * Command. Moves the view to a state, animated or at once.
   *
   * @param {Object} to - camera state
   * @param {boolean} animated
   */
  function goTo(to, animated) {
    if (animated) anim = {from: cam.cloneState(view), to: cam.cloneState(to), start: performance.now()};
    else { anim = null; view = cam.cloneState(to); }
    requestRender();
  }

  /**
   * Query. The state the view is heading to (the animation's end, else the current view).
   *
   * @returns {Object}
   */
  function destination() {
    return cam.cloneState(anim ? anim.to : view);
  }

  /** Command. Throws when the view is locked to a sketch (free-view methods would fight the sketch editor). */
  function assertFree() {
    if (locked) throw new Error("Viewport: the view is locked to a sketch (lockedView is set)");
  }

  // ---------- public methods ----------

  /**
   * Command. Turns the view to a standard view (animated), keeping the target and zoom.
   *
   * @param {"front"|"back"|"top"|"bottom"|"left"|"right"|"iso"} name
   */
  export function setView(name) {
    assertFree();
    const v = cam.STANDARD_VIEWS[name];
    if (!v) throw new Error(`Viewport.setView: unknown view "${name}" (use ${VIEW_NAMES.join(", ")})`);
    goTo(cam.viewState(destination(), v.back, v.up), animate);
  }

  /**
   * Command. Frames everything visible.
   *
   * @param {boolean} [animated=true]
   */
  export function fit(animated = true) {
    assertFree();
    const box = visibleBounds();
    const sphere = box.isEmpty() ? new THREE.Sphere(new THREE.Vector3(), EMPTY_RADIUS) : box.getBoundingSphere(new THREE.Sphere());
    goTo(cam.fitState(destination(), sphere, size.width / size.height), animated && animate);
  }

  /**
   * Query. The camera as plain JSON: {target, quaternion, height, projection}.
   *
   * @returns {Object}
   */
  export function getCameraState() {
    return cam.stateToJSON(view, view.persp > 0 ? "perspective" : "orthographic");
  }

  /**
   * Command. Restores a camera state from getCameraState (its projection is applied too).
   *
   * @param {Object} state
   * @param {boolean} [animated=false]
   */
  export function setCameraState(state, animated = false) {
    assertFree();
    goTo(cam.stateFromJSON(state), animated);
  }

  /**
   * Command. Animates to look straight at a frame (along −normal, yDir up), centred on its origin.
   *
   * @param {{origin: number[], xDir: number[], yDir: number[], normal: number[]}} frame
   */
  export function alignToFrame(frame) {
    assertFree();
    const to = cam.viewState(destination(), frame.normal, frame.yDir);
    to.target = new THREE.Vector3(...frame.origin);
    goTo(to, animate);
  }

  /**
   * Command. A PNG of the view without the view cube, on the background gradient (for project thumbnails).
   *
   * @returns {string} data URL
   */
  export function screenshot() {
    render({cube: false});
    const out = document.createElement("canvas");
    [out.width, out.height] = [canvas.width, canvas.height];
    const ctx = out.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 0, out.height);
    gradient.addColorStop(0, palette.sky.css);
    gradient.addColorStop(1, palette.floor.css);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0);  // same task as the render, so the WebGL drawing buffer is still intact
    requestRender();
    return out.toDataURL("image/png");
  }

  /** Command. Clears the measure tool. */
  export function clearMeasure() {
    setMeasured([]);
  }

  // ---------- building the scene from props ----------

  /**
   * Command. Replaces the body objects (disposing the old ones) and refits the first time bodies arrive.
   *
   * @param {Object[]} list - kernel bodies
   */
  function rebuildBodies(list) {
    for (const b of builtBodies) { scene.remove(b.group); disposeBody(b); b.cap.cap.geometry.dispose(); b.cap.cap.material.dispose(); b.cap.passes.forEach(p => p.material.dispose()); }
    builtBodies = (list ?? []).map((body, i) => {
      const built = buildBody(body);
      built.cap = createCap(built.mesh.geometry, i);
      built.group.add(built.cap.group);
      scene.add(built.group);
      return built;
    });
    measured = measured.filter(item => builtBodies.some(b => b.id === item.bodyId));
    hover = null;
    restyle();
    contentBox = visibleBounds();
    if (!builtBodies.length) fittedOnce = false;  // an empty scene frames itself again when its first body appears
    else if (!fittedOnce && !locked) { fittedOnce = true; fit(false); }
    requestRender();
  }

  /**
   * Query. Selection sets for one body: props selection plus measure items.
   *
   * @param {string} bodyId
   * @returns {{faces: Set<number>, edges: Set<number>, body: boolean}}
   */
  function selectionOf(bodyId) {
    const faces = new Set((selection?.faces ?? []).filter(f => f.bodyId === bodyId).map(f => f.faceId));
    const edges = new Set((selection?.edges ?? []).filter(e => e.bodyId === bodyId).map(e => e.edgeId));
    for (const item of measured) {
      if (item.bodyId !== bodyId) continue;
      if (item.kind === "face") faces.add(item.faceId);
      if (item.kind === "edge") edges.add(item.edgeId);
    }
    return {faces, edges, body: (selection?.bodies ?? []).includes(bodyId)};
  }

  /** Command. Applies styles, display mode, selection, hover and the section to every body, then redraws. */
  function restyle() {
    if (!palette) return;
    const plane = section?.enabled ? sectionPlane(section) : null;
    const clipping = plane ? [plane] : [];
    const capsOn = plane && (displayMode === "shaded-edges" || displayMode === "shaded");
    for (const b of builtBodies) {
      const style = bodyStyle?.[b.id] ?? {};
      const sel = selectionOf(b.id);
      styleBody(b, {
        palette, style, displayMode, selectedFaces: sel.faces, selectedEdges: sel.edges, bodySelected: sel.body, clipping,
        hoverFace: hover?.bodyId === b.id && hover.kind === "face" ? hover.faceId : null,
        hoverEdge: hover?.bodyId === b.id && hover.kind === "edge" ? hover.edgeId : null,
      });
      updateCap(b.cap, {plane: capsOn && !style.hidden ? plane : null, box: contentBox.isEmpty() ? visibleBounds() : contentBox,
        bodyColor: b.materials[0].color, palette, pixelRatio: renderer.getPixelRatio()});
    }
    updateOutline(outline, section, visibleBounds(), palette.accent.color);
    for (const p of builtPlanes) restylePlane(p);
    requestRender();
  }

  /**
   * Command. Colours one plane for its hover and selection state.
   *
   * @param {Object} p - built plane
   */
  function restylePlane(p) {
    p.state = p.plane.selected ? "selected" : (p.plane.hovered || (hover?.kind === "plane" && hover.planeId === p.plane.id)) ? "hovered" : "rest";
    stylePlane(p, p.state, palette);
  }

  /**
   * Command. Rebuilds the sketch overlays.
   *
   * @param {Object[]} list
   */
  function rebuildOverlays(list) {
    for (const o of builtOverlays) { scene.remove(o.group); o.dispose(); }
    builtOverlays = (list ?? []).map(overlay => {
      const built = buildOverlay(overlay, palette);
      scene.add(built.group);
      return built;
    });
    dashed = builtOverlays.flatMap(o => o.dashed);
    contentBox = visibleBounds();
    requestRender();
  }

  /**
   * Command. Rebuilds the selectable planes.
   *
   * @param {Object[]} list
   */
  function rebuildPlanes(list) {
    for (const p of builtPlanes) { scene.remove(p.group); p.dispose(); }
    builtPlanes = (list ?? []).map(plane => {
      const built = {...buildPlane(plane), plane, state: "rest"};
      scene.add(built.group);
      restylePlane(built);
      return built;
    });
    contentBox = visibleBounds();
    requestRender();
  }

  /**
   * Command. Rebuilds the measure lines and reports the result.
   *
   * @param {Object[]} items
   */
  function setMeasured(items) {
    measured = items;
    measureGroup.children.slice().forEach(child => { measureGroup.remove(child); child.geometry.dispose(); child.material.dispose(); });
    const result = measureItems(items);
    const segments = result.lines.flatMap(([a, b]) => [...a, ...b]);
    if (segments.length) {
      const line = new LineSegments2(new LineSegmentsGeometry().setPositions(segments), new LineMaterial({
        color: palette.accent.color, linewidth: MEASURE_PX, worldUnits: false, depthTest: false, transparent: true, toneMapped: false}));
      line.renderOrder = 8;
      const ends = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(segments, 3)),
        new THREE.PointsMaterial({color: palette.accent.color, size: MEASURE_POINT_PX, sizeAttenuation: false, depthTest: false,
          transparent: true, toneMapped: false}));
      ends.renderOrder = 9;
      measureGroup.add(line, ends);
    }
    restyle();
    onmeasure?.(result);
  }

  /** Command. Re-reads the theme colours and recolours everything. */
  function refreshTheme() {
    palette = readPalette(probe);
    themeGrid(grid, palette);
    zAxis.material.color.copy(palette.axisZ.color);
    themeViewCube(viewCube, palette, getComputedStyle(root).getPropertyValue("--font-label"));
    rebuildOverlays(untrack(() => overlays));
    setMeasured(measured);  // recolours the measure lines and restyles the bodies
  }

  // ---------- picking ----------

  /**
   * Query. A raycaster through a viewport pixel.
   *
   * @param {number} x - CSS px
   * @param {number} y
   * @returns {THREE.Raycaster}
   */
  function rayAt(x, y) {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2((x / size.width) * 2 - 1, -(y / size.height) * 2 + 1), camera);
    return raycaster;
  }

  /**
   * Query. The nearest visible body surface hit at a pixel (ignores the part a section cuts away), or null.
   *
   * @param {number} x
   * @param {number} y
   * @returns {{hit: Object, built: Object, faceId: number|null, ray: THREE.Ray}|null}
   */
  function surfaceHit(x, y) {
    const raycaster = rayAt(x, y);
    const plane = section?.enabled ? sectionPlane(section) : null;
    raycaster.firstHitOnly = !plane;  // three-mesh-bvh: only the nearest hit, unless hits on the cut-away side must be skipped
    const meshes = builtBodies.filter(b => b.group.visible).map(b => b.mesh);
    const hit = raycaster.intersectObjects(meshes, false).find(h => !plane || plane.distanceToPoint(h.point) >= 0);
    if (!hit) return null;
    const built = builtBodies.find(b => b.mesh === hit.object);
    return {hit, built, faceId: faceIdOfTriangle(built.faceGroups, built.faceStarts, hit.faceIndex), ray: raycaster.ray};
  }

  /**
   * Query. Whether a point on the model can be seen from the camera (not behind a surface).
   *
   * @param {THREE.Vector3} point
   * @returns {boolean}
   */
  function isVisible(point) {
    if (displayMode === "wireframe" || displayMode === "xray") return true;
    const at = toScreen(point.toArray());
    const found = surfaceHit(at.x, at.y);
    if (!found) return true;
    const depth = point.clone().sub(found.ray.origin).dot(found.ray.direction);
    return found.hit.distance >= depth - OCCLUSION_TOLERANCE_PX * cam.worldPerPixel(view, point, size.height);
  }

  /**
   * Query. The visible edge nearest the pointer within EDGE_PICK_PX, or null.
   *
   * @param {number} x
   * @param {number} y
   * @returns {{built: Object, edgeId: number, point: THREE.Vector3}|null}
   */
  function edgeAt(x, y) {
    const viewProjection = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
    const plane = section?.enabled ? sectionPlane(section) : null;
    const candidates = builtBodies.filter(b => b.group.visible)
      .flatMap(built => edgeCandidates(built, viewProjection, size.width, size.height, x, y, EDGE_PICK_PX).map(c => ({...c, built})))
      .filter(c => !plane || plane.distanceToPoint(c.point) >= 0)
      .sort((a, b) => a.distance - b.distance);
    return candidates.find(c => isVisible(c.point)) ?? null;
  }

  /**
   * Query. The visible edge end (vertex) nearest the pointer within VERTEX_PICK_PX, or null.
   *
   * @param {number} x
   * @param {number} y
   * @returns {{built: Object, point: THREE.Vector3}|null}
   */
  function vertexAt(x, y) {
    let best = null;
    for (const built of builtBodies) {
      if (!built.group.visible) continue;
      for (const info of built.edgeById.values()) {
        for (const p of [info.start, info.end]) {
          if (!p) continue;
          const at = toScreen(p);
          const d = Math.hypot(at.x - x, at.y - y);
          if (at.visible && d <= VERTEX_PICK_PX && (!best || d < best.d)) best = {built, point: new THREE.Vector3(...p), d};
        }
      }
    }
    return best && isVisible(best.point) ? best : null;
  }

  /**
   * Query. What a click at a pixel would pick in a pick mode: an object in the onpick format (without shiftKey), or null.
   *
   * @param {number} x
   * @param {number} y
   * @param {string} mode - a pickMode
   * @returns {Object|null}
   */
  function pickAt(x, y, mode) {
    if (mode === "none") return null;
    const base = {bodyId: null, faceId: null, edgeId: null, planeId: null, normal: null};
    if (mode === "plane") {
      const hit = rayAt(x, y).intersectObjects(builtPlanes.map(p => p.quad), false)[0];
      if (hit) {
        const p = builtPlanes.find(b => b.quad === hit.object).plane;
        return {...base, kind: "plane", planeId: p.id, point: hit.point.toArray(), normal: p.frame.normal, frame: p.frame};
      }
    }
    if (mode === "measure") {
      const vertex = vertexAt(x, y);
      if (vertex) return {...base, kind: "vertex", bodyId: vertex.built.id, point: vertex.point.toArray()};
    }
    if (mode === "edge" || mode === "face+edge" || mode === "measure") {
      const edge = edgeAt(x, y);
      if (edge) return {...base, kind: "edge", bodyId: edge.built.id, edgeId: edge.edgeId, point: edge.point.toArray(),
        info: edge.built.edgeById.get(edge.edgeId) ?? null};
      if (mode === "edge") return null;
    }
    const found = surfaceHit(x, y);
    if (!found || found.faceId == null) return null;
    const info = found.built.faceById.get(found.faceId) ?? null;
    if (mode === "plane" && info?.kind !== "plane") return null;
    const normal = info?.normal ?? (found.hit.normal ?? found.hit.face.normal).toArray();
    return {...base, kind: "face", bodyId: found.built.id, faceId: found.faceId, point: found.hit.point.toArray(), normal, info};
  }

  /**
   * Pure function. A short identity key of a pick (to tell whether the hover changed).
   *
   * @param {Object|null} pick
   * @returns {string}
   *
   * @example pickKey({kind: "face", bodyId: "f1", faceId: 3}) // "face:f1:3::"
   */
  function pickKey(pick) {
    return pick ? `${pick.kind}:${pick.bodyId ?? ""}:${pick.faceId ?? ""}:${pick.edgeId ?? ""}:${pick.planeId ?? ""}` : "";
  }

  /** Command. Updates the hover pick (and the view cube hover) for the last pointer position. */
  function updateHover() {
    hoverRequest = 0;
    if (!pointer || drag || locked) return;
    const {x, y} = pointer;
    const region = inCube(x, y) ? pickViewCube(viewCube, ((x - cubeRect.x) / cubeRect.width) * 2 - 1, -((y - cubeRect.y) / cubeRect.height) * 2 + 1) : null;
    if (keyOf(region) !== keyOf(cubeHover)) { cubeHover = region; hoverViewCube(viewCube, region); requestRender(); }
    canvas.style.cursor = region ? "pointer" : "";
    const next = region ? null : pickAt(x, y, pickMode);
    if (pickKey(next) === pickKey(hover)) return;
    hover = next;
    restyle();
    onhover?.(next && {...next, shiftKey: pointer.shiftKey});
  }

  // ---------- pointer input ----------

  /**
   * Query. Pointer position relative to the viewport, CSS px.
   *
   * @param {MouseEvent} e
   * @returns {{x: number, y: number}}
   */
  function local(e) {
    const r = canvas.getBoundingClientRect();
    return {x: e.clientX - r.left, y: e.clientY - r.top};
  }

  /**
   * Query. Whether a viewport pixel is on the view cube.
   *
   * @param {number} x
   * @param {number} y
   * @returns {boolean}
   */
  function inCube(x, y) {
    const r = cubeRect;
    return !locked && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
  }

  /**
   * Query. The world point a zoom at a pixel keeps fixed: the surface under it, else the point at the target's depth.
   *
   * @param {number} x
   * @param {number} y
   * @returns {THREE.Vector3}
   */
  function anchorAt(x, y) {
    const found = surfaceHit(x, y);
    if (found) return found.hit.point.clone();
    const {back} = cam.cameraBasis(view);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(back, view.target);
    return rayAt(x, y).ray.intersectPlane(plane, new THREE.Vector3()) ?? view.target.clone();
  }

  /** Command. Starts an orbit (left) or pan (right, middle, shift+left) drag. @param {PointerEvent} e */
  function onPointerDown(e) {
    if (locked) return;
    const mode = e.button === 0 && !e.shiftKey ? "orbit" : (e.button === 1 || e.button === 2 || e.button === 0) ? "pan" : null;
    if (!mode) return;
    e.preventDefault();
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    const {x, y} = local(e);
    const onCube = inCube(x, y);
    const anchor = onCube ? view.target.clone() : (surfaceHit(x, y)?.hit.point.clone() ?? view.target.clone());
    anim = null;
    drag = {mode, pointerId: e.pointerId, button: e.button, startX: x, startY: y, lastX: x, lastY: y, moved: false, anchor, onCube};
  }

  /** Command. Orbits or pans while dragging; otherwise schedules a hover update. @param {PointerEvent} e */
  function onPointerMove(e) {
    const {x, y} = local(e);
    pointer = {x, y, shiftKey: e.shiftKey};
    if (!drag || e.pointerId !== drag.pointerId) {
      if (!hoverRequest) hoverRequest = requestAnimationFrame(updateHover);
      return;
    }
    if (!drag.moved && Math.hypot(x - drag.startX, y - drag.startY) < CLICK_SLOP_PX) return;
    if (!drag.moved) { drag.moved = true; if (hover) { hover = null; restyle(); onhover?.(null); } }
    const dx = x - drag.lastX, dy = y - drag.lastY;
    [drag.lastX, drag.lastY] = [x, y];
    view = drag.mode === "orbit"
      ? cam.orbitState(view, drag.anchor, -dx * ORBIT_RAD_PER_PX, -dy * ORBIT_RAD_PER_PX)
      : cam.panState(view, dx, dy, cam.worldPerPixel(view, drag.anchor, size.height));
    requestRender();
  }

  /** Command. Ends a drag; a press that did not move is a click. @param {PointerEvent} e */
  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const wasClick = !drag.moved && drag.button === 0;
    const onCube = drag.onCube;
    drag = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (wasClick) click(local(e), e.shiftKey, onCube);
  }

  /**
   * Command. A click: a view cube region turns the view; in measure mode adds a measure item; else reports onpick.
   *
   * @param {{x: number, y: number}} at
   * @param {boolean} shiftKey
   * @param {boolean} onCube
   */
  function click({x, y}, shiftKey, onCube) {
    if (onCube) {
      const region = pickViewCube(viewCube, ((x - cubeRect.x) / cubeRect.width) * 2 - 1, -((y - cubeRect.y) / cubeRect.height) * 2 + 1);
      if (region) goTo(cam.viewState(destination(), region), animate);
      return;
    }
    if (pickMode === "none") return;
    const pick = pickAt(x, y, pickMode);
    if (pickMode === "measure") {
      if (!pick) return;
      const item = {kind: pick.kind, bodyId: pick.bodyId, faceId: pick.faceId, edgeId: pick.edgeId, point: pick.point,
        normal: pick.normal, info: pick.info ?? null};
      setMeasured(measured.length >= 2 ? [item] : [...measured, item]);
      return;
    }
    onpick?.({...(pick ?? {kind: "none", bodyId: null, faceId: null, edgeId: null, planeId: null, point: null, normal: null}), shiftKey});
  }

  /** Command. Double-click on the model: animate the orbit target to that point. @param {MouseEvent} e */
  function onDoubleClick(e) {
    if (locked) return;
    const {x, y} = local(e);
    if (inCube(x, y)) return;
    const found = surfaceHit(x, y);
    if (!found) return;
    goTo({...destination(), target: found.hit.point.clone()}, animate);
  }

  /**
   * Command. Wheel: a mouse wheel or a pinch (ctrl+wheel) zooms about the pointer; a trackpad two-finger scroll pans.
   *
   * @param {WheelEvent} e
   */
  function onWheel(e) {
    if (locked) return;
    e.preventDefault();
    anim = null;
    const {x, y} = local(e);
    const unit = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? size.height : 1;
    const dx = e.deltaX * unit, dy = e.deltaY * unit;
    const mouseWheel = e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL
      || (e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= MOUSE_WHEEL_MIN_STEP);
    if (e.ctrlKey || mouseWheel) {
      const factor = Math.exp(dy * (e.ctrlKey ? PINCH_ZOOM_PER_PX : WHEEL_ZOOM_PER_PX));
      view = cam.zoomState(view, anchorAt(x, y), factor);
    } else {
      view = cam.panState(view, -dx, -dy, cam.worldPerPixel(view, view.target, size.height));
    }
    requestRender();
  }

  /** Command. Escape clears the measure tool (unless typing in a field). @param {KeyboardEvent} e */
  function onKeyDown(e) {
    if (e.key !== "Escape" || pickMode !== "measure" || !measured.length) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable]")) return;
    clearMeasure();
  }

  /** Command. Measures the view cube area (its size comes from CSS tokens). */
  function measureCube() {
    const r = root.getBoundingClientRect(), c = cubeEl.getBoundingClientRect();
    cubeRect = {x: c.left - r.left, y: c.top - r.top, width: c.width, height: c.height};
  }

  /** Command. Follows the viewport size: canvas, cube rectangle, locked view. */
  function resize() {
    const r = root.getBoundingClientRect();
    size = {width: Math.max(r.width, 1), height: Math.max(r.height, 1)};  // a zero-size parent still needs a valid aspect
    renderer.setSize(size.width, size.height, false);
    measureCube();
    if (locked) applyLock(locked);
    render();  // at once: a resized canvas is blank until drawn
  }

  /**
   * Command. Enters, updates or leaves the locked sketch view.
   *
   * @param {{frame: Object, zoom: number, panX: number, panY: number}|null} lv
   */
  function applyLock(lv) {
    if (lv) {
      const target = cam.lockedState(lv.frame, lv, size.width, size.height);
      if (!locked) { preLock = destination(); goTo(target, animate); }
      else if (anim) anim.to = target;
      else view = target;
      locked = lv;
      if (hover) { hover = null; restyle(); }
    } else if (locked) {
      locked = null;
      goTo({...preLock, persp: projection === "orthographic" ? 0 : 1}, animate);
    }
    requestRender();
  }

  onMount(() => {
    renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, stencil: true});
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.localClippingEnabled = true;
    renderer.toneMapping = THREE.NeutralToneMapping;  // keeps body colours true while taming highlights
    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environment = environment;
    scene.environmentIntensity = ENVIRONMENT_INTENSITY;
    keyLight = new THREE.DirectionalLight(0xffffff, KEY_LIGHT_INTENSITY);
    scene.add(keyLight, keyLight.target);
    cameras = {perspective: new THREE.PerspectiveCamera(), orthographic: new THREE.OrthographicCamera()};
    camera = cameras.perspective;
    grid = createGrid();
    zAxis = new LineSegments2(new LineSegmentsGeometry().setPositions([0, 0, 0, 0, 0, 1]),
      new LineMaterial({linewidth: AXIS_PX, worldUnits: false, toneMapped: false}));
    outline = createOutline();
    measureGroup = new THREE.Group();
    scene.add(grid, zAxis, outline, measureGroup);
    viewCube = createViewCube();
    view = {...cam.fitState(view, new THREE.Sphere(new THREE.Vector3(), EMPTY_RADIUS), 1), persp: projection === "orthographic" ? 0 : 1};
    ready = true;
    refreshTheme();
    const fontLoad = getComputedStyle(root).getPropertyValue("--font-label");
    document.fonts.load(`16px ${fontLoad}`).then(() => { themeViewCube(viewCube, palette, fontLoad); requestRender(); });
    const stopTheme = watchTheme(() => { refreshTheme(); restyle(); });
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();
    const listeners = [
      [canvas, "pointerdown", onPointerDown], [canvas, "pointermove", onPointerMove], [canvas, "pointerup", onPointerUp],
      [canvas, "pointercancel", onPointerUp], [canvas, "dblclick", onDoubleClick], [canvas, "wheel", onWheel, {passive: false}],
      [canvas, "contextmenu", e => e.preventDefault()], [canvas, "mousedown", e => { if (e.button === 1) e.preventDefault(); }],  // no middle-click autoscroll
      [canvas, "pointerleave", () => { pointer = null; if (hover && !drag) { hover = null; restyle(); onhover?.(null); } if (cubeHover) { cubeHover = null; hoverViewCube(viewCube, null); requestRender(); } }],
      [window, "keydown", onKeyDown],
    ];
    for (const [target, type, fn, options] of listeners) target.addEventListener(type, fn, options);
    return () => {
      for (const [target, type, fn, options] of listeners) target.removeEventListener(type, fn, options);
      observer.disconnect();
      stopTheme();
      cancelAnimationFrame(frameRequest);
      cancelAnimationFrame(hoverRequest);
      ready = false;
      rebuildBodies([]);
      rebuildOverlays([]);
      rebuildPlanes([]);
      setMeasured([]);
      disposeViewCube(viewCube);
      [grid, zAxis, outline].forEach(o => { o.geometry.dispose(); o.material.dispose(); });
      environment.dispose();
      renderer.dispose();
    };
  });

  $effect(() => { const list = bodies; untrack(() => rebuildBodies(list)); });
  $effect(() => { keyOf(overlays); untrack(() => rebuildOverlays(overlays)); });
  $effect(() => { keyOf(planes); untrack(() => rebuildPlanes(planes)); });
  $effect(() => { keyOf([bodyStyle, selection, displayMode, section]); untrack(restyle); });
  $effect(() => { showGrid; showAxes; untrack(requestRender); });
  $effect(() => {
    const mode = pickMode;
    untrack(() => {
      if (mode !== "measure" && measured.length) setMeasured([]);
      if (hover) { hover = null; restyle(); }
    });
  });
  $effect(() => {
    const persp = projection === "orthographic" ? 0 : 1;
    untrack(() => { if (!locked && destination().persp !== persp) goTo({...destination(), persp}, animate); });
  });
  $effect(() => {
    const lv = lockedView && {frame: lockedView.frame, zoom: lockedView.zoom, panX: lockedView.panX, panY: lockedView.panY};
    keyOf(lv);
    untrack(() => applyLock(lv));
  });
</script>

<div class="viewport" class:locked={!!lockedView} bind:this={root}>
  <canvas bind:this={canvas} tabindex="-1" aria-label="3D view"></canvas>
  {#each labels as label (label.id)}
    <div class="label {label.kind}" style:transform="translate({label.x}px, {label.y}px)">{label.text}</div>
  {/each}
  <div class="cube" bind:this={cubeEl} hidden={!!lockedView} role="group" aria-label="View cube">
    {#each VIEW_NAMES as name (name)}
      <button type="button" class="sr-only" onclick={() => setView(name)}>{name} view</button>
    {/each}
  </div>
  <span class="probe" bind:this={probe} aria-hidden="true"></span>
</div>

<style>
  .viewport {
    /* the view's own colours, derived from the theme so every family and mode gets matching ones */
    --viewport-sky: var(--background);  /* top of the background gradient */
    --viewport-floor: var(--canvas);  /* bottom of the background gradient */
    --viewport-body: color-mix(in srgb, var(--muted) 62%, var(--panel));  /* a body with no colour of its own: calm and neutral */
    --viewport-edge: color-mix(in srgb, var(--canvas) 55%, black);  /* feature edges: darker than any body */
    --viewport-hover: var(--accent);  /* hovered faces and edges mix toward this */
    --viewport-sketch: var(--text);  /* sketch curves in 3D */
    --viewport-axis-x: #e0605a;  /* X axis: red, the CAD convention */
    --viewport-axis-y: #62b86a;  /* Y axis: green */
    --viewport-axis-z: #5b8fe0;  /* Z axis: blue */
    --viewport-grid-minor: color-mix(in srgb, var(--line) 60%, transparent);  /* minor grid lines stay in the background */
    --viewport-grid-major: color-mix(in srgb, var(--strong-line) 85%, transparent);
    --viewport-cap: var(--background);  /* section caps: the body colour mixed toward this, hatched in the body colour */
    --viewport-cube-size: calc(3 * var(--toolbar-step) + var(--line-width));  /* the view cube area spans three squares */
    --viewport-label-offset: var(--space-small);  /* a plane's name sits this far inside its corner */
    position: absolute;
    inset: var(--zero);
    overflow: hidden;
    background: linear-gradient(to bottom, var(--viewport-sky), var(--viewport-floor));
  }
  :global(:root[data-theme="light"]) .viewport {
    --viewport-edge: color-mix(in srgb, var(--text) 80%, black);  /* on light themes the text colour is already dark */
    --viewport-axis-x: #c9423b;  /* deeper axis colours read on a light grid */
    --viewport-axis-y: #3d9446;
    --viewport-axis-z: #3a6fc4;
  }
  canvas {
    position: absolute;
    inset: var(--zero);
    width: var(--full);
    height: var(--full);
    display: block;
    touch-action: none;
    outline: none;
  }
  .locked canvas {
    pointer-events: none;  /* sketch mode: the sketch editor on top owns the pointer */
  }
  .label {
    position: absolute;
    left: var(--zero);
    top: var(--zero);
    pointer-events: none;
    white-space: nowrap;
  }
  .label.measure {
    translate: -50% -50%;
    padding: var(--space-small) var(--text-inset);
    background: var(--raised);
    border: var(--line-width) solid var(--strong-line);
    color: var(--text);
    font-family: var(--font-code);
    font-size: var(--font-size-small);
    letter-spacing: normal;
  }
  .label.plane {
    translate: var(--viewport-label-offset) var(--viewport-label-offset);
    color: var(--muted);
    font-family: var(--font-label);
    font-size: var(--font-size-small);
    letter-spacing: var(--letter-spacing);
    text-transform: uppercase;
  }
  .label.plane.hovered, .label.plane.selected {
    color: var(--accent);
  }
  .cube {
    position: absolute;
    top: var(--zero);
    right: var(--zero);
    width: var(--viewport-cube-size);
    height: var(--viewport-cube-size);
    pointer-events: none;  /* drawn into the canvas; the canvas handles its clicks */
  }
  .sr-only {
    position: absolute;
    width: var(--line-width);
    height: var(--line-width);
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .probe {
    position: absolute;
    visibility: hidden;
  }
</style>
