<script>
  /**
   * The label row: each label is a flag at its start with its text, and a band over its region. Click selects the region;
   * double-click edits the text; dragging the flag moves the label.
   */
  import {session} from "../state.svelte.js";
  import * as act from "../actions.js";
  import {tick} from "svelte";
  let editing = $state(null);

  /** Command. Press on a flag: drag moves the label, a click selects its region. */
  function down(event, label) {
    if (event.button !== 0 || editing === label.id) return;
    event.stopPropagation();
    const node = event.currentTarget, x0 = event.clientX, base = session.project;
    let moved = false;
    node.setPointerCapture(event.pointerId);
    const move = e => {
      const dt = Math.round((e.clientX - x0) / session.view.scale);
      if (!moved && Math.abs(e.clientX - x0) < 3) return;
      moved = true;
      const delta = Math.max(-label.start, dt);
      session.preview(base, {...base, labels: base.labels.map(l => l.id === label.id ? {...l, start: label.start + delta, end: label.end + delta} : l)});
    };
    const up = () => {
      node.removeEventListener("pointermove", move); node.removeEventListener("pointerup", up);
      if (moved) session.finishDrag("Move label"); else act.selectLabel(label);
    };
    node.addEventListener("pointermove", move); node.addEventListener("pointerup", up);
  }
  /** Command. Opens a label's text for editing. */
  export async function edit(id) {
    editing = id;
    await tick();
    const input = document.querySelector(`[data-label-input="${id}"]`);
    input?.focus(); input?.select();
  }
  $effect(() => { if (session.editLabel) { const id = session.editLabel; session.editLabel = null; edit(id); } });
</script>

<div class="labels" aria-label="Labels">
  {#each session.project.labels as label, i (label.id)}
    {@const x = session.xOf(label.start)}
    {@const room = i + 1 < session.project.labels.length ? session.xOf(session.project.labels[i + 1].start) - x : Infinity}
    {@const w = Math.max(0, session.xOf(label.end) - x)}
    {#if x + w >= 0 && x <= session.laneWidth}
      <div class="band" class:point={!w} style:left="{x}px" style:width="{w}px"></div>
      <!-- svelte-ignore a11y_no_static_element_interactions (each label is also in the Labels panel, which has buttons) -->
      <div class="flag" style:left="{x}px" style:max-width={Number.isFinite(room) ? `min(var(--flag-max), ${room}px)` : "var(--flag-max)"} onpointerdown={e => down(e, label)} ondblclick={() => edit(label.id)}>
        {#if editing === label.id}
          <input data-label-input={label.id} value={label.text} aria-label="Label text" onpointerdown={e => e.stopPropagation()}
            onkeydown={e => { e.stopPropagation(); if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }}
            onblur={e => { editing = null; if (e.currentTarget.value !== label.text) act.updateLabel(label.id, {text: e.currentTarget.value}); }} />
        {:else}
          <span>{label.text || "Label"}</span>
        {/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  .labels { --flag-max: calc(8 * var(--toolbar-step)); position: absolute; inset: var(--zero); overflow: hidden; background: var(--panel); }
  .band { position: absolute; top: var(--zero); bottom: var(--zero); background: color-mix(in srgb, var(--accent) 16%, transparent); box-shadow: inset var(--line-width) var(--zero) var(--accent), inset calc(-1 * var(--line-width)) var(--zero) var(--accent); pointer-events: none; }
  .flag { position: absolute; top: var(--zero); bottom: var(--zero); display: flex; align-items: center; padding: var(--zero) var(--space-small); border-left: var(--line-width) solid var(--accent); color: var(--text); font-size: var(--font-size-small); white-space: nowrap; cursor: grab; }
  .flag span { min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .flag:hover span { color: var(--accent); }
  input { width: calc(5 * var(--toolbar-step)); height: calc(var(--toolbar-height) * 2 / 3); border: var(--line-width) solid var(--accent); background: var(--raised); color: var(--text); padding: var(--zero) var(--space-small); font: inherit; outline: none; }
</style>
