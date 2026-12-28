<!--
  PosterArt: one specimen poster, drawn in a fixed 900 x 1200 box (sizes are container units: 1cqw = 1% of the poster width), so a screen
  copy and an exported PNG look the same. Props: entry (family), layout ("swiss" | "classic" | "bold" | "wall"), palette, text (headline or ""), element (bindable root).
-->
<script>
  import {cssStack, ensureBest, cssFamily} from "../lib/fontload.js";
  import {designerLine, styleCount} from "../lib/catalogue.js";
  import {ALPHABET, NUMBERS} from "../lib/specimen.js";
  import {fitFontSize} from "../lib/measure.js";

  let {entry, layout, palette, text, element = $bindable()} = $props();
  let ready = $state(0);  // bumps when the font has loaded, so measured sizes are recomputed
  $effect(() => { const current = entry; Promise.all([ensureBest(current, 400, false), ensureBest(current, 700, false)]).then(() => { if (entry === current) ready++; }); });

  const POSTER_WIDTH_UNITS = 100;  // cqw: the poster's width
  const BOLD_MAX_SIZE = 34, BOLD_PAD = 8;  // cqw: biggest word size, and the poster margin the words must fit inside
  const headline = $derived((text || {swiss: entry.name, classic: entry.name, bold: "Type is voice", wall: entry.name}[layout]).trim());
  const words = $derived(headline.split(/\s+/).filter(Boolean));
  const boldSizes = $derived((void ready, words.map(word => Math.min(BOLD_MAX_SIZE, fitFontSize(word.toUpperCase(), cssFamily(entry), 700, POSTER_WIDTH_UNITS - 2 * BOLD_PAD)))));
  const wallCharacters = Array.from({length: 94}, (_, at) => String.fromCharCode(33 + at));
  const family = $derived(cssStack(entry));
</script>

<div class="poster" bind:this={element} data-palette={palette} data-layout={layout} style:font-family={family}>
  <div class="sheet">
  {#if layout === "swiss"}
    <div class="top"><span class="label ui">Type specimen</span><span class="label ui">{entry.cat}</span></div>
    <h1 class="swiss-title">{headline}</h1>
    <div class="giant" aria-hidden="true">Aa</div>
    <div class="swiss-cols ui"><div><b>Designer</b>{designerLine(entry)}</div><div><b>Styles</b>{styleCount(entry)}</div><div><b>Licence</b>{entry.lic}</div></div>
    <p class="alphabet">{ALPHABET}</p>
  {:else if layout === "classic"}
    <div class="classic">
      <span class="rule"></span><span class="label ui">A specimen of</span>
      <h1 class="classic-title">{headline}</h1>
      <span class="rule"></span>
      <p class="classic-alpha">ABCDEFGHIJKLM<br />NOPQRSTUVWXYZ</p>
      <p class="classic-alpha lower">abcdefghijklm<br />nopqrstuvwxyz</p>
      <p class="classic-nums">{NUMBERS}</p>
      <span class="rule"></span>
      <p class="classic-text">Set in {entry.name}, drawn by {designerLine(entry)}. A good typeface is one you stop noticing: the words arrive and the letters stay out of the way.</p>
    </div>
  {:else if layout === "bold"}
    <div class="bold">
      {#each words as word, at (at)}<span class="bold-word" style:font-size="{boldSizes[at]}cqw">{word.toUpperCase()}</span>{/each}
    </div>
    <p class="bold-foot ui">{entry.name} · {designerLine(entry)}</p>
  {:else}
    <div class="wall" aria-hidden="true">{#each wallCharacters as character, at}<span class:hot={at % 13 === 0}>{character}</span>{/each}</div>
    <div class="wall-foot"><h1>{headline}</h1><span class="ui">{designerLine(entry)}</span></div>
  {/if}
  </div>
</div>

<style>
  .poster {
    /* palette tokens; every size below is in cqw (1% of the poster width) so the poster is the same at any scale */
    --p-bg: #f3eee2; --p-ink: #191816; --p-accent: #c23a24;
    --p-margin: 6cqw; --p-label: 1.5cqw; --p-rule: 0.25cqw;
    width: 900px; height: 1200px; flex: none; container-type: size; background: var(--p-bg); color: var(--p-ink); overflow: hidden; position: relative;
  }
  .sheet { box-sizing: border-box; width: 100cqw; height: 100cqh; padding: var(--p-margin); display: flex; flex-direction: column; }
  .poster[data-palette="night"] { --p-bg: #121316; --p-ink: #f1ede1; --p-accent: #f0b84c; }
  .poster[data-palette="sea"] { --p-bg: #0e4f5c; --p-ink: #eaf6f2; --p-accent: #ffb68a; }
  .poster[data-palette="rose"] { --p-bg: #f1c9cf; --p-ink: #2c1218; --p-accent: #7a1a3a; }
  .ui { font-family: sans-serif; }  /* generic, so an exported PNG draws the same labels */
  .label { font-size: var(--p-label); letter-spacing: 0.2em; text-transform: uppercase; }
  h1 { margin: var(--zero); font-weight: 400; }
  .top { display: flex; justify-content: space-between; border-bottom: var(--p-rule) solid var(--p-ink); padding-bottom: 1.2cqw; }
  .swiss-title { font-size: 9cqw; line-height: 0.95; margin-top: 3cqw; max-width: 80%; }
  .giant { font-size: 64cqw; line-height: 0.82; margin-top: auto; margin-left: -1.5cqw; color: var(--p-accent); }
  .swiss-cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2cqw; font-size: var(--p-label); border-top: var(--p-rule) solid var(--p-ink); padding-top: 1.5cqw; margin-top: 2cqw; }
  .swiss-cols b { display: block; letter-spacing: 0.2em; text-transform: uppercase; opacity: 0.6; font-weight: 400; margin-bottom: 0.4cqw; }
  .alphabet { margin: 2cqw 0 0; font-size: 2.6cqw; line-height: 1.3; word-break: break-all; }
  .classic { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center; }
  .rule { width: 100%; height: var(--p-rule); background: var(--p-ink); }
  .classic-title { font-size: 12cqw; line-height: 1; }
  .classic-alpha { margin: var(--zero); font-size: 7cqw; line-height: 1.15; letter-spacing: 0.04em; }
  .classic-alpha.lower { font-style: italic; color: var(--p-accent); }
  .classic-nums { margin: var(--zero); font-size: 3.6cqw; }
  .classic-text { margin: var(--zero); font-size: 2.2cqw; line-height: 1.5; max-width: 70%; }
  .bold { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 1cqw; }
  .bold-word { line-height: 0.9; white-space: nowrap; font-weight: 700; }
  .bold-word:nth-child(odd) { color: var(--p-accent); }
  .bold-foot { margin: var(--zero); font-size: var(--p-label); letter-spacing: 0.2em; text-transform: uppercase; border-top: var(--p-rule) solid var(--p-ink); padding-top: 1.5cqw; }
  .wall { flex: 1; display: grid; grid-template-columns: repeat(13, 1fr); align-content: space-between; font-size: 5.6cqw; line-height: 1; text-align: center; }
  .wall .hot { color: var(--p-accent); }
  .wall-foot { display: flex; justify-content: space-between; align-items: baseline; border-top: var(--p-rule) solid var(--p-ink); padding-top: 1.5cqw; margin-top: 2cqw; }
  .wall-foot h1 { font-size: 6cqw; }
  .wall-foot span { font-size: var(--p-label); letter-spacing: 0.2em; text-transform: uppercase; }
</style>
