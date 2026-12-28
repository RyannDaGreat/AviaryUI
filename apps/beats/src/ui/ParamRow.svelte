<!--
  ParamRow: a full-width row for a parameter with a long value: a sample (kit sounds and the project's own samples) or a
  mixer track (a sidechain source, or "Own input"). A label, then a searchable menu.
  Props: spec, params (live object holding the value), ownerTrackId (mixer track the parameter belongs to, excluded from track lists, or null).
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {app, edit} from "../state/app.svelte.js";
  import {KIT_SAMPLES} from "../model/specs.js";

  let {spec, params, ownerTrackId = null} = $props();

  /** Value of "no track": the effect listens to its own input. */
  const OWN_INPUT = "";

  /**
   * Pure function. A kit sample id as readable text.
   *
   * Examples:
   *     >>> titleCase("kick-909")  // "Kick 909"
   */
  const titleCase = id => id.replace(/-/g, " ").replace(/^./, letter => letter.toUpperCase());

  const items = $derived(spec.kind === "sample"
    ? [...KIT_SAMPLES.map(sample => ({value: sample, label: titleCase(sample)})), ...Object.entries(app.project.samples).map(([id, each]) => ({value: `user:${id}`, label: each.name}))]
    : [{value: OWN_INPUT, label: "Own input"}, ...app.project.mixer.filter(track => track.id !== ownerTrackId).map(track => ({value: track.id, label: track.name}))]);
</script>

<div class="theme-toolbar row">
  <span class="bar-label joined-control sq-2">{spec.label}</span>
  <div class="bar-slot grow"><SearchableDropdown label={spec.label} {items} value={params[spec.key]} searchPlaceholder={`Find ${spec.kind}`} onchange={value => edit(() => { params[spec.key] = value; })} /></div>
</div>

<style>
  .grow { flex: 1; min-width: var(--zero); }
</style>
