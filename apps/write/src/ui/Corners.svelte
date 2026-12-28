<!--
  Corners — two small square-unit clusters docked to the bottom corners of the desk, in place of a status bar:
  where you are in the document (page, words) at the left, the zoom at the right. A message (saved, exported, an
  error) shows between them for a few seconds. Fixed widths: nothing moves as the numbers change.
-->
<script>
  import Menu from "../aviary/svelte/Menu.svelte";
  import {commands, tip} from "../lib/commands.js";
  import {menuItems} from "../lib/menus.js";
  import {ed, ui, layout, getEditor, openDialog} from "../lib/state.svelte.js";
  import {countText} from "../lib/editor/query.js";

  let {context} = $props();

  const pageCount = $derived(ui.view === "draft" ? 1 : layout.current.pages.length);
  const counts = $derived.by(() => {
    void ed.tick;
    const editor = getEditor();
 if (!editor) return {words: 0, ranged: false};
    const {doc, selection} = editor.state;
    const ranged = !selection.empty && !selection.node;  // a selected picture or break is not a range of text: show the whole document's count
    return {...countText(ranged ? doc.textBetween(selection.from, selection.to, " ", " ") : doc.textBetween(0, doc.content.size, " ", " ")), ranged};
  });
  const wordsLabel = $derived(`${counts.words.toLocaleString()} ${counts.ranged ? "selected" : counts.words === 1 ? "word" : "words"}`);
  const zoomLabel = $derived(`${Math.round(ui.zoom * 100)}%`);
  const ZOOM_MENU = ["view.zoomIn", "view.zoomOut", "-", "view.zoom100", "view.zoomWidth", "view.zoomPage"];
</script>

{#if !ui.start}  <!-- the start gallery fills the desk: the page counts and zoom have nothing to describe yet -->
<div class="corner left recede" class:docked={ui.outline}>
  <div class="theme-toolbar framed" aria-label="Document position">
    <span class="joined-control bar-readout sq-3" role="status" aria-label="Page">{ui.view === "draft" ? "Draft" : `Page ${ui.currentPage} / ${pageCount}`}</span>
    <button class="theme-control bar-readout sq-4 words" type="button" aria-label="Word count" title={tip("review.stats")} onclick={() => commands.run("review.stats", context)}>{wordsLabel}</button>
  </div>
</div>
{/if}
{#if ui.notice}
  <div class="corner center" role="status"><div class="theme-toolbar framed"><span class="bar-text notice" class:error={ui.noticeKind === "error"}>{ui.notice}</span></div></div>
{/if}
{#if !ui.start}
<div class="corner right recede" class:docked={ui.review}>
  <div class="theme-toolbar framed" aria-label="Zoom">
    <button class="icon-button theme-control" type="button" aria-label="Zoom out" title={tip("view.zoomOut")} onclick={() => commands.run("view.zoomOut", context)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
    <div class="bar-slot sq-3"><Menu label="Zoom" text={zoomLabel} squares={7} items={menuItems(ZOOM_MENU, context)} /></div>
    <button class="icon-button theme-control" type="button" aria-label="Zoom in" title={tip("view.zoomIn")} onclick={() => commands.run("view.zoomIn", context)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
  </div>
</div>
{/if}

<style>
  .corner { position: absolute; bottom: calc(-1 * var(--line-width)); z-index: var(--overlay-z-index); display: flex; }  /* one line down: shares the shortcut bar's top line */
  .corner.left { left: var(--zero); transition: left var(--panel-time); }
  .corner.right { right: var(--zero); transition: right var(--panel-time); }
  .corner.left.docked { left: calc(var(--panel-width) - var(--line-width)); }  /* beside an open pane (sharing its edge line), not over its foot bar: the pane keeps every button */
  .corner.right.docked { right: calc(var(--review-width) - var(--line-width)); }
  .corner.center { left: var(--zero); right: var(--zero); justify-content: center; pointer-events: none; }  /* centred without a half-pixel transform */
  .corner.center :global(.theme-toolbar) { pointer-events: auto; }
  .words { cursor: pointer; }
  .notice { color: var(--text); }
  .notice.error { color: var(--color-error); }
</style>
