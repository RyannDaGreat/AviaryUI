<!--
  StartScreen — a gallery of documents over the desk: a blank page, the document kept in this browser, and the demos.
  Each card shows the real first page of its document (the same typography as the editor), scaled down. Choosing one
  opens it and the screen goes away; the bar above stays usable.
-->
<script>
  import {fadeIn} from "../lib/motion.js";
  import {DOMSerializer} from "@tiptap/pm/model";
  import {DEMOS} from "../lib/demos/index.js";
  import {blankDocument} from "../lib/doc/documents.js";
  import {styleSetVars, styleSet} from "../lib/doc/styles.js";
  import {ed, ui, getEditor} from "../lib/state.svelte.js";
  import {newDocument, openDemo, openFile, readAutosave, showDocument} from "../lib/files/actions.js";
  import {squares} from "../aviary/bar/squares.js";

  const PREVIEW_BLOCKS = 7;        // first blocks of a document drawn on its card: more than a scaled page shows
  const PREVIEW_CHARS = 900;       // ...or until this much text, so a long first block still leaves room for the next

  const kept = $derived(ui.start ? readAutosave() : null);

  /** Query. The first blocks of a document as HTML, drawn with the editor's own schema so its typography matches. */
  function preview(json) {
    const schema = getEditor().schema;
    const doc = schema.nodeFromJSON(json);
    const serializer = DOMSerializer.fromSchema(schema);
    const holder = document.createElement("div");
    let chars = 0;
    for (let index = 0; index < Math.min(doc.childCount, PREVIEW_BLOCKS) && chars < PREVIEW_CHARS; index++) {
      holder.append(serializer.serializeNode(doc.child(index)));
      chars += doc.child(index).textContent.length;
    }
    return {html: holder.innerHTML, vars: styleSetVars(styleSet(doc.attrs.styleSet)), landscape: doc.attrs.page.orientation === "landscape"};
  }

  const cards = $derived.by(() => {
    if (!ui.start || !ed.ready) return [];
    const list = [{id: "blank", title: "Blank page", blurb: "Start writing.", ...preview(blankDocument()), run: newDocument}];
    if (kept) list.push({id: "kept", title: kept.doc.attrs.title, blurb: "Kept in this browser", ...preview(kept.doc), run: () => showDocument(kept.doc, kept.fileName)});
    for (const demo of DEMOS) list.push({id: demo.id, title: demo.title, blurb: demo.blurb, ...preview(demo.build()), run: () => openDemo(demo.id)});
    return list;
  });
</script>

{#if ui.start}
<section class="start open" transition:fadeIn aria-label="Start screen">
  <div class="theme-toolbar framed" aria-label="Start bar">
    <span class="bar-label joined-control sq-3">Start</span>
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={newDocument}><iconify-icon icon="mdi:file-plus-outline"></iconify-icon>New</button>
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={openFile}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon>Open file</button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Close start screen" onclick={() => { ui.start = false; getEditor()?.commands.focus(); }}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="gallery app-scroll">
    <div class="grid">
      {#each cards as card (card.id)}
        <button class="card" type="button" data-card={card.id} onclick={card.run}>
          <span class="thumb" class:landscape={card.landscape}>
            <span class="paper pw-doc" style={card.vars}><span class="content">{@html card.html}</span></span>
          </span>
          <span class="name">{card.title}</span>
          <span class="blurb">{card.blurb}</span>
        </button>
      {/each}
    </div>
  </div>
</section>
{/if}

<style>
  .start { position: absolute; inset: var(--zero); z-index: var(--pane-layer); display: flex; flex-direction: column; background: var(--desk); }
  .gallery { flex: 1; min-height: var(--zero); overflow-y: auto; padding: var(--space-large); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, calc(8.5in * var(--thumb-scale))); gap: var(--space-large); justify-content: center; margin: var(--zero) auto; }
  .card { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--zero); border: 0; background: none; color: var(--text); text-align: left; cursor: pointer; }
  .thumb { position: relative; display: block; width: calc(8.5in * var(--thumb-scale)); height: calc(11in * var(--thumb-scale)); overflow: hidden; background: var(--paper); border: var(--line-width) solid var(--line); box-shadow: var(--page-shadow); }
  .card:hover .thumb, .card:focus-visible .thumb { border-color: var(--accent); }
  .paper { display: block; position: absolute; left: var(--zero); top: var(--zero); width: 8.5in; height: 11in; padding: 1in; transform: scale(var(--thumb-scale)); transform-origin: 0 0; background: var(--paper); }
  .thumb.landscape .paper { width: 11in; height: 8.5in; }
  .content { display: flex; flex-direction: column; }
  .name { font-weight: 700; }
  .blurb { color: var(--muted); font-size: var(--font-size-small); }
</style>
