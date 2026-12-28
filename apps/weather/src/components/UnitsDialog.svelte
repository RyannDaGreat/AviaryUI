<!--
  UnitsDialog: one row per quantity (temperature, wind, rain and snow, pressure, distance, clock), each a joined row of
  option tiles. A choice applies at once and is one undo step. The presets are in the Units menu of the top bar.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {UNIT_OPTIONS} from "../lib/units.js";
  import {squares} from "../aviary/bar/squares.js";
  import {app, edit} from "../lib/store.svelte.js";

  const ROWS = [
    {setting: "temperature", label: "Temperature", options: Object.entries(UNIT_OPTIONS.temperature).map(([id, option]) => [id, option.label])},
    {setting: "speed", label: "Wind", options: Object.entries(UNIT_OPTIONS.speed).map(([id, option]) => [id, option.label])},
    {setting: "precipitation", label: "Rain, snow", options: [["mm", "mm / cm"], ["in", "inches"]]},
    {setting: "pressure", label: "Pressure", options: Object.entries(UNIT_OPTIONS.pressure).map(([id, option]) => [id, option.label])},
    {setting: "distance", label: "Distance", options: Object.entries(UNIT_OPTIONS.distance).map(([id, option]) => [id, option.label])},
    {setting: "clock", label: "Clock", options: [["24", "24 hour"], ["12", "12 hour"]]},
  ];
  let modal;

  /** Command. Opens the dialog. */
  export const open = () => modal.open();

  /** Command. Applies one unit choice as one undo step. */
  function choose(setting, id) {
    if (app.units[setting] !== id) edit(() => { app.units = {...app.units, [setting]: id}; });
  }
</script>

<Modal bind:this={modal} title="Units" class="fit" cancel="Close">
  <div class="rows">
    {#each ROWS as row (row.setting)}
      <span class="bar-label">{row.label}</span>
      <div class="joined-controls" role="group" aria-label={row.label}>
        {#each row.options as [id, label] (id)}
          <button class="theme-control option" class:active={app.units[row.setting] === id} type="button" use:squares={{min: 2}} aria-pressed={app.units[row.setting] === id} onclick={() => choose(row.setting, id)}>{label}</button>
        {/each}
      </div>
    {/each}
  </div>
</Modal>

<style>
  .rows { display: grid; grid-template-columns: calc(3 * var(--toolbar-step)) auto; align-items: center; row-gap: var(--space-medium); }
  .joined-controls { display: flex; }
  .option { height: var(--toolbar-height); justify-content: center; white-space: nowrap; }
  .bar-label { padding-left: var(--zero); }
</style>
