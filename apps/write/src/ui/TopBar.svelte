<!--
  TopBar — the one bar that is always the same: Penguin Suite (back to the hub), the name, the menus, the document's
  title, saved state, and the few actions that open panes. Each menu row is a registered command, so it shows the
  command's key and state. The title is edited in place (Enter or leaving the field commits it, one undo step).
-->
<script>
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";
  import Menu from "../aviary/svelte/Menu.svelte";
  import {commands, tip} from "../lib/commands.js";
  import {MENUS, menuItems} from "../lib/menus.js";
  import {ed, ui, getEditor} from "../lib/state.svelte.js";
  import {setDocAttr} from "../lib/editor/document.js";

  let {context} = $props();

  const title = $derived((void ed.tick, getEditor()?.state.doc.attrs.title ?? ""));
  const saveState = $derived(ui.dirty ? "Edited" : "Saved");

  /** Command. Commits an edited title to the document. */
  function commitTitle(event) {
    const value = event.currentTarget.value.trim() || "Untitled document";
    if (value !== title) setDocAttr(getEditor(), "title", value);
    event.currentTarget.value = value;
  }
  const enabled = id => commands.available(id, context);
</script>

<div class="theme-toolbar top scroll-bar" aria-label="Application bar" use:scrollEdges>
  <a class="joined-control icon-button hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control sq-4 brand">Penguin Write</span>
  {#each MENUS as menu (menu.id)}
    <div class="bar-slot sq-2"><Menu label={menu.label} text={menu.label} squares={menu.squares} items={menuItems(menu.items, context)} /></div>
  {/each}
  <label class="bar-field title-field"><input value={title} aria-label="Document title" spellcheck="false" onchange={commitTitle}
    onkeydown={event => { if (event.key === "Enter") { event.currentTarget.blur(); getEditor().commands.focus(); } }} /></label>
  <span class="joined-control bar-readout sq-3 save-state" role="status" class:edited={ui.dirty}>{saveState}</span>
  <button class="icon-button theme-control" type="button" aria-label="Undo" title={tip("edit.undo")} disabled={!enabled("edit.undo")} onclick={() => commands.run("edit.undo", context)}><iconify-icon icon="mdi:undo"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Redo" title={tip("edit.redo")} disabled={!enabled("edit.redo")} onclick={() => commands.run("edit.redo", context)}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Find" title={tip("edit.find")} class:active={ui.find} aria-pressed={ui.find} onclick={() => ui.find ? (ui.find = false) : commands.run("edit.find", context)}><iconify-icon icon="mdi:magnify"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Outline" title={tip("view.outline")} class:active={ui.outline} aria-pressed={ui.outline} onclick={() => commands.run("view.outline", context)}><iconify-icon icon="mdi:format-list-bulleted-square"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Comments and changes" title={tip("view.review")} class:active={ui.review} aria-pressed={ui.review} onclick={() => commands.run("view.review", context)}><iconify-icon icon="mdi:comment-text-multiple-outline"></iconify-icon></button>
  <div class="bar-slot sq-1"><Menu label="Colours" icon="mdi:palette-outline" squares={7} items={menuItems(["view.family.nocturne", "view.family.whiteboard", "view.family.graphite", "view.family.tide", "view.family.sandstone", "view.family.loam"], context)} /></div>
  <button class="icon-button theme-control" type="button" aria-label={ui.mode === "dark" ? "Light mode" : "Dark mode"} title={tip("view.mode")} onclick={() => commands.run("view.mode", context)}><iconify-icon icon={ui.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Commands" title="Commands · Ctrl+K" onclick={() => { ui.paletteOpen = true; }}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
</div>

<style>
  .hub { text-decoration: none; color: var(--text); }
  .brand { justify-content: center; color: var(--text); }
  .title-field input { text-align: center; text-overflow: ellipsis; }
  .save-state.edited { color: var(--accent); }
</style>
