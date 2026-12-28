<!--
  PlayerPane: the run bar (Run, Pause, Stop, frame rate, Mute, Play full screen), the screen, and the console under it.
-->
<script>
  import {onMount} from "svelte";
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import Screen from "./Screen.svelte";
  import ConsolePane from "./ConsolePane.svelte";
  import {runner} from "../runner.svelte.js";

  let {onrun, onplay, onmute} = $props();  // onrun: start the cart (the shell starts audio first); onplay: full-screen play; onmute: toggle sound
  const status = $derived({running: "running", paused: "paused", stopped: "stopped", error: "error"}[runner.state]);

  // The run bar narrows in whole-square steps so its buttons always fit: first the frame rate goes, then the status word.
  const BAR = {buttons: 7, status: 3, fps: 2};  // squares: Run (3), pause, stop, mute, full screen; the status and fps readouts
  let barWidth = $state(0);
  let unit = $state({step: 0, line: 0});  // --toolbar-step and --line-width in px, read once mounted
  const fit = $derived(unit.step ? Math.floor((barWidth - unit.line) / unit.step) : Infinity);
  const show = $derived({status: fit >= BAR.buttons + BAR.status, fps: fit >= BAR.buttons + BAR.status + BAR.fps});

  onMount(() => {
    const style = getComputedStyle(document.documentElement), px = name => parseFloat(style.getPropertyValue(name));
    unit = {step: px("--toolbar-height") - px("--line-width"), line: px("--line-width")};
  });
</script>

<section class="player" aria-label="Player">
  <div class="theme-toolbar" aria-label="Run bar" bind:clientWidth={barWidth}>
    <button class="theme-control bar-primary sq-3" type="button" title="Run (Ctrl+R)" onclick={onrun}><iconify-icon icon="mdi:play"></iconify-icon>Run</button>
    <button class="icon-button theme-control" type="button" aria-label={runner.state === "paused" ? "Resume (Ctrl+P)" : "Pause (Ctrl+P)"} aria-pressed={runner.state === "paused"}
      disabled={runner.state !== "running" && runner.state !== "paused"} onclick={() => runner.togglePause()}><iconify-icon icon={runner.state === "paused" ? "mdi:play-pause" : "mdi:pause"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Stop (Ctrl+.)" disabled={runner.state !== "running" && runner.state !== "paused"} onclick={() => runner.stop()}><iconify-icon icon="mdi:stop"></iconify-icon></button>
    {#if show.status}<span class={["joined-control bar-readout sq-3", {error: runner.state === "error"}]} role="status">{status}</span>{/if}
    {#if show.fps}<span class="joined-control bar-readout sq-2" title="Frames per second">{runner.state === "running" ? runner.fps : "–"} fps</span>{/if}
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label={runner.muted ? "Unmute" : "Mute"} aria-pressed={runner.muted} onclick={onmute}><iconify-icon icon={runner.muted ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Play full screen (Ctrl+Shift+F)" onclick={onplay}><iconify-icon icon="mdi:fullscreen"></iconify-icon></button>
  </div>
  <div class="split">
    <SplitPane orientation="vertical" splits={[0.68]}>
      {#snippet children(pane)}
        {#if pane === 0}<div class="pane screen-pane"><Screen /></div>
        {:else}<div class="pane"><ConsolePane /></div>{/if}
      {/snippet}
    </SplitPane>
  </div>
</section>

<style>
  .player { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .split { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }  /* shares the bar's bottom line */
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; overflow: hidden; }
  .screen-pane { background: var(--screen-surround); }
  .error { color: var(--color-error); }
</style>
