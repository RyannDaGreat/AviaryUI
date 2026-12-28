<script>
  // Dev test bench for the compositor (?lab=Gpu): every effect, every transition at mid-progress, every blend mode and a
  // few compositing cases, each rendered by engine/renderer.js on a small test project (a generator backdrop, canvas
  // images through frameFor, solids). One Compositor draws every tile; each tile copies its frame into a 2D canvas.
  // Query: only=<word,word> (tiles whose label contains a word)   w=256&h=144 (tile size)   bench=1 (960x540 fps probe)
  //        tp=0.5 (transition progress of the transition tiles)
  // When every tile is drawn, window.__labDone = true (screenshot scripts wait for it).
  import {onMount} from "svelte";
  import {Compositor, BLEND_MODES} from "../engine/renderer.js";
  import {EFFECTS, effectSpec} from "../engine/effects.js";
  import {TRANSITIONS} from "../engine/transitions.js";
  import {GENERATORS} from "../engine/generators.js";
  import {newProject, newTrack, newClip, newMedia, newEffect} from "../model/project.js";

  const DEFAULT_TILE = {w: 256, h: 144};  // small: headless SwiftShader renders slowly
  const PROJECT_SIZE = {width: 1920, height: 1080};  // tiles are a scaled-down preview of a full HD project (px params scale)
  const IMAGE_SIZE = {width: 640, height: 360};  // the canvas test images
  const BENCH = {width: 960, height: 540, frames: 60};  // the preview size the compositor must hold 30-60 fps at
  const TEST_SCENE = "mountainFlyover";  // a bright, detailed scene: shows blur, glow and grades clearly
  const SCENE_TIME = 2;  // seconds into the scene

  const query = new URLSearchParams(location.search);
  const tile = {w: +(query.get("w") ?? DEFAULT_TILE.w), h: +(query.get("h") ?? DEFAULT_TILE.h)};
  const only = query.get("only")?.split(",") ?? null;

  /** Inline scene used when the generator registry has no scenes yet: a soft gradient with drifting discs. */
  const FALLBACK_SCENE = {id: "gpuLabTest", name: "Test scene", params: [], glsl: /* glsl */ `
vec4 generate(vec2 uv, vec2 px) {
  vec3 c = mix(vec3(0.1, 0.2, 0.45), vec3(0.95, 0.6, 0.3), uv.y);
  for (int i = 0; i < 5; i++) {
    vec2 p = vec2(0.15 + 0.18 * float(i), 0.5 + 0.25 * sin(uTime + float(i)));
    c = mix(c, vec3(1.0, 0.95, 0.8), smoothstep(0.08, 0.07, length((uv - p) * vec2(uResolution.x / uResolution.y, 1.0))));
  }
  return vec4(c, 1.0);
}`};
  if (!GENERATORS.length) GENERATORS.push(FALLBACK_SCENE);  // dev-only: the lab must run before the scenes exist
  const sceneId = GENERATORS.some(scene => scene.id === TEST_SCENE) ? TEST_SCENE : GENERATORS[0].id;

  /**
   * Command. A test card: sky gradient, colour bars, a grey ramp, a hot sun (glow), skin tone and big lettering.
   *
   * @returns {HTMLCanvasElement}
   */
  function testCard() {
    const canvas = Object.assign(document.createElement("canvas"), IMAGE_SIZE);
    const ctx = canvas.getContext("2d"), {width, height} = canvas;
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#1b3b6f"); sky.addColorStop(1, "#e7a46b");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
    const bars = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
    bars.forEach((colour, i) => { ctx.fillStyle = colour; ctx.fillRect(i * width / 14, 0, width / 14, height * 0.42); });
    const ramp = ctx.createLinearGradient(0, 0, width / 2, 0);
    ramp.addColorStop(0, "#000"); ramp.addColorStop(1, "#fff");
    ctx.fillStyle = ramp; ctx.fillRect(0, height * 0.42, width / 2, height * 0.1);
    ctx.fillStyle = "#fff8e0"; ctx.beginPath(); ctx.arc(width * 0.75, height * 0.28, height * 0.1, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = "#d9a07e"; ctx.fillRect(width * 0.55, height * 0.45, width * 0.12, height * 0.1);
    ctx.fillStyle = "#fff"; ctx.font = `bold ${height * 0.22}px sans-serif`; ctx.textAlign = "center";
    ctx.fillText("PENGUIN", width / 2, height * 0.85);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.strokeRect(2, 2, width - 4, height - 4);
    return canvas;
  }

  /**
   * Command. A green-screen plate: pure green with an orange-and-blue figure whose edges are soft.
   *
   * @returns {HTMLCanvasElement}
   */
  function greenScreen() {
    const canvas = Object.assign(document.createElement("canvas"), IMAGE_SIZE);
    const ctx = canvas.getContext("2d"), {width, height} = canvas;
    ctx.fillStyle = "#00ff00"; ctx.fillRect(0, 0, width, height);
    ctx.filter = "blur(2px)";
    ctx.fillStyle = "#2a4fd0"; ctx.beginPath(); ctx.ellipse(width / 2, height * 0.85, width * 0.16, height * 0.4, 0, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = "#f2a15a"; ctx.beginPath(); ctx.arc(width / 2, height * 0.3, height * 0.16, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(width / 2, height * 0.3, height * 0.05, 0, 2 * Math.PI); ctx.fill();
    return canvas;
  }

  /**
   * Command. The incoming side of the transition tiles: teal and magenta stripes with a big "B", unlike the card.
   *
   * @returns {HTMLCanvasElement}
   */
  function stripes() {
    const canvas = Object.assign(document.createElement("canvas"), IMAGE_SIZE);
    const ctx = canvas.getContext("2d"), {width, height} = canvas;
    const STRIPE = width / 12;
    ctx.fillStyle = "#0f8f8a"; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#c2307a";
    for (let x = -height; x < width; x += 2 * STRIPE) { ctx.beginPath(); ctx.moveTo(x, height); ctx.lineTo(x + height, 0); ctx.lineTo(x + height + STRIPE, 0); ctx.lineTo(x + STRIPE, height); ctx.fill(); }
    ctx.fillStyle = "#fff"; ctx.font = `bold ${height * 0.6}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("B", width / 2, height / 2);
    return canvas;
  }

  const images = {card: testCard(), green: greenScreen(), stripes: stripes()};
  const frameFor = (clip, media) => images[media.source.key] ?? null;

  /**
   * Near-pure function (new ids). A test project: a scene on V1, then one clip per extra track, top track last.
   *
   * @param {Array<object>} layers - newClip fields without trackId, plus `media` ("card" | "green" | "scene")
   * @param {object} [options] - background [r, g, b], scene (false: no backdrop scene)
   * @returns {object} Project
   *
   * @example testProject([{kind: "solid", solid: {color: [1, 0, 0]}}]).tracks.length // 2
   */
  function testProject(layers, {background = [0.08, 0.08, 0.1], scene = true} = {}) {
    const project = {...newProject(PROJECT_SIZE), background, tracks: [], clips: {}, media: {}};
    const mediaFor = name => {
      if (!project.media[name]) project.media[name] = name === "scene"
        ? {...newMedia({name, kind: "generator", source: {type: "generator", generator: sceneId, params: {}}}), id: name}
        : {...newMedia({name, kind: "image", ...IMAGE_SIZE, source: {type: "file", key: name, mime: "image/png"}}), id: name};
      return name;
    };
    const all = scene ? [{kind: "media", media: "scene", start: 0, duration: 10}, ...layers] : layers;
    for (const [i, {media, ...fields}] of all.entries()) {
      const trackId = fields.track ?? `V${i + 1}`;
      if (!project.tracks.some(track => track.id === trackId)) project.tracks.unshift({...newTrack("video", trackId), id: trackId});
      const clip = newClip({start: 0, duration: 10, ...fields, trackId, mediaId: media ? mediaFor(media) : null, name: fields.name ?? media ?? fields.kind});
      project.clips[clip.id] = clip;
    }
    return project;
  }

  /** Strong-but-tasteful settings per effect, so each tile shows what the effect does (defaults elsewhere). */
  const EFFECT_SHOWCASE = {
    grade: {lift: [-0.02, 0, 0.05], gain: [0.12, 0.02, -0.1], gammaY: 0.05, contrast: 1.2, saturation: 1.35},
    curves: {curves: {master: [[0, 0], [0.25, 0.15], [0.75, 0.88], [1, 1]], r: [[0, 0.05], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [0.5, 0.42], [1, 0.9]]}},
    sharpen: {amount: 2.5},
    hsl: {hue: 120, saturation: 1.4},
    grain: {amount: 0.35, size: 2},
    aberration: {amount: 24},
    wave: {amplitude: 30},
  };

  /**
   * Near-pure function (new ids). One card layer carrying one effect.
   *
   * @param {string} type
   * @param {object} [params]
   * @returns {object} Layer fields for testProject
   */
  const withEffect = (type, params = EFFECT_SHOWCASE[type] ?? {}) => ({kind: "media", media: "card", effects: [newEffect(effectSpec(type), params)]});

  const TRANSITION_TIME = 2 + +(query.get("tp") ?? 0.5);  // the transitions last 1 s from 2 s with a linear ease: default mid-way

  /** Every tile: {group, label, project, t}. */
  const allTiles = [
    {group: "Compositing", label: "card over scene", project: testProject([{kind: "media", media: "card", transform: {x: 0, y: 0, scale: 0.6, rotation: 0, anchorX: 0, anchorY: 0}}])},
    {group: "Compositing", label: "transform: solid x=500 rot 30 scale .3", project: testProject([{kind: "solid", solid: {color: [0.9, 0.2, 0.3]}, opacity: 0.85, transform: {x: 500, y: -200, scale: 0.3, rotation: 30, anchorX: 0, anchorY: 0}}])},
    {group: "Compositing", label: "anchor offset, rotate 15", project: testProject([{kind: "media", media: "card", transform: {x: -480, y: -270, scale: 0.4, rotation: 15, anchorX: -560, anchorY: -315}}])},
    {group: "Compositing", label: "PIP blur + vignette (layer space)", project: testProject([{kind: "media", media: "card", transform: {x: 0, y: 0, scale: 0.5, rotation: -10, anchorX: 0, anchorY: 0}, effects: [newEffect(effectSpec("vignette"), {amount: 0.9}), newEffect(effectSpec("blur"), {radius: 6})]}])},
    {group: "Compositing", label: "adjustment: B&W at 70%", project: testProject([{kind: "media", media: "card", transform: {x: 300, y: 0, scale: 0.5, rotation: 0, anchorX: 0, anchorY: 0}}, {kind: "adjustment", opacity: 0.7, effects: [newEffect(effectSpec("grade"), {saturation: 0, contrast: 1.3})]}])},
    {group: "Compositing", label: "missing media (warns, no crash)", project: (() => { const project = testProject([{kind: "media", media: "card", transform: {x: 0, y: 0, scale: 0.5, rotation: 0, anchorX: 0, anchorY: 0}}]); delete project.media.card; return project; })()},
    {group: "Compositing", label: "keyed shrinking frame", project: testProject([{kind: "media", media: "card", transform: {x: 0, y: 0, scale: {keys: [{t: 0, v: 1, ease: "linear"}, {t: 2, v: 0.1, ease: "linear"}]}, rotation: 0, anchorX: 0, anchorY: 0}}]), t: 1.5},
    ...EFFECTS.map(spec => ({group: "Effects", label: spec.name, project: testProject([withEffect(spec.type)])})),
    {group: "Effects", label: "Chroma key: green plate", project: testProject([withEffect("chromakey")].map(layer => ({...layer, media: "green"})))},
    {group: "Effects", label: "Chroma key: matte", project: testProject([withEffect("chromakey", {matte: true})].map(layer => ({...layer, media: "green"})))},
    ...TRANSITIONS.map(spec => ({group: "Transitions", label: spec.name, t: TRANSITION_TIME, project: testProject([
      {kind: "media", media: "card", start: 0, duration: 2, track: "V2"},
      {kind: "media", media: "stripes", start: 2, duration: 3, track: "V2",
        transition: {type: spec.type, duration: 1, ease: "linear", params: {}}},
    ])})),
    ...BLEND_MODES.map(mode => ({group: "Blend modes", label: mode.label, project: testProject([{kind: "media", media: "card", blend: mode.value, transform: {x: 0, y: 0, scale: 0.75, rotation: 0, anchorX: 0, anchorY: 0}}])})),
  ];
  const tiles = only ? allTiles.filter(entry => only.some(word => `${entry.group} ${entry.label}`.toLowerCase().includes(word.toLowerCase()))) : allTiles;
  const groups = [...new Set(tiles.map(entry => entry.group))];

  let canvases = $state([]);
  let notes = $state([]);
  let bench = $state("");

  const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));

  /** Command. Renders every tile with one compositor, one tile per animation frame. */
  async function renderTiles(compositor, glCanvas) {
    compositor.setSize(tile.w, tile.h);
    const probe = new Uint8Array(4);
    for (const [i, entry] of tiles.entries()) {
      try {
        const begin = performance.now();
        compositor.render(entry.project, entry.t ?? SCENE_TIME, {frameFor});
        compositor.gl.readPixels(0, 0, 1, 1, compositor.gl.RGBA, compositor.gl.UNSIGNED_BYTE, probe);  // waits for the GPU: real time
        notes[i] = `${(performance.now() - begin).toFixed(0)} ms`;
        canvases[i].getContext("2d").drawImage(glCanvas, 0, 0);
      } catch (error) {
        notes[i] = `ERROR ${error.message}`;
        console.error(`[GpuLab] ${entry.label}:`, error);
      }
      await nextFrame();
    }
  }

  /** Command. Renders a 4-layer, 3-effect project at the preview size and reports frames per second. */
  async function runBench(compositor) {
    compositor.setSize(BENCH.width, BENCH.height);
    const project = testProject([
      {kind: "media", media: "card", transform: {x: -300, y: 0, scale: 0.5, rotation: 5, anchorX: 0, anchorY: 0}, effects: [newEffect(effectSpec("grade"), EFFECT_SHOWCASE.grade)]},
      {kind: "media", media: "green", transform: {x: 300, y: 0, scale: 0.5, rotation: 0, anchorX: 0, anchorY: 0}, effects: [newEffect(effectSpec("chromakey"))]},
      {kind: "solid", solid: {color: [0.2, 0.4, 0.9]}, blend: "screen", opacity: 0.3},
      {kind: "adjustment", effects: [newEffect(effectSpec("vignette"))]},
    ]);
    const probe = new Uint8Array(4), begin = performance.now();
    for (let frame = 0; frame < BENCH.frames; frame++) compositor.render(project, frame / 30, {frameFor});
    compositor.gl.readPixels(0, 0, 1, 1, compositor.gl.RGBA, compositor.gl.UNSIGNED_BYTE, probe);
    const fps = BENCH.frames / ((performance.now() - begin) / 1000);
    bench = `${BENCH.width}x${BENCH.height}, 4 layers + 3 effects: ${fps.toFixed(1)} fps (${compositor.float ? "RGBA16F" : "RGBA8"} targets)`;
    console.log(`[GpuLab] bench ${bench}`);
  }

  /** Command. Loses and restores the GPU context: render must throw a clear error while lost and draw again after. */
  async function testContextLoss(compositor) {
    const extension = compositor.gl.getExtension("WEBGL_lose_context");
    const project = tiles[0].project;
    extension.loseContext();
    await nextFrame();
    try {
      compositor.render(project, SCENE_TIME, {frameFor});
      console.error("[GpuLab] context loss: render did not throw while the context was lost");
    } catch (error) {
      console.log(`[GpuLab] context loss: render threw "${error.message}"`);
    }
    const restored = new Promise(resolve => compositor.canvas.addEventListener("webglcontextrestored", resolve, {once: true}));
    extension.restoreContext();
    await restored;
    await nextFrame();
    compositor.render(project, SCENE_TIME, {frameFor});
    console.log(`[GpuLab] context loss: restored and rendered again; scope pixel ${Array.from(compositor.readScope(4, 4).slice(0, 4))}`);
  }

  onMount(async () => {
    const glCanvas = document.createElement("canvas");
    const compositor = new Compositor(glCanvas);
    if (query.get("bench")) await runBench(compositor);
    await renderTiles(compositor, glCanvas);
    const scope = compositor.readScope(64, 36);
    console.log(`[GpuLab] done: ${tiles.length} tiles; scope readback ${scope.length} bytes, top-left pixel ${Array.from(scope.slice(0, 4))}`);
    if (query.get("lose")) await testContextLoss(compositor);
    compositor.dispose();
    window.__labDone = true;
  });
</script>

<div class="lab" style:--tile-w="{tile.w}px" style:--tile-h="{tile.h}px">
  {#if bench}<p class="bench">{bench}</p>{/if}
  {#each groups as group (group)}
    <section>
      <h2>{group}</h2>
      <div class="grid">
        {#each tiles as entry, i (entry.label)}
          {#if entry.group === group}
            <figure>
              <canvas bind:this={canvases[i]} width={tile.w} height={tile.h}></canvas>
              <figcaption class:error={notes[i]?.startsWith("ERROR")}>{entry.label} · {notes[i] ?? "…"}</figcaption>
            </figure>
          {/if}
        {/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .lab {
    --lab-gap: 6px; --lab-pad: 8px; --lab-font: 11px; --lab-error: #ff6b6b;
    position: absolute; inset: 0; overflow: auto; padding: var(--lab-pad); background: var(--background); color: var(--text);
    font: var(--lab-font) "JetBrains Mono", monospace; display: flex; flex-direction: column; gap: var(--lab-gap);
  }
  h2 { margin: 0 0 var(--lab-gap); font-size: var(--lab-font); font-weight: 600; }
  .grid { display: flex; flex-wrap: wrap; gap: var(--lab-gap); }
  figure { margin: 0; width: var(--tile-w); }
  canvas { display: block; width: var(--tile-w); height: var(--tile-h); }
  figcaption { opacity: 0.75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  figcaption.error { color: var(--lab-error); opacity: 1; white-space: pre-wrap; }
  .bench { margin: 0; }
</style>
