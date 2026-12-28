<!--
  ParamMenu: the right-click menu of a knob or fader, a shared Dropdown opened at the pointer: "Create automation clip" and
  "Reset". Call `openAt(event, {target, reset})` from a contextmenu handler (bind:this); `target` is an automation target
  (or null when the parameter cannot be automated) and `reset()` puts the parameter back to its default.
-->
<script>
  import {tick} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {createAutomationFor, targetSpec} from "../state/automation.js";
  import {app} from "../state/app.svelte.js";
  import {readLength} from "./themeProbe.js";

  const WIDTH = "calc(5 * var(--toolbar-step) + var(--line-width))";  /* five squares fit "Create automation clip" */
  const ROWS = 2;  // the two items below

  let place = $state(null);  // {x, y, target, reset}
  let open = $state(false);
  let box = $state();

  const items = $derived([
    {value: "automate", label: "Create automation clip", disabled: !place?.target || !targetSpec(app.project, place.target)},
    {value: "reset", label: "Reset"},
  ]);

  /** Command. Open the menu at the pointer of a contextmenu event (kept inside the window). */
  export async function openAt(event, {target, reset}) {
    event.preventDefault();
    const width = readLength(WIDTH), menuHeight = readLength("var(--toolbar-height)") + ROWS * readLength("var(--menu-row-height)");
    place = {x: Math.min(event.clientX, innerWidth - width), y: Math.min(event.clientY, innerHeight - menuHeight), target, reset};
    await tick();
    open = true;
    await tick();
    box?.querySelector(".dd-trigger")?.focus({preventScroll: true});
  }

  /** Command. Run the chosen item at the playhead (automation) or reset. */
  function choose(value) {
    const {target, reset} = place;
    if (value === "automate") createAutomationFor(target, app.position);
    else reset();
  }

  let wasOpen = false;
  $effect(() => {  // the menu was open and closed (item, Escape or outside press): remove it
    if (open) wasOpen = true;
    else if (wasOpen) { wasOpen = false; place = null; }
  });
</script>

{#if place}
  <div class="menu" bind:this={box} style:left={`${place.x}px`} style:top={`${place.y}px`} style:width={WIDTH}>
    <Dropdown {items} bind:open ariaLabel="Parameter menu" onchange={choose}>{#snippet trigger()}{/snippet}</Dropdown>
  </div>
{/if}

<style>
  .menu { position: fixed; z-index: var(--overlay-z-index); }
  .menu :global(.dd) { display: block; width: var(--full); }
  .menu :global(.dd-trigger) { height: var(--zero); min-height: var(--zero); padding: var(--zero); border: var(--zero); opacity: var(--zero); }  /* the menu opens at the pointer: its trigger is only a focus target */
  .menu :global(.dd-menu) { top: var(--zero); }
</style>
