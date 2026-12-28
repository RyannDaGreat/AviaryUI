<!--
  TextSection — the Format pane's text settings for the selected text shapes (or the text being edited): autofit,
  vertical alignment, inset (padding), columns, word wrap, and paragraph spacing (line spacing, space before/after).
  Rows are bars: a 3-square label, then controls in whole squares. Blank values mean the selection is mixed.
-->
<script>
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import NumberField from "../../components/ui/NumberField.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {beginGesture, endGesture} from "../../lib/state/app.svelte.js";
  import {textState, setBodyKey, setParagraphKey} from "../../lib/text/commands.js";

  let {elements = []} = $props();
  const state = $derived(textState());
  const padding = $derived(state?.padding === undefined ? null : JSON.parse(state.padding));
  // (agent-audit2) short labels beside the row label "Autofit": the long ones were cut off in the pane's slot in wide theme fonts
  const AUTOFITS = [{value: "none", label: "Do not autofit"}, {value: "shrink", label: "Shrink text"}, {value: "resize", label: "Resize shape"}];
  const VALIGNS = [{value: "top", label: "Top", icon: "mdi:format-vertical-align-top"}, {value: "middle", label: "Middle", icon: "mdi:format-vertical-align-center"},
    {value: "bottom", label: "Bottom", icon: "mdi:format-vertical-align-bottom"}];
  const SIDES = [{index: 3, label: "L", name: "Left inset"}, {index: 1, label: "R", name: "Right inset"}, {index: 0, label: "T", name: "Top inset"}, {index: 2, label: "B", name: "Bottom inset"}];

  /** Command. Scrubbing a field is one undo step. @param {"start"|"end"} phase */
  function gesture(phase) {
    if (phase === "start") beginGesture("Format text"); else endGesture();
  }

  /** Command. Set one side of the inset (the other sides keep their values). @param {number} index @param {number} value */
  function setInset(index, value) {
    const next = [...(padding ?? [0, 0, 0, 0])];
    next[index] = value;
    setBodyKey("Text inset", "padding", next);
  }
</script>

<div class="theme-toolbar pane-title"><span class="bar-label">Text</span></div>
{#if state}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Autofit</span>
    <div class="bar-slot fill"><Dropdown items={AUTOFITS} value={state.autofit} placeholder="" ariaLabel="Autofit" onchange={value => setBodyKey("Autofit", "autofit", value)} /></div>
  </div>
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Vertical</span>
    {#each VALIGNS as v}
      <button class="icon-button theme-control" class:active={state.vAlign === v.value} type="button" aria-label="Align {v.label.toLowerCase()}" aria-pressed={state.vAlign === v.value}
        onclick={() => setBodyKey("Vertical alignment", "vAlign", v.value)}><iconify-icon icon={v.icon}></iconify-icon></button>
    {/each}
  </div>
  {#each [SIDES.slice(0, 2), SIDES.slice(2)] as pair, row}
    <div class="theme-toolbar">
      <span class="bar-label sq-3">{row === 0 ? "Inset L R" : "Inset T B"}</span>
      {#each pair as side}<!-- min 0: CSS has no negative padding -->
        <NumberField class="sq-2" label={side.label} name={side.name} value={padding?.[side.index]} min={0} ongesture={gesture} onchange={value => setInset(side.index, value)} />
      {/each}
    </div>
  {/each}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Columns</span>
    <!-- min 1: a text body needs at least one column to hold its text -->
    <NumberField class="sq-2" name="Columns" value={state.columns} min={1} ongesture={gesture} onchange={value => setBodyKey("Columns", "columns", Math.round(value))} />
    <button class="theme-control wrap" class:active={state.wrap !== false} type="button" aria-pressed={state.wrap !== false} use:squares={{min: 2}}
      onclick={() => setBodyKey("Word wrap", "wrap", state.wrap === false ? undefined : false)}><iconify-icon icon="mdi:wrap"></iconify-icon>Wrap</button>
  </div>
  <div class="theme-toolbar pane-title"><span class="bar-label">Paragraph</span></div>
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Line</span>
    <!-- min 0: CSS has no negative line height -->
    <NumberField class="sq-2" name="Line spacing" value={state.lineHeight} step={0.05} decimals={2} min={0} ongesture={gesture} onchange={value => setParagraphKey("lineHeight", value, "Line spacing")} />
  </div>
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Spacing</span>
    <NumberField class="sq-2" label="↑" name="Space before" value={state.spaceBefore} ongesture={gesture} onchange={value => setParagraphKey("spaceBefore", value, "Space before")} />
    <NumberField class="sq-2" label="↓" name="Space after" value={state.spaceAfter} ongesture={gesture} onchange={value => setParagraphKey("spaceAfter", value, "Space after")} />
  </div>
{/if}

<style>
  .fill { flex: 1; min-width: var(--zero); }
  .wrap { gap: var(--space-small); }
</style>
