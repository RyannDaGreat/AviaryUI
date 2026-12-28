<!--
  Board view: place parts, route tracks at 45 degrees, add vias, copper pours, silkscreen text, and edit the outline.
  Thin white lines (the ratsnest) show connections that still need copper. Click one with the route tool to route it automatically.
  Pan with the middle button, right button or Space + drag; the wheel zooms about the pointer.
-->
<script>
  import {onMount, untrack} from "svelte";
  import Workspace from "../components/Workspace.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import PanZoom from "../aviary/svelte/PanZoom.svelte";
  import MiniMap from "../aviary/svelte/MiniMap.svelte";
  import BoardLeft from "../components/BoardLeft.svelte";
  import BoardInspector from "../components/BoardInspector.svelte";
  import {app, commit, beginChange, notify, runDrcNow, fillsNow, refillNow} from "../state/store.svelte.js";
  import {calc} from "../state/derived.svelte.js";
  import {commands} from "../state/commands.js";
  import {updatePcb} from "../state/actions.js";
  import {autorouteAll, routeConnection} from "../state/routing.js";
  import {renderBoardSvg} from "../core/boardSvg.js";
  import {outlineBox} from "../core/board.js";
  import {copperLayers, cloneJson} from "../core/model.js";
  import {newId, snap, dist, round, bbox} from "../core/geom.js";
  import {fitViewport, toWorld, centerOn} from "../lib/viewport.js";
  import {hitBoard, padAt, netAt, moveFootprints, turnFootprints, flipFootprints, trackRun, newTrack, newVia, deleteBoardItems, boxSelectBoard, nearestRat, nextLayer, courtyardPolygon} from "../editor/boardOps.js";

  const FIT_MARGIN_MM = 4;  // empty border around the board when fitted
  const HIT_PX = 5;  // screen pixels a click may miss an item by
  const DRAG_START_PX = 3;  // pointer travel before a press becomes a drag
  const MINIMAP_SIZE = 150;  // px
  const MIN_ZOOM = Number.EPSILON;  // zoom 0 has no inverse; the top is PanZoom's default (1e6), far past where float32 SVG coordinates break up
  const GRID_CHOICES = [0.05, 0.1, 0.25, 0.5, 1, 2.54];  // mm
  const ACTIVE_OPACITY = 0.9, INACTIVE_OPACITY = 0.5;  // copper layers other than the one being edited are dimmer
  const MARKER_RADIUS_MM = 0.9;  // size of a DRC marker
  const HANDLE_PX = 7;  // outline corner handle size
  const PAD_NUMBER_MIN_ZOOM = 40;  // px per mm from which pad numbers show: below it a number is smaller than a legible glyph
  const SILK_TEXT_SIZE_MM = 1;
  const ROUTE_LAYER_STYLE = {"F.Cu": "#c83434", "In1.Cu": "#c2a600", "In2.Cu": "#b248b2", "B.Cu": "#4d7fc4"};  // the same colours as the layers, for the route preview

  let viewport = $state({zoom: 10, panX: 0, panY: 0});
  let actions = $state(null), container = $state(null);
  let width = $state(0), height = $state(0);
  let cursor = $state([0, 0]);
  let drag = $state.raw(null), box = $state(null);
  let route = $state.raw(null);  // {net, width, segments: [{layer, pts}], vias: [], diagonalFirst}
  let zonePoints = $state.raw(null);  // polygon being drawn
  let hover = $state.raw(null);
  let spaceDown = false, panning = $state(false);
  let autoFit = true, fitting = false;
  let zoneNet = $state("GND");

  const grid = $derived(app.pcb.grid);
  const board = $derived($state.snapshot(app.project.board));
  const custom = $derived($state.snapshot(app.project.library.footprints));
  const fills = $derived(app.pcb.showFills ? fillsNow() : []);
  const layers = $derived(copperLayers(board));
  const shownCopper = $derived(layers.filter(l => app.pcb.visible[l] !== false));
  const selected = $derived(new Set(app.selection));
  const flipped = $derived(app.pcb.side === "bottom");
  const outline = $derived(outlineBox(board));
  const scale = $derived(1 / viewport.zoom);  // mm per screen pixel
  const tol = $derived(HIT_PX * scale);
  const mirrorX = $derived(outline.x1 + outline.x2);
  const ratsnest = $derived(calc.connectivity.ratsnest);
  const drcMarks = $derived(app.drc.filter(item => item.x !== undefined));
  const nets = $derived([...new Set(board.footprints.flatMap(f => Object.values(f.nets ?? {})))].sort());

  /**
   * Pure function. Layer names to draw, back to front: the board body, inactive copper, the active copper layer, silk and the edge.
   * @param {string[]} copper visible copper layers in stack order top to bottom
   * @param {string} active layer being edited
   * @param {Record<string, boolean>} visible per-layer switch (missing means on)
   * @param {'top'|'bottom'} side which side faces the viewer
   * @returns {string[]}
   * @example drawOrder(['F.Cu', 'B.Cu'], 'F.Cu', {}, 'top') // ['Board', 'B.Cu', 'F.Cu', 'F.SilkS', 'Edge.Cuts']
   */
  function drawOrder(copper, active, visible, side) {
    const rest = [...copper].reverse().filter(l => l !== active), top = copper.includes(active) ? [active] : [];
    const silk = ["F.SilkS", "B.SilkS"].filter(l => visible[l] !== false && (l[0] === "F") === (side === "top"));
    const other = ["F.SilkS", "B.SilkS"].filter(l => visible[l] !== false && !silk.includes(l));
    return ["Board", ...rest, ...top, ...other, ...silk, "Edge.Cuts"];
  }

  const rendered = $derived(renderBoardSvg(board, custom, {
    fills: fills.filter(f => f.layer === app.pcb.activeLayer), pads: calc.pads, layers: drawOrder(shownCopper, app.pcb.activeLayer, app.pcb.visible, app.pcb.side), view: app.pcb.side,
    highlightNet: app.pcb.highlightNet, padNumbers: app.pcb.showPadNumbers && viewport.zoom > PAD_NUMBER_MIN_ZOOM, ratsnest: app.pcb.showRatsnest ? ratsnest.filter(r => !app.pcb.highlightNet || r.net === app.pcb.highlightNet) : [],
    style: Object.fromEntries(layers.map(l => [l, {opacity: l === app.pcb.activeLayer ? ACTIVE_OPACITY : INACTIVE_OPACITY}])),
  }));
  const world = $derived({x: outline.x1 - FIT_MARGIN_MM, y: outline.y1 - FIT_MARGIN_MM, w: outline.x2 - outline.x1 + 2 * FIT_MARGIN_MM, h: outline.y2 - outline.y1 + 2 * FIT_MARGIN_MM});
  const routePreview = $derived.by(() => {
    if (!route) return [];
    const last = route.segments.at(-1), from = last.pts.at(-1);
    return trackRun(from, cursor, route.diagonalFirst);
  });

  /** Pure function. The grid a screen position snaps to, or the pad centre when a pad is under it. @example snapped([1.2, 2.6], 0.5) // [1, 2.5] */
  const snapped = (p, step = grid) => [round(snap(p[0], step)), round(snap(p[1], step))];

  /** Query. The world (board mm) point under a pointer event, undoing the mirror of the bottom view. */
  function worldAt(event) {
    const rect = container.getBoundingClientRect();
    const [x, y] = toWorld(viewport, event.clientX - rect.left, event.clientY - rect.top);
    return [flipped ? mirrorX - x : x, y];
  }

  /** Command. Zoom to show the whole board. */
  function fit() {
    if (!actions || !width) return;
    fitting = true;
    const all = [[outline.x1, outline.y1], [outline.x2, outline.y2], ...board.footprints.flatMap(f => courtyardPolygon(f, custom))];  // parts parked beside the outline count too
    const extent = bbox(all);
    actions.setViewport(fitViewport({x1: extent.x1 - FIT_MARGIN_MM, y1: extent.y1 - FIT_MARGIN_MM, x2: extent.x2 + FIT_MARGIN_MM, y2: extent.y2 + FIT_MARGIN_MM}, width, height, 0.02));
    fitting = false;
    autoFit = true;
  }

  /** Command. Switch tool; leaving a tool drops its unfinished work. */
  function setTool(tool) {
    route = null; zonePoints = null; drag = null; box = null;
    app.pcb.tool = tool;
  }

  /** Command. Choose the copper layer to edit. */
  function setLayer(layer) { app.pcb.activeLayer = layer; app.pcb.visible = {...app.pcb.visible, [layer]: true}; }

  /** Command. Show or hide a layer. */
  export function toggleLayer(layer) { app.pcb.visible = {...app.pcb.visible, [layer]: app.pcb.visible[layer] === false}; }

  // ---- placing and routing -------------------------------------------------

  /** Query. A pointer position with magnetic snapping: the centre of a pad on the layer when the pointer is on one, else the grid. */
  function magnet(p, layer) {
    const pad = padAt(calc.pads, p, tol, layer);
    return pad ? [pad.x, pad.y] : snapped(p);
  }

  /** Command. A click with the route tool. */
  function routeClick(p, shift = false) {
    const layer = app.pcb.activeLayer;
    const pad = padAt(calc.pads, p, tol, layer);
    if (!route) {
      const start = pad ? [pad.x, pad.y] : snapped(p);
      let net = pad ? pad.net : netAt(board, calc.pads, p, tol, layer);
      if (net === null && shift) net = "";
      if (net === null) {
        const rat = nearestRat(ratsnest, p, tol * 2);
        if (rat) return routeConnection(rat);
        notify("Start on a pad, a track or a via. Free tracks without a net are allowed too: hold Shift while clicking.");
        return;
      }
      route = {net, width: board.rules.netWidths?.[net] ?? board.rules.trackWidth, segments: [{layer, pts: [start]}], diagonalFirst: false};
      return;
    }
    if (pad && pad.net && route.net && pad.net !== route.net) return notify(`That pad is on net ${pad.net}. This track is on ${route.net}.`);
    const target = pad ? [pad.x, pad.y] : cursor;
    const last = route.segments.at(-1);
    last.pts = [...last.pts.slice(0, -1), ...trackRun(last.pts.at(-1), target, route.diagonalFirst)];
    route = {...route};
    if (pad && pad.net === route.net) finishRoute();
  }

  /** Command. Put the finished route on the board as one undoable step. */
  function finishRoute() {
    if (!route) return;
    const {net, segments, vias = []} = route;
    route = null;
    const tracks = segments.filter(s => s.pts.length > 1).map(s => newTrack({net, layer: s.layer, pts: s.pts, rules: board.rules}));
    if (!tracks.length && !vias.length) return;
    commit("Route track", project => { project.board.tracks.push(...tracks); project.board.vias.push(...vias.map(v => newVia({net, x: v[0], y: v[1], rules: board.rules}))); });
  }

  /** Command. During routing: drop a via here and carry on on the next layer. */
  function routeVia() {
    if (!route) return notify("Start a track first, then press V to change layer");
    const here = cursor, layer = nextLayer(shownCopper, route.segments.at(-1).layer, 1);
    if (layer === route.segments.at(-1).layer) return notify("There is only one copper layer to route on");
    const last = route.segments.at(-1);
    last.pts = [...last.pts.slice(0, -1), ...trackRun(last.pts.at(-1), here, route.diagonalFirst)];
    route = {...route, vias: [...(route.vias ?? []), here], segments: [...route.segments, {layer, pts: [here]}]};
    app.pcb.activeLayer = layer;
  }

  /** Command. Drop a lone via at the cursor, on the net of the copper under it. */
  function placeVia(p) {
    const at = snapped(p), net = netAt(board, calc.pads, p, tol, app.pcb.activeLayer) ?? "";
    commit("Place via", project => { const v = newVia({net, x: at[0], y: at[1], rules: board.rules}); project.board.vias.push(v); app.selection = [v.uid]; });
  }

  /** Command. Add a point to the pour outline; closing on the first point or a double click makes the zone. */
  function zoneClick(p) {
    const at = snapped(p);
    zonePoints = zonePoints ? [...zonePoints, at] : [at];
  }

  /** Command. Finish the pour outline. */
  function finishZone() {
    const pts = zonePoints;
    zonePoints = null;
    if (!pts || pts.length < 3) return notify("A copper pour needs at least three corners");
    const net = zoneNet || (nets.includes("GND") ? "GND" : nets[0] ?? "");
    commit("Add copper pour", project => {
      const zone = {uid: newId("z"), net, layer: app.pcb.activeLayer, poly: pts, clearance: project.board.rules.clearance, minWidth: 0.25, thermal: {gap: 0.3, spoke: 0.4}};
      project.board.zones.push(zone);
      app.selection = [zone.uid];
    });
  }

  /** Command. Put a silkscreen text at a point. */
  function placeText(p) {
    const at = snapped(p), layer = flipped ? "B.SilkS" : "F.SilkS";
    commit("Add text", project => { const t = {uid: newId("x"), layer, text: "TEXT", x: at[0], y: at[1], size: SILK_TEXT_SIZE_MM, rot: 0}; project.board.texts.push(t); app.selection = [t.uid]; });
  }

  // ---- pointer ------------------------------------------------------------

  /** Command. Pointer down on the board. */
  function down(event) {
    container.focus({preventScroll: true});
    const p = worldAt(event);
    if (event.button === 1 || event.button === 2 || (event.button === 0 && spaceDown)) {
      drag = {kind: "pan", sx: event.clientX, sy: event.clientY, vp: {...viewport}};
      panning = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    cursor = snapped(p);
    const tool = app.pcb.tool;
    if (tool === "route") return routeClick(p, event.shiftKey);
    if (tool === "via") return placeVia(p);
    if (tool === "zone") return zoneClick(p);
    if (tool === "text") return placeText(p);
    if (tool === "outline") return outlineDown(p, event);
    const hit = hitBoard(board, custom, calc.pads, p, tol, {layers: shownCopper});
    if (hit) {
      const uid = hit.uid;
      if (event.shiftKey) app.selection = selected.has(uid) ? app.selection.filter(u => u !== uid) : [...app.selection, uid];
      else if (!selected.has(uid)) app.selection = [uid];
      if (hit.kind === "pad" && !event.shiftKey) app.pcb.highlightNet = hit.net || null;
      drag = {kind: "move", start: p, base: null, moved: false, sx: event.clientX, sy: event.clientY};
    } else {
      if (!event.shiftKey) app.selection = [];
      drag = {kind: "box", start: p};
      box = {x1: p[0], y1: p[1], x2: p[0], y2: p[1]};
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  /** Command. Outline tool: grab a corner, or add one on an edge with a double click (handled in doubleClick). */
  function outlineDown(p, event) {
    const index = board.outline.findIndex(q => dist(q, p) <= HANDLE_PX * scale);
    if (index < 0) return;
    app.selection = [`o:${index}`];
    drag = {kind: "corner", index, base: null};
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  /** Command. Pointer move: cursor, drags and previews. */
  function move(event) {
    if (!container) return;
    const p = worldAt(event);
    cursor = app.pcb.tool === "route" ? magnet(p, route?.segments.at(-1).layer ?? app.pcb.activeLayer) : snapped(p);
    if (!drag) { hover = app.pcb.tool === "select" ? hitBoard(board, custom, calc.pads, p, tol, {layers: shownCopper}) : null; return; }
    if (drag.kind === "pan") {
      actions.setViewport({zoom: drag.vp.zoom, panX: drag.vp.panX + event.clientX - drag.sx, panY: drag.vp.panY + event.clientY - drag.sy});
    } else if (drag.kind === "box") {
      box = {x1: Math.min(drag.start[0], p[0]), y1: Math.min(drag.start[1], p[1]), x2: Math.max(drag.start[0], p[0]), y2: Math.max(drag.start[1], p[1])};
    } else if (drag.kind === "move") {
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.sx, event.clientY - drag.sy) < DRAG_START_PX) return;
        beginChange();
        drag.base = cloneJson(app.project.board);
        drag.moved = true;
      }
      const uids = new Set(app.selection), dx = p[0] - drag.start[0], dy = p[1] - drag.start[1];
      app.project.board.footprints = moveFootprints(drag.base.footprints, uids, dx, dy, grid);
      app.project.board.texts = drag.base.texts.map(t => (uids.has(t.uid) ? {...t, x: round(snap(t.x + dx, grid)), y: round(snap(t.y + dy, grid))} : t));
      app.project.board.vias = drag.base.vias.map(v => (uids.has(v.uid) ? {...v, x: round(snap(v.x + dx, grid)), y: round(snap(v.y + dy, grid))} : v));
    } else if (drag.kind === "corner") {
      if (!drag.base) { beginChange(); drag.base = true; }
      app.project.board.outline = board.outline.map((q, i) => (i === drag.index ? cursor : q));
    }
  }

  /** Command. Pointer up ends a drag. */
  function up(event) {
    if (drag?.kind === "box" && box) {
      const picked = boxSelectBoard(board, box);
      app.selection = event.shiftKey ? [...new Set([...app.selection, ...picked])] : [...picked];
      box = null;
    }
    if (drag?.kind === "pan") panning = false;
    if (drag?.kind === "move" && drag.moved) refillNow();
    drag = null;
  }

  /** Command. Double click: finish a route or pour, or add an outline corner on an edge. */
  function doubleClick(event) {
    const tool = app.pcb.tool;
    if (tool === "route") finishRoute();
    else if (tool === "zone") { zonePoints = zonePoints?.slice(0, -1) ?? null; finishZone(); }
    else if (tool === "outline") {
      const p = worldAt(event), pts = board.outline;
      const edge = pts.findIndex((q, i) => pointOnEdge(p, q, pts[(i + 1) % pts.length], tol * 2));
      if (edge < 0) return;
      const at = snapped(p);
      commit("Add outline corner", project => { project.board.outline.splice(edge + 1, 0, at); });
    }
  }

  /** Pure function. Whether a point lies within a distance of the segment a-b. @example pointOnEdge([5, 0.1], [0, 0], [10, 0], 0.5) // true */
  function pointOnEdge(p, a, b, within) {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]], len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)) <= within;
  }

  // ---- edit commands --------------------------------------------------------

  /** Command. Rotate the selected parts 90 degrees (counter-clockwise on screen, so +90). */
  function rotate(degrees = 90) {
    if (route) { route = {...route, diagonalFirst: !route.diagonalFirst}; return; }
    const uids = new Set(app.selection.filter(u => board.footprints.some(f => f.uid === u)));
    if (!uids.size) return notify("Select a part first");
    commit("Rotate", project => { project.board.footprints = turnFootprints(project.board.footprints, uids, degrees); });
    refillNow();
  }

  /** Command. Move the selected parts to the other side of the board. */
  function flip() {
    const uids = new Set(app.selection.filter(u => board.footprints.some(f => f.uid === u)));
    if (!uids.size) return notify("Select a part first");
    commit("Flip to the other side", project => { project.board.footprints = flipFootprints(project.board.footprints, uids); });
    refillNow();
  }

  /** Command. Delete the selection (or the selected outline corner). */
  function remove() {
    if (!app.selection.length) return;
    const corner = app.selection.find(u => u.startsWith("o:"));
    if (corner) {
      if (board.outline.length <= 3) return notify("A board outline needs at least three corners");
      commit("Delete outline corner", project => { project.board.outline.splice(Number(corner.slice(2)), 1); });
    } else commit("Delete", project => { project.board = deleteBoardItems(project.board, selected); });
    app.selection = [];
    refillNow();
  }

  /** Command. Escape: cancel the route or pour, else go back to the select tool, else clear the selection. */
  function escape() {
    if (route) { route = null; return; }
    if (zonePoints) { zonePoints = null; return; }
    if (app.pcb.tool !== "select") { setTool("select"); return; }
    app.selection = [];
    app.pcb.highlightNet = null;
  }

  /** Command. Step to the next or previous copper layer. */
  function cycleLayer(step) { setLayer(nextLayer(layers, app.pcb.activeLayer, step)); }

  /** Command. Zoom to a result (DRC) or a part. */
  function jump(item) {
    if (item.x === undefined || !actions) return;
    const x = flipped ? mirrorX - item.x : item.x;
    actions.setViewport(centerOn({...viewport, zoom: Math.max(viewport.zoom, 20)}, [x, item.y], width, height));
  }

  /** Command. Centre the view on a part. */
  export function focusPart(uid) {
    const f = board.footprints.find(q => q.uid === uid);
    if (f) { app.selection = [uid]; jump({x: f.x, y: f.y}); }
  }

  /** Command. Run the autorouter on all unrouted connections. */
  async function autoroute() {
    if (!ratsnest.length) return notify("Every connection is already routed");
    await autorouteAll({});
  }

  onMount(() => {
    const inView = ctx => ctx.view === "board";
    const tool = (id, label, key, icon, name) => ({id: `pcb.${id}`, label, group: "Board", icon, keys: [key], when: inView, state: ctx => ctx.tool === name, run: () => setTool(name)});
    const remove1 = commands.register(
      tool("select", "Select tool", "V", "mdi:cursor-default-outline", "select"),
      tool("route", "Route tracks", "X", "mdi:vector-polyline-edit", "route"),
      tool("via", "Via tool", "I", "mdi:circle-double", "via"),
      tool("zone", "Copper pour tool", "Z", "mdi:texture-box", "zone"),
      tool("text", "Silkscreen text tool", "T", "mdi:format-text", "text"),
      tool("outline", "Board outline tool", "O", "mdi:vector-rectangle", "outline"),
      {id: "pcb.rotate", label: "Rotate (or flip the bend of a track)", group: "Board", icon: "mdi:rotate-left", keys: ["R"], when: inView, run: () => rotate(90)},
      {id: "pcb.flip", label: "Flip part to the other side", group: "Board", icon: "mdi:flip-horizontal", keys: ["F"], when: inView, run: flip},
      {id: "pcb.via-here", label: "Via and change layer while routing", group: "Board", icon: "mdi:layers-triple-outline", keys: ["V"], when: ctx => inView(ctx) && ctx.tool === "route", palette: false, hint: "Via", run: routeVia},
      {id: "pcb.delete", label: "Delete", group: "Board", icon: "mdi:delete-outline", keys: ["Delete"], aliases: [["Backspace"]], when: inView, enabled: ctx => ctx.selection > 0, run: remove},
      {id: "pcb.escape", label: "Cancel", group: "Board", keys: ["Escape"], when: inView, palette: false, run: escape},
      {id: "pcb.finish", label: "Finish track or pour", group: "Board", keys: ["Enter"], when: ctx => inView(ctx) && (ctx.tool === "route" || ctx.tool === "zone"), palette: false, run: () => (app.pcb.tool === "route" ? finishRoute() : finishZone())},
      {id: "pcb.fit", label: "Zoom to fit", group: "Board", icon: "mdi:fit-to-screen-outline", keys: ["Home"], when: inView, run: fit},
      {id: "pcb.layer-next", label: "Next copper layer", group: "Board", icon: "mdi:layers-outline", keys: ["PageDown"], when: inView, run: () => cycleLayer(1)},
      {id: "pcb.layer-prev", label: "Previous copper layer", group: "Board", keys: ["PageUp"], when: inView, run: () => cycleLayer(-1)},
      {id: "pcb.ratsnest", label: "Show connection lines", group: "Board", icon: "mdi:vector-line", keys: ["N"], when: inView, state: () => app.pcb.showRatsnest, run: () => { app.pcb.showRatsnest = !app.pcb.showRatsnest; }},
      {id: "pcb.side", label: "View the bottom of the board", group: "Board", icon: "mdi:flip-vertical", keys: ["B"], when: inView, state: () => app.pcb.side, run: () => { app.pcb.side = flipped ? "top" : "bottom"; }},
      {id: "pcb.highlight", label: "Clear net highlight", group: "Board", keys: ["H"], when: inView, enabled: () => Boolean(app.pcb.highlightNet), run: () => { app.pcb.highlightNet = null; }},
      {id: "pcb.autoroute", label: "Autoroute (basic)", group: "Board", icon: "mdi:robot-outline", keys: ["Mod", "Shift", "R"], when: inView, run: autoroute},
      {id: "pcb.fill", label: "Refill copper pours", group: "Board", icon: "mdi:texture", keys: ["Mod", "Shift", "B"], when: inView, run: () => { refillNow(); notify("Copper pours refilled"); }},
      {id: "pcb.selectall", label: "Select all parts", group: "Board", keys: ["Mod", "A"], when: inView, run: () => { app.selection = board.footprints.map(f => f.uid); }},
    );
    const keyDown = event => { if (event.code === "Space" && !(event.target instanceof HTMLInputElement) && app.view === "board") { spaceDown = true; if (event.target === container) event.preventDefault(); } };
    const keyUp = event => { if (event.code === "Space") spaceDown = false; };
    const slash = event => { if (event.key === "/" && route && app.view === "board") { route = {...route, diagonalFirst: !route.diagonalFirst}; event.preventDefault(); } };
    addEventListener("keydown", keyDown); addEventListener("keyup", keyUp); addEventListener("keydown", slash);
    return () => { remove1(); removeEventListener("keydown", keyDown); removeEventListener("keyup", keyUp); removeEventListener("keydown", slash); };
  });

  $effect(() => { if (!layers.includes(app.pcb.activeLayer)) app.pcb.activeLayer = layers[0]; });
  $effect(() => { void app.epoch; if (width && height) autoFit = true; });
  $effect(() => { void app.epoch; void width; void height; if (actions && autoFit) untrack(fit); });
