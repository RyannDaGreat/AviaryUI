<!--
  Explorer (Finder on Pebble): browse the virtual disk. Back / Forward / Up, an address bar, a folder tree,
  large icons (with picture thumbnails), small icons, list and details views, sorting, selection, inline rename,
  cut / copy / paste, drag and drop, the bin with Restore and Empty, and context menus.
  Pebble opens each folder in a window of its own, as the classic spatial desktop did; Floe XB adds a task pane.
-->
<script>
  import {untrack, tick} from "svelte";
  import {BIN, joinPath, dirname, basename, isInside, nodeSize, formatSize} from "../../os/vfs.js";
  import {clipboard, typeName, iconName, displayName, sortNodes, crumbs, folderTree, formatDate} from "./explorer.svelte.js";

  let {os, win} = $props();

  const DRAG_TYPE = "application/x-retro-paths";
  const DISK_BYTES = 512 * 1024 * 1024;  // the simulated hard disk's size, for "available" (the virtual disk has no real limit)
  const GLYPHS = {  // 9x9 toolbar glyphs (SVG paths on a 9-unit grid), drawn in the text colour
    cut: "M2 0h1v4h1v1H3v1H1v2h2V6h1V5h1v1h1v2h2V6H6V5H5V4h1V0h1v4H6v1H5v1H4V5H3V4H2z",
    copy: "M0 0h5v1H1v5H0zM2 2h6v7H2zM3 3v5h4V3z", paste: "M3 0h3v1h2v8H1V1h2zM2 2v6h5V2H6v1H3V2z",
    delete: "M1 1h2l1.5 2L6 1h2L5.5 4.5 8 8H6L4.5 6 3 8H1l2.5-3.5z", info: "M4 1h1v1H4zM3 3h2v4h1v1H3V7h1V4H3z",
  };
  const spatial = untrack(() => os.def.shell === "menubar");
  const VIEWS = [{id: "large", label: "Lar&ge Icons"}, {id: "small", label: "S&mall Icons"}, {id: "list", label: "&List"}, {id: "details", label: "&Details"}];
  const SORTS = [{id: "name", label: "by &Name"}, {id: "type", label: "by &Type"}, {id: "size", label: "by Si&ze"}, {id: "date", label: "by &Date"}];

  untrack(() => { if (win.args.path && isInside(win.args.path, BIN)) os.fs.binItems(); });  // the bin folder exists from its first visit
  let path = $state(untrack(() => os.fs.read(win.args.path ?? "/")?.kind === "dir" ? win.args.path ?? "/" : "/"));
  let back = $state([]), forward = $state([]);
  let view = $state("large");
  let sortKey = $state("name");
  let selected = $state([]);
  let anchor = null;
  let renaming = $state(null), renameValue = $state(""), renameField = $state();
  let address = $state("");
  let showTree = $state(untrack(() => os.skin === "floe98"));
  let dropTarget = $state(null);
  let paneEl = $state();

  const inBin = $derived(isInside(path, BIN));
  const folder = $derived(os.fs.read(path));
  const items = $derived(folder?.kind === "dir" ? sortNodes(os.fs.list(path, {hidden: inBin}), sortKey, nodeSize) : []);
  const chosen = $derived(items.filter(node => selected.includes(node.name)));
  const title = $derived(path === "/" ? (spatial ? os.def.path.volume : `(${os.def.path.drive})`) : inBin ? binName() : basename(path));
  const tree = $derived(showTree ? folderTree(os.volume) : []);

  $effect(() => { if (!folder) path = "/"; });  // the folder was deleted or renamed under us
  $effect(() => { address = os.fs.display(path); });
  $effect(() => { os.setTitle(win, spatial || os.skin === "floe95" ? title : `${title} - ${os.appName("explorer")}`); });
  $effect(() => { os.patch(win, {icon: path === "/" ? "drive" : inBin ? (items.length ? "bin-full" : "bin-empty") : "folder-open"}); });

  /** Pure function. The bin's name on this system. */
  function binName() { return spatial ? "Trash" : "Waste Bin"; }

  /** Pure function. Full path of a node in this folder. */
  function full(node) { return joinPath(path, node.name); }

  /** Command. Shows an error message from a failed disk operation. */
  function fail(error) {
    os.alert({title: os.appName("explorer"), message: error.message, icon: "error", owner: win});
  }

  /** Command. Goes to a folder (pushing history), or on Pebble opens it in a new window. */
  function go(next, {record = true} = {}) {
    if (spatial && next !== path) return os.launch("explorer", {path: next});
    if (os.fs.read(next)?.kind !== "dir") return fail(new Error(`Cannot find ${os.fs.display(next)}.`));
    if (record && next !== path) { back = [...back, path]; forward = []; }
    path = next; selected = []; renaming = null;
  }

  /** Command. Back or forward through the history. */
  function travel(direction) {
    const from = direction < 0 ? back : forward;
    if (!from.length) return;
    const next = from.at(-1);
    if (direction < 0) { back = back.slice(0, -1); forward = [...forward, path]; }
    else { forward = forward.slice(0, -1); back = [...back, path]; }
    go(next, {record: false});
  }

  /** Command. Opens an item: folders navigate, files open in their program. */
  function activate(node) {
    if (inBin) return properties([node]);
    if (node.kind === "dir") go(full(node));
    else os.open(full(node));
  }

  /** Command. Click selection: plain replaces, Ctrl toggles, Shift extends from the last click. */
  function select(node, event) {
    if (renaming) commitRename();
    const names = items.map(item => item.name);
    if (event?.shiftKey && anchor !== null) {
      const [a, b] = [names.indexOf(anchor), names.indexOf(node.name)].sort((x, y) => x - y);
      selected = names.slice(a, b + 1);
    } else if (event?.ctrlKey || event?.metaKey) {
      selected = selected.includes(node.name) ? selected.filter(name => name !== node.name) : [...selected, node.name];
      anchor = node.name;
    } else {
      selected = [node.name];
      anchor = node.name;
    }
  }

  /** Command. Starts renaming the selected item inline. */
  async function startRename() {
    if (chosen.length !== 1 || inBin) return;
    renaming = chosen[0].name;
    renameValue = chosen[0].name;
    await tick();
    renameField?.focus();
    const dot = renameValue.lastIndexOf(".");
    renameField?.setSelectionRange(0, chosen[0].kind === "dir" || dot <= 0 ? renameValue.length : dot);
  }

  /** Command. Finishes an inline rename (errors show in a message box and keep the old name). */
  function commitRename() {
    const from = renaming;
    renaming = null;
    tick().then(() => paneEl?.focus({preventScroll: true}));  // the field is gone: keep the keyboard in this window
    if (!from || renameValue === from) return;
    try {
      os.fs.rename(joinPath(path, from), renameValue.trim());
      selected = [renameValue.trim()];
    } catch (error) { fail(error); }
  }

  /** Command. Deletes the selection: to the bin, or for good when already in the bin (after asking). */
  async function remove(nodes = chosen) {
    if (!nodes.length) return;
    const what = nodes.length === 1 ? `'${displayName(nodes[0])}'` : `these ${nodes.length} items`;
    const question = inBin ? `Are you sure you want to delete ${what} for good?` : `Are you sure you want to send ${what} to the ${binName()}?`;
    const answer = await os.alert({title: "Confirm Delete", message: question, icon: "question", buttons: ["Yes", "No"], owner: win});
    if (answer !== 0) return;
    try { for (const node of nodes) os.fs.remove(full(node)); }
    catch (error) { fail(error); }
    os.sound("bin");
    selected = [];
  }

  /** Command. Puts the selected bin items back where they came from. */
  function restore(nodes = chosen) {
    try { for (const node of nodes) os.fs.restore(full(node)); }
    catch (error) { fail(error); }
    selected = [];
  }

  /** Command. Empties the bin after asking. */
  async function emptyBin() {
    const count = os.fs.binItems().length;
    if (!count) return;
    const answer = await os.alert({title: `Empty ${binName()}`, message: `Delete all ${count} items in the ${binName()} for good?`, icon: "warning", buttons: ["Yes", "No"], owner: win});
    if (answer !== 0) return;
    os.fs.emptyBin();
    os.sound("bin");
  }

  /** Command. Copies or cuts the selection to the shared clipboard. */
  function toClipboard(cut) {
    if (chosen.length) clipboard.current = {paths: chosen.map(full), cut};
  }

  /** Command. Pastes the clipboard into this folder (moves after a cut). */
  function paste(into = path) {
    const clip = clipboard.current;
    if (!clip) return;
    try {
      for (const from of clip.paths) {
        if (!os.fs.exists(from)) continue;
        if (clip.cut) { if (dirname(from) !== into) os.fs.move(from, into); }
        else os.fs.copy(from, into);
      }
    } catch (error) { fail(error); }
    if (clip.cut) clipboard.current = null;
  }

  /** Command. New folder or text document here, then rename it. */
  async function create(kind) {
    try {
      const made = kind === "folder" ? os.fs.mkdir(path) : newTextFile();
      selected = [basename(made)];
      await tick();
      startRename();
    } catch (error) { fail(error); }
  }

  /** Command. Writes an empty "New Text Document.txt" (made unique) and returns its path. */
  function newTextFile() {
    const names = os.fs.list(path, {hidden: true}).map(node => node.name.toLowerCase());
    let name = "New Text Document.txt";
    for (let i = 2; names.includes(name.toLowerCase()); i++) name = `New Text Document (${i}).txt`;
    os.fs.write(joinPath(path, name), "");
    return joinPath(path, name);
  }

  /** Command. A Properties / Get Info box for nodes (or this folder). */
  function properties(nodes = chosen.length ? chosen : [folder]) {
    const size = nodes.reduce((sum, node) => sum + nodeSize(node), 0);
    const one = nodes.length === 1 ? nodes[0] : null;
    const lines = one
      ? [displayName(one) || title, "", `Type: ${typeName(one)}`, `Location: ${os.fs.display(one === folder ? dirname(path) : path)}`,
         `Size: ${formatSize(size)}`, ...(one.kind === "dir" ? [`Contains: ${one.children.length} items`] : []),
         `Created: ${formatDate(one.created)}`, `Modified: ${formatDate(one.modified)}`, ...(one.from ? [`Deleted from: ${os.fs.display(dirname(one.from))}`] : [])]
      : [`${nodes.length} items`, "", `Size: ${formatSize(size)}`];
    os.alert({title: one ? `${displayName(one) || title} Properties` : "Properties", message: lines.join("\n"), icon: "info", owner: win});
  }

  /** Command. Typed address: go there (or open the file). */
  function goAddress() {
    const typed = address.trim();
    const prefix = os.def.path.drive ? os.def.path.drive : `${os.def.path.volume}:`;
    const inner = "/" + typed.replace(prefix, "").split(/[\\:/]/).filter(Boolean).join("/");
    const node = os.fs.read(inner);
    if (!node) return fail(new Error(`Cannot find '${typed}'. Make sure the path is right.`));
    if (node.kind === "dir") go(inner); else os.open(inner);
  }

  // ---- drag and drop -------------------------------------------------------------------------------------------

  /** Command. Starts dragging the selection (or the pressed item). */
  function dragStart(event, node) {
    if (!selected.includes(node.name)) select(node);
    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(selected.map(name => joinPath(path, name))));
    event.dataTransfer.effectAllowed = "copyMove";
  }

  /** Command. Allows a drop of dragged items. */
  function dragOver(event, target) {
    if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = event.ctrlKey ? "copy" : "move";
    dropTarget = target;
  }

  /** Command. Drops dragged items into a folder (Ctrl copies). */
  function drop(event, into) {
    dropTarget = null;
    const raw = event.dataTransfer.getData(DRAG_TYPE);
    if (!raw) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      for (const from of JSON.parse(raw)) {
        if (from === into || dirname(from) === into) continue;
        if (isInside(into, BIN)) os.fs.remove(from);
        else if (event.ctrlKey) os.fs.copy(from, into);
        else os.fs.move(from, into);
      }
    } catch (error) { fail(error); }
  }

  // ---- menus ---------------------------------------------------------------------------------------------------

  const viewItems = $derived(VIEWS.map(each => ({label: each.label, radio: true, checked: view === each.id, action: () => view = each.id})));
  const sortItems = $derived(SORTS.map(each => ({label: each.label, radio: true, checked: sortKey === each.id, action: () => sortKey = each.id})));

  /** Pure function (of current state). The context menu for an item. */
  function itemMenu(node) {
    if (inBin) return [{label: "&Restore", action: () => restore()}, {label: "&Delete", action: () => remove()}, {sep: true}, {label: "P&roperties", action: () => properties()}];
    return [
      {label: "&Open", action: () => activate(node)},
      ...(node.kind === "file" && node.name.endsWith(".txt") ? [{label: `Edit in ${os.appName("jotter")}`, action: () => os.launch("jotter", {path: full(node)})}] : []),
      {sep: true},
      {label: "Cu&t", action: () => toClipboard(true)}, {label: "&Copy", action: () => toClipboard(false)},
      ...(node.kind === "dir" ? [{label: "&Paste", disabled: !clipboard.current, action: () => paste(full(node))}] : []),
      {sep: true},
      {label: "&Delete", action: () => remove()}, {label: "Rena&me", action: startRename},
      {sep: true},
      {label: "P&roperties", action: () => properties()},
    ];
  }

  /** Pure function (of current state). The context menu for the empty area of the folder. */
  function folderMenu() {
    if (inBin) return [{label: `&Empty ${binName()}`, action: emptyBin}, {label: "&Restore All", action: () => restore(items)}];
    return [
      {label: "&View", items: viewItems}, {label: "Arrange &Icons", items: sortItems},
      {sep: true},
      {label: "&Paste", disabled: !clipboard.current, action: () => paste()},
      {label: "Ne&w", items: [{label: "&Folder", icon: "folder", action: () => create("folder")}, {label: "&Text Document", icon: "doc-text", action: () => create("text")}]},
      {sep: true},
      {label: "P&roperties", action: () => properties([folder])},
    ];
  }

  /** Command. Right-click: select the item under the pointer and open its menu (or the folder's). */
  function context(event, node = null) {
    event.preventDefault();
    event.stopPropagation();
    if (node && !selected.includes(node.name)) select(node);
    if (!node) selected = [];
    const at = os.toScreen(event.clientX, event.clientY);
    os.openMenu(node ? itemMenu(node) : folderMenu(), at.x, at.y, {owner: win.id});
  }

  $effect(() => {
    const has = chosen.length > 0, clip = !!clipboard.current;
    os.setMenus(win, [
      {label: "&File", items: [
        {label: "&Open", disabled: chosen.length !== 1, action: () => activate(chosen[0])},
        {label: "Ne&w", items: [{label: "&Folder", icon: "folder", action: () => create("folder")}, {label: "&Text Document", icon: "doc-text", action: () => create("text")}], disabled: inBin},
        {sep: true},
        ...(inBin ? [{label: "&Restore", disabled: !has, action: () => restore()}, {label: `&Empty ${binName()}`, action: emptyBin}] : []),
        {label: spatial ? "Move to &Trash" : "&Delete", shortcut: spatial ? "Ctrl+Backspace" : "Del", disabled: !has, action: () => remove()},
        {label: "Rena&me", shortcut: "F2", disabled: chosen.length !== 1 || inBin, action: startRename},
        {label: spatial ? "Get &Info" : "P&roperties", shortcut: spatial ? "Ctrl+I" : "Alt+Enter", action: () => properties()},
        {sep: true},
        {label: spatial ? "&Close Window" : "&Close", shortcut: spatial ? "Ctrl+W" : undefined, action: () => os.close(win.id)},
      ]},
      {label: "&Edit", items: [
        {label: "Cu&t", shortcut: "Ctrl+X", disabled: !has || inBin, action: () => toClipboard(true)},
        {label: "&Copy", shortcut: "Ctrl+C", disabled: !has || inBin, action: () => toClipboard(false)},
        {label: "&Paste", shortcut: "Ctrl+V", disabled: !clip || inBin, action: () => paste()},
        {sep: true},
        {label: "Select &All", shortcut: "Ctrl+A", action: () => selected = items.map(node => node.name)},
        {label: "&Invert Selection", action: () => selected = items.map(node => node.name).filter(name => !selected.includes(name))},
      ]},
      {label: "&View", items: [
        ...(spatial ? [] : [{label: "&Folders", checked: showTree, action: () => showTree = !showTree}, {sep: true}]),
        ...viewItems, {sep: true}, {label: "Arrange &Icons", items: sortItems},
        ...(spatial ? [] : [{sep: true}, {label: "&Up One Level", shortcut: "Backspace", disabled: path === "/", action: () => go(dirname(path))}]),
      ]},
      ...(spatial ? [] : [{label: "&Go", items: [
        {label: "&Back", shortcut: "Alt+ArrowLeft", disabled: !back.length, action: () => travel(-1)},
        {label: "&Forward", shortcut: "Alt+ArrowRight", disabled: !forward.length, action: () => travel(1)},
        {label: "&Up One Level", disabled: path === "/", action: () => go(dirname(path))},
        {sep: true},
        ...["Desktop", "Documents", "Pictures", "Music"].map(name => ({label: name, icon: "folder", action: () => go(`/${name}`)})),
        {label: binName(), icon: "bin-empty", action: () => go(BIN)},
      ]}]),
      {label: "&Help", items: [{label: `&About ${os.appName("explorer")}`, action: () => os.alert({title: os.appName("explorer"), owner: win,
        message: `${os.appName("explorer")}\nBrowse, open, move and tidy the files on this computer.\n\nTip: drag items onto folders to move them; hold Ctrl to copy.`})}]},
    ]);
  });

  /** Command. Arrow keys move the selection; Enter opens. */
  function keydown(event) {
    if (renaming || event.target.closest("input")) return;
    const names = items.map(node => node.name);
    const at = names.indexOf(selected.at(-1));
    const step = {ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1}[event.key];
    if (step && names.length && !event.altKey) {
      event.preventDefault();
      const next = names[Math.max(0, Math.min(names.length - 1, at < 0 ? 0 : at + step))];
      selected = [next]; anchor = next;
    } else if (event.key === "Enter" && chosen.length === 1) { event.preventDefault(); activate(chosen[0]); }
  }

  const freeSpace = $derived(formatSize(Math.max(0, DISK_BYTES - nodeSize(os.volume))));
