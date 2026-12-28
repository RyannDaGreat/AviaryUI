<!--
  SettingsDialog — editor settings, each a row of a label and a control one square tall. Changes apply at once and are
  remembered in this browser. Opens when ui.settings is true.
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {settings, zoomEditor} from "../lib/settings.svelte.js";
  import {ui} from "../lib/ui.svelte.js";

  const TAB_SIZES = [2, 4, 8];
  const TOGGLES = [
    ["wordWrap", "Word wrap", "Long lines wrap instead of scrolling sideways"],
    ["minimap", "Minimap", "A small overview of the file at the right edge"],
    ["stickyScroll", "Sticky scroll", "The enclosing function stays at the top while you scroll"],
    ["lineNumbers", "Line numbers", ""],
    ["whitespace", "Show whitespace", "Draw spaces and tabs"],
    ["bracketColors", "Colour bracket pairs", "Matching brackets share a colour"],
    ["autoSave", "Auto save", "Save a file one second after you stop typing"],
    ["formatOnSave", "Format on save", "Format the file before saving (JavaScript, TypeScript, CSS, HTML, JSON)"],
  ];
  let modal = $state();

  $effect(() => { if (ui.settings && modal) tick().then(() => modal.open()); });
</script>

<Modal bind:this={modal} title="Settings" cancel="Close" class="fit" onclose={() => { ui.settings = false; }}>
  <div class="rows">
    <div class="row">
      <span class="label">Font size<small>Ctrl+= and Ctrl+- also change it</small></span>
      <div class="joined-controls stepper">
        <button type="button" class="theme-control icon-button" aria-label="Smaller" onclick={() => zoomEditor(-1)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
        <span class="joined-control value">{settings.fontSize}</span>
        <button type="button" class="theme-control icon-button" aria-label="Larger" onclick={() => zoomEditor(1)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
      </div>
    </div>
    <div class="row">
      <span class="label">Tab size</span>
      <div class="joined-controls stepper">
        {#each TAB_SIZES as size}<button type="button" class="theme-control icon-button" class:active={settings.tabSize === size} aria-pressed={settings.tabSize === size} onclick={() => { settings.tabSize = size; }}>{size}</button>{/each}
      </div>
    </div>
    {#each TOGGLES as [key, label, note]}
      <div class="row">
        <span class="label">{label}{#if note}<small>{note}</small>{/if}</span>
        <div class="joined-controls stepper"><button type="button" class="theme-control toggle" class:active={settings[key]} aria-pressed={settings[key]} aria-label={label} onclick={() => { settings[key] = !settings[key]; }}>{settings[key] ? "On" : "Off"}</button></div>
      </div>
    {/each}
  </div>
</Modal>

<style>
  .rows { display: flex; flex-direction: column; min-width: calc(13 * var(--toolbar-step)); }  /* narrower than the modal body (--modal-width less its padding), so rows never overflow it */
  .row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-large); min-height: calc(var(--toolbar-height) + var(--space-medium)); padding: var(--space-small) var(--zero); box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--line); }
  .row:last-child { box-shadow: none; }
  .label { display: flex; flex-direction: column; gap: var(--space-small); }
  small { color: var(--muted); font-size: var(--font-size-small); }
  .stepper { display: flex; flex: none; }
  .stepper :global(button.theme-control), .stepper .value { height: var(--toolbar-height); }
  .stepper :global(button.theme-control:first-child) { margin-left: var(--zero); }
  .toggle { width: calc(2 * var(--toolbar-step) + var(--line-width)); justify-content: center; }
  .value { display: grid; place-items: center; width: calc(2 * var(--toolbar-step) + var(--line-width)); font-family: var(--font-code); }
</style>
