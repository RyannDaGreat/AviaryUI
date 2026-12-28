<!--
  Symbols: text with mana tokens. `{F}` is a faction symbol, `{2}` a numbered generic symbol, `{TAP}` the tap symbol, `{X}` the X symbol.
  Usage: <Symbols text="Pay {1}{F}: draw a card." />
-->
<script>
  import {symbolSvg} from '../art/index.js';
  import {parseSymbols} from './symbols.js';

  let {text = ''} = $props();
  const parts = $derived(parseSymbols(text));
</script>

{#each parts as part}{#if part.symbol}<span class="sym" class:generic={part.generic} class:tap={part.tap} role="img" aria-label={part.label}>{#if part.code}{@html symbolSvg(part.code, '100%')}{:else if part.tap}<iconify-icon icon="mdi:rotate-right"></iconify-icon>{:else}{part.text}{/if}</span>{:else}{part.text}{/if}{/each}

<style>
  .sym { display: inline-flex; align-items: center; justify-content: center; width: var(--symbol-size); height: var(--symbol-size); vertical-align: var(--symbol-lift); margin: var(--zero) var(--symbol-gap); font-size: inherit; line-height: 1; }
  .sym :global(svg) { width: var(--full); height: var(--full); display: block; }
  .generic, .tap { border-radius: var(--full); background: var(--strong-line); color: var(--background); font-weight: var(--weight-strong); font-size: var(--symbol-digit-scale); }
  .tap { background: var(--muted); }
  .tap :global(iconify-icon) { width: var(--full); height: var(--full); font-size: inherit; transform: none; }
</style>
