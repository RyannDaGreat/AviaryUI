<!-- Layers: the document tree, top of the stack first. Select, rename (double-click), hide, lock, collapse, and drag rows to restack or regroup. -->
<script>
  import {editor} from "../editor/store.svelte.js";
  import {setProps, moveNode, moveLayer} from "../editor/commands.js";

  const ICONS = {layer: "mdi:layers-outline", group: "mdi:folder-outline", rect: "mdi:rectangle-outline", ellipse: "mdi:ellipse-outline", polygon: "mdi:hexagon-outline", star: "mdi:star-outline", path: "mdi:vector-curve", text: "mdi:format-text"};
  const INDENT_PX = 14;  // each nesting level moves a row's content this far right
  const DRAG_START_PX = 4;  // a press becomes a drag after this much travel, so clicks never move rows
  const EDGE = 0.3;  // the top and bottom 30 % of a row mean "drop above" and "drop below"; the middle means "drop inside"
  let collapsed = $state(new Set()), renaming = $state(null), drag = $state(null), list = $state();

  /** Query. The rows to show: layers top first, each followed by its open children top first. */
  const rows = $derived.by(() => {
    const out = [];
    /** Command. Appends a row for each node, top first, descending into open nodes with children (adds to `out`). */
    const visit = (nodes, depth) => {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i], kids = n.children;
        out.push({node: n, depth, open: !collapsed.has(n.id)});
        if (kids?.length && !collapsed.has(n.id)) visit(kids, depth + 1);
      }
    };
    visit([...editor.doc.layers], 0);
    return out;
  });

  /** Command. Opens every ancestor of the selection so the selected row is visible. */
  $effect(() => {
    const need = new Set(editor.selection.flatMap(id => editor.index.get(id)?.ancestors ?? []));
    if ([...need].some(id => collapsed.has(id))) collapsed = new Set([...collapsed].filter(id => !need.has(id)));
  });

  /** Query. Whether the node id is selected (reads the editor store). */
  const isSelected = id => editor.selection.includes(id);
  /** Command. Opens or closes a node's children in the list. */
  const toggleCollapse = id => { const next = new Set(collapsed); next.has(id) ? next.delete(id) : next.add(id); collapsed = next; };

  /** Command. Selects a row: a layer becomes the drawing target, anything else the selection (Shift toggles). */
  function pick(node, e) {
    editor.artboardId = null;
    if (node.type === "layer") { editor.activeLayer = node.id; editor.select([]); return; }
    if (e.shiftKey) editor.select(isSelected(node.id) ? editor.selection.filter(s => s !== node.id) : [...editor.selection, node.id]);
    else editor.select([node.id]);
    editor.scope = null;
  }

  /**
   * Pure function. The row label: a text node still named by its default shows its own content.
   * @example label({type: "text", name: "Text", text: "Hello\nworld"}) // "Hello world"
   */
  const label = node => (node.type === "text" && node.name === "Text" && node.text?.trim() ? node.text.replace(/\s+/g, " ").trim() : node.name);
  /** Command. Shows or hides a node. */
  const toggleVisible = node => editor.edit(doc => setProps(doc, [node.id], {visible: node.visible === false}));
  /** Command. Locks or unlocks a node. */
  const toggleLock = node => editor.edit(doc => setProps(doc, [node.id], {locked: !node.locked}));
  /** Command. Ends renaming and gives the node the trimmed new name, unless it is empty or unchanged. */
  const commitName = (node, value) => { renaming = null; if (value.trim() && value !== node.name) editor.edit(doc => setProps(doc, [node.id], {name: value.trim()})); };
  /** Command. Svelte action: focuses an input and selects its text. */
  const focusSelect = el => { el.focus(); el.select(); };

  /** Pure function. Where over a row the pointer is: "above", "below" or "inside" (inside only for containers). */
  function zone(fraction, container) {
    if (fraction < EDGE) return "above";
    if (fraction > 1 - EDGE) return "below";
    return container ? "inside" : (fraction < 0.5 ? "above" : "below");
  }

  /** Command. Up and Down move the selection through the rows; F2 renames the selected row. */
  function treeKey(e) {
    if (e.target.closest("input")) return;
    const at = rows.findIndex(r => isSelected(r.node.id));
    if (e.key === "F2" && at >= 0) renaming = rows[at].node.id;
    const step = {ArrowDown: 1, ArrowUp: -1}[e.key];
    if (!step) return;
    e.preventDefault();
    const next = rows[Math.max(0, Math.min(rows.length - 1, at + step))];
    if (next) pick(next.node, e);
  }

  /** Command. Arms a row drag on a primary-button press (buttons and inputs in the row are left alone). */
  function down(e, node) {
    if (e.button !== 0 || e.target.closest("button, input")) return;
    drag = {id: node.id, kind: node.type, x: e.clientX, y: e.clientY, moving: false, over: null};
  }
  /** Command. Once the pointer has travelled far enough, turns the press into a drag and tracks the row it would drop on. */
  function move(e) {
    if (!drag) return;
    if (!drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START_PX) return;
    if (!drag.moving) list.setPointerCapture(e.pointerId);  // only a real drag captures the pointer: capturing at press would retarget click and double-click away from the row
    const row = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-row]");
    const rect = row?.getBoundingClientRect(), id = row?.dataset.row, target = id && editor.index.get(id)?.node;
    let over = null;
    if (target && id !== drag.id && !(editor.index.get(id).ancestors.includes(drag.id))) {
      const where = zone((e.clientY - rect.top) / rect.height, target.type === "layer" || target.type === "group");
      const ok = drag.kind === "layer" ? target.type === "layer" && where !== "inside" : true;
      if (ok) over = {id, where};
    }
    drag = {...drag, moving: true, over};
  }
  /** Command. Ends the drag; if it was over a valid row, moves the layer or node there. */
  function up() {
    const d = drag;
    drag = null;
    if (!d?.moving || !d.over) return;
    const target = editor.index.get(d.over.id), {where} = d.over;
    if (d.kind === "layer") {
      const to = editor.doc.layers.findIndex(l => l.id === d.over.id) + (where === "above" ? 1 : 0), from = editor.doc.layers.findIndex(l => l.id === d.id);
      editor.edit(doc => moveLayer(doc, d.id, from < to ? to - 1 : to));
    } else if (where === "inside" || target.node.type === "layer") {
      editor.edit(doc => moveNode(doc, d.id, d.over.id, Infinity));
    } else {
      const parent = target.parent?.id ?? target.ancestors[0];
      editor.edit(doc => moveNode(doc, d.id, parent, target.index + (where === "above" ? 1 : 0)));
    }
  }
