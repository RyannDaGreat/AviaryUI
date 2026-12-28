<!--
  ApiHelp: the code editor's API help pane. A filter field, the FLOE-8 API by group (signature, help, highlighted
  example), then the machine's numbers, palette and buttons. Clicking an entry inserts its name at the cursor (Shift: its
  example); the entry of the name at the cursor is highlighted and scrolled into view.
-->
<script>
  import {tick} from "svelte";
  import {groupedApi, signature} from "../../machine/api.js";
  import {SCREEN_W, SCREEN_H, FPS, COLOURS, TILE, TILE_COUNT, MAP_W, MAP_H, CHANNELS, SFX_COUNT, PATTERN_COUNT, SONG_COUNT, STORE_SLOTS, BUTTONS, PALETTE, paletteHex} from "../../machine/spec.js";
  import {KEYMAP} from "../../runner.svelte.js";
  import {highlightLua} from "./docs.js";

  let {active = "", oninsert} = $props();  // active: the API name at the editor's cursor; oninsert(text): put text at the cursor
  let filter = $state("");
  let list;

  const GROUPS = [...groupedApi()];
  const HEX = paletteHex();
  const MACHINE = [
    ["Screen", `${SCREEN_W} × ${SCREEN_H}, ${FPS} fps`],
    ["Colours", `${COLOURS}, 0 is transparent in spr and map`],
    ["Sprites", `${TILE_COUNT} tiles of ${TILE} × ${TILE}, 8 flags each`],
    ["Map", `${MAP_W} × ${MAP_H} cells`],
    ["Sound", `${CHANNELS} channels, ${SFX_COUNT} SFX, ${PATTERN_COUNT} patterns, ${SONG_COUNT} songs`],
    ["Storage", `${STORE_SLOTS} numbers (store, recall)`],
  ];
  /** Pure function. Key names for display. @example keyLabel("arrowleft") // "←" */
  const keyLabel = key => ({arrowleft: "←", arrowright: "→", arrowup: "↑", arrowdown: "↓"})[key] ?? key.toUpperCase();

  /**
   * Pure function. The API groups with only the entries matching a filter (name, help or group, any case).
   *
   * @param {[string, object[]][]} groups
   * @param {string} text
   * @returns {[string, object[]][]}
   *
   * @example filterGroups([["Sound", [{name: "sfx", help: "Plays"}]]], "pla")[0][1].length // 1
   */
  function filterGroups(groups, text) {
    const needle = text.trim().toLowerCase();
    if (!needle) return groups;
    return groups.map(([group, entries]) => [group, group.toLowerCase().includes(needle) ? entries : entries.filter(entry => (entry.name + " " + entry.help).toLowerCase().includes(needle))])
      .filter(([, entries]) => entries.length);
  }
  const shown = $derived(filterGroups(GROUPS, filter));

  $effect(() => {  // keep the cursor's entry in view
    if (!active || !list) return;
    tick().then(() => list.querySelector(`[data-name="${active}"]`)?.scrollIntoView({block: "nearest"}));
  });
</script>

