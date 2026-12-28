<!-- SettingsDialog: controls (click a key to rebind it), audio, quality and interface. Changes apply and save at once. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {settings, settingsStatus, KEY_LABELS, resetSettings} from "./settings.svelte.js";

  const TABS = [["controls", "Controls"], ["audio", "Audio"], ["quality", "Quality"], ["interface", "Interface"]];
  const SECTION = {controls: "keys"};  // the Controls tab edits settings.keys; the other tabs are named like their section
  const LIGHT = [{value: "smooth", label: "Smooth"}, {value: "fast", label: "Fast"}];
  const PERCENT = 100;
  let modal, tab = $state("controls"), capturing = $state(null);

  export const open = () => modal.open();

  /** Pure function. A key code as short text. @example keyText("KeyA") // "A"; keyText("ArrowLeft") // "Left"; keyText("Space") // "Space" */
  const keyText = code => code.replace(/^Key|^Digit/, "").replace(/^Arrow/, "");

  /** Command. Wait for the next key press and bind it to the action, replacing the first binding (Escape cancels). */
  function capture(action, slot) {
    capturing = {action, slot};
    const handler = e => {
      e.preventDefault(); e.stopPropagation();
      window.removeEventListener("keydown", handler, true);
      if (e.code !== "Escape") {
        for (const codes of Object.values(settings.keys)) { const i = codes.indexOf(e.code); if (i >= 0) codes.splice(i, 1); }  // a key does one thing
        const list = settings.keys[action];
        if (slot < list.length) list[slot] = e.code; else list.push(e.code);
      }
      capturing = null;
    };
    window.addEventListener("keydown", handler, true);
  }
</script>

<Modal bind:this={modal} title="Settings" class="wide" cancel="Close">
  <div class="theme-toolbar framed" aria-label="Settings sections">
    {#each TABS as [key, name]}
      <button class="theme-control theme-tab sq-3" class:active={tab === key} aria-pressed={tab === key} type="button" onclick={() => { tab = key; }}>{name}</button>
    {/each}
    <div class="bar-fill"></div>
    <button class="theme-control sq-3" type="button" use:squares={{min: 3}} onclick={() => resetSettings(SECTION[tab] ?? tab)}>Reset tab</button>
  </div>
  {#if tab === "controls"}
    <div class="rows keys" role="list">
      {#each Object.entries(KEY_LABELS) as [action, label]}
        <div class="theme-toolbar" role="listitem"><span class="bar-label joined-control sq-5">{label}</span>
          {#each [0, 1] as slot}
            <button class="theme-control key" class:active={capturing?.action === action && capturing.slot === slot} type="button" aria-label={`${label}, key ${slot + 1}`} onclick={() => capture(action, slot)}>
              {capturing?.action === action && capturing.slot === slot ? "Press a key" : settings.keys[action][slot] ? keyText(settings.keys[action][slot]) : "None"}
            </button>
          {/each}
        </div>
      {/each}
    </div>
  {:else if tab === "audio"}
    <div class="rows">
      {#each [["master", "Master"], ["sfx", "Effects"], ["music", "Music"]] as [key, name]}
        <div class="theme-toolbar"><span class="bar-label joined-control sq-4">{name}</span><label class="bar-field slider"><input type="range" min="0" max="1" step="0.01" aria-label={`${name} volume`} bind:value={settings.audio[key]} /></label><span class="bar-readout joined-control sq-2">{Math.round(settings.audio[key] * PERCENT)}</span></div>
      {/each}
      <div class="theme-toolbar"><button class="theme-control sq-4" class:active={settings.audio.muted} aria-pressed={settings.audio.muted} type="button" onclick={() => { settings.audio.muted = !settings.audio.muted; }}>Mute all</button><div class="bar-fill"></div></div>
    </div>
  {:else if tab === "quality"}
    <div class="rows">
      <!-- the slider range is only the handle travel: the wheel and the zoom keys have no limit -->
      <div class="theme-toolbar"><span class="bar-label joined-control sq-4">Zoom</span><label class="bar-field slider"><input type="range" min="0.5" max="6" step="0.1" aria-label="Zoom" bind:value={settings.quality.zoom} /></label><span class="bar-readout joined-control sq-2">{settings.quality.zoom.toFixed(1)}x</span></div>
      <div class="theme-toolbar"><span class="bar-label joined-control sq-4">Lighting</span><div class="bar-slot sq-4"><Dropdown items={LIGHT} bind:value={settings.quality.lightQuality} ariaLabel="Lighting quality" /></div><div class="bar-fill"></div></div>
      <div class="theme-toolbar"><span class="bar-label joined-control sq-4">Particles</span><label class="bar-field slider"><input type="range" min="0" max="1" step="0.05" aria-label="Particle amount" bind:value={settings.quality.particles} /></label><span class="bar-readout joined-control sq-2">{Math.round(settings.quality.particles * PERCENT)}</span></div>
      <div class="theme-toolbar">
        <button class="theme-control sq-4" class:active={settings.quality.screenShake} aria-pressed={settings.quality.screenShake} type="button" onclick={() => { settings.quality.screenShake = !settings.quality.screenShake; }}>Screen shake</button>
        <button class="theme-control sq-4" class:active={settings.quality.showFps} aria-pressed={settings.quality.showFps} type="button" onclick={() => { settings.quality.showFps = !settings.quality.showFps; }}>Show fps</button>
        <div class="bar-fill"></div>
      </div>
    </div>
  {:else}
    <div class="rows">
      <div class="theme-toolbar">
        <button class="theme-control sq-4" class:active={settings.interface.damageNumbers} aria-pressed={settings.interface.damageNumbers} type="button" onclick={() => { settings.interface.damageNumbers = !settings.interface.damageNumbers; }}>Damage numbers</button>
        <div class="bar-fill"></div>
      </div>
    </div>
  {/if}
  {#if settingsStatus.message}<p class="status" role="alert">{settingsStatus.message}</p>{/if}
</Modal>

<style>
  .rows { margin-top: calc(-1 * var(--line-width)); max-height: calc(14 * var(--toolbar-height)); overflow-y: auto; }
  .keys { display: grid; grid-template-columns: 1fr 1fr; column-gap: var(--zero); }  /* two columns of rows: the whole list fits without scrolling */
  .keys > :global(.theme-toolbar) { margin-top: var(--zero); }
  .keys > :global(.theme-toolbar:nth-child(n + 3)) { margin-top: calc(-1 * var(--line-width)); }  /* rows overlap by one line; the two bars of a row share a top
  */
  .keys > :global(.theme-toolbar:nth-child(even)) { margin-left: calc(-1 * var(--line-width)); }  /* the columns share one line */
  .key { flex: 1; justify-content: center; min-width: var(--zero); }
  .slider input { width: var(--full); accent-color: var(--accent); }
  .status { margin: var(--space-medium) var(--zero) var(--zero); color: var(--hp-color); font-size: var(--font-size-small); }
</style>
