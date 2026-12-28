<!--
  Overlay: everything the editor draws over the artwork, in screen space: selection outlines and transform handles, anchors
  and bezier handles, the pen's rubber band, the pencil trail, marquee, smart guides, gradient handles, artboard names and
  the selected artboard's frame. It never intercepts the pointer except on handles (data-handle); the canvas reads those.
-->
<script>
  import {editor} from "../editor/store.svelte.js";
  import {nodeSubpaths, subpathsToD, mul, apply, nodeMatrix, isEmptyBox, subpathsBox} from "../doc/geom.js";
  import {parentMatrix} from "../editor/commands.js";
  import {gradientFrame, editableSubpaths} from "./tools.js";
  import {HANDLE_SIZE, ROTATE_ZONE, RESIZE_HANDLES, boxHandles} from "./overlay-geometry.js";

  let {vp} = $props();
  const GRADIENT_DOT = 5;  // radius of a gradient stop marker (px)
  const ANCHOR_HALF = 4;  // half the side of an anchor square (px)
  const BEZIER_DOT = 3.5;  // radius of a bezier handle knob (px)
  const RING_STEPS = 64;  // segments of a radial gradient's ring

  const view = $derived([vp.zoom, 0, 0, vp.zoom, vp.panX, vp.panY]);
  /** Query. World point to screen point under the current viewport (reads `vp`): (x, y) -> {x, y}. */
  const toScreen = (x, y) => ({x: x * vp.zoom + vp.panX, y: y * vp.zoom + vp.panY});
  /** Query. A node's local-to-world matrix [a, b, c, d, e, f] (its parents' matrices times its own; reads the editor index). */
  const worldMatrix = id => mul(parentMatrix(editor.index, id), nodeMatrix(editor.index.get(id).node));
  /** Pure function. A matrix as an SVG transform string. @example matrixStr([1, 0, 0, 1, 5, 7]) // "matrix(1 0 0 1 5 7)" */
  const matrixStr = m => `matrix(${m.join(" ")})`;
  const tool = $derived(editor.tool);

  /** Query. The outline of a node for drawing: its path in screen space, or its box for groups and text. */
  function outline(id) {
    const n = editor.index.get(id)?.node;
    if (!n) return null;
    const subs = n.type === "text" ? null : nodeSubpaths(n);
    if (subs) return {kind: "path", d: subpathsToD(subs), transform: matrixStr(mul(view, worldMatrix(id)))};
    const b = editor.boxOf(id);
    if (!b || isEmptyBox(b)) return null;
    const a = toScreen(b.x1, b.y1), c = toScreen(b.x2, b.y2);
    return {kind: "box", x: a.x, y: a.y, w: c.x - a.x, h: c.y - a.y};
  }

  const selected = $derived(editor.selection.map(outline).filter(Boolean));
  const hovered = $derived(editor.ui.hover && !editor.selection.includes(editor.ui.hover) ? outline(editor.ui.hover) : null);
  const box = $derived.by(() => {
    const b = editor.selectionBox;
    if (isEmptyBox(b)) return null;
    const a = toScreen(b.x1, b.y1), c = toScreen(b.x2, b.y2);
    return {x: a.x, y: a.y, w: c.x - a.x, h: c.y - a.y};
  });
  const showBox = $derived(box && tool === "select" && !editor.editingText);
  const dragging = $derived(editor.gestureBase !== null);

  /** Query. Anchors (and the bezier handles worth showing) of the nodes the direct-select and pen tools edit. */
  const anchorViews = $derived.by(() => {
    const ids = tool === "pen" && editor.ui.pen ? [editor.ui.pen.id] : tool === "direct" ? editor.selection : [];
    const out = [];
    for (const id of ids) {
      const n = editor.index.get(id)?.node, subs = editableSubpaths(n);
      if (!subs) continue;
      const W = worldMatrix(id);
      subs.forEach((sp, si) => sp.pts.forEach((p, i) => {
        const key = `${id}:${si}:${i}`, a = toScreen(...Object.values(apply(W, p.x, p.y)));
        const selectedAnchor = editor.anchors.includes(key);
        const last = tool === "pen" && editor.ui.pen && si === editor.ui.pen.sub && i === sp.pts.length - 1;
        const n2 = sp.pts.length, prev = (i - 1 + n2) % n2, next = (i + 1) % n2;
        const neighbourSelected = (sp.closed || i > 0) && editor.anchors.includes(`${id}:${si}:${prev}`) || (sp.closed || i < n2 - 1) && editor.anchors.includes(`${id}:${si}:${next}`);
        const showIn = selectedAnchor || last || (editor.anchors.includes(`${id}:${si}:${prev}`) && (sp.closed || i > 0));
        const showOut = selectedAnchor || last || (editor.anchors.includes(`${id}:${si}:${next}`) && (sp.closed || i < n2 - 1));
        /** Query. The screen position and key of one bezier handle, or null when hidden or sitting on its anchor. */
        const handle = (hx, hy, show, which) => {
          if (!show || (Math.abs(hx - p.x) < 1e-9 && Math.abs(hy - p.y) < 1e-9)) return null;
          const h = apply(W, hx, hy), s = toScreen(h.x, h.y);
          return {...s, key: `bez:${id}:${si}:${i}:${which}`};
        };
        out.push({key, ...a, selected: selectedAnchor, last, first: i === 0, handles: [handle(p.ix, p.iy, showIn, "i"), handle(p.ox, p.oy, showOut, "o")].filter(Boolean), neighbourSelected});
      }));
    }
    return out;
  });

  /** Query. The pen's rubber band from its last anchor to the pointer (a curve when the last anchor has an out handle). */
  const rubber = $derived.by(() => {
    const cur = editor.ui.pen, hover = editor.ui.penHover;
    if (tool !== "pen" || !cur || !hover) return null;
    const n = editor.index.get(cur.id)?.node;
    const sp = n?.subpaths[cur.sub];
    if (!sp?.pts.length) return null;
    const last = sp.pts[sp.pts.length - 1], W = worldMatrix(cur.id);
    const p = toScreen(...Object.values(apply(W, last.x, last.y))), o = toScreen(...Object.values(apply(W, last.ox, last.oy))), q = toScreen(hover.x, hover.y);
    const first = sp.pts[0], f = toScreen(...Object.values(apply(W, first.x, first.y)));
    return {d: `M${p.x} ${p.y}C${o.x} ${o.y} ${q.x} ${q.y} ${q.x} ${q.y}`, closeAt: sp.pts.length > 1 && Math.hypot(q.x - f.x, q.y - f.y) < ROTATE_ZONE / 2 ? f : null};
  });

  const pencil = $derived(editor.ui.pencil ? editor.ui.pencil.map(p => toScreen(p.x, p.y)).map(p => `${p.x},${p.y}`).join(" ") : null);
  const marquee = $derived.by(() => {
    const m = editor.ui.marquee;
    if (!m) return null;
    const a = toScreen(m.x1, m.y1), c = toScreen(m.x2, m.y2);
    return {x: a.x, y: a.y, w: c.x - a.x, h: c.y - a.y};
  });
  const guides = $derived(editor.guides.map(g => ({a: toScreen(g.x1, g.y1), b: toScreen(g.x2, g.y2)})));

  /** Query. Gradient handles for the gradient tool: the line or ring, its end handles and stop markers. */
  const gradient = $derived.by(() => {
    if (tool !== "gradient" || editor.selection.length !== 1) return null;
    const id = editor.selection[0], n = editor.index.get(id)?.node, g = n?.fill;
    if (!g || !g.stops) return null;
    const frame = gradientFrame(id);
    if (!frame) return null;
    /** Query. A point in the gradient's own frame to a screen point: (fx, fy) -> {x, y}. */
    const s = (fx, fy) => { const w = frame.toWorld(fx, fy); return toScreen(w.x, w.y); };
    if (g.type === "linear") {
      const a = s(g.x1, g.y1), b = s(g.x2, g.y2);
      return {type: "linear", a, b, stops: g.stops.map(st => ({...s(g.x1 + (g.x2 - g.x1) * st.offset, g.y1 + (g.y2 - g.y1) * st.offset), color: st.color}))};
    }
    const c = s(g.cx, g.cy), ring = Array.from({length: RING_STEPS + 1}, (_, i) => s(g.cx + g.r * Math.cos(i / RING_STEPS * 2 * Math.PI), g.cy + g.r * Math.sin(i / RING_STEPS * 2 * Math.PI)));
    return {type: "radial", c, r: s(g.cx + g.r, g.cy), ring: ring.map(p => `${p.x},${p.y}`).join(" "), stops: g.stops.map(st => ({...s(g.cx + g.r * st.offset, g.cy), color: st.color}))};
  });

  const boards = $derived(editor.doc.artboards.map(a => ({id: a.id, name: a.name, ...toScreen(a.x, a.y), w: a.w * vp.zoom})));
  const boardBox = $derived.by(() => {
    const a = tool === "artboard" && editor.doc.artboards.find(b => b.id === editor.artboardId);
    if (!a) return null;
    const p = toScreen(a.x, a.y), q = toScreen(a.x + a.w, a.y + a.h);
    return {x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y};
  });
  const sizeLabel = $derived.by(() => {
    if (!dragging || !editor.selection.length || !box || tool === "direct" || tool === "gradient") return null;
    const b = editor.selectionBox;
    return {x: box.x + box.w / 2, y: box.y + box.h, text: `${Math.round(b.x2 - b.x1)} × ${Math.round(b.y2 - b.y1)}`};
  });
  const BOARD_NAME_HEIGHT = 24;  // px: room above a board for its name
  const LABEL_GAP = 18;  // px between a selection's bottom edge and its size label
  /**
   * Pure function. The resize handles of a screen box {x, y, w, h}, each tagged `handle: "<prefix>-<id>"`.
   * @example ring({x: 0, y: 0, w: 10, h: 20}, "resize").find(h => h.id === "se").handle // "resize-se"
   */
  const ring = (b, prefix) => boxHandles(b).map(h => ({...h, handle: `${prefix}-${h.id}`}));
