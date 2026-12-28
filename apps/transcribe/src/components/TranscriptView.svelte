<!--
  TranscriptView: the transcript as reading text, one two-column row per segment (start time | text). Click a word to
  seek, double-click (or Enter on the selected word) to edit its segment, arrows move a roving selected word. Shows find
  matches, the playing word, and the live tail of a running job. Fills its parent and scrolls inside. Reads and writes
  the shared `app` state only; no props.
-->
<script module>
  const FOLLOW_BAND_MARGIN = 0.25;  // the top and bottom quarter of the pane count as out of view: following scrolls only then, so it does not jitter
  const MANUAL_SCROLL_GRACE_MS = 3000;  // after the user scrolls by hand, follow mode waits this long before it scrolls again
  const SCROLL_KEYS = new Set(["PageUp", "PageDown", "Home", "End"]);  // keys that scroll the pane by hand
  const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
</script>

<script>
  import {tick, untrack} from "svelte";
  import {app} from "../lib/app.svelte.js";
  import {formatClock, wordIndexAt, segmentText} from "../lib/transcript.js";
  import {wordRuns, groupMatches, segmentOffsets, segmentAt, caretOffset, bandScrollTarget, leadLength, liveTailText} from "./transcriptRuns.js";

  let pane;  // the scrolling element
  let selected = $state(-1);  // roving keyboard word: flat index into app.shownWords, -1 for none
  let lastManualScroll = -Infinity;  // performance.now() of the user's last hand scroll
  let pinned = true;  // the pane is scrolled to its end, so a running job's new text keeps it there
  let editStart = null;  // {id, caret, end} of the edit this view started (the double-clicked word, from caret to end, starts selected)
  let findWasOpen = false;

  const segments = $derived(app.shown.segments);
  const offsets = $derived(segmentOffsets(segments));
  const current = $derived(app.job ? wordIndexAt(app.shownWords, app.currentTime) : app.currentWord);
  const currentSegment = $derived(segmentAt(offsets, current));
  const selectedSegment = $derived(segmentAt(offsets, selected));
  // While a job runs, matches refer to the committed transcript, not the draft shown: none are drawn.
  const matchGroups = $derived(app.job ? new Map() : groupMatches(app.findResult.matches));
  const tail = $derived(app.job ? liveTailText(app.job.provisional ?? [], app.job.partial ?? "") : "");

  /**
   * Query. Scroll behaviour that respects the user's reduced-motion setting.
   *
   * @returns {ScrollBehavior}
   */
  function scrollBehavior() {
    return matchMedia(REDUCED_MOTION).matches ? "auto" : "smooth";
  }

  /**
   * Command. Scrolls the pane so an element sits in the middle, if it lies outside the middle band.
   *
   * @param {Element} element - A word, match or row inside the pane
   */
  function reveal(element) {
    const view = pane.getBoundingClientRect(), box = element.getBoundingClientRect();
    const top = box.top - view.top + pane.scrollTop;
    const target = bandScrollTarget(top, top + box.height, pane.scrollTop, pane.clientHeight, FOLLOW_BAND_MARGIN);
    if (target !== null) pane.scrollTo({top: target, behavior: scrollBehavior()});
  }

  /**
   * Pure function. Length of a word without its leading space and trailing punctuation, so a retyped word keeps its comma.
   *
   * @param {string} text - Word text as stored, e.g. " decayed,"
   * @returns {number}
   *
   * @example wordCoreLength(" decayed,") // => 7
   * @example wordCoreLength("") // => 0
   */
  function wordCoreLength(text) {
    return text.trim().replace(/[^\p{L}\p{N}]+$/u, "").length;
  }

  /**
   * Query. The rendered span of a word.
   *
   * @param {number} index - Flat word index
   * @returns {HTMLElement|null}
   */
  function wordElement(index) {
    return pane.querySelector(`[data-w="${index}"]`);
  }

  /** Command. Records a hand scroll, which pauses follow mode for MANUAL_SCROLL_GRACE_MS. */
  function markManualScroll() {
    lastManualScroll = performance.now();
  }

  /**
   * Command. A press on the pane itself (not its text) is a press on its scroll bar: a hand scroll.
   *
   * @param {PointerEvent} event - Pointer event
   */
  function onPointerDown(event) {
    if (event.target === pane) markManualScroll();
  }

  /** Command. Remembers whether the pane is at its end (read when a running job adds text). */
  function onScroll() {
    pinned = pane.scrollHeight - pane.scrollTop - pane.clientHeight <= pane.clientHeight * FOLLOW_BAND_MARGIN;
  }

  // Follow the spoken word while playing, unless the user is editing or scrolled by hand a moment ago.
  $effect(() => {
    const index = current;
    if (!app.follow || !app.playing || index < 0) return;
    untrack(() => {
      if (app.editingSegment !== null || performance.now() - lastManualScroll < MANUAL_SCROLL_GRACE_MS) return;
      const element = wordElement(index);
      if (element) reveal(element);
    });
  });

  // A running job's new text keeps the pane at its end, if it was there (and playback is not following a word).
  $effect(() => {
    if (!app.job) return;
    void [app.shownWords.length, tail];  // re-run when the draft grows
    untrack(() => { if (app.follow && pinned && !app.playing) pane.scrollTo({top: pane.scrollHeight, behavior: scrollBehavior()}); });
  });

  // The active find match comes into view whenever it changes.
  $effect(() => {
    const active = app.activeMatch;
    if (!app.findOpen || !app.findResult.matches.length) return;
    untrack(() => {
      const mark = pane.querySelector(`mark[data-m="${active}"]`);
      if (mark) reveal(mark);
    });
  });

  // Closing the find bar removes the focused field; focus comes back here instead of being lost.
  $effect(() => {
    const open = app.findOpen;
    if (findWasOpen && !open) tick().then(() => { if (!document.activeElement || document.activeElement === document.body) pane?.focus({preventScroll: true}); });
    findWasOpen = open;
  });

  /**
   * Command. Selects a word (clamped to the transcript), seeks to it and scrolls it into view.
   *
   * @param {number} index - Flat word index
   */
  function selectWord(index) {
    const count = app.shownWords.length;
    if (!count) return;
    selected = Math.max(0, Math.min(index, count - 1));
    app.seekWord(selected);
    wordElement(selected)?.scrollIntoView({block: "nearest", behavior: scrollBehavior()});
  }

  /**
   * Command. Starts editing a segment, with the caret on one of its words.
   *
   * @param {number} segmentIndex - Segment index in app.shown
   * @param {number} wordIndex - Word index within the segment (its length puts the caret at the end)
   */
  function startEdit(segmentIndex, wordIndex) {
    const segment = segments[segmentIndex];
    if (app.job || !segment) return;  // the draft of a running job is not the transcript: it cannot be edited yet
    const caret = caretOffset(segment.words, wordIndex);
    editStart = {id: segment.id, caret, end: caret + wordCoreLength(segment.words[wordIndex]?.text ?? "")};
    app.editingSegment = segment.id;
  }

  /**
   * Command. Ends the edit: commits the text as one undoable step (if changed) or drops it.
   *
   * @param {HTMLTextAreaElement} editor - The segment's textarea
   * @param {boolean} save - Commit instead of cancel
   * @param {boolean} refocus - Give the focus back to the transcript (ended from the keyboard)
   */
  function finishEdit(editor, save, refocus) {
    const id = app.editingSegment;
    if (id === null) return;  // already ended: the blur that follows Escape or Ctrl+Enter
    app.editingSegment = null;
    editStart = null;
    if (save && editor.value !== editor.defaultValue) app.editSegment(id, editor.value);
    if (refocus) pane.focus({preventScroll: true});
  }

  /**
   * Command. Grows a textarea to fit its text, so the segment never scrolls inside itself.
   *
   * @param {HTMLTextAreaElement} editor - Textarea
   */
  function grow(editor) {
    editor.style.height = "auto";
    editor.style.height = `${editor.scrollHeight}px`;
  }

  /**
   * Attachment. Fills a new segment editor with the segment's text, sizes it, focuses it and places the caret.
   * Command: writes the textarea's value, height, focus and selection. Untracked, so a later change to the segment
   * never resets the text being typed.
   *
   * @param {HTMLTextAreaElement} editor - Textarea
   * @param {{id: string, words: object[]}} segment - The segment being edited
   */
  function segmentEditor(editor, segment) {
    untrack(() => {
      editor.defaultValue = segmentText(segment);
      const caret = editStart?.id === segment.id ? editStart.caret : editor.value.length;
      grow(editor);
      editor.focus({preventScroll: true});
      editor.setSelectionRange(caret, editStart?.id === segment.id ? editStart.end : caret);  // the clicked word is selected: typing replaces it
    });
  }

  /**
   * Command. Keys in the segment editor: Ctrl/Cmd+Enter commits, Escape cancels.
   *
   * @param {KeyboardEvent} event - Key event
   */
  function onEditorKeydown(event) {
    if (event.key === "Escape") { event.preventDefault(); finishEdit(event.currentTarget, false, true); }
    else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); finishEdit(event.currentTarget, true, true); }
  }

  /**
   * Query. The flat index of the word under an event, or -1.
   *
   * @param {Event} event - Mouse event inside the pane
   * @returns {number}
   */
  function wordAt(event) {
    const element = event.target.closest?.("[data-w]");
    return element ? Number(element.dataset.w) : -1;
  }

  /**
   * Command. A click on a word seeks to it and selects it (not when the click ended a text selection, for copying).
   *
   * @param {MouseEvent} event - Click
   */
  function onClick(event) {
    const index = wordAt(event);
    if (index < 0 || !getSelection().isCollapsed) return;
    selected = index;
    app.seekWord(index);
  }

  /**
   * Command. A double-click on a segment's text edits it, caret on the clicked word (or at the end between words).
   *
   * @param {MouseEvent} event - Double-click
   */
  function onDoubleClick(event) {
    const index = wordAt(event);
    if (index >= 0) {
      const segmentIndex = segmentAt(offsets, index);
      return startEdit(segmentIndex, index - offsets[segmentIndex]);
    }
    const text = event.target.closest?.("[data-s]");
    if (text) startEdit(Number(text.dataset.s), Infinity);
  }

  /** Command. Focusing the transcript selects the playing word (or the first) so the arrows have a start. */
  function onFocus() {
    if (selected < 0 && app.shownWords.length) selected = Math.max(current, 0);
  }

  /**
   * Command. Keys on the transcript: arrows move the selected word (and seek), Enter edits its segment.
   * Shift+arrows, Space and the other single keys belong to the app's window shortcuts.
   *
   * @param {KeyboardEvent} event - Key event
   */
  function onKeydown(event) {
    if (event.target !== pane) return;  // the segment editor handles its own keys
    if (SCROLL_KEYS.has(event.key)) return markManualScroll();
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const base = selected >= 0 ? selected : Math.max(current, 0);
    const segment = segmentAt(offsets, base);
    const moves = {
      ArrowLeft: () => selectWord(base - 1),
      ArrowRight: () => selectWord(selected >= 0 ? base + 1 : base),
      ArrowUp: () => selectWord(offsets[Math.max(segment - 1, 0)]),
      ArrowDown: () => selectWord(offsets[Math.min(segment + 1, offsets.length - 1)]),
      Enter: () => { if (selected >= 0) startEdit(segment, selected - offsets[segment]); },
    };
    if (!moves[event.key] || !offsets.length) return;
    event.preventDefault();
    moves[event.key]();
  }
