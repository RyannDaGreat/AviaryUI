<!--
  RightPane: three tabs. Properties (the view's own inspector), Guide (the breadboard to board path in plain words), Checks (ERC and DRC results).
  Clicking a result calls onjump(result) so the view can zoom to it.
-->
<script>
  import {app, runErcNow, runDrcNow} from "../state/store.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import Guide from "./Guide.svelte";
  import Results from "./Results.svelte";

  let {inspector, onjump = () => {}, checks = "both"} = $props();
  const TABS = [{id: "props", label: "Properties"}, {id: "guide", label: "Guide"}, {id: "checks", label: "Checks"}];
  let tab = $state(app.guide.open ? "guide" : "props");
  $effect(() => { if (app.guide.open) tab = "guide"; });
</script>

<div class="theme-toolbar" aria-label="Details tabs">
  {#each TABS as t (t.id)}
    <button class="theme-control theme-tab" class:active={tab === t.id} type="button" aria-pressed={tab === t.id} use:squares={{min: 2}} onclick={() => { tab = t.id; app.guide.open = t.id === "guide"; }}>{t.label}</button>
  {/each}
  <div class="bar-fill"></div>
</div>
<div class="scroll">
  {#if tab === "props"}
    {@render inspector()}
  {:else if tab === "guide"}
    <Guide />
  {:else}
    <Results {onjump} {checks} {runErcNow} {runDrcNow} />
  {/if}
</div>
