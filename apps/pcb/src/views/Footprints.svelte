<!--
  Footprint editor: the land pattern of a part, drawn large. Pick a footprint on the left. Built-in ones are read-only; copy one into
  the project (or make a new one, or generate one from a few numbers) and then move pads, change their size and drill, and draw silkscreen.
  Parts on the board use a project footprint before the built-in one with the same name.
-->
<script>
  import {onMount, untrack, tick} from "svelte";
  import Workspace from "../components/Workspace.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import PanZoom from "../aviary/svelte/PanZoom.svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app, commit, beginChange, notify} from "../state/store.svelte.js";
  import {commands} from "../state/commands.js";
  import {renderBoardSvg} from "../core/boardSvg.js";
  import {newBoard, cloneJson} from "../core/model.js";
  import {builtinFootprintIds, footprintById, boardPads} from "../core/footprints.js";
  import {dualRowFootprint, gridFootprint, blankFootprint, copyFootprint, refreshFootprint, freeId} from "../core/footprintGen.js";
  import {hitFootprint, newPad, newSilkLine, newSilkText, editPad, editSilk, removeItems, movedItem, usageCounts} from "../editor/footprintOps.js";
  import {snap, round} from "../core/geom.js";
  import {fitViewport, toWorld} from "../lib/viewport.js";

  const PREVIEW_MARGIN_MM = 0.5;  // blank board around the courtyard in the rendered picture
  const FIT_MARGIN_MM = 1.5;  // empty border around the courtyard when fitted
  const HIT_PX = 5;  // screen pixels a click may miss an item by
  const DRAG_START_PX = 3;  // pointer travel before a press becomes a drag
  const HANDLE_PX = 6;  // size of the marks at the ends of a selected silk line
  const MIN_ZOOM = Number.EPSILON;  // zoom 0 has no inverse; the top is PanZoom's default (1e6), far past where float32 SVG coordinates break up
  const DEFAULT_ID = "SOIC-8";
  const GRID_CHOICES = [0.01, 0.05, 0.1, 0.25, 0.5, 1.27, 2.54];  // mm
  const GENERATOR_LABEL_SQUARES = 3;
  const PAD_SHAPES = [["rect", "Rectangle"], ["roundrect", "Rounded"], ["circle", "Round"], ["oval", "Oval"]];
  const FAMILIES = ["chip", "sot", "soic", "qfp", "qfn", "dip", "axial", "radial", "header", "to92", "to220", "led5", "usbc", "switch", "crystal", "pot", "terminal", "jack", "buzzer", "tactile"];
  const FAMILY_GROUP = {chip: "Chip parts", sot: "Transistor packages", to92: "Transistor packages", to220: "Transistor packages", soic: "Small ICs", dip: "Small ICs", qfp: "Large ICs", qfn: "Large ICs", axial: "Leaded parts", radial: "Leaded parts", led5: "Leaded parts", header: "Connectors", terminal: "Connectors", usbc: "Connectors", jack: "Connectors", switch: "Switches", tactile: "Switches"};
  const BUILTIN = new Set(builtinFootprintIds());

  /**
   * Pure function. Footprint ids whose name or family contains every word of the text, grouped: the project's own first, then by kind of part.
   * @param {string[]} custom ids in the project library
   * @param {string[]} builtin built-in ids
   * @param {(id: string) => string} familyOf
   * @param {string} text search words
   * @returns {[string, string[]][]}
   * @example groupFootprints(['MINE'], ['R_0603', 'SOIC-8'], id => (id === 'R_0603' ? 'chip' : 'soic'), 'so') // [['Small ICs', ['SOIC-8']]]
   * @example groupFootprints(['MINE'], ['R_0603'], () => 'chip', '') // [['In this project', ['MINE']], ['Chip parts', ['R_0603']]]
   */
  export function groupFootprints(custom, builtin, familyOf, text) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = id => words.every(w => `${id} ${familyOf(id)}`.toLowerCase().includes(w));
    const groups = new Map([["In this project", custom.filter(hit)]]);
    for (const id of builtin.filter(hit)) {
      const group = FAMILY_GROUP[familyOf(id)] ?? "Other";
      groups.set(group, [...(groups.get(group) ?? []), id]);
    }
    return [...groups].filter(([, ids]) => ids.length);
  }

  let viewport = $state({zoom: 10, panX: 0, panY: 0});
  let actions = $state(null), container = $state(null);
  let width = $state(0), height = $state(0);
  let cursor = $state([0, 0]);
  let drag = $state.raw(null);
  let lineStart = $state.raw(null);
  let hover = $state.raw(null);
  let spaceDown = false, panning = $state(false);
  let autoFit = true, fitting = false;
  let chosen = $state(new URLSearchParams(location.search).get("footprint") ?? DEFAULT_ID);
  let query = $state(""), tool = $state("select"), grid = $state(0.05);
  let generatorOpen = $state(false), generatorModal = $state();
  let generator = $state({kind: "dual", name: "MY_PART", pins: 8, pitch: 1.27, rowSpan: 5.4, padW: 1.5, padH: 0.6, drill: 0, rows: 1, cols: 4});

  const custom = $derived($state.snapshot(app.project.library.footprints));
  const id = $derived(chosen in custom || BUILTIN.has(chosen) ? chosen : DEFAULT_ID);
  const fp = $derived(footprintById(id, custom));
  const editable = $derived(id in custom);
  const scale = $derived(1 / viewport.zoom);  // mm per screen pixel
  const tol = $derived(HIT_PX * scale);
  const pads = $derived(boardPads(fp, {x: 0, y: 0}));
  const selected = $derived(new Set(app.selection));
  const users = $derived(usageCounts(app.project.board.footprints).get(id) ?? 0);
  const groups = $derived(groupFootprints(Object.keys(custom), [...BUILTIN], key => footprintById(key, custom).family, query));
  const one = $derived(app.selection.length === 1 ? app.selection[0].split(":") : null);
  const selectedPad = $derived(one?.[0] === "pad" ? fp.pads[Number(one[1])] : null);
  const selectedSilk = $derived(one?.[0] === "silk" ? fp.silk[Number(one[1])] : null);
  const rendered = $derived.by(() => {
    const c = fp.courtyard, m = PREVIEW_MARGIN_MM;
    const board = {...newBoard(2), outline: [[c.x1 - m, c.y1 - m], [c.x2 + m, c.y1 - m], [c.x2 + m, c.y2 + m], [c.x1 - m, c.y2 + m]], footprints: [{uid: "fp", ref: "", value: "", fp: fp.id, x: 0, y: 0, rot: 0, side: "top", nets: {}}]};
    return renderBoardSvg(board, {[fp.id]: fp}, {layers: ["F.Mask", "F.Cu", "F.SilkS"], padNumbers: true, margin: 0});
  });

  /** Command. Make a change to the project's copy of this footprint (one undo step). Throws for a built-in footprint. */
  function edit(label, change) {
    if (!editable) throw new Error("Built-in footprints can not be edited. Copy it to the project first.");
    commit(label, project => { project.library.footprints[id] = change(cloneJson(project.library.footprints[id])); });
  }

  /** Command. Tell the user a built-in footprint is read-only; true when the footprint can be edited. */
  function canEdit() {
    if (!editable) notify("Built-in footprints are read-only. Use Copy to start an editable version.");
    return editable;
  }

  /** Command. Zoom to show the whole courtyard. */
  function fit() {
    if (!actions || !width) return;
    const c = fp.courtyard;
    fitting = true;
    actions.setViewport(fitViewport({x1: c.x1 - FIT_MARGIN_MM, y1: c.y1 - FIT_MARGIN_MM, x2: c.x2 + FIT_MARGIN_MM, y2: c.y2 + FIT_MARGIN_MM}, width, height, 0.02));
    fitting = false;
    autoFit = true;
  }

  /** Command. Choose a footprint to look at. */
  function choose(key) {
    chosen = key; app.selection = []; lineStart = null; autoFit = true;
  }

  /** Command. Add a project footprint to the library and show it (one undo step). */
  function addToProject(footprint) {
    commit("Add footprint", project => { project.library.footprints[footprint.id] = footprint; });
    choose(footprint.id);
  }

  /** Command. A new footprint with two pads. */
  const newFootprint = () => addToProject(blankFootprint(freeId("CUSTOM", [...BUILTIN, ...Object.keys(custom)])));

  /** Command. Copy the shown footprint into the project, under a new name, so it can be edited. */
  const copyShown = () => addToProject(copyFootprint(fp, freeId(`${fp.id}_copy`, [...BUILTIN, ...Object.keys(custom)])));

  /** Command. Delete the shown footprint from the project, unless a part on the board uses it. */
  function deleteShown() {
    if (!editable) return notify("Only footprints in the project can be deleted.");
    if (users) return notify(`${users} part${users === 1 ? "" : "s"} on the board use ${id}. Give them another footprint first.`);
    commit("Delete footprint", project => { delete project.library.footprints[id]; });
    choose(DEFAULT_ID);
  }

  /** Command. Open the generator dialog. */
  async function openGenerator() {
    generatorOpen = true;
    await tick();
    generatorModal.open();
  }

  /** Command. Make the footprint described in the generator dialog and add it to the project. Throws when the numbers make no part. */
  function generate() {
    const taken = [...BUILTIN, ...Object.keys(custom)], g = generator;
    const name = freeId(g.name.trim() || "PART", taken);
    const common = {id: name, pitch: g.pitch, padW: g.padW, padH: g.padH, drill: g.drill};
    let made;
    try {
      made = g.kind === "dual" ? dualRowFootprint({...common, pins: g.pins, rowSpan: g.rowSpan}) : gridFootprint({...common, rows: g.rows, cols: g.cols});
    } catch (error) {
      notify(error.message);  // bad numbers are expected user input: the message names the number that makes no part, and the dialog stays open so it can be fixed
      return;
    }
    addToProject(made);
    generatorModal.close();
  }

  /** Command. Change the selected pad. */
  const setPad = change => edit("Edit pad", f => editPad(f, Number(one[1]), change));
  /** Command. Make the selected pad surface-mount: no drill. */
  const makeSurface = () => edit("Edit pad", f => refreshFootprint({...f, pads: f.pads.map((p, i) => {
    if (i !== Number(one[1])) return p;
    const {drill, drillH, ...surface} = p;
    return {...surface, side: "top"};
  })}));
  /** Command. Change the selected silkscreen item. */
  const setSilk = change => edit("Edit silkscreen", f => editSilk(f, Number(one[1]), change));
  /** Command. Change a field of the footprint itself. */
  const setFootprint = change => edit("Edit footprint", f => refreshFootprint({...f, ...change}));

  /** Command. Read a number from an input and pass it on, or tell the user and keep the old value. */
  function withNumber(text, what, apply, {positive = false} = {}) {
    const value = Number(text);
    if (text === "" || !Number.isFinite(value) || (positive && value <= 0)) return notify(`${what} must be a number${positive ? " above zero" : ""}`);
    apply(round(value));
  }

  /** Command. Delete the selected pads and silkscreen. */
  function removeSelected() {
    if (!app.selection.length || !canEdit()) return;
    edit("Delete", f => removeItems(f, app.selection));
    app.selection = [];
  }

  /** Command. Turn the selected pads a quarter turn (width and height swap). */
  function rotateSelected() {
    if (!canEdit()) return;
    const indexes = new Set(app.selection.filter(s => s.startsWith("pad:")).map(s => Number(s.split(":")[1])));
    if (!indexes.size) return;
    edit("Rotate pad", f => refreshFootprint({...f, pads: f.pads.map((p, i) => (indexes.has(i) ? {...p, rot: ((p.rot ?? 0) + 90) % 180} : p))}));
  }

  // ---- pointer ------------------------------------------------------------

  /** Query. The footprint point (mm) under a pointer event. */
  function worldAt(event) {
    const rect = container.getBoundingClientRect();
    return toWorld(viewport, event.clientX - rect.left, event.clientY - rect.top);
  }

  /** Pure function. A point snapped to the grid. @example snappedPoint([1.26, 0.5], 0.25) // [1.25, 0.5] */
  const snappedPoint = (p, step) => [round(snap(p[0], step)), round(snap(p[1], step))];

  /** Command. Pointer down: pan, select, or use the current tool. */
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
    if (tool === "pad") {
      if (!canEdit()) return;
      const index = fp.pads.length;  // read before the edit: fp is derived and updates at once
      edit("Add pad", f => refreshFootprint({...f, pads: [...f.pads, newPad(f, p, grid)]}));
      app.selection = [`pad:${index}`];
      return;
    }
    if (tool === "line") {
      if (!canEdit()) return;
      const at = snappedPoint(p, grid);
      if (lineStart && (lineStart[0] !== at[0] || lineStart[1] !== at[1])) edit("Add silkscreen line", f => ({...f, silk: [...f.silk, newSilkLine(lineStart, at, grid)]}));
      lineStart = at;
      return;
    }
    if (tool === "text") {
      if (!canEdit()) return;
      const index = fp.silk.length;  // read before the edit: fp is derived and updates at once
      edit("Add silkscreen text", f => ({...f, silk: [...f.silk, newSilkText(p, "TEXT", grid)]}));
      app.selection = [`silk:${index}`];
      return;
    }
    const hit = hitFootprint(fp, p, tol);
    if (hit) {
      const key = `${hit.kind}:${hit.index}`;
      if (event.shiftKey) app.selection = selected.has(key) ? app.selection.filter(s => s !== key) : [...app.selection, key];
      else if (!selected.has(key)) app.selection = [key];
      drag = {kind: "move", start: p, base: null, moved: false, sx: event.clientX, sy: event.clientY};
    } else if (!event.shiftKey) {
      app.selection = [];
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  /** Command. Pointer move: cursor, hover and drags. */
  function move(event) {
    if (!container) return;
    const p = worldAt(event);
    cursor = snappedPoint(p, grid);
    if (!drag) { hover = tool === "select" ? hitFootprint(fp, p, tol) : null; return; }
    if (drag.kind === "pan") {
      actions.setViewport({zoom: drag.vp.zoom, panX: drag.vp.panX + event.clientX - drag.sx, panY: drag.vp.panY + event.clientY - drag.sy});
      return;
    }
    if (!editable) return;
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.sx, event.clientY - drag.sy) < DRAG_START_PX) return;
      beginChange();
      drag.base = cloneJson(fp);
      drag.moved = true;
    }
    const dx = p[0] - drag.start[0], dy = p[1] - drag.start[1];
    let next = drag.base;
    for (const key of app.selection) {
      const [kind, index] = key.split(":");
      next = movedItem(next, {kind, index: Number(index)}, dx, dy, grid);
    }
    app.project.library.footprints[id] = next;
  }

  /** Command. Pointer up ends a drag. */
  function up(event) {
    if (drag) event.currentTarget.releasePointerCapture?.(event.pointerId);
    drag = null; panning = false;
  }

  /** Command. Double click or Enter ends the silkscreen line being drawn. */
  const endLine = () => { lineStart = null; };

  /** Command. Switch tool; leaving the line tool drops the line being drawn. */
  function setTool(name) { tool = name; lineStart = null; }

  onMount(() => {
    const inView = ctx => ctx.view === "footprints";
    const toolCommand = (cid, label, key, icon, name) => ({id: `fp.${cid}`, label, group: "Footprints", icon, keys: [key], when: inView, state: () => tool === name, run: () => setTool(name)});
    const remove1 = commands.register(
      toolCommand("select", "Select and move", "V", "mdi:cursor-default-outline", "select"),
      toolCommand("pad", "Add pads", "P", "mdi:square-rounded-outline", "pad"),
      toolCommand("line", "Draw silkscreen lines", "L", "mdi:vector-line", "line"),
      toolCommand("text", "Add silkscreen text", "T", "mdi:format-text", "text"),
      {id: "fp.rotate", label: "Turn the selected pads", group: "Footprints", icon: "mdi:rotate-left", keys: ["R"], when: inView, enabled: ctx => ctx.selection > 0, run: rotateSelected},
      {id: "fp.delete", label: "Delete the selected pads", group: "Footprints", icon: "mdi:delete-outline", keys: ["Delete"], aliases: [["Backspace"]], when: inView, enabled: ctx => ctx.selection > 0, run: removeSelected},
      {id: "fp.fit", label: "Zoom to fit", group: "Footprints", icon: "mdi:fit-to-screen-outline", keys: ["Home"], when: inView, run: fit},
      {id: "fp.new", label: "New footprint", group: "Footprints", icon: "mdi:plus-box-outline", when: inView, run: newFootprint},
      {id: "fp.copy", label: "Copy footprint into the project", group: "Footprints", icon: "mdi:content-copy", when: inView, run: copyShown},
      {id: "fp.generate", label: "Generate a footprint", group: "Footprints", icon: "mdi:auto-fix", when: inView, run: openGenerator},
    );
    const keyDown = event => {
      if (app.view !== "footprints" || event.target instanceof HTMLInputElement) return;
      if (event.code === "Space") { spaceDown = true; if (event.target === container) event.preventDefault(); }
      if (event.key === "Enter" || event.key === "Escape") endLine();
    };
    const keyUp = event => { if (event.code === "Space") spaceDown = false; };
    addEventListener("keydown", keyDown); addEventListener("keyup", keyUp);
    return () => { remove1(); removeEventListener("keydown", keyDown); removeEventListener("keyup", keyUp); };
  });

  $effect(() => { void id; void app.epoch; if (width && height) autoFit = true; });
  $effect(() => { void id; void app.epoch; void width; void height; if (actions && autoFit) untrack(fit); });
