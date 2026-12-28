<!--
  FeatureTree: the history of the part, top to bottom. Origin planes (double-click: sketch on it), the features with
  their status, the rollback bar (drag it to build only the features above it) and the bodies with visibility.
  Click selects, double-click edits, the arrows move the selection. Enter, F2, Delete and Alt+↑/↓ are commands (commandlist.js).
-->
<script>
  import {tick} from "svelte";
  import {cad} from "./store.svelte.js";
  import {ui} from "./ui.svelte.js";
  import {FEATURE_TYPES, featureSummary} from "../cad/features.js";
  import {PLANE_NAMES} from "../cad/model.js";
  import {removeFeature} from "./actions.js";

  let {onsketchon = () => {}, onhoverfeature = () => {}} = $props();  // onsketchon(planeName): new sketch on a base plane
  let list = $state();
  let dragRollback = $state(null);  // row index under the pointer while the rollback bar is dragged

  const features = $derived(cad.doc.features);
  const rollback = $derived(cad.doc.rollback ?? features.length - 1);
  const shownRollback = $derived(dragRollback ?? rollback);
  const bodies = $derived(cad.result?.bodies ?? []);

  $effect(() => {  // the name field opens for ui.renaming (set by the pencil, F2 or a command): focus it with its text selected
    if (ui.renaming === null) return;
    tick().then(() => {
      const input = list?.querySelector("input.rename");
      input?.focus();
      input?.select();
    });
  });

  /** Command. Applies or abandons a rename. */
  function endRename(input, keep) {
    if (ui.renaming === null) return;
    const id = ui.renaming;
    ui.renaming = null;
    if (keep && input.value.trim()) cad.renameFeature(id, input.value);
  }

  /** Command. Arrows on the list move the selection. */
  function keydown(event) {
    if (event.altKey || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    event.preventDefault();
    const at = features.findIndex(feature => feature.id === cad.selected);
    const next = Math.min(features.length - 1, Math.max(0, at + (event.key === "ArrowDown" ? 1 : -1)));
    if (features[next]) cad.selected = features[next].id;
  }

  /**
   * Command. Drags the rollback bar: the row under the pointer becomes the last one built. The bar's element is replaced
   * each time it moves to another row, so the listeners sit on the window, not on the bar.
   */
  function dragBar(event) {
    event.preventDefault();
    const rows = [...list.querySelectorAll("li.feature")];
    const move = moveEvent => {
      const y = moveEvent.clientY;
      let index = -1;
      rows.forEach((row, i) => { const box = row.getBoundingClientRect(); if (y > box.top + box.height / 2) index = i; });
      dragRollback = index;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (dragRollback !== null && dragRollback !== rollback) cad.rollTo(dragRollback);
      dragRollback = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  /** Command. Shows or hides a body. */
  function toggleBody(id) {
    cad.change(draft => { draft.bodies[id] = {...draft.bodies[id], hidden: !draft.bodies[id]?.hidden}; }, {rebuild: false});
  }
</script>

<section class="tree" aria-label="Feature tree">
  <div class="theme-toolbar">
    <span class="bar-label">Features</span>
    <span class="bar-text">{features.length}</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Roll to end" disabled={cad.doc.rollback === null} onclick={() => cad.rollTo(null)}><iconify-icon icon="mdi:arrow-collapse-down"></iconify-icon></button>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions (the list takes the arrows; its other keys are commands) -->
  <ul class="rows" role="listbox" aria-label="Features" tabindex="0" bind:this={list} onkeydown={keydown}>
    <li class="group" role="presentation">Origin</li>
    {#each Object.entries(PLANE_NAMES) as [plane, name] (plane)}
      <li class="row plane" role="option" aria-selected="false" title="Double-click: sketch on it" ondblclick={() => onsketchon(plane)}>
        <iconify-icon icon="mdi:square-outline"></iconify-icon><span class="name">{name}</span><span class="summary">{plane}</span>
      </li>
    {/each}
    <li class="group" role="presentation">History</li>
    {#each features as feature, i (feature.id)}
      {@const status = cad.status.get(feature.id)}
      <!-- svelte-ignore a11y_click_events_have_key_events (keys are handled by the list) -->
      <li class="row feature" class:selected={cad.selected === feature.id} class:editing={cad.editing === feature.id} class:off={feature.suppressed || i > shownRollback}
        role="option" aria-selected={cad.selected === feature.id} data-id={feature.id}
        onclick={() => cad.selected = feature.id} ondblclick={() => cad.editExisting(feature.id)}
        onpointerenter={() => onhoverfeature(feature.id)} onpointerleave={() => onhoverfeature(null)}>
        <iconify-icon class="kind" icon={FEATURE_TYPES[feature.type].icon}></iconify-icon>
        {#if ui.renaming === feature.id}
          <input class="rename" value={feature.name} aria-label="Feature name" onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") endRename(event.target, true); if (event.key === "Escape") endRename(event.target, false); }} onblur={event => endRename(event.target, true)} />
        {:else}
          <span class="name">{feature.name}</span>
          <span class="summary">{featureSummary(feature)}</span>
        {/if}
        {#if status?.status === "error"}<iconify-icon class="flag error" icon="mdi:alert-circle" title={status.message}></iconify-icon>
        {:else if status?.status === "warning"}<iconify-icon class="flag warning" icon="mdi:alert-outline" title={status.message}></iconify-icon>{/if}
        <span class="tools">
          <button type="button" aria-label="Rename" onclick={event => { event.stopPropagation(); ui.renaming = feature.id; }}><iconify-icon icon="mdi:pencil-outline"></iconify-icon></button>
          <button type="button" aria-label={feature.suppressed ? "Unsuppress" : "Suppress"} onclick={event => { event.stopPropagation(); cad.toggleSuppressed(feature.id); }}><iconify-icon icon={feature.suppressed ? "mdi:eye-off-outline" : "mdi:eye-outline"}></iconify-icon></button>
          <button type="button" aria-label="Delete" onclick={event => { event.stopPropagation(); removeFeature(feature.id); }}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
        </span>
      </li>
      {#if i === shownRollback && i < features.length - 1}
        <li class="rollback" role="separator" aria-label="Rollback bar" title="Drag: build only the features above" onpointerdown={dragBar}></li>
      {/if}
    {:else}
      <li class="empty" role="presentation">No features yet</li>
    {/each}
    {#if shownRollback >= features.length - 1 && features.length}
      <li class="rollback end" role="separator" aria-label="Rollback bar" title="Drag: build only the features above" onpointerdown={dragBar}></li>
    {/if}
    {#if bodies.length}
      <li class="group" role="presentation">Bodies</li>
      {#each bodies as body (body.id)}
        <li class="row body" role="option" aria-selected="false" class:off={cad.doc.bodies?.[body.id]?.hidden}>
          <iconify-icon class="kind" icon="mdi:cube"></iconify-icon><span class="name">{cad.doc.bodies?.[body.id]?.name ?? body.name}</span>
          <span class="tools shown">
            <button type="button" aria-label={cad.doc.bodies?.[body.id]?.hidden ? "Show body" : "Hide body"} onclick={() => toggleBody(body.id)}><iconify-icon icon={cad.doc.bodies?.[body.id]?.hidden ? "mdi:eye-off-outline" : "mdi:eye-outline"}></iconify-icon></button>
          </span>
        </li>
      {/each}
    {/if}
  </ul>
</section>

<style>
  .tree { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .rows { list-style: none; margin: var(--zero); padding: var(--zero) var(--zero) var(--space-medium); overflow-y: auto; flex: 1; outline: none; }
  .group { padding: var(--space-small) var(--text-inset) var(--zero); height: var(--row-height); display: flex; align-items: flex-end; color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .row { position: relative; display: flex; align-items: center; gap: var(--space-small); height: var(--row-height); padding: var(--zero) var(--text-inset); cursor: default; white-space: nowrap; }
  .row:hover { background: var(--hover); }
  .row.selected { background: var(--selection); }
  .rows:focus .row.selected { box-shadow: inset var(--line-width) var(--zero) var(--accent), inset calc(-1 * var(--line-width)) var(--zero) var(--accent), inset var(--zero) var(--line-width) var(--accent), inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }  /* the keyboard row: a full frame meeting the pane's edges */
  .row.editing .name { color: var(--accent); }
  .row.off { opacity: var(--tree-off-opacity); }
  .row.off .name { text-decoration: line-through; }
  .kind, .plane iconify-icon { color: var(--muted); flex: none; }
  .name { overflow: hidden; text-overflow: ellipsis; min-width: var(--zero); }
  .summary { margin-left: auto; color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); overflow: hidden; text-overflow: ellipsis; min-width: var(--zero); flex-shrink: 1000; }
  .flag { flex: none; }
  .flag.error { color: var(--color-error); }
  .flag.warning { color: var(--muted); }
  .rename { flex: 1; min-width: var(--zero); height: calc(var(--row-height) - 2 * var(--space-small) / 2); border: var(--line-width) solid var(--accent); background: var(--panel); color: var(--text); padding: var(--zero) var(--space-small); outline: none; }
  .tools { display: none; position: absolute; right: var(--zero); top: var(--zero); bottom: var(--zero); align-items: center; gap: var(--zero); padding: var(--zero) var(--space-small); background: inherit; }
  .row:hover .tools, .row.selected .tools, .tools.shown { display: flex; }
  .row.selected .tools { background: var(--selection); }
  .row:hover .tools { background: var(--hover); }
  .tools button { display: grid; place-items: center; width: var(--row-height); height: var(--row-height); padding: var(--zero); border: var(--zero); background: none; color: var(--muted); cursor: pointer; }
  .tools button:hover { color: var(--accent); }
  .tools iconify-icon { transform: none; }
  .rollback { height: var(--rollback-height); margin: var(--zero) var(--text-inset); background: var(--accent); cursor: row-resize; position: relative; }
  .rollback::before { content: ""; position: absolute; inset: calc(-1 * var(--space-small)) var(--zero); }  /* a taller invisible grab area */
  .empty { padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
  .tree { --rollback-height: 3px; --tree-off-opacity: 0.45; }  /* the rollback bar reads as a handle, not a seam; rolled-back rows stay legible */
</style>
