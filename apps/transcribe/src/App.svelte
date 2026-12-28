<!--
  Penguin Transcribe: the window. App bar, recognition bar, then either the start screen or the media pane (video,
  waveform, transport) over the transcript pane (find bar, transcript, insights), and the status bar.
-->
<script>
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SearchableDropdown from "./aviary/svelte/SearchableDropdown.svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Modal from "./aviary/svelte/Modal.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import ChevronDown from "lucide-svelte/icons/chevron-down";
  import Waveform from "./components/Waveform.svelte";
  import TranscriptView from "./components/TranscriptView.svelte";
  import FindBar from "./components/FindBar.svelte";
  import StartScreen from "./components/StartScreen.svelte";
  import InsightsPanel from "./components/InsightsPanel.svelte";
  import {app, baseName} from "./lib/app.svelte.js";
  import {loadFraction} from "./lib/transcriber.svelte.js";
  import {LANGUAGES, languageName} from "./lib/languages.js";
  import {buildCues, toSRT, toVTT, toTXT, toJSON, transcriptStats, formatClock} from "./lib/transcript.js";
  import {saveFile, openFile} from "./lib/files.js";
  import {SESSION_EXTENSION, SESSION_MIME_TYPE} from "./lib/session.js";
  import {formatBytes, formatPlayhead} from "./lib/format.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
  const THEME_KEY = "penguin-transcribe-theme";
  const SKIP_SECONDS = 5;  // Shift+arrows and the transport's skip buttons
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const MEDIA_ACCEPT = {"audio/*": [".mp3", ".wav", ".ogg", ".oga", ".opus", ".m4a", ".aac", ".flac", ".weba"], "video/*": [".mp4", ".webm", ".mov", ".mkv", ".m4v", ".ogv"]};
  const OPEN_ACCEPT = {...MEDIA_ACCEPT, "application/zip": [SESSION_EXTENSION], "application/json": [".json"]};
  const EXPORTS = [
    {value: "srt", label: "Subtitles (.srt)", extension: ".srt", mime: "application/x-subrip", make: t => toSRT(buildCues(t))},
    {value: "vtt", label: "Web subtitles (.vtt)", extension: ".vtt", mime: "text/vtt", make: t => toVTT(buildCues(t))},
    {value: "vtt-words", label: "Karaoke (.vtt)", extension: ".words.vtt", mime: "text/vtt", make: t => toVTT(buildCues(t), {karaoke: true})},
    {value: "txt", label: "Plain text (.txt)", extension: ".txt", mime: "text/plain", make: t => toTXT(t)},
    {value: "txt-times", label: "Text with times (.txt)", extension: ".timed.txt", mime: "text/plain", make: t => toTXT(t, {timestamps: true})},
    {value: "json", label: "Words and times (.json)", extension: ".json", mime: "application/json", make: t => toJSON(t, {title: app.media ? baseName(app.media.name) : "untitled"})},
  ];
  const DEVICES = [{value: "auto", label: "Auto device"}, {value: "webgpu", label: "WebGPU"}, {value: "wasm", label: "WASM (CPU)"}];
  const TASKS = [{value: "transcribe", label: "Transcribe"}, {value: "translate", label: "Translate to English"}];
  const MIN_PANE_PX = 160;  // the media pane holds the transport bar and some waveform (four squares at the 40 px unit); it shows its overflow (the speed menu), so it must not get smaller than its content
  const MODEL_BYTES_HINT = "80 to 100 MB";  // whisper-base download: q8 encoder (WASM, 80 MB in all) or fp16 encoder (WebGPU, 99 MB in all), plus the q8 decoder and the configs

  // URL parameters open a state directly (links and audits): ?theme=dark&family=tide&demo=moon-speech&find=replace&dialog=shortcuts
  const params = new URLSearchParams(location.search);
  if (import.meta.env.DEV) window.penguinApp = app;  // audits and console debugging read the state
  const stored = readTheme();
  let family = $state(FAMILIES.includes(params.get("family")) ? params.get("family") : stored.family);
  let mode = $state(["light", "dark"].includes(params.get("theme")) ? params.get("theme") : stored.mode);
  let demos = $state([]);
  let exportOpen = $state(false);
  let demosOpen = $state(false);
  let dragging = $state(false);
  let waveform = $state();
  let shortcuts;
  let video = $state();
  let captionsUrl = $state("");

  const stats = $derived(transcriptStats(app.shown));
  const languageItems = $derived([{value: "auto", label: app.detected.length ? `Auto: ${languageName(app.detected[0][0])}` : "Auto detect"}, ...LANGUAGES.map(([value, label]) => ({value, label}))]);
  const jobProgress = $derived(app.job && !app.job.live ? app.job.chunks.filter(chunk => chunk.state === "done").length / Math.max(1, app.job.chunks.length) : 0);
  const loadProgress = $derived(loadFraction(app.transcriber.files));
  const status = $derived(statusText());

  $effect(() => {
    Object.assign(document.documentElement.dataset, {theme: mode, family});
    try { localStorage.setItem(THEME_KEY, JSON.stringify({family, mode})); } catch (error) { console.warn("Theme not saved:", error.message); }  // private windows can refuse storage; the theme still applies
  });
  $effect(() => { app.element = video; });
  $effect(() => {  // the transcript as the video's captions track, rebuilt after every edit
    const url = URL.createObjectURL(new Blob([toVTT(buildCues(app.transcript))], {type: "text/vtt"}));
    captionsUrl = url;
    return () => URL.revokeObjectURL(url);
  });
  $effect(() => { if (video) video.playbackRate = app.playbackRate; });
  $effect(() => {
    fetch("./demos/demos.json").then(response => { if (!response.ok) throw new Error(`demos.json: HTTP ${response.status}`); return response.json(); })
      .then(list => { demos = list; openFromUrl(); }).catch(error => app.notify(`Demos unavailable: ${error.message}`, "error"));
  });

  /** Command. Opens the demo, find bar and dialog named in the URL, once the demos are known. */
  async function openFromUrl() {
    if (params.get("demo")) {
      const demo = demos.find(item => item.id === params.get("demo"));
      if (!demo) return app.notify(`No demo named ${params.get("demo")}`, "error");
      await attempt(() => app.openDemo(demo));
    }
    if (params.get("find")) openFind(params.get("find") === "replace");
    if (params.get("dialog") === "shortcuts") shortcuts.open();
  }
  $effect(() => {  // follow playback at frame rate (timeupdate fires only about 4 times a second)
    if (!app.playing) return;
    let frame = requestAnimationFrame(function tick() { app.currentTime = video.currentTime; frame = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(frame);
  });

  /**
   * Query. The saved theme, or the default when storage is empty or refused.
   *
   * @returns {{family: string, mode: string}}
   */
  function readTheme() {
    const fallback = {family: FAMILIES[0], mode: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"};
    try { return {...fallback, ...JSON.parse(localStorage.getItem(THEME_KEY) ?? "{}")}; } catch (error) { console.warn("Theme not read:", error.message); return fallback; }  // storage can be refused (private window) or hold junk
  }

  /**
   * Query. One line describing the model and the running job, for the recognition bar.
   *
   * @returns {string}
   */
  function statusText() {
    const transcriber = app.transcriber;
    if (app.job?.live) return transcriber.status === "ready" ? `Listening · live text on ${transcriber.device}` : `Listening · loading model ${Math.round(loadProgress * 100)}%`;
    if (transcriber.status === "loading") {
      const files = Object.values(transcriber.files), total = files.reduce((sum, file) => sum + (file.total || 0), 0);
      return total ? `Loading Whisper ${Math.round(loadProgress * 100)}% · ${formatBytes(loadProgress * total)} of ${formatBytes(total)}` : "Starting Whisper…";
    }
    if (transcriber.status === "error") return `Model failed: ${transcriber.error}`;
    if (app.job) {
      const active = app.job.chunks.findIndex(chunk => chunk.state === "active");
      return app.job.chunks.length ? `Transcribing part ${Math.max(1, active + 1)} of ${app.job.chunks.length} · ${Math.round(jobProgress * 100)}%` : "Detecting language…";
    }
    if (transcriber.status === "ready") return `Whisper base ready · ${transcriber.device}${transcriber.device === "WASM" ? ` · ${transcriber.threads} thread${transcriber.threads === 1 ? "" : "s"}` : ""}`;
    if (app.decoding) return "Decoding audio…";
    return `Whisper base · runs on this computer · ${MODEL_BYTES_HINT}, loads on first use`;
  }

  /**
   * Command. Runs a UI action and shows its error in the status bar (never silently).
   *
   * @param {() => any} action - Possibly async action
   */
  async function attempt(action) {
    try {
      await action();
    } catch (error) {
      app.notify(error.message ?? String(error), "error");
    }
  }

  /** Command. Picks a file and opens it (media, session or transcript). */
  function pickFile() {
    attempt(async () => {
      const file = await openFile({description: "Audio, video or session", accept: OPEN_ACCEPT});
      if (file) await app.openFile(file);
    });
  }

  /** Command. Saves the media and transcript as one session file. */
  function saveSession() {
    attempt(async () => {
      const name = `${app.media ? baseName(app.media.name) : "transcript"}${SESSION_EXTENSION}`;
      if (await saveFile(new Blob([app.sessionBytes()], {type: SESSION_MIME_TYPE}), name, {description: "Penguin Transcribe session", accept: {"application/zip": [SESSION_EXTENSION]}})) app.toast(`Saved ${name}`);
    });
  }

  /**
   * Command. Exports the transcript in one format.
   *
   * @param {string} value - EXPORTS value
   */
  function exportAs(value) {
    const format = EXPORTS.find(item => item.value === value);
    attempt(async () => {
      if (!app.transcript.segments.length) throw new Error("Nothing to export yet");
      const name = `${app.media ? baseName(app.media.name) : "transcript"}${format.extension}`;
      if (await saveFile(new Blob([format.make(app.transcript)], {type: format.mime}), name, {description: format.label, accept: {[format.mime]: [format.extension.slice(format.extension.lastIndexOf("."))]}})) app.toast(`Exported ${name} (check your downloads)`);
    });
  }

  /** Command. Starts or stops transcription. */
  function toggleTranscribe() {
    if (app.job && !app.job.live) app.cancelJob();
    else if (!app.job) attempt(() => app.transcribeAll());
  }

  /** Command. Starts or stops recording. */
  function toggleRecord() {
    attempt(() => app.recorder.recording ? app.stopRecording() : app.startRecording());
  }

  /**
   * Command. Opens a demo by id.
   *
   * @param {string} id - Demo id
   */
  function openDemo(id) {
    const demo = demos.find(item => item.id === id);
    if (demo) attempt(() => app.openDemo(demo));
  }

  /**
   * Command. Changes playback speed one step.
   *
   * @param {number} step - +1 faster, -1 slower
   */
  function stepSpeed(step) {
    const index = SPEEDS.indexOf(app.playbackRate);
    app.playbackRate = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, (index < 0 ? SPEEDS.indexOf(1) : index) + step))];
  }

  /**
   * Command. Opens the find bar (and the replace row).
   *
   * @param {boolean} replace - Also open the replace row
   */
  function openFind(replace) {
    app.findOpen = true;
    if (replace) app.replaceOpen = true;
    requestAnimationFrame(() => document.querySelector(".find-input")?.select());
  }

  /**
   * Query. Whether a key event belongs to a text field (so single-key shortcuts must not fire).
   *
   * @param {KeyboardEvent} event - Key event
   * @returns {boolean}
   */
  function typing(event) {
    return event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName));
  }

  // Shortcuts: [key test, action]. Ctrl means Ctrl or Cmd.
  const COMMAND_KEYS = {
    "Enter": toggleTranscribe, "o": pickFile, "s": saveSession, "f": () => openFind(false), "h": () => openFind(true),
    "e": () => { exportOpen = true; },
  };
  const PLAIN_KEYS = {
    " ": () => app.togglePlay(), "r": toggleRecord, "+": () => waveform?.zoomIn(), "=": () => waveform?.zoomIn(), "-": () => waveform?.zoomOut(),
    "0": () => waveform?.fit(), "f": () => { app.follow = !app.follow; }, "?": () => shortcuts.open(), "[": () => stepSpeed(-1), "]": () => stepSpeed(1),
    "j": () => app.seek(app.currentTime - SKIP_SECONDS), "l": () => app.seek(app.currentTime + SKIP_SECONDS), "k": () => app.togglePlay(),
  };

  /**
   * Command. The window's keyboard shortcuts.
   *
   * @param {KeyboardEvent} event - Key event
   */
  function onKeydown(event) {
    const command = event.ctrlKey || event.metaKey, key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (command && key === "z" && !typing(event)) { event.preventDefault(); event.shiftKey ? app.redo() : app.undo(); return; }
    if (command && key === "y" && !typing(event)) { event.preventDefault(); app.redo(); return; }
    if (command && COMMAND_KEYS[key] && !event.altKey && !(key === "Enter" && typing(event) && event.target.tagName === "TEXTAREA")) { event.preventDefault(); COMMAND_KEYS[key](); return; }
    if (command || event.altKey || typing(event) || document.querySelector("dialog[open]")) return;
    if (event.shiftKey && (key === "ArrowLeft" || key === "ArrowRight")) { event.preventDefault(); app.seek(app.currentTime + (key === "ArrowLeft" ? -SKIP_SECONDS : SKIP_SECONDS)); return; }
    if (key === "Escape" && app.findOpen) { app.findOpen = false; return; }
    if (PLAIN_KEYS[event.key] && !(event.key === " " && event.target instanceof HTMLButtonElement)) { event.preventDefault(); PLAIN_KEYS[event.key](); }
  }

  /**
   * Command. Opens a file dropped anywhere on the window.
   *
   * @param {DragEvent} event - Drop event
   */
  function onDrop(event) {
    event.preventDefault();
    dragging = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) attempt(() => app.openFile(file));
  }
