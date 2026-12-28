<!--
  Guide: the path from a breadboard to a finished board, in plain words. Each step says what it is, why it exists, and has one button
  that does the work and moves on. Written for people who know breadboards and not schematics.
-->
<script>
  import {app, notify} from "../state/store.svelte.js";
  import {runGuideStep} from "../state/guide.js";

  const STEPS = [
    {view: "breadboard", title: "1. Breadboard", icon: "mdi:developer-board",
      say: "You know this part. Push parts into the holes and join them with wires. Holes in the same short strip are joined under the board. The wires and strips you make are the circuit.",
      next: "Make the schematic", why: "A breadboard is good for trying things, but you cannot send it to a factory. The next steps turn it into something you can."},
    {view: "schematic", title: "2. Schematic", icon: "mdi:sitemap-outline",
      say: "The same circuit as a drawing. Each part is a symbol, and a line between two pins means they are joined. A name on a line, like GND, joins every line with that name. This drawing is the plan; it does not say where anything sits.",
      next: "Make the board", why: "Programs check a drawing for mistakes much better than a tangle of wires. Run ERC to find pins that go nowhere."},
    {view: "board", title: "3. Board", icon: "mdi:expansion-card",
      say: "Now every part gets a real size and place. Thin lines show which pins must be joined. Draw copper tracks along them, or press Autoroute. Check with DRC that nothing touches that should not.",
      next: "Make the files", why: "Tracks are flat copper wires printed on the board. Rules like the gap between tracks come from what the factory can make."},
    {view: "output", title: "4. Files", icon: "mdi:folder-zip-outline",
      say: "A board factory wants Gerber files (one picture per layer) and a drill file (where the holes go). Download the zip and upload it to the factory's site. The parts list and placement file are for assembling it.",
      next: null, why: "Gerber is a plain picture format every factory reads."},
  ];
  const step = $derived(STEPS.findIndex(s => s.view === app.view));
  const current = $derived(STEPS[step === -1 ? app.guide.step : step]);

  /** Command. Do this step's work and move to the next view. */
  async function advance() {
    try { await runGuideStep(current.view); } catch (error) { notify(error.message); throw error; }
  }
</script>

<div class="card">
  <h4>Where you are</h4>
  <ul class="list">
    {#each STEPS as s, i (s.view)}
      <li><button class="list-row" class:active={s === current} type="button" aria-current={s === current ? "step" : undefined} onclick={() => { app.view = s.view; }}><iconify-icon icon={s.icon}></iconify-icon><span class="grow">{s.title}</span></button></li>
    {/each}
  </ul>
</div>
<div class="card"><h4>What this is</h4><p>{current.say}</p></div>
<div class="card"><h4>Why</h4><p>{current.why}</p></div>
{#if current.next}
  <div class="theme-toolbar" aria-label="Guide action"><button class="theme-control bar-primary sq-6" type="button" onclick={advance}><iconify-icon icon="mdi:arrow-right"></iconify-icon>{current.next}</button><div class="bar-fill"></div></div>
{/if}

<style>
  .list-row { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
  .card { border-bottom: var(--line-width) solid var(--line); }
</style>
