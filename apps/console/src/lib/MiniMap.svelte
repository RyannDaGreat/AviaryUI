<!--
  MiniMap [visual, general] — viewport overview. Copied from SvelteLib src/lib/MiniMap.svelte (commit d6ff5de).

  Shows a miniature of a pan/zoom world with the visible rectangle. It grows to include the view when the view goes past
  the world. Renders SVG; pass world-space content as children (an <image>, shapes, a <foreignObject>).
  Changes from SvelteLib (Penguin Console): colours and the frame come from the Aviary theme tokens; lines are one device
  pixel; pressing or dragging on it calls `onnavigate(worldX, worldY)` (the caller centres the view there); `worldOutline`
  can turn the world's outline off.

  Usage:
    <MiniMap viewport={{zoom, panX, panY}} {containerWidth} {containerHeight} worldBounds={{x: 0, y: 0, w: 1024, h: 512}}
             maxSize={160} onnavigate={(x, y) => actions.centerOn(x, y)} />
-->
<script>
  let {
    /** @type {{zoom: number, panX: number, panY: number}} */ viewport,
    /** @type {number} container width in CSS px */ containerWidth,
    /** @type {number} container height in CSS px */ containerHeight,
    /** @type {{x: number, y: number, w: number, h: number}} */ worldBounds = {x: 0, y: 0, w: 1000, h: 1000},
    /** @type {number} largest side of the minimap in CSS px */ maxSize = 150,
    /** @type {boolean} */ visible = true,
    /** @type {(x: number, y: number) => void} */ onnavigate = undefined,
    /** @type {boolean} outline the world; off when the content shows the world's edge and the frame would double it */ worldOutline = true,
    ariaLabel = "Minimap",
    children = undefined,
  } = $props();

  const visibleX = $derived(-viewport.panX / viewport.zoom);
  const visibleY = $derived(-viewport.panY / viewport.zoom);
  const visibleW = $derived(containerWidth / viewport.zoom);
  const visibleH = $derived(containerHeight / viewport.zoom);
  const unionX = $derived(Math.min(worldBounds.x, visibleX));
  const unionY = $derived(Math.min(worldBounds.y, visibleY));
  const unionW = $derived(Math.max(worldBounds.x + worldBounds.w, visibleX + visibleW) - unionX);
  const unionH = $derived(Math.max(worldBounds.y + worldBounds.h, visibleY + visibleH) - unionY);
  const minimapScale = $derived(Math.min(maxSize / unionW, maxSize / unionH));
  const width = $derived(Math.round(unionW * minimapScale));
  const height = $derived(Math.round(unionH * minimapScale));
  const strokeW = $derived(1 / minimapScale);  // one CSS pixel in world units
  const strokeHalf = $derived(strokeW / 2);

  let dragId = null;

  /** Command. Reports the world point under the pointer. */
  function navigate(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    onnavigate?.(unionX + (event.clientX - rect.left) / minimapScale, unionY + (event.clientY - rect.top) / minimapScale);
  }
</script>

<svg
  class={["minimap", {hidden: !visible, navigable: Boolean(onnavigate)}]}
  {width}
  {height}
  viewBox="{unionX} {unionY} {unionW} {unionH}"
  role="img"
  aria-label={ariaLabel}
  onpointerdown={event => { if (!onnavigate || event.button !== 0) return; event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); dragId = event.pointerId; navigate(event); }}
  onpointermove={event => { if (event.pointerId === dragId) navigate(event); }}
  onpointerup={() => { dragId = null; }}
  onpointercancel={() => { dragId = null; }}
>
  {#if children}{@render children()}{/if}
  {#if worldOutline}<rect x={worldBounds.x + strokeHalf} y={worldBounds.y + strokeHalf} width={Math.max(0, worldBounds.w - strokeW)} height={Math.max(0, worldBounds.h - strokeW)} class="minimap-world" stroke-width={strokeW} />{/if}
  <rect x={visibleX + strokeHalf} y={visibleY + strokeHalf} width={Math.max(0, visibleW - strokeW)} height={Math.max(0, visibleH - strokeW)} class="minimap-viewport" stroke-width={strokeW} />
</svg>

<style>
  .minimap { display: block; background: var(--canvas); overflow: hidden; touch-action: none; }
  .minimap.hidden { visibility: hidden; }
  .navigable { cursor: pointer; }
  .minimap-world { fill: none; stroke: var(--line); }
  .minimap-viewport { fill: color-mix(in srgb, var(--accent) 12%, transparent); stroke: var(--accent); }
</style>