</script>

{#snippet tools()}
  {@const tool = app.pcb.tool}
  <button class="icon-button theme-control" class:toggled={tool === "select"} type="button" aria-label="Select (V)" aria-pressed={tool === "select"} onclick={() => setTool("select")}><iconify-icon icon="mdi:cursor-default-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "route"} type="button" aria-label="Route tracks (X)" aria-pressed={tool === "route"} onclick={() => setTool("route")}><iconify-icon icon="mdi:vector-polyline-edit"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "via"} type="button" aria-label="Via (I)" aria-pressed={tool === "via"} onclick={() => setTool("via")}><iconify-icon icon="mdi:circle-double"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "zone"} type="button" aria-label="Copper pour (Z)" aria-pressed={tool === "zone"} onclick={() => setTool("zone")}><iconify-icon icon="mdi:texture-box"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "text"} type="button" aria-label="Silkscreen text (T)" aria-pressed={tool === "text"} onclick={() => setTool("text")}><iconify-icon icon="mdi:format-text"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "outline"} type="button" aria-label="Board outline (O)" aria-pressed={tool === "outline"} onclick={() => setTool("outline")}><iconify-icon icon="mdi:vector-rectangle"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Rotate (R)" onclick={() => rotate(90)}><iconify-icon icon="mdi:rotate-left"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Flip to the other side (F)" onclick={flip}><iconify-icon icon="mdi:flip-horizontal"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete (Del)" disabled={!app.selection.length} onclick={remove}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  <div class="bar-slot sq-3"><Dropdown items={layers.map(value => ({value, label: value}))} value={app.pcb.activeLayer} ariaLabel="Active layer" onchange={setLayer} /></div>
  <div class="bar-slot sq-3"><Dropdown items={GRID_CHOICES.map(value => ({value, label: `${value} mm`}))} value={grid} ariaLabel="Grid" onchange={value => { app.pcb.grid = value; }} /></div>
  {#if tool === "zone"}<div class="bar-slot sq-3"><Dropdown items={nets.map(value => ({value, label: value}))} bind:value={zoneNet} ariaLabel="Net of the new pour" /></div>{/if}
  <div class="bar-fill"></div>
  <span class="joined-control bar-readout sq-4" role="status">{cursor[0].toFixed(2)}, {cursor[1].toFixed(2)} mm</span>
  <button class="icon-button theme-control" class:toggled={app.pcb.showRatsnest} type="button" aria-label="Connection lines (N)" aria-pressed={app.pcb.showRatsnest} onclick={() => { app.pcb.showRatsnest = !app.pcb.showRatsnest; }}><iconify-icon icon="mdi:vector-line"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={flipped} type="button" aria-label="View the bottom (B)" aria-pressed={flipped} onclick={() => { app.pcb.side = flipped ? "top" : "bottom"; }}><iconify-icon icon="mdi:flip-vertical"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Zoom to fit (Home)" onclick={fit}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
  <button class="theme-control sq-4" type="button" onclick={updatePcb}><iconify-icon icon="mdi:sync"></iconify-icon>Update PCB</button>
  <button class="theme-control sq-3" type="button" disabled={app.routing} onclick={autoroute}><iconify-icon icon="mdi:robot-outline"></iconify-icon>Autoroute</button>
  <button class="theme-control bar-primary sq-3" type="button" onclick={runDrcNow}><iconify-icon icon="mdi:play"></iconify-icon>DRC</button>
{/snippet}

{#snippet left()}<BoardLeft {layers} {nets} onlayer={setLayer} ontoggle={toggleLayer} onfocus={focusPart} />{/snippet}

{#snippet center()}
  <PanZoom wheelMode="zoom" minZoom={MIN_ZOOM} onviewport={vp => { viewport = vp; if (!fitting) autoFit = false; }} oncontainer={el => { container = el; }} onactions={a => { actions = a; }}>
    {#snippet children()}
      <div class="canvas-wrap pcb-canvas" class:crosshair={app.pcb.tool !== "select"} class:grabbing-pan={panning} bind:clientWidth={width} bind:clientHeight={height}>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
        <svg class="stage" role="application" aria-label="Board" tabindex="0" onpointerdown={down} onpointermove={move} onpointerup={up} ondblclick={doubleClick} oncontextmenu={e => e.preventDefault()}>
          <g transform="translate({viewport.panX} {viewport.panY}) scale({viewport.zoom})">
            {@html rendered.body}
            <g transform={flipped ? `translate(${mirrorX} 0) scale(-1 1)` : undefined} pointer-events="none">
              {#each board.footprints.filter(f => selected.has(f.uid)) as f (f.uid)}
                <polygon class="sel-box" points={courtyardPolygon(f, custom).map(q => q.join(",")).join(" ")} />
              {/each}
              {#each board.tracks.filter(t => selected.has(t.uid)) as t (t.uid)}<polyline class="sel-line" points={t.pts.map(q => q.join(",")).join(" ")} stroke-width={t.w + 2 * scale} />{/each}
              {#each board.vias.filter(v => selected.has(v.uid)) as v (v.uid)}<circle class="sel-ring" cx={v.x} cy={v.y} r={v.dia / 2 + scale * 2} stroke-width={scale * 1.5} />{/each}
              {#each board.zones.filter(z => selected.has(z.uid)) as z (z.uid)}<polygon class="sel-box" points={z.poly.map(q => q.join(",")).join(" ")} />{/each}
              {#each drcMarks as m, i (i)}<circle class="mark {m.severity}" cx={m.x} cy={m.y} r={MARKER_RADIUS_MM} stroke-width={scale * 1.5} />{/each}
              {#if hover?.kind === "footprint" && !drag}<polygon class="hover-box" points={courtyardPolygon(board.footprints.find(f => f.uid === hover.uid), custom).map(q => q.join(",")).join(" ")} />{/if}
              {#if route}
                {#each route.segments.slice(0, -1) as seg}<polyline class="route-line" points={seg.pts.map(q => q.join(",")).join(" ")} stroke={ROUTE_LAYER_STYLE[seg.layer]} stroke-width={route.width} />{/each}
                <polyline class="route-line" points={[...route.segments.at(-1).pts.slice(0, -1), ...routePreview].map(q => q.join(",")).join(" ")} stroke={ROUTE_LAYER_STYLE[route.segments.at(-1).layer]} stroke-width={route.width} />
                {#each route.vias ?? [] as v}<circle class="sel-ring" cx={v[0]} cy={v[1]} r={board.rules.viaDia / 2} stroke-width={scale * 1.5} />{/each}
              {/if}
              {#if zonePoints}<polyline class="zone-line" points={[...zonePoints, cursor].map(q => q.join(",")).join(" ")} stroke-width={scale * 1.5} />{/if}
              {#if app.pcb.tool === "outline"}
                {#each board.outline as q, i (i)}<rect class="handle" class:on={selected.has(`o:${i}`)} x={q[0] - HANDLE_PX * scale / 2} y={q[1] - HANDLE_PX * scale / 2} width={HANDLE_PX * scale} height={HANDLE_PX * scale} stroke-width={scale} />{/each}
              {/if}
              {#if app.pcb.tool !== "select"}<circle class="cursor-dot" cx={cursor[0]} cy={cursor[1]} r={scale * 2.5} />{/if}
              {#if box}<rect class="box" x={box.x1} y={box.y1} width={box.x2 - box.x1} height={box.y2 - box.y1} stroke-width={scale} />{/if}
            </g>
          </g>
        </svg>
        {#if hover && hover.kind !== "zone" && !drag}
          <div class="readout-card">{hover.kind === "pad" ? `${hover.pad.ref} pad ${hover.pad.n}${hover.net ? ` · ${hover.net}` : ""}` : hover.kind === "footprint" ? board.footprints.find(f => f.uid === hover.uid)?.ref : hover.kind === "track" || hover.kind === "via" ? `${hover.kind} · ${hover.net || "no net"}` : hover.kind}</div>
        {/if}
        <div class="minimap-slot"><MiniMap {viewport} containerWidth={width} containerHeight={height} worldBounds={world} maxSize={MINIMAP_SIZE}>{#snippet children()}<polygon class="mini-board" points={board.outline.map(q => q.join(",")).join(" ")} />{/snippet}</MiniMap></div>
      </div>
    {/snippet}
  </PanZoom>
{/snippet}

{#snippet inspector()}<BoardInspector onautoroute={autoroute} {nets} />{/snippet}

<Workspace {tools} {left} {center} {inspector} onjump={jump} checks="pcb" leftLabel="Layers and nets" />

<style>
  :global(.pcb-canvas .sel-box) { fill: none; stroke: var(--accent); stroke-width: var(--board-stroke); stroke-dasharray: var(--board-dash); }
  :global(.pcb-canvas .hover-box) { fill: var(--hover); stroke: var(--accent); stroke-width: var(--board-stroke); opacity: 0.6; }
  :global(.pcb-canvas .sel-line) { fill: none; stroke: var(--accent); opacity: 0.45; stroke-linecap: round; stroke-linejoin: round; }
  :global(.pcb-canvas .sel-ring) { fill: none; stroke: var(--accent); }
  :global(.pcb-canvas .route-line) { fill: none; stroke-linecap: round; stroke-linejoin: round; opacity: 0.85; }
  :global(.pcb-canvas .zone-line) { fill: var(--selection); stroke: var(--accent); stroke-dasharray: var(--board-dash); }
  :global(.pcb-canvas .mark) { fill: none; }
  :global(.pcb-canvas .mark.error) { stroke: var(--overlay-error); }
  :global(.pcb-canvas .mark.warning) { stroke: var(--overlay-warn); }
  :global(.pcb-canvas .handle) { fill: var(--panel); stroke: var(--accent); }
  :global(.pcb-canvas .handle.on) { fill: var(--accent); }
  :global(.pcb-canvas .cursor-dot) { fill: var(--accent); }
  :global(.pcb-canvas .box) { fill: var(--selection); stroke: var(--accent); }
  :global(.mini-board) { fill: var(--hover); stroke: var(--strong-line); stroke-width: var(--board-stroke-mini); }
</style>
