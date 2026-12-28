<!--
  Canvas — the slide being edited, in a pan/zoom viewport (SvelteLib PanZoom: Ctrl+wheel or pinch zooms about the pointer,
  wheel or two fingers pan, middle-drag pans; fits the window on resize and Ctrl+0).

  Pointer: click selects the topmost element (a click inside a group selects the group; a second click enters it),
  Shift/Ctrl+click toggles, a drag on empty canvas draws a marquee, dragging the selection moves it with smart guides
  (Alt: no snapping, Shift: one axis). Handles resize (Shift: aspect, Alt: from the centre, Ctrl: no snapping) and rotate
  (Shift: 15° steps). Double-click edits a shape's text, crops an image, or enters a group. With a drawing tool
  (app.tool) a drag draws a shape, text box or connector. Right-click opens the context menu. Dropping image files
  inserts them. Every drag is one undo step (beginGesture/endGesture).
-->
<script>
  import {tick, untrack} from "svelte";
  import PanZoom from "../lib/sveltelib/PanZoom.svelte";
  import SlideView from "../lib/render/SlideView.svelte";
  import TextEditor from "../lib/text/TextEditor.svelte";
  import SelectionOverlay from "./SelectionOverlay.svelte";
  import CropOverlay from "./CropOverlay.svelte";
  import ContextMenu from "./ContextMenu.svelte";
  import Rulers from "./Rulers.svelte";
  import ElementOverlays from "../elements/ElementOverlays.svelte";  // (agent-elements) adjustment diamond, table cells and borders
  import CellEditor from "../elements/CellEditor.svelte";  // (agent-elements) typing in a table cell
  import {app, currentSlide, beginGesture, endGesture, editableElements} from "../lib/state/app.svelte.js";
  import {isTyping} from "../aviary/javascript/commands.js";
  import {commands, context, runCommand, shortcutText} from "../commands/registry.svelte.js";
  import {findElement, shape, textBox, connector} from "../lib/model/deck.js";
  import {connectionSites} from "../lib/model/shapes.js";
  import {visualBounds, unionBounds, rectFromPoints, rectContains, snapTargets, spacingTargets, snapShift, snapGuides, snapValue,
    resizeBox, angleFromPointer, snapAngle, rotateElementAbout, mapElement, centerOf, cropFrame, applyCropFrame, cropVisible,
    panFull, rotatePoint, constrain45, round2} from "../lib/model/geometry.js";
  import {viewport, canvasActions, guides, canvasMode} from "./view.svelte.js";
  import {canvasEditing, canvasElements, drawnElement, drawnSelection, topLevelOf, liveElement, afterGeometry, shiftFrom,
    startCopies, movableSelection, withDescendants, startTextEditing, stopTextEditing, canHoldText} from "./commands.svelte.js";
  import {installClipboard} from "./clipboard.svelte.js";
  import {insertImageFiles} from "../io/assets.js";
  import {textSession} from "../lib/text/session.svelte.js";
  import {preview} from "../show/preview.svelte.js";  // (agent-show) animation preview looks
  import TransitionPreview from "../show/TransitionPreview.svelte";  // (agent-show)
  import AnimationBadges from "../show/AnimationBadges.svelte";  // (agent-show)

  const DRAG_PX = 3;  // pointer travel before a press becomes a drag, so a slightly shaky click still just selects
  const SNAP_PX = 6;  // screen pixels within which edges snap, the same at every zoom
  const SITE_PX = 14;  // screen pixels within which a connector end grabs a connection site
  /* No zoom limits of our own (it used to stop at 5% and 1600%). The one bound: a zoom of 0 has no inverse, so pointer
     positions could not be turned back into slide units. */
  const MIN_ZOOM = Number.EPSILON, MAX_ZOOM = Infinity;
  const ANGLE_MAGNET = 3;  // degrees within which rotation clicks onto a right angle (Alt frees it)
  const ROTATE_STEP = 15;  // degrees per step with Shift
  const DEFAULT_SHAPE = 192;  // slide units (two inches): a shape inserted by a plain click
  const DEFAULT_TEXTBOX_W = 480;  // slide units: a text box inserted by a plain click
  const DEFAULT_LINE = 240;  // slide units: a connector inserted by a plain click
  const READOUT_GAP = 16;  // px from the pointer to the rotation readout

  let host = $state();
  const pz = {actions: null};  // PanZoom's actions, kept off the reactive graph (set from its snippet)
  let hoverId = $state(null);
  let guideLines = $state([]);
  let marquee = $state(null);
  let sites = $state(null);  // {points, active} connection sites under the pointer while drawing a connector
  let readout = $state(null);  // {x, y, text} beside the pointer while rotating
  let dragging = $state(null);  // the kind of drag in progress, or null
  let menu = $state(null);  // {x, y, items} while the context menu is open
  let size = $state({w: 0, h: 0});

  const slide = $derived(currentSlide());
  const selected = $derived(drawnSelection());
  const hover = $derived(hoverId && !dragging ? drawnElement(hoverId) : null);
  const enteredGroup = $derived(canvasMode.group ? drawnElement(canvasMode.group) : null);
  const cropEl = $derived(canvasMode.crop ? drawnElement(canvasMode.crop) : null);
  const override = $derived(masterOverride());

  /** Query. What the canvas draws in master view (the master or one of its layouts); null on slides. */
  function masterOverride() {
    if (app.view !== "master" || !app.masterTarget) return null;
    const master = app.deck.masters.find(m => m.id === app.masterTarget.masterId);
    if (!master) return null;
    const layout = master.layouts.find(l => l.id === app.masterTarget.layoutId);
    if (!layout) return {background: master.background, under: [], elements: master.elements};
    return {background: layout.background ?? master.background, under: layout.hideMaster ? [] : master.elements, elements: layout.elements};
  }

  /** Command. Fit the slide in the canvas. */
  function fit() { pz.actions?.zoomToFit({x: 0, y: 0, w: app.deck.size.w, h: app.deck.size.h}); }

  $effect(() => {
    if (!host) return;
    const observer = new ResizeObserver(() => { size = {w: host.clientWidth, h: host.clientHeight}; fit(); });
    observer.observe(host);
    return () => observer.disconnect();
  });
  // (agent-usertest) a new slide size (undo, redo, another deck) shows the whole slide; only Slide size refitted, so undo
  // left the canvas empty. A derived string changes only with the size, so an ordinary undo keeps the user's zoom.
  const sizeKey = $derived(`${app.deck.size.w}x${app.deck.size.h}`);
  $effect(() => {
    sizeKey;
    untrack(fit);
  });
  $effect(() => installClipboard());
  $effect(() => {
    addEventListener("keydown", typeToEdit);
    return () => removeEventListener("keydown", typeToEdit);
  });
  $effect(() => {  // leaving the slide or the view ends modes that belong to it
    app.slideIndex; app.view;
    canvasMode.crop = null; canvasMode.group = null;
  });
  $effect(() => {  // a crop target that is gone (undo, delete) ends crop mode
    if (canvasMode.crop && (!cropEl || cropEl.type !== "image")) canvasMode.crop = null;
  });

  // ---- coordinates and hit testing ----

  /** Query. A pointer event's position in slide units (to 0.01, so model values stay short). @param {PointerEvent|MouseEvent} e */
  function toSlide(e) {
    const r = host.getBoundingClientRect();
    return {x: round2((e.clientX - r.left - viewport.panX) / viewport.zoom), y: round2((e.clientY - r.top - viewport.panY) / viewport.zoom)};
  }

  /** Query. The id of the element drawn under an event target (master decorations carry none). @param {EventTarget} target */
  function leafAt(target) {
    return target?.closest?.(".world [data-id]")?.dataset.id ?? null;
  }

  /**
   * Query. The element a click on `leaf` selects: the top-level element holding it, or inside the entered group the
   * group's child holding it.
   *
   * @param {string|null} leaf
   * @returns {string|null}
   */
  function selectableFor(leaf) {
    if (!leaf) return null;
    const g = enteredGroup;
    if (g?.type === "group" && findElement(g.children, leaf)) return g.children.find(c => c.id === leaf || (c.type === "group" && findElement(c.children, leaf))).id;
    return topLevelOf(leaf);
  }

  /** Query. Boxes of elements a moving selection may snap to: every visible element outside the moving set. @param {string[]} ids */
  function snapOthers(ids) {
    const moving = withDescendants(ids);
    const pool = [...canvasElements(), ...(enteredGroup?.children ?? [])];
    const holdsMoving = el => moving.has(el.id) || (el.type === "group" && el.children.some(holdsMoving));
    return pool.filter(el => !el.hidden && !holdsMoving(el)).map(visualBounds);
  }

  /**
   * Query. The connection site a connector end at slide point `p` attaches to: the nearest site of the element under the
   * pointer, or any site within reach. Returns the end (attached or free) and the sites to show.
   *
   * @param {{clientX: number, clientY: number}} e
   * @param {{x, y}} p
   * @param {string} [ignore] - the connector being drawn
   * @returns {{end: {x, y, elementId?: string, site?: number}, sites: {points: object[], active: number}|null}}
   */
  function siteAt(e, p, ignore) {
    const reach = SITE_PX / viewport.zoom;
    const under = document.elementsFromPoint(e.clientX, e.clientY).map(leafAt).find(id => id && id !== ignore && drawnElement(id)?.type !== "connector");
    const candidates = under ? [drawnElement(under)] : canvasElements().filter(el => el.type !== "connector" && el.type !== "group" && !el.hidden);
    let best = null;
    for (const el of candidates) {
      connectionSites(el).forEach((s, i) => {
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        if ((under || d <= reach) && (!best || d < best.d)) best = {d, el, i, s};
      });
    }
    if (!best) return {end: {x: p.x, y: p.y}, sites: null};
    return {end: {x: best.s.x, y: best.s.y, elementId: best.el.id, site: best.i}, sites: {points: connectionSites(best.el), active: best.i}};
  }

  // ---- drags ----

  /**
   * Command. Follow one pointer until it is released: move(ev) on every move, up(ev, moved) at the end, where moved says
   * whether it travelled past the drag threshold.
   */
  function track(e, move, up) {
    const id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const onMove = ev => {
      if (ev.pointerId !== id) return;
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_PX) return;
      moved = true;
      move(ev);
    };
    const onUp = ev => {
      if (ev.pointerId !== id) return;
      removeEventListener("pointermove", onMove); removeEventListener("pointerup", onUp); removeEventListener("pointercancel", onUp);
      up(ev, moved);
    };
    addEventListener("pointermove", onMove); addEventListener("pointerup", onUp); addEventListener("pointercancel", onUp);
  }

  /** Command. Drag the selection, snapping its bounds to guides. */
  function dragMove(e, p0, click) {
    const ids = movableSelection();
    let items = null, others, targets, startBounds;
    track(e, ev => {
      if (!ids.length) return;
      if (!items) {
        beginGesture("Move");
        dragging = "move";
        items = startCopies(ids);
        startBounds = unionBounds(items.map(item => visualBounds(item.start)));
        others = snapOthers(ids);
        targets = snapTargets(others, app.deck.size);
      }
      const p = toSlide(ev);
      let dx = p.x - p0.x, dy = p.y - p0.y;
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      guideLines = [];
      if (guides.snap && !ev.altKey) {
        const box = {...startBounds, x: startBounds.x + dx, y: startBounds.y + dy};
        const threshold = SNAP_PX / viewport.zoom, grid = guides.grid ? guides.gridSize : 0;
        if (!ev.shiftKey || dx) dx += snapShift(box, "x", targets.x, spacingTargets(box, others, "x"), threshold, grid);
        if (!ev.shiftKey || dy) dy += snapShift(box, "y", targets.y, spacingTargets(box, others, "y"), threshold, grid);
        const final = {...startBounds, x: startBounds.x + dx, y: startBounds.y + dy};
        guideLines = snapGuides(final, targets, {x: spacingTargets(final, others, "x"), y: spacingTargets(final, others, "y")});
      }
      shiftFrom(items, items.map(() => ({dx, dy})));
    }, (ev, moved) => {
      if (items) endGesture();
      dragging = null;
      guideLines = [];
      if (!moved) click();
    });
  }

  /** Command. Drag a resize handle: one element in its own (rotated) frame, several within their common bounds. */
  function dragResize(e, handle) {
    const ids = movableSelection();
    if (!ids.length) return;
    beginGesture("Resize");
    dragging = "resize";
    const items = startCopies(ids);
    const one = items.length === 1 ? items[0].start : null;
    const frame = one ? {x: one.x, y: one.y, w: one.w, h: one.h} : unionBounds(items.map(item => visualBounds(item.start)));
    const rot = one?.rot ?? 0;
    const targets = snapTargets(snapOthers(ids), app.deck.size);
    const keepByDefault = one ? one.lockAspect ?? one.type === "image" : false;
    track(e, ev => {
      let p = toSlide(ev);
      const snap = guides.snap && !ev.ctrlKey && !ev.metaKey && rot === 0;
      if (snap) {
        const threshold = SNAP_PX / viewport.zoom, grid = guides.grid ? guides.gridSize : 0;
        p = {x: handle.includes("e") || handle.includes("w") ? snapValue(p.x, targets.x, threshold, grid) : p.x,
          y: handle.includes("n") || handle.includes("s") ? snapValue(p.y, targets.y, threshold, grid) : p.y};
      }
      const box = resizeBox(frame, rot, handle, p, {keepAspect: keepByDefault !== ev.shiftKey, fromCenter: ev.altKey});
      const {flipX, flipY, ...rect} = box;
      if (one) {
        const next = one.type === "group" ? {...one, ...rect, children: one.children.map(child => mapElement(child, frame, rect))} : {...one, ...rect};
        if (one.type !== "group") { next.flipH = flipX ? !one.flipH : one.flipH ?? false; next.flipV = flipY ? !one.flipV : one.flipV ?? false; }
        Object.assign(liveElement(one.id), next);
      } else {
        for (const item of items) Object.assign(liveElement(item.id), mapElement(item.start, frame, rect));
      }
      afterGeometry();
      guideLines = snap ? snapGuides(rect, targets, {x: [], y: []}) : [];
    }, () => { endGesture(); dragging = null; guideLines = []; });
  }

  /** Command. Drag the rotation handle: one element turns about its centre, several about their common centre. */
  function dragRotate(e) {
    const ids = movableSelection();
    if (!ids.length) return;
    beginGesture("Rotate");
    dragging = "rotate";
    const items = startCopies(ids);
    const one = items.length === 1 ? items[0].start : null;
    const c = centerOf(one ?? unionBounds(items.map(item => visualBounds(item.start))));
    const a0 = angleFromPointer(c, toSlide(e));
    const base = one?.rot ?? 0;
    track(e, ev => {
      const turned = snapAngle(base + angleFromPointer(c, toSlide(ev)) - a0, {step: ev.shiftKey ? ROTATE_STEP : 0, magnet: ev.altKey ? 0 : ANGLE_MAGNET});
      for (const item of items) Object.assign(liveElement(item.id), rotateElementAbout(item.start, c, turned - base));
      afterGeometry();
      const r = host.getBoundingClientRect();
      readout = {x: ev.clientX - r.left + READOUT_GAP, y: ev.clientY - r.top + READOUT_GAP, text: `${Math.round(turned * 10) / 10}°`};
    }, () => { endGesture(); dragging = null; readout = null; });
  }

  /** Command. Drag one end of the selected connector, attaching it to a connection site when near one. */
  function dragConnectorEnd(e, end) {
    const id = selected[0]?.id;
    if (!id) return;
    beginGesture("Move connector end");
    dragging = "end";
    track(e, ev => {
      const hit = siteAt(ev, toSlide(ev), id);
      sites = hit.sites;
      liveElement(id)[end] = hit.end;
    }, () => { endGesture(); dragging = null; sites = null; });
  }

  /** Command. Marquee: select every element wholly inside the dragged box (added to the selection with Shift/Ctrl). */
  function dragMarquee(e, p0, additive) {
    const base = additive ? [...app.selection] : [];
    track(e, ev => {
      marquee = rectFromPoints(p0, toSlide(ev));
      const pool = enteredGroup ? enteredGroup.children : canvasElements();
      const hits = pool.filter(el => !el.hidden && rectContains(marquee, visualBounds(el))).map(el => el.id);
      app.selection = [...new Set([...base, ...hits])];
    }, () => { marquee = null; });
  }

  /** Command. Draw with the active tool: a shape, a text box or a connector. */
  function dragDraw(e, p0) {
    const tool = $state.snapshot(app.tool);
    const threshold = SNAP_PX / viewport.zoom, grid = guides.grid ? guides.gridSize : 0;
    const targets = snapTargets(snapOthers([]), app.deck.size);
    const snapPoint = (p, ev) => guides.snap && !ev.altKey ? {x: snapValue(p.x, targets.x, threshold, grid), y: snapValue(p.y, targets.y, threshold, grid)} : p;
    beginGesture(tool.type === "connector" ? "Draw connector" : tool.type === "textbox" ? "Draw text box" : "Draw shape");
    dragging = "draw";
    let el;
    if (tool.type === "connector") {
      const start = siteAt(e, p0).end;
      el = connector(start, {x: start.x, y: start.y}, {route: tool.route ?? "straight", headEnd: tool.headEnd ?? "none", tailEnd: tool.tailEnd ?? "triangle"});
    } else {
      const q = snapPoint(p0, e);
      el = tool.type === "textbox" ? textBox("", {x: q.x, y: q.y, w: 1, h: 1}) : shape({geom: tool.geom ?? "rect", x: q.x, y: q.y, w: 1, h: 1});
    }
    editableElements().push(el);
    app.selection = [el.id];
    const origin = tool.type === "connector" ? el.start : {x: el.x, y: el.y};
    track(e, ev => {
      let p = toSlide(ev);
      if (tool.type === "connector") {
        const hit = siteAt(ev, ev.shiftKey ? constrain45(origin, p) : p, el.id);
        sites = hit.sites;
        liveElement(el.id).end = ev.shiftKey && !hit.end.elementId ? constrain45(origin, p) : hit.end;
        return;
      }
      p = snapPoint(p, ev);
      let w = p.x - origin.x, h = p.y - origin.y;
      if (ev.shiftKey) { const side = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * side; h = Math.sign(h || 1) * side; }
      Object.assign(liveElement(el.id), rectFromPoints(origin, {x: origin.x + w, y: origin.y + h}));
    }, (ev, moved) => {
      const live = liveElement(el.id);
      if (!moved) {
        if (tool.type === "connector") live.end = {x: live.start.x + DEFAULT_LINE, y: live.start.y};
        else if (tool.type === "textbox") Object.assign(live, {w: DEFAULT_TEXTBOX_W, h: 1});
        else Object.assign(live, {x: p0.x - DEFAULT_SHAPE / 2, y: p0.y - DEFAULT_SHAPE / 2, w: DEFAULT_SHAPE, h: DEFAULT_SHAPE});
      }
      if (tool.type === "textbox") live.h = Math.max(live.h, textLineHeight(live));
      afterGeometry();
      endGesture();
      dragging = null;
      sites = null;
      app.tool = null;
      if (tool.type === "textbox") startTextEditing(el.id);
    });
  }

  /** Pure function. The height of one line of a text body at its default size, with padding (a new text box's height). */
  function textLineHeight(el) {
    const LINE = 1.2;  // the renderer's default line height (TextBody)
    const [t, , b] = el.text.padding;
    return Math.round(el.text.defaults.size * LINE + t + b);
  }

  /** Command. Crop mode drags: a crop mark trims, the image pans under the frame. */
  function dragCrop(e, handle) {
    const id = canvasMode.crop;
    const el0 = $state.snapshot(drawnElement(id));
    const frame = cropFrame(el0);
    const p0 = toSlide(e);
    const local = p => rotatePoint({x: p.x - frame.c0.x, y: p.y - frame.c0.y}, {x: 0, y: 0}, -frame.rot);
    beginGesture("Crop");
    dragging = "crop";
    track(e, ev => {
      const p = local(toSlide(ev));
      let next = frame;
      if (handle === "pan") { const a = local(p0); next = {...frame, full: panFull(frame.full, frame.vis, p.x - a.x, p.y - a.y)}; }
      else next = {...frame, vis: cropVisible(frame.vis, frame.full, handle, p)};
      Object.assign(liveElement(id), applyCropFrame(next, el0));
    }, () => { endGesture(); dragging = null; });
  }

  /** Command. Middle-button drag pans the view. */
  function dragPan(e) {
    const start = {...viewport}, x0 = e.clientX, y0 = e.clientY;
    track(e, ev => pz.actions?.setViewport({zoom: start.zoom, panX: start.panX + ev.clientX - x0, panY: start.panY + ev.clientY - y0}), () => {});
  }

  // ---- events ----

  /** Command. Pointer press on the canvas: handles, tools, crop mode, selection, then a move or marquee drag. */
  function pointerdown(e) {
    if (e.target.closest(".text-edit-host, .anchor")) return;
    if (e.button === 1) { e.preventDefault(); dragPan(e); return; }
    if (e.button !== 0 || !slide) return;
    host.focus({preventScroll: true});
    const handle = e.target.dataset?.handle;
    const p = toSlide(e);
    if (canvasMode.crop) {
      if (handle?.startsWith("crop-")) { dragCrop(e, handle.slice(5)); return; }
      canvasMode.crop = null;
    }
    if (app.editingTextId) stopTextEditing();
    if (app.tool) { dragDraw(e, p); return; }
    if (handle === "rotate") { dragRotate(e); return; }
    if (handle?.startsWith("end-")) { dragConnectorEnd(e, handle.slice(4)); return; }
    if (handle) { dragResize(e, handle); return; }
    const leaf = leafAt(e.target);
    if (canvasMode.group && !(leaf && findElement(enteredGroup?.children ?? [], leaf))) canvasMode.group = null;
    const id = selectableFor(leaf);
    const toggle = e.shiftKey || e.ctrlKey || e.metaKey;
    if (!id) {
      if (!toggle) app.selection = [];
      dragMarquee(e, p, toggle);
      return;
    }
    const wasSelected = app.selection.includes(id);
    if (toggle) {
      app.selection = wasSelected ? app.selection.filter(sel => sel !== id) : [...app.selection, id];
      if (wasSelected) return;
    } else if (!wasSelected) app.selection = [id];
    dragMove(e, p, () => {  // released without moving: a click
      if (toggle || !wasSelected) return;
      const el = drawnElement(id);
      if (el?.type === "group" && app.selection.length === 1 && leaf !== id) { canvasMode.group = id; app.selection = [selectableFor(leaf)]; }
      else if (app.selection.length > 1) app.selection = [id];
    });
  }

  /** Command. Double-click: enter a group, crop an image, or type into a shape. */
  function dblclick(e) {
    if (e.target.closest(".text-edit-host, .anchor") || app.tool || canvasMode.crop) return;
    const leaf = leafAt(e.target);
    let id = selectableFor(leaf);
    if (!id) return;
    if (drawnElement(id)?.type === "group") { canvasMode.group = id; id = selectableFor(leaf); app.selection = [id]; }
    const el = drawnElement(id);
    if (el?.type === "image" && !el.locked) { app.selection = [id]; canvasMode.crop = id; }
    else if (canHoldText(el)) startTextEditing(id, e);
  }

  /** Command. Hover feedback: outline the element under the pointer; show connection sites while a connector tool waits. */
  function pointermove(e) {
    if (dragging) return;
    hoverId = app.tool || canvasMode.crop ? null : selectableFor(leafAt(e.target));
    if (app.tool?.type === "connector") sites = siteAt(e, toSlide(e)).sites;
    else if (sites) sites = null;
  }

  const CONTEXT_ROWS = [["cut"], ["copy"], ["paste"], ["duplicate"], ["delete"], ["group", true], ["ungroup"], ["bring-to-front", true], ["send-to-back"], ["edit-text", true]];  // [command id, line above]

  /** Command. Right-click: select what is under the pointer (unless it is already selected) and open the menu there. */
  function contextmenu(e) {
    e.preventDefault();
    if (!slide || app.tool) return;
    const id = selectableFor(leafAt(e.target));
    if (!id) app.selection = [];
    else if (!app.selection.includes(id)) app.selection = [id];
    const r = host.getBoundingClientRect();
    menu = {x: e.clientX - r.left, y: e.clientY - r.top, items: menuItems(), key: Math.random()};
  }

  /** Query. The context menu's rows for the current selection: command ids (commands/), each with its label and shortcut from the registry. */
  function menuItems() {
    const [el] = selected;
    const rows = CONTEXT_ROWS.map(([id, separator]) => ({value: id, label: commands.get(id).label, hint: shortcutText(id), disabled: !commands.available(id, context), separator}));
    return el?.type === "image" && app.selection.length === 1 ? [...rows, {value: "crop", label: commands.get("crop").label}] : rows;
  }

  /** Command. Run a context menu row (its command). @param {string} id */
  function runMenu(id) {
    runCommand(id);
  }

  /**
   * Command. Start typing into the one selected shape when a printable key is pressed on the canvas (keys that are
   * shortcuts keep their meaning); the key becomes the first character typed.
   */
  async function typeToEdit(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || isTyping(e.target)) return;
    if (e.target.closest?.(".dd, .rail")) return;  // an open menu or the slide list owns its keys
    if (e.key === " " && e.target.closest?.("button, [role=tab], [role=option]")) return;  // Space presses a focused button; it does not start typing
    if (!canvasEditing() || app.editingTextId || canvasMode.crop || app.selection.length !== 1 || document.querySelector("dialog[open]")) return;
    const el = selected[0];
    if (!canHoldText(el) || el.locked) return;
    e.preventDefault();
    startTextEditing(el.id);
    await tick();
    if (!textSession.editor) throw new Error("The text editor did not open for typing");
    textSession.editor.insert(e.key);
  }

  /** Command. Image files dropped on the canvas are inserted where they land. */
  function drop(e) {
    const files = [...(e.dataTransfer?.files ?? [])].filter(file => file.type.startsWith("image/"));
    if (!files.length || !slide) return;
    e.preventDefault();
    insertImageFiles(files, toSlide(e));
  }

  /** Command. Allow dropping files. */
  function dragover(e) {
    if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
  }

  const cursor = $derived(app.tool ? "crosshair" : hover && !hover.locked ? "move" : null);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (The canvas takes keyboard focus so its shortcuts apply; every pointer action has a keyboard equivalent registered in src/commands/.) -->
