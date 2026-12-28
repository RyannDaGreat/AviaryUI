<!--
  Floe 95 / Floe 98 start-up: the BIOS power-on self test, "Starting Floe...", the splash screen with its moving
  colour strip, then the desktop with the startup music. Click or a key skips a stage; Escape skips them all.
-->
<script>
  import {onDestroy, untrack} from "svelte";
  import {Stages} from "./stages.svelte.js";
  import {playChime} from "./chimes.js";

  let {os} = $props();

  const is98 = untrack(() => os.skin === "floe98");  // a boot sequence belongs to one system
  const MACHINE = is98
    ? {cpu: "FLOE Penta-II 300 MHz", memory: 65536, disk: "GLACIER HD 4.3G", cd: "ICECD 24X", bios: "IceBIOS v6.02"}
    : {cpu: "FLOE 486DX2-66 MHz", memory: 16384, disk: "GLACIER HD 540", cd: "ICECD 4X", bios: "IceBIOS v4.20"};
  const POST_MS = 3200, STARTING_MS = 900, SPLASH_MS = 3600, BLANK_MS = 500;
  const MEMORY_MS = 1400;  // the memory count runs this long within the self test
  const LINES = [  // [ms after the self test starts, text]
    [1500, `Detecting Primary Master   ... ${MACHINE.disk}`],
    [1900, "Detecting Primary Slave    ... None"],
    [2300, `Detecting Secondary Master ... ${MACHINE.cd}`],
    [2700, "Detecting Secondary Slave  ... None"],
  ];

  let now = $state(performance.now());
  const stages = untrack(() => new Stages([
    {name: "post", ms: POST_MS}, {name: "starting", ms: STARTING_MS}, {name: "splash", ms: SPLASH_MS}, {name: "blank", ms: BLANK_MS},
  ], {fast: os.fastBoot, ondone: () => { playChime(os, "startup"); os.bootDone(); }}));

  let frame = requestAnimationFrame(function tick() { now = performance.now(); frame = requestAnimationFrame(tick); });
  onDestroy(() => { cancelAnimationFrame(frame); stages.stop(); });

  const elapsed = $derived(now - stages.started);
  const memory = $derived(Math.min(MACHINE.memory, Math.floor(elapsed / MEMORY_MS * MACHINE.memory / 64) * 64));

  /** Command. Click or key: next stage; Escape: skip to the desktop. */
  function skip(event) {
    if (event.key === "Escape") stages.skipAll();
    else stages.next();
  }
</script>

<svelte:window onkeydown={skip} />

<button type="button" class="boot" aria-label="Skip" onclick={skip}>
  {#if stages.name === "post"}
    <div class="post">
      <pre class="penguin" aria-hidden="true">{`  (o>\n  //\\\n  V_/_`}</pre>
      <p class="bright">Rookery {MACHINE.bios}, An Ice-Saver Ally</p>
      <p>Copyright (C) 1994-98, Rookery Systems, Inc.</p>
      <p>&nbsp;</p>
      <p>{MACHINE.cpu} Processor</p>
      <p>Memory Test : {memory}K {memory === MACHINE.memory ? "OK" : ""}</p>
      <p>&nbsp;</p>
      {#each LINES as [at, text]}{#if elapsed >= at}<p>{text}</p>{/if}{/each}
      <p class="footer">Press <span class="bright">DEL</span> to enter SETUP, <span class="bright">ESC</span> to skip memory test</p>
    </div>
  {:else if stages.name === "starting"}
    <div class="post"><p>Starting {os.def.name}...</p></div>
  {:else if stages.name === "splash"}
    <div class={["splash", {day: is98}]}>
      {#if !is98}{#each {length: 40} as _, i}<span class="star" style="left:{(i * 37) % 100}%;top:{(i * 53) % 60}%"></span>{/each}{/if}
      <div class="mark">
        <img src={os.icon("logo-floe", 48)} alt="" />
        <div class="words"><span class="brand">Floe</span><span class="version">{is98 ? "98" : "95"}</span></div>
      </div>
      <p class="maker">Rookery Systems</p>
      <div class="strip" style="background-position:{(elapsed / 6) % 800}px 0"></div>
    </div>
  {:else}
    <div class="blank"></div>
  {/if}
</button>

<style>
  .boot {
    --ink: #aaaaaa; --bright: #ffffff; --pad: 28px; --mono: 20px; --logo: 144px; --brand: 72px; --version: 40px; --strip-h: 12px;
    --night-top: #04102a; --night-bottom: #0a5a78; --day-top: #2a6fd0; --day-bottom: #bfe3ff;
    position: absolute; inset: 0; width: 100%; padding: 0; border: 0; background: #000; color: var(--ink); text-align: left; cursor: default;
  }
  .post { position: absolute; inset: 0; padding: var(--pad); font-family: var(--r-font-mono); font-size: var(--mono); line-height: 1.15; }
  .post p { margin: 0; white-space: pre; }
  .bright { color: var(--bright); }
  .penguin { position: absolute; right: var(--pad); top: var(--pad); margin: 0; color: #55ffff; font: inherit; line-height: 1; }
  .footer { position: absolute; left: var(--pad); bottom: var(--pad); }
  .splash { position: absolute; inset: 0; background: linear-gradient(var(--night-top), var(--night-bottom)); display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; }
  .splash.day { background: radial-gradient(ellipse 40% 18% at 25% 30%, #ffffffcc, transparent 70%), radial-gradient(ellipse 35% 14% at 72% 22%, #ffffffaa, transparent 70%), radial-gradient(ellipse 50% 16% at 60% 70%, #ffffff99, transparent 70%), linear-gradient(var(--day-top), var(--day-bottom)); }
  .star { position: absolute; width: 2px; height: 2px; background: #fff; opacity: 0.7; }
  .mark { display: flex; align-items: center; gap: 20px; }
  .mark img { width: var(--logo); height: var(--logo); image-rendering: pixelated; filter: drop-shadow(4px 4px 0 #0006); }
  .words { display: flex; align-items: flex-start; color: #fff; font-family: Georgia, "Times New Roman", serif; font-style: italic; font-weight: 700; text-shadow: 3px 3px 0 #0008; }
  .brand { font-size: var(--brand); line-height: 1; }
  .version { font-size: var(--version); margin-left: 6px; color: #9fe8ff; }
  .day .version { color: #ffe066; }
  .maker { margin: 18px 0 0; color: #ffffffcc; font-family: var(--r-font); font-size: 16px; letter-spacing: 0.3em; text-transform: uppercase; }
  .strip { position: absolute; left: 0; right: 0; bottom: 0; height: var(--strip-h);
    background: linear-gradient(90deg, #0a2a6a, #2aa0ff, #bff4ff, #ffffff, #7fd8ff, #1a60c0, #0a2a6a) 0 0 / 800px 100% repeat-x; }
  .blank { position: absolute; inset: 0; background: var(--r-desktop); }
</style>
