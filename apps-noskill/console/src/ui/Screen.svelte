<script>
  import { onMount } from 'svelte';
  import { app } from '../lib/app.svelte.js';
  let { overlay = false } = $props();
  let cv, wrap;

  onMount(() => {
    const un = app.registerCanvas(cv);
    if (!overlay) app.screenEl = wrap;
    if (!app.machine) app.clearScreen();
    if (overlay) wrap.focus();
    return un;
  });

  function mouse(e) {
    const r = cv.getBoundingClientRect();
    app.mouseInfo = {
      x: Math.max(0, Math.min(127, Math.floor(((e.clientX - r.left) / r.width) * 128))),
      y: Math.max(0, Math.min(127, Math.floor(((e.clientY - r.top) / r.height) * 128))),
      b: ((e.buttons & 1) ? 1 : 0) | ((e.buttons & 2) ? 2 : 0) | ((e.buttons & 4) ? 4 : 0),
    };
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="screen"
  class:overlay
  class:crt={app.crt}
  bind:this={wrap}
  tabindex="0"
  role="application"
  aria-label="Game screen (click to focus keyboard)"
  onfocus={() => (app.gameFocus = true)}
  onblur={() => (app.gameFocus = false)}
  onpointerdown={(e) => { wrap.focus(); mouse(e); }}
  onpointermove={mouse}
  onpointerup={mouse}
  oncontextmenu={(e) => e.preventDefault()}
>
  <canvas bind:this={cv} width="128" height="128" aria-label="Penguin Console display"></canvas>
  {#if app.crt}<div class="scan"></div>{/if}
  {#if app.paused}<div class="msg"><b class="pix">Paused</b></div>{/if}
  {#if app.error && !app.running}
    <div class="msg err">
      <b class="pix">Error</b>
      <span>{app.error.line ? 'line ' + app.error.line + ': ' : ''}{app.error.message}</span>
    </div>
  {:else if !app.running && !app.machine}
    <div class="msg idle"><b class="pix">Press F5 to run</b></div>
  {/if}
  {#if app.running && !app.gameFocus && !overlay}
    <div class="hint pix">click here for keyboard</div>
  {/if}
</div>

<style>
  .screen { position: relative; width: 100%; aspect-ratio: 1; background: #05070f; outline: none; border: 2px solid #000; box-shadow: inset 0 0 0 2px var(--line); cursor: default; }
  .screen:focus { box-shadow: inset 0 0 0 2px var(--ice), 0 0 0 2px var(--ice); }
  canvas { width: 100%; height: 100%; display: block; }
  .overlay { width: min(100vw, 100vh); height: min(100vw, 100vh); max-width: none; border: 0; box-shadow: none; aspect-ratio: auto; }
  .overlay:focus { box-shadow: none; }
  .scan { position: absolute; inset: 0; pointer-events: none; background: repeating-linear-gradient(to bottom, #0000 0, #0000 2px, #0006 3px, #0000 4px), radial-gradient(ellipse at center, #0000 55%, #0009 100%); mix-blend-mode: multiply; }
  .crt canvas { filter: saturate(1.15) contrast(1.05); }
  .msg { position: absolute; inset: auto 0 0 0; padding: 8px 10px; background: #000c; display: flex; flex-direction: column; gap: 2px; font-size: 11px; pointer-events: none; }
  .msg.err { background: #6a0c18ee; color: #ffd0d0; border-top: 2px solid #ff8f8f; }
  .msg.idle { inset: 0; align-items: center; justify-content: center; background: #05070fcc; color: var(--ice); font-size: 12px; }
  .hint { position: absolute; top: 4px; right: 4px; background: #000a; color: var(--beak); padding: 1px 5px; font-size: 8px; pointer-events: none; }
</style>
