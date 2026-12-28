<!--
  Palette — one floating box for three jobs, chosen by its first character: files (Ctrl+P, fuzzy), commands (">"), a line
  number (":"). Up and Down move, Enter runs, Escape closes. Opened by `openPalette()`; `ui.palette.pick` turns the file
  list into a chooser for other commands (Compare with...).
-->
<script>
  import {tick} from "svelte";
  import {Fzf} from "fzf";
  import FileIcon from "./FileIcon.svelte";
  import MatchedText from "../aviary/svelte/MatchedText.svelte";
  import {matchRuns} from "../aviary/javascript/fuzzy-search.js";
  import {registry, displayKeys} from "../lib/commands.svelte.js";
  import {ui} from "../lib/ui.svelte.js";
  import {vfs, workspace, openStored} from "../lib/workspace.svelte.js";
  import {layout, openFile, tabLabel} from "../lib/layout.svelte.js";
  import {activeEditor} from "../lib/editor/editors.js";
  import {theme, FAMILIES} from "../lib/theme.svelte.js";
  import {attempt} from "../lib/notify.svelte.js";

  const VISIBLE_ROWS = 12;  // rows shown before the list scrolls: six squares tall
  let input = $state(), query = $state(""), active = $state(0), list = $state();

  // Opening sets the starting text; closing returns the focus to the editor.
  $effect(() => {
    if (ui.palette) { query = ui.palette.text; active = 0; tick().then(() => { input?.focus(); input?.setSelectionRange(query.length, query.length); }); }
  });

  const mode = $derived(ui.palette?.pick ? "files" : query.startsWith(">") ? "commands" : query.startsWith(":") ? "line" : "files");
  const needle = $derived(mode === "commands" || mode === "line" ? query.slice(1) : query);

  /** Query. Every command the palette offers: the registry (enabled ones), colour families and stored projects. */
  const commandEntries = $derived.by(() => {
    const commands = registry.filter(command => command.palette !== false && (!command.enabled || command.enabled()))
      .map(command => ({label: `${command.category}: ${command.title}`, hint: command.keys?.length ? displayKeys(command.keys[0]) : command.hint ? displayKeys(command.hint) : "", run: () => command.run()}));
    const families = FAMILIES.map(family => ({label: `Color Family: ${family.label}`, hint: theme.family === family.value ? "current" : "", run: () => { theme.family = family.value; }}));
    const projects = workspace.list.filter(entry => entry.id !== workspace.id).map(entry => ({label: `Open Project: ${entry.name}`, hint: entry.kind === "disk" ? "folder" : entry.demo ? "demo" : "", run: () => attempt("Opening the project", () => openStored(entry.id))}));
    return [...commands, ...families, ...projects];
  });

  /** Query. The paths of files open in tabs, most recently listed first, for the empty query. */
  const openPaths = $derived([...new Set(layout.groups.flatMap(group => group.tabs).filter(tab => tab.kind === "file" && vfs.isFile(tab.path)).map(tab => tab.path))]);
  const filePaths = $derived.by(() => { void vfs.version; return vfs.files(); });

  const entries = $derived.by(() => {
    if (mode === "line") return [];
    const pool = mode === "commands" ? commandEntries : filePaths.map(path => ({label: path.slice(1), path}));
    if (!needle.trim()) return (mode === "commands" ? pool : [...openPaths, ...filePaths.filter(path => !openPaths.includes(path))].map(path => ({label: path.slice(1), path}))).map(entry => ({...entry, runs: null}));
    return new Fzf(pool, {selector: entry => entry.label}).find(needle.trim()).map(found => ({...found.item, runs: matchRuns(found.item.label, found.positions)}));  // every match, as the empty query lists every file
  });

  /** Query. The line the ":" mode would go to, or null while the number is not valid. */
  const target = $derived.by(() => {
    if (mode !== "line") return null;
    const model = activeEditor()?.getModel();
    const number = Number(needle.trim());
    return model && Number.isInteger(number) && number > 0 ? {line: Math.min(number, model.getLineCount()), total: model.getLineCount()} : null;
  });

  // Keep the highlighted row in range and in view.
  $effect(() => { void needle; active = 0; });
  $effect(() => { const row = list?.children[active]; row?.scrollIntoView({block: "nearest"}); });

  /** Command. Close the palette and put the focus back in the editor. */
  function close() {
    ui.palette = null;
    tick().then(() => activeEditor()?.focus());
  }

  /** Command. Run the chosen row. */
  function choose(entry) {
    const {pick} = ui.palette;
    close();
    if (mode === "commands") entry.run();
    else if (pick) pick(entry.path);
    else openFile(entry.path);
  }

  /** Command. Enter in line mode. */
  function goToLine() {
    if (!target) return;
    close();
    const editor = activeEditor();
    editor?.setPosition({lineNumber: target.line, column: 1});
    editor?.revealLineInCenter(target.line);
  }

  /** Command. Keys inside the field. */
  function key(event) {
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (event.key === "ArrowDown") { event.preventDefault(); if (entries.length) active = (active + 1) % entries.length; }
    else if (event.key === "ArrowUp") { event.preventDefault(); if (entries.length) active = (active - 1 + entries.length) % entries.length; }
    else if (event.key === "Enter") { event.preventDefault(); if (mode === "line") goToLine(); else if (entries[active]) choose(entries[active]); }
  }

  const placeholder = $derived(ui.palette?.pick ? ui.palette.hint : "Go to file, > commands, : line");
