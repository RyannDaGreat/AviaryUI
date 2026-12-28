<!--
  Inspector: the right pane. While a feature is being edited it shows that feature's parameters (live preview) with
  Cancel and Done; otherwise the selected feature's summary, or the model's bodies and their measurements.
-->
<script>
  import {cad} from "./store.svelte.js";
  import {ui} from "./ui.svelte.js";
  import {FEATURE_TYPES, OPERATIONS, featureSummary} from "../cad/features.js";
  import {PLANE_NAMES, PROFILE_TYPES} from "../cad/model.js";
  import {formatNumber} from "../cad/params.js";
  import {squares} from "../aviary/bar/squares.js";
  import ExprField from "./fields/ExprField.svelte";
  import ChoiceField from "./fields/ChoiceField.svelte";
  import PickField from "./fields/PickField.svelte";
  import CheckList from "./fields/CheckList.svelte";

  const SIZE_ROUNDING = 10;  // the size readout shows tenths of a millimetre: three decimals clip in the narrow inspector

  let {onsketchplane = () => {}} = $props();  // asks the shell to start picking a plane for the edited sketch

  const DIRECTIONS = [{value: "normal", label: "One side"}, {value: "reverse", label: "Reversed"}, {value: "symmetric", label: "Symmetric"}, {value: "two", label: "Two sides"}];
  const PLANES = Object.entries(PLANE_NAMES).map(([value, name]) => ({value, label: `${name} (${value})`}));
  const PATTERN_KINDS = [{value: "linear", label: "Linear"}, {value: "circular", label: "Circular"}];
  const XYZ = [{value: "X", label: "X axis"}, {value: "Y", label: "Y axis"}, {value: "Z", label: "Z axis"}];
  const MM3_PER_CM3 = 1000, MM2_PER_CM2 = 100;
  const MIN_TEETH = 3;  // the kernel's minimum (gear.js MIN_TEETH): with 2 teeth the standard root circle falls below the centre

  const feature = $derived(cad.editFeature);
  const index = $derived(feature ? cad.doc.features.findIndex(entry => entry.id === feature.id) : -1);
  const before = $derived(index >= 0 ? cad.doc.features.slice(0, index) : []);
  const scope = $derived(cad.params.scope);
  const status = $derived(feature ? cad.status.get(feature.id) : null);
  const profiles = $derived(before.filter(entry => PROFILE_TYPES.has(entry.type)).map(entry => ({value: entry.id, label: entry.name})));
  const bodies = $derived([{value: "", label: "Most recent body"}, ...before.filter(entry => entry.operation === "new").map(entry => ({value: entry.id, label: entry.name}))]);
  const patternable = $derived(before.filter(entry => ["extrude", "revolve"].includes(entry.type) && entry.operation !== "new" || entry.type === "pattern").map(entry => ({value: entry.id, label: entry.name, icon: FEATURE_TYPES[entry.type].icon})));
  const mirrorable = $derived(before.filter(entry => ["extrude", "revolve", "pattern"].includes(entry.type)).map(entry => ({value: entry.id, label: entry.name, icon: FEATURE_TYPES[entry.type].icon})));
  const axisItems = $derived.by(() => {
    const sketch = before.find(entry => entry.id === feature?.sketch);
    const lines = (sketch?.entities ?? []).filter(entity => entity.type === "line").map(entity => ({value: entity.id, label: `${entity.construction ? "Construction line" : "Line"} ${entity.id}`}));
    return [{value: "X", label: "Sketch X axis"}, {value: "Y", label: "Sketch Y axis"}, ...lines];
  });
  const selectedFeature = $derived(cad.doc.features.find(entry => entry.id === cad.selected) ?? null);

  /** Command. Sets one field of the edited feature (live preview). */
  const set = (key, value) => cad.editField(draft => { draft[key] = value; });
  /** Command. Toggles an id in a list field of the edited feature. */
  const toggleIn = (key, value) => cad.editField(draft => { draft[key] = draft[key].includes(value) ? draft[key].filter(entry => entry !== value) : [...draft[key], value]; });
  /** Command. Turns picking into a field on or off. */
  const togglePick = kind => { ui.pick = ui.pick === kind ? null : kind; };
</script>

