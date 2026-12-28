<!--
  CommentCard: the comment of one annotation, beside it. Its left edge sits on the annotation's right edge (or its right edge on
  the annotation's left when there is no room), top edges level. It follows the annotation while the view moves.
-->
<script>
  import {tick} from "svelte";
  import {ui} from "../lib/ui.svelte.js";
  import {pageApis} from "../lib/pageApi.js";

  let {doc, popover, host, vp} = $props();
  let card = $state(), field = $state();
  let place = $state({left: 0, top: 0});

  const page = $derived(doc.state.pages.find(p => p.key === popover.pageKey));
  const annot = $derived(page?.annots.find(a => a.id === popover.id));
  const when = $derived(annot?.modified ? new Date(annot.modified).toLocaleString([], {dateStyle: "medium", timeStyle: "short"}) : "");

  $effect(() => {
    if (!annot) ui.popover = null;
  });

  $effect(() => {  // follow the annotation
    void [vp.panX, vp.panY, vp.zoom, annot];
    const rect = pageApis.get(popover.pageKey)?.annotScreenRect(popover.id);
    if (!rect || !card) return;
    const box = host.getBoundingClientRect();
    const width = card.offsetWidth, height = card.offsetHeight;
    const right = rect.right - box.left, left = rect.left - box.left;
    const x = right + width <= box.width ? right : Math.max(0, left - width);
    place = {left: x, top: Math.min(Math.max(0, rect.top - box.top), Math.max(0, box.height - height))};
  });

  $effect(() => { tick().then(() => field?.focus()); });

  /** Command. Keep the comment text as one edit. @param {string} text - The comment */
  function commit(text) {
    if (annot && text !== annot.contents) doc.updateAnnot(popover.pageKey, popover.id, a => ({...a, contents: text}));
  }

  /** Command. Delete the annotation and close the card. */
  function remove() {
    doc.removeAnnot(popover.pageKey, popover.id);
    ui.popover = null;
  }
</script>

{#if annot}
  <div class="card" bind:this={card} role="dialog" aria-label="Comment" style:left="{place.left}px" style:top="{place.top}px">
    <div class="theme-toolbar framed">
      <span class="bar-text">{annot.author || "Comment"}{when ? ` · ${when}` : ""}</span>
      <button class="icon-button theme-control" type="button" aria-label="Delete" onclick={remove}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Close" onclick={() => { commit(field.value); ui.popover = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
    </div>
    <textarea bind:this={field} aria-label="Comment text" placeholder="Write a comment" value={annot.contents}
      onchange={event => commit(event.target.value)}
      onkeydown={event => { event.stopPropagation(); if (event.key === "Escape") { commit(event.target.value); ui.popover = null; } }}></textarea>
  </div>
{/if}

<style>
  .card { position: absolute; z-index: var(--overlay-z-index); width: var(--card-width); display: flex; flex-direction: column; background: var(--panel); }
  .theme-toolbar { margin: var(--zero); }
  textarea { height: var(--card-text-height); resize: none; border: var(--line-width) solid var(--line); border-top: var(--zero); background: var(--panel); color: var(--text); padding: var(--space-small) var(--text-inset); outline: none; font: inherit; }
  textarea:focus { border-color: var(--strong-line); }
</style>
