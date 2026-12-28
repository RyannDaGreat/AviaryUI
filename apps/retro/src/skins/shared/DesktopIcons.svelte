<!--
  Desktop icons, shared by every shell: a grid of icons over the work area with selection (click, Ctrl+click,
  rubber band), dragging (move, onto the bin, into a folder), inline rename (F2 or a slow second click), keyboard
  (arrows, Enter, Delete, F2, Ctrl+A, first letter, the menu key) and right-click menus.

  Props:
    os
    entries     [{id, label, icon, path, node?, kind: "node"|"machine"|"bin", drop?, thumb?, alias?, corner?}]
                in display order; `node` (a disk node) makes the icon a file that can be renamed, moved and binned;
                `drop` makes it a drop target (the bin, folders); `corner: "bottom"` puts it in the bottom slot
    cell        {w, h} grid cell in screen px;  margin: px from the work-area edge;  fromRight: grid starts at the right
    binName     what the bin is called ("Waste Bin", "Trash");  askDelete: confirm before binning with the keyboard
    ondesktopprops  () => void, the background menu's Properties (omit to leave it out)
  Skin CSS styles .d-icon (.selected .caret .drop .dragging), .d-art, .d-label, .d-band, .d-alias.
-->
<script>
  import {tick} from "svelte";
  import {gridSlots, layoutIcons, snapAll, boxBetween, overlaps, contains, neighbour, nameFromLabel} from "./desktop.js";
  import {fileType} from "../../os/vfs.js";
  import * as cmd from "./commands.js";

  let {os, entries, cell, margin, fromRight = false, binName, askDelete = false, ondesktopprops = null} = $props();

  const DRAG_THRESHOLD = 3;    // px of pointer travel before a press becomes a drag
  const DOUBLE_MS = 500;       // a second click sooner than this is a double-click, not a slow rename click
  const RENAME_DELAY = 600;    // a slow second click on a selected icon starts renaming after this pause
  const HIT_INSET = 6;         // px trimmed off each side of a cell for hit tests, so gaps between icons stay empty

  let selected = $state([]);   // ids
  let caret = $state(null);    // id with the keyboard focus ring
  let band = $state(null);     // {x, y, w, h} rubber band
  let drag = $state(null);     // {ids, dx, dy, target}
  let renaming = $state(null); // {id, value}
  let root = $state(), renameField = $state();
  let renameTimer = null, lastClickAt = 0;

  const area = $derived(os.workArea);
  const slots = $derived(gridSlots(area, cell, margin, fromRight));
  const rows = $derived(Math.max(1, Math.floor((area.h - 2 * margin) / cell.h)));
  const positions = $derived(layoutIcons(entries, slots, rows));
  const byId = $derived(new Map(entries.map(entry => [entry.id, entry])));

  /** Query. The entries now selected, in display order. */
  export function selection() { return entries.filter(entry => selected.includes(entry.id)); }

  /** Query. Paths of the selected disk items (system icons left out). */
  function selectedPaths() { return selection().filter(entry => entry.node).map(entry => entry.path); }

  /** Pure function. The hit box of an icon at a position. */
  function hitBox(pos) { return {x: pos.x + HIT_INSET, y: pos.y, w: cell.w - 2 * HIT_INSET, h: cell.h - HIT_INSET}; }

  /** Query. The entry whose icon is under a screen point (skipping `except` ids), or null. */
  function entryAt(point, except = []) {
    return entries.find(entry => !except.includes(entry.id) && contains(hitBox(positions.get(entry.id)), point)) ?? null;
  }

  /** Pure function. A position kept inside the work area, so an icon can always be grabbed again. */
  function clampToArea(pos) {
    return {x: Math.min(Math.max(pos.x, area.x), area.x + area.w - cell.w), y: Math.min(Math.max(pos.y, area.y), area.y + area.h - cell.h)};
  }

  /** Command. Selects every icon. */
  export function selectAll() { selected = entries.map(entry => entry.id); }

  /** Command. Opens the selected icons. */
  export function openSelected() { for (const entry of selection()) cmd.openPath(os, entry.path); }

  /** Command. Moves the selected disk items to the bin. */
  export async function deleteSelected({ask = askDelete} = {}) {
    const paths = selectedPaths();
    if (!paths.length) return;
    if (await cmd.binPaths(os, paths, {ask, binName})) selected = selected.filter(id => !byId.get(id)?.node);
  }

  /** Command. Shows the properties of the selection. */
  export function propertiesSelected() {
    const list = selection();
    if (list.length > 1) return os.alert({title: "Properties", icon: "info", message: `${list.length} items selected.`});
    const entry = list[0];
    if (!entry) return;
    if (entry.kind === "machine") return cmd.showMachineProperties(os);
    if (entry.kind === "bin") return cmd.showBinProperties(os, binName);
    return cmd.showProperties(os, entry.path);
  }

  /** Command. Starts renaming one icon (a disk item) in place. */
  export async function startRename(id = caret ?? selected[0]) {
    const entry = byId.get(id);
    if (!entry?.node) return;
    clearTimeout(renameTimer);
    selected = [id]; caret = id;
    renaming = {id, value: entry.label};
    await tick();
    renameField?.focus();
    renameField?.select();
  }

  /** Command. Ends renaming: keeps the new name (unless it is the same or refused), or cancels. */
  function endRename(keep) {
    if (!renaming) return;
    const {id, value} = renaming, entry = byId.get(id);
    renaming = null;
    root?.focus({preventScroll: true});
    if (!keep || !entry || value === entry.label) return;
    const path = cmd.renamePath(os, entry.path, nameFromLabel(value.trim(), entry.node.name, entry.label));
    if (path) { const newId = "node:" + entry.node.name.toLowerCase(); selected = [newId]; caret = newId; }
  }

  /** Command. Copies (or cuts) the selected disk items for Paste. */
  export function copySelected(cut) { cmd.setClipboard(selectedPaths(), cut); }

  /** Command. Pastes into the desktop folder. */
  export function pasteHere() { cmd.paste(os, cmd.DESKTOP); }

  /** Command. Makes a new folder or text file on the desktop (at a point, if given) and starts renaming it. */
  export async function newItem(kind, at = null) {
    const path = kind === "folder" ? cmd.newFolder(os) : cmd.newTextFile(os);
    if (!path) return;
    const node = os.fs.read(path);
    if (at) cmd.saveIconPos(os, {node}, clampToArea({x: at.x - cell.w / 2, y: at.y - 16}));
    await tick();
    startRename("node:" + node.name.toLowerCase());
  }

  /** Command. Arranges every icon on the grid, sorted by name or by type (system icons first). */
  export function arrange(by) {
    const key = entry => (by === "type" ? (entry.node ? fileType(entry.node) : "") + "\u0000" : "") + entry.label.toLowerCase();
    const sorted = [...entries.filter(entry => !entry.node), ...entries.filter(entry => entry.node).sort((a, b) => key(a).localeCompare(key(b)))];
    const placed = layoutIcons(sorted.map(({id, corner}) => ({id, corner})), slots, rows);
    for (const entry of sorted) cmd.saveIconPos(os, entry, placed.get(entry.id));
  }

  /** Command. Snaps every icon to its nearest free grid cell ("Line up Icons", "Clean Up"). */
  export function lineUp() {
    const order = [...entries].sort((a, b) => positions.get(a.id).x - positions.get(b.id).x || positions.get(a.id).y - positions.get(b.id).y);
    const snapped = snapAll(order.map(entry => [entry.id, positions.get(entry.id)]), slots);
    for (const entry of order) cmd.saveIconPos(os, entry, snapped.get(entry.id));
  }

  /** Query. The right-click menu for the selected icons. */
  function iconMenu() {
    const list = selection(), one = list.length === 1 ? list[0] : null;
    if (one?.kind === "machine") return [
      {label: "&Open", action: openSelected},
      {label: "&Explore", action: () => os.launch("explorer", {path: "/"})},
      {sep: true}, {label: "P&roperties", action: propertiesSelected},
    ];
    if (one?.kind === "bin") return [
      {label: "&Open", action: openSelected},
      {label: `Empty ${binName}`, disabled: !cmd.binCount(os), action: () => cmd.emptyBin(os, {binName})},
      {sep: true}, {label: "P&roperties", action: propertiesSelected},
    ];
    return [
      {label: "&Open", action: openSelected},
      {sep: true},
      {label: "Cu&t", action: () => copySelected(true)},
      {label: "&Copy", action: () => copySelected(false)},
      {sep: true},
      {label: "&Delete", action: () => deleteSelected()},
      {label: "Rena&me", disabled: !one, action: () => startRename(one.id)},
      {sep: true},
      {label: "P&roperties", action: propertiesSelected},
    ];
  }

  /** Query. The right-click menu for the empty desktop; `at` is where new items go. */
  function desktopMenu(at) {
    return [
      {label: "Arrange &Icons", items: [{label: "by &Name", action: () => arrange("name")}, {label: "by &Type", action: () => arrange("type")}]},
      {label: "Line &up Icons", action: lineUp},
      {sep: true},
      {label: "R&efresh", action: () => { selected = []; }},
      {sep: true},
      {label: "&Paste", disabled: !cmd.canPaste(), action: pasteHere},
      {sep: true},
      {label: "Ne&w", items: [
        {label: "&Folder", icon: "folder", action: () => newItem("folder", at)},
        {label: "&Text Document", icon: "doc-text", action: () => newItem("text", at)},
      ]},
      ...(ondesktopprops ? [{sep: true}, {label: "P&roperties", action: ondesktopprops}] : []),
    ];
  }

  /**
   * Command. Follows a pointer drag captured on the desktop, calling onmove(point, moved) and onend(point, moved)
   * with screen points.
   */
  function track(event, onmove, onend) {
    const start = os.toScreen(event.clientX, event.clientY);
    root.setPointerCapture(event.pointerId);
    let moved = false, point = start;
    const move = e => {
      point = os.toScreen(e.clientX, e.clientY);
      moved ||= Math.abs(point.x - start.x) + Math.abs(point.y - start.y) > DRAG_THRESHOLD;
      if (moved) onmove(point, start);
    };
    const up = () => {
      root.removeEventListener("pointermove", move); root.removeEventListener("pointerup", up); root.removeEventListener("pointercancel", up);
      onend(point, start, moved);
    };
    root.addEventListener("pointermove", move); root.addEventListener("pointerup", up); root.addEventListener("pointercancel", up);
  }

  /** Command. A press on the desktop: deactivates windows, then selects / drags an icon or starts a rubber band. */
  function pointerdown(event) {
    if (event.target.closest(".d-rename")) return;
    if (renaming) endRename(true);
    os.focusedId = null;
    root.focus({preventScroll: true});
    const additive = event.ctrlKey || event.metaKey;
    const icon = event.target.closest(".d-icon");
    if (!icon) return pressBackground(event, additive);
    const id = icon.dataset.id, wasOnly = selected.length === 1 && selected[0] === id;
    if (additive) selected = selected.includes(id) ? selected.filter(other => other !== id) : [...selected, id];
    else if (!selected.includes(id)) selected = [id];
    caret = id;
    if (event.button !== 0 || additive) return;
    const ids = [...selected];
    track(event, (point, start) => {
      const target = entryAt(point, ids);
      drag = {ids, dx: point.x - start.x, dy: point.y - start.y, target: target?.drop ? target.id : null};
    }, (point, start, moved) => {
      const done = drag;
      drag = null;
      if (moved && done) return drop(done);
      selected = [id];  // a plain click (no drag) on one of several selected icons selects just that one
      const now = performance.now();
      if (wasOnly && now - lastClickAt > DOUBLE_MS) renameTimer = setTimeout(() => startRename(id), RENAME_DELAY);
      lastClickAt = now;
    });
  }

  /** Command. A press on the empty desktop: clears the selection and draws a rubber band. */
  function pressBackground(event, additive) {
    if (!additive) selected = [];
    if (event.button !== 0) return;
    const base = [...selected];
    track(event, (point, start) => {
      band = boxBetween(start, point);
      const inside = entries.filter(entry => overlaps(band, hitBox(positions.get(entry.id)))).map(entry => entry.id);
      selected = [...new Set([...base, ...inside])];
    }, () => { band = null; });
  }

  /** Command. Ends an icon drag: into the bin, into a folder, or to a new place. */
  function drop({ids, dx, dy, target}) {
    const moving = ids.map(id => byId.get(id)).filter(Boolean);
    const targetEntry = target && byId.get(target);
    const paths = moving.filter(entry => entry.node).map(entry => entry.path);
    if (targetEntry?.kind === "bin") return cmd.binPaths(os, paths, {binName});
    if (targetEntry) return cmd.movePaths(os, paths, targetEntry.path);
    for (const entry of moving) {
      const from = positions.get(entry.id);
      cmd.saveIconPos(os, entry, clampToArea({x: from.x + dx, y: from.y + dy}));
    }
  }

  /**
   * Command. Double-click opens the icon under the pointer. The press captured the pointer on the desktop, so the
   * event's target is the desktop itself: look up what is under the pointer instead.
   */
  function dblclick(event) {
    const icon = document.elementFromPoint(event.clientX, event.clientY)?.closest(".d-icon");
    if (!icon || renaming) return;
    clearTimeout(renameTimer);
    cmd.openPath(os, byId.get(icon.dataset.id).path);
  }

  /** Command. Right-click: the icon menu (selecting the icon first) or the desktop menu. */
  function contextmenu(event) {
    event.preventDefault();
    const at = os.toScreen(event.clientX, event.clientY);
    const icon = event.target.closest(".d-icon");
    os.openMenu(icon ? iconMenu() : desktopMenu(at), at.x, at.y);
  }

  /** Command. Desktop keys: arrows, Enter, Delete, F2, Ctrl+A, Ctrl+C / X / V, the menu key and first letters. */
  function keydown(event) {
    if (renaming) return;
    const ctrl = event.ctrlKey || event.metaKey;
    const first = entries[0]?.id;
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      caret = caret && byId.has(caret) ? neighbour(positions, caret, event.key) : first;
      if (!ctrl) selected = [caret];
    } else if (event.key === "Enter") { event.preventDefault(); openSelected(); }
    else if (event.key === "Delete") { event.preventDefault(); deleteSelected(); }
    else if (event.key === "F2") { event.preventDefault(); startRename(); }
    else if (ctrl && event.key.toLowerCase() === "a") { event.preventDefault(); selectAll(); }
    else if (ctrl && event.key.toLowerCase() === "c" && selected.length) { event.preventDefault(); copySelected(false); }
    else if (ctrl && event.key.toLowerCase() === "x" && selected.length) { event.preventDefault(); copySelected(true); }
    else if (ctrl && event.key.toLowerCase() === "v" && cmd.canPaste()) { event.preventDefault(); pasteHere(); }
    else if (ctrl && event.key === " " && caret) { event.preventDefault(); selected = selected.includes(caret) ? selected.filter(id => id !== caret) : [...selected, caret]; }
    else if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      const pos = caret && positions.get(caret);
      if (pos && selected.length) os.openMenu(iconMenu(), pos.x + cell.w / 2, pos.y + cell.h / 2);
      else os.openMenu(desktopMenu(null), area.x + area.w / 2, area.y + area.h / 3);
    } else if (event.key.length === 1 && !ctrl && !event.altKey && /\S/.test(event.key)) {
      const start = Math.max(0, entries.findIndex(entry => entry.id === caret));
      const order = [...entries.slice(start + 1), ...entries.slice(0, start + 1)];
      const match = order.find(entry => entry.label.toLowerCase().startsWith(event.key.toLowerCase()));
      if (match) { caret = match.id; selected = [match.id]; }
    }
  }

  /** Command. A key with nothing focused (a dialog just closed) goes to the desktop when no window is active. */
  function strayKey(event) {
    if (event.target !== document.body || os.focusedId !== null || os.popup || !root) return;
    root.focus({preventScroll: true});
    keydown(event);
  }

  /** Command. Keys while renaming: Enter keeps, Escape cancels. */
  function renameKey(event) {
    event.stopPropagation();
    if (event.key === "Enter") { event.preventDefault(); endRename(true); }
    if (event.key === "Escape") { event.preventDefault(); endRename(false); }
  }

  $effect(() => {  // forget ids of icons that went away (deleted, moved into a folder, renamed elsewhere)
    const live = new Set(entries.map(entry => entry.id));
    if (selected.some(id => !live.has(id))) selected = selected.filter(id => live.has(id));
  });

  $effect(() => {  // with no window active, the desktop has the keyboard
    if (os.focusedId === null && root && !root.contains(document.activeElement) && !document.activeElement?.closest?.(".r-menu, .begin-layer")) root.focus({preventScroll: true});
  });
