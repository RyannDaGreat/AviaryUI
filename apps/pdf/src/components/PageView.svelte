<!--
  PageView: one page in the world. From the bottom: the page picture (canvas), a sharper picture of just the visible part
  when zoomed in far (detail), the text layer (selectable text), then the page space: SVG for annotations, find hits and
  the selection frame, and HTML widgets for form fields. The page space is the page's own unrotated frame, in PDF points
  (y up), turned to the shown rotation, so every annotation is stored once and shown at any rotation.
  Pointer gestures (move, resize, draw, ink, place) are handled here, in PDF points.
-->
<script>
  import {untrack} from "svelte";
  import AnnotShape from "./AnnotShape.svelte";
  import FormLayer from "./FormLayer.svelte";
  import {CSS_UNITS, TextLayer, viewportOf} from "../lib/pdfjs.js";
  import {renderPage, cappedScale} from "../lib/render.js";
  import {thumbOf} from "../lib/thumbs.svelte.js";
  import {ui, colorRgb, TOOLS} from "../lib/ui.svelte.js";
  import {PdfDoc} from "../lib/doc.svelte.js";
  import {baseAnnot, hitAnnot, handlesOf, resizeAnnot, movedAnnot, rectOf, centredRect, noteAt, quadsOfRects, mergeLineRects, DEFAULT_BOX, MIN_DRAG, INK_SPACING} from "../lib/annots.js";
  import {annotBounds} from "../lib/model.js";
  import {pageApis} from "../lib/pageApi.js";
  import {linkAt} from "../lib/links.js";
  import {followLink} from "../lib/actions.js";

  let {doc, page, index, box, visible, settled, view, editing = $bindable(null)} = $props();

  const HANDLE_PX = 9;  // a resize handle's screen size
  const HIT_SLOP_PX = 4;  // how far from a stroke a click still counts as on it
  const CLICK_SLOP_PX = 4;  // a press that moves further than this is a drag, not a click
  const SELECT_PAD_PX = 3;  // the selection frame floats this far outside the annotation
  const DEFAULT_LINE_WIDTH_FILL = 0.35;  // text box fill when "fill" is on: a light tint of the colour
  const MARKUP_TOOLS = new Set(["highlight", "underline", "strikeout"]);
  const FREETEXT_PAD_PT = 4;
  const DETAIL_MARGIN = 0.35;  // the sharp region reaches this fraction of the view beyond the view, so a small pan does not show the blurry picture
  const dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;

  let canvas = $state(), detail = $state(), textEl = $state(), gEl = $state(), svgEl = $state();
  let pdfPage = $state.raw(null);
  let textContent = $state.raw(null);
  let rendered = $state.raw({scale: 0, rotation: -1, key: ""});  // what the page picture was last drawn at; reactive, so the sharp detail waits for it
  let detailBox = $state(null);  // {x, y, w, h} in page world px, when the sharp detail canvas shows
  let gesture = $state.raw(null);  // {kind, start, from, handle, startState} while a pointer drag is going
  let draft = $state.raw(null);  // an annotation being drawn
  let overLink = $state(false);  // the pointer is on a link, so the cursor is a hand
  let downAt = [0, 0];  // where the last press started, so a drag that ends in a click does not follow a link

  const source = $derived(doc.sources.get(page.src));
  const size = $derived(source.sizes[page.index]);  // {w, h, x, y, rotate} in points
  const rotation = $derived((page.rotate + doc.view.rotation) % 360);  // extra clockwise degrees over the file's own
  const shownRotation = $derived((size.rotate + rotation) % 360);
  const worldW = $derived(size.w * CSS_UNITS), worldH = $derived(size.h * CSS_UNITS);  // the unrotated frame in world px
  const pxPerPt = $derived(CSS_UNITS * settled.zoom);  // screen px per point
  const handlePt = $derived(HANDLE_PX / pxPerPt);
  const slopPt = $derived(HIT_SLOP_PX / pxPerPt);
  const fields = $derived(source.fields.filter(f => f.page === page.index));
  const links = $derived(source.links[page.index]);
  const selected = $derived(doc.selection.pageKey === page.key ? page.annots.find(a => a.id === doc.selection.annot) : null);
  const hits = $derived(doc.find.hits.filter(h => h.pageKey === page.key));
  const currentHit = $derived(doc.find.hits[doc.find.current]);
  const thumb = $derived(visible && !rendered.scale ? thumbOf(doc, page) : null);
  const markup = $derived(MARKUP_TOOLS.has(ui.tool));

  $effect(() => {
    if (!visible || pdfPage) return;
    let live = true;
    doc.pdfPage(page).then(p => { if (live) pdfPage = p; });
    return () => { live = false; };
  });

  $effect(() => {  // free the pictures of pages that scrolled far away
    if (visible) return;
    untrack(() => {
      if (canvas) { canvas.width = 1; canvas.height = 1; }
      if (detail) { detail.width = 1; detail.height = 1; }
      detailBox = null;
      rendered = {scale: 0, rotation: -1, key: ""};
      textEl?.replaceChildren();
      textContent = null;
    });
  });

  $effect(() => {  // the page picture: sharp for the zoom the view has settled on, up to the canvas size limit
    if (!visible || !pdfPage || !canvas) return;
    const wanted = CSS_UNITS * settled.zoom * dpr;
    const scale = cappedScale(size.w, size.h, wanted);
    const key = `${page.src}:${page.index}:${doc.version}`;
    const same = rendered.key === key && rendered.rotation === rotation;
    if (same && scale <= rendered.scale * 1.05 && scale >= rendered.scale / 2) return;
    const job = renderPage(pdfPage, canvas, {scale, rotate: rotation});
    job.promise.then(done => { if (done) rendered = {scale, rotation, key}; });
    return () => job.cancel();
  });

  $effect(() => {  // zoomed in past the canvas limit: render the visible part again, at the full scale
    if (!visible || !pdfPage || !detail || !rendered.scale) return;
    const wanted = CSS_UNITS * settled.zoom * dpr;
    if (rendered.scale >= wanted * 0.95) { detailBox = null; return; }
    const worldToDevice = settled.zoom * dpr;  // device px per world px
    const shownW = shownRotation % 180 ? worldH : worldW, shownH = shownRotation % 180 ? worldW : worldH;
    const x0 = Math.max(0, (-settled.panX) / settled.zoom - box.x - view.w * DETAIL_MARGIN / settled.zoom);
    const y0 = Math.max(0, (-settled.panY) / settled.zoom - box.y - view.h * DETAIL_MARGIN / settled.zoom);
    const x1 = Math.min(shownW, (view.w - settled.panX) / settled.zoom - box.x + view.w * DETAIL_MARGIN / settled.zoom);
    const y1 = Math.min(shownH, (view.h - settled.panY) / settled.zoom - box.y + view.h * DETAIL_MARGIN / settled.zoom);
    if (x1 <= x0 || y1 <= y0) { detailBox = null; return; }
    const job = renderPage(pdfPage, detail, {scale: wanted, rotate: rotation, region: {x: x0 * worldToDevice, y: y0 * worldToDevice, w: (x1 - x0) * worldToDevice, h: (y1 - y0) * worldToDevice}});
    job.promise.then(done => { if (done) detailBox = {x: x0, y: y0, w: x1 - x0, h: y1 - y0}; });
    return () => job.cancel();
  });

  $effect(() => {  // the text layer, at the page's world size (the world's own scale does the zooming)
    if (!visible || !pdfPage || !textEl) return;
    const container = textEl;
    let layer;
    let live = true;
    doc.textOf(page).then(async content => {
      if (!live) return;
      textContent = content;
      container.replaceChildren();
      layer = new TextLayer({textContentSource: content, container, viewport: viewportOf(pdfPage, CSS_UNITS, rotation)});
      try {
        await layer.render();
      } catch (error) {
        if (live) throw error;  // a cancelled render is not an error
      }
    });
    return () => { live = false; layer?.cancel(); };
  });

  /**
   * Query (reads the screen transform). A pointer position in PDF points on this page.
   *
   * @param {{clientX: number, clientY: number}} event - Pointer event
   * @returns {number[]} [x, y], y up
   */
  function toPdf(event) {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(gEl.getScreenCTM().inverse());
    return [point.x, point.y];
  }

  /**
   * Query. The rectangles of the text selected on this page, in PDF points.
   * @returns {number[][]} [x1, y1, x2, y2] each
   */
  function selectionRects() {
    const selection = getSelection();
    if (!textEl || !gEl || !selection || selection.rangeCount === 0 || selection.isCollapsed) return [];
    const range = selection.getRangeAt(0);
    const inverse = gEl.getScreenCTM().inverse();
    const rects = [];
    for (const span of textEl.querySelectorAll("span:not([role=img])")) {
      if (!selection.containsNode(span, true) || !span.firstChild) continue;
      const part = document.createRange();
      part.selectNodeContents(span);
      const node = span.firstChild;
      if (range.startContainer === node) part.setStart(node, range.startOffset);
      if (range.endContainer === node) part.setEnd(node, range.endOffset);
      const r = part.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const corners = [[r.left, r.top], [r.right, r.bottom]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(inverse));
      rects.push(rectOf([corners[0].x, corners[0].y], [corners[1].x, corners[1].y]));
    }
    return rects;
  }

  /**
   * Command. Make a markup annotation of a type from the text selected on this page.
   * @param {string} type - "highlight" | "underline" | "strikeout"
   * @returns {boolean} Whether this page had selected text
   */
  function markSelection(type) {
    const rects = mergeLineRects(selectionRects());
    if (!rects.length) return false;
    const annot = {...baseAnnot(type, styleFor(type), ui.author), quads: quadsOfRects(rects)};
    doc.addAnnot(page.key, annot);
    return true;
  }

  $effect(() => {
    if (!visible) return;
    pageApis.set(page.key, {markSelection, annotScreenRect});
    return () => pageApis.delete(page.key);
  });

  $effect(() => {  // a markup tool turns the text selected by dragging into an annotation when the pointer is released
    if (!visible || !markup) return;
    const finish = () => setTimeout(() => {
      if (markSelection(ui.tool)) getSelection().removeAllRanges();
    });
    addEventListener("pointerup", finish);
    return () => removeEventListener("pointerup", finish);
  });

  /**
   * Query. The look a new annotation of a tool starts with.
   * @param {string} tool - Tool id or annotation type
   * @returns {{color: number[], opacity: number}}
   */
  function styleFor(tool) {
    const key = ["rect", "ellipse", "line", "arrow"].includes(tool) ? "shape" : tool;
    return {color: colorRgb(ui.toolColors[key] ?? "red"), opacity: key === "highlight" ? Math.min(ui.opacity, 1) : ui.opacity};
  }

  /**
   * Query (reads the DOM). The on-screen rectangle of one of this page's annotations.
   * @param {string} id - Annot id
   * @returns {DOMRect|null}
   */
  function annotScreenRect(id) {
    return svgEl?.querySelector(`[data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect() ?? null;
  }

  /** Command. A new annotation of a type from a drag between two points (or a click when the drag is tiny). */
  function shapeFrom(tool, a, b) {
    const dragged = Math.hypot(b[0] - a[0], b[1] - a[1]) >= MIN_DRAG;
    const style = styleFor(ui.shape === "arrow" || ui.shape === "line" ? "line" : tool);
    if (ui.shape === "line" || ui.shape === "arrow") {
      return dragged ? {...baseAnnot("line", style, ui.author), points: [...a, ...b], width: ui.width, arrow: ui.shape === "arrow"} : null;
    }
    const type = ui.shape;
    const rect = dragged ? rectOf(a, b) : centredRect(b, DEFAULT_BOX[type]);
    return {...baseAnnot(type, style, ui.author), rect, width: ui.width, fill: ui.fill ? style.color : null};
  }

  /**
   * Command. Pointer down on the page: start the gesture for the current tool.
   * @param {PointerEvent} event
   */
  function pointerdown(event) {
    downAt = [event.clientX, event.clientY];
    if (event.button !== 0 || !visible || event.target.closest(".widget, .annot-editor")) return;
    if (editing) {  // a press outside the text box being typed in finishes it (blur commits) and starts nothing else
      event.preventDefault();
      document.activeElement?.blur();
      return;
    }
    const p = toPdf(event);
    const tool = ui.tool;
    if (tool === "select") return selectDown(event, p);
    if (markup) return;  // the browser selects text; the pointerup above makes the annotation
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (tool === "shape" || tool === "stamp" || tool === "freetext") gesture = {kind: "draw", from: p, tool};
    else if (tool === "ink") {
      gesture = {kind: "ink", path: [...p]};
      draft = {...baseAnnot("ink", styleFor("ink"), ui.author), paths: [[...p]], width: ui.width};
    } else if (tool === "note") {
      const annot = {...baseAnnot("note", styleFor("note"), ui.author), ...noteAt(p), open: true};
      doc.addAnnot(page.key, annot);
      ui.tool = "select";
      ui.popover = {pageKey: page.key, id: annot.id};
    }
  }

  /** Command. A press with the select tool: grab a handle, grab an annotation, or clear the selection. */
  function selectDown(event, p) {
    if (selected) {
      const grip = handlesOf(selected).find(h => Math.abs(h.x - p[0]) <= handlePt && Math.abs(h.y - p[1]) <= handlePt);
      if (grip) {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        gesture = {kind: "resize", start: selected, handle: grip.id, startState: doc.state};
        return;
      }
    }
    const top = [...page.annots].reverse().find(a => hitAnnot(a, p, slopPt));
    if (!top) {
      Object.assign(doc.selection, {annot: null, pageKey: null});
      ui.popover = null;
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    Object.assign(doc.selection, {annot: top.id, pageKey: page.key});
    if (ui.popover && ui.popover.id !== top.id) ui.popover = null;
    gesture = {kind: "move", start: top, from: p, startState: doc.state, moved: false};
  }

  /** Command. Pointer move: continue the gesture. @param {PointerEvent} event */
  function pointermove(event) {
    if (!gesture) {
      overLink = visible && ui.tool === "select" && links.length > 0 && !event.target.closest(".widget, .annot-editor") && Boolean(linkAt(links, toPdf(event)));
      return;
    }
    const p = toPdf(event);
    if (gesture.kind === "move") {
      if (!gesture.moved && Math.hypot(p[0] - gesture.from[0], p[1] - gesture.from[1]) < MIN_DRAG) return;
      gesture.moved = true;
      doc.updateAnnot(page.key, gesture.start.id, () => movedAnnot(gesture.start, gesture.from, p), true);
    } else if (gesture.kind === "resize") {
      doc.updateAnnot(page.key, gesture.start.id, () => resizeAnnot(gesture.start, gesture.handle, p), true);
    } else if (gesture.kind === "ink") {
      const last = [gesture.path.at(-2), gesture.path.at(-1)];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < INK_SPACING) return;
      gesture.path.push(...p);
      draft = {...draft, paths: [[...gesture.path]]};
    } else if (gesture.kind === "draw") {
      gesture.to = p;
      draft = previewOf(gesture.tool, gesture.from, p);
    }
  }

  /** Query. The annotation a drag has drawn so far, or null while it is too small to show. */
  function previewOf(tool, a, b) {
    if (tool === "shape") return shapeFrom(tool, a, b) ?? {...baseAnnot("line", styleFor("line"), ui.author), points: [...a, ...b], width: ui.width, arrow: false};
    if (tool === "stamp" || tool === "freetext") return Math.hypot(b[0] - a[0], b[1] - a[1]) >= MIN_DRAG ? boxAnnot(tool, rectOf(a, b)) : null;
    return null;
  }

  /** Query. A stamp or a text box covering a rectangle. */
  function boxAnnot(tool, rect) {
    const style = styleFor(tool);
    if (tool === "stamp") return {...baseAnnot("stamp", style, ui.author), rect, label: ui.stamp};
    return {...baseAnnot("freetext", style, ui.author), rect, text: "", fontSize: ui.fontSize, fill: ui.fill ? [1, 0.97, 0.7] : null};
  }

  /** Command. Pointer up: finish the gesture and commit it as one edit. @param {PointerEvent} event */
  function pointerup(event) {
    if (!gesture) return;
    const g = gesture;
    gesture = null;
    const p = toPdf(event);
    if (g.kind === "move" || g.kind === "resize") {
      if (doc.state !== g.startState) doc.commit(doc.state, g.startState);
    } else if (g.kind === "ink") {
      const annot = draft;
      draft = null;
      doc.addAnnot(page.key, g.path.length === 2 ? {...annot, paths: [[...g.path, g.path[0] + 0.01, g.path[1]]]} : annot);
    } else if (g.kind === "draw") {
      draft = null;
      const dragged = Math.hypot(p[0] - g.from[0], p[1] - g.from[1]) >= MIN_DRAG;
      if (g.tool === "shape") {
        const annot = shapeFrom("shape", g.from, p);
        if (annot) { doc.addAnnot(page.key, annot); ui.tool = "select"; }
      } else if (g.tool === "stamp") {
        const rect = dragged ? rectOf(g.from, p) : centredRect(p, DEFAULT_BOX.stamp);
        doc.addAnnot(page.key, boxAnnot("stamp", rect));
        ui.tool = "select";
      } else if (g.tool === "freetext") {
        const rect = dragged ? rectOf(g.from, p) : centredRect(p, DEFAULT_BOX.freetext);
        editing = {pageKey: page.key, draft: boxAnnot("freetext", rect), isNew: true};
      }
    }
  }

  /** Command. A click on a link with the Select tool follows it, unless text is being selected or an annotation is under the pointer. @param {MouseEvent} event */
  function click(event) {
    if (!visible || event.button !== 0 || ui.tool !== "select" || !getSelection().isCollapsed || event.target.closest(".widget, .annot-editor")) return;
    if (Math.hypot(event.clientX - downAt[0], event.clientY - downAt[1]) > CLICK_SLOP_PX) return;
    const p = toPdf(event);
    if (page.annots.some(a => hitAnnot(a, p, slopPt))) return;
    const link = linkAt(links, p);
    if (link) followLink(doc, page.src, link);
  }

  /** Command. Double-click: edit a text box in place, or open the comment of another annotation. */
  function dblclick(event) {
    if (ui.tool !== "select") return;
    const p = toPdf(event);
    const hit = [...page.annots].reverse().find(a => hitAnnot(a, p, slopPt));
    if (!hit) return;
    if (hit.type === "freetext") editing = {pageKey: page.key, draft: hit, isNew: false};
    else ui.popover = {pageKey: page.key, id: hit.id};
  }

  /**
   * Command. Finish editing a text box: keep the text (an empty new box is dropped).
   * @param {string} text - What the user typed
   */
  function finishEdit(text) {
    const edit = editing;
    editing = null;
    if (!edit) return;
    if (edit.isNew) {
      if (text.trim()) { doc.addAnnot(page.key, {...edit.draft, text}); ui.tool = "select"; }
    } else if (text !== edit.draft.text) {
      doc.updateAnnot(page.key, edit.draft.id, a => ({...a, text}));
    }
  }

  const focusAndSelect = node => { node.focus(); node.select(); };
  const editedRect = $derived(editing?.pageKey === page.key ? editing.draft : null);
  const cursor = $derived(gesture?.kind === "move" ? "grabbing" : ui.tool === "select" || ui.tool === "hand" ? "" : markup ? "text" : "crosshair");
  const frame = $derived(selected && !gesture?.kind?.startsWith("draw") ? annotBounds(selected) : null);
  const markupQuadStyle = "mix-blend-mode: multiply";
</script>

<div class="page" data-key={page.key} data-index={index} data-rotation={shownRotation} role="group" aria-label={`Page ${index + 1}`}
  style:left="{box.x}px" style:top="{box.y}px" style:width="{box.w}px" style:height="{box.h}px" style:cursor={cursor || null}
  style:background-image={thumb ? `url(${thumb})` : null}
  onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onclick={click} ondblclick={dblclick} class:over-link={overLink}>
  <canvas bind:this={canvas} class="picture"></canvas>
  <canvas bind:this={detail} class="detail" style:display={detailBox ? "block" : "none"}
    style:left="{detailBox?.x ?? 0}px" style:top="{detailBox?.y ?? 0}px" style:width="{detailBox?.w ?? 0}px" style:height="{detailBox?.h ?? 0}px"></canvas>
  <div class="textLayer" bind:this={textEl} style="--total-scale-factor: {CSS_UNITS}; --scale-round-x: 1px; --scale-round-y: 1px; width: {box.w}px; height: {box.h}px"></div>
  {#if visible}
    <div class="pagespace" data-rotation={shownRotation} style:width="{worldW}px" style:height="{worldH}px">
      <svg bind:this={svgEl} width={worldW} height={worldH} viewBox="{size.x} {-(size.y + size.h)} {size.w} {size.h}">
        <g bind:this={gEl} transform="scale(1 -1)">
          {#each hits as hit}
            {#each hit.quads as q}<polygon class="find-hit" class:current={hit === currentHit} points="{q[0]},{q[1]} {q[2]},{q[3]} {q[6]},{q[7]} {q[4]},{q[5]}" />{/each}
          {/each}
          {#each page.annots as annot (annot.id)}<AnnotShape {annot} />{/each}
          {#if draft}<AnnotShape annot={draft} />{/if}
          {#if editedRect}<rect class="edit-frame" x={editedRect.rect[0]} y={editedRect.rect[1]} width={editedRect.rect[2] - editedRect.rect[0]} height={editedRect.rect[3] - editedRect.rect[1]} />{/if}
          {#if frame}
            {@const pad = SELECT_PAD_PX / pxPerPt}
            <rect class="select-frame" x={frame[0] - pad} y={frame[1] - pad} width={frame[2] - frame[0] + 2 * pad} height={frame[3] - frame[1] + 2 * pad} vector-effect="non-scaling-stroke" />
            {#each handlesOf(selected) as h}<rect class="handle" x={h.x - handlePt / 2} y={h.y - handlePt / 2} width={handlePt} height={handlePt} vector-effect="non-scaling-stroke" />{/each}
          {/if}
        </g>
      </svg>
      <FormLayer {doc} {page} {fields} />
      {#if editedRect}
        {@const r = editedRect}
        <textarea class="annot-editor" aria-label="Text box"
          style:left="{(r.rect[0] - size.x) * CSS_UNITS}px" style:top="{(size.y + size.h - r.rect[3]) * CSS_UNITS}px"
          style:width="{(r.rect[2] - r.rect[0]) * CSS_UNITS}px" style:height="{(r.rect[3] - r.rect[1]) * CSS_UNITS}px"
          style:font-size="{r.fontSize * CSS_UNITS}px" style:padding="{FREETEXT_PAD_PT * CSS_UNITS}px"
          style:color="rgb({r.color.map(v => Math.round(v * 255)).join(' ')})"
          value={r.text} use:focusAndSelect
          onblur={event => finishEdit(event.target.value)}
          onkeydown={event => { event.stopPropagation(); if (event.key === "Escape") finishEdit(editing.isNew ? "" : editing.draft.text); }}></textarea>
      {/if}
    </div>
  {/if}
</div>

<style>
  .page { position: absolute; background: var(--paper); background-size: 100% 100%; box-shadow: var(--page-shadow); contain: layout style; isolation: isolate; user-select: none; }
  .page canvas { position: absolute; display: block; }
  .picture { left: 0; top: 0; width: 100%; height: 100%; }
  .detail { image-rendering: auto; }
  .textLayer { user-select: text; }
  .page.over-link, .page.over-link :global(.textLayer span) { cursor: pointer; }
  .pagespace { pointer-events: none; }
  svg { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }
  .find-hit { fill: var(--search-hit); mix-blend-mode: multiply; }
  .find-hit.current { fill: var(--search-current); stroke: var(--search-current); stroke-width: 2; }
  .select-frame { fill: none; stroke: var(--annot-select); stroke-width: 1; stroke-dasharray: var(--select-dash); }
  .handle { fill: var(--panel); stroke: var(--annot-select); stroke-width: 1; }
  .edit-frame { fill: none; stroke: var(--annot-select); stroke-width: 1; vector-effect: non-scaling-stroke; }
  .annot-editor { position: absolute; resize: none; border: 0; outline: 0; background: transparent; font-family: Helvetica, Arial, sans-serif; line-height: 1.2; pointer-events: auto; overflow: hidden; box-shadow: none; }
</style>
