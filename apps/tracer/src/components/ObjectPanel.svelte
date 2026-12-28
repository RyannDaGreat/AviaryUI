<!--
  ObjectPanel: the selected object's name, transform, shape sizes, material and visibility; for a light, its shape,
  size, colour and power.
-->
<script>
  import Prop from "./Prop.svelte";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {app, commit, selectedObject} from "../lib/state.svelte.js";
  import {material, uid} from "../lib/scene/doc.js";
  import {GENERATORS} from "../lib/scene/geometry.js";
  import {assetPartCount} from "../lib/scene/assets.js";

  const SIZE = {unit: " m", min: 0.001, sliderMin: 0, sliderMax: 3, step: 0.001, digits: 3};  // a zero or negative size is a degenerate shape
  const PARAM_SPECS = {
    radius: {label: "Radius", ...SIZE}, width: {label: "Width", ...SIZE}, height: {label: "Height", ...SIZE}, depth: {label: "Depth", ...SIZE},
    radiusTop: {label: "Top radius", ...SIZE, min: 0}, radiusBottom: {label: "Bottom radius", ...SIZE, min: 0}, tube: {label: "Tube radius", ...SIZE},
    length: {label: "Length", ...SIZE, min: 0}, bevel: {label: "Bevel", ...SIZE, min: 0, sliderMax: 0.3},
  };
  const LIGHT_SHAPES = [{value: "rect", label: "Rectangle"}, {value: "disk", label: "Disk"}];

  const object = $derived(selectedObject());
  const numericParams = $derived(object ? Object.keys(object.params).filter(key => typeof object.params[key] === "number") : []);
  const materialItems = $derived(app.doc.materials.map(entry => ({value: entry.id, label: entry.name})));

  /**
   * Query. The number-field settings of a shape parameter. The part of an imported mesh is a whole number from 0 to its
   * last part: any other value has no geometry to show (and would throw).
   *
   * Examples:
   *   >>> // paramSpec("radius") -> {label: "Radius", unit: " m", min: 0.001, ...}
   *   >>> // paramSpec("part") on a 2-part mesh -> {step: 1, digits: 0, min: 0, max: 1}
   */
  function paramSpec(key) {
    if (object.type === "mesh" && key === "part") return {step: 1, digits: 0, min: 0, max: assetPartCount(object.params.asset) - 1};
    return PARAM_SPECS[key] ?? {step: 0.001, digits: 3, dragScale: 0.01};
  }

  /**
   * Pure function. A readable label for a generator parameter key.
   *
   * Examples:
   *   >>> // humanize("strapWidth") -> "Strap width"
   */
  function humanize(key) {
    const words = key.replace(/([A-Z])/g, " $1").toLowerCase();
    return words[0].toUpperCase() + words.slice(1);
  }

  /** Command. Gives the object a new material, a copy of its current one, and opens it in the material tab. */
  function newMaterial() {
    const current = app.doc.materials.find(entry => entry.id === object.material);
    const fresh = material({...(current ?? {}), id: uid("mat"), name: current ? `${current.name} copy` : "Material"});
    app.doc.materials.push(fresh);
    object.material = fresh.id;
    commit();
    app.tab = "material";
  }
</script>

{#if object}
  <section class="panel" aria-label="Object">
    <Prop label="Name" kind="text" target={object} key="name" />
    <div class="theme-toolbar"><span class="bar-label">Transform</span></div>
    <Prop label="Position" kind="vector" target={object} key="position" unit="" step={0.001} digits={3} dragScale={0.01} />
    <Prop label="Rotation" kind="vector" target={object} key="rotation" unit="°" step={0.1} digits={1} dragScale={0.5} />
    <Prop label="Scale" kind="vector" target={object} key="scale" unit="" step={0.001} digits={3} dragScale={0.01} />
    {#if object.type === "light"}
      <div class="theme-toolbar"><span class="bar-label">Light</span></div>
      <Prop label="Shape" kind="select" items={LIGHT_SHAPES} target={object.params} key="shape" />
      <Prop label={object.params.shape === "disk" ? "Diameter" : "Width"} target={object.params} key="width" {...SIZE} />
      {#if object.params.shape === "rect"}<Prop label="Height" target={object.params} key="height" {...SIZE} />{/if}
      <Prop label="Colour" kind="color" target={object.params} key="color" />
      <Prop label="Intensity" target={object.params} key="intensity" min={0} sliderMin={0} sliderMax={100} step={0.1} digits={1} />
    {:else}
      <div class="theme-toolbar"><span class="bar-label">{object.type === "generator" ? GENERATORS[object.params.name]?.label ?? object.params.name : object.type === "mesh" ? "Imported mesh" : humanize(object.type)}</span></div>
      {#each numericParams as key (key)}
        <Prop label={PARAM_SPECS[key]?.label ?? humanize(key)} target={object.params} {key} {...paramSpec(key)} />
      {/each}
      <div class="theme-toolbar prop" aria-label="Material">
        <span class="bar-label joined-control sq-4">Material</span>
        <div class="bar-slot fill"><SearchableDropdown label="Material" items={materialItems} value={object.material} searchPlaceholder="Find material" onchange={value => { object.material = value; commit(); }} /></div>
        <button class="theme-control icon-button" type="button" aria-label="New material" title="New material" onclick={newMaterial}><iconify-icon icon="mdi:plus"></iconify-icon></button>
      </div>
    {/if}
    <Prop label="Visible" kind="toggle" target={object} key="visible" />
  </section>
{:else}
  <p class="empty">Select an object in the viewport or the scene list.</p>
{/if}

<style>
  .panel { display: flex; flex-direction: column; }
  .fill { flex: 1; min-width: var(--zero); }
  .empty { margin: var(--zero); padding: var(--space-large); color: var(--muted); font-size: var(--font-size-small); }
</style>
