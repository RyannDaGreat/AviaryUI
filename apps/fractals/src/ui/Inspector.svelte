<!--
  Inspector: the right-hand panel. Icon tabs choose a section; each section is a stack of one-square bar rows
  (sliders, dropdowns, toggles, colours) that share their lines.
-->
<script>
  import {app, DEFAULT_SETTINGS} from "../store.svelte.js";
  import {session, handles} from "../session.svelte.js";
  import {commit} from "../history.svelte.js";
  import {FORMULAS, HYBRID_KEYS, HYBRID_MODES, TRAP_PRESETS, defaultParams} from "../engine/formulas.js";
  import {NUMBER_DEFS, COLOR_FIELDS} from "../engine/scene.js";
  import {PALETTES, LIGHTING, paletteGradient} from "../engine/presets.js";
  import {resetCamera, levelCamera, setCameraMode, resetSettings} from "../actions.svelte.js";
  import {backendSupport} from "../engine/backends.js";
  import Slider from "./Slider.svelte";
  import SelectRow from "./SelectRow.svelte";
  import ToggleRow from "./ToggleRow.svelte";
  import ColorRow from "./ColorRow.svelte";
  import NumberRow from "./NumberRow.svelte";
  import GroupBar from "./GroupBar.svelte";
  import Bookmarks from "./Bookmarks.svelte";

  const TABS = [
    {id: "fractal", label: "Fractal", icon: "mdi:cube-outline"},
    {id: "colour", label: "Colour", icon: "mdi:palette-outline"},
    {id: "light", label: "Light", icon: "mdi:lightbulb-outline"},
    {id: "camera", label: "Camera", icon: "mdi:camera-outline"},
    {id: "render", label: "Render", icon: "mdi:tune-variant"},
    {id: "bookmarks", label: "Bookmarks", icon: "mdi:bookmark-multiple-outline"},
  ];

  const FORMULA_ITEMS = Object.entries(FORMULAS).map(([value, formula]) => ({value, label: formula.name}));
  const HYBRID_ITEMS = HYBRID_KEYS.map(value => ({value, label: FORMULAS[value].name}));
  const DE_ITEMS = [{value: 0, label: "Automatic"}, {value: 1, label: "Logarithmic"}, {value: 2, label: "Sphere bound"}, {value: 3, label: "Box bound"}];
  const PALETTE_ITEMS = Object.entries(PALETTES).map(([value, palette]) => ({value, label: palette.name}));
  const TRAP_ITEMS = TRAP_PRESETS.map(({value, label}) => ({value, label}));
  const LIGHT_ITEMS = Object.entries(LIGHTING).map(([value, light]) => ({value, label: light.name}));
  const MODE_ITEMS = [{value: "orbit", label: "Orbit around the view"}, {value: "fly", label: "Fly through"}];
  const BACKEND_ITEMS = [{value: "auto", label: "Automatic"}, {value: "webgl2", label: "WebGL2"}, {value: "webgpu", label: "WebGPU"}];

  /** Formulas that use the point itself as the added constant, so a fixed Julia constant changes them. */
  const JULIA_KEYS = new Set(["mandelbulb", "mandelbox", "burningship"]);

  const scene = $derived(app.scene);
  const usesJulia = $derived(JULIA_KEYS.has(scene.a) || (scene.hybridMode > 0 && JULIA_KEYS.has(scene.b)));
  const canHybrid = $derived(FORMULAS[scene.a].hybrid);
  const lightingName = $derived(lightingMatch(scene));

  /**
   * Query. The name of the lighting preset the scene still matches, or "custom".
   *
   * @param {object} current - Scene
   * @returns {string} preset key or "custom"
   */
  function lightingMatch(current) {
    for (const [key, preset] of Object.entries(LIGHTING)) {
      const sameNumbers = Object.entries(preset.n).every(([name, value]) => current.n[name] === value);
      const sameColors = Object.entries(preset.colors).every(([name, value]) => current.colors[name] === value);
      if (sameNumbers && sameColors) return key;
    }
    return "custom";
  }

  /** Command. Switches formula A or B and resets that formula's parameters (and the iteration count for A). */
  function chooseFormula(slot, type) {
    scene[slot] = type;
    scene[slot === "a" ? "pa" : "pb"] = defaultParams(type);
    if (slot === "a") {
      scene.n.iterations = FORMULAS[type].iterations;
      if (!FORMULAS[type].hybrid) scene.hybridMode = 0;
    }
  }

  /** Command. Puts one formula's parameters back to their defaults. */
  function resetParams(slot) {
    scene[slot === "a" ? "pa" : "pb"] = defaultParams(scene[slot]);
    commit();
  }

  /** Command. Applies a lighting preset: its numbers and its colours. */
  function applyLighting(key) {
    Object.assign(scene.n, LIGHTING[key].n);
    scene.colors = {...LIGHTING[key].colors};
    scene.lighting = key;
  }
