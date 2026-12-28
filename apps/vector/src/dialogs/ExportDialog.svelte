<!-- Export: choose artboards, formats (SVG, PNG, PDF) and the PNG scale; one file downloads directly, several come as one zip. -->
<script module>
  /** What the dialog remembers for the session. picked: artboard ids, null until the first open. */
  const choice = $state({formats: ["png"], scale: 1, transparent: false, picked: null});
</script>

<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {editor} from "../editor/store.svelte.js";
  import {renderThumbnail} from "../io/png.js";
  import {stem} from "../io/files.js";
  import {FORMATS, SCALES, plannedFiles, pixelSize, exportArtboards} from "../io/export.js";

  const THUMBNAIL_PX = 160;  // twice the thumbnail cell's width: sharp on high-density screens
  const SCALE_ICONS = {1: "mdi:image-size-select-small", 2: "mdi:image-size-select-actual", 3: "mdi:image-size-select-large", 4: "mdi:arrow-expand-all"};
  const MULTIPLY = "\u00d7";

  let modal;
  let snapshot = $state.raw(editor.doc);  // the document as it was when the dialog opened: the dialog is modal, so it stays current
  let thumbs = $state({});  // artboard id → data: URL
  let busy = $state(false);
  let status = $state({kind: "info", text: ""});  // set while rendering or after an error; empty text shows the plan
  let generation = 0;  // identifies the open dialog: older thumbnail loops stop when it changes
  let cancelled = false;

  const boards = $derived(snapshot.artboards);
  const pickedIds = $derived(choice.picked ?? []);
  const picked = $derived(boards.filter(b => pickedIds.includes(b.id)));
  const docName = $derived(stem(editor.fileName));
  const plan = $derived(plannedFiles(docName, picked, choice.formats));
  const canExport = $derived(plan.length > 0 && !busy);
  const largest = $derived(picked.reduce((best, b) => (!best || b.w * b.h > best.w * best.h ? b : best), null));
  const sizeText = $derived.by(() => {
    if (!largest) return "\u2014";
    const {w, h} = choice.formats.includes("png") ? pixelSize(largest, choice.scale) : {w: Math.ceil(largest.w), h: Math.ceil(largest.h)};
    const same = picked.every(b => b.w === largest.w && b.h === largest.h);
    return `${same ? "" : "\u2264 "}${w} ${MULTIPLY} ${h} px`;
  });
  const filesText = $derived(plan.length > 1 ? `${plan.length} ${MULTIPLY} .zip` : plan.length ? `1 ${MULTIPLY} .${plan[0].format.ext}` : "\u2014");
  const planText = $derived(!plan.length ? (boards.length ? "Choose an artboard and a format." : "This document has no artboards.") : plan.length === 1 ? `Downloads ${plan[0].name}` : `Downloads ${docName}.zip with ${plan.length} files`);

  /** Command. Opens the dialog on the current document, with the last choices (every artboard the first time). */
  export async function open() {
    snapshot = editor.doc;
    const ids = snapshot.artboards.map(b => b.id);
    const kept = (choice.picked ?? []).filter(id => ids.includes(id));
    choice.picked = kept.length ? kept : ids;
    busy = false;
    cancelled = false;
    status = {kind: "info", text: ""};
    await tick();  // the Export button is enabled once the choices are drawn: the modal focuses it so Enter exports
    modal.open();
    loadThumbnails(snapshot);
  }

  /** Command. Shows an error in the dialog and the status bar. */
  function fail(error) {
    status = {kind: "error", text: error.message};
    editor.say(error.message, "error");
    console.error(error);
  }

  /** Command. Renders each artboard's thumbnail in turn (the dialog fills in as they arrive). */
  async function loadThumbnails(doc) {
    const mine = ++generation;
    thumbs = {};
    try {
      for (const board of doc.artboards) {
        const url = await renderThumbnail(doc, board, THUMBNAIL_PX);
        if (mine !== generation) return;
        thumbs[board.id] = url;
      }
    } catch (error) {
      fail(error);
    }
  }

  /** Command. The dialog closed (any way): stop rendering thumbnails and stop an export after its current file. */
  function closed() { generation++; cancelled = true; }

  /** Pure function. The list with id removed if it was in it, else with id added at the end. @example toggle(["a", "b"], "a") // ["b"]; toggle(["a"], "c") // ["a", "c"] */
  const toggle = (list, id) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  /** Command. Toggles whether an artboard is among the picked ones. */
  const toggleBoard = id => { choice.picked = toggle(pickedIds, id); };
  /** Command. Toggles whether a format is among the chosen export formats. */
  const toggleFormat = id => { choice.formats = toggle(choice.formats, id); };

  /** Command. Renders the chosen files and downloads them; the dialog closes when they are done. */
  async function run(event) {
    event.currentTarget.closest("dialog").querySelector("footer button").focus();  // Export is about to be disabled: focus stays in the dialog, on Cancel, so Escape still reaches it
    busy = true;
    cancelled = false;
    status = {kind: "info", text: "Starting\u2026"};
    try {
      const name = await exportArtboards(snapshot, docName, picked, {formats: [...choice.formats], scale: choice.scale, transparent: choice.transparent}, {
        onProgress: (i, total, file) => { status = {kind: "info", text: `Rendering ${i + 1} of ${total}: ${file}`}; },
        isCancelled: () => cancelled,
      });
      if (name) { editor.say(`Exported ${name}`); modal.close(); }
    } catch (error) {
      fail(error);
    } finally {
      busy = false;
    }
  }
