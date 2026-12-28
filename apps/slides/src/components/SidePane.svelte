<!--
  SidePane — the right-hand pane: Format (the selection's properties, or the slide's when nothing is selected) and
  Animations (the slide's animation timing pane).
-->
<script>
  import {squares} from "../aviary/bar/squares.js";
  import {app} from "../lib/state/app.svelte.js";
  import FormatPane from "../panes/FormatPane.svelte";
  import AnimationPane from "../panes/AnimationPane.svelte";

  const PANES = [{id: "format", label: "Format"}, {id: "animations", label: "Animations"}];
</script>

<section class="side-pane fill-pane" aria-label="Side pane">
  <div class="theme-toolbar" role="tablist" aria-label="Side pane tabs">
    {#each PANES as pane}
      <button class="theme-control theme-tab" class:active={app.pane === pane.id} type="button" role="tab" aria-selected={app.pane === pane.id} use:squares={{min: 3}} onclick={() => app.pane = pane.id}>{pane.label}</button>
    {/each}
  </div>
  <div class="pane-body">
    {#if app.pane === "animations"}<AnimationPane />{:else}<FormatPane />{/if}
  </div>
</section>

<style>
  .side-pane { display: flex; flex-direction: column; background: var(--panel); }
  .pane-body { flex: 1; min-height: var(--zero); overflow: auto; margin-top: calc(-1 * var(--line-width)); position: relative; }
</style>
