<!--
  OutlinePanel — a pane that slides in over the left of the desk: the document's headings (click to go there) or its
  pages. The page moves over to make room, so nothing is covered. Closed, it is not in the page at all.
-->
<script>
  import {slide} from "../lib/motion.js";
  import {ed, ui, layout, getEditor, getPageView} from "../lib/state.svelte.js";
  import {collectHeadings} from "../lib/editor/nodes.js";
  import {squares} from "../aviary/bar/squares.js";

  const PAGE_PREVIEW_CHARS = 60;  // enough of a page's first words to recognise it in a one-line row

  const headings = $derived.by(() => {
    void ed.tick;
    const editor = getEditor();
    if (!editor || !ui.outline) return [];
    const pages = new Map(layout.current.headings.map(entry => [entry.pos, entry.page + 1]));
    return collectHeadings(editor.state.doc).map(heading => ({...heading, page: pages.get(heading.pos) ?? null}));
  });
  /** Pure function. The index of the last heading at or before the caret, or -1. */
  const currentIndex = $derived.by(() => {
    void ed.tick;
    const head = getEditor()?.state.selection.head ?? 0;
    return headings.findLastIndex(heading => heading.pos <= head);
  });
  const pageRows = $derived.by(() => {
    void ed.tick;
    const editor = getEditor();
    if (!editor || !ui.outline || ui.outlineTab !== "pages") return [];
    return layout.current.pages.map((_, index) => ({page: index + 1, headings: headings.filter(heading => heading.page === index + 1)}));
  });

  /** Command. Puts the caret in a heading and scrolls it to the top of the desk. */
  function go(heading) {
    const editor = getEditor();
    editor.chain().focus().setTextSelection(heading.pos + 1).run();
    getPageView().reveal(heading.pos);
  }
  const title = $derived((void ed.tick, getEditor()?.state.doc.attrs.title ?? ""));
</script>

{#if ui.outline}
<aside class="panel open" transition:slide={{side: -1}} aria-label="Outline">
  <div class="theme-toolbar framed" aria-label="Outline bar">
    <button class="theme-control theme-tab" type="button" class:active={ui.outlineTab === "headings"} aria-pressed={ui.outlineTab === "headings"} use:squares={{min: 3}} onclick={() => ui.outlineTab = "headings"}>Headings</button>
    <button class="theme-control theme-tab" type="button" class:active={ui.outlineTab === "pages"} aria-pressed={ui.outlineTab === "pages"} use:squares={{min: 2}} onclick={() => ui.outlineTab = "pages"}>Pages</button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Close outline" onclick={() => ui.outline = false}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
  </div>
  <div class="list app-scroll">
    {#if ui.outlineTab === "headings"}
      {#each headings as heading, index (heading.pos)}
        <button class="row" class:current={index === currentIndex} type="button" style:--level={heading.level - 1} onclick={() => go(heading)}>
          <span class="text">{heading.text || "Untitled heading"}</span>
          <span class="page">{heading.page ?? ""}</span>
        </button>
      {:else}
        <p class="empty">No headings yet. Choose Heading 1, 2 or 3 in the style list and they appear here.</p>
      {/each}
    {:else}
      {#each pageRows as row (row.page)}
        <button class="row page-row" class:current={row.page === ui.currentPage} type="button" onclick={() => getPageView().revealPage(row.page - 1)}>
          <span class="page-number">{row.page}</span>
          <span class="text">{row.headings[0]?.text ?? (row.page === 1 ? title : "")}</span>
        </button>
      {/each}
    {/if}
  </div>
</aside>
{/if}

<style>
  .list { flex: 1; min-height: var(--zero); overflow-y: auto; }
  .row { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: var(--nav-row-height); padding: var(--zero) var(--text-inset) var(--zero) calc(var(--text-inset) + var(--level, 0) * var(--space-large));
    border: 0; border-bottom: var(--line-width) solid var(--line); background: none; color: var(--text); text-align: left; cursor: pointer; }
  .row:hover { background: var(--hover); }
  .row.current { background: var(--selection); }
  .text { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .page { color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-code); }
  .page-number { flex: none; width: calc(var(--toolbar-height) / 2); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
  .empty { margin: var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
</style>
