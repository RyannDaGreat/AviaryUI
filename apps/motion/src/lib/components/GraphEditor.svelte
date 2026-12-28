<!--
  GraphEditor — the keyframe curves of app.selectedParam (every component of a vector, one colour each), mounted by the
  timeline in place of the tracks. Time runs across the clip (wheel zooms about the pointer, Shift+wheel or a middle drag
  pans, Fit shows the whole clip); values are fitted to the curves. Keys: click selects (Shift adds), drag moves in time
  (frame-snapped) and value, Delete removes, double-click on empty space adds one on the curve. The selected keys show
  their segment's bezier handles: dragging one makes a custom ease. The bar holds the parameter picker, the preset eases
  for the selected keys, delete and fit. Escape during a drag puts it back. Click or drag the ruler to move the playhead.
-->
<script>
  import {onMount} from "svelte";
  import SearchableDropdown from "../../aviary/svelte/SearchableDropdown.svelte";
  import {app, commit, preview, cancelPreview, selectedClip} from "../store.svelte.js";
  import {registerGroup} from "../commands.svelte.js";
  import {seek} from "../player.svelte.js";
  import {isAnimated, valueAt, setKey} from "../model/anim.js";
  import {snapToFrame} from "../model/project.js";
  import {readParam, writeParam, easeGlyphPath, formatNumber, decimalsFor, plainCopy} from "./inspector/params.js";
  import {animatableRows} from "./inspector/rows.js";
  import {niceStep, ticks, fitRange, zoomView, bezierOf, componentOf, moveKeys, sampleParam} from "./inspector/graph.js";
  import {crisp} from "./scopes/scopeDraw.js";

  const PRESETS = [
    {ease: "linear", name: "Linear"}, {ease: "easeIn", name: "Ease in"}, {ease: "easeOut", name: "Ease out"}, {ease: "easeInOut", name: "Ease in-out"},
    {ease: "hold", name: "Hold"}, {ease: "backOut", name: "Overshoot"}, {ease: "bounce", name: "Bounce"},
  ];
  const VIEW_MARGIN = 0.05;  // share of the clip shown beyond each end when fitted, so end keys are not on the edge
  const VALUE_PAD = 0.12;  // share of the value span left above and below the curves
  const WHEEL_ZOOM = 0.0015;  // zoom factor per wheel delta unit: one notch (100) is about 16%
  const TICK_PX = 64;  // CSS px between time grid lines at least: room for a label
  const VALUE_TICK_PX = 28;  // CSS px between value grid lines at least: one label row plus air
  const KEY_PX = 5;  // CSS px half-diagonal of a key diamond
  const HANDLE_PX = 3.5;  // CSS px radius of a bezier handle
  const HIT_PX = 7;  // CSS px around a key or handle that grabs it
  const DRAG_PX = 3;  // CSS px of travel before a press on a key becomes a move (a click only selects)
  const COLOURS = ["--graph-c0", "--graph-c1", "--graph-c2", "--graph-c3"];

  let root = $state(), box = $state(), canvas = $state(), probe = $state();
  let size = $state({width: 0, height: 0});
  let view = $state(null);  // {t0, t1} local seconds across the plot; null = fit the clip
  let selected = $state([]);  // indices of selected keys
  let focus = $state(0);  // the component whose handles show (the last one pressed)
  let frozen = null;  // value range held while dragging, so the plot does not rescale under the pointer
  let drag = null;

  const sel = $derived(app.selectedParam);
  const clip = $derived(sel ? app.project.clips[sel.clipId] ?? null : null);
  const rowList = $derived(clip ? animatableRows(app.project, clip) : selectedClip() ? animatableRows(app.project, selectedClip()) : []);
  const row = $derived(clip ? rowList.find(entry => entry.path === sel.path) ?? null : null);
  const param = $derived(row ? readParam(app.project, clip.id, sel.path) : undefined);
  const keys = $derived(isAnimated(param) ? param.keys : []);
  const sample = $derived(param === undefined ? 0 : valueAt(param, 0));
  const count = $derived(Array.isArray(sample) ? sample.length : 1);
  const desc = $derived(row?.desc ?? {});
  const show = $derived(count === 1 ? desc.toDisplay ?? (v => v) : v => v);  // vectors edit in stored units
  const unshow = $derived(count === 1 ? desc.fromDisplay ?? (v => v) : v => v);
  const decimals = $derived(desc.decimals ?? decimalsFor(desc.step ?? 0.01));
  const fitted = $derived(clip ? {t0: -clip.duration * VIEW_MARGIN, t1: clip.duration * (1 + VIEW_MARGIN)} : {t0: 0, t1: 1});
  const span = $derived(view ?? fitted);
  const pickItems = $derived(rowList.map(entry => ({value: entry.path, label: `${entry.group} · ${entry.label}`})));
  const pickClip = $derived(clip ?? selectedClip());
  $effect(() => {  // (main agent) a newly selected clip shows its first keyframed parameter at once, instead of an empty graph
    const chosen = selectedClip();
    if (!chosen || app.selectedParam?.clipId === chosen.id) return;
    const first = animatableRows(app.project, chosen).find(entry => isAnimated(readParam(app.project, chosen.id, entry.path)));
    if (first) app.selectedParam = {clipId: chosen.id, path: first.path};
  });

  $effect(() => { void sel?.clipId; void sel?.path; selected = []; view = null; focus = 0; });

  /** Query. Layout of the plot in CSS px: gutter for value labels on the left, ruler on top. */
  function layout() {
    const gutter = probe?.offsetWidth ?? 0, ruler = probe?.offsetHeight ?? 0;
    return {left: gutter, top: ruler, width: Math.max(1, size.width - gutter), height: Math.max(1, size.height - ruler)};
  }

  /** Query. The value range on screen (frozen while dragging). */
  function valueRange() {
    if (frozen) return frozen;
    const values = [];
    for (let c = 0; c < count; c++) values.push(...sampleParam(param, c, span.t0, span.t1, Math.max(2, Math.round(size.width / 4))).map(show));
    for (const key of keys) for (let c = 0; c < count; c++) values.push(show(componentOf(key.v, c)));
    for (const handle of handles()) values.push(handle.v);  // a handle off the plot could not be grabbed
    return fitRange(values, VALUE_PAD);
  }

  /** Query. Screen mappings for the current view. */
  function mapping() {
    const plot = layout(), range = valueRange();
    const X = t => plot.left + (t - span.t0) / (span.t1 - span.t0) * plot.width;
    const Y = v => plot.top + (range.high - v) / (range.high - range.low) * plot.height;
    const T = x => span.t0 + (x - plot.left) / plot.width * (span.t1 - span.t0);
    const V = y => range.high - (y - plot.top) / plot.height * (range.high - range.low);
    return {plot, range, X, Y, T, V};
  }

  /** Query. Pointer position in canvas CSS px. */
  function local(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  /** Query. Bezier handles of the selected keys: [{index, end: "out"|"in", t, v (display), bezier}] for the focus component. */
  function handles() {
    const out = [];
    for (const index of selected) {
      const a = keys[index], b = keys[index + 1];
      const bezier = a && b ? bezierOf(a.ease) : null;
      if (!bezier) continue;
      const va = componentOf(a.v, focus), vb = componentOf(b.v, focus), dt = b.t - a.t;
      out.push({index, end: "out", t: a.t + bezier[0] * dt, v: show(va + bezier[1] * (vb - va)), from: [a.t, show(va)], bezier});
      out.push({index, end: "in", t: a.t + bezier[2] * dt, v: show(va + bezier[3] * (vb - va)), from: [b.t, show(vb)], bezier});
    }
    return out;
  }

  /** Query. What lies under a canvas point: a handle, a key (index, component), the ruler, or the plot. */
  function hit(x, y) {
    const {plot, X, Y} = mapping();
    if (y < plot.top) return {kind: "ruler"};
    for (const handle of handles()) if (Math.hypot(X(handle.t) - x, Y(handle.v) - y) <= HIT_PX) return {kind: "handle", handle};
    let best = null, bestDistance = HIT_PX;
    keys.forEach((key, index) => {
      for (let c = 0; c < count; c++) {
        const distance = Math.hypot(X(key.t) - x, Y(show(componentOf(key.v, c))) - y);
        if (distance <= bestDistance) { best = {kind: "key", index, component: c}; bestDistance = distance; }
      }
    });
    return best ?? {kind: "plot"};
  }

  /** Command. Writes new keys for the parameter, transiently or as one undo step. */
  function writeKeys(next, label) {
    const write = project => writeParam(project, clip.id, sel.path, {keys: next});
    if (label) commit(label, write); else preview(write);
  }

  /** Command. Press on the canvas. */
  function down(event) {
    if (!row) return;
    canvas.focus({preventScroll: true});
    const [x, y] = local(event);
    canvas.setPointerCapture(event.pointerId);
    if (event.button === 1 || (event.button === 0 && event.altKey)) {
      event.preventDefault();
      drag = {kind: "pan", x, view: {...span}};
      return;
    }
    if (event.button !== 0) return;
    const target = hit(x, y);
    const {T, V} = mapping();
    if (target.kind === "ruler") { drag = {kind: "seek"}; seek(clip.start + T(x)); return; }
    if (target.kind === "handle") {
      frozen = mapping().range;
      drag = {kind: "handle", handle: target.handle, base: plainCopy(keys), moved: false};
      return;
    }
    if (target.kind === "key") {
      focus = target.component;
      const already = selected.includes(target.index);
      if (event.shiftKey) { selected = already ? selected.filter(index => index !== target.index) : [...selected, target.index]; if (already) { drag = null; return; } }
      else if (!already) selected = [target.index];
      frozen = mapping().range;
      drag = {kind: "keys", x, y, t: T(x), v: V(y), base: plainCopy(keys), indices: [...selected], component: target.component, moved: false};
      return;
    }
    drag = {kind: "box", x, y, x1: x, y1: y, additive: event.shiftKey, before: event.shiftKey ? [...selected] : []};
    if (!event.shiftKey) selected = [];
  }

  /** Command. Pointer move: pan, scrub the playhead, move keys or a handle, or grow the selection box. */
  function move(event) {
    if (!drag) return;
    const [x, y] = local(event);
    const {T, V, X} = mapping();
    if (drag.kind === "pan") {
      const plot = layout(), shift = (x - drag.x) / plot.width * (drag.view.t1 - drag.view.t0);
      view = {t0: drag.view.t0 - shift, t1: drag.view.t1 - shift};
    } else if (drag.kind === "seek") seek(clip.start + T(x));
    else if (drag.kind === "keys") {
      if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < DRAG_PX) return;
      drag.moved = true;
      const fps = app.project.fps;
      const dt = snapToFrame(T(x) - drag.t, fps);
      const dv = V(y) - drag.v;
      const moved = moveKeys(drag.base, drag.indices, dt, value => count === 1 ? unshow(show(value) + dv) : value + dv, drag.component);
      selected = moved.indices;
      drag.result = moved.keys;
      writeKeys(moved.keys);
    } else if (drag.kind === "handle") {
      drag.moved = true;
      const {handle, base} = drag;
      const a = base[handle.index], b = base[handle.index + 1];
      const va = componentOf(a.v, focus), vb = componentOf(b.v, focus);
      // A timing curve's x must stay in 0..1, or time would run backwards inside the segment (no longer a function of time).
      const u = Math.min(1, Math.max(0, (T(x) - a.t) / (b.t - a.t)));
      const raw = unshow(V(y));
      const bezier = [...handle.bezier];
      const yIndex = handle.end === "out" ? 1 : 3;
      bezier[yIndex - 1] = u;
      if (Math.abs(vb - va) > 1e-12) bezier[yIndex] = (raw - va) / (vb - va);  // a flat segment has no value scale: keep its y
      const next = base.map((key, i) => i === handle.index ? {...key, ease: bezier.map(n => Number(n.toFixed(4)))} : key);
      drag.result = next;
      writeKeys(next);
    } else if (drag.kind === "box") {
      drag.x1 = x;
      drag.y1 = y;
      const [x0, x1] = [Math.min(drag.x, x), Math.max(drag.x, x)], [y0, y1] = [Math.min(drag.y, y), Math.max(drag.y, y)];
      const {Y} = mapping();
      const inside = keys.flatMap((key, index) => [...Array(count).keys()].some(c => {
        const kx = X(key.t), ky = Y(show(componentOf(key.v, c)));
        return kx >= x0 && kx <= x1 && ky >= y0 && ky <= y1;
      }) ? [index] : []);
      selected = [...new Set([...drag.before, ...inside])];
      draw();
    }
  }

  /** Command. Release: one commit for a key or handle drag. */
  function up() {
    if (!drag) return;
    const finished = drag;
    drag = null;
    frozen = null;
    if (finished.moved && finished.result) writeKeys(finished.result, finished.kind === "handle" ? "Edit ease" : "Move keys");
    draw();
  }

  /** Command. Keys while the graph has focus: Delete removes the selected keys, Escape cancels a drag. */
  function keydown(event) {
    if (event.key === "Escape" && drag) {
      event.preventDefault();
      event.stopPropagation();
      const wasEdit = drag.moved && (drag.kind === "keys" || drag.kind === "handle");
      drag = null;
      frozen = null;
      if (wasEdit) cancelPreview();
      return;
    }
    if ((event.key === "Delete" || event.key === "Backspace") && selected.length) {
      event.preventDefault();
      event.stopPropagation();  // the app's Delete removes clips
      deleteSelected();
    }
  }

  /** Command. Removes the selected keys (the last one leaves its value as a static parameter). */
  function deleteSelected() {
    const remaining = keys.filter((_, index) => !selected.includes(index));
    const fallback = keys[selected[0]]?.v;
    commit(selected.length > 1 ? "Delete keys" : "Delete key", project => writeParam(project, clip.id, sel.path, remaining.length ? {keys: remaining} : fallback));
    selected = [];
  }

  /** Command. Sets the ease of the selected keys (the segment after each). */
  function applyEase(ease) {
    const chosen = new Set(selected);
    commit("Change ease", project => writeParam(project, clip.id, sel.path, {keys: keys.map((key, index) => chosen.has(index) ? {...key, ease} : key)}));
  }

  /** Command. Double-click on empty space adds a key on the curve there (frame-snapped). */
  function doubleClick(event) {
    if (!row) return;
    const [x, y] = local(event);
    if (hit(x, y).kind !== "plot") return;
    const t = snapToFrame(mapping().T(x), app.project.fps);
    commit("Add keyframe", project => writeParam(project, clip.id, sel.path, setKey(param, t, plainCopy(valueAt(param, t)))));
  }

  /** Command. Wheel: zoom time about the pointer; Shift or a sideways wheel pans. */
  function wheel(event) {
    if (!row) return;
    event.preventDefault();
    const [x] = local(event);
    const {T, plot} = mapping();
    const sideways = event.shiftKey ? event.deltaY : event.deltaX;
    if (Math.abs(sideways) > Math.abs(event.shiftKey ? 0 : event.deltaY)) {
      const shift = sideways / plot.width * (span.t1 - span.t0);
      view = {t0: span.t0 + shift, t1: span.t1 + shift};
    } else view = zoomView(span, T(x), Math.exp(event.deltaY * WHEEL_ZOOM));
  }

  /** Command. Paints grid, ruler, curves, keys, handles, playhead and the selection box. */
  function draw() {
    if (!canvas || !size.width) return;
    const ratio = devicePixelRatio, ctx = canvas.getContext("2d");
    canvas.width = Math.round(size.width * ratio);
    canvas.height = Math.round(size.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    if (!row) return;
    const style = getComputedStyle(root), token = name => style.getPropertyValue(name).trim();
    const {plot, range, X, Y} = mapping();
    const px = 1 / ratio, line = v => crisp(v * ratio, 1) / ratio;  // one device pixel, on pixel centres
    ctx.lineWidth = px;
    ctx.font = `${token("--graph-font-size")} ${token("--font-code")}`;
    ctx.textBaseline = "middle";

    ctx.fillStyle = token("--graph-outside");
    ctx.fillRect(plot.left, plot.top, plot.width, plot.height);
    ctx.fillStyle = token("--graph-inside");
    const x0 = Math.max(plot.left, X(0)), x1 = Math.min(plot.left + plot.width, X(clip.duration));
    if (x1 > x0) ctx.fillRect(x0, plot.top, x1 - x0, plot.height);

    const timeStep = Math.max(1 / app.project.fps, niceStep(TICK_PX / plot.width * (span.t1 - span.t0)));
    const valueStep = niceStep(VALUE_TICK_PX / plot.height * (range.high - range.low));
    ctx.strokeStyle = token("--graph-grid");
    ctx.beginPath();
    for (const t of ticks(span.t0, span.t1, timeStep)) { ctx.moveTo(line(X(t)), plot.top); ctx.lineTo(line(X(t)), plot.top + plot.height); }
    for (const v of ticks(range.low, range.high, valueStep)) { ctx.moveTo(plot.left, line(Y(v))); ctx.lineTo(plot.left + plot.width, line(Y(v))); }
    ctx.stroke();
    ctx.strokeStyle = token("--graph-zero");
    ctx.beginPath();
    if (range.low < 0 && range.high > 0) { ctx.moveTo(plot.left, line(Y(0))); ctx.lineTo(plot.left + plot.width, line(Y(0))); }
    ctx.stroke();

    ctx.fillStyle = token("--graph-ruler-fill");
    ctx.fillRect(0, 0, size.width, plot.top);
    ctx.fillRect(0, plot.top, plot.left, plot.height);
    ctx.strokeStyle = token("--graph-line");
    ctx.beginPath();
    ctx.moveTo(0, line(plot.top)); ctx.lineTo(size.width, line(plot.top));
    ctx.moveTo(line(plot.left), 0); ctx.lineTo(line(plot.left), size.height);
    ctx.stroke();
    ctx.fillStyle = token("--graph-label");
    ctx.textAlign = "left";
    const timeDecimals = decimalsFor(timeStep);
    for (const t of ticks(span.t0, span.t1, timeStep)) if (X(t) + 2 < size.width) ctx.fillText(`${formatNumber(t, timeDecimals)}s`, X(t) + 3, plot.top / 2);
    ctx.textAlign = "right";
    const valueDecimals = decimalsFor(valueStep);
    for (const v of ticks(range.low, range.high, valueStep)) if (Y(v) > plot.top + 4) ctx.fillText(formatNumber(v, valueDecimals), plot.left - 4, Y(v));

    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.left, plot.top, plot.width, plot.height);
    ctx.clip();
    const samples = Math.max(2, Math.round(plot.width));
    for (let c = 0; c < count; c++) {
      ctx.strokeStyle = token(count === 1 ? "--graph-single" : COLOURS[c % COLOURS.length]);
      ctx.lineWidth = c === focus || count === 1 ? 2 * px : px;
      const values = sampleParam(param, c, span.t0, span.t1, samples);
      ctx.beginPath();
      values.forEach((v, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, plot.left + i / samples * plot.width, Y(show(v))));
      ctx.stroke();
    }
    ctx.lineWidth = px;

    for (const handle of handles()) {
      ctx.strokeStyle = token("--graph-handle");
      ctx.beginPath(); ctx.moveTo(X(handle.from[0]), Y(handle.from[1])); ctx.lineTo(X(handle.t), Y(handle.v)); ctx.stroke();
      ctx.fillStyle = token("--graph-inside");
      ctx.beginPath(); ctx.arc(X(handle.t), Y(handle.v), HANDLE_PX, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    }

    const chosen = new Set(selected);
    keys.forEach((key, index) => {
      for (let c = 0; c < count; c++) {
        const kx = Math.round(X(key.t)), ky = Math.round(Y(show(componentOf(key.v, c))));
        const r = chosen.has(index) ? KEY_PX + 1 : KEY_PX;
        ctx.beginPath(); ctx.moveTo(kx, ky - r); ctx.lineTo(kx + r, ky); ctx.lineTo(kx, ky + r); ctx.lineTo(kx - r, ky); ctx.closePath();
        ctx.fillStyle = chosen.has(index) ? token("--keyframe") : token("--graph-key");
        ctx.fill();
        ctx.strokeStyle = chosen.has(index) ? token("--graph-key-edge-selected") : token("--graph-key-edge");
        ctx.stroke();
      }
    });

    const playhead = X(app.time - clip.start);
    ctx.strokeStyle = token("--playhead");
    ctx.beginPath(); ctx.moveTo(line(playhead), plot.top); ctx.lineTo(line(playhead), plot.top + plot.height); ctx.stroke();
    if (drag?.kind === "box") {
      ctx.fillStyle = token("--graph-box");
      ctx.strokeStyle = token("--accent");
      const bx = Math.min(drag.x, drag.x1), by = Math.min(drag.y, drag.y1);
      ctx.fillRect(bx, by, Math.abs(drag.x1 - drag.x), Math.abs(drag.y1 - drag.y));
      ctx.strokeRect(line(bx), line(by), Math.round(Math.abs(drag.x1 - drag.x)), Math.round(Math.abs(drag.y1 - drag.y)));
    }
    ctx.restore();
    ctx.fillStyle = token("--playhead");
    ctx.beginPath(); ctx.moveTo(playhead - KEY_PX, 0); ctx.lineTo(playhead + KEY_PX, 0); ctx.lineTo(playhead, plot.top - 1); ctx.closePath(); ctx.fill();
  }

  $effect(() => {
    void [param, selected, span.t0, span.t1, size.width, size.height, app.time, focus, row];
    draw();
  });

  onMount(() => registerGroup("Graph", [
    ...PRESETS.map(preset => ({id: `graph-ease-${preset.ease}`, label: `Ease of selected keys: ${preset.name}`, icon: "mdi:chart-bell-curve-cumulative", enabled: () => selected.length > 0, run: () => applyEase(preset.ease)})),
    {id: "graph-delete-keys", label: "Delete selected keys", icon: "mdi:delete-outline", enabled: () => selected.length > 0, run: deleteSelected},
    {id: "graph-fit", label: "Fit clip", icon: "mdi:fit-to-screen-outline", enabled: () => Boolean(row), run: () => { view = null; }},
    {id: "graph-delete-key-hint", label: "Delete selected keys", keys: ["Delete"], native: true, enabled: () => selected.length > 0, hint: "Delete keys"},  // the graph's own key handler does it; named in the bar
  ]));

  onMount(() => {
    const resize = new ResizeObserver(([entry]) => { size = {width: entry.contentRect.width, height: entry.contentRect.height}; });
    resize.observe(box);
    const theme = new MutationObserver(() => draw());
    theme.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    return () => { resize.disconnect(); theme.disconnect(); };
  });
</script>

<section class="pane graph" aria-label="Keyframe graph" bind:this={root}>
  <div class="theme-toolbar" aria-label="Graph bar">
    <div class="bar-slot picker">
      <SearchableDropdown label="Parameter" items={pickItems} value={row ? sel.path : ""} placeholder={pickClip ? "Pick a parameter" : "No clip selected"} searchPlaceholder="Find a parameter"
        onchange={path => { if (pickClip) app.selectedParam = {clipId: pickClip.id, path}; }} />
    </div>
    {#each PRESETS as preset}
      <button class="icon-button theme-control" type="button" aria-label={preset.name} title={preset.name} disabled={!selected.length} onclick={() => applyEase(preset.ease)}>
        <svg class="glyph" viewBox="0 0 1 1" aria-hidden="true"><path d={easeGlyphPath(preset.ease)} /></svg>
      </button>
    {/each}
    <button class="icon-button theme-control" type="button" aria-label="Delete keys" title="Delete keys (Del)" disabled={!selected.length} onclick={deleteSelected}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
    <div class="bar-fill"></div>
    <span class="bar-readout joined-control sq-3" title="Selected keys">{selected.length ? `${selected.length} of ${keys.length}` : `${keys.length} keys`}</span>
    <button class="icon-button theme-control" type="button" aria-label="Fit" title="Fit clip" disabled={!row} onclick={() => view = null}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
  </div>
  <div class="plot" bind:this={box}>
    <canvas bind:this={canvas} tabindex="-1" aria-label="Keyframe curves"
      onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} ondblclick={doubleClick} onwheel={wheel} onkeydown={keydown}></canvas>
    {#if !row}
      <p class="hint">{pickClip ? "Pick a parameter above, or click a row label in the inspector." : "Select a clip, then pick one of its parameters."}</p>
    {:else if !keys.length}
      <p class="hint">No keys yet: double-click the line, or use a diamond in the inspector.</p>
    {/if}
    <span class="probe" bind:this={probe} aria-hidden="true"></span>
  </div>
</section>

<style>
  .graph {
    --graph-gutter: calc(var(--toolbar-height) * 3 / 2);  /* room for a value label such as "-120.5" */
    --graph-ruler: calc(var(--toolbar-height) / 2);  /* the time labels' row: half a square */
    --graph-font-size: var(--font-size-small);
    --graph-inside: var(--canvas);  /* the clip's span */
    --graph-outside: var(--background);  /* before and after the clip */
    --graph-ruler-fill: var(--panel);
    --graph-grid: var(--line);
    --graph-zero: var(--strong-line);
    --graph-line: var(--line);
    --graph-label: var(--muted);
    --graph-single: var(--accent);
    --graph-c0: #ff5a50; --graph-c1: #4ee07c; --graph-c2: #4a8cff; --graph-c3: #f0c75e;  /* components: R G B (and a fourth) in the scopes' colours */
    --graph-key: color-mix(in srgb, var(--keyframe) 45%, var(--canvas));  /* an unselected key: the key colour, dimmed */
    --graph-key-edge: var(--keyframe);
    --graph-key-edge-selected: var(--text);
    --graph-handle: var(--muted);
    --graph-box: color-mix(in srgb, var(--accent) 15%, transparent);
    inset: calc(-1 * var(--line-width)) var(--zero) var(--zero);  /* the bar shares the timeline bar's bottom line */
  }
  :global(:root[data-theme="light"]) .graph { --graph-c0: #d8322c; --graph-c1: #1f9447; --graph-c2: #2459d6; --graph-c3: #a8791a;
    --graph-grid: color-mix(in srgb, var(--strong-line) 45%, var(--canvas)); }  /* --line nearly matches --canvas in light modes */
  .picker { width: calc(8 * var(--toolbar-step) + var(--line-width)); flex: none; }  /* eight squares: "Colour grade · Gamma master" */
  .glyph { width: var(--icon-size); height: var(--icon-size); overflow: visible; }
  .glyph path { fill: none; stroke: currentColor; stroke-width: var(--line-width); vector-effect: non-scaling-stroke; }
  .plot { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); outline: none; touch-action: none; cursor: default; }
  .hint { position: absolute; inset: var(--graph-ruler) var(--zero) var(--zero) var(--graph-gutter); margin: var(--zero); display: grid; place-items: center; color: var(--muted); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; pointer-events: none; text-align: center; }
  .probe { position: absolute; visibility: hidden; pointer-events: none; width: var(--graph-gutter); height: var(--graph-ruler); }
</style>