</script>

<svelte:window onkeydown={strayKey} />

<!-- svelte-ignore a11y_no_noninteractive_tabindex (the desktop is one focusable list; arrows move between icons, as the period did) -->
<div class="desktop" role="listbox" aria-label="Desktop" aria-multiselectable="true" tabindex="0" bind:this={root}
  style="left:{area.x}px;top:{area.y}px;width:{area.w}px;height:{area.h}px;--cell-w:{cell.w}px"
  onpointerdown={pointerdown} ondblclick={dblclick} oncontextmenu={contextmenu} onkeydown={keydown}>
  {#each entries as entry (entry.id)}
    {const pos = $derived(positions.get(entry.id))}
    {const lifted = $derived(drag?.ids.includes(entry.id))}
    {const left = $derived(pos.x - area.x + (lifted ? drag.dx : 0))}
    {const top = $derived(pos.y - area.y + (lifted ? drag.dy : 0))}
    <div class={["d-icon", {selected: selected.includes(entry.id), caret: caret === entry.id, drop: drag?.target === entry.id, dragging: lifted, renaming: renaming?.id === entry.id}]}
      role="option" aria-selected={selected.includes(entry.id)} data-id={entry.id}
      style="left:{left}px;top:{top}px;--icon-url:url('{os.icon(entry.icon, 32)}')">
      <div class="d-art">
        {#if entry.thumb}<img class="d-thumb" src={entry.thumb} alt="" />{:else}<img src={os.icon(entry.icon, 32)} alt="" />{/if}
        {#if entry.alias}<span class="d-alias" aria-hidden="true"></span>{/if}
      </div>
      {#if renaming?.id === entry.id}
        <input class="d-rename" bind:value={renaming.value} bind:this={renameField} spellcheck="false" aria-label="New name"
          onkeydown={renameKey} onblur={() => endRename(true)} />
      {:else}
        <span class="d-label">{entry.label}</span>
      {/if}
    </div>
  {/each}
  {#if band}<div class="d-band" style="left:{band.x - area.x}px;top:{band.y - area.y}px;width:{band.w}px;height:{band.h}px"></div>{/if}
</div>

<style>
  .desktop { position: absolute; outline: none; }
  .d-icon { position: absolute; width: var(--cell-w); display: flex; flex-direction: column; align-items: center; outline: none; }
  .d-icon.dragging { z-index: 1; pointer-events: none; }
  .d-art { position: relative; width: 32px; height: 32px; flex: none; }
  .d-art img { width: 32px; height: 32px; display: block; image-rendering: pixelated; }
  .d-art .d-thumb { object-fit: contain; image-rendering: auto; }
  .d-label { max-width: 100%; text-align: center; overflow-wrap: anywhere; }
  .d-rename { width: 100%; text-align: center; }
  .d-band { position: absolute; pointer-events: none; }
</style>
