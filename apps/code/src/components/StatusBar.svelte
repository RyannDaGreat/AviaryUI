<!--
  StatusBar — the bottom bar, whole squares: where the project lives, the problem counts, what is running, then the
  cursor position, indentation, encoding, line ending and the language of the open file (all fixed-width slots, so
  nothing moves while you type).
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {workspace, reconnectFolder} from "../lib/workspace.svelte.js";
  import {layout, activeTab} from "../lib/layout.svelte.js";
  import {ui} from "../lib/ui.svelte.js";
  import {problems} from "../lib/editor/problems.svelte.js";
  import {modelFor, setLanguage} from "../lib/editor/buffers.svelte.js";
  import {LANGUAGE_CHOICES, fileType} from "../lib/editor/languages.js";
  import {settings} from "../lib/settings.svelte.js";
  import {runCommand} from "../lib/commands.svelte.js";
  import {vfs} from "../lib/workspace.svelte.js";
  import {attempt} from "../lib/notify.svelte.js";
  import {showPanel} from "../lib/app-commands.js";

  const TAB_SIZES = [2, 4, 8];
  const LANGUAGE_SQUARES = 4, POSITION_SQUARES = 5, INDENT_SQUARES = 3, ENCODING_SQUARES = 2, EOL_SQUARES = 2, PROBLEM_SQUARES = 3, KIND_SQUARES = 4;
  let languageVersion = $state(0), eolVersion = $state(0);

  const tab = $derived(activeTab());
  const textFile = $derived(tab?.kind === "file" && vfs.isFile(tab.path) && vfs.isText(tab.path) ? tab.path : "");
  const language = $derived.by(() => { void languageVersion; return textFile ? modelFor(textFile).getLanguageId() : ""; });
  const eol = $derived.by(() => { void eolVersion; return textFile ? (modelFor(textFile).getEOL() === "\r\n" ? "CRLF" : "LF") : ""; });
  const position = $derived(textFile ? `Ln ${ui.cursor.line}, Col ${ui.cursor.column}${ui.cursor.selected ? ` (${ui.cursor.selected} sel)` : ""}` : "");
  const kind = $derived(workspace.kind === "disk" ? (workspace.connected ? "Folder" : "Reconnect") : workspace.demo ? "Demo" : "Browser");

  /** Command. Change the language of the open file. */
  function pickLanguage(value) {
    setLanguage(textFile, value);
    languageVersion++;
  }

  /** Command. Switch the open file's line endings. */
  function flipEol() {
    const model = modelFor(textFile);
    model.pushEOL(model.getEOL() === "\r\n" ? 0 : 1);  // 0 = LF, 1 = CRLF in Monaco's EndOfLineSequence
    eolVersion++;
  }

  /** Command. The next tab width in the cycle 2, 4, 8. */
  function nextTabSize() {
    settings.tabSize = TAB_SIZES[(TAB_SIZES.indexOf(settings.tabSize) + 1) % TAB_SIZES.length] ?? TAB_SIZES[0];
  }
</script>

<div class="theme-toolbar status-bar" role="status" aria-label="Status">
  {#if workspace.kind === "disk" && !workspace.connected}
    <button type="button" class="theme-control bar-primary" use:squares={{min: KIND_SQUARES}} title="Allow saving to the folder" onclick={() => attempt("Reconnecting", reconnectFolder)}><iconify-icon icon="mdi:folder-lock-open-outline"></iconify-icon>{kind}</button>
  {:else}
    <span class="joined-control bar-label kind" use:squares={{min: KIND_SQUARES}} title={workspace.kind === "disk" ? `Linked to the folder ${workspace.folder}` : "Stored in this browser"}><iconify-icon icon={workspace.kind === "disk" ? "mdi:folder-sync-outline" : "mdi:database-outline"}></iconify-icon>{kind}</span>
  {/if}
  <button type="button" class="theme-control problems" use:squares={{min: PROBLEM_SQUARES}} aria-label="Problems: {problems.errors} errors, {problems.warnings} warnings" onclick={() => showPanel("problems")}>
    <iconify-icon icon="mdi:close-circle-outline" class:bad={problems.errors}></iconify-icon>{problems.errors}<iconify-icon icon="mdi:alert-outline" class:warn={problems.warnings}></iconify-icon>{problems.warnings}
  </button>
  <span class="bar-text bar-fill">{#if ui.busy}<iconify-icon icon="mdi:loading" class="spin"></iconify-icon>&nbsp;Running in the terminal…{:else if !tab}No file open{/if}</span>
  {#if textFile}
    <button type="button" class="theme-control" use:squares={{min: POSITION_SQUARES}} title="Go to line  Ctrl+G" onclick={() => runCommand("go.line")}>{position}</button>
    <button type="button" class="theme-control" use:squares={{min: INDENT_SQUARES}} title="Tab size" onclick={nextTabSize}>Spaces {settings.tabSize}</button>
    <span class="joined-control bar-label droppable" use:squares={{min: ENCODING_SQUARES}}>UTF-8</span>
    <button type="button" class="theme-control droppable" use:squares={{min: EOL_SQUARES}} title="Line endings" onclick={flipEol}>{eol}</button>
    <div class="bar-slot sq-{LANGUAGE_SQUARES}">
      <SearchableDropdown label="Language" items={LANGUAGE_CHOICES} value={language} onchange={pickLanguage} searchPlaceholder="Select language">
        {#snippet trigger(current)}<span class="dropdown-value">{current?.label ?? fileType(textFile).name}</span><iconify-icon icon="mdi:chevron-up"></iconify-icon>{/snippet}
      </SearchableDropdown>
    </div>
  {/if}
</div>

<style>
  .status-bar { flex: none; }
  .status-bar :global(.theme-control), .status-bar :global(.bar-label) { text-transform: none; font-family: var(--font-code); font-size: var(--font-size-small); }
  .status-bar :global(.dd-trigger) { gap: var(--space-small); }
  /* Narrow windows: a viewport width in px (a media query cannot read a custom property). The full bar needs about 23 squares; the
     encoding and line-ending readouts are the least used. */
  @media (max-width: 960px) { .droppable { display: none; } }
  .kind { justify-content: center; }
  .problems { justify-content: center; }
  .bad { color: var(--color-error-ink); }
  .warn { color: var(--color-warn-ink); }
  .spin { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
