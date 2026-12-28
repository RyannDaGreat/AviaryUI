<!--
  MasterRail — in slide master view, the rail lists each master (a large thumbnail) with its layouts under it (smaller,
  indented), as presentation programs show them. Click one to edit it on the canvas; layouts show how many slides use
  them. The bar above inserts a layout (a copy of the one being edited), renames or deletes it, and closes master view.
-->
<script>
  import {tick} from "svelte";
  import SlideThumb from "../design/SlideThumb.svelte";
  import RenameLayoutDialog from "../design/RenameLayoutDialog.svelte";
  import {app} from "../lib/state/app.svelte.js";
  import {masterOverride, layoutUse} from "../design/theme-ops.js";
  import {selectMasterTarget, insertLayout, deleteLayout, closeMasterView, viewedMaster} from "../design/design-commands.svelte.js";
  import {designDialogs} from "../design/dialogs.svelte.js";
  import {titleOf} from "../commands/registry.svelte.js";

  let list = $state();
  const use = $derived(layoutUse(app.deck.slides));
  const layout = $derived(viewedMaster()?.layouts.find(l => l.id === app.masterTarget?.layoutId) ?? null);
  const used = $derived(layout ? use.get(layout.id) ?? 0 : 0);

  $effect(() => {  // keep the edited master or layout in view
    const key = app.masterTarget?.layoutId ?? app.masterTarget?.masterId;
    tick().then(() => list?.querySelector(`[data-key="${key}"]`)?.scrollIntoView({block: "nearest"}));
  });
</script>

<section class="rail fill-pane" aria-label="Masters">
  <div class="theme-toolbar" aria-label="Layout actions">
    <button class="icon-button theme-control" type="button" aria-label="Insert layout" onclick={insertLayout}><iconify-icon icon="mdi:view-grid-plus-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Rename layout" disabled={!layout} onclick={() => designDialogs.rename = layout.id}><iconify-icon icon="mdi:rename-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label={used ? `Layout in use (${used})` : "Delete layout"} disabled={!layout || used > 0} onclick={() => deleteLayout(layout.id)}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Close master view" title={titleOf("close-master", "Close master")} onclick={closeMasterView}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="master-list" bind:this={list} role="listbox" aria-label="Master and layouts" tabindex="-1">
    {#each app.deck.masters as master (master.id)}
      {@const current = app.masterTarget?.masterId === master.id && !app.masterTarget?.layoutId}
      <button class="item master" class:current data-key={master.id} type="button" role="option" aria-selected={current} aria-label={master.name} onclick={() => selectMasterTarget(master.id, null)}>
        <span class="frame"><SlideThumb deck={app.deck} override={masterOverride(master, null)} mode="edit" /></span>
        <span class="caption">{master.name}</span>
      </button>
      {#each master.layouts as item (item.id)}
        {@const on = app.masterTarget?.layoutId === item.id}
        {@const count = use.get(item.id) ?? 0}
        <button class="item layout" class:current={on} data-key={item.id} type="button" role="option" aria-selected={on} aria-label={item.name} onclick={() => selectMasterTarget(master.id, item.id)}>
          <span class="frame"><SlideThumb deck={app.deck} override={masterOverride(master, item)} mode="edit" /></span>
          <span class="caption"><span class="name">{item.name}</span>{#if count}<span class="count" title="Slides using it">{count}</span>{/if}</span>
        </button>
      {/each}
    {/each}
  </div>
</section>
<RenameLayoutDialog />

<style>
  .rail { display: flex; flex-direction: column; background: var(--panel); }
  .master-list { flex: 1; min-height: var(--zero); overflow-y: auto; padding: var(--space-medium) var(--space-medium) var(--space-medium) var(--space-small); margin-top: calc(-1 * var(--line-width)); outline: none;
    display: flex; flex-direction: column; gap: var(--space-medium); }
  .item { display: flex; flex-direction: column; gap: var(--space-small); width: var(--full); padding: var(--zero); border: 0; background: none; color: var(--muted); text-align: left; cursor: pointer; }
  .item.layout { padding-left: var(--rail-indent); }
  .frame { display: block; line-height: 0; box-shadow: 0 0 0 var(--line-width) var(--line); }
  .item:hover .frame { box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .current .frame { box-shadow: 0 0 0 calc(2 * var(--line-width)) var(--accent); }
  .current .caption { color: var(--accent); }
  .caption { display: flex; justify-content: space-between; gap: var(--space-small); font-size: var(--layout-tile-label); white-space: nowrap; }
  .name { overflow: hidden; text-overflow: ellipsis; }
  .count { font-family: var(--font-code); }
</style>