</script>

{#snippet num(key)}
  {@const d = NUMBER_DEFS[key]}
  <Slider label={d.label} bind:value={scene.n[key]} min={d.min} max={d.max} step={d.step} log={d.log} unit={d.unit ?? ""} def={d.def} />
{/snippet}

{#snippet params(slot, type)}
  {#each FORMULAS[type].params as p (p.key)}
    <Slider label={p.label} bind:value={scene[slot][p.key]} min={p.min} max={p.max} step={p.step} def={p.def} />
  {/each}
{/snippet}

{#snippet setting(key, label, min, max, step, log = false)}
  <Slider {label} bind:value={app.settings[key]} {min} {max} {step} {log} def={DEFAULT_SETTINGS[key]} />
{/snippet}

<section class="inspector" aria-label="Settings">
  <div class="theme-toolbar" role="tablist" aria-label="Settings sections">
    {#each TABS as tab (tab.id)}
      <button class="icon-button theme-control theme-tab" class:active={session.tab === tab.id} type="button" role="tab" aria-selected={session.tab === tab.id} aria-label={tab.label}
        onclick={() => { session.tab = tab.id; }}><iconify-icon icon={tab.icon}></iconify-icon></button>
    {/each}
    <span class="bar-text bar-fill section-name">{TABS.find(tab => tab.id === session.tab).label}</span>
  </div>

  <div class="inspector-scroll">
    {#if session.tab === "fractal"}
      <SelectRow label="Formula" items={FORMULA_ITEMS} value={scene.a} onchange={type => chooseFormula("a", type)} />
      {@render params("pa", scene.a)}
      <GroupBar title="Iteration" />
      {@render num("iterations")}
      {#if FORMULAS[scene.a].id <= 5}{@render num("bailout")}{/if}
      {#if FORMULAS[scene.a].id <= 5}<SelectRow label="Distance" items={DE_ITEMS} bind:value={scene.deMode} />{/if}
      {#if usesJulia}
        <GroupBar title="Julia constant" />
        <ToggleRow label="Julia mode" bind:value={scene.juliaOn} />
        {@render num("juliaX")}{@render num("juliaY")}{@render num("juliaZ")}
      {/if}
      {#if canHybrid}
        <GroupBar title="Hybrid" />
        <SelectRow label="Mix" items={HYBRID_MODES} bind:value={scene.hybridMode} />
        {#if scene.hybridMode > 0}
          <SelectRow label="Formula B" items={HYBRID_ITEMS} value={scene.b} onchange={type => chooseFormula("b", type)} />
          {@render params("pb", scene.b)}
          {@render num("hybridBlock")}
        {/if}
      {/if}
      {#if FORMULAS[scene.a].id <= 5}
        <GroupBar title="Turn every step" />
        {@render num("rotX")}{@render num("rotY")}{@render num("rotZ")}
      {/if}
      <div class="theme-toolbar"><button class="theme-control bar-fill" type="button" onclick={() => resetParams("a")}>Reset formula A</button>{#if scene.hybridMode > 0}<button class="theme-control bar-fill" type="button" onclick={() => resetParams("b")}>Reset formula B</button>{/if}</div>
    {:else if session.tab === "colour"}
      <SelectRow label="Palette" items={PALETTE_ITEMS} bind:value={scene.palette}>
        {#snippet current(chosen)}<span class="palette-strip" style:background={paletteGradient(scene.palette)}></span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
        {#snippet item(option)}<span class="palette-item"><span class="palette-strip" style:background={paletteGradient(option.value)}></span><span>{option.label}</span></span>{/snippet}
      </SelectRow>
      <SelectRow label="Colour by" items={TRAP_ITEMS} bind:value={scene.trap} />
      {@render num("colorScale")}{@render num("colorOffset")}
    {:else if session.tab === "light"}
      <SelectRow label="Preset" items={[...LIGHT_ITEMS, ...(lightingName === "custom" ? [{value: "custom", label: "Custom"}] : [])]} value={lightingName} onchange={key => { if (key !== "custom") applyLighting(key); }} />
      <GroupBar title="Sun" />
      {@render num("sunAz")}{@render num("sunEl")}{@render num("sunPower")}{@render num("shadowSoft")}
      <GroupBar title="Surface" />
      {@render num("ambient")}{@render num("aoStrength")}{@render num("aoDist")}{@render num("specular")}{@render num("shininess")}{@render num("rim")}
      <GroupBar title="Air" />
      {@render num("fogDensity")}{@render num("glowStrength")}{@render num("glowWidth")}
      <GroupBar title="Colours" />
      {#each COLOR_FIELDS as [key, label] (key)}<ColorRow {label} bind:value={scene.colors[key]} />{/each}
      <GroupBar title="Image" />
      {@render num("exposure")}{@render num("contrast")}{@render num("saturation")}{@render num("vignette")}
    {:else if session.tab === "camera"}
      <SelectRow label="Mode" items={MODE_ITEMS} value={scene.camera.mode} onchange={setCameraMode} />
      {@render num("fov")}
      <GroupBar title="Depth of field" />
      {@render num("aperture")}{@render num("focus")}
      <ToggleRow label="Auto focus" bind:value={app.settings.autofocus} />
      <GroupBar title="Position" />
      <NumberRow label="X" bind:value={scene.camera.pos[0]} />
      <NumberRow label="Y" bind:value={scene.camera.pos[1]} />
      <NumberRow label="Z" bind:value={scene.camera.pos[2]} />
      {@render setting("flySpeed", "Fly speed", 0.05, 4, 0.01, true)}
      <div class="theme-toolbar"><button class="theme-control bar-fill" type="button" onclick={levelCamera}>Level horizon</button><button class="theme-control bar-fill" type="button" onclick={resetCamera}>Home view</button></div>
    {:else if session.tab === "render"}
      <SelectRow label="Renderer" items={BACKEND_ITEMS} bind:value={app.settings.backend} onchange={() => handles.restart?.()} />
      <div class="theme-toolbar"><span class="bar-text bar-fill" role="status">{session.backend === "webgpu" ? "Drawing with WebGPU." : session.backend ? "Drawing with WebGL2." : "Starting…"}</span></div>
      {#if session.backendNote}<div class="theme-toolbar"><span class="bar-text bar-fill" role="status" title={session.backendNote}>{session.backendNote}</span></div>{/if}
      <GroupBar title="Speed" />
      <ToggleRow label="Adaptive" bind:value={app.settings.adaptive} />
      {@render setting("targetFps", "Target frames/s", 5, 120, 1)}
      {@render setting("resolution", "Pixel scale", 0.25, 2, 0.05)}
      <GroupBar title="Quality" />
      {@render setting("samples", "Samples", 1, 1024, 1, true)}
      {@render setting("maxSteps", "March steps", 32, 1000, 1, true)}
      {@render setting("detail", "Edge detail", 0.1, 4, 0.01, true)}
      {@render setting("stepScale", "Step length", 0.3, 1, 0.01)}
      {@render setting("shadowSteps", "Shadow steps", 0, 128, 1)}
      {@render setting("aoSteps", "Occlusion steps", 1, 6, 1)}
      {@render setting("maxDist", "View distance", 5, 400, 1, true)}
      <div class="theme-toolbar"><button class="theme-control bar-fill" type="button" onclick={resetSettings}>Reset render settings</button></div>
    {:else}
      <Bookmarks />
    {/if}
  </div>
</section>
