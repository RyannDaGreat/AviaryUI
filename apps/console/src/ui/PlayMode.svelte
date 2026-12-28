<!--
  PlayMode: full-screen play. The screen fills the window (browser full screen when allowed); Escape or the close button
  leaves. On touch screens an on-screen pad (d-pad, A, B) drives player 1.
-->
<script>
  import {onMount} from "svelte";
  import Screen from "./Screen.svelte";
  import {runner} from "../runner.svelte.js";

  let {onexit} = $props();
  let root;
  const touchScreen = matchMedia("(pointer: coarse)").matches;
  const PAD = [{b: 2, label: "Up", icon: "mdi:menu-up"}, {b: 0, label: "Left", icon: "mdi:menu-left"}, {b: 1, label: "Right", icon: "mdi:menu-right"}, {b: 3, label: "Down", icon: "mdi:menu-down"}];
  const ACTIONS = [{b: 5, label: "X"}, {b: 4, label: "Z"}];  // the keys the carts name on screen: machine button A is Z, B is X

  /** Command. Leaves play mode (and browser full screen). */
  function exit() {
    if (document.fullscreenElement) document.exitFullscreen();
    onexit();
  }

  onMount(() => {
    if (runner.state !== "running") runner.run();
    root.focus();
    root.requestFullscreen?.().catch(error => runner.print("info", `full screen not allowed here (${error.message}); playing in the window`));
    const left = () => { if (!document.fullscreenElement) onexit(); };
    document.addEventListener("fullscreenchange", left);
    return () => { document.removeEventListener("fullscreenchange", left); runner.touch.clear(); };
  });

  /** Command. Holds or releases an on-screen pad button. */
  const press = (b, down) => event => { event.preventDefault(); if (down) runner.touch.add(b); else runner.touch.delete(b); };
</script>

<svelte:window onkeydown={event => { if (event.key === "Escape") exit(); }} />

<div class="play" bind:this={root} tabindex="-1" role="application" aria-label="Full-screen play">
  <Screen label="Game screen, full screen" />
  <div class="joined-controls close"><button class="icon-button theme-control" type="button" aria-label="Leave full screen (Esc)" onclick={exit}><iconify-icon icon="mdi:close"></iconify-icon></button></div>  <!-- joined-controls: the theme's one-line border, not the browser's bevel -->
  {#if touchScreen}
    <div class="pad" aria-label="Direction pad">
      {#each PAD as {b, label, icon}}
        <button class="pad-button b{b}" type="button" aria-label={label} onpointerdown={press(b, true)} onpointerup={press(b, false)} onpointercancel={press(b, false)} onpointerleave={press(b, false)}><iconify-icon {icon}></iconify-icon></button>
      {/each}
    </div>
    <div class="actions" aria-label="Action buttons">
      {#each ACTIONS as {b, label}}
        <button class="pad-button" type="button" aria-label="Button {label}" onpointerdown={press(b, true)} onpointerup={press(b, false)} onpointercancel={press(b, false)} onpointerleave={press(b, false)}>{label}</button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .play { position: fixed; inset: var(--zero); z-index: var(--overlay-z-index); display: flex; background: var(--screen-surround); outline: none; }
  .close { position: absolute; top: var(--zero); right: var(--zero); display: flex; height: var(--toolbar-height); }
  .pad, .actions { position: absolute; bottom: var(--space-large); display: grid; gap: var(--space-small); touch-action: none; }
  .pad { left: var(--space-large); grid-template: repeat(3, var(--toolbar-height)) / repeat(3, var(--toolbar-height)); }
  .actions { right: var(--space-large); grid-template-columns: repeat(2, calc(var(--toolbar-height) * 3 / 2)); align-items: end; }
  .pad-button { display: grid; place-items: center; height: var(--toolbar-height); border: var(--line-width) solid var(--strong-line); background: var(--touch-pad); color: var(--text); font-family: var(--font-label); }
  .actions .pad-button { height: calc(var(--toolbar-height) * 3 / 2); border-radius: var(--full); }  /* round thumb buttons: a touch target, not chrome */
  .b2 { grid-area: 1 / 2; } .b0 { grid-area: 2 / 1; } .b1 { grid-area: 2 / 3; } .b3 { grid-area: 3 / 2; }
</style>
