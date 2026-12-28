<!--
  Penguin Type's editor view: file bar, glyph list | canvas | inspector, and the preview docked at the bottom. Kept mounted by the
  shell (hidden under other views), so its state survives view switches; keys only act while `active`.
-->
<script>
  import "./editor.css";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app, say} from "../state.svelte.js";
  import {editor} from "./store.svelte.js";
  import {familyOf, indexOfName} from "./fontdoc.js";
  import {loadEditorDemo} from "./api.js";
  import {promptText} from "./prompt.svelte.js";
  import Field from "./Field.svelte";
  import GlyphList from "./GlyphList.svelte";
  import GlyphCanvas from "./GlyphCanvas.svelte";
  import Inspector from "./Inspector.svelte";
  import PreviewPane from "./PreviewPane.svelte";
  import LibraryPicker from "./LibraryPicker.svelte";
  import Prompt from "./Prompt.svelte";

  let {active} = $props();
  let picker = $state(), help = $state();
  let openValue = $state(null), exportValue = $state(null);
  let outer = $state([0.72]), inner = $state([0.2, 0.76]);

  const OPEN_ITEMS = [{value: "library", label: "Library font…"}, {value: "file", label: "Font or project file…"}, {value: "new", label: "New font…"}];
  const EXPORT_ITEMS = [{value: "otf", label: "OpenType (.otf)"}, {value: "woff2", label: "WOFF2 (.woff2)"}];
  const SHORTCUTS = [
    {keys: ["V"], text: "Select and node tool"}, {keys: ["P"], text: "Pen: click for a corner, drag for a smooth curve"}, {keys: ["A"], text: "Add point on a segment"},
    {keys: ["D"], text: "Delete point"}, {keys: ["C"], text: "Smooth or corner"}, {keys: ["M"], text: "Move the whole glyph"},
    {keys: ["H"], text: "Hand (or hold Space and drag)"}, {keys: ["Q"], text: "Pen curves: quadratic or cubic"}, {keys: ["S"], text: "Selected points: smooth or corner"},
    {keys: ["R"], text: "Reverse contour direction"}, {keys: ["F"], text: "Zoom to fit"}, {keys: ["["], text: "Previous glyph"}, {keys: ["]"], text: "Next glyph"},
    {keys: ["Backspace"], text: "Delete selected points"}, {keys: ["ArrowLeft"], aliases: [["Shift", "ArrowLeft"]], text: "Nudge by 1 (Shift: 10)"},
    {keys: ["Enter"], text: "Finish the pen's contour"}, {keys: ["Escape"], text: "Cancel the pen, or clear the selection"},
    {keys: ["Mod", "Z"], text: "Undo"}, {keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], text: "Redo"}, {keys: ["Mod", "S"], text: "Save project"},
    {keys: ["Mod", "O"], text: "Open file"}, {keys: ["Mod", "A"], text: "Select all points"}, {keys: ["Shift", "Click"], text: "Add to the selection"},
  ];

  const hasFont = $derived(editor.doc !== null);
  const pairCount = $derived(hasFont ? Object.keys(editor.doc.kerning).length : 0);

  /** Command. Runs an action; a failure is shown in the editor's banner and the status bar. */
  async function run(action, doing) { try { await action(); } catch (error) { editor.report(error, doing); } }

  /** Command. Runs one entry of the Open menu: the library picker, the file chooser or the New font dialog. Failures are shown in the banner. */
  async function openAction(choice) {
    openValue = null;
    if (choice === "library") picker.open();
    else if (choice === "file") await run(() => editor.chooseFile(), "Could not open the file");
    else if (choice === "new") {
      const name = await promptText({title: "New font", label: "Family", value: "Untitled", hint: "The family name of the new font. It starts with .notdef and space.", ok: "Create"});
      if (name !== null) await run(() => editor.newFont(name.trim() || "Untitled"), "Could not start a font");
    }
  }
  /** Command. Exports the font as `kind` ("otf" or "woff2") and closes the menu selection. Failures are shown in the banner. */
  const exportAction = kind => { exportValue = null; return run(() => editor.exportFont(kind), "Export failed"); };
  /** Command. Saves the project file. Failures are shown in the banner. */
  const save = () => run(() => editor.saveProject(), "Could not save");

  /** Command. Keyboard shortcuts: only while the editor is the open view and no dialog or text field has the keys. */
  function onKey(event) {
    if (!active || document.querySelector("dialog[open]") || event.altKey) return;
    const typing = Boolean(event.target.closest?.("input, textarea, select, [contenteditable]"));
    const mod = event.ctrlKey || event.metaKey, key = event.key;
    if (mod) {
      const lower = key.toLowerCase();
      if (lower === "s") { event.preventDefault(); if (hasFont) save(); }
      else if (lower === "o") { event.preventDefault(); openAction("file"); }
      else if (!typing && hasFont && lower === "z") { event.preventDefault(); if (event.shiftKey) editor.redo(); else editor.undo(); }
      else if (!typing && hasFont && lower === "y") { event.preventDefault(); editor.redo(); }
      else if (!typing && hasFont && lower === "a") { event.preventDefault(); editor.selectAll(); }
      return;
    }
    if (typing || !hasFont) return;
    const tools = {v: "select", p: "pen", a: "add", d: "delete", c: "convert", m: "move", h: "hand"};
    const lower = key.toLowerCase();
    const arrow = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[key];
    if (tools[lower]) editor.setTool(tools[lower]);
    else if (lower === "q") editor.penMode = editor.penMode === "cubic" ? "quad" : "cubic";
    else if (lower === "s") editor.toggleSmooth();
    else if (lower === "r") editor.reverse();
    else if (lower === "f") editor.fitRequest++;
    else if (key === "[" || key === "]") editor.selectGlyph(editor.current + (key === "]" ? 1 : -1));
    else if (key === "Backspace" || key === "Delete") editor.deleteSelection();
    else if (arrow && editor.selection.size) editor.attempt(() => editor.nudge(arrow[0], arrow[1], event.shiftKey));
    else if (key === "Enter") editor.finishPen(true);
    else if (key === "Escape") { if (editor.pen) editor.finishPen(false); else editor.clearSelection(); }
    else if (key === "?") help.open();
    else return;
    event.preventDefault();
  }

  /** Command. Asks the browser to warn before the page closes while there is unsaved work (calls preventDefault on the event). */
  const beforeUnload = event => { if (editor.dirty) { event.preventDefault(); event.returnValue = ""; } };

  if (import.meta.env.DEV) window.__penguinEditor = editor;  // dev server only: the visual tests read the editor's state through it
