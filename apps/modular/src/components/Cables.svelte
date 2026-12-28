<!--
  Patch cables over the rack, in world pixels: each a hanging curve in its colour with a plug at both ends. Click a cable to
  select it (Delete removes it); double-click removes it. The cable being dragged follows the pointer.
-->
<script>
  import {cablePath} from "../lib/geometry.js";

  let {cables, drag = null, selected = null, faded = false, onselect, onremove} = $props();
</script>

<svg class="cables" class:faded aria-label="Patch cables" role="group">
  {#each cables as c (c.id)}
    {@const d = cablePath(c.a, c.b)}
    <g class="cable" class:selected={selected === c.id} style:--cable="var(--cable-{c.color})">
      <path class="shadow" {d} />
      <path class="wire" {d} />
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (a cable is also reachable from its jacks; Delete removes the selected one) -->
      <path class="hit" {d} onpointerdown={event => { event.stopPropagation(); onselect(c.id, event); }} ondblclick={() => onremove(c.id)} />
      <circle class="plug" cx={c.a.x} cy={c.a.y} />
      <circle class="plug" cx={c.b.x} cy={c.b.y} />
    </g>
  {/each}
  {#if drag}
    {@const d = cablePath(drag.a, drag.b)}
    <g class="cable dragging" style:--cable="var(--cable-{drag.color})">
      <path class="shadow" {d} />
      <path class="wire" {d} />
      <circle class="plug" cx={drag.a.x} cy={drag.a.y} />
      <circle class="plug" cx={drag.b.x} cy={drag.b.y} />
    </g>
  {/if}
</svg>

<style>
  .cables { position: absolute; left: var(--zero); top: var(--zero); width: var(--full); height: var(--full); overflow: visible; pointer-events: none; z-index: var(--cable-layer); }
  .cable { opacity: var(--cable-opacity); }
  .faded .cable { opacity: var(--cable-faded-opacity); }
  /* While the pointer is on a module panel, cables step back so the knobs and labels under them stay readable and
     reachable; they come back when the pointer leaves the panels. */
  :global(.rack:has(.body-part:hover)) .cable { opacity: var(--cable-work-opacity); transition: opacity var(--cable-fade-time); }
  .cable { transition: opacity var(--cable-fade-time); }
  .cable.selected, .cable.dragging, .faded .cable.selected, :global(.rack:has(.body-part:hover)) .cable.selected { opacity: 1; }
  path { fill: none; stroke-linecap: round; }
  .shadow { stroke: var(--cable-shadow); stroke-width: var(--cable-shadow-width); transform: translateY(var(--cable-shadow-drop)); }
  .wire { stroke: var(--cable); stroke-width: var(--cable-width); }
  .selected .wire, .cable:has(.hit:hover) .wire { stroke-width: var(--cable-selected-width); }
  .cable:has(.hit:hover) { opacity: 1; }
  .hit { stroke: transparent; stroke-width: var(--cable-hit-width); pointer-events: stroke; cursor: pointer; }
  .plug { r: var(--plug-radius); fill: var(--cable); stroke: var(--cable-shadow); stroke-width: var(--plug-ring); }
</style>
