<!--
  ParamRow: one node parameter as a one-square bar: its name (three squares), then the control that fits its kind
  (slider, switch, menu, colour, two sliders, seed). Curves and colour ramps get a name bar with the editor beneath.
  Edits change the node's params at once (the GPU follows live); `oncommit(label)` ends the gesture as one undo step.
-->
<script>
  import {keepTyping} from "./typing.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import SliderField from "./SliderField.svelte";
  import CurveEditor from "./CurveEditor.svelte";
  import RampEditor from "./RampEditor.svelte";
  import {rgbHex, hexRgb} from "./colors.js";

  let {param, node, oncommit} = $props();
  const CURVE_SQUARES = 5;   // height of the curve editor, in squares
  const SEED_RANGE = 1000;   // the seed slider spans this many seeds (typed seeds can be any number)
  const ANGLE_MAX = 360;

  const value = $derived(node.params[param.id]);
  /** Command. Sets this param's value (live). */
  const set = next => { node.params[param.id] = next; };
  /** Command. Ends the gesture: one undo step named after the param. */
  const commit = () => oncommit(param.name);
  const ENUM_ITEMS = $derived(param.kind === "enum" ? param.options.map((label, index) => ({value: index, label})) : []);
  const range = $derived({min: param.min ?? 0, max: param.max ?? ANGLE_MAX});
  /** Command. Sets one component of a vec2. */
  const setVec = (index, next) => set(index === 0 ? [next, value[1]] : [value[0], next]);
  /** Command. A new random seed. */
  const roll = () => { set(Math.floor(Math.random() * SEED_RANGE)); commit(); };
</script>

{#if param.kind === "curve"}
  <div class="theme-toolbar" aria-label={param.name}><span class="bar-label joined-control fillbar">{param.name}</span></div>
  <div class="editor" style:height="calc({CURVE_SQUARES} * var(--toolbar-step))"><CurveEditor points={value} onchange={set} oncommit={commit} /></div>
{:else if param.kind === "ramp"}
  <div class="theme-toolbar" aria-label={param.name}><span class="bar-label joined-control fillbar">{param.name}</span></div>
  <RampEditor stops={value} onchange={set} oncommit={commit} />
{:else}
  <div class="theme-toolbar" aria-label={param.name}>
    <span class="bar-label joined-control label">{param.name}</span>
    {#if param.kind === "float" || param.kind === "int" || param.kind === "angle"}
      <SliderField {value} {...range} step={param.step ?? 0} integer={param.kind === "int"} unit={param.kind === "angle" ? "°" : ""} label={param.name} onchange={set} oncommit={commit} />
    {:else if param.kind === "bool"}
      <button class="theme-control toggle" class:active={value} type="button" aria-pressed={value} aria-label={param.name} onclick={() => { set(!value); commit(); }}>{value ? "On" : "Off"}</button>
    {:else if param.kind === "enum"}
      <div class="bar-slot bar-fill"><Dropdown items={ENUM_ITEMS} {value} ariaLabel={param.name} onchange={next => { set(next); commit(); }} /></div>
    {:else if param.kind === "vec2"}
      <SliderField value={value[0]} {...range} step={param.step ?? 0} label="{param.name} x" onchange={next => setVec(0, next)} oncommit={commit} />
      <SliderField value={value[1]} {...range} step={param.step ?? 0} label="{param.name} y" onchange={next => setVec(1, next)} oncommit={commit} />
    {:else if param.kind === "color"}
      <label class="joined-control swatch sq-1" title="Colour"><input type="color" value={rgbHex(value)} aria-label={param.name} oninput={event => set([...hexRgb(event.currentTarget.value), value[3]])} onchange={commit} /></label>
      <label class="joined-control bar-input bar-fill"><input type="text" value={rgbHex(value)} aria-label="{param.name} hex" spellcheck="false"
        onkeydown={event => { keepTyping(event); if (event.key === "Enter") event.currentTarget.blur(); }}
        onchange={event => { if (/^#[0-9a-f]{6}$/i.test(event.currentTarget.value)) { set([...hexRgb(event.currentTarget.value), value[3]]); commit(); } else event.currentTarget.value = rgbHex(value); }} /></label>
    {:else if param.kind === "seed"}
      <SliderField {value} min={0} max={SEED_RANGE} integer label={param.name} onchange={set} oncommit={commit} />
      <button class="icon-button theme-control" type="button" aria-label="Random seed" title="Random" onclick={roll}><iconify-icon icon="mdi:dice-multiple-outline"></iconify-icon></button>
    {/if}
  </div>
{/if}

<style>
  .label { width: var(--field-label-width); justify-content: flex-start; flex: none; overflow: hidden; text-overflow: ellipsis; }
  .fillbar { flex: 1; justify-content: flex-start; }
  .toggle { flex: 1; justify-content: center; }
  .editor { border-bottom: var(--line-width) solid var(--line); }
  .swatch { display: block; padding: var(--zero); }
  .swatch input { display: block; width: var(--full); height: var(--full); padding: var(--zero); border: var(--zero); background: none; cursor: pointer; appearance: none; }
  .swatch input::-webkit-color-swatch-wrapper { padding: var(--zero); }
  .swatch input::-webkit-color-swatch { border: var(--zero); }
</style>
