<!--
  FindPanel — find and replace, docked to the top right corner of the desk and sliding over the page. Every match is
  highlighted on the page; Enter goes to the next one, Shift+Enter to the previous one, Escape closes it.
-->
<script>
  import {fadeIn} from "../lib/motion.js";
  import {tick, untrack} from "svelte";
  import {tip} from "../lib/commands.js";
  import {ed, ui, getEditor} from "../lib/state.svelte.js";
  import {applySearch, step, replaceCurrent, replaceEvery, matchInfo} from "../lib/editor/find.js";
  import {squares} from "../aviary/bar/squares.js";

  let {context} = $props();
  let input = $state();
  const SELECTION_PREFILL_MAX = 80;  // a longer selection is a paragraph, not a search term

  const info = $derived((void ed.tick, void ui.findQuery, getEditor() && ui.find ? matchInfo(getEditor()) : {count: 0, current: 0}));
  const readout = $derived(!ui.findQuery ? "" : info.count ? `${info.current || "–"} / ${info.count}` : "None");

  $effect(() => {  // opening: take the selected text as the search, focus the field
    if (!ui.find) return;
    const editor = getEditor();
    const {from, to, empty} = editor.state.selection;
    const selected = empty ? "" : editor.state.doc.textBetween(from, to, " ");
    if (selected && selected.length <= SELECTION_PREFILL_MAX && !selected.includes("\n")) ui.findQuery = selected;
    tick().then(() => { input.focus(); input.select(); });
  });
  $effect(() => {  // any field change, or closing, updates the page's highlights
    const fields = {findQuery: ui.find ? ui.findQuery : "", replaceWith: ui.replaceWith, matchCase: ui.matchCase, wholeWord: ui.wholeWord};
    const editor = getEditor();
    if (editor) untrack(() => applySearch(editor, fields));  // dispatching bumps ed.tick: the effect must not depend on it
  });

  /** Command. Closes the panel and returns the caret to the page. */
  function close() {
    ui.find = false;
    getEditor().commands.focus();
  }
  /** Command. The search field's keys. */
  function keydown(event) {
    if (event.key === "Enter") { event.preventDefault(); step(getEditor(), event.shiftKey ? -1 : 1); }
    else if (event.key === "Escape") { event.preventDefault(); close(); }
  }
</script>

{#if ui.find}
<aside class="find open" transition:fadeIn aria-label="Find and replace">
  <div class="theme-toolbar framed" aria-label="Find bar">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input bind:this={input} bind:value={ui.findQuery} placeholder="Find" aria-label="Find" spellcheck="false" onkeydown={keydown} /></label>
    <span class="joined-control bar-readout sq-2" role="status" aria-label="Matches">{readout}</span>
    <button class="icon-button theme-control" type="button" aria-label="Previous match" title="Previous · Shift+Enter" disabled={!info.count} onclick={() => step(getEditor(), -1)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Next match" title="Next · Enter" disabled={!info.count} onclick={() => step(getEditor(), 1)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" class:active={ui.matchCase} aria-pressed={ui.matchCase} aria-label="Match case" title="Match case" onclick={() => ui.matchCase = !ui.matchCase}><iconify-icon icon="mdi:format-letter-case"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" class:active={ui.wholeWord} aria-pressed={ui.wholeWord} aria-label="Whole word" title="Whole word" onclick={() => ui.wholeWord = !ui.wholeWord}><iconify-icon icon="mdi:format-text-wrapping-overflow"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" class:active={ui.replace} aria-pressed={ui.replace} aria-label="Replace" title={tip("edit.replace")} onclick={() => ui.replace = !ui.replace}><iconify-icon icon="mdi:find-replace"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Close find" onclick={close}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  {#if ui.replace}
    <div class="theme-toolbar framed replace" aria-label="Replace bar">
      <label class="bar-field"><iconify-icon icon="mdi:subdirectory-arrow-right"></iconify-icon><input bind:value={ui.replaceWith} placeholder="Replace with" aria-label="Replace with" spellcheck="false"
        onkeydown={event => { if (event.key === "Enter") replaceCurrent(getEditor()); else if (event.key === "Escape") close(); }} /></label>
      <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!info.count} onclick={() => replaceCurrent(getEditor())}>Replace</button>
      <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!info.count} onclick={() => replaceEvery(getEditor())}>All</button>
    </div>
  {/if}
</aside>
{/if}

<style>
  .replace { margin-top: calc(-1 * var(--line-width)); }
  .bar-field iconify-icon { flex: none; margin-left: var(--text-inset); color: var(--muted); }
  .bar-field input { padding-left: var(--space-small); }
</style>
