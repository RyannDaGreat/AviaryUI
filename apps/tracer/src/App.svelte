<!--
  Penguin Tracer: a real-time path-tracing studio. App bar (hub, files, demos, undo, render, theme), then three panes:
  the scene list, the path-traced viewport and the inspector (object, material, camera, world, render).
  URL parameters (for links and checks): ?demo=<id>, ?tab=<inspector tab>, ?theme=light|dark, ?family=<family>,
  ?select=<object id>, ?dialog=render|shortcuts|demos, ?paused=1 (no tracing after the first compile: keeps checks responsive).
-->
<script>
  import {onMount} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Modal from "./aviary/svelte/Modal.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import {squares} from "./aviary/bar/squares.js";
  import Outliner from "./components/Outliner.svelte";
  import Viewport from "./components/Viewport.svelte";
  import ObjectPanel from "./components/ObjectPanel.svelte";
  import MaterialPanel from "./components/MaterialPanel.svelte";
  import CameraPanel from "./components/CameraPanel.svelte";
  import WorldPanel from "./components/WorldPanel.svelte";
  import RenderPanel from "./components/RenderPanel.svelte";
  import RenderDialog from "./components/RenderDialog.svelte";
  import DemoDialog from "./components/DemoDialog.svelte";
  import {app, commit, replaceDoc, step, reportError, selectedObject} from "./lib/state.svelte.js";
  import {emptyDoc, normalizeDoc, object as makeObject, material as makeMaterial, uid} from "./lib/scene/doc.js";
  import {GENERATORS, validateObject} from "./lib/scene/geometry.js";
  import {addAsset, serializeAssets, loadAssets, fitAsset} from "./lib/scene/assets.js";
  import {saveFile, openFile} from "./lib/io/files.js";
  import {DEMOS} from "./demos/index.js";

  const FAMILIES = ["graphite", "nocturne", "whiteboard", "tide", "sandstone", "loam"].map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
  const TABS = [
    {value: "object", label: "Object", icon: "mdi:cube-outline", key: "1"},
    {value: "material", label: "Material", icon: "mdi:palette-outline", key: "2"},
    {value: "camera", label: "Camera", icon: "mdi:camera-outline", key: "3"},
    {value: "world", label: "World", icon: "mdi:earth", key: "4"},
    {value: "render", label: "Render", icon: "mdi:tune-variant", key: "5"},
  ];
  const SCENE_TYPE = {description: "Penguin Tracer scene", accept: {"application/json": [".tracer.json", ".json"]}};
  const MESH_TYPE = {description: "3D mesh", accept: {"model/gltf-binary": [".glb"], "model/obj": [".obj"]}};
  const SHORTCUTS = [
    ["W / E / R", "Move, rotate, scale gizmo"], ["Click", "Select"], ["Drag / right-drag / wheel", "Orbit, pan, zoom"], ["F", "Frame selection"],
    ["P", "Pick focus, then click"], ["D", "Denoise on or off"], ["Space", "Pause or resume"], ["Del", "Delete selection"], ["Ctrl+D", "Duplicate"],
    ["Ctrl+Z / Ctrl+Shift+Z", "Undo, redo"], ["Ctrl+N / O / S", "New, open, save"], ["Ctrl+Shift+S", "Save as"], ["Ctrl+I", "Import mesh"],
    ["F12 / Ctrl+Enter", "Render image"], ["1 to 5", "Inspector tabs"], ["Esc", "Deselect"], ["Drop a file", "Open a scene or import a mesh"], ["?", "This list"],
  ];

  const IMPORT_SIZE_M = 1.2;  // imported meshes come in any unit; they are scaled to this size on the floor (scale is editable after)
  const round4 = value => Math.round(value * 1e4) / 1e4;
  const params = new URLSearchParams(location.search);
  let mode = $state(params.get("theme") ?? localStorage.getItem("tracer-theme") ?? "dark");
  let family = $state(params.get("family") ?? localStorage.getItem("tracer-family") ?? "graphite");
  let engine = $state();
  let renderDialog = $state();
  let demoDialog = $state();
  let shortcuts = $state();
  let errorModal = $state();

  $effect(() => { Object.assign(document.documentElement.dataset, {theme: mode, family}); localStorage.setItem("tracer-theme", mode); localStorage.setItem("tracer-family", family); });
  $effect(() => { if (app.error) errorModal?.open(); });
  $effect(() => { document.title = `${app.doc.name}${app.dirty ? " •" : ""} · Penguin Tracer`; });

  onMount(() => {
    const demo = DEMOS.find(entry => entry.id === params.get("demo")) ?? DEMOS[0];
    loadDemo(demo.id, true);
    if (params.get("tab")) app.tab = params.get("tab");
    if (params.get("select")) app.selected = params.get("select");
    if (params.get("paused")) app.paused = true;
    const dialog = {render: renderDialog, shortcuts, demos: demoDialog}[params.get("dialog")];
    if (dialog) setTimeout(() => dialog.open(), 0);
  });

  /** Query (async; asks the user). Whether unsaved changes may be dropped. */
  async function mayDiscard() {
    if (!app.dirty) return true;
    return await ask("Unsaved changes", "This scene has unsaved changes. Discard them?", [{value: "cancel", label: "Keep"}, {value: "discard", label: "Discard"}]) === "discard";
  }

  /** Command (async). Loads a demo scene. */
  async function loadDemo(id, force = false) {
    if (!force && !(await mayDiscard())) return;
    const demo = DEMOS.find(entry => entry.id === id);
    replaceDoc(demo.build(), {demo: id});
  }

  /** Command (async). Starts an empty scene. */
  async function newScene() {
    if (await mayDiscard()) replaceDoc(emptyDoc());
  }

  /** Command (async). Saves the scene as JSON, with imported meshes embedded. */
  async function saveScene(saveAs = false) {
    try {
      const doc = $state.snapshot(app.doc);
      const text = JSON.stringify({...doc, assets: serializeAssets(doc)});
      const name = app.fileName ?? `${doc.name || "scene"}.tracer.json`;
      const handle = await saveFile(new Blob([text], {type: "application/json"}), {...SCENE_TYPE, suggestedName: name, handle: saveAs ? null : app.fileHandle});
      if (handle === undefined) return;  // the picker was closed: nothing was saved, so the scene stays unsaved
      if (handle) { app.fileHandle = handle; app.fileName = handle.name; }
      app.dirty = false;
    } catch (error) { reportError(error); }
  }

  /** Command (async). Opens a scene file: the given one (dropped), else one the user picks. */
  async function openScene(dropped = null) {
    if (!(await mayDiscard())) return;
    try {
      const picked = dropped ? {file: dropped, handle: null} : await openFile(SCENE_TYPE);
      if (!picked) return;
      const parsed = JSON.parse(await picked.file.text());
      await loadAssets(parsed.assets);
      const doc = normalizeDoc(parsed);
      doc.objects.forEach(validateObject);  // a damaged or hand-edited file is refused with a message, before it can reach the renderer
      replaceDoc(doc, {fileName: picked.file.name, fileHandle: picked.handle});
    } catch (error) { reportError(new Error(`Could not open the scene: ${error.message}`)); }
  }

  /** Command (async). Files dropped on the window: a scene (.json) opens, meshes (.obj, .glb) are imported. */
  async function drop(event) {
    event.preventDefault();
    for (const file of event.dataTransfer.files) {
      const extension = file.name.split(".").pop().toLowerCase();
      if (extension === "json") await openScene(file);
      else if (["obj", "glb", "gltf"].includes(extension)) await importMesh(file);
      else reportError(new Error(`${file.name}: drop a scene (.json) or a mesh (.obj, .glb).`));
    }
  }

  /** Command (async). Imports an OBJ or GLB mesh (the given file, else one the user picks): one object per material in the file, placed on the floor at the origin. */
  async function importMesh(dropped = null) {
    try {
      const picked = dropped ? {file: dropped} : await openFile(MESH_TYPE);
      if (!picked) return;
      const format = picked.file.name.split(".").pop().toLowerCase();
      const id = uid("asset");
      const parts = await addAsset(id, picked.file.name, format, new Uint8Array(await picked.file.arrayBuffer()));
      const base = picked.file.name.replace(/\.[^.]+$/, "");
      const fit = fitAsset(id, IMPORT_SIZE_M);
      const added = parts.map((part, index) => {
        const mat = makeMaterial({...part.material, id: uid("mat"), name: parts.length > 1 ? `${base} ${part.material.name}` : base});
        app.doc.materials.push(mat);
        const object = makeObject({id: uid("obj"), name: parts.length > 1 ? `${base} ${part.name}` : base, type: "mesh", params: {asset: id, part: index}, material: mat.id,
          position: fit.position.map(round4), scale: [fit.scale, fit.scale, fit.scale].map(value => Number(value.toPrecision(4)))});
        app.doc.objects.push(object);
        return object.id;
      });
      app.selected = added[0];
      commit();
    } catch (error) { reportError(new Error(`Could not import the mesh: ${error.message}`)); }
  }

  /** Command. Adds a primitive, light or generated shape in front of the camera target. */
  function addObject(value) {
    const [kind, name] = value.split(":");
    const target = app.doc.camera.target;
    let object;
    if (kind === "light") object = makeObject({id: uid("obj"), name: name === "disk" ? "Disk light" : "Area light", type: "light", params: {shape: name, width: 1, height: 1, color: "#ffffff", intensity: 10}, position: [target[0], target[1] + 2, target[2]]});
    else {
      let materialId = app.doc.materials.find(entry => entry.id === "mat_default")?.id;
      if (!materialId) { const fresh = makeMaterial({id: uid("mat"), name: "Clay", color: "#d8d0c4", roughness: 0.45}); app.doc.materials.push(fresh); materialId = fresh.id; }
      object = kind === "generator"
        ? makeObject({id: uid("obj"), name: GENERATORS[name].label, type: "generator", params: {name}, position: [...target], material: materialId})
        : makeObject({id: uid("obj"), type: kind, position: [...target], rotation: kind === "plane" || kind === "disk" ? [-90, 0, 0] : [0, 0, 0], material: materialId});
    }
    app.doc.objects.push(object);
    app.selected = object.id;
    app.tab = "object";
    commit();
  }

  /** Command. Duplicates the selected object, offset a little so the copy is visible. */
  function duplicate() {
    const source = selectedObject();
    if (!source) return;
    const copy = {...$state.snapshot(source), id: uid("obj"), name: `${source.name} copy`};
    copy.position = [copy.position[0] + 0.2, copy.position[1], copy.position[2] + 0.2];
    app.doc.objects.push(copy);
    app.selected = copy.id;
    commit();
  }

  /** Command. Deletes the selected object. */
  function remove() {
    if (!app.selected) return;
    app.doc.objects = app.doc.objects.filter(entry => entry.id !== app.selected);
    app.selected = null;
    commit();
  }

  /** Command. Keyboard shortcuts (not while typing in a field). */
  function keydown(event) {
    if (event.defaultPrevented) return;  // a menu or field already used this key (Escape closing a menu must not also deselect)
    const typing = event.target.closest?.("input, textarea, [contenteditable]");
    const ctrl = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    if (ctrl && key === "z") { event.preventDefault(); step(event.shiftKey ? 1 : -1); return; }
    if (ctrl && key === "y") { event.preventDefault(); step(1); return; }
    if (ctrl && key === "s") { event.preventDefault(); saveScene(event.shiftKey); return; }
    if (ctrl && key === "o") { event.preventDefault(); openScene(); return; }
    if (ctrl && key === "n") { event.preventDefault(); newScene(); return; }
    if (ctrl && key === "i") { event.preventDefault(); importMesh(); return; }
    if ((ctrl && key === "enter") || event.key === "F12") { event.preventDefault(); renderDialog.open(); return; }
    if (typing || ctrl || event.altKey || document.querySelector("dialog[open]")) {
      if (ctrl && key === "d" && !typing) { event.preventDefault(); duplicate(); }
      return;
    }
    const tab = TABS.find(entry => entry.key === event.key);
    if (tab) { app.tab = tab.value; return; }
    const actions = {
      w: () => app.gizmo = "translate", e: () => app.gizmo = "rotate", r: () => app.gizmo = "scale",
      f: () => app.selected && engine?.frameObject(app.selected), p: () => app.focusMode = !app.focusMode, d: () => app.denoise = !app.denoise,
      " ": () => app.paused = !app.paused, delete: remove, backspace: remove, escape: () => { app.selected = null; app.focusMode = false; },
      "?": () => shortcuts.open(),
    };
    if (actions[key]) { event.preventDefault(); actions[key](); }
  }
