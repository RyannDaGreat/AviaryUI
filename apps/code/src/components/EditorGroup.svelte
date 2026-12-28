<!--
  EditorGroup — one editor group: a tab bar, a path bar with the file's actions, and the open tab's content (Monaco, a
  diff, a Markdown or live preview, a picture, or the empty start page). Groups sit side by side in the editor area.

  Props: group {{id, tabs, active}} one entry of layout.groups
-->
<script>
  import TabStrip from "../aviary/svelte/TabStrip.svelte";
  import MonacoEditor from "./MonacoEditor.svelte";
  import DiffView from "./DiffView.svelte";
  import ImageView from "./ImageView.svelte";
  import EmptyEditor from "./EmptyEditor.svelte";
  import PreviewTab from "./PreviewTab.svelte";
  import MarkdownTab from "./MarkdownTab.svelte";
  import {layout, tabLabel, openTab, reorderTabs, openFile} from "../lib/layout.svelte.js";
  import {dirty} from "../lib/editor/buffers.svelte.js";
  import {vfs} from "../lib/workspace.svelte.js";
  import {fileRole, imageMime} from "../lib/editor/languages.js";
  import {runCommand, hintOf} from "../lib/commands.svelte.js";
  import {settings} from "../lib/settings.svelte.js";
  import {renamePath, closeTabAsk, targetDir, reveal} from "../lib/file-ops.js";
  import {freeName} from "../lib/tree.js";
  import {join} from "../lib/paths.js";

  let {group} = $props();
  const focused = $derived(layout.activeGroup === group.id);
  const tab = $derived(group.tabs.find(item => item.id === group.active) ?? null);
  const items = $derived(group.tabs.map(item => ({id: item.id, name: tabLabel(item), title: item.path})));
  const role = $derived(tab ? fileRole(tab.path) : "");
  const onFile = $derived(tab?.kind === "file" && vfs.isFile(tab.path));
  const isText = $derived(onFile && vfs.isText(tab.path));
  const crumbs = $derived(tab ? tab.path.split("/").filter(Boolean) : []);
  const previewKind = $derived(role === "html" ? "preview" : role === "markdown" ? "markdown" : tab && imageMime(tab.path) === "image/svg+xml" ? "image" : "");

  /** Command. Rename the file of a tab (the tab strip's pencil). Throws a readable reason for a refused name. */
  function rename(id, name) {
    const target = group.tabs.find(item => item.id === id);
    if (target.kind !== "file") throw new Error("Only a file tab can be renamed");
    renamePath(target.path, name);
  }

  /** Command. The "+" button: a new empty file next to the open one. */
  function addFile() {
    const dir = targetDir();
    const path = join(dir, freeName("untitled.txt", name => vfs.exists(join(dir, name))));
    vfs.write(path, "");
    openFile(path, {group: group.id});
  }

  /** Command. Open the tab's file in its preview (page, Markdown or picture) to the side. */
  function preview() {
    openTab({kind: previewKind, path: tab.path}, {group: "side"});
  }
</script>

