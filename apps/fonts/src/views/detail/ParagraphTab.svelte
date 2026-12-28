<!--
  ParagraphTab: a paragraph specimen in a headline, two text sizes, and an inverted block. Props: entry.
-->
<script>
  import BarSlider from "../../controls/BarSlider.svelte";
  import {PREVIEW_SIZE, PREVIEW_WEIGHT, PREVIEW_LEADING} from "../../state.svelte.js";
  import {cssStack, effectiveWeight, ensureBest} from "../../lib/fontload.js";
  import {HEADLINE} from "../../lib/specimen.js";

  let {entry} = $props();
  const BODY = [
    "Every letter in a typeface is drawn so that it sits well beside all the others. The designer decides how wide each one is, how much white space it carries on either side, and which pairs of letters need to be nudged closer together.",
    "Small sizes ask for open shapes and generous spacing. Large sizes can afford fine detail and tight fitting. A family that works in both has usually been drawn twice, once for each end of the scale.",
  ];
  let size = $state(18), weight = $state(400), leading = $state(1.5);
  $effect(() => { ensureBest(entry, weight, false); });
  const family = $derived(cssStack(entry));
  const cssWeight = $derived(effectiveWeight(entry, weight, false));
</script>

<div class="paragraph">
  <div class="theme-toolbar framed" aria-label="Paragraph bar">
    <BarSlider class="slider" label="Size" bind:value={size} {...PREVIEW_SIZE} />
    <BarSlider class="slider" label="Weight" bind:value={weight} {...PREVIEW_WEIGHT} />
    <BarSlider class="slider" label="Leading" bind:value={leading} {...PREVIEW_LEADING} format={number => number.toFixed(2)} />
  </div>
  <div class="sheet" style:font-family={family} style:font-weight={cssWeight}>
    <article class="light"><h2>{HEADLINE}</h2>
      <div class="columns" style:font-size="{size}px" style:line-height={leading}>{#each BODY as text}<p>{text}</p>{/each}</div></article>
    <article class="dark"><h3>{entry.name}</h3>
      <div class="columns" style:font-size="{size}px" style:line-height={leading}>{#each BODY as text}<p>{text}</p>{/each}</div></article>
  </div>
</div>

<style>
  .paragraph { display: flex; flex-direction: column; height: var(--full); }
  .paragraph :global(.slider) { flex: 1 1 calc(4 * var(--toolbar-step)); }
  .sheet { flex: 1; overflow: auto; display: grid; grid-template-columns: 1fr 1fr; }
  article { padding: var(--space-large) var(--space-large) calc(2 * var(--space-large)); min-width: var(--zero); }
  .light { background: var(--panel); color: var(--text); border-right: var(--line-width) solid var(--line); }
  .dark { background: var(--text); color: var(--panel); }
  h2, h3 { margin: var(--zero) var(--zero) var(--space-medium); font-weight: inherit; line-height: 1.05; }
  h2 { font-size: calc(var(--toolbar-height) * 1.5); }
  h3 { font-size: calc(var(--toolbar-height) * 1.5); }
  p { margin: var(--zero) var(--zero) var(--space-medium); }
</style>
