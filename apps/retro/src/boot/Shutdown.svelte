<!--
  Shutting down: each system's farewell screen and music, then the "safe to switch off" screen (or a restart).
  A click on the final screen switches the machine off (dark screen); the power button turns it on again.
-->
<script>
  import {onDestroy, untrack} from "svelte";
  import {Stages} from "./stages.svelte.js";
  import {playChime} from "./chimes.js";

  let {os} = $props();

  const SAVING_MS = 2600;
  const restart = untrack(() => os.shutdownMode === "restart");  // read once: the sequence is fixed when it starts
  const stages = untrack(() => new Stages([{name: "saving", ms: SAVING_MS}, {name: "safe", ms: restart ? 0 : null}],
    {fast: os.fastBoot, ondone: () => os.shutdownDone()}));
  untrack(() => playChime(os, "shutdown"));
  onDestroy(() => stages.stop());
</script>

<div class="bye" data-skin-bye={os.skin}>
  {#if stages.name === "saving"}
    {#if os.skin === "pebble"}
      <div class="pebble-grey"></div>
    {:else if os.skin === "floexb"}
      <div class="xb">
        <div class="band"></div>
        <div class="xb-middle"><img src={os.icon("logo-floe", 48)} alt="" /><p>{restart ? "Restarting..." : "Saving your settings..."}</p></div>
        <div class="band"></div>
      </div>
    {:else}
      <div class={["floe", {day: os.skin === "floe98"}]}>
        <img src={os.icon("logo-floe", 48)} alt="" />
        <p>Please wait while your computer {restart ? "restarts" : "shuts down"}.</p>
      </div>
    {/if}
  {:else}
    <div class="safe-layer">
      <button type="button" class="switch-off" aria-label="Switch off" onclick={() => stages.next()}></button>
      {#if os.skin === "pebble"}
        <span class="pebble-grey"></span>
        <div class="pebble-box">
          <img src={os.icon("logo-pebble", 32)} alt="" />
          <span>You may now switch off your computer safely.</span>
          <span class="pebble-buttons">
            <button type="button" class="pebble-button" onclick={() => stages.next()}>Switch Off</button>
            <button type="button" class="pebble-button default" onclick={() => os.boot("pebble")}>Restart</button>
          </span>
        </div>
      {:else if os.skin === "floexb"}
        <span class="note dark-note">Click to switch off.</span>
      {:else}
        <span class="note orange">It's now safe to switch off<br />your computer.<small class="hint">Click to switch off.</small></span>
      {/if}
    </div>
  {/if}
</div>

<style>
  .bye {
    --orange: #ff9a1a; --night-top: #04102a; --night-bottom: #0a5a78; --day-top: #2a6fd0; --day-bottom: #bfe3ff;
    --logo: 120px; --pad: 18px; --grey-a: #808080; --grey-b: #a0a0a0; --xb-blue: #5a7edc; --xb-band: #0b2c8f;
    --big: 26px; --note: 15px; --box-w: 320px; --gap: 14px; --button-pad: 3px 16px; --button-radius: 6px;
    position: absolute; inset: 0; background: #000; color: #fff; font-family: var(--r-font);
  }
  .floe { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--gap);
    background: linear-gradient(var(--night-top), var(--night-bottom)); font-size: var(--big); text-shadow: 2px 2px 0 #0008; }
  .floe.day { background: linear-gradient(var(--day-top), var(--day-bottom)); }
  .floe img, .xb img { width: var(--logo); height: var(--logo); image-rendering: pixelated; }
  .floe p, .xb p { margin: 0; }
  .xb { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--xb-blue); font-size: var(--big); }
  .band { height: 12%; background: var(--xb-band); }
  .xb-middle { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--gap); }
  .safe-layer { position: absolute; inset: 0; background: #000; display: grid; place-items: center; }
  .switch-off { position: absolute; inset: 0; width: 100%; border: 0; padding: 0; background: transparent; cursor: default; }
  .note { position: relative; pointer-events: none; }
  .orange { color: var(--orange); font-size: var(--big); font-weight: 700; text-align: center; line-height: 1.4; }
  .dark-note { color: #333; font-size: var(--note); }
  .hint { display: block; margin-top: var(--gap); color: #555; font-size: var(--note); font-weight: 400; }
  .pebble-grey { position: absolute; inset: 0; background: repeating-conic-gradient(var(--grey-a) 0 25%, var(--grey-b) 0 50%) 0 0 / 2px 2px; }
  .pebble-box { position: relative; width: var(--box-w); padding: var(--pad); display: flex; flex-direction: column; align-items: center; gap: var(--gap);
    background: #fff; color: #000; border: 1px solid #000; box-shadow: 2px 2px 0 #000; font-weight: 700; }
  .pebble-box img { image-rendering: pixelated; }
  .pebble-grey { pointer-events: none; }
  .pebble-buttons { align-self: flex-end; display: flex; gap: var(--gap); }
  .pebble-button { padding: var(--button-pad); border: 1px solid #000; border-radius: var(--button-radius); background: #fff; font: inherit; font-weight: 700; cursor: pointer; }
  .pebble-button.default { box-shadow: 0 0 0 2px #fff, 0 0 0 3px #000; }
</style>
