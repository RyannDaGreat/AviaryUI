<!--
  CommandPalette: every command of a registry (javascript/commands.js), searchable. Mount it once, with the registry and
  the app's context: <CommandPalette {commands} {context} bind:open />. It registers its own shortcut, Ctrl/Cmd+K or
  Ctrl/Cmd+Shift+P (which also works from a text field), and its hint "Commands".
  Fuzzy search highlights the matched letters; a blank search lists the recently run commands first. Each row shows its
  shortcut as key caps and its state (On/Off). ↑/↓ move and skip disabled rows, Enter runs, Escape or a click outside
  closes, and the focus goes back to where it was before the palette opened.
-->
<script>
  import {onMount} from 'svelte';
  import {paletteSearch} from '../javascript/palette-search.js';
  import {searchSyntaxError} from '../javascript/fuzzy-search.js';
  import MatchedText from './MatchedText.svelte';
  import KeyCombo from './KeyCombo.svelte';

  let {commands, context = {}, open = $bindable(false), placeholder = 'Search commands…', enabled = () => true} = $props();  // enabled: false while the app cannot take the palette (a dialog is open): no key, no bar hint
  const uid = $props.id();
  let dialog, input, list;
  let previous = null;  // the element that had focus before the palette opened
  let previousRange = null;  // the text selection inside it, so a text editor gets its caret back
  let query = $state('');
  let cursor = $state(null);  // id of the highlighted row; null: the first enabled row
  let error = $derived(searchSyntaxError(query));
  let rows = $derived(open && !error ? paletteSearch(commands.palette(context), query, commands.recent) : []);
  let active = $derived.by(() => {
    const at = rows.findIndex(row => row.id === cursor && !row.disabled);
    return at >= 0 ? at : rows.length ? 0 : -1;  // the top row holds the highlight even when it is disabled: a typed "delete" must not run a scattered fuzzy hit below it; Enter on it does nothing
  });

  onMount(() => commands.register({id: 'command-palette', label: 'Command palette', hint: 'Commands', keys: ['Mod', 'K'], aliases: [['Mod', 'Shift', 'P']],
    palette: false, typing: true, enabled: () => !open && enabled(), run: () => { open = true; }}));
  $effect(() => { if (open && !dialog.open) show(); else if (!open && dialog.open) close(); });
  $effect(() => { if (active >= 0) list.children[active]?.scrollIntoView({block: 'nearest'}); });

  /** Command. Show the dialog with an empty search and focus it, remembering where the focus was. */
  function show() {
    previous = document.activeElement;
    const selection = getSelection();
    previousRange = previous?.isContentEditable && selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    query = '';
    cursor = null;
    dialog.showModal();
    input.focus();
  }
  /** Command. Close the dialog, mark the palette closed and give the focus back to where it was. */
  function close() {
    if (dialog.open) dialog.close();
    open = false;
    if (previous instanceof HTMLElement && previous.isConnected) {
      previous.focus({preventScroll: true});
      if (previousRange) { const selection = getSelection(); selection.removeAllRanges(); selection.addRange(previousRange); }
    }
    previous = null;
    previousRange = null;
  }
  /** Command. Close the palette, then run the row's command (so a command that moves the focus keeps it). */
  function runAt(index) {
    const row = rows[index];
    if (!row || row.disabled) return;
    close();
    commands.run(row.id, context);
  }
  /** Command. Move the highlight to the next enabled row in this direction, wrapping round. */
  function move(direction) {
    let at = active;
    for (let step = 0; step < rows.length; step++) {
      at = (at + direction + rows.length) % rows.length;
      if (!rows[at].disabled) { cursor = rows[at].id; return; }
    }
  }
  /** Command. The palette's keys, from its search field. */
  function keydown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); move(event.key === 'ArrowDown' ? 1 : -1); }
    else if (event.key === 'Enter') { event.preventDefault(); runAt(active); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
  }
  /** Command. A pointer click outside the dialog's box (on the backdrop) closes it; keyboard clicks carry no position. */
  function outside(event) {
    const box = dialog.getBoundingClientRect();
    if (event.detail && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) close();
  }
</script>

