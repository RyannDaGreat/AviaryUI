<!--
  TopBar: the one bar at the top. The hub button first (top-left corner), the name, the menus, the document tabs (they take
  the free space), then undo and redo, the command palette and the panel toggles at the right end.
-->
<script>
  import Menu from "./Menu.svelte";
  import TabStrip from "../aviary/svelte/TabStrip.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {MENUS} from "./menus.js";
  import {app} from "../state/app.svelte.js";
  import {canRun, runCommand, currentContext} from "../commands/registry.js";
  import {closeEditor} from "../commands/file.js";

  const PANELS = [
    {id: "layers", label: "Layers", icon: "mdi:layers-outline", command: "view.panel.layers"},
    {id: "adjust", label: "Properties", icon: "mdi:tune-variant", command: "view.panel.adjust"},
    {id: "history", label: "History", icon: "mdi:history", command: "view.panel.history"},
    {id: "navigator", label: "Navigator", icon: "mdi:map-outline", command: "view.panel.navigator"},
  ];
  let context = $derived(currentContext());
  let tabs = $derived(app.editors.map(editor => ({id: editor.id, name: editor.doc.name, title: editor.modified ? "Unsaved changes" : undefined, modified: editor.modified})));
  let open = $derived(app.editors[app.activeIndex]?.id ?? null);

  /** Command. Rename a document (tab rename); the name must not be empty. */
  function rename(id, name) {
    const editor = app.editors.find(e => e.id === id);
    if (!name.trim()) throw new Error("A document needs a name");
    editor.doc = {...editor.doc, name: name.trim()};
  }
  const toggle = id => { app.panel = app.panel === id ? null : id; };
</script>

<header class="theme-toolbar" aria-label="Application bar">
  <a class="joined-control icon-button hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control name" use:squares={{min: 3}}>Penguin Photo</span>
  <nav class="menus" aria-label="Menus">
    {#each MENUS as menu (menu.label)}<Menu label={menu.label} items={menu.items} width={menu.width} />{/each}
  </nav>
    <TabStrip {tabs} {open} label="Documents" addLabel="New document" onselect={id => { app.activeIndex = app.editors.findIndex(e => e.id === id); }}
      onrename={rename} onclose={id => closeEditor(app.editors.findIndex(e => e.id === id))} onadd={() => runCommand("file.new")} onorder={ids => { const active = open; app.editors = ids.map(id => app.editors.find(e => e.id === id)); app.activeIndex = app.editors.findIndex(e => e.id === active); }}>
      {#snippet badge(tab)}{#if tab.modified}<span class="dot" aria-label="Unsaved changes">•</span>{/if}{/snippet}
    </TabStrip>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control hide-narrow" type="button" aria-label="Undo" disabled={!canRun("edit.undo")} onclick={() => runCommand("edit.undo")}><iconify-icon icon="mdi:undo"></iconify-icon></button>
  <button class="icon-button theme-control hide-narrow" type="button" aria-label="Redo" disabled={!canRun("edit.redo")} onclick={() => runCommand("edit.redo")}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  <button class="icon-button theme-control hide-narrow" type="button" aria-label="Commands" title="Commands (Ctrl+K)" onclick={() => { app.paletteOpen = true; }}><iconify-icon icon="mdi:magnify"></iconify-icon></button>
  {#each PANELS as panel (panel.id)}
    <button class="icon-button theme-control" class:active={app.panel === panel.id} type="button" aria-pressed={app.panel === panel.id} aria-label={panel.label} title={panel.label} onclick={() => toggle(panel.id)}><iconify-icon icon={panel.icon}></iconify-icon></button>
  {/each}
</header>

<style>
  .hub { display: grid; place-items: center; color: var(--text); text-decoration: none; background: var(--panel); cursor: pointer; }
  .hub:hover { background: var(--hover); }
  .menus { display: flex; flex: none; }  /* not a scroller: a scroller would clip the open menus */
  .menus :global(.menu) { flex: none; margin-left: calc(-1 * var(--line-width)); }
  .menus :global(.menu:first-child) { margin-left: var(--zero); }
  .dot { color: var(--accent); padding-left: var(--space-small); }
  .name { flex: none; }
  /* The bar cannot hold every control in a narrow window: the name goes first, then the undo, redo and command buttons (Ctrl+Z, Ctrl+Y and Ctrl+K still reach them).
     A media query cannot read a CSS variable, so the widths are written out. Measured: all panel buttons fit down to about 900 pixels; below that the panel buttons clip (a phone is out of scope for this editor). */
  @media (max-width: 1100px) { .name { display: none; } }
  @media (max-width: 900px) { .hide-narrow { display: none; } }
</style>
