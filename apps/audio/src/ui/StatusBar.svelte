<script>
  /**
   * The bottom bar: the selection fields (start, end, length; type a time to set them), the display units, the status or
   * error message, and the project's rate and track count. The bar keeps its layout in every state.
   */
  import {session} from "../state.svelte.js";
  import * as act from "../actions.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {parseTime, showTime} from "../audio/timecode.js";

  const UNITS = [{value: "time", label: "Time"}, {value: "samples", label: "Samples"}];
  const shown = $derived({start: session.selection.start, end: session.selection.end, length: session.selection.end - session.selection.start});

  /** Command. Applies a typed selection field; text that is not a time puts the old value back, and a valid one is rewritten in the display format. */
  function commit(field, event) {
    const samples = parseTime(event.currentTarget.value, session.rate, session.units);
    if (samples === null) { event.currentTarget.value = showTime(shown[field], session.rate, session.units); session.status = "Type a time such as 1:23.5, or seconds"; return; }
    const {start, end} = session.selection;
    if (field === "start") act.setRange(samples, Math.max(end, samples));
    else if (field === "end") act.setRange(Math.min(start, samples), samples);
    else act.setRange(start, start + samples);
    event.currentTarget.value = showTime(shown[field], session.rate, session.units);  // show the canonical text even when the value did not change (typed "1" becomes 0:01.000)
  }
  const fields = [["start", "Start"], ["end", "End"], ["length", "Length"]];
</script>

<div class="theme-toolbar" aria-label="Status bar">
  {#each fields as [field, label]}
    <label class="joined-control bar-input sq-5"><span>{label}</span><input value={showTime(shown[field], session.rate, session.units)} aria-label="Selection {label.toLowerCase()}" onchange={event => commit(field, event)} onkeydown={event => { event.stopPropagation(); if (event.key === "Enter") event.currentTarget.blur(); }} /></label>
  {/each}
  <div class="bar-slot sq-3"><Dropdown items={UNITS} value={session.units} ariaLabel="Position units" onchange={value => { session.units = value; }} /></div>
  <span class="bar-text bar-fill message" class:error={session.error} role="status">
    {#if session.busy}<iconify-icon icon="mdi:loading" class="spin"></iconify-icon>{session.busy}…{:else}{session.error || session.status}{/if}
  </span>
  <button class="theme-control icon-button" type="button" aria-label="Clear message" title="Clear message" disabled={!session.error} onclick={() => { session.error = ""; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
  <span class="joined-control bar-readout sq-5" role="status">{session.rate / 1000} kHz · {session.project.tracks.length} {session.project.tracks.length === 1 ? "track" : "tracks"}</span>
</div>

<style>
  .message { gap: var(--space-small); }
  .error { color: var(--color-error); }
  .spin { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
