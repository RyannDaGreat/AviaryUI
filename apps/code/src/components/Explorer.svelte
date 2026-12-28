<!--
  Explorer — the workspace's file tree. Click to open, arrows to move, Enter to open or rename, F2 to rename, Delete to
  delete; right-click for the file menu; drag a row onto a folder to move it. Rename and "new" use an inline name field.
-->
<script>
  import {tick} from "svelte";
  import FileIcon from "./FileIcon.svelte";
  import ContextMenu from "./ContextMenu.svelte";
  import {vfs, workspace} from "../lib/workspace.svelte.js";
  import {dirty} from "../lib/editor/buffers.svelte.js";
  import {layout, activeTab, openFile} from "../lib/layout.svelte.js";
  import {ui} from "../lib/ui.svelte.js";
  import {treeRows, ancestors} from "../lib/tree.js";
  import {isInside, dirname} from "../lib/paths.js";
  import {startNew, commitNew, renamePath, movePath, duplicatePath, deletePath, downloadPath, reveal} from "../lib/file-ops.js";
  import {reportError, attempt} from "../lib/notify.svelte.js";
  import {fileRole} from "../lib/editor/languages.js";
  import {runInTerminal, shellPath} from "../lib/app-commands.js";
  import {openTab} from "../lib/layout.svelte.js";

  const MOVE_TYPE = "application/x-penguin-path";
  let menu = $state(null), tree, dropTarget = $state("");

  const rows = $derived.by(() => {
    void vfs.version;
    const base = treeRows(dir => vfs.list(dir), ui.expanded);
    const [kind, dir] = ui.renaming.startsWith("new-") ? [ui.renaming.slice(4, ui.renaming.indexOf(":")), ui.renaming.slice(ui.renaming.indexOf(":") + 1)] : [];
    if (!kind) return base;
    const at = dir === "/" ? -1 : base.findIndex(row => row.path === dir);
    const depth = dir === "/" ? 0 : base[at].depth + 1;
    return [...base.slice(0, at + 1), {path: `new:${dir}`, name: "", kind: kind === "folder" ? "dir" : "file", depth, isNew: true, dir, newKind: kind}, ...base.slice(at + 1)];
  });
  const dirtyDirs = $derived(new Set(Object.keys(dirty).flatMap(path => ancestors(path))));
  const currentPath = $derived(activeTab()?.kind === "file" ? activeTab().path : "");

  // The file open in the editor is shown in the tree.
  $effect(() => { if (currentPath && vfs.isFile(currentPath)) { for (const dir of ancestors(currentPath)) ui.expanded.add(dir); } });

  /** Command. Focus an inline name field with its stem selected (the extension stays outside the selection). */
  function focusName(input) {
    input.focus();
    const dot = input.value.lastIndexOf(".");
    input.setSelectionRange(0, dot > 0 ? dot : input.value.length);
  }

  /** Command. Finish an inline name edit: apply on Enter or blur, cancel on Escape; a bad name is shown and the field stays. */
  function finish(row, input, apply) {
    if (!apply) { ui.renaming = ""; return; }
    try {
      if (row.isNew) { if (input.value.trim()) commitNew(row.newKind, row.dir, input.value); else ui.renaming = ""; }
      else renamePath(row.path, input.value);
    } catch (error) { reportError(error, "Name"); input.focus(); }
  }

  /** Command. Click a row: select it; a file opens, a folder opens or closes. */
  function click(row, event) {
    ui.selected = row.path;
    if (row.kind === "dir") { if (ui.expanded.has(row.path)) ui.expanded.delete(row.path); else ui.expanded.add(row.path); }
    else openFile(row.path, event.altKey ? {group: "side"} : undefined);
  }

  /** Command. Keyboard on the tree. */
  function key(event) {
    if (ui.renaming) return;
    const list = rows.filter(row => !row.isNew), at = list.findIndex(row => row.path === ui.selected), row = list[at];
    const select = next => { if (next) { ui.selected = next.path; tick().then(() => tree.querySelector(`[data-path="${CSS.escape(next.path)}"]`)?.scrollIntoView({block: "nearest"})); } };
    if (event.key === "ArrowDown") { event.preventDefault(); select(list[Math.min(list.length - 1, at + 1)]); }
    else if (event.key === "ArrowUp") { event.preventDefault(); select(list[Math.max(0, at - 1)]); }
    else if (event.key === "ArrowRight" && row?.kind === "dir") { event.preventDefault(); if (ui.expanded.has(row.path)) select(list[at + 1]); else ui.expanded.add(row.path); }
    else if (event.key === "ArrowLeft" && row) { event.preventDefault(); if (row.kind === "dir" && ui.expanded.has(row.path)) ui.expanded.delete(row.path); else select(list.find(item => item.path === dirname(row.path))); }
    else if (event.key === "Enter" && row) { event.preventDefault(); click(row, event); }
    else if (event.key === "F2" && row) { event.preventDefault(); ui.renaming = row.path; }
    else if (event.key === "Delete" && row) { event.preventDefault(); attempt("Delete", () => deletePath(row.path)); }
  }

  /** Query. The right-click menu rows of a tree row (or the empty area when `row` is null). */
  function menuItems(row) {
    const dir = !row ? "/" : row.kind === "dir" ? row.path : dirname(row.path);
    const items = [
      {label: "New File", run: () => startNew("file", dir)},
      {label: "New Folder", run: () => startNew("folder", dir)},
    ];
    if (!row) return items;
    const run = fileRole(row.path) === "run" && row.kind === "file";
    return [
      ...(row.kind === "file" ? [{label: "Open", run: () => openFile(row.path)}, {label: "Open to the Side", run: () => openFile(row.path, {group: "side"})}] : []),
      ...(run ? [{label: "Run", hint: "F5", run: () => attempt("Run", () => runInTerminal(`run ${shellPath(row.path)}`))}] : []),
      ...(fileRole(row.path) === "html" ? [{label: "Live Preview", run: () => openTab({kind: "preview", path: row.path}, {group: "side"})}] : []),
      ...(fileRole(row.path) === "markdown" ? [{label: "Markdown Preview", run: () => openTab({kind: "markdown", path: row.path}, {group: "side"})}] : []),
      ...items.map((item, at) => (at === 0 ? {...item, divider: true} : item)),
      {label: "Rename", hint: "F2", divider: true, run: () => { ui.renaming = row.path; }},
      {label: "Duplicate", run: () => duplicatePath(row.path)},
      {label: "Download", run: () => attempt("Download", () => downloadPath(row.path))},
      {label: "Delete", hint: "Del", divider: true, run: () => attempt("Delete", () => deletePath(row.path))},
    ];
  }

  /** Command. Open the context menu at the pointer (of a row, or the empty area). */
  function contextMenu(event, row) {
    event.preventDefault();
    event.stopPropagation();
    if (row) ui.selected = row.path;
    menu = {x: event.clientX, y: event.clientY, items: menuItems(row)};
  }

  /** Command. Drop on a folder row (or the empty area = the root): move a dragged tree item there. */
  function drop(event, dir) {
    dropTarget = "";
    const path = event.dataTransfer.getData(MOVE_TYPE);
    if (!path) return;  // files from the computer are handled by the window's drop handler
    event.preventDefault();
    event.stopPropagation();
    try { movePath(path, dir); } catch (error) { reportError(error, "Move"); }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the tree takes keys and right-clicks; its rows are the items) -->
