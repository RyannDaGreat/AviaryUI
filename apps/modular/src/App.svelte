<!--
  Penguin Modular: top bar (hub, menus, undo, transport, recording, theme), module browser | rack, status bar.
  URL parameters (for links and the audit): ?theme=light|dark, ?family=<family>, ?demo=<id>, ?dialog=help, ?browser=0,
  ?zoom=<z> (open at that zoom, patch at the top left, instead of fitting it).
-->
<script>
  import {onMount, untrack} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Modal from "./aviary/svelte/Modal.svelte";
  import {ask} from "./aviary/javascript/ask.svelte.js";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import Rack from "./components/Rack.svelte";
  import ModuleBrowser from "./components/ModuleBrowser.svelte";
  import {Host} from "./engine/host.js";
  import {MODULES} from "./engine/registry.js";
  import {DEMOS} from "./demos/index.js";
  import {unit, measureUnit} from "./lib/unit.svelte.js";
  import {saveBlob, openFile, isCancel} from "./lib/files.js";
  import {patch, attachHost, loadPatch, toFile, undo, redo, canUndo, canRedo, addModule, isModified, removeModule, removeCable, duplicateModule} from "./lib/patch.svelte.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
  const PREFS_KEY = "penguin-modular-prefs";
  const PATCH_TYPES = [{description: "Penguin Modular patch", accept: {"application/json": [".json"]}}];
  const WAV_TYPES = [{description: "WAV audio", accept: {"audio/wav": [".wav"]}}];
  const NARROW_SQUARES = 32;  // below this window width (in squares) the app bar does not fit one row: the transport moves to a second bar
  const BROWSER_SPLIT = 0.18;  // module browser's share of the window at start: room for titles and one-line descriptions
  const KEY_NOTES = {a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ";": 16};  // computer keyboard as a piano, from the keyboard base
  const BASE_NOTE = 48;  // C3: the computer keyboard's and the KEYS display's lowest note at octave 0
  const STATUS_SECONDS = 4;  // a status message stays this long

  const params = new URLSearchParams(location.search);

  /** Query. Saved preferences (theme, family); empty when storage is unavailable. */
  function readPrefs() {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}"); }
    catch (error) { console.warn("Penguin Modular: preferences not readable, using defaults:", error); return {}; }
  }
  const prefs = readPrefs();

  let mode = $state(params.get("theme") ?? prefs.mode ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  let family = $state(params.get("family") ?? prefs.family ?? "nocturne");
  let windowWidth = $state(innerWidth);
  const narrow = $derived(windowWidth < NARROW_SQUARES * unit.step);
  let showBrowser = $state(params.get("browser") !== "0" && innerWidth >= NARROW_SQUARES * unit.step);
  let cablesFaded = $state(false);
  let running = $state(false);
  let recording = $state(false);
  let recordSeconds = $state(0);
  let load = $state(-1);
  let sampleRate = $state(null);
  let engine = $state(null);  // "worklet" or "fallback" once audio has started
  const WORKLET_AVAILABLE = window.isSecureContext && "audioWorklet" in AudioContext.prototype;  // plain http on a LAN address hides it
  let frames = $state.raw({});
  let status = $state("");
  let keyOctave = $state(0);
  let midiName = $state("");
  let fileHandle = null;
  let rack = $state(), help = $state(), searchEl = $state();
  let statusTimer = 0;
  const heldKeys = new Map();  // computer key -> note, so key-up releases the note it started

  const theme = $derived(`${family}-${mode}`);
  const keyBase = $derived(BASE_NOTE + 12 * keyOctave);
  const keysModules = $derived(patch.modules.filter(m => m.type === "keys").map(m => m.id));

  const host = new Host({
    onui: msg => {
      frames = msg.frames; load = msg.load;
      for (const event of msg.events) if (event.kind === "restart") say(`${MODULES[patch.modules.find(m => m.id === event.id)?.type]?.name ?? "A module"} restarted after an unstable output`);
      if (recording) recordSeconds = host.recordedSeconds;
    },
    onerror: message => say(`Audio engine: ${message}`),
    onstate: on => { running = on; },
  });

  $effect(() => {
    Object.assign(document.documentElement.dataset, {theme: mode, family});
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({mode, family})); }
    catch (error) { console.warn("Penguin Modular: preferences not saved:", error); }
    untrack(() => requestAnimationFrame(measureUnit));
  });

  // While audio is off, panels show a silent preview render of the patch (their curves, rings and text), refreshed on edits.
  let previewQueued = false;
  $effect(() => {
    if (running) return;
    JSON.stringify(patch.modules); JSON.stringify(patch.cables);  // track every parameter and connection
    if (previewQueued) return;
    previewQueued = true;
    requestAnimationFrame(() => { previewQueued = false; if (!running) frames = host.preview(); });
  });

  /** Command. Show a status message for a few seconds (`sticky`: until the next message). */
  function say(text, sticky = false) {
    status = text;
    clearTimeout(statusTimer);
    if (!sticky) statusTimer = setTimeout(() => status = "", STATUS_SECONDS * 1000);
  }

  /** Command. Show an error to the user and keep it in the console. */
  function fail(what, error) { console.error(what, error); say(`${what}: ${error.message ?? error}`); }

  // ---- transport
  /** Command. Start (or resume) audio; reports a failure in the status bar. */
  async function play() {
    const first = !host.mode;
    try {
      await host.start();
      running = host.running; sampleRate = host.sampleRate; engine = host.mode;
      if (!running) say(`Audio is ${host.context.state}: the browser did not let it start. Press Play again.`, true);
      else if (first && host.mode === "fallback") say(`Main-thread audio engine (${host.fallbackReason}). Open over https for the low-latency engine.`, true);
      else if (status.startsWith("Press Play")) say("Playing");
    } catch (error) { fail("Audio could not start", error); }
  }
  /** Command. Suspend audio. */
  async function stop() { await host.stop(); running = false; }
  /** Command. Play or stop. */
  const toggleRun = () => running ? stop() : play();

  /** Command. Start recording the output, or stop and save the WAV to the computer. */
  async function toggleRecord() {
    if (!recording) {
      if (!running) await play();
      host.startRecording(); recording = true; recordSeconds = 0;
      say("Recording the output");
      return;
    }
    recording = false;
    const {wav, seconds} = await host.stopRecording();
    try {
      await saveBlob(new Blob([wav], {type: "audio/wav"}), `${slug(patch.name)}-recording.wav`, WAV_TYPES);
      say(`Saved ${seconds.toFixed(1)} s of audio`);
    } catch (error) { if (isCancel(error)) say("Recording discarded"); else fail("Recording not saved", error); }
  }

  /** Pure function. File-name-safe version of a patch name. @example slug("Ambient drone!") // "ambient-drone" */
  function slug(name) { return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "patch"; }

  // ---- files and demos
  /** Command. Save the patch file (to the same file again unless `as`). */
  async function savePatch(as = false) {
    try {
      const blob = new Blob([JSON.stringify(toFile(), null, 1)], {type: "application/json"});
      fileHandle = await saveBlob(blob, `${slug(patch.name)}.json`, PATCH_TYPES, as ? null : fileHandle);
      say(`Saved “${patch.name}”`);
    } catch (error) { if (!isCancel(error)) fail("Patch not saved", error); }
  }

  /** Command. Open a patch file from the computer (one undo step). */
  async function openPatch() {
    try {
      const picked = await openFile(PATCH_TYPES, ".json,application/json");
      if (!picked) return;
      if (!await confirmReplace(`“${picked.file.name}”`)) return;
      const file = JSON.parse(await picked.file.text());
      loadPatch({name: picked.file.name.replace(/\.json$/i, ""), ...file});
      fileHandle = picked.handle;
      requestAnimationFrame(() => rack.fit());
      say(`Opened “${patch.name}”`);
    } catch (error) { if (!isCancel(error)) fail("Patch not opened", error); }
  }

  /**
   * Command. Asks before a load replaces a patch that has unsaved edits. Resolves true when it is fine to go on.
   *
   * @param {string} what - What is about to load, e.g. "the demo “Techno sequence”"
   */
  async function confirmReplace(what) {
    if (!isModified()) return true;
    const choice = await ask("Replace this patch?", `Loading ${what} replaces the patch on the rack, including your changes. Ctrl+Z brings it back, and Save patch keeps it as a file.`, [{value: "cancel", label: "Keep my patch"}, {value: "replace", label: "Replace it"}]);
    return choice === "replace";
  }

  /** Command. Replace the patch with an empty rack holding one output (one undo step). */
  async function newPatch() {
    if (!await confirmReplace("a new empty patch")) return;
    loadPatch({name: "Untitled", modules: [{id: "m1", type: "output", x: 1, y: 0, params: {}}], cables: []});
    fileHandle = null;
    requestAnimationFrame(() => rack.fit());
    say("New patch (Ctrl+Z brings the old one back)");
  }

  /** Command. Load a built-in demo (one undo step) and start audio. */
  async function openDemo(id, start = true) {
    const demo = DEMOS.find(d => d.id === id);
    if (!await confirmReplace(`the demo “${demo.name}”`)) return;
    loadPatch(demo.file);
    fileHandle = null;
    requestAnimationFrame(() => rack.fit());
    if (start) await play();
    say(`Demo: ${demo.name}`);
  }

  const FILE_ITEMS = [
    {value: "new", label: "New patch", keys: ""},
    {value: "open", label: "Open patch…", keys: "Ctrl+O"},
    {value: "save", label: "Save patch", keys: "Ctrl+S"},
    {value: "saveas", label: "Save patch as…", keys: "Ctrl+Shift+S"},
    {value: "record", label: "Record to WAV", keys: "R"},
  ];
  /** Command. Run a File-menu item. */
  function fileAction(value) {
    ({new: newPatch, open: openPatch, save: () => savePatch(), saveas: () => savePatch(true), record: toggleRecord})[value]();
  }

  // ---- editing
  /** Command. Add a module near the middle of the view and scroll to it. */
  function add(type) {
    const at = rack.viewCenterCell(), id = addModule(type, at.x, at.y);
    requestAnimationFrame(() => rack.reveal(id));
    say(`Added ${MODULES[type].title}`);
  }

  /** Command. Remove the selected cable or module. */
  function removeSelected() {
    if (patch.selectedCable) { removeCable(patch.selectedCable); say("Cable removed"); }
    else if (patch.selected) { const m = patch.modules.find(mod => mod.id === patch.selected); removeModule(patch.selected); say(`Removed ${MODULES[m.type].title}`); }
  }

  // ---- notes from the keyboard display, the computer keyboard and MIDI
  /** Command. Send a note on/off to KEYS modules; a note while audio is stopped starts it (a key press is a user gesture). */
  function noteTo(ids, note, on, velocity = 0.8) {
    const send = () => { for (const id of ids) host.message(id, {type: "note", note, velocity, on}); };
    if (on && !running) play().then(send);
    else send();
  }

  /** Command. Ask for MIDI access (needs a user action and a secure context) and route note messages to KEYS modules. */
  async function connectMidi() {
    if (!navigator.requestMIDIAccess) { say(window.isSecureContext ? "This browser has no MIDI support" : "MIDI needs https or localhost"); return; }
    try {
      const access = await navigator.requestMIDIAccess();
      const listen = () => {
        const inputs = [...access.inputs.values()];
        for (const input of inputs) input.onmidimessage = event => {
          const [statusByte, note, velocity] = event.data, kind = statusByte & 0xf0;
          if (kind === 0x90 && velocity > 0) noteTo(keysModules, note, true, velocity / 127);
          else if (kind === 0x80 || kind === 0x90) noteTo(keysModules, note, false);
        };
        midiName = inputs.length ? inputs.map(i => i.name).join(", ") : "";
        say(inputs.length ? `MIDI: ${midiName}` : "MIDI on, but no device is connected");
      };
      access.onstatechange = listen;
      listen();
    } catch (error) { fail("MIDI not available", error); }
  }

  /** Query. Whether a key event belongs to a text field (shortcuts and piano keys then stay out of the way). */
  const typing = event => event.target.closest?.("input, textarea, [contenteditable]");

  /** Command. Keyboard shortcuts and the computer-keyboard piano. */
  function keydown(event) {
    const ctrl = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    if (ctrl) {
      const actions = {z: () => event.shiftKey ? redo() : undo(), y: redo, s: () => savePatch(event.shiftKey), o: openPatch, d: () => patch.selected && duplicateModule(patch.selected), f: () => searchEl?.focus()};
      if (actions[key] && !(typing(event) && "zy".includes(key))) { event.preventDefault(); actions[key](); }
      return;
    }
    if (typing(event) || event.altKey) return;
    if (event.target.closest?.("dialog")) return;
    if (key in KEY_NOTES && keysModules.length) {
      event.preventDefault();
      if (!event.repeat && !heldKeys.has(key)) { const note = keyBase + KEY_NOTES[key]; heldKeys.set(key, note); noteTo(keysModules, note, true); }
      return;
    }
    const isButton = event.target.closest?.("button, [role=slider]");
    const actions = {
      " ": () => !isButton && toggleRun(), r: toggleRecord, z: () => keyOctave--, x: () => keyOctave++, b: () => showBrowser = !showBrowser, c: () => cablesFaded = !cablesFaded,
      delete: removeSelected, backspace: removeSelected, home: () => rack.fit(), "=": () => rack.zoomBy(1), "+": () => rack.zoomBy(1), "-": () => rack.zoomBy(-1), "1": () => rack.actualSize(),
      "/": () => searchEl?.focus(), "?": () => help.open(), f1: () => help.open(), escape: () => { patch.selected = null; patch.selectedCable = null; },
    };
    if (actions[key] && !(key === " " && isButton)) { event.preventDefault(); actions[key](); }
  }

  /** Command. Release the note a key started. */
  function keyup(event) {
    const key = event.key.toLowerCase();
    if (heldKeys.has(key)) { noteTo(keysModules, heldKeys.get(key), false); heldKeys.delete(key); }
  }

  /** Command. Release every held computer-keyboard note (the window lost focus). */
  function releaseAll() { for (const note of heldKeys.values()) noteTo(keysModules, note, false); heldKeys.clear(); }

  onMount(() => {
    measureUnit();
    const demo = DEMOS.find(d => d.id === params.get("demo")) ?? DEMOS[0];
    loadPatch(demo.file, true);
    attachHost(host);
    requestAnimationFrame(() => rack.fit(undefined, Number(params.get("zoom")) || null));
    if (params.get("dialog") === "help") help.open();
    say(WORKLET_AVAILABLE ? "Press Play (Space) to hear the patch" : "Press Play (Space) to hear the patch. Plain http: audio runs on the main-thread engine; https gives the low-latency one.", !WORKLET_AVAILABLE);
  });

  /** Pure function. Seconds as m:ss. @example fmtTime(75.4) // "1:15" */
  const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