</script>

<svelte:window onkeydown={onKey} onbeforeunload={beforeUnload} />

<div class="editor" class:inactive={!active}>
  <div class="theme-toolbar" aria-label="Editor bar">
    <div class="bar-slot sq-4 bar-dropdown">
      <Dropdown items={OPEN_ITEMS} bind:value={openValue} ariaLabel="Open" onchange={openAction}>
        {#snippet trigger()}<iconify-icon icon="mdi:folder-open-outline"></iconify-icon><span class="dropdown-value">Open</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
      </Dropdown>
    </div>
    <button class="theme-control" type="button" use:squares={{min: 2}} disabled={!hasFont} title="Save project (Ctrl+S)" onclick={save}>Save</button>
    <div class="bar-slot sq-4 bar-dropdown">
      <Dropdown items={EXPORT_ITEMS} bind:value={exportValue} ariaLabel="Export" onchange={exportAction}>
        {#snippet trigger()}<iconify-icon icon="mdi:export"></iconify-icon><span class="dropdown-value">Export</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
      </Dropdown>
    </div>
    <button class="icon-button theme-control" type="button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!editor.canUndo} onclick={() => editor.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!editor.canRedo} onclick={() => editor.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    {#if hasFont}
      <Field label="Family" value={familyOf(editor.doc)} number={false} mono={false} onchange={name => editor.attempt(() => editor.setFamily(name), "Could not rename the family")} />
    {/if}
    <div class="bar-fill"></div>
    <span class="bar-text counts"><span class="counts-text">{editor.busy || (hasFont ? `${editor.doc.glyphs.length} glyphs · ${pairCount.toLocaleString()} pairs · ${editor.dirty ? "unsaved changes" : "saved"}` : "No font open")}</span></span>
    <button class="icon-button theme-control" type="button" title="Shortcuts (?)" aria-label="Shortcuts" onclick={() => help.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
  </div>

  <div class="body">
    {#if hasFont}
      <SplitPane orientation="vertical" bind:splits={outer}>
        {#snippet children(row)}
          {#if row === 0}
            <SplitPane orientation="horizontal" bind:splits={inner}>
              {#snippet children(column)}
                {#if column === 0}<GlyphList />{:else if column === 1}<GlyphCanvas {active} />{:else}<Inspector />{/if}
              {/snippet}
            </SplitPane>
          {:else}
            <PreviewPane />
          {/if}
        {/snippet}
      </SplitPane>
    {:else}
      <div class="start">
        <p class="lede">Open a library font, a font file or a project, or start from nothing.</p>
        <div class="tiles">
          <button class="theme-control tile" type="button" onclick={() => openAction("library")}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon>Library font</button>
          <button class="theme-control tile" type="button" onclick={() => openAction("file")}><iconify-icon icon="mdi:file-outline"></iconify-icon>Font file</button>
          <button class="theme-control tile" type="button" onclick={() => openAction("new")}><iconify-icon icon="mdi:file-plus-outline"></iconify-icon>New font</button>
          <button class="theme-control tile" type="button" onclick={() => run(() => loadEditorDemo("edited-variant"), "Could not open the demo")}><iconify-icon icon="mdi:format-font"></iconify-icon>Alternates demo</button>
          <button class="theme-control tile" type="button" onclick={() => run(() => loadEditorDemo("from-scratch"), "Could not open the demo")}><iconify-icon icon="mdi:pen"></iconify-icon>From scratch demo</button>
        </div>
      </div>
    {/if}
    {#if editor.error}
      <div class="theme-toolbar error" role="alert">
        <span class="bar-text">{editor.error}</span>
        <div class="bar-fill"></div>
        <button class="icon-button theme-control" type="button" title="Dismiss" aria-label="Dismiss the message" onclick={() => editor.error = ""}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </div>
    {/if}
  </div>
</div>

<LibraryPicker bind:this={picker} onpick={(entry, key) => run(() => editor.openLibrary(entry, key), `Could not open ${entry.name}`)} />
<Prompt />
<Modal bind:this={help} title="Editor shortcuts" class="fit" cancel="Close">
  <ul class="shortcuts">
    {#each SHORTCUTS as shortcut (shortcut.text)}<li><KeyCombo keys={shortcut.keys} aliases={shortcut.aliases ?? []} /><span>{shortcut.text}</span></li>{/each}
  </ul>
</Modal>

<style>
  .editor { display: flex; flex-direction: column; min-height: var(--zero); }
  .body { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }
  .counts { flex: 0 1 auto; min-width: var(--zero); }  /* shrinks so a narrow window never pushes the Shortcuts button off screen; the fill before it absorbs text changes, so no control moves */
  .counts-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dropdown-value { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
  .bar-slot :global(.dd-trigger iconify-icon:last-child) { margin-left: auto; }
  .editor > :global(.theme-toolbar) :global(.field) { flex: none; width: var(--editor-family-width); }
  .error { position: absolute; left: var(--zero); right: var(--zero); bottom: var(--zero); z-index: var(--overlay-z-index); background: var(--panel); }
  .error .bar-text { color: var(--color-error); white-space: normal; }
  .start { height: var(--full); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-large); background: var(--canvas); }
  .lede { margin: var(--zero); color: var(--muted); }
  .tiles { display: flex; flex-wrap: wrap; gap: var(--space-large); justify-content: center; padding: var(--zero) var(--space-large); }
  .tile { flex-direction: column; justify-content: center; gap: var(--space-medium); width: var(--editor-tile); height: var(--editor-tile); }
  .tile iconify-icon { width: var(--editor-tile-icon); height: var(--editor-tile-icon); }
  .shortcuts { list-style: none; margin: var(--zero); padding: var(--zero); display: grid; grid-template-columns: auto auto; column-gap: var(--space-large); row-gap: var(--space-small); align-items: center; }
  .shortcuts li { display: contents; }
</style>