<section class="help" aria-label="API help">
  <div class="theme-toolbar" aria-label="API help bar">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input placeholder="Filter API" aria-label="Filter API" bind:value={filter}
      onkeydown={event => { if (event.key === "Escape") filter = ""; }} /></label>
    <button class="icon-button theme-control" type="button" aria-label="Clear filter (Esc)" disabled={!filter} onclick={() => { filter = ""; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="list" bind:this={list}>
    <p class="hint">Click inserts the name, Shift+click the example.</p>
    {#each shown as [group, entries] (group)}
      <h3 class="group">{group}</h3>
      {#each entries as entry (entry.name)}
        <button class={["entry", {active: entry.name === active}]} type="button" data-name={entry.name} onclick={event => oninsert(event.shiftKey ? entry.example : entry.name)}>
          <span class="sig">{signature(entry)}</span>
          <span class="text">{entry.help}</span>
          {#if entry.example}<code class="example">{#each highlightLua(entry.example) as line, index}{#if index}{"\n"}{/if}{#each line as piece}{#if piece.cls}<span class={piece.cls}>{piece.text}</span>{:else}{piece.text}{/if}{/each}{/each}</code>{/if}
        </button>
      {/each}
    {:else}
      <p class="hint">No API name or help matches “{filter}”.</p>
    {/each}
    {#if !filter.trim()}
      <h3 class="group">Machine</h3>
      <dl class="facts">{#each MACHINE as [term, value]}<dt>{term}</dt><dd>{value}</dd>{/each}</dl>
      <h3 class="group">Palette</h3>
      <ol class="palette">
        {#each PALETTE as colour, index}<li><span class="swatch" style:background={HEX[index]}></span><span class="index">{index}</span><span class="name">{colour.name}</span></li>{/each}
      </ol>
      <h3 class="group">Buttons</h3>
      <table class="keys">
        <thead><tr><th>b</th><th>Button</th><th>Player 1</th><th>Player 2</th></tr></thead>
        <tbody>{#each BUTTONS as button, index}<tr><td>{index}</td><td>{button}</td><td>{KEYMAP[0][index].map(keyLabel).join(" ")}</td><td>{KEYMAP[1][index].map(keyLabel).join(" ")}</td></tr>{/each}</tbody>
      </table>
    {/if}
  </div>
</section>

<style>
  .help { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); }
  .bar-field iconify-icon { margin-left: var(--text-inset); color: var(--muted); }
  .list { flex: 1; min-height: var(--zero); overflow: auto; }
  .hint { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
  .group { position: sticky; top: var(--zero); z-index: var(--sticky-layer); margin: var(--zero); padding: var(--zero) var(--text-inset); height: var(--row-height); display: flex; align-items: center;
    background: var(--panel); border-bottom: var(--line-width) solid var(--line); color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); font-weight: normal; letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  .entry { display: flex; flex-direction: column; gap: var(--space-small); width: var(--full); padding: var(--space-small) var(--text-inset); border: var(--zero); border-bottom: var(--line-width) solid var(--line);
    background: none; color: var(--text); text-align: left; cursor: pointer; letter-spacing: normal; }
  .entry:hover { background: var(--hover); }
  .entry.active { background: var(--selection); }
  .sig { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--code-api); }
  .text { font-size: var(--font-size-normal); }
  .example { display: block; white-space: pre; overflow-x: auto; font-family: var(--font-code); font-size: var(--font-size-small); color: var(--text); }
  .sig, .example { font-variant-ligatures: none; }  /* "==" stays two characters, as in the editor */
  .facts { display: grid; grid-template-columns: auto 1fr; gap: var(--space-small) var(--space-medium); margin: var(--zero); padding: var(--space-small) var(--text-inset); font-size: var(--font-size-normal); }
  .facts dt { color: var(--muted); }
  .facts dd { margin: var(--zero); }
  .palette { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--help-swatch-cell), 1fr)); gap: var(--zero); margin: var(--zero); padding: var(--zero); list-style: none; }
  .palette li { display: flex; align-items: center; gap: var(--space-small); height: var(--row-height); padding: var(--zero) var(--text-inset); font-size: var(--font-size-small); }
  .swatch { flex: none; width: var(--help-swatch); height: var(--help-swatch); outline: var(--line-width) solid var(--line); }
  .index { width: var(--help-index-width); font-family: var(--font-code); color: var(--muted); text-align: right; }
  .keys { width: var(--full); border-collapse: collapse; font-size: var(--font-size-small); }
  .keys th { color: var(--muted); font-family: var(--font-label); font-weight: normal; text-transform: uppercase; letter-spacing: var(--letter-spacing); text-align: left; }
  .keys :is(th, td) { height: var(--row-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); }
  .keys td:not(:nth-child(2)) { font-family: var(--font-code); letter-spacing: normal; }
  :global(:root) {
    --help-swatch: calc(var(--row-height) / 2);  /* a colour chip half a list row tall */
    --help-swatch-cell: calc(3 * var(--toolbar-height));  /* a palette cell fits chip, index and the longest name ("lavender") */
    --help-index-width: 2ch;  /* "15" */
  }
</style>
