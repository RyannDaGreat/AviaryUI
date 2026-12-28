<script>
  /** The right-hand panel: a tab row (Effects, Analyze, Labels, History) and the open tab's content. */
  import {session} from "../state.svelte.js";
  import EffectsPanel from "./EffectsPanel.svelte";
  import AnalyzePanel from "./AnalyzePanel.svelte";
  import LabelsPanel from "./LabelsPanel.svelte";
  import HistoryPanel from "./HistoryPanel.svelte";

  const TABS = [{id: "effects", label: "Effects", icon: "mdi:auto-fix"}, {id: "analyze", label: "Analyze", icon: "mdi:chart-bell-curve-cumulative"},
    {id: "labels", label: "Labels", icon: "mdi:label-outline"}, {id: "history", label: "History", icon: "mdi:history"}];
  const open = $derived(session.panel);
</script>

<section class="side" aria-label="Side panel">
  <div class="theme-toolbar" role="tablist" aria-label="Panels">
    {#each TABS as tab}
      <button class="theme-control theme-tab sq-3" class:active={open === tab.id} type="button" role="tab" aria-selected={open === tab.id}
        onclick={() => { session.panel = tab.id; }}><iconify-icon icon={tab.icon}></iconify-icon>{tab.label}</button>
    {/each}
  </div>
  <div class="content" role="tabpanel" aria-label={open}>
    {#if open === "effects"}<EffectsPanel />
    {:else if open === "analyze"}<AnalyzePanel />
    {:else if open === "labels"}<LabelsPanel />
    {:else}<HistoryPanel />{/if}
  </div>
</section>

<style>
  .side { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); overflow: hidden; }
  .content { flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }
</style>