</script>

{#snippet parts(list)}{#each list as part, p (p)}{#if part.match < 0}{part.text}{:else}<mark class={["match", {active: part.match === app.activeMatch}]} data-m={part.match}>{part.text}</mark>{/if}{/each}{/snippet}

<div class="transcript" bind:this={pane} role="textbox" aria-readonly="true" aria-multiline="true" aria-label="Transcript" tabindex="0"
  onkeydown={onKeydown} onclick={onClick} ondblclick={onDoubleClick} onfocus={onFocus} onscroll={onScroll}
  onwheel={markManualScroll} ontouchmove={markManualScroll} onpointerdown={onPointerDown}>
  {#if app.sample && !app.job}
    <p class="sample-note">Sample transcript, not yet run. Double-click a word to retype it. Press Transcribe to make a fresh one on your computer; it may read differently.</p>
  {/if}
  {#if !segments.length && !app.job}
    <p class="hint">No transcript yet. Press Transcribe (Ctrl+Enter).</p>
  {/if}
  {#each segments as segment, s (segment.id)}
    {const start = $derived(offsets[s])}
    {const playing = $derived(s === currentSegment ? current - start : -1)}
    {const chosen = $derived(s === selectedSegment ? selected - start : -1)}
    {const ranges = $derived(matchGroups.get(segment.id))}
    {const time = $derived(formatClock(segment.words[0]?.start ?? 0))}
    <div class="row">
      <button class={["time", {current: s === currentSegment}]} type="button" tabindex="-1" aria-label="Seek to {time}"
        onclick={() => { selectWord(start); pane.focus({preventScroll: true}); }}>{time}</button>
      {#if app.editingSegment === segment.id}
        <textarea class="text editor" aria-label="Segment text" {@attach editor => segmentEditor(editor, segment)} oninput={event => grow(event.currentTarget)}
          onkeydown={onEditorKeydown} onblur={event => finishEdit(event.currentTarget, true, false)}></textarea>
      {:else if ranges}
        <div class="text" data-s={s}>{#each wordRuns(segment.words, ranges) as run, w (w)}{@render parts(run.lead)}<span class={["word", {playing: w === playing, selected: w === chosen}]} data-w={start + w}>{@render parts(run.body)}</span>{/each}</div>
      {:else}
        <div class="text" data-s={s}>{#each segment.words as word, w (w)}{word.text.slice(0, leadLength(word.text))}<span class={["word", {playing: w === playing, selected: w === chosen}]} data-w={start + w}>{word.text.trimStart()}</span>{/each}</div>
      {/if}
    </div>
  {/each}
  {#if app.job}
    <div class="row">
      <span class="time" aria-hidden="true"></span>
      <div class="text live">{#if tail}{tail}<span class="caret" aria-hidden="true"></span>{:else}{app.job.live ? "Listening…" : "Transcribing…"}{/if}</div>
    </div>
  {/if}
</div>

<style>
  .transcript {
    --gutter-width: calc(2 * var(--toolbar-step) + var(--line-width));  /* two squares: holds "1:02:03" in the code face, on the bar grid */
    --reading-size: calc(var(--font-size-normal) * 1.25);  /* reading text one step above the chrome's normal size */
    --reading-leading: 1.7;  /* generous line height for long reading */
    --reading-line: calc(var(--reading-size) * var(--reading-leading));  /* one text line: the time button matches it, so it sits on the first line */
    --reading-measure: 70ch;  /* comfortable line length */
    --reading-tracking: normal;  /* the page is tracked for small chrome labels; running prose reads best untracked */
    --segment-gap: var(--space-large);  /* rows are separated by space, not boxes */
    --word-halo: calc(2 * var(--line-width));  /* highlight fills reach past the glyphs without moving the text */
    --word-radius: calc(2 * var(--line-width));
    --edit-ring-offset: var(--space-small);  /* the editor's outline sits off the text, inside the pane padding */
    --find-fill: #ffe14d;  /* themes/requirements.md: "Find matches are bold black on yellow" (rec. 2026-10-11) */
    --find-ink: #000000;  /* same rule */
    --find-weight: bold;  /* same rule */
    --find-active-ring: calc(2 * var(--line-width));  /* the active match: a ring in the accent around the yellow */
    --caret-width: 0.5em;  /* a block caret half a letter wide */
    --caret-height: 1em;
    --caret-blink: 1.06s;  /* a common text caret's blink period */
    flex: 1; min-height: var(--zero); overflow-y: auto; outline: none;  /* focus shows as the selected word's outline, not a pane ring */
    display: flex; flex-direction: column; gap: var(--segment-gap); padding: var(--space-large);
  }
  .row { display: grid; grid-template-columns: var(--gutter-width) minmax(var(--zero), var(--reading-measure)); column-gap: var(--space-medium); align-items: start; }
  .time {
    justify-self: end; height: var(--reading-line); display: flex; align-items: center; padding: var(--zero) var(--space-small); border: var(--line-width) solid transparent;
    border-radius: var(--word-radius); background: none; color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: var(--zero);
  }
  button.time { cursor: pointer; }
  button.time:is(:hover, :focus) { background: var(--hover); color: var(--text); border-color: var(--strong-line); outline: none; }  /* hover and focus frame all four edges, like every control */
  .time.current { color: var(--accent); }
  .text {
    display: block; width: var(--full); margin: var(--zero); padding: var(--zero); border: var(--zero);
    font-family: var(--font-interface); font-size: var(--reading-size); line-height: var(--reading-leading); letter-spacing: var(--reading-tracking);
    color: var(--text); overflow-wrap: break-word;
  }
  .editor { resize: none; overflow: hidden; background: var(--panel); outline: var(--line-width) solid var(--accent); outline-offset: var(--edit-ring-offset); border-radius: var(--zero); }
  .word { cursor: pointer; border-radius: var(--word-radius); }
  .word:hover { background: var(--hover); box-shadow: var(--zero) var(--zero) var(--zero) var(--word-halo) var(--hover); }
  .word.playing { background: var(--accent); color: var(--accent-contrast); box-shadow: var(--zero) var(--zero) var(--zero) var(--word-halo) var(--accent); }
  .transcript:focus .word.selected { outline: var(--line-width) solid var(--strong-line); outline-offset: var(--word-halo); }
  .match { background: var(--find-fill); color: var(--find-ink); font-weight: var(--find-weight); }
  .match.active { outline: var(--find-active-ring) solid var(--accent); }
  .live { color: var(--muted); font-style: italic; }
  .caret { display: inline-block; width: var(--caret-width); height: var(--caret-height); vertical-align: text-bottom; background: var(--muted); animation: blink var(--caret-blink) steps(1) infinite; }
  .sample-note { margin: var(--zero); padding: var(--space-medium); border: var(--line-width) dashed var(--strong-line); color: var(--muted); font-size: var(--font-size-small); }
  .hint { margin: auto; color: var(--muted); }
  @keyframes blink { 50% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .caret { animation: none; } }
</style>
