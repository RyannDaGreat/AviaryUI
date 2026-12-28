<script>
  // Dev test bench for engine/generators.js and engine/titles.js (?lab=Visuals). Renders every scene with a minimal
  // WebGL2 harness that follows the same shader contract as the compositor (generatorShaderSource), and every title
  // preset at a few times. Compile errors are logged with console.error and shown on the tile.
  // Query: gens=all|none|id,id|category   titles=all|none|id,id   t=2.5,6 (scene times)   tt=0.3,0.9,2.5,4.7 (title times)
  //        dur=5 (title clip length)   w=384&h=216 (tile size)   bg=<scene id> (title backdrop)   live=<scene id> (animate)
  //        <param>=<value> overrides a scene param (numbers; colours as r,g,b)
  // When every tile is drawn, window.__labDone = true (screenshot scripts wait for it).
  import {onMount} from "svelte";
  import {GENERATORS, generatorDefaults, generatorShaderSource} from "../engine/generators.js";
  import {TITLE_PRESETS, defaultTitle, drawTitle, fontsReady} from "../engine/titles.js";

  const DEFAULT_TILE = {w: 384, h: 216};  // small: headless SwiftShader renders slowly
  const DEFAULT_SCENE_TIMES = "2.5";
  const DEFAULT_TITLE_TIMES = "0.35,0.9,2.5,4.75";  // mid-in, just after in, hold, mid-out of a 5 s clip
  const DEFAULT_TITLE_DURATION = 5;  // seconds, the editor's still length

  const query = new URLSearchParams(location.search);
  const tile = {w: +(query.get("w") ?? DEFAULT_TILE.w), h: +(query.get("h") ?? DEFAULT_TILE.h)};
  const sceneTimes = (query.get("t") ?? DEFAULT_SCENE_TIMES).split(",").map(Number);
  const titleTimes = (query.get("tt") ?? DEFAULT_TITLE_TIMES).split(",").map(Number);
  const titleDuration = +(query.get("dur") ?? DEFAULT_TITLE_DURATION);

  /**
   * Pure function. The entries a selector picks: "all", "none", or a comma list of ids or categories.
   *
   * @example pick([{id: "a", category: "X"}, {id: "b", category: "Y"}], "Y").map(s => s.id) // ["b"]
   */
  function pick(entries, selector) {
    if (selector === "all") return entries;
    if (selector === "none") return [];
    const wanted = selector.split(",");
    return entries.filter(entry => wanted.includes(entry.id) || wanted.includes(entry.category));
  }

  const scenes = GENERATORS;
  const shownScenes = query.get("live") ? [] : pick(scenes, query.get("gens") ?? "all");
  const shownTitles = query.get("live") ? [] : pick(TITLE_PRESETS, query.get("titles") ?? "all");
  const liveScene = query.get("live") ? pick(scenes, query.get("live"))[0] : null;

  let sceneCanvases = $state({});
  let titleCanvases = $state({});
  let liveCanvas = $state();
  let notes = $state({});  // tile key -> text under the tile (ms or error)

  /**
   * Pure function. Scene params: defaults, overridden by query values of the same key.
   *
   * @example sceneParams({params: [{key: "speed", kind: "number", default: 1}]}, new URLSearchParams("speed=2")) // {speed: 2}
   */
  function sceneParams(scene, params) {
    const values = generatorDefaults(scene);
    for (const param of scene.params) {
      const raw = params.get(param.key);
      if (raw !== null) values[param.key] = param.kind === "color" ? raw.split(",").map(Number) : Number(raw);
    }
    return values;
  }

  /** Command. A WebGL2 harness: compiles scenes (cached) and draws one frame into its canvas. */
  function createHarness(canvas) {
    const gl = canvas.getContext("webgl2", {premultipliedAlpha: true, preserveDrawingBuffer: true});
    if (!gl) throw new Error("VisualsLab: WebGL2 unavailable");
    const vertex = compile(gl, gl.VERTEX_SHADER, "#version 300 es\nvoid main(){ vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(p, 0, 1); }", "vertex");
    const programs = new Map();
    const probe = new Uint8Array(4);
    function program(scene) {
      if (programs.has(scene.id)) return programs.get(scene.id);
      const fragment = compile(gl, gl.FRAGMENT_SHADER, generatorShaderSource(scene), scene.id);
      const prog = gl.createProgram();
      gl.attachShader(prog, vertex); gl.attachShader(prog, fragment); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`link ${scene.id}: ${gl.getProgramInfoLog(prog)}`);
      programs.set(scene.id, prog);
      return prog;
    }
    return {
      gl,
      /** Command. Draws scene at time t; returns the milliseconds the draw took (readPixels sync). */
      draw(scene, t, params, width, height) {
        canvas.width = width; canvas.height = height;
        const prog = program(scene);
        gl.viewport(0, 0, width, height);
        gl.useProgram(prog);
        gl.uniform1f(gl.getUniformLocation(prog, "uTime"), t);
        gl.uniform2f(gl.getUniformLocation(prog, "uResolution"), width, height);
        gl.uniform1f(gl.getUniformLocation(prog, "uSeed"), +(query.get("seed") ?? 0));
        for (const param of scene.params) {
          const location = gl.getUniformLocation(prog, `u_${param.key}`);
          const value = params[param.key];
          if (param.kind === "color") gl.uniform3f(location, ...value); else gl.uniform1f(location, +value);
        }
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        const begin = performance.now();
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);  // forces the draw to finish, so the time is real
        return performance.now() - begin;
      },
    };
  }

  /** Command. Compiles a shader; logs and throws the info log (with numbered source lines near the error) on failure. */
  function compile(gl, type, source, name) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source); gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const log = gl.getShaderInfoLog(shader);
    const lines = source.split("\n");
    const near = [...log.matchAll(/0:(\d+)/g)].map(match => +match[1]).slice(0, 3)
      .map(line => `${line}: ${lines[line - 1]}`).join("\n");
    console.error(`[VisualsLab] compile error in ${name}:\n${log}\n${near}`);
    throw new Error(`compile ${name}: ${log}`);
  }

  const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));

  /** Command. Draws every scene tile, one per animation frame so the page stays alive. */
  async function renderScenes(harness, glCanvas) {
    for (const scene of shownScenes) for (const t of sceneTimes) {
      const key = `${scene.id}@${t}`;
      try {
        const ms = harness.draw(scene, t, sceneParams(scene, query), tile.w, tile.h);
        const ctx = sceneCanvases[key].getContext("2d");
        ctx.clearRect(0, 0, tile.w, tile.h);
        ctx.drawImage(glCanvas, 0, 0);
        notes[key] = `${ms.toFixed(1)} ms`;
      } catch (error) {
        notes[key] = `ERROR ${error.message}`;
        console.error(`[VisualsLab] ${key}:`, error);
      }
      await nextFrame();
    }
  }

  /** Command. Draws every title tile (title over the optional backdrop scene). */
  async function renderTitles(harness, glCanvas) {
    await fontsReady();
    const backdrop = query.get("bg") ? pick(scenes, query.get("bg"))[0] : null;
    const layer = document.createElement("canvas");
    layer.width = tile.w; layer.height = tile.h;
    const layerCtx = layer.getContext("2d");
    for (const preset of shownTitles) for (const t of titleTimes) {
      const key = `${preset.id}@${t}`;
      const ctx = titleCanvases[key].getContext("2d");
      ctx.clearRect(0, 0, tile.w, tile.h);
      if (backdrop) { harness.draw(backdrop, t, generatorDefaults(backdrop), tile.w, tile.h); ctx.drawImage(glCanvas, 0, 0); }
      const begin = performance.now();
      drawTitle(layerCtx, defaultTitle(preset.id), t, titleDuration, tile.w, tile.h);
      notes[key] = `${(performance.now() - begin).toFixed(1)} ms`;
      ctx.drawImage(layer, 0, 0);
      await nextFrame();
    }
  }

  /** Command. Animates the live scene until the page closes. */
  function runLive(harness, glCanvas) {
    const params = sceneParams(liveScene, query);
    const begin = performance.now();
    const ctx = liveCanvas.getContext("2d");
    const loop = () => {
      const ms = harness.draw(liveScene, (performance.now() - begin) / 1000 + sceneTimes[0], params, tile.w, tile.h);
      ctx.clearRect(0, 0, tile.w, tile.h);
      ctx.drawImage(glCanvas, 0, 0);
      notes.live = `${ms.toFixed(1)} ms`;
      requestAnimationFrame(loop);
    };
    loop();
  }

  onMount(async () => {
    const glCanvas = document.createElement("canvas");
    const harness = createHarness(glCanvas);
    if (liveScene) { runLive(harness, glCanvas); return; }
    await renderScenes(harness, glCanvas);
    await renderTitles(harness, glCanvas);
    window.__labDone = true;
    console.log(`[VisualsLab] done: ${shownScenes.length} scenes, ${shownTitles.length} titles`);
  });
