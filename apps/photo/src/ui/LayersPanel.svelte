<!--
  LayersPanel: the layer stack. Top bar: blend mode and opacity of the active layer. Rows: eye, thumbnail (and mask
  thumbnail), name, lock. Click selects, double-click renames, drag moves (onto a group's middle moves inside it). Bottom bar:
  new layer, group, mask, adjustment, duplicate, delete.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Slider from "./Slider.svelte";
  import Thumb from "./Thumb.svelte";
  import Menu from "./Menu.svelte";
  import {app, activeEditor} from "../state/app.svelte.js";
  import {layerRows, locate, moveNode, updateNode} from "../engine/doc.js";
  import {BLEND_MODES, GROUP_BLEND_MODES} from "../engine/blendModes.js";
  import {ADJUSTMENT_IDS} from "../engine/adjustments.js";
  import {patchNode} from "../commands/layer.js";
  import {canRun, runCommand} from "../commands/registry.js";

  const DROP_EDGE = 0.25;  // the top and bottom quarter of a row drop beside it; the middle drops into a group
  let editor = $derived(activeEditor());
  let rows = $derived(editor ? layerRows(editor.doc.layers) : []);
  let active = $derived(editor?.active ?? null);
  let renaming = $state(null), dropAt = $state(null);
  let dragged = null, pendingOpacity = null;
  let blends = $derived((active?.kind === "group" ? GROUP_BLEND_MODES : BLEND_MODES).map(({id, label}) => ({value: id, label})));
  let opacity = $derived(Math.round((active?.opacity ?? 1) * 100));

  const ACTIONS = [
    {id: "layer.new", label: "New layer"}, {id: "layer.newGroup", label: "New group"}, {id: "layer.maskReveal", label: "Add layer mask"},
    {id: "layer.duplicate", label: "Duplicate layer"}, {id: "layer.delete", label: "Delete layer"},
  ];
  const ADJUST_MENU = {label: "New adjustment layer", items: ADJUSTMENT_IDS.map(id => `adjust.add.${id}`), width: 9};

  /** Command. Make a layer active (and paint on its pixels, not its mask). */
  function select(id, maskMode = false) {
    editor.set({...editor.doc, activeId: id});
    editor.maskMode = maskMode;
  }

  /** Command. Set the blend mode of the active layer. */
  function setBlend(blend) { patchNode(editor, active.id, {blend}, "Blend mode", "mdi:layers-outline"); }

  /** Command. While the opacity slider drags, change the layer without history; the first change remembers the start. */
  function dragOpacity(percent) {
    pendingOpacity ??= editor.doc;
    editor.setNode(active.id, n => ({...n, opacity: percent / 100}));
  }
  /** Command. One history step for the whole opacity drag. */
  function commitOpacity() {
    if (!pendingOpacity) return;
    editor.commit("Layer opacity", editor.doc, {before: pendingOpacity, icon: "mdi:opacity"});
    pendingOpacity = null;
  }

  /** Command. Rename on Enter or blur (an empty name keeps the old one: a layer always has a name). */
  function finishRename(node, name, accept) {
    renaming = null;
    if (accept && name.trim() && name.trim() !== node.name) patchNode(editor, node.id, {name: name.trim()}, "Rename layer", "mdi:rename-box");
  }

  /**
   * Pure function. Where a drop lands: which list and index (counted in the list without the dragged node).
   *
   * @param {object[]} layers - The tree
   * @param {string} dragId
   * @param {string} targetId
   * @param {"above"|"below"|"inside"} place - Relative to the target row, as displayed (top of the stack first)
   * @returns {{parentId: string|null, index: number}}
   *
   * @example dropTarget([{id: "a"}, {id: "b"}, {id: "c"}], "a", "c", "above") // {parentId: null, index: 2}
   * @example dropTarget([{id: "a"}, {id: "b"}, {id: "c"}], "c", "a", "below") // {parentId: null, index: 0}
   */
  function dropTarget(layers, dragId, targetId, place) {
    const target = locate(layers, targetId), from = locate(layers, dragId);
    if (place === "inside") return {parentId: targetId, index: Infinity};
    let index = target.index + (place === "above" ? 1 : 0);
    if (from.parentId === target.parentId && from.index < target.index) index -= 1;
    return {parentId: target.parentId, index};
  }

  /** Query. Which part of a row the pointer is over. */
  function placeOf(event, node) {
    const box = event.currentTarget.getBoundingClientRect(), f = (event.clientY - box.top) / box.height;
    if (f < DROP_EDGE) return "above";
    if (f > 1 - DROP_EDGE) return "below";
    return node.children ? "inside" : f < 0.5 ? "above" : "below";
  }

  /** Command. Drop the dragged layer above, below or into the row under the pointer, as one history step. */
  function drop(event, node) {
    event.preventDefault();
    const place = placeOf(event, node);
    dropAt = null;
    if (!dragged || dragged === node.id) return;
    const where = dropTarget(editor.doc.layers, dragged, node.id, place);
    const layers = moveNode(editor.doc.layers, dragged, where.parentId, where.index === Infinity ? node.children.length : where.index);
    if (layers !== editor.doc.layers) editor.commit("Move layer", {...editor.doc, layers}, {icon: "mdi:drag"});
  }
  /**
   * Command. Svelte action: focus a text field and select all its text, so typing replaces the old name.
   *
   * @param {HTMLInputElement} input
   * @example // <input use:focusAll /> puts the cursor in the field with its text selected
   */
  function focusAll(input) { input.focus(); input.select(); }
  const toggleGroup = node => editor.set({...editor.doc, layers: updateNode(editor.doc.layers, node.id, n => ({...n, collapsed: !n.collapsed}))});
</script>

{#snippet face(node)}
  {#if node.surface}<Thumb surface={node.surface} doc={editor.doc} generation={editor.generation} label="{node.name} pixels" />
  {:else}<span class="kind"><iconify-icon icon={node.children ? "mdi:folder-outline" : node.kind === "fill" ? "mdi:format-color-fill" : "mdi:tune-variant"}></iconify-icon></span>{/if}
{/snippet}

<div class="panel">
  <div class="theme-toolbar attached">
    <div class="bar-slot sq-5"><Dropdown items={blends} value={active?.blend ?? "normal"} ariaLabel="Blend mode" onchange={setBlend} /></div>
    <Slider label="Opacity" value={opacity} min={0} max={100} step={1} unit="%" class="sq-5" disabled={!active} oninput={dragOpacity} oncommit={commitOpacity} />
  </div>
  <ul class="rows" aria-label="Layers">
    {#each rows as {node, depth} (node.id)}
      {@const shown = editor.doc.activeId === node.id}
      <li class="row" class:active={shown} class:hidden={!node.visible} class:drop-above={dropAt?.id === node.id && dropAt.place === "above"} class:drop-below={dropAt?.id === node.id && dropAt.place === "below"} class:drop-inside={dropAt?.id === node.id && dropAt.place === "inside"}
        style:--depth={depth} draggable="true" aria-current={shown}
        ondragstart={event => { dragged = node.id; event.dataTransfer.setData("text/plain", node.id); event.dataTransfer.effectAllowed = "move"; }}
        ondragover={event => { event.preventDefault(); dropAt = {id: node.id, place: placeOf(event, node)}; }} ondragleave={() => { dropAt = null; }} ondrop={event => drop(event, node)} ondragend={() => { dragged = null; dropAt = null; }}>
        <button class="eye icon-button" type="button" aria-pressed={node.visible} aria-label={node.visible ? `Hide ${node.name}` : `Show ${node.name}`} title={node.visible ? "Hide" : "Show"} onclick={() => patchNode(editor, node.id, {visible: !node.visible}, node.visible ? "Hide layer" : "Show layer", node.visible ? "mdi:eye-off-outline" : "mdi:eye-outline")}><iconify-icon icon={node.visible ? "mdi:eye-outline" : "mdi:eye-off-outline"}></iconify-icon></button>
        {#if node.children}<button class="fold icon-button" type="button" aria-label={node.collapsed ? `Open ${node.name}` : `Close ${node.name}`} aria-expanded={!node.collapsed} onclick={() => toggleGroup(node)}><iconify-icon icon={node.collapsed ? "mdi:chevron-right" : "mdi:chevron-down"}></iconify-icon></button>{/if}
        {#if renaming === node.id}
          <div class="body">
            {@render face(node)}
            <input class="rename" value={node.name} aria-label="Layer name" use:focusAll onblur={event => finishRename(node, event.currentTarget.value, true)}
              onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") finishRename(node, "", false); }} />
          </div>
        {:else}
          <button class="body" type="button" onclick={() => select(node.id)} ondblclick={() => { renaming = node.id; }}>
            {@render face(node)}<span class="name">{node.name}</span>
          </button>
        {/if}
        {#if node.mask}
          <button class="mask-thumb" class:on={shown && editor.maskMode} class:off={!node.maskEnabled} type="button" aria-label="Layer mask of {node.name}" title="Layer mask (Shift: turn off)" onclick={event => event.shiftKey ? patchNode(editor, node.id, {maskEnabled: !node.maskEnabled}, "Toggle layer mask", "mdi:eye-off-outline") : select(node.id, true)}><Thumb surface={node.mask} doc={editor.doc} generation={editor.generation} mask label="{node.name} mask" /></button>
        {/if}
        <button class="lock icon-button" class:on={node.locked} type="button" aria-pressed={node.locked} aria-label={node.locked ? `Remove lock from ${node.name}` : `Lock ${node.name}`} title={node.locked ? "Lock off" : "Lock"} onclick={() => patchNode(editor, node.id, {locked: !node.locked}, node.locked ? "Lock off" : "Lock layer", "mdi:lock-outline")}><iconify-icon icon={node.locked ? "mdi:lock-outline" : "mdi:lock-open-variant-outline"}></iconify-icon></button>
      </li>
    {/each}
  </ul>
  <div class="theme-toolbar actions">
    {#each ACTIONS as action (action.id)}
      <button class="icon-button theme-control" type="button" aria-label={action.label} title={action.label} disabled={!canRun(action.id)} onclick={() => runCommand(action.id)}><iconify-icon icon={action.id === "layer.new" ? "mdi:layers-plus" : action.id === "layer.newGroup" ? "mdi:folder-plus-outline" : action.id === "layer.maskReveal" ? "mdi:circle-half-full" : action.id === "layer.duplicate" ? "mdi:content-duplicate" : "mdi:delete-outline"}></iconify-icon></button>
    {/each}
    <Menu up icon="mdi:tune-variant" squares={1} label={ADJUST_MENU.label} items={ADJUST_MENU.items} width={ADJUST_MENU.width} />
  </div>
</div>

<style>
  .panel { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); }
  .attached { margin-bottom: calc(-1 * var(--line-width)); }
  .rows { flex: 1 1 var(--zero); min-height: var(--zero); overflow-y: auto; margin: var(--zero); padding: var(--zero); list-style: none; background: var(--panel); }
  .row { position: relative; display: flex; align-items: stretch; height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); padding-left: calc(var(--depth) * var(--toolbar-step) / 2); cursor: pointer; }
  .row:hover { background: var(--hover); }
  .row.active { background: var(--selection); }
  .row.hidden .name, .row.hidden :global(.thumb) { opacity: var(--disabled-ink); }
  .row.drop-above::before, .row.drop-below::after { content: ""; position: absolute; left: var(--zero); right: var(--zero); height: var(--line-width); background: var(--accent); z-index: var(--sticky-layer); }
  .row.drop-above::before { top: var(--zero); }
  .row.drop-below::after { bottom: calc(-1 * var(--line-width)); }
  .row.drop-inside { outline: var(--line-width) solid var(--accent); outline-offset: calc(-1 * var(--line-width)); }
  .icon-button { display: grid; place-items: center; flex: none; width: var(--toolbar-step); border: var(--zero); background: none; color: var(--muted); cursor: pointer; padding: var(--zero); }
  .icon-button:hover { color: var(--text); background: var(--hover); }
  .fold { width: calc(var(--toolbar-step) / 2); }
  .lock:not(.on) { visibility: hidden; }  /* the lock shows on hover or when on: one icon per row less */
  .row:hover .lock { visibility: visible; }
  .body { display: flex; align-items: center; gap: var(--space-small); flex: 1; min-width: var(--zero); padding: var(--zero) var(--space-small); border: var(--zero); background: none; color: var(--text); text-align: left; cursor: pointer; font-size: var(--font-size-normal); }
  .kind { display: grid; place-items: center; flex: none; width: var(--thumb-size); height: var(--thumb-size); color: var(--muted); }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rename { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); border-bottom: var(--line-width) solid var(--accent); background: var(--panel); outline: none; padding: var(--zero); }
  .mask-thumb { display: grid; place-items: center; flex: none; padding: var(--zero) var(--space-small); border: var(--zero); background: none; cursor: pointer; }
  .mask-thumb.on :global(.thumb) { outline: var(--line-width) solid var(--accent); }
  .mask-thumb.off :global(.thumb) { opacity: var(--disabled-ink); }
  .actions :global(.menu) { margin-left: calc(-1 * var(--line-width)); }
</style>
