<!--
  TitleScreen: make a world, open a saved one, or start a demo. Bars stacked in one column, ten squares wide each side of the divider.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {startNewWorld, startDemo, loadWorldFile, seedFrom} from "./session.js";
  import {DEMOS} from "../game/demos.js";
  import {SIZES} from "../game/consts.js";

  const SIZE_ITEMS = Object.entries(SIZES).map(([value, s]) => ({value, label: s.label}));
  const MODES = [{value: "adventure", label: "Adventure"}, {value: "creative", label: "Creative"}];
  let name = $state(""), seed = $state(""), size = $state("standard"), mode = $state("adventure");

  /** Command. Start generating with the form values. */
  const create = () => startNewWorld({name, seed: seedFrom(seed), size, creative: mode === "creative"});
</script>

<div class="title">
  <section class="column" aria-label="New world">
    <div class="theme-toolbar"><span class="bar-label joined-control" use:squares={{min: 2}}>New world</span><div class="bar-fill"></div></div>
    <div class="theme-toolbar"><span class="bar-label joined-control sq-3">Name</span><label class="bar-field"><input placeholder="Random name" aria-label="World name" bind:value={name} /></label></div>
    <div class="theme-toolbar"><span class="bar-label joined-control sq-3">Seed</span><label class="bar-field"><input placeholder="Random seed (a number or any text)" aria-label="Seed" bind:value={seed} /></label></div>
    <div class="theme-toolbar"><span class="bar-label joined-control sq-3">Size</span><div class="bar-slot sq-8"><Dropdown items={SIZE_ITEMS} bind:value={size} ariaLabel="World size" /></div><div class="bar-fill"></div></div>
    <div class="theme-toolbar"><span class="bar-label joined-control sq-3">Mode</span><div class="bar-slot sq-8"><Dropdown items={MODES} bind:value={mode} ariaLabel="Mode" /></div><div class="bar-fill"></div></div>
    <div class="theme-toolbar"><div class="bar-fill"></div><button class="theme-control bar-primary sq-4" type="button" use:squares={{min: 4}} onclick={create}>Make world</button></div>
    <div class="theme-toolbar"><span class="bar-label joined-control" use:squares={{min: 2}}>Saved</span><div class="bar-fill"></div></div>
    <div class="theme-toolbar"><button class="theme-control sq-5" type="button" use:squares={{min: 5}} onclick={loadWorldFile}>Open world file</button><div class="bar-fill"></div></div>
  </section>
  <section class="column" aria-label="Demos">
    <div class="theme-toolbar"><span class="bar-label joined-control" use:squares={{min: 2}}>Demos</span><div class="bar-fill"></div></div>
    {#each DEMOS as demo}
      <div class="theme-toolbar"><span class="bar-label joined-control sq-8">{demo.name}</span><div class="bar-fill"></div><button class="theme-control sq-2" type="button" use:squares={{min: 2}} onclick={() => startDemo(demo.key)}>Play</button></div>
      <div class="theme-toolbar note-row"><span class="bar-text note">{demo.desc}</span></div>
    {/each}
  </section>
</div>

<style>
  .title { flex: 1; min-height: var(--zero); display: flex; justify-content: center; align-items: flex-start; gap: var(--space-large); padding: var(--space-large); overflow: auto; background: var(--canvas); }
  .column { width: calc(14 * var(--toolbar-step) + var(--line-width)); flex: none; background: var(--panel); }
  .note-row { height: auto; min-height: var(--toolbar-height); }
  .note { flex: 1; min-width: var(--zero); white-space: normal; padding-block: var(--space-medium); }
</style>