</script>

<div class="lab" style:--tile-w="{tile.w}px" style:--tile-h="{tile.h}px">
  {#if liveScene}
    <figure>
      <canvas bind:this={liveCanvas} width={tile.w} height={tile.h}></canvas>
      <figcaption>{liveScene.id} · {notes.live ?? ""}</figcaption>
    </figure>
  {/if}
  {#each shownScenes as scene (scene.id)}
    <section>
      <h2>{scene.name} <span>{scene.id} · {scene.category}</span></h2>
      <div class="row">
        {#each sceneTimes as t (t)}
          {@const key = `${scene.id}@${t}`}
          <figure>
            <canvas bind:this={sceneCanvases[key]} width={tile.w} height={tile.h}></canvas>
            <figcaption class:error={notes[key]?.startsWith("ERROR")}>t={t} · {notes[key] ?? "…"}</figcaption>
          </figure>
        {/each}
      </div>
    </section>
  {/each}
  {#each shownTitles as preset (preset.id)}
    <section>
      <h2>{preset.name} <span>{preset.id} · title</span></h2>
      <div class="row">
        {#each titleTimes as t (t)}
          {@const key = `${preset.id}@${t}`}
          <figure>
            <canvas class="title" bind:this={titleCanvases[key]} width={tile.w} height={tile.h}></canvas>
            <figcaption>t={t} · {notes[key] ?? "…"}</figcaption>
          </figure>
        {/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .lab {
    --lab-gap: 6px; --lab-pad: 8px; --lab-font: 12px; --lab-checker: 16px;
    --lab-checker-a: #3a3a3a; --lab-checker-b: #555; --lab-title-bg-top: #1d2633; --lab-title-bg-bottom: #3b2b3a;
    --lab-error: #ff6b6b;
    position: absolute; inset: 0; overflow: auto; padding: var(--lab-pad); background: var(--background); color: var(--text);
    font: var(--lab-font) "JetBrains Mono", monospace; display: flex; flex-wrap: wrap; gap: var(--lab-gap); align-content: flex-start;
  }
  section { display: flex; flex-direction: column; gap: var(--lab-gap); }
  h2 { margin: 0; font-size: var(--lab-font); font-weight: 600; }
  h2 span { opacity: 0.6; font-weight: 400; }
  .row { display: flex; gap: var(--lab-gap); }
  figure { margin: 0; }
  canvas {
    display: block; width: var(--tile-w); height: var(--tile-h);
    background: repeating-conic-gradient(var(--lab-checker-a) 0 25%, var(--lab-checker-b) 0 50%) 0 0 / var(--lab-checker) var(--lab-checker);
  }
  canvas.title { background: linear-gradient(var(--lab-title-bg-top), var(--lab-title-bg-bottom)); }
  figcaption { opacity: 0.7; }
  figcaption.error { color: var(--lab-error); opacity: 1; white-space: pre-wrap; max-width: var(--tile-w); }
</style>
