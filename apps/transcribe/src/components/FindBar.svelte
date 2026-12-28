<!--
  FindBar: the find bar and, when app.replaceOpen, the replace bar under it. Two stacked .theme-toolbar bars (no wrapper,
  so the kit's stacked-bar rule shares their line). The parent shows it while app.findOpen. Reads and writes the shared
  `app` find state only. Right of each field every control is one square, except the readout (4) and Replace/All (3 + 2),
  so the replace bar's seams fall on seams of the find bar above.
-->
<script module>
  const OPTIONS = [
    {key: "caseSensitive", label: "Match case", icon: "mdi:format-letter-case"},
    {key: "wholeWord", label: "Whole word", icon: "mdi:format-letter-matches"},
    {key: "regex", label: "Regular expression", icon: "mdi:regex"},
  ];
</script>

<script>
  import {untrack} from "svelte";
  import {app} from "../lib/app.svelte.js";
  import {findReadout, wrapIndex} from "./transcriptRuns.js";

  let input;
  const count = $derived(app.findResult.matches.length);
  const readout = $derived(findReadout(app.findResult, app.activeMatch, app.findQuery));

  // A new query or option starts again at the first match.
  $effect(() => {
    void [app.findQuery, app.findOptions.caseSensitive, app.findOptions.wholeWord, app.findOptions.regex];
    untrack(() => { app.activeMatch = 0; });
  });

  // Fewer matches (after a replace): the active match stays in range.
  $effect(() => {
    const total = count;
    untrack(() => { if (app.activeMatch >= total) app.activeMatch = Math.max(0, total - 1); });
  });

  /** Command. Focuses the find field and selects its text (for a parent that re-opens the bar). */
  export function focus() {
    input.focus();
    input.select();
  }

  /**
   * Attachment. Focuses the find field when the bar opens. Command: moves the focus.
   *
   * @param {HTMLInputElement} node - The find field
   */
  function focusOnMount(node) {
    node.focus();
  }

  /**
   * Command. Moves the active match by one (wrapping) and seeks to its first word.
   *
   * @param {number} delta - 1 for next, -1 for previous
   */
  function step(delta) {
    const {matches} = app.findResult;
    if (!matches.length) return;
    app.activeMatch = wrapIndex(Math.min(app.activeMatch, matches.length - 1), delta, matches.length);
    const match = matches[app.activeMatch];
    const word = app.transcript.segments[match.segmentIndex]?.words[match.wordFrom];
    if (word) app.seek(word.start);
  }

  /** Command. Closes the bar; the transcript takes the focus back (TranscriptView). */
  function close() {
    app.findOpen = false;
  }

  /**
   * Command. Toggles one find option.
   *
   * @param {"caseSensitive"|"wholeWord"|"regex"} key - Option
   */
  function toggle(key) {
    app.findOptions[key] = !app.findOptions[key];
  }

  /**
   * Command. Keys in the find field: Enter next, Shift+Enter previous, Escape closes.
   *
   * @param {KeyboardEvent} event - Key event
   */
  function onFindKeydown(event) {
    if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) { event.preventDefault(); step(event.shiftKey ? -1 : 1); }
    else if (event.key === "Escape") { event.preventDefault(); close(); }
  }

  /**
   * Command. Keys in the replace field: Enter replaces the active match, Escape closes.
   *
   * @param {KeyboardEvent} event - Key event
   */
  function onReplaceKeydown(event) {
    if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) { event.preventDefault(); app.replace(false); }
    else if (event.key === "Escape") { event.preventDefault(); close(); }
  }
</script>

<div class="theme-toolbar" role="search" aria-label="Find in transcript">
  <label class="bar-field"><span class="field-icon" aria-hidden="true"><iconify-icon icon="mdi:magnify"></iconify-icon></span><input class="find-input" bind:this={input} bind:value={app.findQuery}
    {@attach focusOnMount} placeholder="Find in transcript" aria-label="Find in transcript" spellcheck="false" autocomplete="off" onkeydown={onFindKeydown} /></label>
  <span class={["joined-control bar-readout sq-4 readout", {error: readout.error}]} role="status" title={readout.error ? readout.text : undefined}>{readout.text}</span>
  {#each OPTIONS as option (option.key)}
    <button class={["icon-button theme-control", {active: app.findOptions[option.key]}]} type="button" aria-pressed={app.findOptions[option.key]}
      aria-label={option.label} title={option.label} onclick={() => toggle(option.key)}><iconify-icon icon={option.icon}></iconify-icon></button>
  {/each}
  <button class="icon-button theme-control" type="button" aria-label="Previous match" title="Previous (Shift+Enter)" disabled={!count} onclick={() => step(-1)}><iconify-icon icon="mdi:chevron-up"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Next match" title="Next (Enter)" disabled={!count} onclick={() => step(1)}><iconify-icon icon="mdi:chevron-down"></iconify-icon></button>
  <button class={["icon-button theme-control", {active: app.replaceOpen}]} type="button" aria-pressed={app.replaceOpen} aria-label="Replace" title="Replace (Ctrl+H)"
    onclick={() => { app.replaceOpen = !app.replaceOpen; }}><iconify-icon icon="mdi:find-replace"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Close find" title="Close (Esc)" onclick={close}><iconify-icon icon="mdi:close"></iconify-icon></button>
</div>
{#if app.replaceOpen}
  <div class="theme-toolbar" aria-label="Replace">
    <label class="bar-field"><span class="field-icon" aria-hidden="true"><iconify-icon icon="mdi:find-replace"></iconify-icon></span><input bind:value={app.replaceText}
      placeholder="Replace with" aria-label="Replace with" spellcheck="false" autocomplete="off" onkeydown={onReplaceKeydown} /></label>
    <button class="theme-control sq-3" type="button" disabled={!count} onclick={() => app.replace(false)}>Replace</button>
    <button class="theme-control sq-2" type="button" aria-label="Replace all" title="Replace all" disabled={!count} onclick={() => app.replace(true)}>All</button>
  </div>
{/if}

<style>
  .field-icon { flex: none; width: var(--toolbar-height); height: var(--full); display: grid; place-items: center; color: var(--muted); }  /* the field's first square: its icon on the bar grid */
  .field-icon iconify-icon { transform: scale(var(--button-icon-scale)); }  /* same size as the icons of the bar's buttons */
  .field-icon + input { padding-left: var(--zero); }  /* the icon square already keeps the text off the edge */
  .readout.error { color: var(--color-error); }
</style>
