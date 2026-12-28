<!--
  Viewport: the canvas, the render engine and the camera controls.
  Mouse: drag looks (fly) or orbits (orbit); right drag, middle drag or Shift+drag pans; wheel zooms; double-click focuses.
  Keys: W A S D move, R F up and down, Q E roll, Shift is faster. Touch: one finger looks or orbits, two fingers pinch and pan.
-->
<script>
  import {onMount} from "svelte";
  import {app} from "../store.svelte.js";
  import {session, handles, notify} from "../session.svelte.js";
  import {commit} from "../history.svelte.js";
  import {Engine} from "../engine/engine.js";
  import {createRenderer} from "../engine/backends.js";
  import {orbit, look, basis, add, sub, mul, quatMul, quatAxisAngle, normalizeQuat, length} from "../engine/camera.js";
  import {cancelFly, surfaceDistance, pause} from "../actions.svelte.js";
  import {isTyping} from "../aviary/javascript/commands.js";

  let canvas, host, wrap, alive = true;  // alive: false once the view is removed, so a renderer still starting is dropped
  let engine;

  /** Radians of turn per pixel of drag, as a share of the canvas height: a full height drags half a turn. */
  const TURN_PER_HEIGHT = Math.PI;
  /** Wheel: fraction of the distance moved per 100 wheel units. */
  const WHEEL_STEP = 0.15;
  /** One zoom step never covers more than this share of the distance, so a fast wheel cannot jump through the surface. */
  const MAX_ZOOM_STEP = 0.9;
  /** Fly speed boost while Shift is held. */
  const BOOST = 4;
  /** Roll speed in radians per second. */
  const ROLL_RATE = 1.2;
  /** Quiet time after the last wheel tick or key release before the move counts as one undo step. */
  const SETTLE_MS = 500;
  /** Smallest distance to a surface the camera may approach: finer than this, float32 positions cannot tell points apart. */
  const PRECISION_FLOOR = 6e-6;
  /** A pointer that moves less than this many pixels between down and up is a click. */
  const CLICK_SLOP = 4;
  /** Throttle for status-bar updates in milliseconds. */
  const STATS_MS = 120;

  const keys = new Set();
  let pointers = new Map(), gesture = null, lastStats = 0, settleTimer = 0, flyLast = 0, warned = false;

  const camera = () => app.scene.camera;

  /** Query. Distance the orbit turns around: the surface in view (set when the drag started). */
  const pivotDistance = () => camera().pivot > 0 ? camera().pivot : 1;

  /** Command. Counts an interaction as one undo step after it has been quiet for a moment. */
  function settleSoon() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(commit, SETTLE_MS);
  }

  /** Query. Whether this pointer should pan instead of turn. */
  const wantsPan = event => event.button === 1 || event.button === 2 || event.shiftKey || (gesture?.pan ?? false);

  /** Command. Turns the camera by a pointer movement. @param {number} dx - Pixels right @param {number} dy - Pixels down */
  function turn(dx, dy) {
    const height = canvas.getBoundingClientRect().height;
    const yaw = -dx / height * TURN_PER_HEIGHT, pitch = -dy / height * TURN_PER_HEIGHT;
    if (camera().mode === "orbit") {
      const next = orbit({pos: camera().pos, quat: camera().quat}, pivotDistance(), yaw, pitch);
      camera().pos = next.pos; camera().quat = next.quat;
    } else {
      camera().quat = look(camera().quat, yaw, pitch);
    }
  }

  /** Command. Slides the camera sideways and up by a pointer movement, at the speed of the scene under it. */
  function pan(dx, dy) {
    const box = canvas.getBoundingClientRect();
    const scale = 2 * Math.tan(app.scene.n.fov * Math.PI / 360) * pivotDistance() / box.height;
    const {right, up} = basis(camera().quat);
    camera().pos = add(camera().pos, add(mul(right, -dx * scale), mul(up, dy * scale)));
  }

  /** Command. Moves toward (positive) or away from the pivot by a fraction of the distance, never past the precision floor. */
  function zoom(rawAmount) {
    const amount = Math.min(rawAmount, MAX_ZOOM_STEP);
    const {fwd} = basis(camera().quat);
    const distance = camera().mode === "orbit" ? pivotDistance() : Math.max(surfaceDistance(), PRECISION_FLOOR);
    if (amount > 0 && surfaceDistance() * (1 - amount) < PRECISION_FLOOR) { warnPrecision(); return; }
    const step = distance * amount;
    camera().pos = add(camera().pos, mul(fwd, step));
    if (camera().mode === "orbit") camera().pivot = Math.max(distance - step, PRECISION_FLOOR);
  }

  /** Command. Says once per approach that float32 cannot go closer. */
  function warnPrecision() {
    if (warned) return;
    warned = true;
    notify("Precision limit: 32-bit numbers cannot place the camera any closer to this surface. Back away, or pick a fractal with endless zoom.");
  }

  function down(event) {
    cancelFly(); pause();
    canvas.focus();
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY});
    if (pointers.size === 1) {
      gesture = {pan: event.button === 1 || event.button === 2 || event.shiftKey, moved: false};
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      gesture = {pinch: true, distance: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2};
    }
  }

  function move(event) {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const dx = event.clientX - previous.x, dy = event.clientY - previous.y;
    previous.x = event.clientX; previous.y = event.clientY;
    if (gesture?.pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      if (gesture.distance > 0) zoom(1 - gesture.distance / distance);
      pan(cx - gesture.cx, cy - gesture.cy);
      Object.assign(gesture, {distance, cx, cy});
      return;
    }
    if (pointers.size !== 1 || !gesture) return;
    if (!gesture.moved && Math.hypot(event.clientX - previous.startX, event.clientY - previous.startY) > CLICK_SLOP) {
      gesture.moved = true;
      const hit = handles.engine?.probeResult.hitT;  // the orbit pivot is set when a drag really starts, so a plain click changes nothing and leaves no undo step
      if (camera().mode === "orbit" && hit > 0) camera().pivot = hit;
    }
    if (wantsPan(event)) pan(dx, dy); else turn(dx, dy);
  }

  function up(event) {
    const had = pointers.delete(event.pointerId);
    if (!had) return;
    if (pointers.size === 0) { gesture = null; warned = false; commit(); }
    else gesture = null;
  }

  function wheel(event) {
    event.preventDefault();
    cancelFly(); pause();
    const unit = event.deltaMode === 1 ? 33 : 1;
    zoom(-event.deltaY * unit / 100 * WHEEL_STEP);
    settleSoon();
  }

  /** Command. Double-click sets the focus distance to the surface under the pointer. */
  async function dblclick(event) {
    const box = canvas.getBoundingClientRect();
    const hit = await engine.probeAt(app.scene, event.clientX - box.left, event.clientY - box.top);
    if (hit.hitT > 0) {
      app.scene.n.focus = hit.hitT;
      if (camera().mode === "orbit") camera().pivot = hit.hitT;
      notify(`Focus set to ${hit.hitT.toPrecision(3)}.`);
      commit();
    }
  }

  const KEYS = {KeyW: "forward", KeyS: "back", KeyA: "left", KeyD: "right", KeyR: "up", KeyF: "down", KeyQ: "rollLeft", KeyE: "rollRight"};

  function keydown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
    const action = KEYS[event.code];
    if (!action) return;
    if (event.target.closest?.("dialog[open]")) return;
    keys.add(action);
    if (!flyLast) { cancelFly(); pause(); }
    event.preventDefault();
  }

  function keyup(event) {
    const action = KEYS[event.code];
    if (action && keys.delete(action) && keys.size === 0) { warned = false; settleSoon(); }
  }

  /** Command. Moves the camera for the keys held, at a speed that follows the distance to the nearest surface. */
  function flyStep(now) {
    requestAnimationFrame(flyStep);
    const dt = flyLast ? Math.min((now - flyLast) / 1000, 0.1) : 0;
    flyLast = now;
    if (!keys.size || !dt) return;
    const shift = keyShift ? BOOST : 1;
    const {right, up, fwd} = basis(camera().quat);
    const d = Math.max(surfaceDistance(), PRECISION_FLOOR);
    const speed = d * app.settings.flySpeed * shift * dt;
    let move = [0, 0, 0];
    if (keys.has("forward")) move = add(move, mul(fwd, speed));
    if (keys.has("back")) move = sub(move, mul(fwd, speed));
    if (keys.has("right")) move = add(move, mul(right, speed));
    if (keys.has("left")) move = sub(move, mul(right, speed));
    if (keys.has("up")) move = add(move, mul(up, speed));
    if (keys.has("down")) move = sub(move, mul(up, speed));
    if (length(move) > 0 && surfaceDistance() - length(move) < PRECISION_FLOOR && keys.has("forward")) { warnPrecision(); move = [0, 0, 0]; }
    camera().pos = add(camera().pos, move);
    if (camera().mode === "orbit") camera().pivot = Math.max(pivotDistance() - dot3(move, fwd), PRECISION_FLOOR);
    const roll = (keys.has("rollRight") ? 1 : 0) - (keys.has("rollLeft") ? 1 : 0);
    if (roll) camera().quat = normalizeQuat(quatMul(camera().quat, quatAxisAngle([0, 0, -1], roll * ROLL_RATE * dt)));
  }
  let keyShift = false;
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  /**
   * Command. Makes a new canvas inside the host and wires the pointer, wheel and keyboard handlers to it. A canvas keeps
   * the kind of context it first made (WebGL or WebGPU), so a change of renderer needs a new one.
   *
   * @returns {HTMLCanvasElement}
   */
  function freshCanvas() {
    const next = document.createElement("canvas");
    next.className = "fractal-canvas";
    next.tabIndex = 0;
    next.setAttribute("aria-label", "Fractal view. Drag to turn, scroll to zoom, W A S D to move.");
    const listeners = {pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, dblclick: dblclick, contextmenu: event => event.preventDefault()};
    for (const [type, listener] of Object.entries(listeners)) next.addEventListener(type, listener);
    next.addEventListener("wheel", wheel, {passive: false});  // the wheel zooms the fractal, so it must be able to stop the page scrolling
    host.replaceChildren(next);
    canvas = next;
    return next;
  }

  /** Command. Starts the renderer. A failure is shown on the canvas in plain words. */
  async function startEngine() {
    const retry = async () => freshCanvas();
    try {
      const {renderer, note, canvas: used} = await createRenderer(canvas, app.settings.backend, retry);
      if (!alive) { renderer.destroy(); return; }
      canvas = used;
      handles.canvas = used;
      session.backend = renderer.kind;
      session.backendNote = note;
      engine = new Engine(used, {getScene: () => app.scene, getSettings: () => app.settings, onStats: stats => {
        const now = performance.now();
        const finished = stats.samples >= app.settings.samples;  // the last sample is the last report: throttling it would freeze the readout at a partial count
        if (!finished && now - lastStats < STATS_MS && stats.samples > 1) return;
        lastStats = now;
        app.stats = {...stats};
      }});
      handles.engine = engine;
      await engine.start(renderer);
      session.loading = false;
      if (note) notify(note);
    } catch (error) {
      session.fatal = error.message;
      session.loading = false;
      throw error;
    }
  }

  /** Command. Starts over on a fresh canvas (a canvas keeps the kind of context it first made), for a changed renderer choice. */
  async function restart() {
    engine?.stop();
    handles.engine = null;
    session.loading = true; session.fatal = "";
    freshCanvas();
    startEngine();
  }

  onMount(() => {
    handles.restart = restart;
    freshCanvas();
    const track = event => { keyShift = event.shiftKey; };
    window.addEventListener("keydown", track, true);
    window.addEventListener("keyup", track, true);
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    const raf = requestAnimationFrame(flyStep);
    startEngine();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", track, true);
      window.removeEventListener("keyup", track, true);
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      engine?.stop();
      handles.engine = null;
    };
  });
</script>

<div class="viewport" bind:this={wrap}>
  <div class="canvas-host" bind:this={host}></div>
  {#if app.scene.camera.mode === "fly"}<span class="crosshair" aria-hidden="true"></span>{/if}
  {#if session.loading}<div class="veil" role="status">Compiling shaders…</div>{/if}
  {#if session.fatal}<div class="veil error" role="alert"><p>The fractal view could not start.</p><p class="detail">{session.fatal}</p></div>{/if}
</div>