</script>

{#snippet tools()}
  <button class="icon-button theme-control" class:toggled={tool === "select"} type="button" aria-label="Select and move (V)" aria-pressed={tool === "select"} onclick={() => setTool("select")}><iconify-icon icon="mdi:cursor-default-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "pad"} type="button" aria-label="Add pads (P)" aria-pressed={tool === "pad"} onclick={() => setTool("pad")}><iconify-icon icon="mdi:square-rounded-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "line"} type="button" aria-label="Draw silkscreen lines (L)" aria-pressed={tool === "line"} onclick={() => setTool("line")}><iconify-icon icon="mdi:vector-line"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={tool === "text"} type="button" aria-label="Add silkscreen text (T)" aria-pressed={tool === "text"} onclick={() => setTool("text")}><iconify-icon icon="mdi:format-text"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Turn the selected pads (R)" disabled={!app.selection.length} onclick={rotateSelected}><iconify-icon icon="mdi:rotate-left"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete the selected pads (Del)" disabled={!app.selection.length} onclick={removeSelected}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  <div class="bar-slot sq-3"><Dropdown items={GRID_CHOICES.map(value => ({value, label: `${value} mm`}))} value={grid} ariaLabel="Grid" onchange={value => { grid = value; }} /></div>
  <div class="bar-fill"></div>
  <span class="joined-control bar-readout sq-4" role="status">{cursor[0].toFixed(2)}, {cursor[1].toFixed(2)} mm</span>
  <button class="icon-button theme-control" type="button" aria-label="Zoom to fit (Home)" onclick={fit}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
  <button class="theme-control sq-3" type="button" onclick={newFootprint}><iconify-icon icon="mdi:plus-box-outline"></iconify-icon>New</button>
  <button class="theme-control sq-4" type="button" onclick={openGenerator}><iconify-icon icon="mdi:auto-fix"></iconify-icon>Generate</button>
  <button class="theme-control bar-primary sq-3" type="button" disabled={editable} onclick={copyShown}><iconify-icon icon="mdi:content-copy"></iconify-icon>Copy</button>
{/snippet}

