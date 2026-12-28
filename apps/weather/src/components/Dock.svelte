<!--
  Dock: the forecast under the sky. One bar: the four tabs at the left, the time controls and the dock size at the right;
  below it the tab's content fills the rest and scrolls. The Hours tab is the main control surface: hovering or holding an
  hour on its charts moves the sky above to that hour.
  Every control keeps its place in every state; controls that do not apply to a tab (the hour window on 14 days) are
  disabled, not removed.
-->
<script>
  import {app, TABS, WINDOW_OPTIONS, DOCK_SIZES, setTab, setDock, setHours, shiftWindow, windowToNow, selectDay} from "../lib/store.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";
  import Meteogram from "./Meteogram.svelte";
  import DaysView from "./DaysView.svelte";
  import SunMoonView from "./SunMoonView.svelte";
  import TableView from "./TableView.svelte";

  let {problem = null} = $props();  // {tone, text} of a status the plate cannot show, or null

  const NARROW_SQUARES = 22;  // below this width (in squares) the tabs shrink to their icons, so the time controls and the dock size stay in the bar
  let tableBlock = $state("hourly"), width = $state(0), unit = $state(40), root = $state();
  $effect(() => { unit = parseFloat(getComputedStyle(root).getPropertyValue("--toolbar-height")); });
  const narrow = $derived(width < NARROW_SQUARES * unit);
  const onHours = $derived(app.tab === "hours");
  const dockIndex = $derived(DOCK_SIZES.indexOf(app.dock));

  /** Command. Picks a tab; a peeking dock opens to show it. */
  function pickTab(id) {
    setTab(id);
    if (app.dock === "peek") setDock("half");
  }

  /** Command. A double-click on a day of the 14-day tab selects it and shows its hours. */
  function openDay(index) {
    selectDay(index);
    setTab("hours");
  }
</script>

<section class="dock" aria-label="Forecast" bind:this={root} bind:clientWidth={width}>
  <div class="theme-toolbar framed scroll-edges" use:scrollEdges aria-label="Forecast views">
    {#each TABS as tab (tab.id)}
      <button class="theme-control theme-tab" class:icon-button={narrow} class:active={app.tab === tab.id} type="button" aria-pressed={app.tab === tab.id} aria-label={tab.label} use:squares={{min: narrow ? 1 : 3}} onclick={() => pickTab(tab.id)}>
        <iconify-icon icon={tab.icon}></iconify-icon><span class="tab-label" class:hidden={narrow}>{tab.label}</span></button>
    {/each}
    <div class="bar-fill bar-text" class:problem={problem?.tone === "error"} role={problem ? "status" : undefined} title={problem?.text}>{problem?.text ?? ""}</div>
    <button class="icon-button theme-control" type="button" aria-label="Earlier day" disabled={!onHours} onclick={() => shiftWindow(-1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
    <button class="theme-control sq-2" type="button" aria-label="Back to now" disabled={!onHours} onclick={windowToNow}>Now</button>
    <button class="icon-button theme-control" type="button" aria-label="Later day" disabled={!onHours} onclick={() => shiftWindow(1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
    {#each WINDOW_OPTIONS as hours (hours)}
      <button class="theme-control sq-2" class:active={app.hours === hours} type="button" aria-pressed={app.hours === hours} disabled={!onHours} onclick={() => setHours(hours)}>{hours} h</button>
    {/each}
    <button class="icon-button theme-control" type="button" aria-label="Lower the dock" disabled={dockIndex <= 0} onclick={() => setDock(DOCK_SIZES[dockIndex - 1])}><iconify-icon icon="mdi:chevron-down"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Raise the dock" disabled={dockIndex >= DOCK_SIZES.length - 1} onclick={() => setDock(DOCK_SIZES[dockIndex + 1])}><iconify-icon icon="mdi:chevron-up"></iconify-icon></button>
  </div>
  <div class="content" class:fixed={app.tab === "table"}>
    {#if app.model}
      {#if app.tab === "hours"}
        <Meteogram model={app.model} units={app.units} start={app.windowStart} hours={app.hours} bind:cursor={app.cursor} />
      {:else if app.tab === "days"}
        <DaysView model={app.model} units={app.units} day={app.day} theme={app.theme} onselect={selectDay} onopen={openDay} />
      {:else if app.tab === "sun"}
        <SunMoonView model={app.model} units={app.units} day={app.day} onday={selectDay} />
      {:else}
        <TableView model={app.model} units={app.units} bind:cursor={app.cursor} bind:block={tableBlock} />
      {/if}
    {:else}
      <p class="empty" role="status">{app.status.text || "Loading the forecast…"}</p>
    {/if}
  </div>
</section>

<style>
  .dock { display: flex; flex-direction: column; height: var(--full); background: var(--panel); }
  .content { flex: 1; min-height: var(--zero); overflow: auto; margin-top: calc(-1 * var(--line-width)); }
  .content.fixed { overflow: hidden; }  /* the table scrolls inside itself, so its header and first column can stay */
  .empty { margin: var(--zero); padding: var(--space-large); color: var(--muted); }
  .problem { color: var(--color-error); }
  .tab-label.hidden { display: none; }  /* narrow: the icon alone; the tab keeps its name as its aria-label */
</style>
