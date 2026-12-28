<script>
  import { app } from '../lib/store.svelte.js';
  import { renderLayer } from '../lib/render.js';
  import { getBoundsOf } from '../lib/model.js';
  import { unionRect } from '../lib/geom.js';

  const W = 200, H = 128;
  let html = $state('');
  let timer;
  let bounds = $state({ x: 0, y: 0, w: 1000, h: 700 });

  $effect(() => {
    // re-render only when the document changes (commit / undo / load), not on every live drag frame
    void app.rev;
    void app.doc;
    clearTimeout(timer);
    timer = setTimeout(() => {
      html = app.doc.layers.map((l) => renderLayer(l, {})).join('');
      recalc();
    }, 160);
  });
  function recalc() {
    let r = null;
    for (const a of app.doc.artboards) r = unionRect(r, a);
    for (const l of app.doc.layers) if (l.children.length) r = unionRect(r, getBoundsOf(l.children));
    r = r || { x: 0, y: 0, w: 1000, h: 700 };
    const pad = Math.max(r.w, r.h) * 0.08;
    bounds = { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
  }
  const scale = $derived(Math.min(W / bounds.w, H / bounds.h));
  const offX = $derived((W - bounds.w * scale) / 2);
  const offY = $derived((H - bounds.h * scale) / 2);
  const vis = $derived({
    x: -app.view.x / app.view.z, y: -app.view.y / app.view.z, w: app.vp.w / app.view.z, h: app.vp.h / app.view.z,
  });
  let dragging = false;
  function pan(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = (e.clientX - r.left - offX) / scale + bounds.x;
    const my = (e.clientY - r.top - offY) / scale + bounds.y;
    app.view.x = app.vp.w / 2 - mx * app.view.z;
    app.view.y = app.vp.h / 2 - my * app.view.z;
  }
  function down(e) { e.stopPropagation(); dragging = true; e.currentTarget.setPointerCapture(e.pointerId); pan(e); }
  function move(e) { if (dragging) pan(e); }
  function up() { dragging = false; }
</script>

<div class="minimap" data-testid="minimap" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} role="presentation">
  <svg width={W} height={H}>
    <g transform={`translate(${offX} ${offY}) scale(${scale}) translate(${-bounds.x} ${-bounds.y})`}>
      {#each app.doc.artboards as ab (ab.id)}
        <rect x={ab.x} y={ab.y} width={ab.w} height={ab.h} fill={ab.bg || '#fff'} />
      {/each}
      {@html html}
      <rect x={vis.x} y={vis.y} width={vis.w} height={vis.h} class="vp" vector-effect="non-scaling-stroke" />
    </g>
  </svg>
  <div class="cap">Navigator</div>
</div>

<style>
  .minimap { position: absolute; right: 12px; bottom: 12px; width: 200px; height: 128px; background: rgba(10, 18, 27, .88); border: 1px solid #2d4258; border-radius: 10px; overflow: hidden; box-shadow: 0 8px 24px rgba(0,0,0,.4); cursor: crosshair; }
  svg { display: block; pointer-events: none; }
  .vp { fill: rgba(90, 209, 255, .12); stroke: #5ad1ff; stroke-width: 1.5; }
  .cap { position: absolute; left: 8px; top: 4px; font: 600 9px Inter, system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #7d93a8; pointer-events: none; text-shadow: 0 1px 2px #000; }
</style>
