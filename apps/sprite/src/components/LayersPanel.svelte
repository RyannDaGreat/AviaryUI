<!--
  The layers pane: one row per layer (top layer first) with visibility, lock and name; bars above for adding,
  duplicating, deleting, reordering, merging and the active layer's opacity.
-->
<script>
  import {tick} from "svelte";
  import {flattenDoc} from "../lib/render.js";
  import {run} from "../lib/commands.js";

  let {ed} = $props();
  const PERCENT = 100;  // opacity is stored 0..1 and shown 0..100
  const doc = $derived(ed.doc);
  const rows = $derived([...doc.layers].reverse());
  const active = $derived(ed.layer);
  const activeIndex = $derived(doc.layers.findIndex(layer => layer.id === active.id));
  let renaming = $state(null);

  /** Command. Merge the active layer into the one below it, flattening each frame. */
  function mergeDown() {
    ed.commitFloating();
    const lowerId = doc.mergeDown(active.id, (document, layers, frameId) => flattenDoc(document, frameId, {layers, all: true}));
    if (lowerId === null) return ed.say("Merge down needs a pixel layer below");
    ed.layerId = lowerId;
  }

  /** Command. Start renaming a layer: its name becomes a text field, focused with the text selected. */
  async function startRename(layer) {
    renaming = layer.id;
    await tick();
    const field = document.querySelector("input.layer-name");
    field?.focus();
    field?.select();
  }

  /** Command. End a rename; Escape (cancel) leaves the name as it was. */
  function endRename(layer, event, save) {
    renaming = null;
    const name = event.currentTarget.value.trim();
    if (save && name && name !== layer.name) doc.setLayer(layer.id, {name}, "Rename layer");
  }

  /** Command. Set the active layer's opacity from the field (0..100, clamped into range by the field's own limits). */
  function setOpacity(event) {
    const value = Math.max(0, Math.min(PERCENT, Number(event.currentTarget.value)));
    if (Number.isNaN(value)) return;
    doc.setLayer(active.id, {opacity: value / PERCENT}, "Layer opacity");
  }
</script>

<section class="panel" aria-label="Layers">
  <div class="theme-toolbar">
    <span class="bar-label joined-control sq-3">Layers</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="New layer" title="New layer" onclick={() => run("newLayer")}><iconify-icon icon="mdi:layers-plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Duplicate layer" title="Duplicate" onclick={() => { ed.layerId = doc.duplicateLayer(active.id); }}><iconify-icon icon="mdi:content-duplicate"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Delete layer" title="Delete" disabled={doc.layers.length < 2} onclick={() => doc.removeLayer(active.id)}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  </div>
  <div class="theme-toolbar">
    <label class="joined-control bar-input sq-5"><span>Opacity</span><input type="number" min="0" max="100" aria-label="Layer opacity" value={Math.round(active.opacity * PERCENT)} onchange={setOpacity} /></label>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Move layer up" title="Up" disabled={activeIndex >= doc.layers.length - 1} onclick={() => doc.moveLayer(active.id, activeIndex + 1)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Move layer down" title="Down" disabled={activeIndex <= 0} onclick={() => doc.moveLayer(active.id, activeIndex - 1)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Merge down" title="Merge down" disabled={activeIndex <= 0 || doc.layers[activeIndex - 1].kind !== "pixels" || active.kind !== "pixels"} onclick={mergeDown}><iconify-icon icon="mdi:arrow-collapse-down"></iconify-icon></button>
  </div>
  <div class="panel-body list" role="listbox" aria-label="Layer list">
    {#each rows as layer (layer.id)}
      <div class="theme-toolbar row" class:current={layer.id === active.id}>
        <button class="icon-button theme-control" type="button" aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`} aria-pressed={layer.visible} title={layer.visible ? "Hide" : "Show"}
          onclick={() => doc.setLayer(layer.id, {visible: !layer.visible}, "Layer visibility")}><iconify-icon icon={layer.visible ? "mdi:eye-outline" : "mdi:eye-off-outline"}></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label={layer.locked ? `Allow edits to ${layer.name}` : `Lock ${layer.name}`} aria-pressed={layer.locked} title={layer.locked ? "Locked" : "Lock"}
          onclick={() => doc.setLayer(layer.id, {locked: !layer.locked}, "Layer lock")}><iconify-icon icon={layer.locked ? "mdi:lock-outline" : "mdi:lock-open-variant-outline"}></iconify-icon></button>
        {#if renaming === layer.id}
          <input class="layer-name bar-name" type="text" aria-label="Layer name" value={layer.name}
            onblur={event => renaming === layer.id && endRename(layer, event, true)}
            onkeydown={event => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") endRename(layer, event, false); }} />
        {:else}
          <button class="theme-control name" class:active={layer.id === active.id} type="button" role="option" aria-selected={layer.id === active.id} title="Double-click to rename"
            onclick={() => (ed.layerId = layer.id)} ondblclick={() => startRename(layer)}>
            {#if layer.kind === "tiles"}<iconify-icon icon="mdi:grid"></iconify-icon>{/if}<span>{layer.name}</span>
          </button>
        {/if}
      </div>
    {/each}
  </div>
</section>

<style>
  .list { overflow: auto; }
  :global(.theme-toolbar.row button.theme-control.name) { flex: 1; justify-content: flex-start; text-transform: none; font-family: var(--font-interface); font-size: var(--font-size-normal); min-width: var(--zero); }
  .name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar-name { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); background: var(--panel); padding: var(--zero) var(--text-inset); color: var(--text); outline: none; box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
</style>
