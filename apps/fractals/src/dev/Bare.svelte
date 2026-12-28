<!--
  Dev-only page (?bare): the canvas and engine with no interface, for shader checks.
  URL: ?bare&fractal=menger&w=480&h=270&samples=4&cam=0,0,4&fov=50&iter=8&hybrid=...&backend=webgl2|webgpu|auto
  Sets window.fractalsDebug = {engine, app} so puppeteer can read statistics and change the scene.
-->
<script>
  import {onMount} from "svelte";
  import {Engine} from "../engine/engine.js";
  import {app} from "../store.svelte.js";
  import {createRenderer} from "../engine/backends.js";
  import {defaultScene, setFormula, cameraFacingOrigin} from "../engine/scene.js";

  let canvas;
  const q = new URLSearchParams(location.search);
  const width = Number(q.get("w") ?? 480), height = Number(q.get("h") ?? 270);

  onMount(async () => {
    let scene = setFormula(defaultScene(), "a", q.get("fractal") ?? "mandelbulb");
    if (q.get("b")) scene = setFormula(scene, "b", q.get("b"));
    if (q.get("hybrid")) { scene.hybridMode = Number(q.get("hybrid")); }
    if (q.get("iter")) scene.n.iterations = Number(q.get("iter"));
    if (q.get("fov")) scene.n.fov = Number(q.get("fov"));
    if (q.get("dist")) scene.camera = cameraFacingOrigin((q.get("dir") ?? "0.3,0.25,1").split(",").map(Number), Number(q.get("dist")));
    for (const [key, value] of q) {
      if (key.startsWith("n.")) scene.n[key.slice(2)] = Number(value);
      if (key.startsWith("pa.")) scene.pa[key.slice(3)] = Number(value);
      if (key.startsWith("pb.")) scene.pb[key.slice(3)] = Number(value);
    }
    if (q.get("pos")) scene.camera.pos = q.get("pos").split(",").map(Number);
    if (q.get("palette")) scene.palette = q.get("palette");
    app.scene = scene;
    app.settings.samples = Number(q.get("samples") ?? 4);
    app.settings.adaptive = false;
    app.settings.resolution = 1;
    app.settings.shadowSteps = Number(q.get("shadow") ?? 32);
    globalThis.shaderDebug = Number(q.get("dbg") ?? 0);
    try {
      const {renderer, note, canvas: used} = await makeRenderer(q.get("backend") ?? "webgl2");
      canvas = used;
      const engine = new Engine(canvas, {getScene: () => app.scene, getSettings: () => app.settings, onStats: stats => { app.stats = {...stats}; }});
      window.fractalsDebug = {engine, app, renderer, note};
      await engine.start(renderer);
    } catch (error) { window.fractalsError = String(error.message); throw error; }
  });

  /**
   * Command. Builds the renderer named by the `backend` URL parameter: "webgl2" (default), "webgpu" (no fallback,
   * so a failure shows), or "auto" (the app's own choice, with its fallback note).
   *
   * @param {string} backend - "webgl2", "webgpu" or "auto"
   * @returns {Promise<{renderer: object, note: string, canvas: HTMLCanvasElement}>}
   */
  async function makeRenderer(backend) {
    if (backend === "auto") {
      const retryCanvas = async () => { const next = document.createElement("canvas"); next.style.cssText = canvas.style.cssText; canvas.replaceWith(next); canvas = next; return next; };
      return createRenderer(canvas, "auto", retryCanvas);
    }
    const Backend = backend === "webgpu" ? (await import("../engine/gpu-renderer.js")).GPURenderer : (await import("../engine/gl-renderer.js")).GLRenderer;
    const renderer = new Backend(canvas);
    await renderer.ready;
    return {renderer, note: "", canvas};
  }
</script>

<canvas bind:this={canvas} style="width:{width}px;height:{height}px;display:block"></canvas>
<pre id="stats">{JSON.stringify(app.stats)}</pre>
