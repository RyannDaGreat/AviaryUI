<!--
  The Open / Save As dialog (os.pickFile). Browse folders of the virtual disk, pick a file or type a name.
  Resolves the pickFile promise with the chosen path, or null on Cancel (the machine resolves cancelValue on close).
  Each system gets its period layout: the 95-style common dialog on Floe 95 / 98, the same with a places bar on
  Floe XB, and the classic-Mac-style standard file dialog (folder pop-up, list, Eject / Desktop buttons) on Pebble.
  The window is content-sized (autoSize), so each layout sets its own size here.
-->
<script>
  import {untrack, tick} from "svelte";
  import {joinPath, dirname, splitPath, fileType} from "../../os/vfs.js";

  let {os, win} = $props();
  const {mode, types, resolve} = untrack(() => win.args);
  const layout = untrack(() => os.skin === "pebble" ? "pebble" : os.skin === "floexb" ? "xb" : "classic");
  const PLACES = [  // the XB places bar: [label, icon, folder]
    ["Desktop", "desktop", "/Desktop"], ["My Documents", "documents", "/Documents"], ["My Machine", "computer", "/"]];

  let dir = $state(untrack(() => os.fs.read(win.args.dir)?.kind === "dir" ? win.args.dir : "/"));
  let name = $state(untrack(() => win.args.name ?? ""));
  let showAll = $state(false);
  let selected = $state(null);
  let nameField = $state(), list = $state(), popupButton = $state();

  const entries = $derived(os.fs.list(dir)
    .filter(node => node.kind === "dir" || showAll || !types || types.includes(fileType(node)))
    .toSorted((a, b) => (a.kind === "dir") !== (b.kind === "dir") ? (a.kind === "dir" ? -1 : 1) : a.name.localeCompare(b.name)));
  const ancestors = $derived(splitPath(dir).map((_, i, names) => "/" + names.slice(0, i + 1).join("/")));
  const selectedNode = $derived(entries.find(node => node.name === selected) ?? null);
  const volumeName = $derived(os.fs.display("/").replace(/[:\\]+$/, ""));  // "Pebble HD", "C"
  const dirName = $derived(dir === "/" ? volumeName : splitPath(dir).at(-1));
  // Pebble's Save button reads "Open" while a folder is selected in the list, as the period dialog did
  const opensFolder = $derived(layout === "pebble" && mode === "save" && selectedNode?.kind === "dir");

  /** Pure function. Icon name for a node. Example: iconFor({kind: "dir"}) // "folder" */
  function iconFor(node) {
    const type = fileType(node);
    return type === "folder" ? "folder" : ["text", "image", "tune", "page", "link"].includes(type) ? `doc-${type}` : "doc-unknown";
  }

  /** Command. Answers the dialog and closes it. */
  function finish(path) {
    resolve(path);
    os.close(win.id);
  }

  /** Command. Opens a folder in the list. */
  function enter(path) {
    dir = path; selected = null;
  }

  /** Command. A click in the list selects; a file's name goes into the name field. */
  function pick(node) {
    if (layout === "pebble" && mode === "save" && node.kind === "file") return;  // dimmed: Save lists files only for reference
    selected = node.name;
    if (node.kind === "file") name = node.name;
  }

  /** Command. Double-click: enter a folder or choose a file. */
  function activate(node) {
    if (node.kind === "dir") return enter(joinPath(dir, node.name));
    if (layout === "pebble" && mode === "save") return;
    name = node.name;
    accept();
  }

  /** Command. The main button: open or save the typed name (asking before replacing a file). */
  async function accept() {
    if (selectedNode?.kind === "dir" && (mode === "open" || opensFolder)) return enter(joinPath(dir, selectedNode.name));
    const typed = name.trim();
    if (!typed) return nameField?.focus();
    const path = typed.startsWith("/") ? typed : joinPath(dir, typed);
    const node = os.fs.read(path);
    if (node?.kind === "dir") { enter(path); name = ""; return; }
    if (mode === "open") {
      if (!node) return os.alert({title: win.title, message: `${typed}\nFile not found.\nCheck the file name and try again.`, icon: "warning", owner: win});
      return finish(path);
    }
    if (node) {
      const message = layout === "pebble" ? `Replace existing "${typed}"?` : `${typed} already exists.\nDo you want to replace it?`;
      const answer = await os.alert({title: win.title, message, icon: "warning", buttons: layout === "pebble" ? ["Replace", "Cancel"] : ["Yes", "No"], owner: win});
      if (answer !== 0) return;
    }
    finish(path);
  }

  /** Command. Makes a new folder here and selects it. */
  function newFolder() {
    const path = os.fs.mkdir(dir);
    selected = splitPath(path).at(-1);
  }

  /** Command. Arrow keys move the selection in the list; Enter opens it. */
  function listKey(event) {
    const usable = entries.filter(node => !(layout === "pebble" && mode === "save" && node.kind === "file"));
    const at = usable.findIndex(node => node.name === selected);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = usable[Math.min(usable.length - 1, Math.max(0, at + (event.key === "ArrowDown" ? 1 : -1)))];
      if (next) { pick(next); list.querySelector(`[data-name="${CSS.escape(next.name)}"]`)?.scrollIntoView({block: "nearest"}); }
    } else if (event.key === "Enter" && selectedNode) { event.preventDefault(); activate(selectedNode); }
  }

  /** Command. Pebble's folder pop-up: the open folder and every folder above it, then the disk. */
  function openPathMenu() {
    const box = os.rectOf(popupButton);
    const items = [...ancestors].reverse().map(path => ({label: splitPath(path).at(-1), icon: "folder", action: () => enter(path)}));
    items.push({label: volumeName, icon: "drive", action: () => enter("/")});
    os.openMenu(items, box.x, box.y + box.h, {minWidth: box.w});
  }

  /** Command. Dialog keys: Escape (and Command-period on Pebble) cancels. */
  function dialogKey(event) {
    if (event.key === "Escape" || (layout === "pebble" && event.key === "." && (event.ctrlKey || event.metaKey))) { event.stopPropagation(); finish(null); }
  }

  $effect(() => { tick().then(() => { if (nameField) { nameField.focus(); nameField.select(); } else list?.focus(); }); });
