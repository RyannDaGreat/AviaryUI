<!--
  The running screensaver (settings.screensaver.id), full screen. Any key or click ends it (Screen.svelte).
-->
<script>
  import {saverById} from "./index.js";

  let {os} = $props();
  let canvas = $state();

  $effect(() => {
    const saver = saverById(os.settings.screensaver.id);
    if (!saver?.start || !canvas) return;
    return saver.start(canvas, {text: os.settings.screensaver.text});
  });
</script>

<canvas class="saver" width={os.screenSize.w} height={os.screenSize.h} bind:this={canvas} aria-label="Screensaver"></canvas>

<style>
  .saver { position: absolute; inset: 0; width: 100%; height: 100%; background: #000; z-index: 100000; cursor: none; }
</style>
