<!--
  Inspector: one bar that edits the selected part (its props) or wire (colour). Rotate and Delete sit at the right end in every state,
  so they never move; the name sits at the left.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {project, checkpoint} from "../state/project.svelte.js";
  import {PART_TYPES, fullProps, WIRE_COLORS} from "../parts/catalog.js";
  import {setPartProp} from "../state/runtime.svelte.js";

  let {selection, onrotate = () => {}, ondelete = () => {}} = $props();

  const COLOR_NAMES = {"#d94141": "Red", "#2f6fd6": "Blue", "#2f9e57": "Green", "#e0a620": "Yellow", "#222222": "Black", "#8a52c8": "Purple", "#e07a2c": "Orange", "#e8e8e8": "White"};
  const part = $derived(selection?.kind === "part" ? project.circuit.parts.find(p => p.id === selection.id) : null);
  const wire = $derived(selection?.kind === "wire" ? project.circuit.wires.find(w => w.id === selection.id) : null);
  const def = $derived(part ? PART_TYPES[part.type] : null);
  const props = $derived(part ? fullProps(part) : {});

  /** Command. Sets a part prop; static props are an undo step, runtime props (knob, temperature) pass straight to the simulator. */
  function setProp(propDef, value) {
    if (!propDef.runtime) checkpoint();
    part.props[propDef.key] = value;
    if (propDef.runtime) setPartProp(part.id, propDef.key, value);
  }
  /** Command. Changes the selected wire's colour. */
  function setColor(color) {
    checkpoint();
    wire.color = color;
  }
  /** Pure function. A readable value of a range prop. @example format({step: 0.5, unit: "°C"}, 22) // "22.0 °C" */
  const format = (propDef, value) => `${propDef.step < 1 ? Number(value).toFixed(1) : Math.round(value)}${propDef.unit ? " " + propDef.unit : ""}`;
</script>

<div class="theme-toolbar" aria-label="Selection">
  {#if part}
    <span class="bar-label joined-control" use:squares={{min: 3}}>{def.name.toLowerCase().includes(part.id.toLowerCase()) ? def.name : `${def.name} ${part.id}`}</span>
    {#each def.props as propDef (propDef.key)}
      {#if propDef.kind === "choice"}
        <div class="bar-slot sq-4"><Dropdown items={propDef.options} value={props[propDef.key]} ariaLabel={propDef.label} onchange={value => setProp(propDef, value)} /></div>
      {:else if propDef.kind === "range"}
        <label class="joined-control bar-slider sq-8"><span>{propDef.label}</span>
          <input type="range" min={propDef.min} max={propDef.max} step={propDef.step} value={props[propDef.key]} aria-label={propDef.label} oninput={event => setProp(propDef, Number(event.target.value))} />
          <output>{format(propDef, props[propDef.key])}</output></label>
      {/if}
    {/each}
  {:else if wire}
    <span class="bar-label joined-control" use:squares={{min: 3}}>Wire {wire.id}</span>
    <div class="bar-slot sq-4"><Dropdown items={WIRE_COLORS.map(value => ({value, label: COLOR_NAMES[value]}))} value={wire.color} ariaLabel="Wire colour" onchange={setColor} /></div>
  {:else}
    <span class="bar-text">Select a part or wire to edit it. Drag from any hole or pin to run a wire.</span>
  {/if}
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Rotate" title="Rotate (R)" disabled={!part || def?.single} onclick={onrotate}><iconify-icon icon="mdi:rotate-right"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete" title="Delete (Del)" disabled={!selection} onclick={ondelete}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
</div>

<style>
  .bar-slider { display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; white-space: nowrap; }
  .bar-slider input { flex: 1; min-width: var(--zero); }
  .bar-slider output { min-width: calc(var(--toolbar-height) * 1.25); text-align: right; color: var(--text); font-family: var(--font-code); text-transform: none; }
</style>
