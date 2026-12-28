<!--
  The Floe 95 / 98 Shut Down dialog: the screen behind dims with a dither pattern, and a dialog asks how to leave:
  shut down, restart, or restart in the boot manager. Yes does it, No or Escape cancels.
  Props: os, onclose()
-->
<script>
  import TitleBar from "./TitleBar.svelte";
  import {mnemonic} from "../shared/begin.js";

  let {os, onclose} = $props();

  const CHOICES = [
    {id: "off", label: mnemonic("&Shut down the computer?")},
    {id: "restart", label: mnemonic("&Restart the computer?")},
    {id: "manager", label: mnemonic("Restart in the &boot manager?")},
  ];
  const dialog = $derived({id: -1, title: `Shut Down ${os.def.name.split(" ")[0]}`, icon: null, buttons: {min: false, max: false}, maximized: false});

  let choice = $state("off");
  let box = $state(), yes = $state();
  let size = $state({w: 0, h: 0});
  const left = $derived(Math.round((os.screenSize.w - size.w) / 2));
  const top = $derived(Math.round((os.screenSize.h - size.h) / 2.4));

  $effect(() => { if (box) { size = {w: box.offsetWidth, h: box.offsetHeight}; yes?.focus(); } });

  /** Command. Does the chosen way out. */
  async function confirm() {
    onclose();
    if (choice === "manager") { if (await os.closeAll()) os.powerOn(); }
    else os.shutdown(choice);
  }

  /** Command. Explains the choices. */
  function help() {
    os.alert({title: "Shut Down Help", icon: "info", message: "Shut down: closes your programs and turns the computer off safely.\nRestart: starts this system again.\nBoot manager: restarts and lets you choose another system."});
  }

  /** Command. Enter answers Yes, Escape No; letters pick a choice. */
  function keydown(event) {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); return onclose(); }
    if (event.key === "Enter" && !event.target.closest("button")) { event.preventDefault(); return confirm(); }
    const pick = CHOICES.find(c => c.label.key.toLowerCase() === event.key.toLowerCase() && !event.ctrlKey && !event.altKey);
    if (pick) choice = pick.id;
  }
</script>

<div class="dither" aria-hidden="true"></div>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Enter / Escape / choice letters answer the dialog; its controls are buttons and radios) -->
<div class="r-window active dialog shutdown-dialog" role="dialog" tabindex="-1" aria-label={dialog.title} bind:this={box}
  style="left:{left}px;top:{top}px" onkeydown={keydown}>
  <TitleBar {os} win={dialog} active={true} startMove={() => {}} startResize={() => {}} onclose={onclose} />
  <div class="r-window-body shut">
    <div class="body">
      <img src={os.icon("shutdown", 32)} alt="" />
      <div class="choices">
        <p>Are you sure you want to:</p>
        {#each CHOICES as c}
          <label class="r-radio"><input type="radio" name="shutdown-choice" value={c.id} bind:group={choice} /><span>{c.label.before}<u>{c.label.key}</u>{c.label.after}</span></label>
        {/each}
      </div>
    </div>
    <div class="buttons">
      <button type="button" class="r-btn default" bind:this={yes} onclick={confirm}>Yes</button>
      <button type="button" class="r-btn" onclick={onclose}>No</button>
      <button type="button" class="r-btn" onclick={help}><u>H</u>elp</button>
    </div>
  </div>
</div>

<style>
  .dither { position: absolute; inset: 0; z-index: 75000; background: repeating-conic-gradient(#000 0 25%, transparent 0 50%) 0 0 / 2px 2px; }
  .shutdown-dialog { z-index: 76000; }
  .shut { --pad: 14px; --gap: 16px; --icon: 32px; --choice-gap: 6px; --button-w: 75px; --button-gap: 6px; }
  .body {
    display: flex; gap: var(--gap); padding: var(--pad) var(--pad) 0;
  }
  .body img { width: var(--icon); height: var(--icon); image-rendering: pixelated; flex: none; }
  .choices { display: flex; flex-direction: column; gap: var(--choice-gap); }
  .choices p { margin: 0 0 var(--choice-gap); }
  .buttons { display: flex; justify-content: center; gap: var(--button-gap); padding: var(--pad); }
  .buttons .r-btn { min-width: var(--button-w); }
</style>
