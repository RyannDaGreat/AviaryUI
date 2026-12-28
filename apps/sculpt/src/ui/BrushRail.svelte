<!--
  BrushRail: the brush cluster at the left edge. Thirteen brushes and the subtract toggle in two columns, then the mirror
  axes and dynamic detail. Every cell is one square; a row is one bar, so the rows share one line.
-->
<script>
  import {BRUSHES} from "../engine/brushes.js";
  import {selectBrush, settings} from "../lib/state.svelte.js";
  import {tip} from "../lib/commands.js";

  let {commands} = $props();
  const PER_ROW = 2;
  const cells = $derived([...BRUSHES.map(b => ({id: b.id, icon: b.icon, command: `brush-${b.id}`, on: settings.brush === b.id, pick: () => selectBrush(b.id)})),
    {id: "invert", icon: "mdi:minus-circle-outline", command: "invert", on: settings.invert, pick: () => { settings.invert = !settings.invert; }}]);
  const rows = $derived(Array.from({length: Math.ceil(cells.length / PER_ROW)}, (_, i) => cells.slice(i * PER_ROW, (i + 1) * PER_ROW)));
  const toggles = $derived([[{label: "X", command: "sym-x", on: settings.symmetry.x}, {label: "Y", command: "sym-y", on: settings.symmetry.y}],
    [{label: "Z", command: "sym-z", on: settings.symmetry.z}, {icon: "mdi:grid", command: "dyntopo", on: settings.dyntopo}]]);
</script>

<nav class="rail" aria-label="Brushes">
  {#each rows as row, r (r)}
    <div class="theme-toolbar" role="group" aria-label={r === 0 ? "Brush" : undefined}>
      {#each row as cell (cell.id)}
        <button class="icon-button theme-control" class:active={cell.on} type="button" aria-pressed={cell.on} aria-label={commands.get(cell.command).label} title={tip(commands.get(cell.command))} onclick={cell.pick}><iconify-icon icon={cell.icon}></iconify-icon></button>
      {/each}
    </div>
  {/each}
  {#each toggles as row, r (r)}
    <div class="theme-toolbar" role="group" aria-label={r === 0 ? "Mirror and detail" : undefined}>
      {#each row as cell (cell.command)}
        <button class="icon-button theme-control letter" class:active={cell.on} type="button" aria-pressed={cell.on} aria-label={commands.get(cell.command).label} title={tip(commands.get(cell.command))} onclick={() => commands.run(cell.command)}>
          {#if cell.icon}<iconify-icon icon={cell.icon}></iconify-icon>{:else}{cell.label}{/if}
        </button>
      {/each}
    </div>
  {/each}
</nav>

<style>
  .rail { display: flex; flex-direction: column; width: max-content; }
  .letter { font-family: var(--font-code); font-size: var(--font-size-normal); text-transform: none; }  /* an axis letter: code face, as it names a coordinate */
</style>
