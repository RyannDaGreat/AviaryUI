<!--
  TabStrip — one row of named tabs that scrolls sideways, with a rename field, Rename and Close tools on the open tab, and a New tab button.
  Usage: <TabStrip tabs={[{id: 1, name: "a"}]} open={1} onselect={id => ...} onrename={(id, name) => ...} onclose={id => ...} onadd={() => ...} onorder={ids => ...} addLabel="New tab" />
  Drag a tab to reorder; double-click or the pencil to rename. badge(tab), a snippet, is drawn after a tab's name.
  onrename throws to refuse a name: the strip asks, then keeps the field open (OK) or the old name (Cancel name).
-->
<script>
  import {tick} from "svelte";
  import {ask} from "../javascript/ask.svelte.js";
  import {reorder} from "../javascript/reorder.js";
  import {scrollEdges} from "../javascript/scroll-edges.js";

  let {tabs, open = null, label = "Tabs", class: className = "", onselect, onrename, onclose, closable = () => true, onadd, addLabel = "New tab", onorder, lit = () => false, onhover = () => {}, badge} = $props();
  let editing = $state(null), dragging = $state(false), width = $state(0), asking = false, strip;

  $effect(() => {  // keep the open tab in view, once a drag ends: scrolling mid-drag would move the grab-time midpoints
    if (dragging) return;
    const index = tabs.findIndex(tab => tab.id === open);
    void [editing, width, tabs.map(tab => tab.name)];  // widths change with names, the rename field and the room the bar gives
    tick().then(() => {
      const tab = strip.children[index];
      if (tab) strip.scrollLeft = Math.min(tab.offsetLeft, Math.max(strip.scrollLeft, tab.offsetLeft + tab.offsetWidth - strip.clientWidth));
    });
  });
  const focus = input => { input.focus(); input.select(); };
  /** Pure function. The reorder action's options for one tab: the caller gets the new order of ids, live while it drags. */
  const lift = tab => ({id: String(tab.id), axis: "x", items: () => new Map(tabs.map((entry, at) => [String(entry.id), strip.children[at]])), onorder: (ids, done) => { onorder(ids.map(id => tabs.find(entry => String(entry.id) === id).id)); dragging = !done; }});
  /** Command. Renames on Enter or blur; a refused name asks, then keeps the edit open (OK) or the old name (Cancel name). */
  async function commit(tab, input) {
    if (editing !== tab.id || asking) return;  // Escape already cancelled; the question's own blur
    let reason;
    try { onrename(tab.id, input.value); editing = null; return; } catch (caught) { reason = caught.message; }
    asking = true;
    const choice = await ask("Name not allowed", `${reason}. Try another name.`, [{value: "cancel", label: "Cancel name"}, {value: "ok", label: "OK"}]);
    asking = false;
    if (choice === "cancel") editing = null; else input.focus();
  }
  /** Command. Opens the rename field of a tab by id. */
  export const edit = id => { editing = id; };
</script>

<div class="tab-strip {className}" style:--tabs={tabs.length}>
  <div class="strip scroll-edges" role="group" aria-label={label} bind:this={strip} bind:clientWidth={width} use:scrollEdges>
    {#each tabs as tab, index (tab.id)}
      <div class="tab">
        {#if editing === tab.id}
          <input class="theme-control" value={tab.name} size={Math.max(4, tab.name.length)} use:focus aria-label="Tab name" onblur={event => commit(tab, event.target)} onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); event.target.blur(); } if (event.key === "Escape") editing = null; event.stopPropagation(); }} />
        {:else}
          <button class="theme-control theme-tab" class:active={open === tab.id} class:lit={lit(tab)} type="button" aria-current={open === tab.id || undefined} title={tab.title} onpointerenter={() => onhover(tab)} onpointerleave={() => onhover(null)} use:reorder={lift(tab)} onclick={() => onselect(tab.id)} ondblclick={() => { editing = tab.id; }}><span>{tab.name}</span>{@render badge?.(tab)}<span class="tab-room"></span></button>
          {#if open === tab.id}<span class="tab-tools">  <!-- Only the open tab has tools, so a stray click never closes another tab. -->
            <button type="button" aria-label="Rename tab" onclick={() => { editing = tab.id; }}><iconify-icon icon="mdi:pencil-outline"></iconify-icon></button>
            {#if closable(tab, index)}<button type="button" aria-label="Close tab" onclick={() => onclose(tab.id)}><iconify-icon icon="mdi:close"></iconify-icon></button>{/if}
          </span>{/if}
        {/if}
      </div>
    {/each}
  </div>
  <button class="new-tab icon-button theme-control" type="button" aria-label={addLabel} data-tooltip-none onclick={onadd}><iconify-icon icon="mdi:plus"></iconify-icon></button>
</div>

<style>
  /* In a bar, the strip grows to its tabs' whole width only after the bar's dropdowns (.bar-dropdown) have theirs; as space runs out its tabs narrow first,
     to --tab-readable, then the dropdowns narrow, then the tabs go on to one square, then the strip scrolls, down to one tab and the New tab square. Buttons never move. */
  .tab-strip { --narrowest: calc(var(--tabs) * var(--tab-readable) + var(--toolbar-step));  /* every tab still readable */
    position: relative; display: flex; flex: 1 1000 var(--narrowest); min-width: calc(min(var(--tabs), 1) * var(--toolbar-height) + var(--toolbar-step)); max-width: max-content; height: 100%; margin-right: auto; }
  .strip { position: relative; display: flex; min-width: 0; }
  .tab, .tab > button, .new-tab { height: 100%; min-height: 0; }
  .tab:global(.reorder-dragged) { position: relative; z-index: 1; }  /* the dragged tab passes over its neighbours */
  .tab > button.lit { background: var(--selection); color: var(--accent); }  /* a caller marks it, e.g. its name is hovered in the SQL */
</style>