<div class="group" class:focused role="group" aria-label="Editor group" onpointerdowncapture={() => { layout.activeGroup = group.id; }}>
  <div class="theme-toolbar tab-bar">
    <TabStrip tabs={items} open={group.active} label="Open files" addLabel="New file"
      onselect={id => { group.active = id; layout.activeGroup = group.id; }} onclose={id => closeTabAsk(group.id, id)}
      onrename={rename} onadd={addFile} onorder={ids => reorderTabs(group.id, ids)}>
      {#snippet badge(item)}{@const entry = group.tabs.find(candidate => candidate.id === item.id)}{#if entry?.kind === "file" && dirty[entry.path]}<span class="dirty" title="Unsaved"></span>{/if}{/snippet}
    </TabStrip>
  </div>
  <div class="theme-toolbar path-bar">
    <div class="crumbs bar-text">
      {#if !tab}<span>No file open</span>
      {:else if tab.kind === "diff"}<span>{tab.other === "saved" ? "Saved text compared with your edits" : `${tab.other.slice(1)} compared with ${tab.path.slice(1)}`}</span>
      {:else}
        {#each crumbs as crumb, at}
          {#if at}<iconify-icon icon="mdi:chevron-right"></iconify-icon>{/if}
          <button type="button" class="crumb" class:last={at === crumbs.length - 1} onclick={() => reveal(at === crumbs.length - 1 ? tab.path : "/" + crumbs.slice(0, at + 1).join("/"))}>{crumb}</button>
        {/each}
      {/if}
    </div>
    <button type="button" class="theme-control icon-button" class:bar-primary={role === "run"} aria-label="Run file" title="Run  {hintOf('run.file')}" disabled={role !== "run"} onclick={() => runCommand("run.file")}><iconify-icon icon="mdi:play"></iconify-icon></button>
    <button type="button" class="theme-control icon-button" aria-label="Preview" title="Preview  {role === 'markdown' ? hintOf('view.markdownPreview') : hintOf('view.livePreview')}" disabled={!previewKind} onclick={preview}><iconify-icon icon="mdi:eye-outline"></iconify-icon></button>
    {#if tab?.kind === "diff"}
      <button type="button" class="theme-control icon-button" class:active={settings.diffInline} aria-pressed={settings.diffInline} aria-label="Inline diff" title="Inline" onclick={() => { settings.diffInline = !settings.diffInline; }}><iconify-icon icon="mdi:format-align-justify"></iconify-icon></button>
    {:else}
      <button type="button" class="theme-control icon-button" aria-label="Compare with saved" title="Compare  {hintOf('diff.saved')}" disabled={!isText} onclick={() => runCommand("diff.saved")}><iconify-icon icon="mdi:compare"></iconify-icon></button>
    {/if}
    <button type="button" class="theme-control icon-button" aria-label="Split editor" title="Split  {hintOf('view.splitEditor')}" onclick={() => runCommand("view.splitEditor")}><iconify-icon icon="mdi:view-split-vertical"></iconify-icon></button>
  </div>
  <div class="content">
    {#if !tab}
      <EmptyEditor />
    {:else if tab.kind === "file" && !vfs.isFile(tab.path)}
      <EmptyEditor />
    {:else if tab.kind === "file" && isText}
      <MonacoEditor groupId={group.id} path={tab.path} {focused} />
    {:else if tab.kind === "file" || tab.kind === "image"}
      {#key tab.id}<ImageView path={tab.path} />{/key}
    {:else if tab.kind === "diff"}
      {#key tab.id}<DiffView path={tab.path} other={tab.other} />{/key}
    {:else if tab.kind === "markdown"}
      {#key tab.id}<MarkdownTab path={tab.path} />{/key}
    {:else if tab.kind === "preview"}
      {#key tab.id}<PreviewTab path={tab.path} />{/key}
    {/if}
  </div>
</div>

<style>
  .group { display: flex; flex-direction: column; width: var(--full); height: var(--full); min-width: var(--zero); background: var(--background); }
  .tab-bar { flex: none; }
  .tab-bar :global(.theme-tab) { text-transform: none; letter-spacing: var(--letter-spacing); font-family: var(--font-interface); }  /* a tab is a file name: its case is part of the name */
  .content { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }
  .group:not(.focused) :global(.tab-bar button.active::before) { background: var(--strong-line); }  /* only the focused group's open tab is lit in the accent */
  .crumbs { flex: 1; gap: var(--space-small); min-width: var(--zero); }
  .crumb { border: var(--zero); background: none; padding: var(--zero); color: var(--muted); cursor: pointer; font: inherit; letter-spacing: inherit; white-space: nowrap; }
  .crumb:hover, .crumb.last { color: var(--text); }
  .dirty { flex: none; width: var(--dot-size); height: var(--dot-size); margin-left: var(--space-small); border-radius: 50%; background: var(--color-modified); }
</style>
