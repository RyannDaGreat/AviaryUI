<!--
  PreviewPane — the live preview of a workspace's HTML/CSS/JS pages, docked border to border (the app places it in a split
  or an editor group). One bar on top: Back, Forward, Reload, the page picker, viewport widths, Console, Open in new window.
  Below: the page in a sandboxed iframe (opaque origin) and an optional console strip.

  Props:
    files       {Record<string, string|Uint8Array>}  workspace snapshot; a new object triggers a debounced rebuild
    entry       {string}  $bindable path of the shown page (defaults to /index.html, else the first .html file)
    autoReload  {boolean} rebuild when files change (default true); false marks Reload until pressed
    stacked     {boolean} the pane sits right under another bar (a tab bar): its bar shares that bar's bottom line
    onconsole   {(message: {level, text, location, page}) => void}  every console message, for the app's Output panel
    onopenfile  {(path: string, position?: {line: number, column: number}) => void}  a link to a non-HTML workspace file,
                or a click on a console message's source location

  Rebuilds render into a second, hidden iframe and swap in when it has loaded, so the pane never flashes and keeps the
  page's scroll position.
-->
<script>
  import {onDestroy, untrack} from "svelte";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import {buildPreviewDocument} from "./build.js";

  const REBUILD_DELAY_MS = 300;  // typing pauses this long before the page rebuilds: fast enough to feel live, slow enough not to rebuild per key
  const SWAP_TIMEOUT_MS = 1500;  // a page whose load event waits on a slow web resource still replaces the old one after this
  const CONSOLE_KEEP = 5000;  // rows kept: every row is DOM, and a page logging every frame would otherwise grow the list until the tab stalls
  const CONSOLE_START_SQUARES = 6;  // the console strip opens this many squares tall
  const SANDBOX = "allow-scripts allow-modals allow-pointer-lock allow-forms allow-popups";  // no allow-same-origin: the page cannot reach the app
  const VIEWPORTS = [
    {value: "full", label: "Full width", icon: "mdi:monitor"},
    {value: "tablet", label: "Tablet width", icon: "mdi:tablet"},
    {value: "phone", label: "Phone width", icon: "mdi:cellphone"},
  ];
  const LEVEL_ICONS = {error: "mdi:close-circle", warn: "mdi:alert", info: "mdi:information-outline", debug: "mdi:bug-outline"};

  let {files = {}, entry = $bindable(""), autoReload = true, stacked = false, onconsole = undefined, onopenfile = undefined} = $props();

  const pages = $derived(Object.keys(files).filter(path => /\.html?$/i.test(path)).sort(comparePages));
  const pageItems = $derived([...pages, ...(entry && !pages.includes(entry) ? [entry] : [])].map(path => ({value: path, label: path.slice(1)})));

  let frames = $state([]);  // [{id, html}]: the shown page and, while a rebuild loads, the next one
  let shownId = $state(0), pendingId = 0, frameCounter = 0, swapTimer = 0;
  let builtEntry = "", builtFiles = null;
  let stale = $state(false);
  let history = $state([]), historyIndex = $state(-1);
  let viewport = $state("full");
  let consoleOpen = $state(false), consoleHeight = $state(0);
  let entries = $state([]), dropped = $state(0), entryCounter = 0;
  let stageElement = $state(), listElement = $state(), paneElement = $state();
  const storage = {local: {}, session: {}};  // the page's localStorage / sessionStorage, kept across reloads of the preview
  const scrolls = new Map();  // page path -> {x, y}: where the page was scrolled, restored on rebuild and Back
  const openedUrls = [];
  let pendingHash = "";

  const errorCount = $derived(entries.reduce((sum, item) => sum + (item.level === "error" ? item.count : 0), 0));
  const warningCount = $derived(entries.reduce((sum, item) => sum + (item.level === "warn" ? item.count : 0), 0));

  /**
   * Pure function. Order pages: index.html first in each folder, shallow folders first, then by name.
   *
   * @example ["/b/index.html", "/z.html", "/index.html", "/a.html"].sort(comparePages) // ["/index.html", "/a.html", "/z.html", "/b/index.html"]
   */
  function comparePages(a, b) {
    const depth = path => path.split("/").length;
    const isIndex = path => /\/index\.html?$/i.test(path) ? 0 : 1;
    return depth(a) - depth(b) || isIndex(a) - isIndex(b) || a.localeCompare(b);
  }

  /**
   * Pure function. Split "path:line:col" into its parts; null when it has no line number.
   *
   * @example parseLocation("/main.js:12:5") // {path: "/main.js", line: 12, column: 5}
   * @example parseLocation("") // null
   */
  function parseLocation(location) {
    const match = location.match(/^(.*):(\d+):(\d+)$/);
    return match ? {path: match[1], line: Number(match[2]), column: Number(match[3])} : null;
  }

  // No page chosen: show the first one (index.html first). A chosen page that does not exist shows "File not found".
  $effect(() => {
    if (!entry && pages[0]) entry = pages[0];
  });

  // History: a new entry (picker, link, or the app) is pushed; Back and Forward move without pushing.
  $effect(() => {
    const page = entry;
    untrack(() => {
      if (!page || history[historyIndex] === page) return;
      history = [...history.slice(0, historyIndex + 1), page];
      historyIndex = history.length - 1;
    });
  });

  // Rebuild: a new page at once; changed files after a pause (or mark Reload when auto reload is off).
  $effect(() => {
    const snapshot = files, page = entry, auto = autoReload;
    if (!page) return;
    if (page !== builtEntry) { untrack(rebuild); return; }
    if (snapshot === builtFiles) return;
    if (!auto) { stale = true; return; }
    const timer = setTimeout(rebuild, REBUILD_DELAY_MS);
    return () => clearTimeout(timer);
  });

  /** Command. Build the page into a new hidden iframe; it replaces the shown one once loaded. Clears the console. */
  function rebuild() {
    builtEntry = entry;
    builtFiles = files;
    stale = false;
    clearConsole();
    let result;
    try { result = buildPreviewDocument(entry, files, {storage, scroll: scrolls.get(entry), hash: pendingHash}); }
    catch (error) {  // a page the builder cannot read (an invalid import map, say): the old page stays and the console says why
      addMessage({level: "error", text: `Preview build failed: ${error.message}`, location: ""});
      return;
    }
    pendingHash = "";
    for (const path of result.missing) addMessage({level: "warn", text: `File not found: ${path}`, location: entry});
    for (const name of result.bare) addMessage({level: "warn", text: `Package "${name}" cannot load: the preview has no npm packages`, location: entry});
    pendingId = ++frameCounter;
    frames = [...frames.filter(frame => frame.id === shownId), {id: pendingId, html: result.html}];
    clearTimeout(swapTimer);
    swapTimer = setTimeout(() => showFrame(pendingId), SWAP_TIMEOUT_MS);
  }

  /** Command. Show a loaded frame and drop the one it replaces. */
  function showFrame(id) {
    if (id !== pendingId) return;
    clearTimeout(swapTimer);
    shownId = id;
    pendingId = 0;
    frames = frames.filter(frame => frame.id === id);
  }

  /** Command. Show another page, remembering where the current one was scrolled. */
  function go(path, hash = "") {
    pendingHash = hash;
    if (hash) scrolls.delete(path);
    entry = path;
  }

  /** Command. Move through the preview's page history. */
  function step(delta) {
    historyIndex += delta;
    entry = history[historyIndex];
  }

  /** Command. Clear the console strip. */
  function clearConsole() {
    entries = [];
    dropped = 0;
  }

  /** Command. Add a console message (a repeat of the last one bumps its count) and tell the app. */
  function addMessage({level, text, location}) {
    onconsole?.({level, text, location, page: entry});
    const last = entries.at(-1);
    if (last && last.level === level && last.text === text && last.location === location) { last.count++; return; }
    const stick = listElement && listElement.scrollHeight - listElement.scrollTop - listElement.clientHeight < 1;
    entries.push({id: ++entryCounter, level, text, location, count: 1});
    if (entries.length > CONSOLE_KEEP) { dropped += entries.length - CONSOLE_KEEP; entries.splice(0, entries.length - CONSOLE_KEEP); }
    if (stick || stick === undefined) queueMicrotask(() => listElement && (listElement.scrollTop = listElement.scrollHeight));
  }

  /** Command. Handle a message from the page's runtime (runtime.js); only the current page (or the one loading) is heard. */
  function onMessage(event) {
    const data = event.data;
    if (!data?.penguinPreview || !stageElement) return;
    const frame = [...stageElement.querySelectorAll("iframe")].find(element => element.contentWindow === event.source);
    if (!frame || Number(frame.dataset.id) !== (pendingId || shownId)) return;
    if (data.type === "console") addMessage(data);
    else if (data.type === "clear") clearConsole();
    else if (data.type === "storage") storage[data.area] = data.data;
    else if (data.type === "scroll") scrolls.set(entry, {x: data.x, y: data.y});
    else if (data.type === "navigate") { scrolls.delete(data.path); go(data.path, data.hash); }
    else if (data.type === "open") onopenfile?.(data.path);
  }

  /** Command. Open the built page in a new browser tab (it keeps its files, but its console stays in that tab). */
  function openInWindow() {
    const {html} = buildPreviewDocument(entry, files, {storage});
    const url = URL.createObjectURL(new Blob([html], {type: "text/html"}));
    openedUrls.push(url);
    window.open(url, "_blank");
  }

  /** Command. Toggle the console strip (it opens at its default height the first time). */
  function toggleConsole() {
    consoleOpen = !consoleOpen;
    if (consoleOpen && !consoleHeight) consoleHeight = CONSOLE_START_SQUARES * squareStep() + lineWidth();
  }

  /** Query. One square step in CSS pixels (from the theme's unit token). */
  function squareStep() {
    const style = getComputedStyle(paneElement);
    return parseFloat(style.getPropertyValue("--toolbar-height")) - lineWidth();
  }

  /** Query. The line width in CSS pixels. */
  function lineWidth() {
    return parseFloat(getComputedStyle(paneElement).getPropertyValue("--line-width"));
  }

  /** Command. Drag the console's top line: its height snaps to whole squares and leaves the page at least one square. */
  function resizeConsole(event) {
    if (event.button !== 0) return;
    const grip = event.currentTarget, unit = squareStep(), line = lineWidth();
    const bottom = paneElement.getBoundingClientRect().bottom, top = stageElement.getBoundingClientRect().top;
    grip.setPointerCapture(event.pointerId);
    const move = moveEvent => {
      const squares = Math.round((bottom - moveEvent.clientY - line) / unit);
      const most = Math.floor((bottom - top - unit - line) / unit);  // the page keeps one square: the grip must stay reachable
      consoleHeight = Math.max(1, Math.min(most, squares)) * unit + line;
    };
    const end = () => { grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", end); grip.removeEventListener("pointercancel", end); };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  }

  /** Command. Open a console message's source in the editor. */
  function openLocation(location) {
    const at = parseLocation(location);
    if (at && at.path in files) onopenfile?.(at.path, {line: at.line, column: at.column});
  }

  onDestroy(() => { clearTimeout(swapTimer); openedUrls.forEach(url => URL.revokeObjectURL(url)); });
</script>

<svelte:window onmessage={onMessage} />

<section class="preview-pane" class:stacked aria-label="Preview" bind:this={paneElement}>
  <div class="theme-toolbar" aria-label="Preview bar">
    <button class="icon-button theme-control" type="button" aria-label="Back" disabled={historyIndex <= 0} onclick={() => step(-1)}><iconify-icon icon="mdi:arrow-left"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Forward" disabled={historyIndex >= history.length - 1} onclick={() => step(1)}><iconify-icon icon="mdi:arrow-right"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label={stale ? "Reload (files changed)" : "Reload"} disabled={!entry} onclick={rebuild}>
      <iconify-icon icon="mdi:refresh"></iconify-icon>{#if stale}<span class="badge dot" aria-hidden="true"></span>{/if}
    </button>
    <div class="bar-slot entry-slot">
      <Dropdown items={pageItems} value={entry} ariaLabel="Page" placeholder="No page" onchange={path => go(path)} />
    </div>
    {#each VIEWPORTS as option (option.value)}
      <button class="icon-button theme-control" class:active={viewport === option.value} type="button" aria-label={option.label} aria-pressed={viewport === option.value} onclick={() => viewport = option.value}><iconify-icon icon={option.icon}></iconify-icon></button>
    {/each}
    <button class="icon-button theme-control" class:active={consoleOpen} type="button" aria-label="Console" aria-pressed={consoleOpen} onclick={toggleConsole}>
      <iconify-icon icon="mdi:console-line"></iconify-icon>
      {#if errorCount}<span class="badge error" aria-label="{errorCount} errors">{errorCount}</span>{:else if warningCount}<span class="badge warn" aria-label="{warningCount} warnings">{warningCount}</span>{/if}
    </button>
    <button class="icon-button theme-control" type="button" aria-label="Open in new window" disabled={!entry} onclick={openInWindow}><iconify-icon icon="mdi:open-in-new"></iconify-icon></button>
  </div>

  <div class="stage" bind:this={stageElement}>
    {#if pages.length || entry}
      <div class="viewport {viewport}">
        {#each frames as frame (frame.id)}
          <iframe class:hidden={frame.id !== shownId} data-id={frame.id} title="Page preview" sandbox={SANDBOX} srcdoc={frame.html} onload={() => showFrame(frame.id)}></iframe>
        {/each}
      </div>
    {:else}
      <div class="empty">
        <iconify-icon icon="mdi:language-html5"></iconify-icon>
        <p>No HTML page in this workspace.</p>
        <p class="hint">Add an <code>index.html</code> to see it here, live.</p>
      </div>
    {/if}
  </div>

  {#if consoleOpen}
    <div class="console" style:height="{consoleHeight}px" aria-label="Console">
      <!-- svelte-ignore a11y_no_static_element_interactions (pointer-only resize grip; the strip's height also follows the window) -->
      <div class="grip" onpointerdown={resizeConsole}></div>
      <div class="theme-toolbar" aria-label="Console bar">
        <span class="bar-label">Console</span>
        <span class="bar-readout counts" role="status">
          <span class:error-text={errorCount}>{errorCount} {errorCount === 1 ? "error" : "errors"}</span>
          <span class:warn-text={warningCount}>{warningCount} {warningCount === 1 ? "warning" : "warnings"}</span>
        </span>
        <div class="bar-fill"></div>
        <button class="icon-button theme-control" type="button" aria-label="Clear console" onclick={clearConsole}><iconify-icon icon="mdi:cancel"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Close console" onclick={() => consoleOpen = false}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </div>
      <ol class="rows" bind:this={listElement}>
        {#if dropped}<li class="row note">{dropped} older messages removed</li>{/if}
        {#each entries as item (item.id)}
          <li class="row {item.level}">
            <span class="level">{#if LEVEL_ICONS[item.level]}<iconify-icon icon={LEVEL_ICONS[item.level]}></iconify-icon>{/if}</span>
            <span class="text">{item.text}</span>
            {#if item.count > 1}<span class="count">{item.count}</span>{/if}
            {#if item.location}
              {#if parseLocation(item.location)?.path in files && onopenfile}
                <button class="where" type="button" onclick={() => openLocation(item.location)}>{item.location}</button>
              {:else}
                <span class="where">{item.location}</span>
              {/if}
            {/if}
          </li>
        {:else}
          <li class="row note">No messages.</li>
        {/each}
      </ol>
    </div>
  {/if}
</section>

<style>
  .preview-pane {
    --preview-tablet-width: 768px;  /* a portrait tablet's CSS width */
    --preview-phone-width: 390px;  /* a current phone's CSS width */
    --preview-badge-size: calc(var(--toolbar-height) * 3 / 8);  /* a count badge in a button's corner, clear of its icon */
    --preview-badge-inset: calc(var(--toolbar-height) / 10);
    --preview-dot-size: calc(var(--toolbar-height) / 6);
    --color-warning: #c98a1b;  /* amber readable on light and dark surfaces, beside the kit's --color-error */
    --console-row-height: var(--menu-row-height);  /* console rows keep the menu-row rhythm: half a square */
    --console-level-width: var(--console-row-height);
    position: relative; display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); background: var(--canvas); overflow: hidden;
  }
  .preview-pane.stacked { margin-top: calc(-1 * var(--line-width)); }  /* under another bar: the two bars share one line, as stacked bars do */
  .preview-pane > .theme-toolbar { z-index: var(--sticky-layer); }  /* its bottom line paints over the page's first row of pixels, never under it */

  .entry-slot { flex: 1; min-width: calc(2 * var(--toolbar-step) + var(--line-width)); }  /* fills the bar; narrows to two squares, its name and caret */
  .entry-slot :global(.dd-trigger) { text-transform: none; font-family: var(--font-code); }  /* a path, written as the file system spells it */
  .entry-slot :global(.dd-item) { font-family: var(--font-code); }

  .badge { position: absolute; top: var(--preview-badge-inset); right: var(--preview-badge-inset); min-width: var(--preview-badge-size); height: var(--preview-badge-size);
    padding: var(--zero) var(--line-width); display: grid; place-items: center; border-radius: var(--preview-badge-size); font-family: var(--font-code);
    font-size: var(--font-size-small); line-height: 1; color: var(--accent-contrast); pointer-events: none; }
  .badge.error { background: var(--color-error); }
  .badge.warn { background: var(--color-warning); }
  .badge.dot { min-width: var(--preview-dot-size); width: var(--preview-dot-size); height: var(--preview-dot-size); background: var(--accent); padding: var(--zero); }

  .stage { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); display: flex; justify-content: center; background: var(--canvas); }  /* starts under the bar's bottom line */
  .viewport { position: relative; width: var(--full); height: var(--full); }
  .viewport.tablet { max-width: var(--preview-tablet-width); }
  .viewport.phone { max-width: var(--preview-phone-width); }
  .viewport:not(.full) { box-shadow: calc(-1 * var(--line-width)) var(--zero) var(--line), var(--line-width) var(--zero) var(--line); }  /* the device edges; outside the box, so a pane narrower than the device shows no line at its own edges */
  iframe { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); border: var(--zero); display: block; background: transparent; }
  iframe.hidden { visibility: hidden; }

  .empty { align-self: center; display: flex; flex-direction: column; align-items: center; gap: var(--space-small); color: var(--muted); font-size: var(--font-size-normal); text-align: center; padding: var(--space-large); }
  .empty iconify-icon { transform: scale(calc(2 * var(--button-icon-scale))); margin-bottom: var(--space-large); }
  .empty p { margin: var(--zero); }
  .empty .hint { font-size: var(--font-size-small); }
  .empty code { font-family: var(--font-code); color: var(--text); }

  .console { position: relative; flex: none; display: flex; flex-direction: column; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); background: var(--panel); }  /* its bar's top line is the one divider */
  .grip { position: absolute; left: var(--zero); right: var(--zero); top: calc(-1 * var(--sp-handle-hit-pad)); height: calc(2 * var(--sp-handle-hit-pad) + var(--line-width)); z-index: calc(var(--sticky-layer) + 1); cursor: row-resize; touch-action: none; }
  .grip::after { content: ""; position: absolute; left: var(--zero); right: var(--zero); top: var(--sp-handle-hit-pad); height: var(--line-width); }
  .grip:hover::after, .grip:active::after { background: var(--sp-handle-hover); }
  .counts { gap: var(--space-medium); padding-left: var(--zero); }
  .error-text { color: var(--color-error); }
  .warn-text { color: var(--color-warning); }

  .rows { flex: 1; min-height: var(--zero); overflow: auto; margin: calc(-1 * var(--line-width)) var(--zero) var(--zero); padding: var(--zero); list-style: none; font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; }
  .row { display: flex; align-items: flex-start; min-height: calc(var(--console-row-height) + var(--line-width)); line-height: var(--console-row-height); border-bottom: var(--line-width) solid var(--line); padding-right: var(--text-inset); color: var(--text); }
  .row:first-child { border-top: var(--line-width) solid transparent; }  /* the bar's bottom line sits on this pixel row */
  .row.error { color: var(--color-error); background: color-mix(in srgb, var(--color-error) 9%, var(--panel)); }
  .row.warn { color: var(--color-warning); background: color-mix(in srgb, var(--color-warning) 9%, var(--panel)); }
  .row.debug, .row.note { color: var(--muted); }
  .row.note { padding-left: var(--console-level-width); font-family: var(--font-interface); }
  .level { flex: none; width: var(--console-level-width); height: var(--console-row-height); display: grid; place-items: center; }
  .level iconify-icon { width: var(--font-size-small); height: var(--font-size-small); font-size: var(--font-size-small); }
  .text { flex: 1; min-width: var(--zero); white-space: pre-wrap; overflow-wrap: anywhere; }
  .count { flex: none; align-self: center; margin-left: var(--space-small); min-width: var(--console-row-height); padding: var(--zero) var(--space-small); border-radius: var(--console-row-height);
    background: var(--raised); color: var(--muted); text-align: center; line-height: calc(var(--console-row-height) - 2 * var(--line-width)); }
  .where { flex: none; margin-left: var(--space-medium); color: var(--muted); font: inherit; background: none; border: var(--zero); padding: var(--zero); white-space: nowrap; }
  button.where { cursor: pointer; text-decoration: underline dotted; }
  button.where:hover { color: var(--accent); }
</style>
