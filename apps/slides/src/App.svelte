<!--
  App — the editor shell: top bar (hub, name, file, undo, ribbon tabs, demos, present), the open ribbon tab's bar,
  the work area (slide rail | canvas over notes | side pane, or the sorter grid), the status bar and the shortcut bar
  (the keys that work now). The command palette (Ctrl+K) floats over everything. Slideshow, presenter view and print
  pages cover it when active.
-->
<script>
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import DesignDialogs from "./design/DesignDialogs.svelte";
  import {commands, context} from "./commands/registry.svelte.js";
  import TopBar from "./components/TopBar.svelte";
  import RibbonBar from "./components/RibbonBar.svelte";
  import StatusBar from "./components/StatusBar.svelte";
  import SidePane from "./components/SidePane.svelte";
  import SlideRail from "./components/SlideRail.svelte";
  import SorterView from "./components/SorterView.svelte";
  import Canvas from "./canvas/Canvas.svelte";
  import NotesPane from "./components/NotesPane.svelte";
  import Slideshow from "./show/Slideshow.svelte";
  import PresenterView from "./show/PresenterView.svelte";
  import PrintView from "./io/PrintView.svelte";
  import StartScreen from "./components/StartScreen.svelte";
  import ShortcutsDialog from "./components/ShortcutsDialog.svelte";
  import ElementDialogs from "./elements/ElementDialogs.svelte";  // (agent-elements) chart data editor, icon picker
  import {panes} from "./design/view-prefs.svelte.js";  // (agent-design) View tab: notes and side pane shown or hidden
  import {app} from "./lib/state/app.svelte.js";
  import {openDeckFile} from "./io/files.svelte.js";
  import {insertImageFiles} from "./io/assets.js";
  import {confirmDiscard} from "./components/actions.js";

  // (agent-audit) The side pane's rows are whole squares (a 3-square label, then fields); at the usual quarter share a
  // laptop-width window cut them off on the right, so on a narrow window the pane starts wider.
  const RAIL_SHARE = 0.13;  // the slide rail's starting share of the window
  const PANE_SHARE = 0.25;  // the side pane's usual starting share of the area right of the rail
  const PANE_SQUARES = 9;  // the widest pane row (label 3 + fields 2 + 2 + a button) plus room for the pane's scroll bar

  /**
   * Query. The starting split of the canvas | side pane area: the usual share, or more when the window is narrow.
   *
   * @returns {number[]} one split fraction, e.g. [0.75] on a wide window, about [0.67] at 1100 px
   */
  function paneSplit() {
    const style = getComputedStyle(document.documentElement);
    const unit = parseFloat(style.getPropertyValue("--toolbar-height")), line = parseFloat(style.getPropertyValue("--line-width"));
    const needed = PANE_SQUARES * (unit - line) + line;
    return [1 - Math.max(PANE_SHARE, needed / (innerWidth * (1 - RAIL_SHARE)))];
  }

  /** Command. A deck file dropped anywhere opens it; image files dropped outside the canvas go on the current slide. */
  async function dropped(event) {
    if (event.defaultPrevented) return;  // (slides qa) the canvas already inserted its images where they landed; inserting again made two
    const files = [...(event.dataTransfer?.files ?? [])];
    if (!files.length) return;
    event.preventDefault();
    const deck = files.find(file => file.name.endsWith(".pslides"));
    if (deck) { if (await confirmDiscard()) await openDeckFile(deck); return; }
    const images = files.filter(file => file.type.startsWith("image/"));
    if (images.length && app.view === "normal") await insertImageFiles(images);
  }
</script>

{#snippet editor()}<!-- (agent-design) the canvas over the notes, or the canvas alone when the notes are hidden or a master is edited (it has no notes) -->
  {#if panes.notes && app.view !== "master"}
    <SplitPane orientation="vertical" splits={[0.84]} snapFrom="end" minPanePx={60}>
      {#snippet children(row)}
        {#if row === 0}<Canvas />{:else}<NotesPane />{/if}
      {/snippet}
    </SplitPane>
  {:else}
    <div class="fill-pane"><Canvas /></div>
  {/if}
{/snippet}

<svelte:window ondragover={event => { if (event.dataTransfer?.types.includes("Files")) event.preventDefault(); }} ondrop={dropped} />

<main class="app" class:hidden-for-show={app.view === "show" || app.view === "presenter"}>
  <TopBar />
  <RibbonBar />
  <div class="workspace">
    {#if app.view === "sorter"}
      <SorterView />
    {:else}
      <SplitPane orientation="horizontal" splits={[RAIL_SHARE]} minPanePx={120}>
        {#snippet children(outer)}
          {#if outer === 0}
            <SlideRail />
          {:else if panes.side}
            <SplitPane orientation="horizontal" splits={paneSplit()} snapFrom="end" minPanePx={240}>
              {#snippet children(inner)}
                {#if inner === 0}{@render editor()}{:else}<SidePane />{/if}
              {/snippet}
            </SplitPane>
          {:else}
            {@render editor()}
          {/if}
        {/snippet}
      </SplitPane>
    {/if}
  </div>
  <StatusBar />
  <ShortcutBar {commands} {context} first={["command-palette"]} />
</main>

{#if app.view === "show"}<Slideshow />{/if}
{#if app.view === "presenter"}<PresenterView />{/if}
{#if app.view === "print"}<PrintView />{/if}
<StartScreen />
<ShortcutsDialog />
<ElementDialogs /><!-- (agent-elements) -->
<DesignDialogs />
<CommandPalette {commands} {context} />
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .workspace { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); margin-bottom: calc(-1 * var(--line-width)); }  /* shares the bars' lines above and below */
  .hidden-for-show { visibility: hidden; }
  @media print { .app { display: none; } }
</style>