<div class="canvas fill-pane" bind:this={host} role="application" aria-label="Slide canvas" tabindex="0" style:cursor
  onpointerdown={pointerdown} ondblclick={dblclick} onpointermove={pointermove} onpointerleave={() => { if (!dragging) { hoverId = null; if (!app.tool) sites = null; } }}
  oncontextmenu={contextmenu} ondrop={drop} ondragover={dragover}>
  <PanZoom minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} onviewport={vp => Object.assign(viewport, vp)}>
    {#snippet children(vp, actions)}
      {(pz.actions = actions, canvasActions.fit = fit, canvasActions.zoomTo = actions.zoomTo, "")}
      <div class="world" style:transform="translate({vp.panX}px, {vp.panY}px) scale({vp.zoom})">
        {#if slide}<div class="paper"><SlideView deck={app.deck} {slide} {override} width={app.deck.size.w} mode="edit" anim={preview.anim} /></div>{/if}
        <TransitionPreview />  <!-- (agent-show) -->
        {#if app.editingTextId}
          <!-- svelte-ignore a11y_no_static_element_interactions (Only stops canvas clicks from ending the edit; the editor inside handles input.) -->
          <div class="text-edit-host" onpointerdown={e => e.stopPropagation()}><TextEditor id={app.editingTextId} /><CellEditor /></div><!-- (agent-elements) CellEditor -->
        {/if}
      </div>
    {/snippet}
  </PanZoom>
  {#if slide}
    <SelectionOverlay {selected} {hover} group={enteredGroup} handles={!app.tool && !cropEl && !dragging?.match(/move|draw/)} editing={Boolean(app.editingTextId)}
      {guideLines} {marquee} {sites} {readout} slide={app.deck.size} />
    <ElementOverlays {selected} active={!app.tool && !cropEl && !dragging} /><!-- (agent-elements) -->
  {/if}
  <AnimationBadges />  <!-- (agent-show) step numbers beside animated elements while the animation pane is open -->
  {#if guides.rulers}<Rulers slide={app.deck.size} bounds={selected.length ? unionBounds(selected.map(visualBounds)) : null} />{/if}
  {#if cropEl}<CropOverlay el={cropEl} src={app.deck.assets[cropEl.assetId]?.data} />{/if}
  {#if menu}
    {#key menu.key}
      <ContextMenu x={menu.x} y={menu.y} width={size.w} height={size.h} items={menu.items} onpick={runMenu} onclose={() => { menu = null; }} />
    {/key}
  {/if}
</div>

<style>
  .canvas { background: var(--canvas); outline: none; }
  /* (agent-audit) The work area overlaps the ribbon by one line, and the canvas would cover that line: it draws it again on
     top of its content. z-index 0 keeps it under the ribbon's open-toggle underlines and raised (hovered) controls. */
  .canvas::after { content: ""; position: absolute; left: var(--zero); right: var(--zero); top: var(--zero); height: var(--line-width); background: var(--line); z-index: 0; pointer-events: none; }
  .world { position: absolute; left: var(--zero); top: var(--zero); transform-origin: 0 0; }
  .paper { box-shadow: 0 0 0 var(--line-width) var(--line); }
  .text-edit-host { position: absolute; left: var(--zero); top: var(--zero); width: var(--zero); height: var(--zero); overflow: visible; }
</style>
