<!--
  NotesPane — the current slide's speaker notes (plain text), below the canvas: a header bar (Notes, the slide number,
  a word count) over the text. Typing is one undo step per pause.
-->
<script>
  import {app, currentSlide, beginGesture, endGesture} from "../lib/state/app.svelte.js";

  const PAUSE_MS = 1000;  // a pause this long in typing ends one undo step (as in slide text)
  const slide = $derived(currentSlide());
  const words = $derived((slide?.notes ?? "").split(/\s+/).filter(Boolean).length);
  let pauseTimer = null;

  /** Command. End the open typing step. */
  function endTyping() {
    if (pauseTimer === null) return;
    clearTimeout(pauseTimer);
    pauseTimer = null;
    endGesture();
  }

  /** Command. Store the typed notes as part of the typing step. @param {Event} event */
  function input(event) {
    beginGesture("Notes");
    slide.notes = event.currentTarget.value;
    clearTimeout(pauseTimer);
    pauseTimer = setTimeout(endTyping, PAUSE_MS);
  }
</script>

<section class="notes fill-pane" aria-label="Speaker notes">
  <div class="theme-toolbar notes-bar">
    <span class="bar-label title">Notes</span>
    <span class="bar-text">{app.view === "master" ? "Slide master" : `Slide ${app.slideIndex + 1}`}</span>
    <div class="bar-fill"></div>
    <span class="bar-readout" role="status" aria-label="Word count">{words} {words === 1 ? "word" : "words"}</span>
  </div>
  <textarea placeholder="Click to add speaker notes" aria-label="Speaker notes" value={slide?.notes ?? ""} disabled={!slide || app.view === "master"}
    oninput={input} onblur={endTyping}></textarea>
</section>

<style>
  .notes { background: var(--panel); display: flex; flex-direction: column; }
  .title { color: var(--text); }
  textarea { flex: 1; min-height: var(--zero); resize: none; border: 0; outline: none; background: transparent; color: var(--text);
    padding: var(--space-medium) var(--space-large); font-family: var(--font-interface); font-size: var(--notes-font-size); letter-spacing: normal;
    line-height: 1.6; }  /* 1.6: open leading for reading notes aloud at a glance */
  textarea::placeholder { color: var(--muted); }
</style>