</script>

<div class="layers" role="tree" tabindex="0" aria-label="Layers" bind:this={list} onkeydown={treeKey} onpointermove={move} onpointerup={up} onpointercancel={() => { drag = null; }}>
  {#each rows as {node, depth, open} (node.id)}
    {@const kids = node.children?.length > 0}
    <div class="row" role="treeitem" tabindex="-1" aria-selected={isSelected(node.id)} data-row={node.id} class:selected={isSelected(node.id)} class:active-layer={node.type === "layer" && editor.activeLayer === node.id}
      class:dim={node.visible === false} class:above={drag?.over?.id === node.id && drag.over.where === "above"} class:below={drag?.over?.id === node.id && drag.over.where === "below"} class:inside={drag?.over?.id === node.id && drag.over.where === "inside"}
      onkeydown={e => { if (e.key === "Enter") pick(node, e); }} onpointerdown={e => down(e, node)} onclick={e => { if (!e.target.closest("button, input")) pick(node, e); }} ondblclick={e => { if (!e.target.closest("button, input")) renaming = node.id; }}>
      <span class="indent" style:width="{depth * INDENT_PX}px"></span>
      {#if kids}<button class="twist" type="button" aria-label={open ? "Collapse" : "Expand"} aria-expanded={open} onclick={() => toggleCollapse(node.id)}><iconify-icon icon={open ? "mdi:chevron-down" : "mdi:chevron-right"}></iconify-icon></button>{:else}<span class="twist"></span>{/if}
      <iconify-icon class="kind" icon={ICONS[node.type] ?? ICONS.path}></iconify-icon>
      {#if renaming === node.id}
        <input class="rename" aria-label="Name" value={node.name} use:focusSelect onblur={e => commitName(node, e.target.value)} onkeydown={e => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") { e.target.value = node.name; renaming = null; } e.stopPropagation(); }} />
      {:else}
        <span class="name">{label(node)}</span>
      {/if}
      <button class="flag" class:on={node.locked} type="button" aria-label={node.locked ? `Unlock ${node.name}` : `Lock ${node.name}`} aria-pressed={node.locked === true} onclick={() => toggleLock(node)}><iconify-icon icon={node.locked ? "mdi:lock-outline" : "mdi:lock-open-variant-outline"}></iconify-icon></button>
      <button class="flag" class:on={node.visible === false} type="button" aria-label={node.visible === false ? `Show ${node.name}` : `Hide ${node.name}`} aria-pressed={node.visible === false} onclick={() => toggleVisible(node)}><iconify-icon icon={node.visible === false ? "mdi:eye-off-outline" : "mdi:eye-outline"}></iconify-icon></button>
    </div>
  {/each}
</div>

<style>
  .layers { height: var(--full); overflow-y: auto; background: var(--panel); user-select: none; }
  .row { position: relative; display: flex; align-items: center; height: var(--row-height); padding-left: var(--space-small); cursor: default; border-bottom: var(--line-width) solid var(--line); }
  .row:hover { background: var(--hover); }
  .row.selected { background: var(--selection); color: var(--accent); }
  .row.active-layer .name { color: var(--accent); }
  .row.dim .name, .row.dim .kind { opacity: var(--dim-opacity); }
  .row.above::before, .row.below::after { content: ""; position: absolute; left: var(--zero); right: var(--zero); height: var(--drop-line); background: var(--accent); z-index: 1; }
  .row.above::before { top: calc(-1 * var(--line-width)); }
  .row.below::after { bottom: calc(-1 * var(--line-width)); }
  .row.inside { outline: var(--line-width) solid var(--accent); outline-offset: calc(-1 * var(--line-width)); }
  .twist { flex: none; width: var(--row-height); height: var(--row-height); display: grid; place-items: center; padding: var(--zero); border: var(--zero); background: none; color: var(--muted); }
  button.twist { cursor: pointer; }
  button.twist:hover { color: var(--accent); }
  .kind { flex: none; color: var(--muted); margin-right: var(--space-small); }
  .row.selected .kind { color: var(--accent); }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rename { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); border-bottom: var(--line-width) solid var(--accent); background: var(--background); color: var(--text); outline: none; padding: var(--zero) var(--space-small); }
  .flag { flex: none; width: var(--row-height); height: var(--row-height); display: grid; place-items: center; padding: var(--zero); border: var(--zero); background: none; color: var(--muted); cursor: pointer; opacity: var(--flag-opacity); }
  .row:hover .flag, .flag.on { opacity: 1; }
  .flag:hover { color: var(--accent); }
  .flag.on { color: var(--accent); }
</style>
