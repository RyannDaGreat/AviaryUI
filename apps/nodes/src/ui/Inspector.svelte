<!--
  Inspector: the parameters of the selected node, one bar per parameter. With nothing selected it shows the graph itself
  (name, working resolution, seed, animation clock). A selected frame shows its name and colour; several selected items
  show a count and the group commands.
-->
<script>
  import {keepTyping} from "./typing.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import ParamRow from "./ParamRow.svelte";
  import SliderField from "./SliderField.svelte";
  import {defOf, defaultParams} from "../engine/registry.js";
  import {doc, ui, commit, RESOLUTIONS} from "../graph/doc.svelte.js";
  import {runtime, markDirty} from "../graph/runtime.svelte.js";
  import {FRAME_COLORS, deleteSelection} from "../graph/edit.svelte.js";

  const SEED_RANGE = 1000;
  const RESOLUTION_ITEMS = RESOLUTIONS.map(size => ({value: size, label: `${size} x ${size}`}));
  const selectedNodes = $derived(doc.nodes.filter(node => ui.selected.includes(node.id)));
  const selectedFrames = $derived(doc.frames.filter(frame => ui.selected.includes(frame.id)));
  const node = $derived(ui.selected.length === 1 ? selectedNodes[0] : null);
  const frame = $derived(ui.selected.length === 1 ? selectedFrames[0] : null);
  const def = $derived(node ? defOf(node.type) : null);

  /** Command. Records a parameter edit as one undo step. */
  const record = name => commit(`Set ${name}`);
  /** Command. Puts a node's parameters back to their defaults. */
  function resetParams() { node.params = defaultParams(def); commit("Reset parameters"); }
  /** Command. Renames a node (an empty name goes back to the type's name). */
  function rename(text) { if (text.trim()) node.label = text.trim(); else delete node.label; commit("Rename node"); }
  /** Command. Sets the working resolution. */
  const setResolution = size => { doc.settings.resolution = size; commit("Resolution"); };
  /** Command. Sets the graph seed. */
  const setSeed = seed => { doc.settings.seed = seed; };
  /** Command. Formats the clock as seconds. */
  const clockText = $derived(`${runtime.time.toFixed(1)} s`);
</script>