<dialog class="command-palette theme-dialog" bind:this={dialog} aria-label="Command palette" onclick={outside} oncancel={event => { event.preventDefault(); close(); }} onclose={() => open && close()}>
  <div class="palette-search">
    <span class="palette-icon"><iconify-icon icon="mdi:magnify"></iconify-icon></span>
    <input bind:this={input} bind:value={query} oninput={() => cursor = null} onkeydown={keydown} {placeholder} aria-label="Search commands" autocomplete="off" spellcheck="false"
      role="combobox" aria-expanded="true" aria-controls="{uid}-list" aria-activedescendant={active >= 0 ? `${uid}-${rows[active].id}` : undefined} />
    <button class="palette-close" type="button" aria-label="Close command palette" data-tooltip-none onclick={close}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="palette-list" id="{uid}-list" role="listbox" aria-label="Commands" bind:this={list}>
    {#each rows as row, i (row.id)}
      <!-- svelte-ignore a11y_click_events_have_key_events (The keys are the search field's: ↑/↓ and Enter. Pressing a row keeps the focus there.) -->
      <div id="{uid}-{row.id}" class="palette-row" role="option" tabindex="-1" aria-selected={i === active} aria-disabled={row.disabled || undefined}
        onpointerdown={event => event.preventDefault()} onclick={() => runAt(i)} onpointermove={() => { if (!row.disabled) cursor = row.id; }}>
        <span class="palette-icon">{#if row.icon}<iconify-icon icon={row.icon}></iconify-icon>{/if}</span>
        <span class="palette-label"><MatchedText runs={row._searchRuns} /></span>
        {#if row.state !== undefined}<span class="palette-state">{row.state}</span>{/if}
        {#if row.keys}<KeyCombo keys={row.keys} aliases={row.aliases} />{/if}
      </div>
    {/each}
    {#if !rows.length}<p class="palette-empty" role={error ? 'alert' : undefined}>{error || 'No matching commands'}</p>{/if}
  </div>
</dialog>

<style>
  /* A floating palette: rounded, which sets it apart from the docked panes (a justified exception in the skill). Whole
     squares wide; the search row is one square, each command row half a square, and the list shows whole rows. */
  .command-palette {
    --palette-row: calc(var(--toolbar-height) / 2);
    width: var(--palette-width); max-width: calc(var(--full) - 2 * var(--space-large)); max-height: none; padding: var(--zero);
    margin: var(--palette-top) auto auto max(var(--space-large), round(down, calc((var(--full) - var(--palette-width)) / 2), var(--line-width)));  /* centred on a whole pixel: auto margins put an odd width on a half pixel and blur its lines */
    border: var(--line-width) solid var(--strong-line); border-radius: var(--palette-radius); background: var(--panel); color: var(--text); overflow: hidden;
  }
  .palette-icon { flex: none; width: var(--toolbar-height); height: var(--full); display: grid; place-items: center; color: var(--muted); }  /* the icon column: one square, so every label starts on the search text's column */
  /* The search row: a borderless section of the palette, one square tall, with its icon and Close at bar size. */
  .palette-search { display: flex; align-items: center; height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); }
  .palette-search iconify-icon { transform: scale(var(--button-icon-scale)); }
  .palette-search input { flex: 1; min-width: var(--zero); height: var(--full); padding: var(--zero); border: var(--zero); outline: none; box-shadow: none; background: transparent; color: var(--text); font-size: var(--font-size-normal); }  /* no frame inside the palette's frame; outranks a theme's dialog-input focus rule */
  .palette-close { flex: none; width: var(--toolbar-height); height: var(--full); display: grid; place-items: center; padding: var(--zero); border: var(--zero); background: transparent; color: var(--muted); cursor: pointer; }
  .palette-close:hover { background: var(--hover); color: var(--text); }  /* the hover fills the whole square */
  /* At most --palette-rows rows, and never more than the window holds below the palette's top; always whole rows. */
  .palette-list { max-height: min(calc(var(--palette-rows) * var(--palette-row)), round(down, calc(100dvh - 2 * var(--palette-top) - var(--toolbar-height)), var(--palette-row))); overflow-y: auto; }
  .palette-row { display: flex; align-items: center; height: var(--palette-row); padding-right: var(--text-inset); cursor: pointer; white-space: nowrap; }  /* the highlight meets both side edges: no inset stripe */
  .palette-row > :is(.palette-state, :global(.key-combo)) { margin-left: var(--space-small); }  /* no gap after the icon column, so the label starts exactly on the search text's column */
  .palette-row[aria-selected='true'] { background: var(--hover); color: var(--accent); }
  .palette-row[aria-disabled] { color: var(--muted); cursor: default; }
  .palette-label { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .palette-state { flex: none; color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }  /* a readout, like a bar's status text */
  .palette-empty { display: flex; align-items: center; height: var(--palette-row); margin: var(--zero); padding-left: var(--toolbar-height); color: var(--muted); }
</style>
