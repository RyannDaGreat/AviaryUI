<!--
  ThemeColorsDialog — edits the deck's ten theme colour slots, live (each change is one undo step): a row per slot with
  its colour picker and hex value. Reset puts back the colours of the theme's current variant (or its first, when the
  colours are custom). Call open() to show it.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import ColorPicker from "../components/ui/ColorPicker.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app} from "../lib/state/app.svelte.js";
  import {THEME_SLOTS, variantsOf} from "../lib/model/themes.js";
  import {setThemeColor, applyVariant} from "./design-commands.svelte.js";

  let modal = $state();
  const NAMES = {background: "Background", surface: "Surface", text: "Text", muted: "Muted text"};

  /** Command. Show the dialog. */
  export function open() {
    modal.open();
  }

  /** Command. Put back the colours of the current variant, or of the variant the custom colours started from (the first variant when that is unknown). */
  function reset() {
    const variants = variantsOf(app.deck.theme.id);
    if (!variants.length) return;
    const {variant, baseVariant} = app.deck.theme;
    const wanted = variant === "custom" ? baseVariant : variant;
    applyVariant((variants.find(v => v.id === wanted) ?? variants[0]).id);
  }
</script>

<Modal bind:this={modal} title="Theme colours" class="fit" cancel={null}>
  <div class="slots">
    {#each THEME_SLOTS as slot}
      <div class="theme-toolbar framed">
        <span class="bar-label sq-4">{NAMES[slot] ?? `Accent ${slot.slice(-1)}`}</span>
        <div class="bar-slot sq-1"><ColorPicker value={slot} label="{NAMES[slot] ?? slot} colour" onchange={color => setThemeColor(slot, color)} /></div>
        <span class="joined-control bar-readout sq-3">{app.deck.theme.colors[slot]}</span>
      </div>
    {/each}
  </div>
  {#snippet start()}<button class="theme-control" type="button" use:squares={{min: 2}} disabled={!variantsOf(app.deck.theme.id).length} onclick={reset}>Reset</button>{/snippet}
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={() => modal.close()}>Done</button>{/snippet}
</Modal>

<style>
  .slots { display: flex; flex-direction: column; }
  .slots .bar-readout { text-transform: uppercase; }
</style>