<section class="inspector" aria-label="Inspector">
  {#if node}
    <div class="theme-toolbar" aria-label="Node"><span class="bar-label joined-control icon"><iconify-icon icon={def.icon}></iconify-icon></span>
      <span class="bar-text bar-fill heading">{def.name}</span>
      <button class="icon-button theme-control" type="button" aria-label="Reset parameters" title="Reset" disabled={!def.params.length} onclick={resetParams}><iconify-icon icon="mdi:restore"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Delete node" title="Delete" onclick={deleteSelection}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button></div>
    <div class="rows">
      <div class="theme-toolbar" aria-label="Name"><span class="bar-label joined-control sq-3 label">Name</span>
        <label class="joined-control bar-input bar-fill"><input type="text" value={node.label ?? ""} placeholder={def.name} aria-label="Node name" spellcheck="false" onkeydown={event => { keepTyping(event); if (event.key === "Enter") event.currentTarget.blur(); }} onchange={event => rename(event.currentTarget.value)} /></label></div>
      {#each def.params as param (param.id)}<ParamRow {param} {node} oncommit={record} />{/each}
      {#if !def.params.length}<p class="empty">This node has no parameters.</p>{/if}
    </div>
  {:else if frame}
    <div class="theme-toolbar" aria-label="Group"><span class="bar-label joined-control icon"><iconify-icon icon="mdi:vector-rectangle"></iconify-icon></span><span class="bar-text bar-fill heading">Group</span>
      <button class="icon-button theme-control" type="button" aria-label="Delete group" title="Delete" onclick={deleteSelection}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button></div>
    <div class="rows">
      <div class="theme-toolbar" aria-label="Name"><span class="bar-label joined-control sq-3 label">Name</span>
        <label class="joined-control bar-input bar-fill"><input type="text" value={frame.title} aria-label="Group name" spellcheck="false" onkeydown={event => { keepTyping(event); if (event.key === "Enter") event.currentTarget.blur(); }} onchange={event => { frame.title = event.currentTarget.value; commit("Rename group"); }} /></label></div>
      <div class="theme-toolbar" aria-label="Colour"><span class="bar-label joined-control sq-3 label">Colour</span>
        {#each {length: FRAME_COLORS} as _, index}
          <button class="theme-control swatch-button" class:active={(frame.color ?? 0) === index} type="button" aria-label="Colour {index + 1}" aria-pressed={(frame.color ?? 0) === index} style:--swatch="var(--frame-{index})" onclick={() => { frame.color = index; commit("Group colour"); }}></button>
        {/each}</div>
    </div>
  {:else if ui.selected.length > 1}
    <div class="theme-toolbar" aria-label="Selection"><span class="bar-label joined-control icon"><iconify-icon icon="mdi:select-multiple"></iconify-icon></span><span class="bar-text bar-fill heading">{ui.selected.length} selected</span>
      <button class="icon-button theme-control" type="button" aria-label="Delete selection" title="Delete" onclick={deleteSelection}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button></div>
    <p class="empty">Several items are selected. Click one to edit it.</p>
  {:else}
    <div class="theme-toolbar" aria-label="Graph"><span class="bar-label joined-control icon"><iconify-icon icon="mdi:graph-outline"></iconify-icon></span><span class="bar-text bar-fill heading">Graph</span></div>
    <div class="rows">
      <div class="theme-toolbar" aria-label="Graph name"><span class="bar-label joined-control sq-3 label">Name</span>
        <label class="joined-control bar-input bar-fill"><input type="text" value={doc.name} aria-label="Graph name" spellcheck="false" onkeydown={event => { keepTyping(event); if (event.key === "Enter") event.currentTarget.blur(); }} onchange={event => { doc.name = event.currentTarget.value || "Untitled"; commit("Rename graph"); }} /></label></div>
      <div class="theme-toolbar" aria-label="Resolution"><span class="bar-label joined-control sq-3 label">Resolution</span>
        <div class="bar-slot bar-fill"><Dropdown items={RESOLUTION_ITEMS} value={doc.settings.resolution} ariaLabel="Working resolution" onchange={setResolution} /></div></div>
      <div class="theme-toolbar" aria-label="Seed"><span class="bar-label joined-control sq-3 label">Seed</span>
        <SliderField value={doc.settings.seed} min={0} max={SEED_RANGE} integer label="Seed" onchange={setSeed} oncommit={() => commit("Seed")} /></div>
      <div class="theme-toolbar" aria-label="Clock"><span class="bar-label joined-control sq-3 label">Clock</span>
        <span class="joined-control bar-readout bar-fill">{clockText}</span>
        <button class="icon-button theme-control" type="button" aria-label="Rewind" title="Rewind" onclick={() => { runtime.time = 0; markDirty(); }}><iconify-icon icon="mdi:skip-backward"></iconify-icon></button>
        <button class="icon-button theme-control" class:active={runtime.playing} type="button" aria-label="Play animation" aria-pressed={runtime.playing} onclick={() => { runtime.playing = !runtime.playing; markDirty(); }}><iconify-icon icon={runtime.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button></div>
      <p class="empty">{doc.nodes.length} nodes, {doc.links.length} cables. Select a node to edit its parameters.</p>
    </div>
  {/if}
</section>

<style>
  .inspector { display: flex; flex-direction: column; flex: 1; min-height: var(--zero); background: var(--panel); }
  .rows { flex: 1; min-height: var(--zero); overflow-y: auto; overflow-x: hidden; }
  .rows > :global(.theme-toolbar:first-child) { margin-top: var(--zero); }
  .heading { font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--text); }
  .icon { width: var(--toolbar-height); padding: var(--zero); justify-content: center; }
  .label { justify-content: flex-start; }
  .empty { margin: var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
  .swatch-button { flex: 1; background: var(--swatch); padding: var(--zero); }
  :global(:root body) .inspector .swatch-button:hover:not(:disabled) { background: var(--swatch); }
  .swatch-button.active { box-shadow: inset var(--zero) var(--zero) var(--zero) calc(2 * var(--line-width)) var(--panel); }
</style>