</script>

{#if ui.palette}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the scrim closes on a pointer click; Escape does it for the keyboard) -->
  <div class="scrim" onpointerdown={event => { if (event.target === event.currentTarget) close(); }}>
    <div class="palette" role="dialog" aria-label="Command palette">
      <div class="field">
        <iconify-icon icon={mode === "commands" ? "mdi:console-line" : mode === "line" ? "mdi:format-list-numbered" : "mdi:magnify"}></iconify-icon>
        <input bind:this={input} bind:value={query} {placeholder} aria-label="Palette" spellcheck="false" autocomplete="off" onkeydown={key} />
      </div>
      {#if mode === "line"}
        <div class="note" role="status">{target ? `Press Enter to go to line ${target.line} of ${target.total}` : activeEditor() ? "Type a line number" : "Open a text file first"}</div>
      {:else}
        <ul class="rows" role="listbox" bind:this={list} style:--rows={Math.min(VISIBLE_ROWS, Math.max(entries.length, 1))}>
          {#each entries as entry, at (mode + (entry.path ?? entry.label))}
            <li class="row" class:active={at === active} role="option" aria-selected={at === active} onpointerenter={() => { active = at; }} onclick={() => choose(entry)}>
              {#if entry.path}<FileIcon path={entry.path} />{/if}
              <span class="label">{#if entry.runs}<MatchedText runs={entry.runs} />{:else}{entry.label}{/if}</span>
              {#if entry.hint}<span class="hint">{entry.hint}</span>{/if}
            </li>
          {:else}
            <li class="row none">{mode === "commands" ? "No matching commands" : "No matching files"}</li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
{/if}

<style>
  .scrim { position: fixed; inset: var(--zero); z-index: calc(var(--overlay-z-index) + 5); display: flex; justify-content: center; align-items: flex-start; padding-top: calc(2 * var(--toolbar-height)); background: var(--modal-scrim); }
  .palette { width: min(var(--palette-width), calc(var(--full) - 2 * var(--space-large))); background: var(--panel); border: var(--line-width) solid var(--strong-line); color: var(--text); }
  .field { display: flex; align-items: center; gap: var(--space-medium); height: var(--toolbar-height); padding: var(--zero) var(--space-medium); box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--line); }
  .field iconify-icon { color: var(--muted); }
  .field input { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); outline: none; background: none; font-size: var(--font-size-normal); }
  .rows { margin: var(--zero); padding: var(--zero); list-style: none; height: calc(var(--rows) * var(--menu-row-height)); overflow-y: auto; }
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--menu-row-height); padding: var(--zero) var(--space-medium); cursor: pointer; white-space: nowrap; }
  .row.active { background: var(--selection); }
  .row.none { color: var(--muted); cursor: default; }
  .label { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .hint { flex: none; color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
  .note { display: flex; align-items: center; height: var(--menu-row-height); padding: var(--zero) var(--space-medium); color: var(--muted); }
</style>