</script>

<svelte:window onkeydown={keydown} ondragover={event => event.preventDefault()} ondrop={drop} />

<main class="app">
  <header class="theme-toolbar" aria-label="App bar">
    <a class="joined-control icon-button hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control brand" use:squares={{min: 4}}>Penguin Tracer</span>
    <button class="theme-control icon-button" type="button" aria-label="New scene" title="New (Ctrl+N)" onclick={newScene}><iconify-icon icon="mdi:file-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Open scene" title="Open (Ctrl+O)" onclick={() => openScene()}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Save scene" title="Save (Ctrl+S)" onclick={() => saveScene(false)}><iconify-icon icon="mdi:content-save-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Save scene as" title="Save as (Ctrl+Shift+S)" onclick={() => saveScene(true)}><iconify-icon icon="mdi:content-save-edit-outline"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Import mesh" title="Import OBJ or GLB (Ctrl+I)" onclick={() => importMesh()}><iconify-icon icon="mdi:import"></iconify-icon></button>
    <button class="theme-control sq-3 demos" type="button" title="Demo scenes" onclick={() => demoDialog.open()}><iconify-icon icon="mdi:view-grid-outline"></iconify-icon>Demos</button>
    <button class="theme-control icon-button" type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!app.canUndo} onclick={() => step(-1)}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!app.canRedo} onclick={() => step(1)}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <span class="bar-text scene-name"><span>{app.doc.name}{app.dirty ? " •" : ""}</span></span>
    <div class="bar-fill"></div>
    <button class="theme-control icon-button" type="button" aria-label="Shortcuts" title="Shortcuts (?)" onclick={() => shortcuts.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
    <button class="theme-control bar-primary sq-3" type="button" title="Render image (F12)" onclick={() => renderDialog.open()}><iconify-icon icon="mdi:camera-iris"></iconify-icon>Render</button>
    <div class="bar-slot sq-4"><Dropdown items={FAMILIES} value={family} ariaLabel="Colour family" onchange={value => family = value} /></div>
    <button class="theme-control icon-button" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => mode = mode === "dark" ? "light" : "dark"}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  </header>
  <div class="workspace">
    <SplitPane orientation="horizontal" splits={[0.16, 0.76]}>
      {#snippet children(pane)}
        {#if pane === 0}
          <Outliner onduplicate={duplicate} ondelete={remove} />
        {:else if pane === 1}
          <Viewport bind:engine onadd={addObject} />
        {:else}
          <section class="inspector" aria-label="Inspector">
            <div class="theme-toolbar" aria-label="Inspector tabs">
              {#each TABS as tab (tab.value)}
                <button class="theme-control icon-button" class:active={app.tab === tab.value} type="button" aria-label={tab.label} aria-pressed={app.tab === tab.value} title="{tab.label} ({tab.key})" onclick={() => app.tab = tab.value}><iconify-icon icon={tab.icon}></iconify-icon></button>
              {/each}
              <span class="bar-label tab-name"><span>{TABS.find(tab => tab.value === app.tab)?.label}</span></span>
            </div>
            <div class="inspector-body">
              {#if app.tab === "object"}<ObjectPanel />
              {:else if app.tab === "material"}<MaterialPanel />
              {:else if app.tab === "camera"}<CameraPanel />
              {:else if app.tab === "world"}<WorldPanel />
              {:else}<RenderPanel onrender={() => renderDialog.open()} />{/if}
            </div>
          </section>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
</main>

<RenderDialog bind:this={renderDialog} {engine} />
<DemoDialog bind:this={demoDialog} demos={DEMOS} current={app.demo} onpick={id => loadDemo(id)} />
<Modal bind:this={shortcuts} title="Keyboard shortcuts" class="fit" cancel="Close">
  <table class="keys">
    <tbody>{#each SHORTCUTS as [keys, action] (keys)}<tr><td><kbd>{keys}</kbd></td><td>{action}</td></tr>{/each}</tbody>
  </table>
</Modal>
<!-- The close event can arrive after the dialog already shows a newer error: clear the message only when the dialog is really closed. -->
<Modal bind:this={errorModal} title="Error" class="fit" cancel="Close" onclose={event => { if (!event.currentTarget.open) app.error = null; }}>
  <p class="error">{app.error}</p>
</Modal>
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .workspace { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }  /* shares the app bar's bottom line */
  .hub { display: grid; place-items: center; color: var(--text); text-decoration: none; background: var(--panel); }
  .hub:hover { background: var(--hover); }
  .hub iconify-icon { transform: scale(var(--button-icon-scale)); }
  .brand { color: var(--text); font-family: var(--font-label); }
  .demos { justify-content: center; }
  .scene-name { color: var(--text); }
  .scene-name > span, .tab-name > span { min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }  /* a long scene name, or a narrow inspector, ends in an ellipsis instead of a cut letter */
  .tab-name { min-width: var(--zero); }
  .inspector { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); }
  .inspector-body { flex: 1; min-height: var(--zero); overflow-y: auto; overflow-x: hidden; margin-top: calc(-1 * var(--line-width)); scrollbar-width: thin; }  /* the first row shares the tab bar's line */
  .keys { border-collapse: collapse; font-size: var(--font-size-small); }
  .keys td { height: var(--row-height); padding: var(--zero) var(--space-medium) var(--zero) var(--zero); border-bottom: var(--line-width) solid var(--line); }
  kbd { font-family: var(--font-code); color: var(--accent); }
  .error { margin: var(--zero); color: var(--color-error); max-width: var(--modal-width); }
</style>
