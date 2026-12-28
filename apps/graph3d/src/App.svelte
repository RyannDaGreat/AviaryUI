<!--
  Penguin Graph 3D: the app bar, the expression pane and the 3D view, the undo history, slider animation, files and shortcuts.
-->
<script>
  import {untrack, tick} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import ExpressionList from "./components/ExpressionList.svelte";
  import GraphView from "./components/GraphView.svelte";
  import Shortcuts from "./components/Shortcuts.svelte";
  import {analyzeAll, evaluateParams, compileScalar} from "./lib/math/index.js";
  import {makeDoc, makeRow, nextId, docFromJSON} from "./lib/doc/model.js";
  import {createHistory, commit, undo as undoStep, redo as redoStep} from "./lib/doc/history.js";
  import {DEMOS, DEFAULT_DEMO} from "./lib/doc/demos.js";
  import {sliderText} from "./lib/doc/labels.js";
  import {boundsParams} from "./lib/build.js";
  import {saveBlob, openFile} from "./lib/doc/fileio.js";

  const FAMILIES = ["nocturne", "tide", "graphite", "whiteboard", "sandstone", "loam"].map(value => ({value, label: value}));
  const DOC_TYPE = {description: "Penguin Graph 3D document", accept: {"application/json": [".graph3d.json", ".json"]}};
  const PNG_TYPE = {description: "PNG image", accept: {"image/png": [".png"]}};
  const STL_TYPE = {description: "STL mesh", accept: {"model/stl": [".stl"]}};
  const EXPORTS = [{value: "png", label: "PNG image"}, {value: "png2", label: "PNG image, 2× size"}, {value: "stl", label: "STL mesh (3D print)"}, {value: "json", label: "Document copy"}];
  const ANIMATION_PERIOD_S = 6;  // a slider at speed 1 crosses its whole range in this time: slow enough to watch a shape change
  const PNG_HIGH_SCALE = 2;
  const NOTICE_MS = 6000;  // a status message (Saved, Exported...) stays long enough to read, then the hint comes back
  const SPLIT = 0.34;  // the expression pane's share of the window at start: room for long formulas, most space for the graph
  const params = new URLSearchParams(location.search);
  const startDemo = DEMOS.find(d => d.id === (params.get("demo") ?? DEFAULT_DEMO)) ?? DEMOS[0];

  let history = $state(createHistory(startDemo.doc));
  const doc = $derived(history.present);
  let live = $state({});  // row id -> slider value while it plays (written to the row's text when it stops)
  let openSettings = $state(params.has("settings") ? startDemo.doc.rows[0].id : null);
  let family = $state(params.get("family") ?? localStorage.getItem("g3d-family") ?? "nocturne");
  let mode = $state(params.get("theme") ?? localStorage.getItem("g3d-mode") ?? "dark");
  let fileHandle = null;
  let notice = $state("");
  let graph = $state(), shortcuts;
  let demoPick = $state(undefined), exportPick = $state(undefined);

  $effect(() => {
    Object.assign(document.documentElement.dataset, {family, theme: mode});
    localStorage.setItem("g3d-family", family);
    localStorage.setItem("g3d-mode", mode);
  });

  const textKey = $derived(doc.rows.map(row => row.text).join("\u0000"));
  const descs = $derived.by(() => analyzeAll(textKey === "" && !doc.rows.length ? [] : textKey.split("\u0000")));
  const sliderValues = $derived(Object.fromEntries(doc.rows.flatMap((row, i) => descs[i]?.kind === "param" ? [[descs[i].name, live[row.id] ?? descs[i].value]] : [])));
  const P = $derived({...boundsParams(doc.bounds), ...evaluateParams(descs, {...sliderValues, ...boundsParams(doc.bounds)})});
  const sliderRanges = $derived(Object.fromEntries(doc.rows.map((row, i) => [row.id, descs[i]?.kind === "param" ? sliderRange(row.slider, P) : null])));
  const anyPlaying = $derived(doc.rows.some((row, i) => row.slider.playing && descs[i]?.kind === "param"));
  const canUndo = $derived(history.past.length > 0), canRedo = $derived(history.future.length > 0);

  /**
   * Near-pure function (compiles expressions). A slider's numeric min, max and step from its expression strings.
   * Bounds that do not evaluate fall back to −10 and 10, so a half-typed bound never breaks the slider.
   */
  function sliderRange(slider, P) {
    const value = (text, fallback) => { const c = compileScalar(String(text), [], descs); const v = c.error ? NaN : c.fn(P); return Number.isFinite(v) ? v : fallback; };
    return {min: value(slider.min, -10), max: value(slider.max, 10), step: value(slider.step, 0)};
  }

  /** Command. Applies `change` to a copy of the document and records it in the undo history under `tag`. */
  function edit(change, tag = null) {
    const next = structuredClone($state.snapshot(history.present));
    change(next);
    history = commit(history, next, tag, performance.now());
  }
  /** Command. Changes the document without an undo step (play state, camera). */
  function silent(change) {
    const next = structuredClone($state.snapshot(history.present));
    change(next);
    history = {...history, present: next};
  }
  /** Command. Replaces the whole document (demo, file, new) as one undo step and stops every animation. */
  function load(next) {
    live = {};
    openSettings = null;
    history = commit(history, next, null, performance.now());
    graph?.setCameraState(next.camera);
  }
  const rowOf = (d, id) => d.rows.find(row => row.id === id);

  /** Command. Focuses the input of a row as soon as the DOM has it (after the next update, so fast typing lands in the new row). */
  function focusRow(id) { tick().then(() => document.querySelector(`[data-row="${id}"] .row-input`)?.focus()); }

  const actions = {
    text: (id, text) => edit(d => { rowOf(d, id).text = text; }, `text:${id}`),
    toggle: id => edit(d => { const row = rowOf(d, id); row.hidden = !row.hidden; }),
    remove: id => { stopRow(id); edit(d => { d.rows = d.rows.filter(row => row.id !== id); }); },
    removeEmpty: id => {
      const index = doc.rows.findIndex(row => row.id === id);
      actions.remove(id);
      const before = doc.rows[Math.max(0, index - 1)];
      if (before) focusRow(before.id);
    },
    add: (text, after = null) => {
      const id = nextId(doc);
      edit(d => {
        const at = after === null ? d.rows.length : d.rows.findIndex(row => row.id === after) + 1;
        d.rows.splice(at, 0, makeRow(text, d.rows.length, id));
      });
      focusRow(id);
    },
    settings: (id, patch, rowPatch = {}) => edit(d => { const row = rowOf(d, id); Object.assign(row.settings, patch); Object.assign(row, rowPatch); }, `settings:${id}:${Object.keys(patch).join()}`),
    slider: (id, patch) => edit(d => { Object.assign(rowOf(d, id).slider, patch); }, `slider:${id}:${Object.keys(patch).join()}`),
    value: (id, value) => {
      const row = rowOf(doc, id), desc = descs[doc.rows.indexOf(row)];
      if (row.slider.playing) { live = {...live, [id]: value}; return; }
      edit(d => { rowOf(d, id).text = `${desc.name} = ${sliderText(value, sliderRanges[id].step)}`; }, `value:${id}`);
    },
    play: id => (rowOf(doc, id).slider.playing ? stopRow(id) : silent(d => { rowOf(d, id).slider.playing = true; })),
    playAll: () => {
      if (anyPlaying) doc.rows.forEach(row => row.slider.playing && stopRow(row.id));
      else silent(d => d.rows.forEach((row, i) => { if (descs[i]?.kind === "param") row.slider.playing = true; }));
    },
    addSlider: (name, after) => {
      const id = nextId(doc);
      edit(d => { d.rows.splice(d.rows.findIndex(row => row.id === after) + 1, 0, makeRow(`${name} = 1`, d.rows.length, id)); });
    },
    clear: async () => {
      if (await ask("Clear all expressions?", "Every row is removed. Undo brings them back.", [{value: "cancel", label: "Cancel"}, {value: "clear", label: "Clear"}]) === "clear") load(makeDoc({rows: [""], bounds: $state.snapshot(doc.bounds), view: $state.snapshot(doc.view)}));
    },
    focus: () => {},
    openSettings: id => { openSettings = openSettings === id ? null : id; },
  };

  /** Command. Stops a playing slider and writes its last value into its row's text (one undo step). */
  function stopRow(id) {
    const row = rowOf(doc, id);
    if (!row?.slider.playing) return;
    const index = doc.rows.indexOf(row), desc = descs[index], value = live[id];
    silent(d => { rowOf(d, id).slider.playing = false; });
    if (value !== undefined && desc?.kind === "param") edit(d => { rowOf(d, id).text = `${desc.name} = ${sliderText(value, sliderRanges[id].step)}`; });
    const {[id]: _, ...rest} = live;
    live = rest;
  }

  /**
   * Pure function. A playing slider's next value and direction after `dt` seconds.
   *
   * @example advance(0, 1, {min: 0, max: 6, step: 0}, {speed: 1, mode: "loop"}, 1) // {value: 1, direction: 1, done: false}
   * @example advance(5.5, 1, {min: 0, max: 6, step: 0}, {speed: 1, mode: "bounce"}, 1) // {value: 5.5, direction: -1, done: false}
   */
  function advance(value, direction, range, slider, dt) {
    const span = range.max - range.min;
    if (!(span > 0)) return {value, direction, done: true};
    let next = value + direction * slider.speed * span * dt / ANIMATION_PERIOD_S;
    if (next > range.max || next < range.min) {
      if (slider.mode === "loop") next = range.min + (((next - range.min) % span) + span) % span;
      else if (slider.mode === "bounce") { direction = -direction; next = next > range.max ? 2 * range.max - next : 2 * range.min - next; }
      else return {value: range.max, direction, done: true};
    }
    return {value: next, direction, done: false};
  }

  const directions = {};  // row id -> +1 or −1 for bouncing sliders
  $effect(() => {  // the animation loop runs while any slider plays
    if (!anyPlaying) return;
    let last = performance.now(), frame;
    const tick = now => {
      const dt = Math.min((now - last) / 1000, 0.1);  // a background tab resumes without a jump: at most a tenth of a second per frame
      last = now;
      const next = {...untrack(() => live)};
      for (const [i, row] of untrack(() => doc.rows).entries()) {
        const desc = untrack(() => descs[i]);
        if (!row.slider.playing || desc?.kind !== "param") continue;
        const step = advance(next[row.id] ?? desc.value, directions[row.id] ?? 1, untrack(() => sliderRanges[row.id]), row.slider, dt);
        next[row.id] = step.value; directions[row.id] = step.direction;
        if (step.done) { live = next; stopRow(row.id); return; }
      }
      live = next;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  });

  const undo = () => { live = {}; history = undoStep(history); };
  const redo = () => { live = {}; history = redoStep(history); };

  /** Command. Shows a short message in the status bar for NOTICE_MS, then the usual hint returns. */
  let noticeTimer;
  function say(text) { notice = text; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { notice = ""; }, NOTICE_MS); }

  /** Command. Saves the document (Save writes back to the opened file when the browser allows it). */
  async function save(asNew = false) {
    const data = {...$state.snapshot(doc), camera: graph.getCameraState()};
    const blob = new Blob([JSON.stringify(data, null, 1)], {type: "application/json"});
    const handle = await saveBlob(blob, `${slug(doc.title)}.graph3d.json`, DOC_TYPE, asNew ? null : fileHandle);
    if (handle !== undefined) { fileHandle = handle; say(`Saved ${handle?.name ?? `${slug(doc.title)}.graph3d.json`}`); }
  }
  /** Command. Opens a document from the user's computer. */
  async function open() {
    const picked = await openFile(DOC_TYPE);
    if (!picked) return;
    try { load(docFromJSON(JSON.parse(await picked.file.text()))); }
    catch (error) { await ask("Cannot open this file", `Cannot open ${picked.file.name}: ${error instanceof SyntaxError ? "it is not a JSON file" : error.message}.`, [{value: "ok", label: "OK"}]); return; }  // shown to the user, not swallowed (the modal shows no title, so the text says what failed)
    fileHandle = picked.handle;
    say(`Opened ${picked.file.name}`);
  }
  /** Command. Runs one Export menu entry. */
  async function exportAs(kind) {
    const name = slug(doc.title);
    if (kind === "png" || kind === "png2") await saveBlob(await graph.exportPNG(kind === "png2" ? PNG_HIGH_SCALE : 1), `${name}.png`, PNG_TYPE);
    else if (kind === "stl") {
      const blob = await graph.exportSTL();
      if (!blob) { say("Nothing to export: STL needs a surface or curve"); return; }
      await saveBlob(blob, `${name}.stl`, STL_TYPE);
    } else if (kind === "json") await save(true);
    say(`Exported ${kind === "json" ? "document" : kind.startsWith("png") ? "PNG" : "STL"}`);
  }
  /**
   * Pure function. A file-name-safe version of a title.
   *
   * @example slug("Wave interference") // "wave-interference"
   * @example slug("  ") // "graph"
   */
  function slug(title) { return title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "graph"; }

  /** Command. Starts a new empty document. */
  function newDoc() { fileHandle = null; load(makeDoc({rows: [""]})); focusRow(history.present.rows[0].id); }

  const viewToggle = key => edit(d => { d.view[key] = !d.view[key]; });

  /** Command. App shortcuts; plain letter keys only act when no text field has focus. */
  function keydown(event) {
    const typing = event.target.closest?.("input, textarea, [contenteditable]") && event.target.type !== "range";
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    if (document.querySelector("dialog[open]")) return;
    if (mod && key === "z" && !event.shiftKey && !typing) { event.preventDefault(); undo(); return; }
    if (mod && ((key === "z" && event.shiftKey) || key === "y") && !typing) { event.preventDefault(); redo(); return; }
    if (mod && key === "z" && typing) { event.preventDefault(); event.shiftKey ? redo() : undo(); return; }  // the app's history includes the text, so the browser's own field undo would fight it
    if (mod && key === "s") { event.preventDefault(); save(event.shiftKey); return; }
    if (mod && key === "o") { event.preventDefault(); open(); return; }
    if (mod && key === "e") { event.preventDefault(); exportAs(event.shiftKey ? "stl" : "png"); return; }
    if (mod || event.altKey || typing) return;
    const viewKeys = {a: "axes", g: "grid", b: "box", l: "labels", c: "clip", t: "trace", r: "autoRotate"};
    const presets = {1: "iso", 2: "top", 3: "front", 4: "side"};
    if (viewKeys[key]) viewToggle(viewKeys[key]);
    else if (presets[key]) graph.setCamera(presets[key]);
    else if (key === "f") graph.setCamera("iso");
    else if (key === "n") actions.add("");
    else if (key === " ") actions.playAll();
    else if (key === "?" || key === "/") shortcuts.open();
    else return;
    event.preventDefault();
  }
