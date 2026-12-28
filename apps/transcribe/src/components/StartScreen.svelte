<!--
  StartScreen: what the window shows before any recording is open. The demos as tiles (each opens with a ready
  transcript), then Open and Record, and a line on where the model runs.
-->
<script>
  import {app} from "../lib/app.svelte.js";
  import {languageName} from "../lib/languages.js";
  import {formatClock} from "../lib/transcript.js";

  let {demos, onDemo, onOpen, onRecord} = $props();

  const KIND_ICONS = {video: "mdi:movie-open-outline", audio: "mdi:waveform"};
</script>

<div class="start" aria-label="Start">
  <div class="column">
    <h1 class="lead">Speech to text that never leaves your computer.</h1>
    <p class="sub">Whisper runs here, in this page: on your graphics card when the browser allows it, else on the processor. Nothing is uploaded.</p>

    <h2 class="section">Demos</h2>
    <div class="tiles demo-tiles">
      {#each demos as demo (demo.id)}
        <button class="tile theme-control" type="button" onclick={() => onDemo(demo.id)}>
          <span class="tile-head"><iconify-icon icon={KIND_ICONS[demo.kind] ?? KIND_ICONS.audio}></iconify-icon><span class="tile-title">{demo.title}</span></span>
          <span class="tile-text">{demo.description}</span>
          <span class="tile-meta">{languageName(demo.language)} · {formatClock(demo.duration)} · {demo.speaker}{demo.year ? `, ${demo.year}` : ""}</span>
        </button>
      {/each}
    </div>

    <h2 class="section">Your own</h2>
    <div class="tiles own-tiles">
      <button class="tile small theme-control" type="button" onclick={onOpen}>
        <span class="tile-head"><iconify-icon icon="mdi:folder-open-outline"></iconify-icon><span class="tile-title">Open a file</span></span>
        <span class="tile-text">Audio or video, or drop it anywhere. Ctrl+O</span>
      </button>
      <button class="tile small theme-control" type="button" onclick={onRecord}>
        <span class="tile-head"><iconify-icon icon="mdi:microphone"></iconify-icon><span class="tile-title">Record</span></span>
        <span class="tile-text">Live text while you speak. R</span>
      </button>
      <button class="tile small theme-control" type="button" disabled={app.transcriber.status !== "idle"} onclick={() => app.transcriber.load(app.devicePreference).catch(error => app.notify(error.message, "error"))}>
        <span class="tile-head"><iconify-icon icon="mdi:download-outline"></iconify-icon><span class="tile-title">{app.transcriber.status === "ready" ? `Model ready: ${app.transcriber.device}` : app.transcriber.status === "loading" ? "Loading model…" : "Load the model now"}</span></span>
        <span class="tile-text">Whisper base, bundled with this site. It loads once, then works offline.</span>
      </button>
    </div>
  </div>
</div>

<style>
  .start {
    --tile-width: calc(8 * var(--toolbar-step) + var(--line-width));  /* eight squares: a title and two lines of text */
    --tile-step: calc(8 * var(--toolbar-step));  /* a tile less the line it shares with the next */
    --tile-height: calc(3 * var(--toolbar-step) + var(--line-width));
    --small-tile-height: calc(2 * var(--toolbar-step) + var(--line-width));
    --column-width: calc(3 * var(--tile-width) - var(--line-width));  /* three tiles sharing their seams, plus the grid's one-line inset */
    --lead-size: calc(2 * var(--font-size-normal));
    position: absolute; inset: var(--zero); overflow: auto; background: var(--background);
  }
  .column { width: min(var(--column-width), calc(var(--full) - 2 * var(--space-large))); margin: var(--zero) auto; padding: var(--space-large) var(--zero); }
  .lead { margin: var(--space-large) var(--zero) var(--space-small); font-family: var(--font-interface); font-weight: normal; font-size: var(--lead-size); letter-spacing: normal; color: var(--text); }
  .sub { margin: var(--zero) var(--zero) var(--space-large); color: var(--muted); max-width: var(--column-width); }
  .section { margin: var(--space-large) var(--zero) var(--space-small); font-family: var(--font-label); font-weight: normal; font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, var(--tile-step)); padding-left: var(--line-width); padding-top: var(--line-width); }  /* each track is a tile less its shared line (tiles overlap by one line); the padding keeps the first row and column's outer lines inside */
  :global(:root body) .tile { position: relative; display: flex; flex-direction: column; align-items: stretch; justify-content: space-between; gap: var(--space-small);
    width: var(--tile-width); height: var(--tile-height); margin: calc(-1 * var(--line-width)) var(--zero) var(--zero) calc(-1 * var(--line-width)); padding: var(--space-medium);
    border: var(--line-width) solid var(--line); border-radius: var(--zero); text-align: left; text-transform: none; letter-spacing: normal; font-family: var(--font-interface); font-size: var(--font-size-normal); }
  :global(:root body) .tile:is(:hover, :focus):not(:disabled) { z-index: var(--sticky-layer); border-color: var(--strong-line); }
  :global(:root body) .tile.small { height: var(--small-tile-height); }
  .tile-head { display: flex; align-items: center; gap: var(--space-small); color: var(--text); }
  .tile-head iconify-icon { color: var(--accent); transform: none; }
  .tile-title { font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-size: var(--font-size-small); }
  .tile-text { flex: 1; color: var(--muted); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  .tile-meta { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
