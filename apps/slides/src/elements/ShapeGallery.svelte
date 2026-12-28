<!--
  ShapeGallery — every shape preset as a small drawing, grouped (Basic, Arrows, Stars & banners, Callouts, Flowchart,
  Math), with a search field on top (a borderless section of its menu). Put it in a kit Dropdown's header snippet.
  Enter picks the first match. Props: onpick(key), current (the key to mark), columns (tiles per row).
-->
<script>
  import {GEOMS, GEOM_GROUPS, geomPath, geomExtras} from "../lib/model/shapes.js";

  let {onpick, current = null, columns = 12} = $props();
  let query = $state("");
  let input = $state();
  const PREVIEW = 24;  // preview drawing box (units): the gallery draws each preset in a 24 x 24 box, like an icon
  const INSET = 2;  // units of margin round a preview, so outlines are not clipped

  const groups = $derived(GEOM_GROUPS.map(group => ({
    group,
    keys: Object.entries(GEOMS).filter(([key, g]) => g.group === group && matches(g.name, key)).map(([key]) => key),
  })).filter(g => g.keys.length));

  /** Pure function. Whether every word of the query occurs in the preset's name or key. @example // matches("Right arrow", "arrowRight") with query "arr ri" -> true */
  function matches(name, key) {
    const hay = `${name} ${key}`.toLowerCase();
    return query.toLowerCase().split(/\s+/).filter(Boolean).every(word => hay.includes(word));
  }

  /** Pure function. A preset's preview: outline and marks in the preview box. @param {string} key */
  function preview(key) {
    const el = {geom: key, w: PREVIEW - 2 * INSET, h: PREVIEW - 2 * INSET};
    return {d: geomPath(el), ...geomExtras(el), open: GEOMS[key].open};
  }

  /** Command. Enter picks the first match. @param {KeyboardEvent} e */
  function keydown(e) {
    if (e.key !== "Enter") return;
    const first = groups[0]?.keys[0];
    e.preventDefault();
    e.stopPropagation();
    if (first) onpick(first);
  }

  $effect(() => { input?.focus({preventScroll: true}); });
</script>

<div class="gallery" style:--columns={columns}>
  <label class="search">
    <iconify-icon icon="mdi:magnify"></iconify-icon>
    <input bind:this={input} type="text" placeholder="Search shapes" aria-label="Search shapes" bind:value={query} onkeydown={keydown} />
  </label>
  <div class="groups">
    {#each groups as {group, keys}}
      <div class="caption">{group}</div>
      <div class="grid">
        {#each keys as key}
          {@const p = preview(key)}
          <button type="button" class="tile" class:on={key === current} title={GEOMS[key].name} aria-label={GEOMS[key].name} onclick={() => onpick(key)}>
            <svg viewBox="{-INSET} {-INSET} {PREVIEW} {PREVIEW}" aria-hidden="true">
              {#each p.back as d}<path class="shape" {d} />{/each}
              <path class="shape" class:open={p.open} d={p.d} />
              {#each p.details as detail}<path class="detail" class:line={detail.line} d={detail.d} />{/each}
            </svg>
          </button>
        {/each}
      </div>
    {:else}
      <div class="empty">No shape matches “{query}”</div>
    {/each}
  </div>
</div>

<style>
  .gallery { display: flex; flex-direction: column; margin: calc(-1 * var(--gallery-pad-y)) calc(-1 * var(--gallery-pad-x)); }  /* the search row and the list run edge to edge of the menu, past the header's padding */
  .search { display: flex; align-items: center; gap: var(--space-small); height: var(--toolbar-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); color: var(--muted); }
  .search input { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); outline: none; background: transparent; color: var(--text); font: inherit; }
  .groups { max-height: var(--gallery-height); overflow: auto; padding: var(--space-small) var(--gallery-pad-x) var(--gallery-pad-x); }
  .caption { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); padding: var(--space-small) var(--zero); }
  .grid { display: grid; grid-template-columns: repeat(var(--columns), 1fr); }
  .tile { aspect-ratio: 1; display: grid; place-items: center; padding: var(--space-small); min-height: var(--zero); border: var(--line-width) solid var(--line); margin: var(--zero) var(--zero) calc(-1 * var(--line-width)) calc(-1 * var(--line-width)); background: var(--raised); color: var(--text); cursor: pointer; position: relative; }
  .tile:hover, .tile.on { z-index: var(--sticky-layer); border-color: var(--strong-line); background: var(--hover); }
  .tile.on { color: var(--accent); }
  svg { width: var(--full); height: var(--full); overflow: visible; }
  .shape { fill: color-mix(in srgb, currentColor 18%, transparent); stroke: currentColor; stroke-width: var(--line-width); stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .shape.open { fill: none; }
  .detail { fill: color-mix(in srgb, currentColor 22%, transparent); stroke: currentColor; stroke-width: var(--line-width); vector-effect: non-scaling-stroke; }
  .detail.line { fill: none; }
  .empty { color: var(--muted); padding: var(--space-medium) var(--zero); }
</style>