</script>

{#snippet transport()}
    <button class="icon-button theme-control" class:active={midiName} type="button" aria-label={midiName ? `MIDI: ${midiName}` : "Connect MIDI keyboard"} onclick={connectMidi}><iconify-icon icon="mdi:piano"></iconify-icon></button>
    <button class="icon-button theme-control" class:recording type="button" aria-label={recording ? "Stop recording and save (R)" : "Record to WAV (R)"} aria-pressed={recording} onclick={toggleRecord}><iconify-icon icon={recording ? "mdi:stop" : "mdi:record"}></iconify-icon></button>
    <span class="joined-control bar-readout sq-2" role="timer" aria-label="Recorded time">{fmtTime(recordSeconds)}</span>
    <button class="theme-control bar-primary sq-3" type="button" aria-pressed={running} onclick={toggleRun}><iconify-icon icon={running ? "mdi:stop" : "mdi:play"}></iconify-icon>{running ? "Stop" : "Play"}</button>
    <div class="bar-slot sq-4"><Dropdown items={FAMILIES.map(value => ({value, label: value}))} value={family} ariaLabel="Colour family" onchange={value => family = value} /></div>
    <button class="icon-button theme-control" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => mode = mode === "dark" ? "light" : "dark"}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Shortcuts and help (?)" onclick={() => help.open()}><iconify-icon icon="mdi:help"></iconify-icon></button>
{/snippet}

