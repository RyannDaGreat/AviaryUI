<!--
  The Floe XB exit dialogs, over a screen that fades to grey: "Turn off computer" (Stand By / Turn Off / Restart as
  big round coloured buttons) or "Log off Floe" (Log Off). Cancel or Escape closes it.
  Props: os, mode ("turnoff" | "logoff"), onclose(), onstandby()
-->
<script>
  let {os, mode, onclose, onstandby} = $props();

  const CHOICES = {
    turnoff: [
      {id: "standby", label: "Stand By", tone: "amber"},
      {id: "off", label: "Turn Off", tone: "red"},
      {id: "restart", label: "Restart", tone: "green"},
    ],
    logoff: [{id: "logoff", label: "Log Off", tone: "amber"}],
  };
  /** White glyphs on the round buttons (24×24 SVG paths, stroked). */
  const GLYPHS = {
    standby: "M15 5a8 8 0 1 0 5 13a7 7 0 0 1-5-13z",
    off: "M12 3v8M7.5 6.5a7.5 7.5 0 1 0 9 0",
    restart: "M18.5 9A7.5 7.5 0 1 0 19.5 14M19 3.5v5.5h-5.5",
    logoff: "M10 5H5v14h5M13 8l4 4-4 4M17 12H9",
  };
  const choices = $derived(CHOICES[mode]);
  const title = $derived(mode === "turnoff" ? "Turn off computer" : `Log off ${os.def.name.split(" ")[0]}`);
  let box = $state(), first = $state();
  let size = $state({w: 0, h: 0});

  $effect(() => { if (box) { size = {w: box.offsetWidth, h: box.offsetHeight}; first?.focus(); } });

  /** Command. Does the chosen action. */
  async function choose(id) {
    onclose();
    if (id === "standby") return onstandby();
    if (id === "logoff") { if (await os.closeAll()) os.boot(os.skin, {stage: "login"}); return; }
    os.shutdown(id);
  }

  /** Command. Escape cancels; arrows move between the round buttons. */
  function keydown(event) {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onclose(); }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      const buttons = [...box.querySelectorAll(".xb-choice")], at = buttons.indexOf(document.activeElement);
      buttons[(at + (event.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length]?.focus();
    }
  }
</script>

<div class="xb-fade" aria-hidden="true"></div>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Escape and arrows answer the dialog; its controls are buttons) -->
<div class="xb-exit" role="dialog" tabindex="-1" aria-label={title} bind:this={box} onkeydown={keydown}
  style="left:{Math.round((os.screenSize.w - size.w) / 2)}px;top:{Math.round((os.screenSize.h - size.h) / 2)}px">
  <div class="xb-exit-top"><span>{title}</span><img src={os.icon("logo-floe", 32)} alt="" /></div>
  <div class="xb-exit-mid">
    {#each choices as choice, i}
      {#snippet orb()}<span class="xb-orb"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPHS[choice.id]} /></svg></span>{choice.label}{/snippet}
      {#if i === 0}
        <button type="button" class="xb-choice {choice.tone}" bind:this={first} onclick={() => choose(choice.id)}>{@render orb()}</button>
      {:else}
        <button type="button" class="xb-choice {choice.tone}" onclick={() => choose(choice.id)}>{@render orb()}</button>
      {/if}
    {/each}
  </div>
  <div class="xb-exit-bottom"><button type="button" class="r-btn" onclick={onclose}>Cancel</button></div>
</div>

<style>
  .xb-fade { position: absolute; inset: 0; z-index: 75000; }
  .xb-exit { position: absolute; z-index: 76000; display: flex; flex-direction: column; }
  .xb-exit-top { display: flex; align-items: center; justify-content: space-between; }
  .xb-exit-mid { display: flex; justify-content: space-evenly; }
  .xb-choice { display: flex; flex-direction: column; align-items: center; border: 0; background: none; }
  .xb-exit-bottom { display: flex; justify-content: flex-end; }
</style>
