<!--
  SearchView — search and replace across every text file of the workspace (unsaved buffers included). Results update as
  you type; click a match to open it; replace one match, one file or everything (replaced files stay unsaved until you
  save, and Undo works in the editor).
-->
<script>
  import {untrack} from "svelte";
  import FileIcon from "./FileIcon.svelte";
  import {vfs} from "../lib/workspace.svelte.js";
  import {currentText, edits, editText} from "../lib/editor/buffers.svelte.js";
  import {openFile} from "../lib/layout.svelte.js";
  import {search, ui} from "../lib/ui.svelte.js";
  import {searchRegex, pathFilter, searchFiles, replaceAll, replaceAt} from "../lib/search.js";
  import {basename} from "../lib/paths.js";
  import {folderLabel} from "../lib/tree.js";
  import {notify} from "../lib/notify.svelte.js";

  const SEARCH_DELAY_MS = 150;  // typing pauses this long before the search runs: it reads every file's text
  const CONTEXT_BEFORE = 28;  // characters of a result line kept before the match, so the match stays in view in a narrow side bar

  let results = $state([]), error = $state(""), collapsed = $state({}), field;

  const total = $derived(results.reduce((sum, file) => sum + file.matches.length, 0));
  const options = $derived({query: search.query, regex: search.regex, caseSensitive: search.caseSensitive, wholeWord: search.wholeWord});

  // Re-run when the query, an option, a file or a buffer changes.
  $effect(() => {
    const current = options, include = search.include;
    void vfs.version; void edits.count;
    const timer = setTimeout(() => untrack(() => run(current, include)), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  });

  // Ctrl+Shift+F focuses the field (the command bumps search.focus).
  $effect(() => { if (search.focus) untrack(() => { field?.focus(); field?.select(); }); });

  /** Query. The text of every text file: its open buffer, else the saved text. */
  function texts() {
    return Object.fromEntries(vfs.files().filter(path => vfs.isText(path)).map(path => [path, currentText(path)]));
  }

  /** Command. Search the workspace and show the results. */
  function run(current, include) {
    const found = searchRegex(current);
    error = found.error;
    results = found.regex ? searchFiles(texts(), found.regex, pathFilter(include)) : [];
  }

  /** Pure function. A result line's parts, the start trimmed so the match stays visible.
   * @example preview({before: "    const x = ", match: "foo", after: "(1);"}) // {before: "const x = ", match: "foo", after: "(1);"} */
  function preview({before, match, after}) {
    const trimmed = before.trimStart();
    return {before: trimmed.length > CONTEXT_BEFORE ? "…" + trimmed.slice(-CONTEXT_BEFORE) : trimmed, match, after};
  }

  /** Command. Open a match in the editor and select it. */
  function openMatch(path, match) {
    ui.reveal = {path, line: match.line, column: match.column, length: match.length, nonce: Date.now()};
    openFile(path);
  }

  /** Query. The RegExp of the current search (null when empty or invalid). */
  const regexNow = () => searchRegex(options).regex;

  /** Command. Replace every match in one file, or in all files when `path` is omitted. */
  function replaceIn(path) {
    const regex = regexNow();
    if (!regex) return;
    const targets = path ? results.filter(file => file.path === path) : results;
    let count = 0;
    for (const file of targets) { editText(file.path, replaceAll(currentText(file.path), regex, search.replace)); count += file.matches.length; }
    notify(`Replaced ${count} ${count === 1 ? "match" : "matches"} in ${targets.length} ${targets.length === 1 ? "file" : "files"} (not saved yet; Undo works in each file)`);
  }

  /** Command. Replace one match. */
  function replaceOne(path, match) {
    const regex = regexNow();
    if (regex) editText(path, replaceAt(currentText(path), regex, search.replace, match.line, match.column));
  }
</script>

<div class="search">
  <div class="theme-toolbar">
    <button type="button" class="theme-control icon-button" class:active={search.showReplace} aria-pressed={search.showReplace} aria-label="Replace" title="Replace" onclick={() => { search.showReplace = !search.showReplace; }}><iconify-icon icon={search.showReplace ? "mdi:chevron-down" : "mdi:chevron-right"}></iconify-icon></button>
    <div class="bar-field"><input bind:this={field} bind:value={search.query} placeholder="Search" aria-label="Search" spellcheck="false" autocomplete="off" /></div>
    <button type="button" class="theme-control icon-button" class:active={search.caseSensitive} aria-pressed={search.caseSensitive} aria-label="Match case" title="Match case" onclick={() => { search.caseSensitive = !search.caseSensitive; }}><iconify-icon icon="mdi:format-letter-case"></iconify-icon></button>
    <button type="button" class="theme-control icon-button" class:active={search.wholeWord} aria-pressed={search.wholeWord} aria-label="Whole word" title="Whole word" onclick={() => { search.wholeWord = !search.wholeWord; }}><iconify-icon icon="mdi:format-letter-matches"></iconify-icon></button>
    <button type="button" class="theme-control icon-button" class:active={search.regex} aria-pressed={search.regex} aria-label="Regular expression" title="Regular expression" onclick={() => { search.regex = !search.regex; }}><iconify-icon icon="mdi:regex"></iconify-icon></button>
  </div>
  {#if search.showReplace}
    <div class="theme-toolbar">
      <span class="joined-control icon-button lead"><iconify-icon icon="mdi:subdirectory-arrow-right"></iconify-icon></span>
      <div class="bar-field"><input bind:value={search.replace} placeholder="Replace" aria-label="Replace with" spellcheck="false" autocomplete="off" /></div>
      <button type="button" class="theme-control icon-button" aria-label="Replace all" title="Replace all" disabled={!total} onclick={() => replaceIn()}><iconify-icon icon="mdi:find-replace"></iconify-icon></button>
    </div>
  {/if}
  <div class="theme-toolbar">
    <span class="joined-control icon-button lead"><iconify-icon icon="mdi:filter-outline"></iconify-icon></span>
    <div class="bar-field"><input bind:value={search.include} placeholder="Only in files, e.g. *.js, src/**" aria-label="Files to include" spellcheck="false" autocomplete="off" /></div>
  </div>

  <div class="status" role="status">
    {#if error}<span class="problem">{error}</span>
    {:else if !search.query}<span class="muted">Type to search {vfs.files().length} files</span>
    {:else}<span>{total} {total === 1 ? "result" : "results"} in {results.length} {results.length === 1 ? "file" : "files"}</span>{/if}
  </div>

  <div class="results" role="tree" aria-label="Search results">
    {#each results as file (file.path)}
      <div class="file" role="treeitem" aria-selected="false" aria-expanded={!collapsed[file.path]} tabindex="-1" onclick={() => { collapsed[file.path] = !collapsed[file.path]; }} onkeydown={() => {}}>
        <iconify-icon icon={collapsed[file.path] ? "mdi:chevron-right" : "mdi:chevron-down"}></iconify-icon>
        <FileIcon path={file.path} />
        <span class="name">{basename(file.path)}</span><span class="where muted">{folderLabel(file.path)}</span>
        {#if search.showReplace}<button type="button" class="mini" aria-label="Replace in file" title="Replace in file" onclick={event => { event.stopPropagation(); replaceIn(file.path); }}><iconify-icon icon="mdi:find-replace"></iconify-icon></button>{/if}
        <span class="count">{file.matches.length}</span>
      </div>
      {#if !collapsed[file.path]}
        {#each file.matches as match (match.line + ":" + match.column)}
          {@const shown = preview(match)}
          <div class="match" role="treeitem" aria-selected="false" tabindex="-1" onclick={() => openMatch(file.path, match)} onkeydown={() => {}}>
            <span class="line">{match.line}</span><span class="text">{shown.before}<mark>{shown.match}</mark>{shown.after}</span>
            {#if search.showReplace}<button type="button" class="mini" aria-label="Replace" title="Replace" onclick={event => { event.stopPropagation(); replaceOne(file.path, match); }}><iconify-icon icon="mdi:swap-horizontal"></iconify-icon></button>{/if}
          </div>
        {/each}
      {/if}
    {/each}
  </div>
</div>

<style>
  .search { display: flex; flex-direction: column; height: 100%; min-height: var(--zero); }
  .lead { display: grid; place-items: center; color: var(--muted); background: var(--panel); }
  .status { flex: none; display: flex; align-items: center; height: var(--menu-row-height); padding: var(--zero) var(--space-small); font-size: var(--font-size-small); text-transform: uppercase; box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--line); }
  .problem { color: var(--color-error-ink); text-transform: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .results { flex: 1; min-height: var(--zero); overflow: auto; }
  .file, .match { display: flex; align-items: center; gap: var(--space-small); height: var(--menu-row-height); padding: var(--zero) var(--space-small); cursor: pointer; white-space: nowrap; }
  .file:hover, .match:hover { background: var(--hover); }
  .file .name { overflow: hidden; text-overflow: ellipsis; }
  .where { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; font-size: var(--font-size-small); }
  .count { flex: none; min-width: var(--icon-size); text-align: center; color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
  .match { padding-left: calc(var(--space-small) + var(--tree-indent) * 1.5); font-family: var(--font-code); font-size: var(--font-size-small); }
  .line { flex: none; color: var(--muted); min-width: calc(var(--icon-size) * 1.2); text-align: right; }
  .text { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  mark { background: color-mix(in srgb, var(--accent) 35%, transparent); color: inherit; }
  .mini { flex: none; display: grid; opacity: 0; place-items: center; width: var(--icon-size); height: var(--icon-size); padding: var(--zero); border: var(--zero); background: none; color: var(--muted); cursor: pointer; }
  .mini:hover { color: var(--accent); }
  .file:hover .mini, .match:hover .mini, .mini:focus { opacity: 1; }
</style>