<svelte:window bind:innerWidth={windowWidth} onkeydown={keydown} onkeyup={keyup} onblur={releaseAll} onresize={measureUnit} />

<main class="app">
  <div class="theme-toolbar" aria-label="App bar">
    <button class="icon-button theme-control" type="button" aria-label="Penguin Suite" onclick={() => location.href = "../"}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
    <span class="bar-label joined-control app-name" use:squares={{min: 4}}>Penguin Modular</span>
    <div class="bar-slot sq-2"><Dropdown items={FILE_ITEMS} value={null} ariaLabel="File" menuSquares={7} onchange={fileAction}>
      {#snippet trigger()}<span class="menu-trigger">File</span>{/snippet}
      {#snippet item(it)}<span class="menu-row"><span>{it.label}</span><span class="menu-keys">{it.keys}</span></span>{/snippet}
    </Dropdown></div>
    <div class="bar-slot sq-3"><Dropdown items={DEMOS.map(d => ({value: d.id, label: d.name}))} value={null} ariaLabel="Demos" menuSquares={7} onchange={id => openDemo(id)}>
      {#snippet trigger()}<span class="menu-trigger">Demos</span>{/snippet}
    </Dropdown></div>
    <button class="icon-button theme-control" type="button" aria-label="Undo (Ctrl+Z)" disabled={!canUndo()} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Redo (Ctrl+Shift+Z)" disabled={!canRedo()} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={showBrowser} type="button" aria-label="Module list (B)" aria-pressed={showBrowser} onclick={() => showBrowser = !showBrowser}><iconify-icon icon="mdi:view-list-outline"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={cablesFaded} type="button" aria-label="Fade cables (C)" aria-pressed={cablesFaded} onclick={() => cablesFaded = !cablesFaded}><iconify-icon icon="mdi:cable-data"></iconify-icon></button>
    <span class="bar-text patch-name" title="Patch name">{patch.name}</span>
    {#if !narrow}<div class="bar-fill"></div>{@render transport()}{/if}
  </div>

  {#if narrow}<div class="theme-toolbar second-bar" aria-label="Transport bar">{@render transport()}<div class="bar-fill"></div></div>{/if}

  <div class="panes">
    {#if showBrowser}
      <SplitPane orientation="horizontal" splits={[BROWSER_SPLIT]}>
        {#snippet children(pane)}
          {#if pane === 0}
            <ModuleBrowser onadd={add} mime="application/x-penguin-module" bind:searchEl />
          {:else}
            <div class="rack-pane"><Rack bind:this={rack} {frames} {cablesFaded} {theme} {keyBase} onnote={(id, note, on) => noteTo([id], note, on)} onstatus={say} /></div>
          {/if}
        {/snippet}
      </SplitPane>
    {:else}
      <div class="rack-pane"><Rack bind:this={rack} {frames} {cablesFaded} {theme} {keyBase} onnote={(id, note, on) => noteTo([id], note, on)} onstatus={say} /></div>
    {/if}
  </div>

  <div class="theme-toolbar status-bar" aria-label="Status bar">
    <button class="icon-button theme-control" type="button" aria-label="Zoom out (−)" onclick={() => rack.zoomBy(-1)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
    <button class="theme-control sq-2 zoom" type="button" aria-label="Actual size (1)" onclick={() => rack.actualSize()}>{Math.round((rack?.zoom() ?? 1) * 100)}%</button>
    <button class="icon-button theme-control" type="button" aria-label="Zoom in (+)" onclick={() => rack.zoomBy(1)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Fit patch (Home)" onclick={() => rack.fit()}><iconify-icon icon="mdi:fit-to-screen-outline"></iconify-icon></button>
    <span class="bar-text status" role="status">{status}</span>
    <div class="bar-fill"></div>
    {#if keysModules.length}<span class="joined-control bar-readout" use:squares={{min: 3}} title="Computer keyboard: A–; play, Z/X octave">Keys C{3 + keyOctave}</span>{/if}
    <span class="joined-control bar-readout" use:squares={{min: 4}}>{patch.modules.length} modules · {patch.cables.length} cables</span>
    <span class="joined-control bar-readout sq-3" class:fallback={engine === "fallback"} title={engine === "fallback" ? "Use https for low latency" : "Audio engine"}>{engine === "fallback" ? "Fallback" : engine === "worklet" ? "Worklet" : "Engine –"}</span>
    <span class="joined-control bar-readout sq-3" title="Audio processing load">{load < 0 ? "CPU –" : `CPU ${Math.round(load * 100)}%`}</span>
    <span class="joined-control bar-readout sq-2" title="Sample rate">{sampleRate ? `${(sampleRate / 1000).toFixed(sampleRate % 1000 ? 1 : 0)} kHz` : "– kHz"}</span>
  </div>
</main>

<Modal bind:this={help} title="Shortcuts and help" cancel="Close">
  <div class="help">
    <p>Drag from a jack to another jack to patch a cable. Drag a patched input to move or unplug its cable. Drag a module by its title bar. Drag empty rack space to pan; Ctrl+wheel or pinch to zoom.</p>
    <p>Knobs and sliders: drag up or down, hold Shift for fine control, double-click to reset. Click a cable to select it.</p>
    <table>
      <tbody>
        {#each [["Space", "Play or stop audio"], ["R", "Record to WAV (again: stop and save)"], ["A W S E D F T G Y H U J K O L P ;", "Play notes on KEYS modules"], ["Z / X", "Keyboard octave down / up"],
          ["Ctrl+Z / Ctrl+Shift+Z", "Undo / redo"], ["Ctrl+S / Ctrl+Shift+S", "Save patch / save as"], ["Ctrl+O", "Open patch"], ["Ctrl+D", "Duplicate module"],
          ["Delete", "Remove selected module or cable"], ["Ctrl+F or /", "Find module"], ["Home / 1", "Fit patch / actual size"], ["+ / −", "Zoom in / out"], ["B / C", "Module list / fade cables"], ["?", "This help"]] as [keys, what]}
          <tr><td class="keys">{keys}</td><td>{what}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</Modal>
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .panes { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }
  .rack-pane { position: absolute; inset: var(--zero); }
  .status-bar, .second-bar { margin-top: calc(-1 * var(--line-width)); }
  .app-name { color: var(--text); }
  .patch-name { color: var(--text); }
  .menu-trigger { width: var(--full); text-align: center; }
  .menu-row { display: flex; justify-content: space-between; gap: var(--space-medium); }
  .menu-keys { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
  :global(.dd-item.dd-active) .menu-keys { color: inherit; }
  .recording { color: var(--color-error); }
  .fallback { color: var(--text); }  /* the one readout that asks for attention: a quiet note, not an alarm */
  .zoom { justify-content: center; font-family: var(--font-code); text-transform: none; }
  .help { max-height: var(--help-max-height); overflow-y: auto; }
  .help p { margin: var(--zero) var(--zero) var(--space-medium); line-height: 1.4; }
  .help table { border-collapse: collapse; width: var(--full); }
  .help td { height: var(--row-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); }
  .help .keys { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); white-space: nowrap; }
</style>
