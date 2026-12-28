<!--
  Inspector: the right pane. Two tabs: Channel (the selected channel's instrument) and Mixer track (the selected mixer
  track's effect chain). Both are generated from the parameter specs; right-click a knob for "Create automation clip" and "Reset".
-->
<script>
  import ChannelPanel from "./ChannelPanel.svelte";
  import TrackPanel from "./TrackPanel.svelte";
  import ParamMenu from "./ParamMenu.svelte";
  import {app} from "../state/app.svelte.js";
  import "./views.css";

  const TABS = [{id: "channel", label: "Channel"}, {id: "mixer", label: "Mixer track"}];

  let menu = $state();
</script>

<div class="theme-toolbar" aria-label="Inspector tabs">
  {#each TABS as tab}
    <button class="theme-control theme-tab" class:active={app.inspect === tab.id} type="button" aria-pressed={app.inspect === tab.id} onclick={() => { app.inspect = tab.id; }}>{tab.label}</button>
  {/each}
</div>
<div class="body">
  {#if app.inspect === "channel"}<ChannelPanel {menu} />{:else}<TrackPanel {menu} />{/if}
</div>
<ParamMenu bind:this={menu} />

<style>
  .theme-tab { flex: 1; justify-content: center; min-width: var(--zero); }
  .body { flex: 1; min-height: var(--zero); overflow-y: auto; margin-top: calc(-1 * var(--line-width)); position: relative; }  /* shares the tab bar's bottom line */
</style>
