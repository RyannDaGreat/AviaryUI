<!--
  Outliner: every object in the scene, one row each, with its kind's icon and a visibility toggle. Click selects;
  arrow keys move the selection; Delete removes.
-->
<script>
  import {app, commit} from "../lib/state.svelte.js";

  let {onduplicate, ondelete} = $props();

  const ICONS = {sphere: "mdi:circle-outline", box: "mdi:cube-outline", plane: "mdi:square-outline", cylinder: "mdi:cylinder", cone: "mdi:cone",
    torus: "mdi:circle-double", capsule: "mdi:pill", disk: "mdi:circle-slice-8", light: "mdi:lightbulb-on-outline", mesh: "mdi:vector-triangle", generator: "mdi:shape-outline"};

  /** Command. Arrow keys move the selection up and down the list. */
  function key(event) {
    const index = app.doc.objects.findIndex(entry => entry.id === app.selected);
    const next = {ArrowDown: index + 1, ArrowUp: index - 1}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = app.doc.objects[Math.max(0, Math.min(app.doc.objects.length - 1, next))];
    if (target) app.selected = target.id;
  }
</script>

<section class="outliner" aria-label="Scene">
  <div class="theme-toolbar" aria-label="Scene bar">
    <span class="bar-label">Scene</span>
    <span class="bar-readout">{app.doc.objects.length}</span>
    <div class="bar-fill"></div>
    <button class="theme-control icon-button" type="button" aria-label="Duplicate" title="Duplicate (Ctrl+D)" disabled={!app.selected} onclick={onduplicate}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Delete" title="Delete (Del)" disabled={!app.selected} onclick={ondelete}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
  </div>
  <ul class="rows" role="listbox" aria-label="Objects" tabindex="0" onkeydown={key}>
    {#each app.doc.objects as object (object.id)}
      <!-- svelte-ignore a11y_click_events_have_key_events (the list handles arrow keys for its rows) -->
      <li class="row" class:selected={object.id === app.selected} class:hidden={!object.visible} role="option" aria-selected={object.id === app.selected} onclick={() => app.selected = object.id}>
        <iconify-icon class="kind" icon={ICONS[object.type] ?? "mdi:shape-outline"}></iconify-icon>
        <span class="name">{object.name}</span>
        <button class="eye" type="button" aria-label={object.visible ? `Hide ${object.name}` : `Show ${object.name}`} aria-pressed={!object.visible}
          onclick={event => { event.stopPropagation(); object.visible = !object.visible; commit(); }}>
          <iconify-icon icon={object.visible ? "mdi:eye-outline" : "mdi:eye-off-outline"}></iconify-icon>
        </button>
      </li>
    {/each}
  </ul>
</section>

<style>
  .outliner { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); }
  .rows { flex: 1; min-height: var(--zero); overflow: auto; margin: var(--zero); padding: var(--zero); list-style: none; outline: none; scrollbar-width: thin; }
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--row-height); padding: var(--zero) var(--zero) var(--zero) var(--text-inset); cursor: pointer; white-space: nowrap; }
  .row:hover { background: var(--hover); }
  .row.selected { background: var(--selection); color: var(--text); box-shadow: inset var(--accent-bar) var(--zero) var(--accent); }  /* the accent edge marks the selection without a framed box */
  .rows:focus .row.selected { background: color-mix(in srgb, var(--accent) var(--focus-ink), var(--selection)); }
  .row.hidden .name, .row.hidden .kind { opacity: var(--disabled-ink); }
  .kind { color: var(--muted); flex: none; }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .eye { flex: none; width: var(--row-height); height: var(--row-height); display: grid; place-items: center; padding: var(--zero); border: var(--zero); background: none; color: var(--muted); cursor: pointer; }
  .eye:hover { color: var(--accent); }
  .eye iconify-icon { transform: none; }
  .row:not(:hover):not(.hidden) .eye { visibility: hidden; }  /* shown on hover, and always on a hidden object so it can be found */
</style>
