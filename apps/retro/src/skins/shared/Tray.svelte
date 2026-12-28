<!--
  The taskbar tray (notification area): small icons and the clock (12-hour unless os.settings.clock24; the date
  shows as its tip). The speaker icon opens a menu to mute the system sounds. Skin CSS styles .tray, .tray-icon,
  .tray-clock.
  Props: os, extra ([{icon, tip, onclick}] icons left of the speaker), tray (bind: the tray element, for balloons)
-->
<script>
  import {clockText, longDate} from "./desktop.js";
  import {openMenuAbove} from "./commands.js";
  import {toggleSounds} from "./settings.js";

  let {os, extra = [], tray = $bindable()} = $props();

  /** Command. The speaker menu: mute, or open the sound settings. */
  function speaker(event) {
    const box = os.rectOf(event.currentTarget);
    openMenuAbove(os, [
      {label: "&Mute system sounds", checked: !os.settings.sounds, action: () => toggleSounds(os)},
      {sep: true},
      {label: "&Adjust Audio Properties", action: () => os.launch("control", {page: "sounds"})},
    ], box.x, box.y - 2);
  }
</script>

<div class="tray" bind:this={tray}>
  {#each extra as item}
    <button type="button" class="tray-icon" data-tip={item.tip} aria-label={item.tip} onclick={item.onclick}>
      <img src={os.icon(item.icon, 16)} alt="" />
    </button>
  {/each}
  <button type="button" class={["tray-icon", {muted: !os.settings.sounds}]} data-tip={os.settings.sounds ? "Volume" : "Volume (muted)"} aria-label="Volume" onclick={speaker}>
    <img src={os.icon("speaker", 16)} alt="" />
  </button>
  <button type="button" class="tray-clock" data-tip={longDate(os.now)} ondblclick={() => os.launch("control", {page: "datetime"})}>{clockText(os.now, os.settings.clock24)}</button>
</div>

<style>
  .tray { display: flex; align-items: center; flex: none; }
  .tray-icon { display: flex; padding: 0; border: 0; background: none; }
  .tray-icon img { width: 16px; height: 16px; image-rendering: pixelated; }
  .tray-clock { white-space: nowrap; border: 0; padding: 0; background: none; color: inherit; }
</style>