</script>

{#snippet glyph(name)}<svg class="glyph" viewBox="0 0 9 9" aria-hidden="true"><path d={GLYPHS[name]} fill="currentColor" /></svg>{/snippet}

{#snippet label(node)}
  {#if renaming === node.name}
    <input class="rename" bind:this={renameField} bind:value={renameValue} aria-label="New name"
      onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); commitRename(); } if (event.key === "Escape") { event.stopPropagation(); renaming = null; } }}
      onblur={commitRename} onclick={event => event.stopPropagation()} ondblclick={event => event.stopPropagation()} />
  {:else}
    <span class="name">{displayName(node)}</span>
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions (arrow keys and Enter for the item list; every item is also clickable) -->
<div class={["explorer", `skin-${os.skin}`, {spatial}]} onkeydown={keydown}>
  {#if !spatial}
    <div class="r-toolbar bar">
      <button type="button" class="r-tool" data-tip="Back" aria-label="Back" disabled={!back.length} onclick={() => travel(-1)}>◀ Back</button>
      <button type="button" class="r-tool" data-tip="Forward" aria-label="Forward" disabled={!forward.length} onclick={() => travel(1)}>▶</button>
      <button type="button" class="r-tool" data-tip="Up One Level" aria-label="Up one level" disabled={path === "/"} onclick={() => go(dirname(path))}><img src={os.icon("folder", 16)} alt="" />↑</button>
      <span class="r-sep vertical" aria-hidden="true"></span>
      {#if !inBin}<!-- the bin cannot cut, copy or paste: its toolbar has Restore and Empty instead -->
        <button type="button" class="r-tool" data-tip="Cut" aria-label="Cut" disabled={!chosen.length} onclick={() => toClipboard(true)}>{@render glyph("cut")}</button>
        <button type="button" class="r-tool" data-tip="Copy" aria-label="Copy" disabled={!chosen.length} onclick={() => toClipboard(false)}>{@render glyph("copy")}</button>
        <button type="button" class="r-tool" data-tip="Paste" aria-label="Paste" disabled={!clipboard.current} onclick={() => paste()}>{@render glyph("paste")}</button>
      {/if}
      <button type="button" class="r-tool" data-tip="Delete" aria-label="Delete" disabled={!chosen.length} onclick={() => remove()}>{@render glyph("delete")}</button>
      <button type="button" class="r-tool" data-tip="Properties" aria-label="Properties" onclick={() => properties()}>{@render glyph("info")}</button>
      <span class="r-sep vertical" aria-hidden="true"></span>
      <select class="r-select views" value={view} aria-label="View" onchange={event => view = event.currentTarget.value}>
        {#each VIEWS as each}<option value={each.id}>{each.label.replace("&", "")}</option>{/each}
      </select>
      {#if inBin}
        <span class="r-sep vertical" aria-hidden="true"></span>
        <button type="button" class="r-btn" disabled={!chosen.length} onclick={() => restore()}>Restore</button>
        <button type="button" class="r-btn" disabled={!items.length} onclick={emptyBin}>Empty {binName()}</button>
      {/if}
    </div>
    <div class="r-toolbar bar address-bar">
      <span class="address-label">Address</span>
      <img src={os.icon(path === "/" ? "drive" : inBin ? "bin-empty" : "folder-open", 16)} alt="" />
      <input class="r-field address" bind:value={address} aria-label="Address" onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); goAddress(); } }} />
      <button type="button" class="r-btn go" onclick={goAddress}>Go</button>
    </div>
  {:else}
    <div class="finder-head">{items.length} item{items.length === 1 ? "" : "s"}<span class="fill"></span>{freeSpace} available</div>
  {/if}
  <div class="main">
    {#if showTree && !spatial}
      <div class="tree r-list" role="tree" aria-label="Folders">
        {#each tree as entry (entry.path)}
          <div class={["r-item", "node", {sel: entry.path === path, drop: dropTarget === entry.path}]} role="treeitem" aria-selected={entry.path === path} tabindex="-1"
            style="padding-left:calc({entry.depth} * var(--indent) + var(--gap))" onclick={() => go(entry.path)} onkeydown={event => { if (event.key === "Enter") go(entry.path); }}
            ondragover={event => dragOver(event, entry.path)} ondragleave={() => dropTarget = null} ondrop={event => drop(event, entry.path)}>
            <img src={os.icon(entry.path === "/" ? "drive" : entry.path === path ? "folder-open" : "folder", 16)} alt="" /><span>{entry.path === "/" ? os.fs.display("/") : entry.name}</span>
          </div>
        {/each}
      </div>
    {:else if os.skin === "floexb" && !inBin}
      <div class="tasks">
        <section class="task-box"><h3>File and Folder Tasks</h3>
          <button type="button" class="r-link" onclick={() => create("folder")}>Make a new folder</button>
          {#if chosen.length === 1}<button type="button" class="r-link" onclick={startRename}>Rename this {chosen[0].kind === "dir" ? "folder" : "file"}</button>{/if}
          {#if chosen.length}<button type="button" class="r-link" onclick={() => remove()}>Delete the selected items</button>{/if}
        </section>
        <section class="task-box"><h3>Other Places</h3>
          {#each ["Desktop", "Documents", "Pictures", "Music"] as name}<button type="button" class="r-link" onclick={() => go(`/${name}`)}>{name}</button>{/each}
          <button type="button" class="r-link" onclick={() => go("/")}>My Machine</button>
        </section>
        <section class="task-box"><h3>Details</h3>
          <p>{chosen.length === 1 ? displayName(chosen[0]) : title}</p>
          <p class="muted">{chosen.length === 1 ? `${typeName(chosen[0])} · ${formatSize(nodeSize(chosen[0]))}` : `${items.length} items`}</p>
        </section>
      </div>
    {/if}
    <!-- svelte-ignore a11y_click_events_have_key_events (a click on empty space clears the selection; keys are handled on the explorer root) -->
    <div class={["pane", "r-list", `view-${view}`, {drop: dropTarget === path}]} role="listbox" aria-label={title} aria-multiselectable="true" tabindex="-1" bind:this={paneEl}
      onclick={event => { if (event.target === event.currentTarget) { selected = []; if (renaming) commitRename(); } }}
      oncontextmenu={event => context(event)} ondragover={event => dragOver(event, path)} ondragleave={() => dropTarget = null} ondrop={event => drop(event, path)}>
      {#if view === "details"}
        <div class="details-head">
          {#each [["name", "Name"], ["size", "Size"], ["type", "Type"], ["date", inBin ? "Deleted from" : "Modified"]] as [key, text]}
            <button type="button" class="r-btn head" onclick={() => sortKey = key}>{text}{sortKey === key ? " ▾" : ""}</button>
          {/each}
        </div>
      {/if}
      {#each items as node (node.name)}
        {const isSel = $derived(selected.includes(node.name))}
        <!-- svelte-ignore a11y_click_events_have_key_events (arrow keys and Enter are handled once on the explorer root) -->
        <div class={["item", {sel: isSel, cut: clipboard.current?.cut && clipboard.current.paths.includes(full(node)), drop: dropTarget === full(node)}]}
          role="option" aria-selected={isSel} tabindex="-1" draggable={renaming !== node.name}
          onclick={event => { if (isSel && chosen.length === 1 && !event.ctrlKey && !event.shiftKey && renaming === null && event.detail === 1) { setTimeout(() => { if (selected.length === 1 && selected[0] === node.name && renaming === null && !os.popup) startRename(); }, 600); } select(node, event); }}
          ondblclick={() => activate(node)} oncontextmenu={event => context(event, node)}
          ondragstart={event => dragStart(event, node)} ondragover={node.kind === "dir" ? event => dragOver(event, full(node)) : undefined}
          ondragleave={() => dropTarget = null} ondrop={node.kind === "dir" ? event => drop(event, full(node)) : undefined}>
          {#if view === "large" && node.data?.startsWith?.("data:image")}
            <img class="thumb" src={node.data} alt="" />
          {:else}
            <img class="icon" src={os.icon(iconName(node, os.apps), view === "large" ? 32 : 16)} alt="" />
          {/if}
          {@render label(node)}
          {#if view === "details"}
            <span class="col size">{node.kind === "dir" ? "" : formatSize(nodeSize(node))}</span>
            <span class="col type">{typeName(node)}</span>
            <span class="col date">{inBin && node.from ? os.fs.display(dirname(node.from)) : formatDate(node.modified)}</span>
          {/if}
        </div>
      {:else}
        <div class="empty">{inBin ? `The ${binName()} is empty.` : "This folder is empty."}</div>
      {/each}
    </div>
  </div>
  {#if !spatial}
    <div class="r-statusbar">
      <span class="r-status">{chosen.length ? `${chosen.length} object(s) selected` : `${items.length} object(s)`}</span>
      <span class="r-status size">{formatSize((chosen.length ? chosen : items).reduce((sum, node) => sum + nodeSize(node), 0))}</span>
    </div>
  {/if}
</div>

<style>
  .explorer {
    --gap: 4px; --tree-w: 160px; --task-w: 170px; --indent: 14px; --large-w: 76px; --large-h: 70px; --small-w: 150px; --list-w: 180px;
    --thumb: 32px; --col-size: 64px; --col-type: 96px; --col-date: 116px; --name-min: 140px; --details-min: 450px; --address-label-w: 48px; --views-w: 100px; --go-w: 40px; --glyph: 9px;
    /* the XB task pane is shaded from the title colour, so colour schemes recolour it */
    --task-blue: color-mix(in srgb, var(--r-title-a), #c0c0d8 45%); --task-ink: color-mix(in srgb, var(--r-title-a), #000 15%);
    --task-head: linear-gradient(90deg, #fff, color-mix(in srgb, var(--r-title-a), #fff 78%));
    --task-bg: linear-gradient(color-mix(in srgb, var(--r-title-a), #fff 48%), color-mix(in srgb, var(--r-title-a), #b0b0d0 45%));
    display: flex; flex-direction: column; height: 100%; background: var(--r-face);
  }
  .bar { gap: var(--gap); overflow: hidden; }
  .bar > * { flex: none; }  /* a narrow window clips the toolbar's end instead of squeezing its buttons */
  .bar > .address { flex: 1; }
  .r-sep.vertical { width: 2px; height: 20px; margin: 0 var(--gap); box-shadow: inset 1px 0 var(--r-shadow), inset -1px 0 var(--r-light); }
  .r-tool img, .item img.icon, .node img { image-rendering: pixelated; }
  .glyph { width: var(--glyph); height: var(--glyph); display: block; shape-rendering: crispEdges; }
  .views { width: var(--views-w); }
  .address-label { width: var(--address-label-w); }
  .address { flex: 1; min-width: 0; }
  .go { min-width: var(--go-w); padding: 0 var(--gap); }
  .finder-head { display: flex; padding: var(--gap) 8px; border-bottom: 1px solid var(--r-dark); background: var(--r-window); color: var(--r-window-text); flex: none; }
  .fill { flex: 1; }
  .main { flex: 1; min-height: 0; display: flex; gap: 2px; }
  .tree { width: var(--tree-w); flex: none; }
  .node { display: flex; align-items: center; gap: var(--gap); cursor: default; }
  .pane { flex: 1; min-width: 0; position: relative; }
  .pane.drop, .node.drop, .item.drop { outline: 1px dotted var(--r-window-text); outline-offset: -2px; }
  .view-large { display: flex; flex-wrap: wrap; align-content: flex-start; gap: var(--gap); padding: var(--gap); }
  .view-small { display: flex; flex-wrap: wrap; align-content: flex-start; padding: var(--gap); }
  .view-list { display: flex; flex-flow: column wrap; align-content: flex-start; padding: var(--gap); overflow-x: auto; overflow-y: hidden; }
  .view-details { display: flex; flex-direction: column; }
  .view-details .item, .details-head { min-width: var(--details-min); }
  .view-details .name { min-width: var(--name-min); }
  .item { display: flex; align-items: center; gap: var(--gap); cursor: default; }
  .view-large .item { width: var(--large-w); min-height: var(--large-h); flex-direction: column; justify-content: flex-start; text-align: center; padding-top: var(--gap); }
  .view-small .item { width: var(--small-w); }
  .view-list .item { width: var(--list-w); }
  .view-details .item { padding: 1px var(--gap); }
  .thumb { width: var(--thumb); height: var(--thumb); object-fit: contain; border: 1px solid var(--r-shadow); background: var(--r-window); }
  .name { padding: 0 2px; overflow: hidden; text-overflow: ellipsis; }
  .view-large .name { word-break: break-word; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; }
  .view-small .name, .view-list .name, .view-details .name { white-space: nowrap; flex: 1; min-width: 0; }
  .item.sel .name { background: var(--r-select); color: var(--r-select-text); }
  .item.sel img { filter: brightness(0.7) sepia(1) hue-rotate(190deg) saturate(3); }
  .item.cut img { opacity: 0.5; }
  .rename { width: 100%; font: inherit; padding: 0 1px; border: 1px solid var(--r-dark); background: var(--r-window); color: var(--r-window-text); }
  .details-head { display: flex; position: sticky; top: 0; z-index: 1; }
  .details-head .head { flex: none; text-align: left; padding: 0 var(--gap); min-height: 0; height: 18px; }
  .details-head .head:first-child { flex: 1; min-width: calc(var(--name-min) + var(--thumb)); }
  .head:nth-child(2) { width: var(--col-size); } .head:nth-child(3) { width: var(--col-type); } .head:nth-child(4) { width: var(--col-date); }
  .col { flex: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-left: var(--gap); }
  .size { width: var(--col-size); text-align: right; padding-right: var(--gap); } .type { width: var(--col-type); } .date { width: var(--col-date); }
  .empty { padding: 8px; opacity: 0.7; }
  .r-statusbar .size { flex: none; width: var(--col-type); }
  .tasks { width: var(--task-w); flex: none; overflow: auto; padding: 8px; display: flex; flex-direction: column; gap: 10px; background: var(--task-bg); }
  .task-box { background: #d6dff7; border-radius: 3px 3px 0 0; overflow: hidden; display: flex; flex-direction: column; padding-bottom: 6px; }
  .task-box h3 { margin: 0 0 4px; padding: 4px 8px; font-size: 1em; color: var(--task-ink); background: var(--task-head); }
  .task-box .r-link { text-align: left; padding: 2px 10px; color: var(--task-ink); text-decoration: none; }
  .task-box .r-link:hover { text-decoration: underline; }
  .task-box p { margin: 0; padding: 0 10px; }
  .muted { opacity: 0.75; }
</style>
