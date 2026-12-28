<!--
  Margin: the reader's margin, to the left of the page. One header bar of square tabs (Pages, Outline, Find, Comments) and
  the open tab's list below. It is a resizable pane the reader can close; the page stays the hero.
-->
<script>
  import {onMount, tick} from "svelte";
  import PageTiles from "./PageTiles.svelte";
  import {ui, rememberUi} from "../lib/ui.svelte.js";
  import {runFind, stepHit} from "../lib/find.js";
  import {flattenOutline} from "../lib/outline.js";
  import {annotBounds} from "../lib/model.js";

  let {doc} = $props();

  const TABS = [
    {id: "pages", label: "Pages", icon: "mdi:file-multiple-outline"},
    {id: "outline", label: "Outline", icon: "mdi:format-list-bulleted"},
    {id: "find", label: "Find", icon: "mdi:magnify"},
    {id: "comments", label: "Comments", icon: "mdi:comment-text-multiple-outline"},
  ];
  const FIND_DEBOUNCE_MS = 220;  // typing waits this long before the whole document is searched
  const TYPE_LABELS = {highlight: "Highlight", underline: "Underline", strikeout: "Strike out", note: "Note", freetext: "Text box", ink: "Drawing", rect: "Rectangle", ellipse: "Ellipse", line: "Line", stamp: "Stamp"};
  const TYPE_ICONS = {highlight: "mdi:marker", underline: "mdi:format-underline", strikeout: "mdi:format-strikethrough-variant", note: "mdi:comment-text-outline", freetext: "mdi:format-text", ink: "mdi:draw", rect: "mdi:rectangle-outline", ellipse: "mdi:ellipse-outline", line: "mdi:vector-line", stamp: "mdi:stamper"};

  let findInput = $state();
  let collapsed = $state(new Set());
  let timer = 0;

  const entries = $derived(flattenOutline(doc.outline));
  const visibleEntries = $derived.by(() => {
    const hidden = [];  // depths below a collapsed entry are skipped
    let skipBelow = Infinity;
    for (const entry of entries) {
      if (entry.depth > skipBelow) continue;
      skipBelow = Infinity;
      hidden.push(entry);
      if (collapsed.has(entry.node) && entry.node.children.length) skipBelow = entry.depth;
    }
    return hidden;
  });
  const activeEntry = $derived(entries.findLast(({node}) => node.page !== null && node.page <= doc.view.page)?.node);
  const comments = $derived(doc.state.pages.flatMap((page, position) => page.annots.map(annot => ({annot, position, key: page.key}))));
  const hitsByPage = $derived(Map.groupBy(doc.find.hits.map((hit, index) => ({hit, index})), ({hit}) => hit.position));

  const choose = id => { ui.margin = id; rememberUi(); };

  /** Command. Search soon: after typing stops. */
  function typed() {
    clearTimeout(timer);
    timer = setTimeout(() => runFind(doc), FIND_DEBOUNCE_MS);
  }

  /** Command. Make a hit the current one and bring it into view. @param {number} index - Hit index */
  function showHit(index) {
    doc.find.current = index;
    const hit = doc.find.hits[index];
    if (hit) doc.viewer?.goTo(hit.position, {quad: hit.quads[0]});
  }

  /** Command. Next or previous hit. @param {number} step - 1 or -1 */
  const stepFind = step => showHit(stepHit(doc.find.current, doc.find.hits.length, step));

  /** Command. Go to the outline entry's page, or open its link. @param {object} node - Outline node */
  function openEntry(node) {
    if (node.page !== null) doc.viewer?.goTo(node.page);
    else if (node.url) window.open(node.url, "_blank", "noopener,noreferrer");
  }

  /** Command. Select an annotation and bring it into view. @param {{annot: object, position: number, key: string}} entry */
  function openComment({annot, position, key}) {
    Object.assign(doc.selection, {annot: annot.id, pageKey: key});
    const [x1, y1, x2, y2] = annotBounds(annot);
    doc.viewer?.goTo(position, {quad: [x1, y2, x2, y2, x1, y1, x2, y1]});
  }

  onMount(() => {
    const focusFind = async () => { choose("find"); await tick(); findInput?.focus(); findInput?.select(); };
    document.addEventListener("penguin-focus-find", focusFind);
    return () => document.removeEventListener("penguin-focus-find", focusFind);
  });
</script>