<div class="tree" role="tree" tabindex="0" aria-label="Files" bind:this={tree} onkeydown={key} oncontextmenu={event => contextMenu(event, null)}
  ondragover={event => { if (event.dataTransfer.types.includes(MOVE_TYPE)) { event.preventDefault(); dropTarget = "/"; } }} ondrop={event => drop(event, "/")} class:drop-root={dropTarget === "/"}>
  {#each rows as row (row.path)}
    {@const open = row.kind === "dir" && ui.expanded.has(row.path)}
    <div class="row" role="treeitem" tabindex="-1" aria-selected={ui.selected === row.path} aria-expanded={row.kind === "dir" ? open : undefined} aria-level={row.depth + 1}
      class:selected={ui.selected === row.path} class:current={row.path === currentPath} class:drop={dropTarget === row.path} style:--depth={row.depth} data-path={row.path}
      draggable={!row.isNew && ui.renaming !== row.path} ondragstart={event => { event.dataTransfer.setData(MOVE_TYPE, row.path); event.dataTransfer.effectAllowed = "move"; }}
      ondragover={event => { if (event.dataTransfer.types.includes(MOVE_TYPE)) { event.preventDefault(); event.stopPropagation(); dropTarget = row.kind === "dir" ? row.path : dirname(row.path); } }}
      ondrop={event => drop(event, row.kind === "dir" ? row.path : dirname(row.path))}
      onclick={event => { if (!row.isNew && ui.renaming !== row.path) click(row, event); }} oncontextmenu={event => { if (!row.isNew) contextMenu(event, row); }} onkeydown={() => {}}>
      <span class="twisty">{#if row.kind === "dir"}<iconify-icon icon={open ? "mdi:chevron-down" : "mdi:chevron-right"}></iconify-icon>{/if}</span>
      <FileIcon path={row.path} kind={row.kind} {open} />
      {#if row.isNew || ui.renaming === row.path}
        <input class="name-field" value={row.name} aria-label={row.isNew ? "New name" : "Rename"} use:focusName
          onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") finish(row, event.currentTarget, true); else if (event.key === "Escape") finish(row, event.currentTarget, false); }}
          onblur={event => finish(row, event.currentTarget, event.currentTarget.isConnected && ui.renaming !== "")} />
      {:else}
        <span class="name">{row.name}</span>
        {#if row.kind === "file" && dirty[row.path]}<span class="dot" title="Unsaved"></span>{:else if row.kind === "dir" && !open && dirtyDirs.has(row.path)}<span class="dot" title="Unsaved inside"></span>{/if}
      {/if}
    </div>
  {/each}
  {#if !rows.length}
    <div class="empty">
      <p>{workspace.name || "This project"} has no files yet.</p>
      <button type="button" class="theme-control" onclick={() => startNew("file", "/")}>New file</button>
    </div>
  {/if}
</div>

{#if menu}<ContextMenu {...menu} onclose={() => { menu = null; }} />{/if}

<style>
  .tree { height: 100%; overflow: auto; outline: none; padding: var(--zero); }
  .tree.drop-root { box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--menu-row-height); padding: var(--zero) var(--space-small) var(--zero) calc(var(--space-small) + var(--depth) * var(--tree-indent)); cursor: pointer; white-space: nowrap; user-select: none; }
  .row:hover { background: var(--hover); }
  .row.selected { background: var(--selection); }
  .tree:focus-within .row.selected { background: color-mix(in srgb, var(--selection) 70%, var(--accent)); }  /* the focused tree's selected row is a little stronger: the same on mouse and keyboard */
  .row.current .name { color: var(--accent); }
  .row.drop { background: var(--hover); box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }
  .twisty { flex: none; width: var(--icon-size); display: inline-flex; color: var(--muted); }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .dot { flex: none; width: var(--dot-size); height: var(--dot-size); border-radius: 50%; background: var(--color-modified); }
  .name-field { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); outline: none; background: var(--background); color: var(--text); font: inherit; box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); padding: var(--zero) var(--space-small); }
  .empty { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-medium); padding: var(--space-large); color: var(--muted); }
  .empty p { margin: var(--zero); }
</style>
