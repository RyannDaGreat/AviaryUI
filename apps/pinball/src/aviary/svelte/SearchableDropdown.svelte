<script>
  import {tick} from 'svelte';
  import {autoUpdate, computePosition, flip, offset, size} from '@floating-ui/dom';
  import {Search, ChevronDown} from 'lucide-svelte';
  import Dropdown from './Dropdown.svelte';
  import {searchItems, searchSyntaxError} from '../javascript/fuzzy-search.js';
  import MatchedText from './MatchedText.svelte';

  let {id, label, items, value = '', placeholder = 'Select…', searchPlaceholder = 'Search…', emptyMessage = 'No matching options', widen = 1, search = true, decorate, onchange, trigger: triggerSnippet, item: itemSnippet} = $props();
  let query = $state('');
  let open = $state(false);
  let root = $state();
  let error = $derived(searchSyntaxError(query));
  // `decorate(query, found)` may add rows to the search result (a typed value); a row without match runs shows its label plain.
  let filtered = $derived(error ? [] : (decorate ? decorate(query, searchItems(items, query)) : searchItems(items, query)).map(item => item._searchRuns ? item : {...item, _searchRuns: [{text: item.label, matched: false}]}));
  let currentLabel = $derived(items.find(item => item.value === value)?.label || placeholder);

  $effect(() => { if (!open) query = ''; });  // a closed menu forgets its search, so it opens on the full list

  $effect(() => {
    if (!open || !root) return;
    let disposed = false;
    let cleanup;
    let focused = false;
    let revision = 0;
    tick().then(() => {
      if (disposed) return;
      const trigger = root.querySelector('.dd-trigger');
      const menu = root.querySelector('.dd-menu');
      const inset = parseFloat(getComputedStyle(menu.querySelector('.dd-header')).paddingLeft), line = parseFloat(getComputedStyle(root).getPropertyValue('--line-width'));  // window margin: the header's inset, --space-small in px
      // Margin above and below only. A side margin would push a menu off the edge of a trigger that sits on the window edge; the menu flips to an edge-aligned placement instead.
      const padding = {top: inset, bottom: inset, left: 0, right: 0};

      /** Command. Anchor the menu, fit available space, and focus search on first placement. */
      async function positionMenu() {
        const current = ++revision;
        const position = await computePosition(trigger, menu, {
          placement: 'bottom-start', strategy: 'fixed',
          // The menu's edges lie on the trigger's: one shared line, never shifted by a few pixels to fit. No room: flip above, or align right edges.
          middleware: [offset(-line), flip({padding, fallbackPlacements: ['top-start', 'bottom-end', 'top-end']}), size({padding,
            /** Command. Match the trigger width (times widen) and constrain the floating menu height. */
            apply({rects, availableHeight, availableWidth}) {
              const list = menu.querySelector('.dd-list'), row = list.querySelector('.dd-item')?.getBoundingClientRect().height || 1, chrome = menu.getBoundingClientRect().height - list.getBoundingClientRect().height;
              const width = `${Math.min(rects.reference.width * widen, availableWidth)}px`;  // min-width too: a theme's min-width: 100% would mean the whole window
              Object.assign(menu.style, {width, minWidth: width, maxHeight: `${Math.max(0, chrome + Math.floor((availableHeight - chrome) / row) * row)}px`});  // the list gets whole rows of the space below the header
            }
          })]
        });
        if (disposed || current !== revision) return;
        Object.assign(menu.style, {left: `${position.x}px`, top: `${position.y}px`, visibility: 'visible'});
        root.dataset.placement = position.placement.split('-')[0];
        if (!focused) { root.querySelector('input')?.focus({preventScroll: true}); focused = true; }  // `search = false` has no input: focus stays on the trigger, which takes the arrow keys
      }

      cleanup = autoUpdate(trigger, menu, positionMenu);
    });
    return () => { disposed = true; cleanup?.(); };
  });
</script>

<div class="searchable-dropdown" class:no-search={!search} bind:this={root} data-input-scope={open ? 'dropdown' : undefined}>
  {#snippet empty()}<span class="dropdown-empty" role={error ? "alert" : undefined}>{error || emptyMessage}</span>{/snippet}
  <Dropdown {id} ariaLabel={label} items={filtered} {value} {placeholder} {onchange} bind:open footer={filtered.length ? undefined : empty}>
    {#snippet trigger(current)}
      {#if triggerSnippet}{@render triggerSnippet(current)}{:else}<span class="dropdown-value">{currentLabel}</span><ChevronDown size={14} />{/if}
    {/snippet}
    {#snippet header()}
      {#if search}<div class="dropdown-search"><Search size={14} /><input bind:value={query} aria-invalid={Boolean(error)} aria-label={`Search ${label.toLowerCase()}`} placeholder={searchPlaceholder} autocomplete="off" /></div>{/if}
    {/snippet}
    {#snippet item(option)}{#if itemSnippet}{@render itemSnippet(option)}{:else}<span><MatchedText runs={option._searchRuns} /></span>{/if}{/snippet}
  </Dropdown>
</div>

<style>
  /* A bar's dropdown: the search row is one bar high and each option half a bar, so the list takes whole rows. */
  .searchable-dropdown, .searchable-dropdown :global(.dd) { width: 100%; }
  .searchable-dropdown :global(.dd) { --dd-row-height: calc(var(--toolbar-height) / 2); }
  .searchable-dropdown :global(.dd > .dd-menu) { position: fixed; visibility: hidden; z-index: var(--overlay-z-index); display: flex; flex-direction: column; }  /* hidden until floating-ui places it in the window */
  .searchable-dropdown :global(.dd-header) { flex-shrink: 0; padding: 0 var(--space-small); height: var(--preset-search-height); }
  .searchable-dropdown :global(.dd-list) { max-height: none; min-height: 0; }
  .searchable-dropdown :global(.dropdown-value) { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }  /* the trigger's label, also in a caller's own trigger */
  .searchable-dropdown.no-search :global(.dd-header) { height: 0; border-bottom: 0; overflow: hidden; }  /* a list without search: the header stays (the menu reads its inset) but takes no room */
  .dropdown-search { height: 100%; display: flex; align-items: center; gap: var(--space-small); color: var(--muted); }
  .searchable-dropdown .dropdown-search input { width: 100%; min-width: 0; min-height: 0; border: 0; background: transparent; outline: none; box-shadow: none; }  /* no focus frame inside the menu's; outranks a theme's dialog-input focus rule */
</style>