</script>

<Modal bind:this={modal} title="Export" class="fit" onclose={closed}>
  <div class="content">
    <div class="theme-toolbar framed attached" role="toolbar" aria-label="Artboards">
      <span class="bar-label">Artboards</span>
      <div class="bar-fill"></div>
      <span class="joined-control bar-readout sq-2" aria-label="Chosen artboards">{picked.length} / {boards.length}</span>
      <button class="theme-control sq-2" type="button" disabled={busy} onclick={() => { choice.picked = boards.map(b => b.id); }}>All</button>
      <button class="theme-control sq-2" type="button" disabled={busy} onclick={() => { choice.picked = []; }}>None</button>
    </div>
    <div class="list" role="group" aria-label="Artboards to export">
      {#each boards as board (board.id)}
        {@const on = pickedIds.includes(board.id)}
        <button class="row" class:on type="button" aria-pressed={on} disabled={busy} onclick={() => toggleBoard(board.id)}>
          <span class="cell check"><iconify-icon icon={on ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon></span>
          <span class="cell thumb">{#if thumbs[board.id]}<img src={thumbs[board.id]} alt="" />{/if}</span>
          <span class="name">{board.name}</span>
          <span class="cell size">{board.w} {MULTIPLY} {board.h}</span>
        </button>
      {/each}
    </div>

    <div class="options">
      <div class="tiles">
        <h3>Format</h3>
        <div class="grid" role="group" aria-label="Formats">
          {#each FORMATS as f}
            {@const on = choice.formats.includes(f.id)}
            <button class="theme-control tile" class:chosen={on} type="button" aria-pressed={on} disabled={busy} onclick={() => toggleFormat(f.id)}><iconify-icon icon={f.icon}></iconify-icon><span>{f.label}</span></button>
          {/each}
          <button class="theme-control tile" class:chosen={choice.transparent} type="button" aria-pressed={choice.transparent} disabled={busy} onclick={() => { choice.transparent = !choice.transparent; }}><iconify-icon icon="mdi:checkerboard"></iconify-icon><span>Transparent</span></button>
        </div>
        <h3>PNG scale</h3>
        <div class="grid" role="group" aria-label="PNG scale">
          {#each SCALES as s}
            <button class="theme-control tile" class:chosen={choice.scale === s} type="button" aria-pressed={choice.scale === s} disabled={busy || !choice.formats.includes("png")} onclick={() => { choice.scale = s; }}><iconify-icon icon={SCALE_ICONS[s]}></iconify-icon><span>{s}x</span></button>
          {/each}
        </div>
      </div>
      <dl class="summary" aria-label="Output">
        <dt>Size</dt><dd>{sizeText}</dd>
        <dt>Files</dt><dd>{filesText}</dd>
      </dl>
    </div>

    <div class="theme-toolbar framed note" class:error={status.kind === "error" && status.text} role="status"><span class="bar-text">{status.text || planText}</span></div>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={!canExport} onclick={run}>{busy ? "Exporting\u2026" : "Export"}</button>{/snippet}
</Modal>

<style>
  .content {
    --tile: calc(2 * var(--toolbar-step) + var(--line-width));  /* a tile is two squares */
    --tiles-wide: 6;
    --pitch: calc(2 * var(--toolbar-step));  /* a list row is two squares: its lines lie on whole squares */
    --heading: calc(var(--toolbar-height) / 2);  /* a section heading is half a square */
    --rest: calc(var(--toolbar-step) + 2 * var(--space-large) + 2 * var(--heading) + 2 * var(--tile) + 2 * var(--toolbar-step) + var(--line-width));  /* everything but the list: header bar, two gaps, the options, the note */
    --window: calc(6 * var(--space-large) + var(--toolbar-height));  /* the dialog's padding, its footer and its margin to the window */
    width: calc(var(--tiles-wide) * var(--tile) + (var(--tiles-wide) - 1) * var(--space-large));
  }

  /* The artboard list: rows share one-pixel lines; the thumbnail, check and size cells are whole squares. The list shows up to
     five rows, fewer when the window is short, always a whole number of rows (rounded down) so no line falls between pixels. */
  .list { min-height: calc(var(--pitch) + var(--line-width)); max-height: calc(5 * var(--pitch) + var(--line-width)); max-height: calc(min(calc(5 * var(--pitch)), max(var(--pitch), round(down, calc(var(--modal-viewport-height) - var(--rest) - var(--window)), var(--pitch)))) + var(--line-width));  /* + the list's top line */ overflow-y: auto; border: var(--line-width) solid var(--line); border-bottom: var(--zero); margin-bottom: var(--space-large); }
  .row { display: flex; align-items: stretch; width: var(--full); height: var(--pitch); padding: var(--zero); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); text-align: left; cursor: pointer; }
  .row:hover:not(:disabled) { background: var(--hover); }
  .row:focus { outline: none; box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--strong-line); }
  .row:not(.on) .name { color: var(--muted); }
  .row:disabled { cursor: default; }
  .row:disabled > * { opacity: var(--disabled-ink); }
  .cell { display: grid; place-items: center; flex: none; min-width: var(--zero); }
  .check { width: var(--toolbar-step); border-right: var(--line-width) solid var(--line); color: var(--muted); }
  .row.on .check { color: var(--accent); }
  .thumb { width: calc(2 * var(--toolbar-step)); border-right: var(--line-width) solid var(--line); padding: var(--space-small); }
  .thumb img { max-width: var(--full); max-height: var(--full); display: block; }
  .name { flex: 1; align-self: center; min-width: var(--zero); padding: var(--zero) var(--space-medium); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .size { width: calc(3 * var(--toolbar-step)); border-left: var(--line-width) solid var(--line); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }

  /* Options: tiles on the left, what will happen on the right. */
  .options { display: flex; gap: var(--space-large); margin-bottom: var(--space-large); }
  .tiles { flex: none; }
  h3 { display: flex; align-items: center; height: var(--heading); margin: var(--zero); color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-weight: normal; }
  .grid { display: grid; grid-template-columns: repeat(4, var(--tile)); gap: var(--space-large); }
  .tile { flex-direction: column; justify-content: center; width: var(--tile); height: var(--tile); padding: var(--zero); text-transform: none; border: var(--line-width) solid var(--line); }
  .tile iconify-icon { color: var(--accent); font-size: var(--icon-size); }
  .tile:hover:not(:disabled), .tile:focus { border-color: var(--strong-line); outline: none; }
  .tile.chosen { border-color: var(--accent); background: var(--selection); }
  .tile:disabled { cursor: default; }
  .tile:disabled > * { opacity: var(--disabled-ink); }
  .summary { flex: 1; min-width: var(--zero); margin: var(--zero); padding: var(--space-medium); border: var(--line-width) solid var(--line); display: flex; flex-direction: column; justify-content: center; gap: var(--space-small); }
  .summary dt { color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .summary dd { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-code); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  /* One reserved box, two squares tall: what the export will download, progress, or the error (two lines: errors are sentences). */
  .note { width: var(--full); height: calc(2 * var(--toolbar-step) + var(--line-width)); }
  .note .bar-text { white-space: normal; overflow: visible; }
  .note.error .bar-text { color: var(--color-error); }
</style>
