<script>
  /**
   * The export dialog: choose a format (square tiles), its options, whether to export everything or the selection, and
   * the file name; then Export asks where to save and writes the mix. A track's menu opens it for that one track.
   */
  import {session} from "../state.svelte.js";
  import * as act from "../actions.js";
  import {EXPORT_FORMATS, formatSupported, resolveOptions} from "../audio/io/formats.js";
  import {projectLength, formatTime} from "../audio/model.js";
  import {squares} from "../aviary/bar/squares.js";
  import Modal from "../aviary/svelte/Modal.svelte";
  import ParamForm from "./ParamForm.svelte";
  import {estimateBytes, sizeText} from "./pure.js";

  const FORMAT_ICONS = {wav: "mdi:waveform", flac: "mdi:file-music-outline", mp3: "mdi:music-note", ogg: "mdi:music-clef-treble", webm: "mdi:web"};
  let modal = $state(), format = $state("wav16"), values = $state({}), range = $state("all"), name = $state(""), supported = $state({"webm-opus": true});

  const current = $derived(EXPORT_FORMATS.find(each => each.id === format));
  const defaults = $derived(Object.fromEntries(current.options.map(option => [option.key, option.default])));
  const merged = $derived({...defaults, ...values});
  const track = $derived(session.project.tracks.find(each => each.id === session.dialog?.trackId));
  const ranged = $derived(range === "selection" && session.hasSelection);
  const samples = $derived(ranged ? session.selection.end - session.selection.start : projectLength(session.project));
  const seconds = $derived(samples / session.rate);

  /** Pure function. A format's name and detail for its tile. @example split("WAV 24-bit") // ["WAV", "24-bit"] */
  const split = label => { const [first, ...rest] = label.split(" "); return [first, rest.join(" ")]; };

  $effect(() => {
    if (session.dialog?.name !== "export") return;
    name = track?.name ?? session.project.name;
    range = session.hasSelection ? "selection" : "all";
    modal.open();
  });
  $effect(() => { for (const each of EXPORT_FORMATS) formatSupported(each.id).then(ok => { supported = {...supported, [each.id]: ok}; }); });

  /** Command. Starts the export (the save picker opens in this click, before any slow work). */
  function run() {
    act.exportAudio({format: current, options: resolveOptions(current, merged), range: ranged ? "selection" : "all", trackId: track?.id, name: name.trim() || "export"});
    modal.close();
  }
</script>

<Modal bind:this={modal} title="Export audio" class="fit" onclose={() => { session.dialog = null; }}>
  <div class="tiles" role="radiogroup" aria-label="Format">
    {#each EXPORT_FORMATS as each}
      {@const [title, detail] = split(each.label)}
      <button class="theme-control tile" class:active={format === each.id} type="button" role="radio" aria-checked={format === each.id} disabled={supported[each.id] === false}
        title={supported[each.id] === false ? "Needs a secure page (https)" : undefined} onclick={() => { format = each.id; values = {}; }}>
        <iconify-icon icon={FORMAT_ICONS[each.ext]}></iconify-icon><span class="t">{title}</span><span class="d">{detail || (each.lossless ? "" : "lossy")}</span>
      </button>
    {/each}
  </div>
  <div class="form">
    <div class="theme-toolbar">
      <span class="joined-control bar-label sq-3">Range</span>
      <button class="theme-control theme-tab sq-3" class:active={!ranged} type="button" onclick={() => { range = "all"; }}>{track ? "Track" : "Everything"}</button>
      <button class="theme-control theme-tab sq-3" class:active={ranged} type="button" disabled={!session.hasSelection} onclick={() => { range = "selection"; }}>Selection</button>
      <span class="bar-fill"></span>
      <span class="joined-control bar-readout sq-4">{formatTime(samples, session.rate)}</span>
    </div>
    <ParamForm params={current.options} values={merged} onchange={(key, value) => { values = {...values, [key]: value}; }} />
    <div class="theme-toolbar">
      <span class="joined-control bar-label sq-3">Name</span>
      <input class="theme-control bar-fill" bind:value={name} aria-label="File name" onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") run(); }} />
      <span class="joined-control bar-readout sq-3">.{current.ext}</span>
    </div>
  </div>
  <p class="size">{track ? `Track “${track.name}” · ` : ""}About {sizeText(estimateBytes(current, resolveOptions(current, merged), seconds, session.rate))} · {session.rate / 1000} kHz stereo{current.lossless ? ", lossless" : ""}</p>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={samples < 1} onclick={run}>Export</button>{/snippet}
</Modal>

<style>
  .form input.theme-control { background: var(--panel); padding: var(--zero) var(--text-inset); font-family: var(--font-interface); font-size: var(--font-size-normal); }
  .tiles { display: flex; flex-wrap: wrap; gap: var(--space-large); margin-bottom: var(--space-large); }
  .tile { width: var(--tile-size); height: var(--tile-size); flex-direction: column; justify-content: center; gap: var(--zero); border: var(--line-width) solid var(--line); }
  .tile iconify-icon { color: var(--accent); margin-bottom: var(--space-small); }
  .tile .t { font-family: var(--font-label); }
  .tile .d { color: var(--muted); text-transform: none; font-size: var(--font-size-small); letter-spacing: normal; min-height: 1.4em; }
  .tile.active { border-color: var(--accent); }
  .form :global(.theme-toolbar) { box-shadow: inset var(--zero) var(--line-width) var(--line), inset var(--zero) calc(-1 * var(--line-width)) var(--line), inset var(--line-width) var(--zero) var(--line), inset calc(-1 * var(--line-width)) var(--zero) var(--line); }
  .size { margin: var(--space-medium) var(--zero) var(--zero); min-height: 1.5em; color: var(--muted); font-size: var(--font-size-small); letter-spacing: normal; }
</style>
