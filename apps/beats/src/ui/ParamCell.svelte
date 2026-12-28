<!--
  ParamCell: one parameter in a grid cell of the inspector, drawn from its spec: a knob (number, int), a menu (enum) or a
  toggle (bool), with the label under it. Turning a knob is one undo step per drag; right-click opens the parameter menu.
  Props: spec, params (live object holding the value under spec.key), target (automation target or null), menu (ParamMenu),
  hint (optional text that replaces the label, e.g. a delay time in ms), onread(spec, text) (called with the value text on hover and change).
-->
<script>
  import Knob from "./Knob.svelte";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {beginGesture, endGesture, edit} from "../state/app.svelte.js";
  import {formatValue} from "../model/specs.js";
  import {isKnob} from "./paramLayout.js";

  let {spec, params, target = null, menu, hint = null, onread = () => {}} = $props();

  const value = $derived(params[spec.key]);

  /** Command. Report the value text to the section header. */
  const read = () => onread(spec, formatValue(spec, params[spec.key]));
  /** Command. Set a value in one undo step (menus and toggles). */
  function setOnce(next) { edit(() => { params[spec.key] = next; }); read(); }
  /** Command. A knob moved: set the value directly (the drag is one undo step through begin and end). */
  function turn(next) { params[spec.key] = next; read(); }
</script>

<div class="cell" role="group" aria-label={spec.label} onpointerenter={read}
  oncontextmenu={event => menu.openAt(event, {target, reset: () => edit(() => { params[spec.key] = spec.default; })})}>
  <div class="slot">
    {#if isKnob(spec)}
      <Knob {spec} {value} tip={false} onbegin={beginGesture} onend={endGesture} onchange={turn} />
    {:else if spec.kind === "bool"}
      <button class="toggle" class:on={value} type="button" aria-pressed={value} aria-label={spec.label} onclick={() => setOnce(!value)}>{value ? "On" : "Off"}</button>
    {:else}
      <SearchableDropdown label={spec.label} items={spec.options.map(option => ({value: option, label: option}))} {value} widen={2} searchPlaceholder={`Find ${spec.label.toLowerCase()}`} onchange={setOnce} />
    {/if}
  </div>
  <span class="label">{hint ?? spec.label}</span>
</div>

<style>
  .cell { height: var(--knob-cell-height); display: flex; flex-direction: column; box-shadow: inset calc(-1 * var(--line-width)) var(--zero) var(--line), inset var(--zero) calc(-1 * var(--line-width)) var(--line); min-width: var(--zero); }  /* the right and bottom line: cells share them */
  .slot { height: var(--toolbar-height); flex: none; display: grid; place-items: center; position: relative; }
  .label { flex: 1; display: flex; align-items: flex-start; justify-content: center; color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: var(--zero) var(--space-small); }
  .toggle { position: absolute; inset: var(--zero) var(--line-width) var(--zero) var(--zero); border: var(--zero); background: transparent; color: var(--muted); cursor: pointer; font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; }
  .toggle:hover { background: var(--hover); }
  .toggle.on { color: var(--accent-contrast); background: var(--accent); }
  .toggle:focus { outline: none; box-shadow: inset 0 0 0 var(--line-width) var(--strong-line); }
  .slot :global(.searchable-dropdown), .slot :global(.dd) { position: absolute; inset: var(--zero) var(--line-width) var(--zero) var(--zero); width: auto; height: var(--full); }
  .slot :global(.dd-trigger) { height: var(--full); min-height: var(--zero); border: var(--zero); background: transparent; justify-content: center; padding: var(--zero) var(--space-small); font-size: var(--font-size-small); gap: var(--zero); }
  .slot :global(.dd-trigger:hover), .slot :global(.dd-trigger.dd-open) { background: var(--hover); }
  .slot :global(.dropdown-value) { text-align: center; flex: 0 1 auto; }
</style>