<aside class="margin" aria-label="Margin">
  <div class="theme-toolbar" aria-label="Margin tabs">
    {#each TABS as tab}
      <button class="theme-control theme-tab icon-button" class:active={ui.margin === tab.id} type="button" aria-label={tab.label} aria-pressed={ui.margin === tab.id} onclick={() => choose(tab.id)}><iconify-icon icon={tab.icon}></iconify-icon></button>
    {/each}
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Close margin" onclick={() => { ui.margin = null; rememberUi(); }}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
  </div>

  {#if ui.margin === "pages"}
    <div class="scroll" data-scroll><PageTiles {doc} onopen={index => doc.viewer?.goTo(index)} /></div>
  {:else if ui.margin === "outline"}
    <div class="scroll list" role="tree" aria-label="Outline">
      {#each visibleEntries as {node, depth}}
        <div class="row outline" class:active={node === activeEntry} style:--depth={depth} role="treeitem" aria-selected={node === activeEntry} aria-expanded={node.children.length ? !collapsed.has(node) : undefined}>
          {#if node.children.length}
            <button class="caret" type="button" aria-label={collapsed.has(node) ? "Expand" : "Collapse"} onclick={() => { const next = new Set(collapsed); next.has(node) ? next.delete(node) : next.add(node); collapsed = next; }}><iconify-icon icon={collapsed.has(node) ? "mdi:chevron-right" : "mdi:chevron-down"}></iconify-icon></button>
          {:else}<span class="caret"></span>{/if}
          <button class="label" type="button" onclick={() => openEntry(node)}><span class="text">{node.title}</span>{#if node.page !== null}<span class="where">{node.page + 1}</span>{:else if node.url}<iconify-icon icon="mdi:open-in-new"></iconify-icon>{/if}</button>
        </div>
      {:else}
        <p class="note">This file has no outline.</p>
      {/each}
    </div>
  {:else if ui.margin === "find"}
    <div class="theme-toolbar framed attached find-bar">
      <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input bind:this={findInput} bind:value={doc.find.query} placeholder="Find in document" aria-label="Find in document" oninput={typed}
        onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); stepFind(event.shiftKey ? -1 : 1); } }} /></label>
      <button class="icon-button theme-control" type="button" aria-label="Previous match" disabled={!doc.find.hits.length} onclick={() => stepFind(-1)}><iconify-icon icon="mdi:chevron-up"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Next match" disabled={!doc.find.hits.length} onclick={() => stepFind(1)}><iconify-icon icon="mdi:chevron-down"></iconify-icon></button>
    </div>
    <div class="theme-toolbar framed attached">
      <button class="theme-control sq-2" class:active={doc.find.matchCase} type="button" aria-pressed={doc.find.matchCase} onclick={() => { doc.find.matchCase = !doc.find.matchCase; runFind(doc); }}>Case</button>
      <button class="theme-control sq-2" class:active={doc.find.wholeWord} type="button" aria-pressed={doc.find.wholeWord} onclick={() => { doc.find.wholeWord = !doc.find.wholeWord; runFind(doc); }}>Word</button>
      <span class="bar-readout fill" role="status">{doc.find.busy ? "Searching" : !doc.find.query.trim() ? "" : doc.find.current >= 0 && doc.find.hits.length ? `${doc.find.current + 1} of ${doc.find.hits.length}` : `${doc.find.hits.length} found`}</span>
    </div>
    <div class="scroll list">
      {#each [...hitsByPage] as [position, group]}
        <div class="group">Page {position + 1}</div>
        {#each group as {hit, index}}
          <button class="row hit" class:active={index === doc.find.current} type="button" onclick={() => showHit(index)}><span class="text">{hit.snippet.before}<mark>{hit.snippet.hit}</mark>{hit.snippet.after}</span></button>
        {/each}
      {:else}
        {#if doc.find.query.trim() && !doc.find.busy}<p class="note">No matches.</p>{:else if !doc.find.query.trim()}<p class="note">Type to search every page.</p>{/if}
      {/each}
    </div>
  {:else}
    <div class="scroll list" aria-label="Comments">
      {#each comments as entry (entry.annot.id)}
        <button class="row comment" class:active={doc.selection.annot === entry.annot.id} type="button" onclick={() => openComment(entry)}>
          <iconify-icon icon={TYPE_ICONS[entry.annot.type]}></iconify-icon>
          <span class="stack"><span class="head">{TYPE_LABELS[entry.annot.type]} · Page {entry.position + 1}{entry.annot.author ? ` · ${entry.annot.author}` : ""}</span><span class="text">{entry.annot.type === "freetext" ? entry.annot.text : entry.annot.contents || ""}</span></span>
        </button>
      {:else}
        <p class="note">No notes or marks yet. Pick a tool in the dock to add some.</p>
      {/each}
    </div>
  {/if}
</aside>

<style>
  .margin { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); min-width: var(--zero); }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; }
  .list { display: flex; flex-direction: column; }
  .row { flex: none; display: flex; align-items: center; min-height: var(--row-height); padding: var(--zero) var(--text-inset) var(--zero) calc(var(--text-inset) + var(--depth, 0) * var(--space-large)); gap: var(--space-small); background: none; border: var(--zero); text-align: left; cursor: pointer; font-size: var(--font-size-normal); color: var(--text); }
  .row:hover { background: var(--hover); }
  .row.active { background: var(--selection); color: var(--accent); }
  .outline { padding-right: var(--zero); }
  .outline .label { all: unset; flex: 1; min-width: var(--zero); display: flex; align-items: center; gap: var(--space-small); min-height: var(--row-height); cursor: pointer; padding-right: var(--text-inset); }
  .caret { all: unset; width: var(--icon-size); flex: none; display: grid; place-items: center; cursor: pointer; color: var(--muted); }
  .text { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .where { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
  .group { flex: none; padding: var(--space-small) var(--text-inset); color: var(--muted); text-transform: uppercase; font-size: var(--font-size-small); font-family: var(--font-label); letter-spacing: var(--letter-spacing); }
  .hit mark { background: var(--search-hit); color: inherit; font-weight: var(--weight-bold); }
  .comment { align-items: flex-start; padding-block: var(--space-small); }
  .comment iconify-icon { transform: none; flex: none; margin-top: var(--hairline); }
  .stack { display: flex; flex-direction: column; min-width: var(--zero); flex: 1; }
  .head { color: var(--muted); font-size: var(--font-size-small); }
  .stack .text { white-space: normal; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; }
  .note { flex: none; margin: var(--zero); padding: var(--space-large) var(--text-inset); color: var(--muted); }
  .bar-readout.fill { flex: 1; justify-content: flex-start; }
  .find-bar { margin-top: calc(-1 * var(--line-width)); }
</style>
