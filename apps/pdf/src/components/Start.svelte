<!--
  Start: the home view when no document is open. A bento grid edge to edge: one tile to open a file (or drop files on the
  window), then one tile per demo document with its first page. Shared one-pixel lines, no gaps.
-->
<script>
  import {SvelteMap} from "svelte/reactivity";
  import {app, openDemo, openDialog, attempt} from "../lib/app.svelte.js";
  import {closePdf, loadPdf} from "../lib/pdfjs.js";
  import {thumbnailUrl} from "../lib/render.js";

  const PREVIEW_PX = 520;  // longer side of a demo's first-page preview, in device px: sharp in a tile on a 2x screen
  const previews = new SvelteMap();  // demo id → object URL of its first page

  $effect(() => {
    for (const demo of app.demos) {
      if (previews.has(demo.id)) continue;
      previews.set(demo.id, "");
      (async () => {
        const response = await fetch(new URL(`demos/${demo.file}`, document.baseURI));
        if (!response.ok) throw new Error(`${demo.file} did not load (${response.status})`);
        const pdf = await loadPdf(new Uint8Array(await response.arrayBuffer()));
        const url = await thumbnailUrl(await pdf.getPage(1), 0, PREVIEW_PX);
        await closePdf(pdf);
        previews.set(demo.id, url);
      })().catch(error => console.error("Penguin PDF: a demo preview failed:", error));
    }
  });
</script>

<div class="start" data-scroll>
  <button class="tile open" type="button" onclick={openDialog}>
    <span class="art"><iconify-icon icon="mdi:folder-open-outline"></iconify-icon></span>
    <span class="title">Open a PDF</span>
    <span class="text">Pick files, or drop them anywhere on this window. Pictures become pages. Nothing leaves your computer.</span>
  </button>
  {#each app.demos as demo (demo.id)}
    <button class="tile" type="button" aria-label={`Open demo: ${demo.title}`} onclick={() => attempt(`Opening ${demo.title}`, () => openDemo(demo.id))}>
      <span class="art">{#if previews.get(demo.id)}<img src={previews.get(demo.id)} alt="" />{/if}</span>
      <span class="title">{demo.title}</span>
      <span class="text">{demo.description}</span>
      <span class="meta">{demo.pages} pages</span>
    </button>
  {/each}
</div>

<style>
  .start { position: absolute; inset: var(--zero); overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--start-tile), 1fr)); grid-auto-rows: min-content; gap: var(--line-width); background: var(--line); align-content: start; }
  .tile { all: unset; box-sizing: border-box; display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-large); background: var(--panel); cursor: pointer; position: relative; min-height: var(--start-tile); }
  .tile:hover, .tile:focus { box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--strong-line); z-index: var(--sticky-layer); }
  .art { flex: none; display: grid; place-items: center; height: var(--start-art); background: var(--desk); overflow: hidden; }
  .art img { max-height: 100%; max-width: 100%; box-shadow: var(--page-shadow); background: var(--paper); }
  .open .art iconify-icon { width: var(--start-icon); height: var(--start-icon); font-size: var(--start-icon); color: var(--accent); transform: none; }
  .title { font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-size: var(--font-size-normal); color: var(--text); }
  .text { color: var(--muted); font-size: var(--font-size-normal); line-height: 1.4; }
  .meta { margin-top: auto; color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
</style>