</script>

{#snippet fileList(className)}
  <div class={["r-list", className]} role="listbox" aria-label="Files" tabindex="0" bind:this={list} onkeydown={listKey}>
    {#each entries as node (node.name)}
      <div class={["r-item", "entry", {sel: selected === node.name, dim: layout === "pebble" && mode === "save" && node.kind === "file"}]}
        role="option" tabindex="-1" aria-selected={selected === node.name} data-name={node.name}
        onclick={() => pick(node)} ondblclick={() => activate(node)} onkeydown={event => { if (event.key === "Enter") activate(node); }}>
        <img src={os.icon(iconFor(node), 16)} alt="" /><span>{node.name}</span>
      </div>
    {/each}
  </div>
{/snippet}

{#if layout === "pebble"}
  <!-- svelte-ignore a11y_no_static_element_interactions (Escape cancels; the list and buttons are the controls) -->
  <div class="sf" onkeydown={dialogKey}>
    <div class="sf-left">
      <button type="button" class="sf-popup" bind:this={popupButton} onclick={openPathMenu} aria-label="Folder">
        <img src={os.icon("folder", 16)} alt="" /><span class="sf-popup-name">{dirName}</span><span class="sf-arrow" aria-hidden="true"></span>
      </button>
      {@render fileList(mode === "save" ? "sf-list short" : "sf-list")}
      {#if mode === "save"}
        <label class="sf-label" for="sf-name-{win.id}">Save as:</label>
        <input id="sf-name-{win.id}" class="r-field" bind:this={nameField} bind:value={name} oninput={() => selected = null}
          onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); accept(); } }} />
      {/if}
    </div>
    <div class="sf-right">
      <button type="button" class="sf-volume" onclick={() => enter("/")}><img src={os.icon("drive", 16)} alt="" />{os.fs.display("/").replace(/:$/, "")}</button>
      <button type="button" class="r-btn" disabled>Eject</button>
      <button type="button" class="r-btn" onclick={() => enter("/Desktop")} disabled={!os.fs.exists("/Desktop")}>Desktop</button>
      {#if mode === "save"}<button type="button" class="r-btn" onclick={newFolder}>New Folder</button>{/if}
      <div class="sf-line"></div>
      {#if mode === "open"}
        <button type="button" class="r-btn default" onclick={accept} disabled={!selectedNode}>Open</button>
        <button type="button" class="r-btn" onclick={() => finish(null)}>Cancel</button>
      {:else}
        <span class="fill"></span>
        <button type="button" class="r-btn" onclick={() => finish(null)}>Cancel</button>
        <button type="button" class="r-btn default" onclick={accept}>{opensFolder ? "Open" : "Save"}</button>
      {/if}
    </div>
  </div>
{:else}
  <!-- svelte-ignore a11y_no_static_element_interactions (Escape cancels; the list and buttons are the controls) -->
  <div class={["dialog", {xb: layout === "xb"}]} onkeydown={dialogKey}>
    <div class="row">
      <span class="label">{mode === "open" ? "Look in:" : "Save in:"}</span>
      <select class="r-select grow" value={dir} onchange={event => enter(event.currentTarget.value)} aria-label="Folder">
        <option value="/">{os.fs.display("/")}</option>
        {#each ancestors as path}<option value={path}>{"  ".repeat(splitPath(path).length)}{splitPath(path).at(-1)}</option>{/each}
      </select>
      <button type="button" class="r-tool" data-tip="Up One Level" aria-label="Up one level" disabled={dir === "/"} onclick={() => enter(dirname(dir))}><img src={os.icon("folder", 16)} alt="" />↑</button>
      <button type="button" class="r-tool" data-tip="Create New Folder" aria-label="New folder" onclick={newFolder}><img src={os.icon("folder", 16)} alt="" />+</button>
    </div>
    <div class="middle">
      {#if layout === "xb"}
        <div class="places" role="group" aria-label="Places">
          {#each PLACES as [label, icon, path]}
            <button type="button" class={["place", {on: dir === path}]} onclick={() => enter(path)}><img src={os.icon(icon, 32)} alt="" /><span>{label}</span></button>
          {/each}
        </div>
      {/if}
      <div class="main">
        {@render fileList("list")}
        <div class="row">
          <span class="label">File name:</span>
          <input class="r-field grow" bind:this={nameField} bind:value={name} aria-label="File name" onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); accept(); } }} />
          <button type="button" class="r-btn default action" onclick={accept}>{mode === "open" ? "Open" : "Save"}</button>
        </div>
        <div class="row">
          <span class="label">{mode === "open" ? "Files of type:" : "Save as type:"}</span>
          <select class="r-select grow" value={showAll ? "all" : "match"} onchange={event => showAll = event.currentTarget.value === "all"} aria-label="Files of type">
            <option value="match">{types ? types.map(type => type[0].toUpperCase() + type.slice(1)).join(", ") + " files" : "All files"}</option>
            <option value="all">All files (*.*)</option>
          </select>
          <button type="button" class="r-btn action" onclick={() => finish(null)}>Cancel</button>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .dialog {
    --pad: 8px; --gap: 6px; --label-w: 76px; --list-w: 400px; --list-h: 150px; --action-w: 75px; --entry-gap: 4px;
    --places-w: 76px; --place-h: 62px;
    display: flex; flex-direction: column; gap: var(--gap); padding: var(--pad); background: var(--r-face);
  }
  .row { display: flex; align-items: center; gap: var(--gap); }
  .label { width: var(--label-w); flex: none; }
  .grow { flex: 1; min-width: 0; }
  .middle { display: flex; gap: var(--gap); }
  .main { display: flex; flex-direction: column; gap: var(--gap); }
  .list { width: var(--list-w); height: var(--list-h); display: flex; flex-flow: column wrap; align-content: flex-start; overflow-x: auto; overflow-y: hidden; }
  .entry { display: flex; align-items: center; gap: var(--entry-gap); }
  .entry img { image-rendering: pixelated; }
  .action { width: var(--action-w); }
  .r-tool img { image-rendering: pixelated; }

  /* Floe XB: the places bar down the left */
  .places { width: var(--places-w); display: flex; flex-direction: column; padding: var(--entry-gap) 0; background: color-mix(in srgb, var(--r-shadow), var(--r-dark) 30%); box-shadow: var(--r-bevel-thin-in); }
  .place { height: var(--place-h); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--entry-gap);
    border: 0; background: none; color: var(--r-light); }
  .place:hover, .place.on { background: color-mix(in srgb, var(--r-light) 25%, transparent); }
  .place img { width: 32px; height: 32px; }

  /* Pebble: the classic-Mac-style standard file dialog */
  .sf {
    --pad: 12px; --gap: 8px; --list-w: 208px; --list-h: 144px; --list-short-h: 112px; --right-w: 104px; --row-h: 16px;
    --popup-h: 19px; --arrow: 5px; --line-gap: 4px; --entry-gap: 4px;
    display: flex; gap: calc(var(--gap) * 2); padding: var(--pad); background: var(--r-face);
  }
  .sf-left { display: flex; flex-direction: column; gap: var(--gap); width: var(--list-w); }
  .sf-popup { align-self: center; display: flex; align-items: center; gap: var(--line-gap); height: var(--popup-h); max-width: 100%;
    padding: 0 var(--gap) 0 var(--line-gap); border: 1px solid #000; background: var(--r-window); color: var(--r-window-text); box-shadow: 1px 1px 0 #000; }
  .sf-popup:active { background: #000; color: #fff; }
  .sf-popup:active img { filter: invert(1); }
  .sf-popup-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sf-arrow { flex: none; border: var(--arrow) solid transparent; border-top-color: currentColor; border-bottom: 0; }
  .sf-list { height: var(--list-h); overflow-y: scroll; overflow-x: hidden; padding: 0; }
  .sf-list.short { height: var(--list-short-h); }
  .sf-list .entry { height: var(--row-h); padding: 0 var(--line-gap); }
  .sf-list .entry.dim { color: var(--r-shadow); }
  .sf-list .entry.dim img { opacity: 0.5; }
  .sf-label { margin-bottom: calc(var(--gap) * -1 + 2px); }
  .sf-right { width: var(--right-w); display: flex; flex-direction: column; gap: var(--gap); }
  .sf-right .r-btn { width: 100%; }
  .sf-right .r-btn.default { width: calc(100% - 8px); }
  .sf-volume { display: flex; align-items: center; gap: var(--line-gap); height: var(--popup-h); padding: 0; border: 0; background: none; color: inherit; white-space: nowrap; }
  .sf-line { height: 1px; margin: var(--line-gap) 0; background: #000; }
  .fill { flex: 1; }
</style>