</script>

<svg class="overlay" aria-hidden="true">
  {#each boards as b (b.id)}
    <!-- nested svg clips the name to the artboard's width so names of tiny boards never collide -->
    <svg class="board-clip" x={b.x} y={b.y - BOARD_NAME_HEIGHT} width={b.w} height={BOARD_NAME_HEIGHT}>
      <text class="board-name" class:picked={tool === "artboard" && editor.artboardId === b.id} x="0" y={BOARD_NAME_HEIGHT - HANDLE_SIZE}>{b.name}</text>
    </svg>
  {/each}

  {#if boardBox}
    <rect class="frame" x={boardBox.x} y={boardBox.y} width={boardBox.w} height={boardBox.h} />
    {#each ring(boardBox, "resize") as h}
      <rect class="knob" data-handle={h.handle} style:cursor={h.cursor} x={h.x - HANDLE_SIZE / 2} y={h.y - HANDLE_SIZE / 2} width={HANDLE_SIZE} height={HANDLE_SIZE} />
    {/each}
  {/if}

  {#if hovered}
    {#if hovered.kind === "path"}<path class="hover" d={hovered.d} transform={hovered.transform} />
    {:else}<rect class="hover" x={hovered.x} y={hovered.y} width={hovered.w} height={hovered.h} />{/if}
  {/if}

  {#each selected as s}
    {#if s.kind === "path"}<path class="outline" d={s.d} transform={s.transform} />
    {:else}<rect class="outline" x={s.x} y={s.y} width={s.w} height={s.h} />{/if}
  {/each}

  {#if showBox}
    <rect class="frame" x={box.x} y={box.y} width={box.w} height={box.h} />
    {#each ring(box, "rotate").filter(h => h.corner) as h}
      <circle class="zone" data-handle={h.handle} style:cursor="var(--cursor-rotate)" cx={h.x} cy={h.y} r={ROTATE_ZONE} />
    {/each}
    {#each ring(box, "resize") as h}
      <rect class="knob" data-handle={h.handle} style:cursor={h.cursor} x={h.x - HANDLE_SIZE / 2} y={h.y - HANDLE_SIZE / 2} width={HANDLE_SIZE} height={HANDLE_SIZE} />
    {/each}
  {/if}

  {#if tool === "direct" || tool === "pen"}
    {#each anchorViews as a (a.key)}
      {#each a.handles as h (h.key)}
        <line class="bezier-arm" x1={a.x} y1={a.y} x2={h.x} y2={h.y} />
        <circle class="bezier-knob" data-handle={h.key} cx={h.x} cy={h.y} r={BEZIER_DOT} />
      {/each}
    {/each}
    {#each anchorViews as a (a.key)}
      <rect class="anchor" class:on={a.selected || a.last} class:first={a.first && tool === "pen"} data-handle={"anchor:" + a.key} x={a.x - ANCHOR_HALF} y={a.y - ANCHOR_HALF} width={2 * ANCHOR_HALF} height={2 * ANCHOR_HALF} />
    {/each}
  {/if}

  {#if rubber}
    <path class="rubber" d={rubber.d} />
    {#if rubber.closeAt}<circle class="close-ring" cx={rubber.closeAt.x} cy={rubber.closeAt.y} r={ANCHOR_HALF * 2} />{/if}
  {/if}
  {#if pencil}<polyline class="pencil" points={pencil} />{/if}
  {#if marquee}<rect class="marquee" x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} />{/if}
  {#each guides as g}<line class="guide" x1={g.a.x} y1={g.a.y} x2={g.b.x} y2={g.b.y} />{/each}

  {#if gradient}
    {#if gradient.type === "linear"}
      <line class="gradient-line" x1={gradient.a.x} y1={gradient.a.y} x2={gradient.b.x} y2={gradient.b.y} />
      <circle class="knob-round" data-handle="grad:a" cx={gradient.a.x} cy={gradient.a.y} r={GRADIENT_DOT * 1.4} />
      <circle class="knob-round" data-handle="grad:b" cx={gradient.b.x} cy={gradient.b.y} r={GRADIENT_DOT * 1.4} />
    {:else}
      <polyline class="gradient-line ring" points={gradient.ring} />
      <line class="gradient-line" x1={gradient.c.x} y1={gradient.c.y} x2={gradient.r.x} y2={gradient.r.y} />
      <circle class="knob-round" data-handle="grad:c" cx={gradient.c.x} cy={gradient.c.y} r={GRADIENT_DOT * 1.4} />
      <circle class="knob-round" data-handle="grad:r" cx={gradient.r.x} cy={gradient.r.y} r={GRADIENT_DOT * 1.4} />
    {/if}
    {#each gradient.stops as st}<circle class="stop-dot" cx={st.x} cy={st.y} r={GRADIENT_DOT} fill={st.color} />{/each}
  {/if}

  {#if sizeLabel}
    <g class="size-label" transform="translate({sizeLabel.x} {sizeLabel.y + LABEL_GAP})"><rect x={-sizeLabel.text.length * 3.6 - 6} y={-10} width={sizeLabel.text.length * 7.2 + 12} height={20} /><text text-anchor="middle" dominant-baseline="central">{sizeLabel.text}</text></g>
  {/if}
</svg>

<style>
  .overlay { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); pointer-events: none; overflow: hidden; --cursor-rotate: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M12 5a7 7 0 1 0 7 7' fill='none' stroke='white' stroke-width='4' stroke-linecap='round'/%3E%3Cpath d='M12 5a7 7 0 1 0 7 7' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3Cpath d='M8 2l5 3-5 3z' fill='black' stroke='white' stroke-width='1'/%3E%3C/svg%3E") 12 12, crosshair; }
  .outline, .hover, .frame, .rubber, .pencil, .marquee, .guide, .gradient-line, .bezier-arm, .close-ring { fill: none; stroke: var(--accent); stroke-width: var(--line-width); vector-effect: non-scaling-stroke; }
  .hover { opacity: var(--soft-ink); }
  .frame { shape-rendering: crispEdges; }
  .guide { stroke: var(--guide); }
  .marquee { fill: color-mix(in srgb, var(--accent) 12%, transparent); stroke-dasharray: var(--overlay-dash); }
  .rubber { stroke-dasharray: var(--overlay-dash); }
  .pencil { stroke-linejoin: round; stroke-linecap: round; }
  .knob { fill: var(--handle-fill); stroke: var(--accent); stroke-width: var(--line-width); pointer-events: all; shape-rendering: crispEdges; }
  .knob:hover { fill: var(--accent); }
  .zone { fill: transparent; pointer-events: all; }
  .anchor { fill: var(--handle-fill); stroke: var(--accent); stroke-width: var(--line-width); pointer-events: all; cursor: pointer; shape-rendering: crispEdges; }
  .anchor.on { fill: var(--accent); }
  .anchor.first { stroke-width: var(--stroke-bold); }
  .anchor:hover { fill: color-mix(in srgb, var(--accent) 60%, var(--panel)); }
  
  .bezier-knob { fill: var(--handle-fill); stroke: var(--accent); stroke-width: var(--line-width); pointer-events: all; cursor: pointer; }
  .knob-round { fill: var(--handle-fill); stroke: var(--accent); stroke-width: var(--stroke-bold); pointer-events: all; cursor: move; }
  .stop-dot { stroke: var(--panel); stroke-width: var(--stroke-bold); pointer-events: none; }
  .gradient-line { stroke-width: var(--stroke-bold) }
  .ring { stroke-dasharray: var(--overlay-dash-long); }
  .board-name { fill: var(--muted); font-size: var(--font-size-small); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .board-name.picked { fill: var(--accent); }
  .size-label rect { fill: var(--accent); }
  .size-label text { fill: var(--accent-contrast); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; }
</style>
