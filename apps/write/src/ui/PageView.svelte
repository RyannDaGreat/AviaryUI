<!--
  PageView — the pages on the desk: page sheets, the editor laid over them, and per page the header, footer and footnotes.
  Creates the Tiptap editor. Print layout shows true pages (pagination.js); draft view is one continuous sheet.
  Double-click a header or footer to edit it; type in a footnote at the foot of its page to edit it.
-->
<script>
  import {onMount, onDestroy, tick} from "svelte";
  import {Editor} from "@tiptap/core";
  import {buildExtensions} from "../lib/editor/extensions.js";
  import {pageGeometry, PAGE_GAP_PX, fillFields} from "../lib/doc/page.js";
  import {styleSet, styleSetVars} from "../lib/doc/styles.js";
  import {docAttr, setDocAttr} from "../lib/editor/document.js";
  import {collectFootnotes} from "../lib/editor/nodes.js";
  import {ed, layout, ui, setEditor} from "../lib/state.svelte.js";

  let {initial, onready = () => {}} = $props();

  const FOOTNOTE_SEPARATOR_PX = 14;  // the rule above a page's footnotes and its spacing (matches .footnotes padding-top)
  const ZOOM_MIN = 0.1, ZOOM_MAX = 5;  // below 10% a page is unreadable dots; above 500% the scaled layer exceeds GPU tile memory
  const DESK_PAD_PX = 32;  // desk visible around the pages when zoomed to fit

  let scroller = $state(), host = $state(), measurer = $state(), stack = $state(), sizer = $state();
  let printing = $state(false);
  let editor = null;
  let editingZone = $state(null);  // {page, zone: 'header'|'footer'} while one is being edited

  const page = $derived((void ed.tick, docAttr(editor, "page")));
  const geometry = $derived(pageGeometry(page, printing ? 0 : PAGE_GAP_PX));
  const draft = $derived(ui.view === "draft" && !printing);
  const pages = $derived(draft ? [{footnotes: []}] : layout.current.pages);
  const stackHeight = $derived(draft ? null : pages.length * geometry.pitch - (printing ? 0 : PAGE_GAP_PX));
  const attrs = $derived((void ed.tick, editor ? editor.state.doc.attrs : null));
  const notes = $derived((void ed.tick, editor ? new Map(collectFootnotes(editor.state.doc).map(note => [note.id, note])) : new Map()));
  const vars = $derived(attrs ? styleSetVars(styleSet(attrs.styleSet)) : "");
  const fields = $derived({pages: pages.length, title: attrs?.title ?? "", author: attrs?.author || ui.author, date: new Date().toLocaleDateString()});

  let heights = new Map();  // footnote text → measured px at the current width and style
  /** Query. Height of a footnote at the foot of a page (measured once per text, width and style). */
  function footnoteHeight(id) {
    const note = editor && collectFootnotes(editor.state.doc).find(entry => entry.id === id);
    if (!note || !measurer) return 0;
    const key = `${note.text}`;
    if (!heights.has(key)) {
      measurer.querySelector(".fn-text").textContent = note.text || " ";
      heights.set(key, measurer.getBoundingClientRect().height / currentScale());
    }
    return heights.get(key);
  }
  /** Query. The page stack's on-screen scale (the zoom factor). */
  function currentScale() { return ui.zoom; }

  $effect(() => { void vars; void geometry.contentWidth; heights = new Map(); });  // style or width changed: re-measure

  onMount(() => {
    editor = new Editor({
      element: host,
      extensions: buildExtensions({
        geometry: () => (ui.view === "draft" && !printing) ? null : geometry,
        footnoteHeight,
        footnoteSeparator: FOOTNOTE_SEPARATOR_PX,
        onLayout: result => { layout.current = result; },
      }),
      content: initial,
      editorProps: {attributes: {spellcheck: String(ui.spellcheck), "aria-label": "Document", lang: "en"}},
      onTransaction: ({transaction}) => {
        ed.tick++;
        if (transaction.docChanged && !transaction.getMeta("pagination")) ui.dirty = true;
        trackCaretPage();
      },
      onSelectionUpdate: () => trackCaretPage(),
    });
    setEditor(editor);
    ed.tick++;
    fit();
    onready(editor);
  });
  onDestroy(() => { editor?.destroy(); setEditor(null); });

  $effect(() => { editor?.view.dom.setAttribute("spellcheck", String(ui.spellcheck)); });
  $effect(() => { void ui.view; editor?.view.dom.dispatchEvent(new CustomEvent("pw-relayout")); });

  /** Command. Scrolling the desk shows another page: the page readout follows the page in the middle of the window. */
  function trackScrollPage() {
    if (draft || !sizer) return;
    const middle = (scroller.scrollTop + scroller.clientHeight / 2 - sizer.offsetTop) / ui.zoom;
    ui.currentPage = Math.min(pages.length, Math.max(1, Math.floor(middle / geometry.pitch) + 1));
  }
  /** Command. Finds which page holds the caret, for the status bar. */
  function trackCaretPage() {
    if (!editor || draft) { ui.currentPage = 1; return; }
    queueMicrotask(() => {
      if (!editor?.view.dom.isConnected) return;
      const coords = editor.view.coordsAtPos(editor.state.selection.head);
      const top = (coords.top - editor.view.dom.getBoundingClientRect().top) / ui.zoom + geometry.top;
      ui.currentPage = Math.min(pages.length, Math.max(1, Math.floor(top / geometry.pitch) + 1));
    });
  }

  /** Command. Applies the zoom mode: fit the page width, or the whole page, into the visible desk. */
  export function fit(mode = ui.zoomMode) {
    if (!scroller) return;
    ui.zoomMode = mode;
    if (mode === "width") ui.zoom = clampZoom((scroller.clientWidth - 2 * DESK_PAD_PX) / geometry.width);
    if (mode === "page") ui.zoom = clampZoom(Math.min((scroller.clientWidth - 2 * DESK_PAD_PX) / geometry.width, (scroller.clientHeight - 2 * DESK_PAD_PX) / geometry.height));
  }
  /** Pure function. Keeps a zoom factor inside the range that renders. @example clampZoom(9) // 5 */
  function clampZoom(value) { return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 100) / 100)); }
  /** Command. Sets the zoom, keeping the point under (x, y) of the desk in place. */
  export function zoomTo(value, anchor = null) {
    const next = clampZoom(value), previous = ui.zoom;
    const box = scroller.getBoundingClientRect();
    const ax = anchor ? anchor.x - box.left : scroller.clientWidth / 2, ay = anchor ? anchor.y - box.top : scroller.clientHeight / 2;
    const docY = (scroller.scrollTop + ay) / previous, docX = (scroller.scrollLeft + ax) / previous;
    ui.zoom = next;
    ui.zoomMode = "custom";
    tick().then(() => { scroller.scrollTop = docY * next - ay; scroller.scrollLeft = docX * next - ax; });
  }
  $effect(() => {
    if (!scroller) return;
    const observer = new ResizeObserver(() => { if (ui.zoomMode !== "custom") fit(); });
    observer.observe(scroller);
    return () => observer.disconnect();
  });
  $effect(() => { void geometry.width; void geometry.height; if (ui.zoomMode !== "custom") fit(); });

  /** Command. Ctrl/Cmd + wheel (and trackpad pinch) zooms about the pointer. */
  function wheel(event) {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    zoomTo(ui.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_RATE), {x: event.clientX, y: event.clientY});
  }
  const WHEEL_ZOOM_RATE = 0.0025;  // one mouse-wheel notch (100) ≈ 22% zoom

  /** Command. A press on paper outside the text column puts the caret on the nearest line, as on paper. */
  function pressPaper(event) {
    if (!editor || event.button !== 0 || event.target.closest(".ProseMirror, .zone, .footnotes, input, button")) return;
    const box = editor.view.dom.getBoundingClientRect();
    const x = Math.min(box.right - 2, Math.max(box.left + 2, event.clientX));
    const y = Math.min(box.bottom - 2, Math.max(box.top + 2, event.clientY));
    const hit = editor.view.posAtCoords({left: x, top: y});
    event.preventDefault();
    editor.chain().focus().setTextSelection(hit ? hit.pos : editor.state.doc.content.size).run();
  }

  /** Command. Prints at true size: lays the pages out with no gaps, prints a static copy of them, restores the screen. */
  export async function print() {
    printing = true;
    await tick();
    editor.view.dom.dispatchEvent(new CustomEvent("pw-relayout"));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const root = Object.assign(document.createElement("div"), {id: "print-root"});
    const copy = stack.cloneNode(true);
    copy.style.transform = "none";
    root.append(copy);
    const size = Object.assign(document.createElement("style"), {textContent: `@page { size: ${geometry.width}px ${geometry.height}px; margin: 0; }`});
    document.head.append(size);
    document.body.append(root);
    try { window.print(); }
    finally {
      root.remove();
      size.remove();
      printing = false;
      await tick();
      editor.view.dom.dispatchEvent(new CustomEvent("pw-relayout"));
    }
  }

  /** Command. Scrolls a document position to the top of the desk. */
  export function reveal(pos) {
    const node = editor.view.nodeDOM(pos);
    const element = node instanceof HTMLElement ? node : editor.view.domAtPos(pos).node.parentElement;
    const top = element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - DESK_PAD_PX;
    scroller.scrollTo({top, behavior: "smooth"});
  }

  /** Command. Scrolls a page (0-based) to the top of the desk. */
  export function revealPage(index) {
    scroller.scrollTo({top: index * geometry.pitch * ui.zoom + DESK_PAD_PX, behavior: "smooth"});
  }

  /** Svelte action: shows `text` in a contenteditable element, except while the user is typing in it. */
  function liveText(node, text) {
    node.textContent = text;
    return {update(next) { if (document.activeElement !== node) node.textContent = next; }};
  }

  /** Command. Footnote text typed at the foot of a page goes into the footnote node (one undo step per pause). */
  function editFootnote(id, element) {
    editor.commands.setFootnoteText(id, element.textContent);
  }

  /** Pure function. Whether a page shows its header and footer. @example showsZones(0, true) // false */
  const showsZones = (index, differentFirst) => !(index === 0 && differentFirst);

  /** Command. Updates one part (left, center, right) of the header or footer template. */
  function setZone(zone, part, value) {
    setDocAttr(editor, zone, {...attrs[zone], [part]: value});
  }
  /** Command. Leaves header or footer editing when focus moves out of it. */
  function leaveZone(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) editingZone = null;
  }
  /** Svelte action: focuses an element when it mounts. */
  const autofocus = (node, on) => { if (on) node.focus(); };
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (Pointer presses on bare paper move the caret; the editor itself handles keys.) -->
<div class="canvas app-scroll" bind:this={scroller} onwheel={wheel} onscroll={trackScrollPage} onpointerdown={pressPaper} style:--desk-pad="{DESK_PAD_PX}px">
  <div class="sizer" bind:this={sizer} style:width="{geometry.width * ui.zoom}px" style:height={draft ? null : `${stackHeight * ui.zoom}px`}>
    <div class="pw-stack pw-doc" class:draft bind:this={stack}
      style="{vars} width: {geometry.width}px; {draft ? '' : `height: ${stackHeight}px;`} transform: scale({ui.zoom}); --page-h: {geometry.height}px; --fn-separator: {FOOTNOTE_SEPARATOR_PX}px;">
      {#if !draft}
        {#each pages as _, index}
          <div class="sheet" style:top="{index * geometry.pitch}px" style:height="{geometry.height}px"></div>
        {/each}
      {/if}
      <div class="host" bind:this={host} style:left="{geometry.left}px" style:top="{geometry.top}px" style:width="{geometry.contentWidth}px"
        style:padding-bottom={draft ? `${geometry.bottom}px` : null}></div>
      {#if !draft && attrs}
        {#each pages as entry, index}
          {#if showsZones(index, attrs.differentFirst)}
            {#each ["header", "footer"] as zone}
              {@const editing = editingZone?.page === index && editingZone.zone === zone}
              <!-- svelte-ignore a11y_no_static_element_interactions (Double-click opens the header or footer for editing; the inputs inside take the keys.) -->
              <div class="zone {zone}" class:editing style:left="{geometry.left}px" style:width="{geometry.contentWidth}px"
                style:top="{index * geometry.pitch + (zone === "header" ? geometry.header : geometry.height - geometry.footer)}px"
                ondblclick={() => { editingZone = {page: index, zone}; }} onfocusout={leaveZone}>
                {#if editing}
                  <span class="zone-label">{zone === "header" ? "Header" : "Footer"} · {"{page}"} {"{pages}"} {"{title}"} {"{date}"}</span>
                  {#each ["left", "center", "right"] as part, at}
                    <input class="part {part}" value={attrs[zone][part]} aria-label="{zone} {part}" placeholder={part}
                      oninput={event => setZone(zone, part, event.currentTarget.value)} use:autofocus={at === 0}
                      onkeydown={event => { if (event.key === "Escape" || event.key === "Enter") { editingZone = null; editor.commands.focus(); } }} />
                  {/each}
                {:else}
                  {#each ["left", "center", "right"] as part}
                    <span class="part {part}">{fillFields(attrs[zone][part], {...fields, page: index + 1})}</span>
                  {/each}
                {/if}
              </div>
            {/each}
          {/if}
          {#if entry.footnotes.length}
            <div class="footnotes" style:left="{geometry.left}px" style:width="{geometry.contentWidth}px" style:top="{index * geometry.pitch + geometry.height - geometry.bottom}px">
              {#each entry.footnotes as id (id)}
                {@const note = notes.get(id)}
                {#if note}
                  <div class="fn"><span class="fn-n">{note.n}</span><span class="fn-text" contenteditable="plaintext-only" role="textbox" tabindex="0" aria-label="Footnote {note.n}"
                    data-footnote-text={id} use:liveText={note.text} oninput={event => editFootnote(id, event.currentTarget)}></span></div>
                {/if}
              {/each}
            </div>
          {/if}
        {/each}
      {/if}
      <div class="footnotes measurer" aria-hidden="true" bind:this={measurer} style:width="{geometry.contentWidth}px"><div class="fn"><span class="fn-n">99</span><span class="fn-text"></span></div></div>
    </div>
  </div>
</div>

<style>
  .canvas { position: relative; flex: 1; min-height: var(--zero); overflow: auto; background: var(--desk); }
  .sizer { position: relative; margin: var(--desk-pad) auto; }
  .pw-stack { position: absolute; left: var(--zero); top: var(--zero); transform-origin: 0 0; }
  .pw-stack.draft { position: relative; background: var(--paper); box-shadow: var(--page-shadow); min-height: var(--page-h); }
  .sheet { position: absolute; left: var(--zero); right: var(--zero); background: var(--paper); box-shadow: var(--page-shadow); }
  .host { position: absolute; }
  .draft .host { position: relative; }
  .zone { position: absolute; display: flex; align-items: baseline; font-size: calc(var(--d-size) * 0.82); color: var(--paper-ink-muted); line-height: 1.3; z-index: 1; min-height: 1.3em; }
  .zone.footer { align-items: flex-end; transform: translateY(-100%); }
  .zone:hover:not(.editing) { outline: 1px dashed color-mix(in srgb, var(--paper-ink-muted) 50%, transparent); outline-offset: 4px; cursor: text; }
  .zone .part { flex: 1; min-width: 0; white-space: pre; overflow: hidden; text-overflow: ellipsis; }
  .zone .center { text-align: center; }
  .zone .right { text-align: right; }
  .zone.editing { outline: 1px dashed #2f6fe4; outline-offset: 4px; gap: 4px; }
  .zone input.part { font: inherit; color: var(--d-ink); background: #eef3fd; border: 0; padding: 1px 3px; outline: none; }
  .zone input.part:focus { background: #dde8fb; }
  .zone-label { position: absolute; left: -4px; top: -22px; font: 600 9px var(--font-interface); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: #fff; background: #2f6fe4; padding: 1px 5px; white-space: nowrap; }
  .zone.footer .zone-label { top: auto; bottom: -22px; }
  .footnotes { position: absolute; transform: translateY(-100%); padding-top: var(--fn-separator); font-size: calc(var(--d-size) * 0.8); line-height: 1.35; color: var(--d-ink); z-index: 1; }
  .footnotes::before { content: ""; position: absolute; left: var(--zero); top: calc(var(--fn-separator) / 2); width: 1.6in; border-top: 1px solid color-mix(in srgb, var(--d-ink) 45%, white); }
  .footnotes.measurer { visibility: hidden; left: var(--zero); top: var(--zero); transform: none; padding-top: var(--zero); }
  .footnotes.measurer::before { display: none; }
  .fn { display: flex; gap: 0.06in; padding-bottom: 2px; }
  .fn-n { flex: none; min-width: 0.14in; font-size: 0.85em; vertical-align: super; color: var(--d-accent); font-variant-numeric: lining-nums; }
  .fn-text { flex: 1; outline: none; white-space: pre-wrap; min-width: 0; }
  .fn-text:focus { background: #eef3fd; }

</style>
