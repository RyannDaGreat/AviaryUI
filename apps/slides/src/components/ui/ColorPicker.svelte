<!--
  ColorPicker — a bar control that opens a colour menu (the shared Dropdown): the theme's colour slots (so the deck
  recolours with its theme), lighter and darker tints of them, a standard palette, "None" when allowed, and a custom
  colour. The trigger shows its icon over a bar of the current colour.
  Props: value (theme slot like "accent1", "accent1/40", or "#rrggbb"; null for none), onchange(value), icon, label
  (accessible name and tooltip), allowNone, squares (trigger width in squares).
-->
<script>
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {app} from "../../lib/state/app.svelte.js";
  import {THEME_SLOTS, resolveColor} from "../../lib/model/themes.js";

  let {value, onchange, icon = "mdi:format-color-fill", label = "Colour", allowNone = false, squares = 1, menuSquares = 8, alignRight = false, up = false} = $props();
  let open = $state(false);
  let custom = $state();

  const STANDARD = ["#000000", "#434343", "#999999", "#ffffff", "#c0392b", "#e67e22", "#f1c40f", "#27ae60", "#2980b9", "#8e44ad",
    "#7f1d1d", "#9a3412", "#a16207", "#166534", "#1e3a8a", "#581c87", "#fda4af", "#fed7aa", "#bbf7d0", "#bfdbfe"];
  const theme = $derived(app.deck.theme);
  const shown = $derived(resolveColor(value, theme));

  /** Command. Pick a colour and close the menu. */
  function pick(color) {
    onchange(color);
    open = false;
  }
</script>

<Dropdown items={[]} bind:open action {menuSquares} {alignRight} {up} ariaLabel={label} title={label} triggerClass="color-trigger">
  {#snippet trigger()}
    <span class="face" style:width="calc({squares} * var(--toolbar-step) - var(--line-width))">
      <iconify-icon {icon}></iconify-icon>
      <span class="bar" class:none={!value} style:background={shown ?? "transparent"}></span>
    </span>
  {/snippet}
  {#snippet header()}
    <div class="picker">
      <div class="caption">Theme</div>
      <div class="grid">
        {#each THEME_SLOTS as slot}
          <button type="button" class="swatch" class:on={value === slot} title={slot} aria-label={slot} style:background={theme.colors[slot]} onclick={() => pick(slot)}></button>
        {/each}
        {#each [70, 40] as tint}
          {#each THEME_SLOTS as slot}
            <button type="button" class="swatch" class:on={value === `${slot}/${tint}`} title="{slot} {tint}%" aria-label="{slot} {tint}%" style:background={resolveColor(`${slot}/${tint}`, theme)} onclick={() => pick(`${slot}/${tint}`)}></button>
          {/each}
        {/each}
      </div>
      <div class="caption">Standard</div>
      <div class="grid">
        {#each STANDARD as color}
          <button type="button" class="swatch" class:on={value === color} title={color} aria-label={color} style:background={color} onclick={() => pick(color)}></button>
        {/each}
      </div>
      <div class="actions">
        {#if allowNone}<button type="button" class="theme-control action" onclick={() => pick(null)}><iconify-icon icon="mdi:cancel"></iconify-icon>None</button>{/if}
        <button type="button" class="theme-control action" onclick={() => custom.click()}><iconify-icon icon="mdi:eyedropper-variant"></iconify-icon>Custom</button>
        <input bind:this={custom} class="hidden-input" type="color" tabindex="-1" aria-label="Custom colour" value={shown?.startsWith("#") ? shown.slice(0, 7) : "#000000"} onchange={event => pick(event.currentTarget.value)} />
      </div>
    </div>
  {/snippet}
</Dropdown>

<style>
  .face { position: relative; display: grid; place-items: center; height: var(--full); margin: var(--zero) calc(-1 * var(--space-medium)); }
  .bar { position: absolute; left: 25%; right: 25%; bottom: calc(var(--toolbar-height) / 6); height: calc(var(--toolbar-height) / 10); box-shadow: 0 0 0 var(--line-width) var(--line); }
  .bar.none { background: linear-gradient(to top right, transparent 45%, var(--color-error) 45% 55%, transparent 55%) !important; }
  .picker { display: flex; flex-direction: column; gap: var(--space-small); }
  .caption { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .grid { display: grid; grid-template-columns: repeat(10, 1fr); gap: var(--line-width); }
  .swatch { aspect-ratio: 1; border: var(--line-width) solid var(--line); padding: var(--zero); cursor: pointer; min-height: var(--zero); }
  .swatch:hover, .swatch.on { outline: var(--line-width) solid var(--text); outline-offset: var(--line-width); z-index: 1; }
  .actions { display: flex; }
  .actions .action { flex: 1; justify-content: center; height: calc(var(--toolbar-height) * 3 / 4); border: var(--line-width) solid var(--line); }
  .actions .action + .action { margin-left: calc(-1 * var(--line-width)); }
  .hidden-input { position: absolute; width: var(--zero); height: var(--zero); opacity: 0; pointer-events: none; }
</style>
