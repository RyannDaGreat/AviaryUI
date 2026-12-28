<!--
  ParamPanel: every parameter of a spec list, generated from the specs (nothing is special-cased per instrument or effect).
  Specs group into foldable sections; a section's numbers, enums and switches fill a grid of cells (knob, menu or toggle with
  the label under it) and samples and tracks get full-width rows. The section header shows the value last touched or hovered.
  Props: specs, params (live object), menu (ParamMenu), targetFor(spec) -> automation target or null, ownerTrackId,
  hintFor(spec) -> text or null (replaces a cell's label), before (snippet(groupName) drawn at the top of a section's body).
-->
<script>
  import ParamCell from "./ParamCell.svelte";
  import ParamRow from "./ParamRow.svelte";
  import {sections} from "./paramLayout.js";

  let {specs, params, menu, targetFor = () => null, ownerTrackId = null, hintFor = () => null, before = undefined} = $props();

  let closed = $state({});
  let read = $state({group: null, text: ""});

  const groups = $derived(sections(specs));
  /** Command. Remember the value text to show in the section header. */
  const onread = (spec, text) => { read = {group: spec.group, text: `${spec.label} ${text}`}; };
</script>

{#each groups as section (section.group)}
  <div class="theme-toolbar head">
    <button class="theme-control fold" type="button" aria-expanded={!closed[section.group]} onclick={() => { closed[section.group] = !closed[section.group]; }}>
      <iconify-icon icon={closed[section.group] ? "mdi:chevron-right" : "mdi:chevron-down"}></iconify-icon>{section.group}
    </button>
    <span class="bar-readout value" role="status">{read.group === section.group ? read.text : ""}</span>
  </div>
  {#if !closed[section.group]}
    {@render before?.(section.group)}
    {#each section.chunks as chunk, index (chunk.kind === "row" ? chunk.spec.key : `cells-${index}`)}
      {#if chunk.kind === "cells"}
        <div class="grid">
          {#each chunk.specs as spec (spec.key)}
            <ParamCell {spec} {params} {menu} target={targetFor(spec)} hint={hintFor(spec)} {onread} />
          {/each}
        </div>
      {:else}
        <ParamRow spec={chunk.spec} {params} {ownerTrackId} />
      {/if}
    {/each}
  {/if}
{/each}

<style>
  .fold { flex: 1; min-width: var(--zero); justify-content: flex-start; }
  .head { position: relative; }
  .value { position: absolute; top: var(--zero); bottom: var(--zero); right: var(--zero); max-width: 60%; justify-content: flex-end; pointer-events: none; }  /* over the fold button: no stub cell, nothing shifts when text appears */
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--knob-cell-width), 1fr)); margin-top: calc(-1 * var(--line-width)); }  /* the header's bottom line is the cells' top line */
  .grid + :global(.theme-toolbar) { margin-top: calc(-1 * var(--line-width)); }  /* and the cells' bottom line is the next bar's top line */
</style>
