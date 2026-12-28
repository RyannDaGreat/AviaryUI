<!--
  Pebble System 7 start-up: the chime over a grey dithered screen, the smiling-pebble computer, then the
  "Welcome to Pebble" box with its progress bar while extension icons march along the bottom.
-->
<script>
  import {onDestroy, untrack} from "svelte";
  import {Stages} from "./stages.svelte.js";
  import {playChime} from "./chimes.js";

  let {os} = $props();

  const GREY_MS = 900, HAPPY_MS = 1600, WELCOME_MS = 3400;
  const EXTENSIONS = ["speaker", "control", "network", "printer", "cpl-display", "cpl-datetime", "cpl-mouse", "cdrom", "cpl-sound", "floppy"];

  let now = $state(performance.now());
  const stages = untrack(() => new Stages([{name: "grey", ms: GREY_MS}, {name: "happy", ms: HAPPY_MS}, {name: "welcome", ms: WELCOME_MS}],
    {fast: os.fastBoot, ondone: () => os.bootDone()}));
  untrack(() => playChime(os, "startup"));

  let frame = requestAnimationFrame(function tick() { now = performance.now(); frame = requestAnimationFrame(tick); });
  onDestroy(() => { cancelAnimationFrame(frame); stages.stop(); });
  const progress = $derived(stages.progress(now));

  /** Command. Click or key: next stage; Escape: skip to the desktop. */
  function skip(event) {
    if (event.key === "Escape") stages.skipAll();
    else stages.next();
  }
</script>

<svelte:window onkeydown={skip} />

<button type="button" class="boot" aria-label="Skip" onclick={skip}>
  {#if stages.name === "happy"}
    <div class="happy" aria-label="Happy pebble">
      <svg viewBox="0 0 32 36" width="64" height="72" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="2" y="1" width="28" height="30" fill="#fff" stroke="#000" stroke-width="1" />
        <rect x="5" y="4" width="22" height="17" fill="#fff" stroke="#000" stroke-width="1" />
        <rect x="12" y="9" width="1" height="3" fill="#000" /><rect x="19" y="9" width="1" height="3" fill="#000" />
        <rect x="15" y="11" width="2" height="4" fill="#000" />
        <path d="M11 16h1v1h8v-1h1v1h-1v1h-8v-1h-1z" fill="#000" />
        <rect x="6" y="25" width="8" height="1" fill="#000" />
        <rect x="4" y="31" width="24" height="4" fill="#fff" stroke="#000" stroke-width="1" />
      </svg>
    </div>
  {:else if stages.name === "welcome"}
    <div class="welcome">
      <div class="box">
        <img src={os.icon("logo-pebble", 32)} alt="" />
        <p class="title">Welcome to Pebble System 7.</p>
        <div class="bar"><div class="fill" style="width:{progress * 100}%"></div></div>
      </div>
      <div class="extensions">
        {#each EXTENSIONS.slice(0, Math.ceil(progress * EXTENSIONS.length)) as name}<img src={os.icon(name, 32)} alt="" />{/each}
      </div>
    </div>
  {/if}
</button>

<style>
  .boot {
    --grey-a: #808080; --grey-b: #a0a0a0; --icon-gap: 4px; --box-w: 300px; --bar-h: 12px; --pad: 16px;
    position: absolute; inset: 0; width: 100%; padding: 0; border: 0; cursor: default;
    background: repeating-conic-gradient(var(--grey-a) 0 25%, var(--grey-b) 0 50%) 0 0 / 2px 2px;
    font-family: var(--r-font); color: #000;
  }
  .happy { position: absolute; inset: 0; display: grid; place-items: center; }
  .happy svg { image-rendering: pixelated; }
  .welcome { position: absolute; inset: 0; display: grid; place-items: center; }
  .box { width: var(--box-w); padding: var(--pad); background: #fff; border: 1px solid #000; box-shadow: 2px 2px 0 #000; display: flex; flex-direction: column; align-items: center; gap: 10px; }
  .box img { image-rendering: pixelated; }
  .title { margin: 0; font-weight: 700; font-size: 13px; }
  .bar { width: 100%; height: var(--bar-h); border: 1px solid #000; background: #fff; }
  .fill { height: 100%; background: repeating-linear-gradient(90deg, #000 0 2px, #444 2px 4px); }
  .extensions { position: absolute; left: var(--pad); bottom: var(--pad); display: flex; gap: var(--icon-gap); }
  .extensions img { image-rendering: pixelated; }
</style>