</script>

<svelte:window onkeydown={keydown} />

<main class="g3d">
  <div class="theme-toolbar" aria-label="App bar">
    <a class="joined-control icon-button sq-1" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label brand sq-5">Penguin Graph 3D</span>
    <div class="bar-slot sq-6"><Dropdown items={DEMOS.map(d => ({value: d.id, label: d.name}))} bind:value={demoPick} placeholder="Demos" ariaLabel="Demos"
      onchange={id => { load(structuredClone(DEMOS.find(d => d.id === id).doc)); fileHandle = null; demoPick = undefined; }} /></div>
    <button class="theme-control icon-button" type="button" aria-label="New" onclick={newDoc}><iconify-icon icon="mdi:file-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Open (Ctrl+O)" onclick={open}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Save (Ctrl+S)" onclick={() => save()}><iconify-icon icon="mdi:content-save-outline"></iconify-icon></button>
    <div class="bar-slot sq-5"><Dropdown items={EXPORTS} bind:value={exportPick} placeholder="Export" ariaLabel="Export" onchange={kind => { exportAs(kind); exportPick = undefined; }} /></div>
    <button class="theme-control icon-button" type="button" aria-label="Undo (Ctrl+Z)" disabled={!canUndo} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <label class="bar-field title-field"><input type="text" aria-label="Document title" value={doc.title} spellcheck="false" oninput={event => edit(d => { d.title = event.currentTarget.value; }, "title")} /></label>
    <div class="bar-slot sq-4"><Dropdown items={FAMILIES} value={family} ariaLabel="Colour family" onchange={value => family = value} /></div>
    <button class="theme-control icon-button" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => mode = mode === "dark" ? "light" : "dark"}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Shortcuts (?)" onclick={() => shortcuts.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
  </div>
  <div class="panes">
    <SplitPane orientation="horizontal" splits={[SPLIT]}>
      {#snippet children(pane)}
        {#if pane === 0}
          <ExpressionList rows={doc.rows} {descs} {live} {sliderRanges} {openSettings} {anyPlaying} {actions} />
        {:else}
          <GraphView bind:this={graph} {doc} {descs} {P} {notice} onview={(key, value) => edit(d => { d.view[key] = value; })} onbounds={bounds => edit(d => { d.bounds = bounds; }, "bounds")} />
        {/if}
      {/snippet}
    </SplitPane>
  </div>
</main>
<Shortcuts bind:this={shortcuts} />
<Ask />

<style>
  .g3d { position: absolute; inset: var(--zero); min-width: var(--app-min-width); display: flex; flex-direction: column; background: var(--background); }  /* below the minimum the page scrolls sideways, so no bar control is ever cut off */
  .panes { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }  /* shares the app bar's bottom line */
  .brand { color: var(--text); font-family: var(--font-label); justify-content: flex-start; }
  .title-field { flex: 1; }
  .title-field input { text-align: center; color: var(--muted); }
</style>
