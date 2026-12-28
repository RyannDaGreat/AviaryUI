<!--
  PrintView — every slide that is not hidden as one print page (the slide size, e.g. 13.333 x 7.5 in; no margins). Waits for fonts and
  images, opens the print dialog, and returns to the editor when printing ends.
-->
<script>
  import {onMount, tick} from "svelte";
  import SlideView from "../lib/render/SlideView.svelte";
  import {app} from "../lib/state/app.svelte.js";

  const slides = $derived(app.deck.slides.filter(slide => !slide.hidden));
  const UNITS_PER_INCH = 96;  // slide units are CSS pixels (README: 96 per inch)
  // (agent-usertest) the page follows the slide size (it was always 16:9, so a 4:3 deck printed on a too-wide page)
  const pageRule = $derived(`<style>@page { size: ${app.deck.size.w / UNITS_PER_INCH}in ${app.deck.size.h / UNITS_PER_INCH}in; margin: 0; }</style>`);
  let host;

  onMount(() => {
    const done = () => { app.view = app.printReturn ?? "normal"; };
    addEventListener("afterprint", done, {once: true});
    (async () => {
      await tick();
      await document.fonts.ready;
      await Promise.all([...host.querySelectorAll("img")].map(img => img.decode()));
      print();
    })();
    return () => removeEventListener("afterprint", done);
  });
</script>

<svelte:head>
  {@html pageRule}
</svelte:head>

<div class="print-pages" bind:this={host}>
  {#each slides as slide (slide.id)}
    <div class="page"><SlideView deck={app.deck} {slide} width={app.deck.size.w} mode="print" /></div>
  {/each}
</div>

<style>
  .print-pages { position: fixed; inset: var(--zero); overflow: auto; background: var(--canvas); z-index: var(--overlay-z-index); }
  /* (agent-usertest) exact colours: browsers drop backgrounds when printing (dark slides came out white with light text);
     no break after the last page (it added an empty page to every PDF) */
  .print-pages { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .page { break-after: page; width: fit-content; margin: var(--zero) auto; }
  .page:last-child { break-after: auto; }
  @media print {
    .print-pages { position: static; overflow: visible; background: none; }
    .page { margin: var(--zero); }
    :global(html), :global(body) { height: auto; overflow: visible; background: none; }
    :global(body > :not(#app)) { display: none; }  /* (agent-usertest) the kit's hidden unit probe under the last page added an empty page */
  }
</style>
