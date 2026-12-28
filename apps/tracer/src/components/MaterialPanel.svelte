<!--
  MaterialPanel: a live path-traced preview of the material, a preset picker, then every optical field in groups
  (surface, transmission, coat, sheen, emission, pattern).
-->
<script>
  import Prop from "./Prop.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import MaterialPreview from "./MaterialPreview.svelte";
  import {app, commit, selectedObject} from "../lib/state.svelte.js";
  import {MATERIAL_PRESETS, applyPreset} from "../lib/scene/presets.js";
  import {PATTERNS} from "../lib/scene/patterns.js";

  const UNIT = {min: 0, max: 1, sliderMin: 0, sliderMax: 1, step: 0.005, digits: 3};  // fractions and weights: outside 0..1 the BSDF is not energy-conserving
  const PATTERN_ITEMS = [{value: "none", label: "None"}, ...Object.values(PATTERNS).map(pattern => ({value: pattern.name, label: pattern.label}))];

  const editingId = $derived(app.materialId ?? selectedObject()?.material ?? app.doc.materials[0]?.id);
  const current = $derived(app.doc.materials.find(entry => entry.id === editingId));
  const materialItems = $derived(app.doc.materials.map(entry => ({value: entry.id, label: entry.name})));
  const users = $derived(app.doc.objects.filter(entry => entry.material === editingId).length);

  /** Command. Replaces the material's optical fields with a preset's. */
  function preset(value) {
    const index = app.doc.materials.findIndex(entry => entry.id === editingId);
    app.doc.materials[index] = applyPreset(current, value);
    commit();
  }

  /** Command. Turns the pattern on (with its defaults) or off. */
  function setPattern(name) {
    current.pattern = name === "none" ? null : {name, ...PATTERNS[name].params};
    commit();
  }
</script>

{#if current}
  <section class="panel" aria-label="Material">
    <div class="theme-toolbar prop" aria-label="Material to edit">
      <span class="bar-label joined-control sq-4">Editing</span>
      <div class="bar-slot fill"><SearchableDropdown label="Material to edit" items={materialItems} value={editingId} searchPlaceholder="Find material" onchange={value => app.materialId = value} /></div>
    </div>
    <div class="preview-row"><MaterialPreview material={current} /><span class="users">{users} {users === 1 ? "object" : "objects"}</span></div>
    <Prop label="Name" kind="text" target={current} key="name" />
    <div class="theme-toolbar prop" aria-label="Preset">
      <span class="bar-label joined-control sq-4">Preset</span>
      <div class="bar-slot fill"><Dropdown items={MATERIAL_PRESETS} value={null} placeholder="Apply a preset" ariaLabel="Material preset" onchange={preset} /></div>
    </div>
    <div class="theme-toolbar"><span class="bar-label">Surface</span></div>
    <Prop label="Colour" kind="color" target={current} key="color" />
    <Prop label="Metalness" target={current} key="metalness" {...UNIT} />
    <Prop label="Roughness" target={current} key="roughness" {...UNIT} />
    <Prop label="Specular" target={current} key="specularIntensity" {...UNIT} />
    <div class="theme-toolbar"><span class="bar-label">Transmission</span></div>
    <Prop label="Transmission" target={current} key="transmission" {...UNIT} />
    <!-- Hard mins: IOR 0 divides by zero (the tracer bends light by 1 / ior), absorption at 0 m divides by zero, negative
         thickness or emission means nothing. -->
    <Prop label="IOR" title="Index of refraction" target={current} key="ior" min={0.001} sliderMin={1} sliderMax={2.5} step={0.001} digits={3} />
    <Prop label="Thickness" title="0 = thin shell" target={current} key="thickness" min={0} sliderMin={0} sliderMax={2} step={0.01} unit=" m" />
    <Prop label="Absorption" kind="color" target={current} key="attenuationColor" />
    <Prop label="Absorb dist" title="Absorption distance" target={current} key="attenuationDistance" min={0.001} sliderMin={0} sliderMax={5} step={0.01} unit=" m" />
    <div class="theme-toolbar"><span class="bar-label">Coat and sheen</span></div>
    <Prop label="Clear coat" target={current} key="clearcoat" {...UNIT} />
    <Prop label="Coat rough" title="Clear coat roughness" target={current} key="clearcoatRoughness" {...UNIT} />
    <Prop label="Sheen" target={current} key="sheen" {...UNIT} />
    <Prop label="Sheen colour" kind="color" target={current} key="sheenColor" />
    <Prop label="Iridescence" target={current} key="iridescence" {...UNIT} />
    <div class="theme-toolbar"><span class="bar-label">Emission</span></div>
    <Prop label="Emission" kind="color" target={current} key="emissive" />
    <Prop label="Strength" title="Emission strength" target={current} key="emissiveIntensity" min={0} sliderMin={0} sliderMax={50} step={0.1} digits={1} />
    <Prop label="Opacity" target={current} key="opacity" {...UNIT} />
    <div class="theme-toolbar"><span class="bar-label">Pattern</span></div>
    <Prop label="Pattern" kind="select" items={PATTERN_ITEMS} target={{pattern: current.pattern?.name ?? "none"}} key="pattern" onset={setPattern} />
    {#if current.pattern}
      <!-- A pattern repeated 0 times has no size. -->
      <Prop label="Repeat" target={current.pattern} key="scale" min={0.01} sliderMin={1} sliderMax={40} step={0.1} digits={1} />
      {#each Object.keys(current.pattern).filter(key => key !== "name" && key !== "scale") as key (key)}
        {#if typeof current.pattern[key] === "string"}<Prop label={key === "color2" ? "Second colour" : key} kind="color" target={current.pattern} {key} />
        {:else if typeof current.pattern[key] === "number"}<Prop label={key[0].toUpperCase() + key.slice(1)} target={current.pattern} {key} step={0.01} digits={2} />{/if}
      {/each}
    {/if}
  </section>
{/if}

<style>
  .panel { display: flex; flex-direction: column; }
  .fill { flex: 1; min-width: var(--zero); }
  .preview-row { position: relative; margin-top: calc(-1 * var(--line-width)); border-top: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); background: var(--canvas); }
  .users { position: absolute; right: var(--space-small); bottom: var(--space-small); color: var(--muted); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; pointer-events: none; }
</style>