</script>

<svelte:window onkeydown={onKeydown} ondragover={event => { event.preventDefault(); dragging = true; }} ondragleave={event => { if (!event.relatedTarget) dragging = false; }} ondrop={onDrop} />

<main class="transcribe">
  <header class="theme-toolbar" aria-label="App bar">
    <a class="joined-control icon-button theme-control hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control brand" use:squares={{min: 5}}>Penguin Transcribe</span>
    <div class="bar-slot sq-4 narrow-2 menu-start">
      <Dropdown items={demos.map(demo => ({value: demo.id, label: demo.title}))} ariaLabel="Demos" bind:open={demosOpen} onchange={openDemo}>
        {#snippet trigger()}<iconify-icon icon="mdi:play-box-multiple-outline"></iconify-icon><span class="dd-trigger-label wide-only menu-label">Demos</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
      </Dropdown>
    </div>
    <button class="icon-button theme-control" type="button" aria-label="Open file" title="Open (Ctrl+O)" onclick={pickFile}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Save session" title="Save session (Ctrl+S)" disabled={!app.media} onclick={saveSession}><iconify-icon icon="mdi:content-save-outline"></iconify-icon></button>
    <button class="theme-control sq-3 record" class:recording={app.recorder.recording} type="button" aria-pressed={app.recorder.recording} title="R" disabled={!!app.job && !app.job.live} onclick={toggleRecord}>
      <iconify-icon icon={app.recorder.recording ? "mdi:stop" : "mdi:microphone"}></iconify-icon><span>{app.recorder.recording ? "Stop" : "Record"}</span>
    </button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!app.history.past.length} onclick={() => app.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!app.history.future.length} onclick={() => app.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Find and replace" title="Find (Ctrl+F)" aria-pressed={app.findOpen} class:active={app.findOpen} onclick={() => app.findOpen ? (app.findOpen = false) : openFind(false)}><iconify-icon icon="mdi:magnify"></iconify-icon></button>
    <div class="bar-slot sq-4 narrow-2 menu-end">
      <Dropdown items={EXPORTS} ariaLabel="Export" bind:open={exportOpen} onchange={exportAs}>
        {#snippet trigger()}<iconify-icon icon="mdi:export-variant"></iconify-icon><span class="dd-trigger-label wide-only menu-label">Export</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
      </Dropdown>
    </div>
    <div class="bar-slot sq-4 narrow-2 menu-end">
      <Dropdown items={FAMILIES.map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}))} value={family} ariaLabel="Colour family" onchange={value => family = value}>
        {#snippet trigger(item)}<iconify-icon icon="mdi:palette-outline"></iconify-icon><span class="dd-trigger-label wide-only">{item?.label}</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
      </Dropdown>
    </div>
    <button class="icon-button theme-control" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => mode = mode === "dark" ? "light" : "dark"}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Keyboard shortcuts" title="Shortcuts (?)" onclick={() => shortcuts.open()}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
  </header>

  <div class="theme-toolbar" aria-label="Recognition bar">
    <span class="bar-label joined-control sq-3 wide-only">Language</span>
    <div class="bar-slot sq-6"><SearchableDropdown label="Language" items={languageItems} value={app.language} searchPlaceholder="Find language" onchange={value => app.language = value} /></div>
    <div class="bar-slot sq-6 narrow-4"><Dropdown items={TASKS} value={app.task} ariaLabel="Task" onchange={value => app.task = value} /></div>
    <div class="bar-slot sq-4 narrow-3"><Dropdown items={DEVICES} value={app.devicePreference} ariaLabel="Device" onchange={value => { app.devicePreference = value; if (app.transcriber.status !== "idle" && !app.job) app.transcriber.reset(); }} /></div>
    <div class="joined-control model-status" class:error={app.transcriber.status === "error"} role="status" title={app.transcriber.note}>
      <div class="meter" style:--progress={app.transcriber.status === "loading" ? loadProgress : jobProgress} class:shown={app.transcriber.status === "loading" || (app.job && !app.job.live)}></div>
      <span>{status}</span>
    </div>
    <button class="theme-control bar-primary sq-4" type="button" title="Ctrl+Enter" disabled={!app.samples || app.decoding || !!app.job?.live} onclick={toggleTranscribe}>
      <iconify-icon icon={app.job && !app.job.live ? "mdi:stop" : "mdi:text-recognition"}></iconify-icon>{app.job && !app.job.live ? "Stop" : "Transcribe"}
    </button>
  </div>

  <div class="work">
    {#if !app.media && !app.job}
      <StartScreen {demos} onDemo={openDemo} onOpen={pickFile} onRecord={toggleRecord} />
    {:else}
      <SplitPane orientation="vertical" splits={[0.36]} minPanePx={MIN_PANE_PX}>
        {#snippet children(pane)}
          {#if pane === 0}
            <section class="pane media-pane" aria-label="Media">
              <div class="media-row">
                <video bind:this={video} class="media-element" class:hidden={app.media?.kind !== "video"} src={app.media?.url} preload="auto" playsinline aria-label="Video"
                  onplay={() => app.playing = true} onpause={() => app.playing = false} onended={() => app.playing = false}
                  onseeked={() => { if (!app.playing) app.currentTime = video.currentTime; }}>
                  <track kind="captions" src={captionsUrl} srclang={app.transcript.language ?? "en"} label="Transcript" default /></video>
                <div class="wave-slot"><Waveform bind:this={waveform} /></div>
              </div>
              <div class="theme-toolbar" aria-label="Transport">
                <button class="icon-button theme-control" type="button" aria-label="Back 5 seconds" title="Back 5 s (J)" disabled={!app.media} onclick={() => app.seek(app.currentTime - SKIP_SECONDS)}><iconify-icon icon="mdi:rewind-5"></iconify-icon></button>
                <button class="icon-button theme-control" type="button" aria-label={app.playing ? "Pause" : "Play"} title="Space" disabled={!app.media} onclick={() => app.togglePlay()}><iconify-icon icon={app.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
                <button class="icon-button theme-control" type="button" aria-label="Forward 5 seconds" title="Forward 5 s (L)" disabled={!app.media} onclick={() => app.seek(app.currentTime + SKIP_SECONDS)}><iconify-icon icon="mdi:fast-forward-5"></iconify-icon></button>
                <span class="joined-control bar-readout playhead sq-5" role="timer" aria-label="Playback time">{formatPlayhead(app.currentTime)} / {formatPlayhead(app.duration)}</span>
                <div class="bar-slot sq-3"><Dropdown items={SPEEDS.map(value => ({value, label: `${value}×`}))} value={app.playbackRate} ariaLabel="Speed" onchange={value => app.playbackRate = value} /></div>
                <button class="icon-button theme-control" type="button" aria-label="Follow playback" title="Follow (F)" aria-pressed={app.follow} class:active={app.follow} onclick={() => app.follow = !app.follow}><iconify-icon icon="mdi:crosshairs-gps"></iconify-icon></button>
                <span class="bar-text media-name">{app.media?.name ?? (app.recorder.recording ? "Recording from the microphone" : "")}</span>
                <div class="bar-fill"></div>
                <button class="icon-button theme-control" type="button" aria-label="Zoom out" title="Zoom out (-)" onclick={() => waveform?.zoomOut()}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
                <button class="icon-button theme-control" type="button" aria-label="Zoom in" title="Zoom in (+)" onclick={() => waveform?.zoomIn()}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
                <button class="icon-button theme-control" type="button" aria-label="Fit" title="Fit (0)" onclick={() => waveform?.fit()}><iconify-icon icon="mdi:arrow-expand-horizontal"></iconify-icon></button>
              </div>
            </section>
          {:else}
            <section class="pane text-pane" aria-label="Transcript">
              {#if app.findOpen}<FindBar />{/if}
              <div class="text-split">
                <SplitPane orientation="horizontal" splits={[0.72]}>
                  {#snippet children(side)}
                    {#if side === 0}<div class="pane"><TranscriptView /></div>{:else}<div class="pane"><InsightsPanel /></div>{/if}
                  {/snippet}
                </SplitPane>
              </div>
            </section>
          {/if}
        {/snippet}
      </SplitPane>
    {/if}
  </div>

  {#if app.toastText}<div class="toast" role="status">{app.toastText}</div>{/if}

  <footer class="theme-toolbar" aria-label="Status bar">
    <span class="bar-text message" class:error={app.messageKind === "error"} role="status">{app.message}</span>
    <div class="bar-fill"></div>
    <span class="joined-control bar-readout sq-4">{stats.words} words</span>
    <span class="joined-control bar-readout sq-3" title="Length">{formatClock(stats.duration)}</span>
    <span class="joined-control bar-readout sq-4">{Math.round(stats.wordsPerMinute)} wpm</span>
    <span class="joined-control bar-readout sq-4" title="Transcript language">{app.shown.language ? languageName(app.shown.language) : "No language"}</span>
  </footer>

  {#if dragging}<div class="drop-overlay" aria-hidden="true"><iconify-icon icon="mdi:tray-arrow-down"></iconify-icon><span>Drop audio, video or a session</span></div>{/if}
</main>

<Modal bind:this={shortcuts} title="Keyboard shortcuts" class="fit" cancel="Close">
  <dl class="shortcut-list">
    {#each [["Space or K", "Play / pause"], ["J / L", "Back / forward 5 s"], ["Shift+← / →", "Back / forward 5 s"], ["← / →", "Previous / next word"], ["↑ / ↓", "Previous / next paragraph"], ["Enter", "Edit paragraph"], ["Ctrl+Enter", "Transcribe / stop (or commit an edit)"], ["Escape", "Cancel edit, close find"], ["R", "Record / stop"], ["Ctrl+F / Ctrl+H", "Find / replace"], ["Ctrl+Z / Ctrl+Shift+Z", "Undo / redo"], ["Ctrl+O / Ctrl+S", "Open / save session"], ["Ctrl+E", "Export"], ["+ / − / 0", "Zoom waveform / fit"], ["[ / ]", "Slower / faster"], ["F", "Follow playback"], ["?", "This list"]] as [keys, action]}
      <dt>{keys}</dt><dd>{action}</dd>
    {/each}
  </dl>
</Modal>

<style>
  .transcribe {
    --narrow-menu-width: calc(6 * var(--toolbar-step) + var(--line-width));  /* a collapsed dropdown's menu: six squares, the longest item fits */
    --video-aspect: 16 / 9;  /* the video box; letterboxed when the file differs */
    --drop-dim: color-mix(in srgb, var(--background) 82%, transparent);
    --status-meter: color-mix(in srgb, var(--accent) 22%, transparent);
    --record-red: var(--color-error);
    position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background);
  }
  .hub { color: var(--text); text-decoration: none; }  /* a link drawn as a bar button: .joined-control gives it the shared border and four-edge hover */
  .hub:hover { background: var(--hover); }
  .menu-label { font-size: var(--font-size-small); }  /* an action menu's name reads as a button label (RECORD), not as a chosen value (FRENCH) */
  .hub iconify-icon { transform: scale(var(--button-icon-scale)); }  /* a link, not a button: the kit scales button icons only */
  .brand { color: var(--text); }  /* the app's name: a bar label in the text colour, in the theme's label face */
  .work { position: relative; flex: 1; min-height: var(--zero); }  /* starts below the bar's bottom line: the panes have no top lines of their own, so overlapping would paint the line over */
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: hidden; }
  /* The media pane lets the speed menu out over the transcript pane. The transport bar's bottom line is the split's line,
     where the split handle paints: the Follow toggle's active underline goes above the handle, or it would never show. */
  :global(.sp-pane:has(> .media-pane)) { overflow: visible; }
  .media-pane { overflow: visible; }
  .media-pane .theme-toolbar :global(button.active)::before { z-index: calc(var(--sp-handle-layer) + 1); }
  .media-pane .media-row { flex: 1; min-height: var(--zero); display: flex; }
  .media-pane .theme-toolbar { margin-top: calc(-1 * var(--line-width)); }
  .wave-slot { position: relative; z-index: 1; flex: 1; min-width: var(--zero); }  /* above the transport bar, which overlaps its last row: a hovered word's bottom edge lies on that shared line; a hovered bar control raises its bar higher */
  .text-split { position: relative; flex: 1; min-height: var(--zero); }  /* below the find bar's bottom line, for the same reason */
  .media-element { height: var(--full); aspect-ratio: var(--video-aspect); flex: none; min-width: var(--zero); background: var(--canvas); object-fit: contain; border-right: var(--line-width) solid var(--line); }
  .media-element.hidden { display: none; }
  .playhead { justify-content: center; color: var(--text); }
  .media-name { flex: 0 1 auto; }
  .record.recording { color: var(--record-red); }
  .model-status { position: relative; flex: 1; min-width: var(--zero); display: flex; align-items: center; padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; overflow: hidden; }
  .model-status span { position: relative; overflow: hidden; text-overflow: ellipsis; }
  .model-status.error { color: var(--color-error); }
  .meter { position: absolute; inset: var(--zero); width: calc(var(--progress) * var(--full)); background: var(--status-meter); visibility: hidden; }
  .meter.shown { visibility: visible; }
  .toast { position: absolute; left: 50%; bottom: calc(var(--toolbar-step) + var(--space-large)); transform: translateX(-50%); z-index: var(--overlay-z-index); padding: var(--space-medium) var(--space-large); background: var(--panel); color: var(--text); border: var(--line-width) solid var(--accent); font-size: var(--font-size-normal); }
  .message.error { color: var(--color-error); }
  .drop-overlay { position: absolute; inset: var(--zero); z-index: var(--overlay-z-index); display: grid; place-content: center; justify-items: center; gap: var(--space-medium); background: var(--drop-dim); color: var(--accent); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); pointer-events: none; border: var(--line-width) dashed var(--accent); }
  .drop-overlay iconify-icon { transform: scale(calc(2 * var(--button-icon-scale))); }
  .shortcut-list { display: grid; grid-template-columns: max-content max-content; gap: var(--space-small) var(--space-large); margin: var(--zero); }
  .shortcut-list dt { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); }
  .shortcut-list dd { margin: var(--zero); }
  /* Narrow windows: whole squares still, fewer of them. The brand goes first (the tab names the app), then dropdowns
     drop their words for their icons, and their menus keep a readable width on one edge of the trigger. Media queries
     cannot read custom properties, so the breakpoints are pixels: the bar's full width in squares at a 40 px unit. */
  @media (max-width: 1240px) { .brand { display: none; } }
  @media (max-width: 1100px) {
    .wide-only { display: none; }
    :global(:root body) .theme-toolbar .narrow-2 { width: calc(2 * var(--toolbar-step) + var(--line-width)); }
    :global(:root body) .theme-toolbar .narrow-3 { width: calc(3 * var(--toolbar-step) + var(--line-width)); }
    :global(:root body) .theme-toolbar .narrow-4 { width: calc(4 * var(--toolbar-step) + var(--line-width)); }
    :global(:root body) .theme-toolbar .menu-start :global(.dd-menu) { right: auto; width: var(--narrow-menu-width); }
    :global(:root body) .theme-toolbar .menu-end :global(.dd-menu) { left: auto; right: var(--zero); width: var(--narrow-menu-width); }
  }
</style>
