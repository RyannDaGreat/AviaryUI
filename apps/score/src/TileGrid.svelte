<!--
  TileGrid: command tiles packed into rows of whole squares. Each row is a bar, so tiles share single one-pixel seams and rows
  share their lines. A tile is {id (a registered command), label, icon?, text?, squares?, raw?}. Icon tiles are one square; a
  text tile is `squares` wide (default 3). `raw` keeps the text as typed (mf, F#, 6/8), not upper case; `italic` sets it in italic (dynamics).
-->
<script>
  import {commands} from './commands.js';
  import {stateLabel} from './aviary/javascript/commands.js';

  let {tiles} = $props();
  /** Pure function. Squares a tile spans: icon tiles one, others `squares` (default 3). */
  const spanOf = tile => (tile.icon && !tile.text ? 1 : tile.squares ?? 3);
  let width = $state(0);
  const unit = $state({step: 0});

  /** Query. Rows of tiles that fit the width, packed left to right. */
  const rows = $derived.by(() => {
    if (!width || !unit.step) return [tiles];
    const result = [[]];
    let used = 0;
    for (const tile of tiles) {
      const span = spanOf(tile) * unit.step;
      if (used + span > width - 1 && result.at(-1).length) { result.push([]); used = 0; }
      result.at(-1).push(tile);
      used += span;
    }
    return result;
  });

  /** Command. Measure the unit token and the container width. */
  function measure(node) {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;width:var(--toolbar-step)';
    node.append(probe);
    unit.step = probe.getBoundingClientRect().width;
    probe.remove();
    const observer = new ResizeObserver(() => { width = node.getBoundingClientRect().width; });
    observer.observe(node);
    width = node.getBoundingClientRect().width;
    return {destroy() { observer.disconnect(); }};
  }
</script>

<div class="grid" use:measure>
  {#each rows as row}
    <div class="theme-toolbar">
      {#each row as tile (tile.id)}
        {@const command = commands.get(tile.id)}
        {@const on = stateLabel(command.state?.()) === 'On' || command.state?.() === true}
        <button type="button" class="theme-control tile sq-{spanOf(tile)}" class:icon-button={tile.icon && !tile.text} class:raw={tile.raw} class:tight={tile.tight} class:italic={tile.italic} class:active={on} aria-pressed={command.state ? on : undefined}
          aria-label={tile.label} title={tile.icon && !tile.text ? `${tile.label}${command.keys ? ` (${command.keys.map(k => (k === 'Mod' ? 'Ctrl' : k)).join('+')})` : ''}` : undefined}
          disabled={!commands.available(tile.id)} onclick={() => commands.run(tile.id)}>
          {#if tile.icon}<iconify-icon icon={tile.icon}></iconify-icon>{/if}{#if tile.text}<span class="text">{tile.text}</span>{:else if !tile.icon}<span class="text">{tile.label}</span>{/if}
        </button>
      {/each}
    </div>
  {/each}
</div>

<style>
  .grid { display: flex; flex-direction: column; }
  .tile.raw { text-transform: none; }  /* musical text keeps its case: mf is not MF, Bb is not BB */
  .tile .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tile.tight { padding-inline: var(--zero); }  /* a one-square tile holds up to three letters (ppp, C#): no side padding
  */
  .tile.italic .text { font-style: italic; }  /* dynamics are set in italic in print */
</style>
