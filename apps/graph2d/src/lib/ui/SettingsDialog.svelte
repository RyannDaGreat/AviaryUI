<!--
  SettingsDialog — the graph's title, angle unit, grid and axes, axis labels and exact window bounds.
-->
<script>
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {graph} from "../state/doc.svelte.js";
  import {squares} from "../../aviary/bar/squares.js";

  const DISPLAY_DIGITS = 6;  // window bounds shown to six significant digits: exact enough to retype, short enough to read
  let {getBounds, setBounds} = $props();
  let modal;
  let bounds = $state({xmin: 0, xmax: 0, ymin: 0, ymax: 0});
  const settings = $derived(graph.doc.settings);

  const TOGGLES = [
    ["grid", "Grid", "mdi:grid"], ["minorGrid", "Minor", "mdi:grid-large"], ["axes", "Axes", "mdi:axis-arrow"],
    ["axisNumbers", "Numbers", "mdi:numeric"], ["piTicksX", "π ticks", "mdi:pi"], ["lockAspect", "1 : 1", "mdi:aspect-ratio"],
  ];

  /** Command. Opens the dialog with the current window bounds. */
  export function open() {
    const b = getBounds();
    bounds = Object.fromEntries(["xmin", "xmax", "ymin", "ymax"].map(key => [key, Number(b[key].toPrecision(DISPLAY_DIGITS))]));
    modal.open();
  }
  /** Command. Changes a setting with one undo step. */
  function set(fields) {
    graph.record(`settings:${Object.keys(fields).join()}`);
    Object.assign(graph.doc.settings, fields);
  }
  /** Command. Flips an on/off setting. Turning 1 : 1 on squares the paper at once (same window, square units). */
  function toggle(key) {
    set({[key]: !settings[key]});
    if (key === "lockAspect" && settings.lockAspect) setBounds(getBounds());
  }
  /** Command. Changes the document title (one undo step per burst). */
  function setTitle(title) {
    graph.record("title");
    graph.doc.title = title;
  }
  /** Command. Applies the typed bounds to the graph. The 1 : 1 lock would stretch them to square units, so it is turned off: the window shows exactly the four numbers typed. */
  function apply() {
    if (settings.lockAspect) set({lockAspect: false});
    setBounds(bounds);
  }
  const bound = key => event => { if (Number.isFinite(event.currentTarget.valueAsNumber)) bounds[key] = event.currentTarget.valueAsNumber; };
</script>

<Modal bind:this={modal} title="Settings" class="fit" cancel="Close">
  <div class="stack">
    <div class="theme-toolbar framed attached" aria-label="Title">
      <span class="bar-label joined-control sq-2">Title</span>
      <label class="bar-field"><input aria-label="Graph title" value={graph.doc.title} oninput={event => setTitle(event.currentTarget.value)} /></label>
    </div>
    <div class="theme-toolbar framed attached" aria-label="Angles">
      <span class="bar-label joined-control sq-2">Angles</span>
      <button class="theme-control sq-3" class:active={!settings.degrees} type="button" aria-pressed={!settings.degrees} onclick={() => set({degrees: false})}>Radians</button>
      <button class="theme-control sq-3" class:active={settings.degrees} type="button" aria-pressed={settings.degrees} onclick={() => set({degrees: true})}>Degrees</button>
      <div class="bar-fill"></div>
    </div>
    <div class="theme-toolbar framed attached" aria-label="Paper">
      <span class="bar-label joined-control sq-2">Paper</span>
      {#each TOGGLES as [key, label, icon]}
        <button class="theme-control icon-button" class:active={settings[key]} type="button" aria-pressed={!!settings[key]} aria-label={label} title={label} onclick={() => toggle(key)}><iconify-icon {icon}></iconify-icon></button>
      {/each}
      <div class="bar-fill"></div>
    </div>
    <div class="theme-toolbar framed attached" aria-label="Axis labels">
      <span class="bar-label joined-control sq-2">Labels</span>
      <label class="joined-control bar-input sq-4"><input aria-label="x axis label" value={settings.xLabel} placeholder="x" oninput={event => set({xLabel: event.currentTarget.value})} /><span>x</span></label>
      <label class="joined-control bar-input sq-4"><input aria-label="y axis label" value={settings.yLabel} placeholder="y" oninput={event => set({yLabel: event.currentTarget.value})} /><span>y</span></label>
      <div class="bar-fill"></div>
    </div>
    <div class="theme-toolbar framed attached" aria-label="Window x">
      <span class="bar-label joined-control sq-2">Window</span>
      <label class="joined-control bar-input sq-4"><input type="number" aria-label="x minimum" value={bounds.xmin} onchange={bound("xmin")} /><span>x min</span></label>
      <label class="joined-control bar-input sq-4"><input type="number" aria-label="x maximum" value={bounds.xmax} onchange={bound("xmax")} /><span>x max</span></label>
      <div class="bar-fill"></div>
    </div>
    <div class="theme-toolbar framed attached" aria-label="Window y">
      <span class="bar-label joined-control sq-2"></span>
      <label class="joined-control bar-input sq-4"><input type="number" aria-label="y minimum" value={bounds.ymin} onchange={bound("ymin")} /><span>y min</span></label>
      <label class="joined-control bar-input sq-4"><input type="number" aria-label="y maximum" value={bounds.ymax} onchange={bound("ymax")} /><span>y max</span></label>
      <div class="bar-fill"></div>
    </div>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={apply}>Apply window</button>{/snippet}
</Modal>

<style>
  .stack { display: flex; flex-direction: column; width: calc(12 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }
</style>