{#snippet left()}
  <div class="theme-toolbar" aria-label="Search footprints">
    <label class="bar-input bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input type="search" placeholder="Search footprints" aria-label="Search footprints" bind:value={query} /></label>
  </div>
  <div class="scroll" role="listbox" aria-label="Footprints">
    {#each groups as [group, ids] (group)}
      <div class="list-group">{group}</div>
      {#each ids as key (key)}
        <button class="list-row full" type="button" role="option" aria-selected={key === id} onclick={() => choose(key)}>
          <span class="grow">{key}</span><span class="code">{footprintById(key, custom).pads.length}</span>
        </button>
      {/each}
    {/each}
    {#if !groups.length}<div class="list-row muted">No footprint matches "{query}".</div>{/if}
  </div>
{/snippet}

{#snippet field(label, value, apply, options = {})}
  <div class="form-bar"><span class="bar-label sq-{options.squares ?? 2}">{label}</span><label class="bar-field value-code"><input type="number" step={options.step ?? 0.05} aria-label={label} {value} disabled={!editable} onchange={e => withNumber(e.currentTarget.value, label, apply, options)} /></label></div>
{/snippet}

{#snippet center()}
  <PanZoom wheelMode="zoom" minZoom={MIN_ZOOM} onviewport={vp => { viewport = vp; if (!fitting) autoFit = false; }} oncontainer={el => { container = el; }} onactions={a => { actions = a; }}>
    {#snippet children()}
      <div class="canvas-wrap fp-canvas" class:crosshair={tool !== "select"} class:grabbing-pan={panning} bind:clientWidth={width} bind:clientHeight={height}>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
        <svg class="stage" role="application" aria-label="Footprint" tabindex="0" onpointerdown={down} onpointermove={move} onpointerup={up} ondblclick={endLine} oncontextmenu={e => e.preventDefault()}>
          <g transform="translate({viewport.panX} {viewport.panY}) scale({viewport.zoom})">
            <rect class="fp-courtyard" x={fp.courtyard.x1} y={fp.courtyard.y1} width={fp.courtyard.x2 - fp.courtyard.x1} height={fp.courtyard.y2 - fp.courtyard.y1} stroke-width={scale} />
            {@html rendered.body}
            <g pointer-events="none">
              <path class="fp-origin" d="M{-8 * scale} 0H{8 * scale}M0 {-8 * scale}V{8 * scale}" stroke-width={scale} />
              {#each pads as q, i (i)}
                {#if selected.has(`pad:${i}`) || (hover?.kind === "pad" && hover.index === i && !drag)}
                  <rect class={selected.has(`pad:${i}`) ? "sel-box" : "hover-box"} x={q.x - q.w / 2 - scale * 2} y={q.y - q.h / 2 - scale * 2} width={q.w + scale * 4} height={q.h + scale * 4} stroke-width={scale} />
                {/if}
              {/each}
              {#each fp.silk as s, i (i)}
                {#if selected.has(`silk:${i}`)}
                  {#if s.t === "line"}<line class="sel-line" x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke-width={scale * HANDLE_PX} />
                  {:else if s.t === "circle"}<circle class="sel-ring" cx={s.cx} cy={s.cy} r={s.r} stroke-width={scale * HANDLE_PX} />
                  {:else}<circle class="sel-ring" cx={s.x} cy={s.y} r={s.size / 2} stroke-width={scale * 2} />{/if}
                {/if}
              {/each}
              {#if lineStart}<line class="route-line" x1={lineStart[0]} y1={lineStart[1]} x2={cursor[0]} y2={cursor[1]} stroke="var(--accent)" stroke-width={scale * 2} />{/if}
              {#if tool !== "select"}<circle class="cursor-dot" cx={cursor[0]} cy={cursor[1]} r={scale * 2.5} />{/if}
            </g>
          </g>
        </svg>
        <!-- hover keeps the index of the pad under the pointer; after a delete or undo that pad may be gone until the pointer moves -->
        <div class="readout-card">{#if hover && !drag && (hover.kind !== "pad" || fp.pads[hover.index])}{hover.kind === "pad" ? `Pad ${fp.pads[hover.index].n}` : "Silkscreen"}{:else}{id}: {fp.pads.length} pads, {fp.kind === "tht" ? "through-hole" : "surface-mount"}{/if}</div>
      </div>
    {/snippet}
  </PanZoom>
{/snippet}

{#snippet inspector()}
  <div class="card"><h4>{id}</h4><p>{fp.desc ?? ""}</p></div>
  {#if !editable}
    <div class="card"><p>This footprint is part of the built-in library and can not be changed. Copy it into the project to move pads or change sizes.</p></div>
    <div class="form-bar"><button class="theme-control bar-primary sq-6" type="button" onclick={copyShown}><iconify-icon icon="mdi:content-copy"></iconify-icon>Copy into the project</button><div class="bar-fill"></div></div>
  {:else}
    <div class="form-bar"><span class="bar-label sq-2">Look</span><div class="bar-slot sq-4"><Dropdown items={FAMILIES.map(value => ({value, label: value}))} value={fp.family} ariaLabel="3D look" onchange={value => setFootprint({family: value})} /></div><div class="bar-fill"></div></div>
    <div class="form-bar"><span class="bar-label sq-2">Note</span><label class="bar-field"><input aria-label="Description" value={fp.desc ?? ""} onchange={e => setFootprint({desc: e.currentTarget.value})} /></label></div>
    {#if selectedPad}
      <div class="card"><h4>Pad {selectedPad.n}</h4></div>
      <div class="form-bar"><span class="bar-label sq-2">Number</span><label class="bar-field value-code"><input aria-label="Pad number" value={selectedPad.n} onchange={e => setPad({n: e.currentTarget.value})} /></label></div>
      <div class="form-bar"><span class="bar-label sq-2">Shape</span><div class="bar-slot sq-4"><Dropdown items={PAD_SHAPES.map(([value, label]) => ({value, label}))} value={selectedPad.shape} ariaLabel="Pad shape" onchange={value => setPad({shape: value})} /></div><div class="bar-fill"></div></div>
      <div class="form-bar"><span class="bar-label sq-2">Mount</span>
        <button class="theme-control sq-2" class:toggled={selectedPad.side !== "through"} type="button" onclick={makeSurface}>Surface</button>
        <button class="theme-control sq-2" class:toggled={selectedPad.side === "through"} type="button" onclick={() => setPad({side: "through", drill: selectedPad.drill ?? Math.min(selectedPad.w, selectedPad.h) / 2})}>Through</button><div class="bar-fill"></div></div>
      {@render field("X mm", selectedPad.x, v => setPad({x: v}), {step: grid})}
      {@render field("Y mm", selectedPad.y, v => setPad({y: v}), {step: grid})}
      {@render field("Width", selectedPad.w, v => setPad({w: v}), {positive: true})}
      {@render field("Height", selectedPad.h, v => setPad({h: v}), {positive: true})}
      {#if selectedPad.side === "through"}{@render field("Drill", selectedPad.drill ?? 0, v => setPad({drill: v}), {positive: true})}{/if}
    {:else if selectedSilk}
      <div class="card"><h4>Silkscreen {selectedSilk.t}</h4></div>
      {#if selectedSilk.t === "line"}
        {@render field("X1 mm", selectedSilk.x1, v => setSilk({x1: v}), {step: grid})}{@render field("Y1 mm", selectedSilk.y1, v => setSilk({y1: v}), {step: grid})}
        {@render field("X2 mm", selectedSilk.x2, v => setSilk({x2: v}), {step: grid})}{@render field("Y2 mm", selectedSilk.y2, v => setSilk({y2: v}), {step: grid})}
      {:else if selectedSilk.t === "circle"}
        {@render field("X mm", selectedSilk.cx, v => setSilk({cx: v}), {step: grid})}{@render field("Y mm", selectedSilk.cy, v => setSilk({cy: v}), {step: grid})}{@render field("Radius", selectedSilk.r, v => setSilk({r: v}), {positive: true})}
      {:else}
        <div class="form-bar"><span class="bar-label sq-2">Text</span><label class="bar-field"><input aria-label="Silkscreen text" value={selectedSilk.s} onchange={e => setSilk({s: e.currentTarget.value})} /></label></div>
        {@render field("X mm", selectedSilk.x, v => setSilk({x: v}), {step: grid})}{@render field("Y mm", selectedSilk.y, v => setSilk({y: v}), {step: grid})}{@render field("Height", selectedSilk.size, v => setSilk({size: v}), {positive: true})}
      {/if}
    {:else}
      <div class="card"><h4>Edit</h4><p>Click a pad to edit it. Use the pad tool (P) to add more, and the line tool (L) for silkscreen.</p></div>
    {/if}
  {/if}
  <div class="card"><h4>Pads</h4>
    <ul class="list">{#each fp.pads as pad, i (i)}<li><button class="list-row full" class:active={selected.has(`pad:${i}`)} type="button" onclick={() => { app.selection = [`pad:${i}`]; }}><span class="code">{pad.n}</span><span class="grow">{pad.shape} {pad.w} x {pad.h}{pad.drill ? `, drill ${pad.drill}` : ""}</span></button></li>{/each}</ul></div>
  <div class="card"><h4>Use</h4><p>{users ? `${users} part${users === 1 ? "" : "s"} on the board use${users === 1 ? "s" : ""} this footprint.` : "No part on the board uses this footprint yet. Type its name in a part's footprint field in the schematic."}</p></div>
  {#if editable}<div class="form-bar"><button class="theme-control sq-6" type="button" onclick={deleteShown}><iconify-icon icon="mdi:delete-outline"></iconify-icon>Delete footprint</button><div class="bar-fill"></div></div>{/if}
{/snippet}

<Workspace {tools} {left} {center} {inspector} checks="pcb" leftLabel="Footprints" />

{#if generatorOpen}
  <Modal bind:this={generatorModal} title="Generate a footprint" cancel="Close" onclose={() => { generatorOpen = false; }}>
    {#snippet actions()}<button class="theme-control bar-primary" type="button" use:squares={{min: 3}} onclick={generate}>Create</button>{/snippet}
    <div class="dialog-grid">
      <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Kind</span>
        <button class="theme-control sq-3" class:toggled={generator.kind === "dual"} type="button" onclick={() => { generator.kind = "dual"; }}>Dual row</button>
        <button class="theme-control sq-3" class:toggled={generator.kind === "grid"} type="button" onclick={() => { generator.kind = "grid"; }}>Grid</button><div class="bar-fill"></div></div>
      <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Name</span><label class="bar-field value-code"><input aria-label="Footprint name" bind:value={generator.name} /></label></div>
      {#if generator.kind === "dual"}
        <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Pins</span><label class="bar-field value-code"><input type="number" step="2" aria-label="Pins" bind:value={generator.pins} /></label></div>
        <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Row gap</span><label class="bar-field value-code"><input type="number" step="0.01" aria-label="Distance between the rows, mm" bind:value={generator.rowSpan} /></label></div>
      {:else}
        <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Rows</span><label class="bar-field value-code"><input type="number" step="1" aria-label="Rows" bind:value={generator.rows} /></label></div>
        <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Columns</span><label class="bar-field value-code"><input type="number" step="1" aria-label="Columns" bind:value={generator.cols} /></label></div>
      {/if}
      <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Pitch</span><label class="bar-field value-code"><input type="number" step="0.01" aria-label="Pitch, mm" bind:value={generator.pitch} /></label></div>
      <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Pad width</span><label class="bar-field value-code"><input type="number" step="0.05" aria-label="Pad width (across the row gap), mm" bind:value={generator.padW} /></label></div>
      <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Pad height</span><label class="bar-field value-code"><input type="number" step="0.05" aria-label="Pad height, mm" bind:value={generator.padH} /></label></div>
      <div class="form-bar"><span class="bar-label sq-{GENERATOR_LABEL_SQUARES}">Drill</span><label class="bar-field value-code"><input type="number" step="0.05" aria-label="Drill, mm (0 for surface-mount)" bind:value={generator.drill} /></label></div>
      <p class="muted">Sizes are in millimetres. A drill above zero makes through-hole pads; 0 makes surface-mount pads. Pin 1 is square. The part is added to this project.</p>
    </div>
  </Modal>
{/if}

<style>
  :global(.fp-canvas .fp-courtyard) { fill: none; stroke: var(--muted); stroke-dasharray: var(--board-dash); }
  :global(.fp-canvas .fp-origin) { fill: none; stroke: var(--muted); }
  :global(.fp-canvas .sel-box) { fill: none; stroke: var(--accent); stroke-dasharray: var(--board-dash); }
  :global(.fp-canvas .hover-box) { fill: var(--hover); stroke: var(--accent); opacity: 0.6; }
  :global(.fp-canvas .sel-line) { fill: none; stroke: var(--accent); opacity: 0.45; stroke-linecap: round; }
  :global(.fp-canvas .sel-ring) { fill: none; stroke: var(--accent); opacity: 0.45; }
  :global(.fp-canvas .route-line) { fill: none; stroke-linecap: round; opacity: 0.85; }
  :global(.fp-canvas .cursor-dot) { fill: var(--accent); }
  .list-row.full { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
</style>