<section class="inspector" aria-label="Inspector">
  {#if feature}
    <div class="theme-toolbar head">
      <span class="bar-label joined-control sq-1 kind"><iconify-icon icon={FEATURE_TYPES[feature.type].icon}></iconify-icon></span>
      <span class="bar-text name">{feature.name}</span>
      {#if status?.ms !== undefined}<span class="bar-readout">{Math.round(status.ms)} ms</span>{/if}
    </div>
    <div class="fields">
      {#if feature.type === "sketch"}
        <ChoiceField label="Plane" value={feature.plane.kind === "std" ? feature.plane.name : "face"} items={feature.plane.kind === "std" ? PLANES : [...PLANES, {value: "face", label: "Model face"}]}
          onchange={value => value !== "face" && set("plane", {kind: "std", name: value, offset: feature.plane.offset ?? 0})} />
        {#if feature.plane.kind === "std"}<ExprField label="Offset" value={feature.plane.offset ?? 0} {scope} unit="mm" onchange={value => set("plane", {...feature.plane, offset: value})} />{/if}
        <div class="theme-toolbar framed field-row">
          <span class="bar-label joined-control sq-4">Status</span>
          <span class="joined-control bar-readout grow" class:solved={ui.sketchStatus?.dof === 0 && !ui.sketchStatus.empty} class:bad={ui.sketchStatus && ui.sketchStatus.status !== "ok"} role="status">
            {#if !ui.sketchStatus}…{:else if ui.sketchStatus.status !== "ok"}{ui.sketchStatus.status}{:else if ui.sketchStatus.empty}Empty sketch{:else if ui.sketchStatus.dof === 0}Fully constrained{:else}{ui.sketchStatus.dof} degrees of freedom{/if}
          </span>
        </div>
        <div class="theme-toolbar framed field-row">
          <span class="bar-label joined-control sq-4">Curves</span>
          <span class="joined-control bar-readout grow">{feature.entities.filter(entity => entity.type !== "point").length}</span>
        </div>
        <div class="theme-toolbar framed field-row">
          <span class="bar-label joined-control sq-4">Constraints</span>
          <span class="joined-control bar-readout grow">{feature.constraints.length}</span>
        </div>
        <button class="theme-control wide-button" type="button" onclick={onsketchplane}><iconify-icon icon="mdi:layers-edit"></iconify-icon>Move to another plane or face</button>
      {:else if feature.type === "gear"}
        <ChoiceField label="Plane" value={feature.plane.kind === "std" ? feature.plane.name : "face"} items={PLANES} onchange={value => set("plane", {kind: "std", name: value, offset: feature.plane.offset ?? 0})} />
        <ExprField label="Offset" value={feature.plane.offset ?? 0} {scope} unit="mm" onchange={value => set("plane", {...feature.plane, offset: value})} />
        <!-- module and bore are sizes (a negative one is no gear or no hole); backlash may be negative (thicker teeth) -->
        <ExprField label="Module" value={feature.module} {scope} unit="mm" min={0} title="Pitch diameter / teeth" onchange={value => set("module", value)} />
        <ExprField label="Teeth" value={feature.teeth} {scope} min={MIN_TEETH} onchange={value => set("teeth", value)} />
        <ExprField label="Pressure angle" value={feature.pressureAngle} {scope} unit="°" onchange={value => set("pressureAngle", value)} />
        <ExprField label="Bore" value={feature.bore} {scope} unit="mm" min={0} onchange={value => set("bore", value)} />
        <ExprField label="Backlash" value={feature.backlash ?? 0} {scope} unit="mm" onchange={value => set("backlash", value)} />
      {:else if feature.type === "extrude" || feature.type === "revolve"}
        <ChoiceField label="Profile" value={feature.sketch} items={profiles} onchange={value => set("sketch", value)} />
        {#if feature.type === "extrude"}
          <ChoiceField label="Direction" value={feature.direction} items={DIRECTIONS} onchange={value => set("direction", value)} />
          <ExprField label={feature.direction === "two" ? "Distance 1" : "Distance"} value={feature.distance} {scope} unit="mm" onchange={value => set("distance", value)} />
          {#if feature.direction === "two"}<ExprField label="Distance 2" value={feature.distance2 ?? 0} {scope} unit="mm" onchange={value => set("distance2", value)} />{/if}
          <ExprField label="Taper" value={feature.taper ?? 0} {scope} unit="°" title="Draft angle" onchange={value => set("taper", value)} />
        {:else}
          <ChoiceField label="Axis" value={feature.axis} items={axisItems} onchange={value => set("axis", value)} />
          <ExprField label="Angle" value={feature.angle} {scope} unit="°" onchange={value => set("angle", value)} />
        {/if}
        <ChoiceField label="Operation" value={feature.operation} items={OPERATIONS} onchange={value => set("operation", value)} />
        {#if feature.operation !== "new"}<ChoiceField label="Body" value={feature.target ?? ""} items={bodies} onchange={value => set("target", value || undefined)} />{/if}
      {:else if feature.type === "fillet" || feature.type === "chamfer"}
        <!-- the kernel needs a radius / distance above 0 (OCCT has no negative fillet) -->
        <PickField label="Edges" count={feature.edges.length} noun="edge" picking={ui.pick === "edges"} ontoggle={() => togglePick("edges")} onclear={() => set("edges", [])} />
        {#if feature.type === "fillet"}<ExprField label="Radius" value={feature.radius} {scope} unit="mm" min={0} onchange={value => set("radius", value)} />
        {:else}<ExprField label="Distance" value={feature.distance} {scope} unit="mm" min={0} onchange={value => set("distance", value)} />{/if}
      {:else if feature.type === "shell"}
        <PickField label="Open faces" count={feature.faces.length} noun="face" picking={ui.pick === "faces"} ontoggle={() => togglePick("faces")} onclear={() => set("faces", [])} />
        <!-- the kernel refuses a thickness of 0 or less -->
        <ExprField label="Thickness" value={feature.thickness} {scope} unit="mm" min={0} onchange={value => set("thickness", value)} />
      {:else if feature.type === "pattern"}
        <!-- count min 1: one copy is the original alone, 0 copies is no pattern -->
        <ChoiceField label="Kind" value={feature.kind} items={PATTERN_KINDS} onchange={value => set("kind", value)} />
        {#if feature.kind === "linear"}
          <ChoiceField label="Direction" value={feature.direction} items={XYZ} onchange={value => set("direction", value)} />
          <ExprField label="Spacing" value={feature.spacing} {scope} unit="mm" onchange={value => set("spacing", value)} />
          <ExprField label="Count" value={feature.count} {scope} min={1} onchange={value => set("count", value)} />
          <ChoiceField label="Second row" value={feature.direction2 ?? ""} items={[{value: "", label: "None"}, ...XYZ]} onchange={value => set("direction2", value || undefined)} />
          {#if feature.direction2}
            <ExprField label="Spacing 2" value={feature.spacing2 ?? feature.spacing} {scope} unit="mm" onchange={value => set("spacing2", value)} />
            <ExprField label="Count 2" value={feature.count2 ?? 2} {scope} min={1} onchange={value => set("count2", value)} />
          {/if}
        {:else}
          <ChoiceField label="Axis" value={feature.axis} items={XYZ} onchange={value => set("axis", value)} />
          <ExprField label="Count" value={feature.count} {scope} min={1} onchange={value => set("count", value)} />
          <ExprField label="Angle" value={feature.angle} {scope} unit="°" title="Total sweep" onchange={value => set("angle", value)} />
        {/if}
        <CheckList label="Features to repeat" items={patternable} selected={feature.features} ontoggle={value => toggleIn("features", value)} empty="No join or cut features before this one" />
      {:else if feature.type === "mirror"}
        <ChoiceField label="Plane" value={feature.plane} items={PLANES} onchange={value => set("plane", value)} />
        <ExprField label="Offset" value={feature.offset ?? 0} {scope} unit="mm" onchange={value => set("offset", value)} />
        <CheckList label="Features (none: whole body)" items={mirrorable} selected={feature.features} ontoggle={value => toggleIn("features", value)} />
      {/if}
      {#if status?.status === "error" || status?.status === "warning"}
        <p class="message" class:warning={status.status === "warning"} role="alert"><iconify-icon icon="mdi:alert-circle-outline"></iconify-icon>{status.message}</p>
      {/if}
    </div>
    <div class="fill"></div>
    <div class="theme-toolbar foot">
      <button class="theme-control" type="button" use:squares={{min: 2}} onclick={() => { ui.pick = null; cad.cancelEdit(); }}>Cancel</button>
      <div class="bar-fill"></div>
      <button class="theme-control bar-primary" type="button" use:squares={{min: 2}} onclick={() => { ui.pick = null; cad.finishEdit(); }}><iconify-icon icon="mdi:check"></iconify-icon>Done</button>
    </div>
  {:else if selectedFeature}
    <div class="theme-toolbar head">
      <span class="bar-label joined-control sq-1 kind"><iconify-icon icon={FEATURE_TYPES[selectedFeature.type].icon}></iconify-icon></span>
      <span class="bar-text name">{selectedFeature.name}</span>
      <button class="theme-control" type="button" use:squares={{min: 2}} onclick={() => cad.editExisting(selectedFeature.id)}><iconify-icon icon="mdi:pencil-outline"></iconify-icon>Edit</button>
    </div>
    <div class="fields">
      <div class="theme-toolbar framed field-row"><span class="bar-label joined-control sq-4">Type</span><span class="joined-control bar-readout grow">{FEATURE_TYPES[selectedFeature.type].label}</span></div>
      <div class="theme-toolbar framed field-row"><span class="bar-label joined-control sq-4">Summary</span><span class="joined-control bar-readout grow">{featureSummary(selectedFeature)}</span></div>
      {#if cad.status.get(selectedFeature.id)?.message}<p class="message" role="alert"><iconify-icon icon="mdi:alert-circle-outline"></iconify-icon>{cad.status.get(selectedFeature.id).message}</p>{/if}
      <p class="hint">Double-click a feature in the tree, or press Enter, to edit it.</p>
    </div>
  {:else}
    <div class="theme-toolbar head"><span class="bar-label">Model</span><span class="bar-text">{cad.result?.bodies.length ?? 0} {cad.result?.bodies.length === 1 ? "body" : "bodies"}</span></div>
    <div class="fields">
      {#each cad.result?.bodies ?? [] as body (body.id)}
        {@const size = body.bbox.max.map((value, axis) => value - body.bbox.min[axis])}
        <div class="theme-toolbar framed field-row"><span class="bar-label joined-control body-name">{cad.doc.bodies?.[body.id]?.name ?? body.name}</span></div>
        <div class="theme-toolbar framed field-row"><span class="bar-label joined-control sq-3">Volume</span><span class="joined-control bar-readout grow">{formatNumber(body.volume / MM3_PER_CM3)} cm³</span></div>
        <div class="theme-toolbar framed field-row"><span class="bar-label joined-control sq-3">Surface</span><span class="joined-control bar-readout grow">{formatNumber(body.area / MM2_PER_CM2)} cm²</span></div>
        <div class="theme-toolbar framed field-row"><span class="bar-label joined-control sq-3">Size</span><span class="joined-control bar-readout grow">{size.map(value => formatNumber(Math.round(value * SIZE_ROUNDING) / SIZE_ROUNDING)).join(" × ")} mm</span></div>
      {:else}
        <p class="hint">Start with a sketch: press S, or pick Sketch in the bar above, then choose a plane.</p>
      {/each}
    </div>
  {/if}
</section>

<style>
  .inspector { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: hidden; }
  .head .name { color: var(--text); flex: 1; }
  .kind { justify-content: center; color: var(--accent); }
  .fields { display: flex; flex-direction: column; padding: var(--space-medium); overflow-y: auto; min-height: var(--zero); }
  .fields :global(.field-row) { flex: none; }
  .fields :global(.field-row + .field-row), .fields :global(.field-row + .checklist), .fields :global(.checklist + .field-row) { margin-top: calc(-1 * var(--line-width)); }
  .grow { flex: 1; justify-content: flex-start; min-width: var(--zero); }
  .solved { color: var(--accent); }
  .bad { color: var(--color-error); }
  .body-name { flex: 1; color: var(--text); }
  .wide-button { margin-top: var(--space-medium); height: var(--toolbar-height); justify-content: center; border: var(--line-width) solid var(--line); }
  .wide-button:hover { border-color: var(--strong-line); }
  .message { display: flex; gap: var(--space-small); align-items: flex-start; margin: var(--space-medium) var(--zero) var(--zero); padding: var(--space-small) var(--text-inset); border: var(--line-width) solid var(--color-error); color: var(--color-error); font-size: var(--font-size-small); overflow-wrap: anywhere; }
  .message.warning { border-color: var(--strong-line); color: var(--muted); }
  .message iconify-icon { flex: none; }
  .hint { margin: var(--space-medium) var(--zero) var(--zero); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; }
  .fill { flex: 1; }
  .foot { margin-top: calc(-1 * var(--line-width)); }
</style>
