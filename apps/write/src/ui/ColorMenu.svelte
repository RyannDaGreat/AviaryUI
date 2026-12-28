<!--
  ColorMenu — a one-square colour button: opens a palette (theme tints and standard colours), an Automatic / None row
  and a custom colour picker. The icon carries a bar of the current colour.
-->
<script>
  import Menu from "../aviary/svelte/Menu.svelte";

  let {label, icon, value = null, noneLabel = "Automatic", palette = "text", onpick} = $props();

  // Columns: neutral, then nine hues; rows: the base colour, then lighter and darker tints (a printed palette).
  const TEXT_COLOURS = [
    ["#000000", "#1f3b63", "#2f5fb8", "#0f7c8c", "#1f7a3c", "#7a8b14", "#b8860b", "#c25a12", "#b3261e", "#7b2d8e"],
    ["#595959", "#3d5f8f", "#5b82cf", "#3aa3b2", "#4d9a63", "#a1b03b", "#d4a52c", "#e07d3c", "#d4534b", "#9d54b0"],
    ["#a6a6a6", "#8aa4c8", "#9db6e6", "#86cbd5", "#93c7a2", "#c9d47f", "#ead27d", "#f0b07f", "#ea9893", "#c895d4"],
    ["#ffffff", "#132640", "#1d3d78", "#0a525c", "#134d26", "#4d580c", "#785706", "#7f3a0b", "#761812", "#4f1c5b"],
  ];
  const HIGHLIGHTS = [
    ["#fff176", "#c5e1a5", "#80deea", "#f8bbd0", "#ffcc80", "#b39ddb", "#ef9a9a", "#a5d6a7", "#90caf9", "#e0e0e0"],
    ["#ffee58", "#9ccc65", "#4dd0e1", "#f48fb1", "#ffb74d", "#9575cd", "#e57373", "#81c784", "#64b5f6", "#bdbdbd"],
  ];
  const rows = $derived(palette === "highlight" ? HIGHLIGHTS : TEXT_COLOURS);
</script>

<Menu {label} squares={6}>
  {#snippet trigger()}
    <span class="swatch-icon"><iconify-icon {icon}></iconify-icon><span class="bar" style:background={value ?? (palette === "highlight" ? "transparent" : "currentColor")}></span></span>
  {/snippet}
  {#snippet content(close)}
    <button type="button" class="menu-row" onclick={() => { onpick(null); close(); }}><iconify-icon icon={palette === "highlight" ? "mdi:water-off-outline" : "mdi:format-color-text"}></iconify-icon>{noneLabel}</button>
    <div class="grid" role="group" aria-label="{label} palette">
      {#each rows as row}
        {#each row as colour}
          <button type="button" class="swatch" class:current={value?.toLowerCase() === colour} style:background={colour} aria-label={colour} title={colour}
            onclick={() => { onpick(colour); close(); }}></button>
        {/each}
      {/each}
    </div>
    <label class="menu-row custom"><iconify-icon icon="mdi:palette-outline"></iconify-icon>Custom colour<input type="color" value={value ?? "#000000"} onchange={event => { onpick(event.currentTarget.value); close(); }} /></label>
  {/snippet}
</Menu>

<style>
  .swatch-icon { position: relative; display: grid; place-items: center; }
  .bar { position: absolute; left: 50%; bottom: calc(-1 * var(--space-small)); width: var(--icon-size); height: calc(var(--line-width) * 3); transform: translateX(-50%); border: var(--line-width) solid var(--line); }
  .menu-row { display: flex; align-items: center; gap: var(--space-small); height: var(--menu-row-height); padding: var(--zero) var(--text-inset); border: 0; background: none; color: var(--text);
    font: inherit; text-align: left; cursor: pointer; }
  .menu-row:hover { background: var(--hover); }
  .menu-row iconify-icon { transform: none; color: var(--muted); }
  .grid { display: grid; grid-template-columns: repeat(10, var(--swatch-size)); gap: var(--zero); justify-content: center; padding: calc(var(--menu-row-height) / 2) var(--zero);  /* half a row above and below: the menu stays whole rows */
    box-shadow: inset var(--zero) var(--line-width) var(--line), inset var(--zero) calc(-1 * var(--line-width)) var(--line); }
  .swatch { width: var(--swatch-size); height: var(--swatch-size); padding: var(--zero); border: var(--line-width) solid color-mix(in srgb, var(--text) 18%, transparent); margin: calc(-0.5 * var(--line-width)); cursor: pointer; }
  .swatch:hover, .swatch.current { position: relative; z-index: 1; border-color: var(--text); box-shadow: 0 0 0 var(--line-width) var(--panel); }
  .custom { position: relative; }
  .custom input { position: absolute; inset: var(--zero); opacity: 0; cursor: pointer; }
</style>
