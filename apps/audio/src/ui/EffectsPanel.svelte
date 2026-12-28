<script>
  /**
   * The Effects tab: pick an effect or a generator (they share one list), set its parameters, Preview (plays the result
   * without changing the project) and Apply (one undo step). Works on the selected tracks over the selection, or over the
   * whole clips when only a cursor is set. Parameters are remembered per effect.
   */
  import {session} from "../state.svelte.js";
  import * as act from "../actions.js";
  import {EFFECTS} from "../audio/dsp/effects.js";
  import {GENERATORS} from "../audio/dsp/generators.js";
  import {formatTime, clipSpan} from "../audio/model.js";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {PRESETS} from "../audio/dsp/presets.js";
  import Menu from "./Menu.svelte";
  import ParamForm from "./ParamForm.svelte";
  import EqCurve from "./EqCurve.svelte";

  const MAX_GENERATE_SECONDS = 600;  // the slider's end only: a typed duration may be longer (ParamForm passes typed values as typed)
  const DURATION = {key: "duration", label: "Duration", type: "number", default: 2, min: 0.001, max: MAX_GENERATE_SECONDS, step: 0.001, unit: "s"};
  /** What each effect does, one sentence: it fills the panel below the settings, which would otherwise be empty. */
  const ABOUT = {
    amplify: "Makes the selection louder or quieter by a fixed number of decibels.",
    normalize: "Scales the selection so its loudest peak sits at the chosen level.",
    reverse: "Plays the selection backwards.",
    invert: "Flips the waveform upside down. Silent on its own; cancels against the original.",
    autoduck: "Lowers this track whenever another track (a voice) is loud, then lets it back up.",
    fadein: "Rises from silence to full level across the selection.",
    fadeout: "Falls from full level to silence across the selection.",
    equalizer: "Ten bands from 31 Hz to 16 kHz. Drag a slider up to boost, down to cut.",
    highpass: "Removes everything below the cutoff: rumble, wind, handling noise.",
    lowpass: "Removes everything above the cutoff: hiss, harshness.",
    notch: "Cuts a narrow band and its harmonics. Set 50 or 60 Hz to remove mains hum.",
    basstreble: "Tilts the low and high ends of the spectrum up or down.",
    compressor: "Turns loud parts down, so the level is more even. Raise makeup to bring it back up.",
    limiter: "Stops peaks from passing the ceiling, with a short look-ahead so nothing clips.",
    gate: "Turns the sound down between words or notes, to hide steady background noise.",
    noisereduction: "Select a stretch with only noise, press Get profile, then select the audio and Apply.",
    clickremoval: "Finds short pops and clicks and mends them from the audio around them.",
    dcoffset: "Centres the waveform on zero, removing a constant offset.",
    reverb: "Adds the sound of a room: early reflections and a smooth tail.",
    echo: "Repeats the sound after a delay, fading each repeat.",
    pitch: "Changes the pitch without changing the length.",
    tempo: "Changes the speed without changing the pitch. The selection gets shorter or longer.",
    speed: "Changes speed and pitch together, like a tape. The selection gets shorter or longer.",
    tone: "A pure tone, as a sine, square, triangle or sawtooth. Fills the selection, or the duration below at the cursor.",
    chirp: "A tone that sweeps from one frequency to another.",
    noise: "White, pink or brown noise.",
    dtmf: "The tones of a telephone keypad.",
    silence: "Silence, to fill a gap or make room.",
  };

  const CURVED = ["equalizer", "highpass", "lowpass", "notch", "basstreble"];  // effects that are filters: they show their frequency response
  const CATALOG = [...EFFECTS, ...GENERATORS];
  const item = $derived(CATALOG.find(each => each.id === session.effectId) ?? EFFECTS[0]);
  const generate = $derived(GENERATORS.includes(item));
  const params = $derived(generate && item.id !== "silence" ? [...item.params, DURATION] : generate ? [DURATION] : item.params);
  const defaults = $derived(Object.fromEntries(params.map(param => [param.key, param.default])));
  const values = $derived({...defaults, ...session.params[item.id]});
  const choices = CATALOG.map(each => ({value: each.id, label: GENERATORS.includes(each) ? `Generate ${each.name}` : each.name}));
  const tracks = $derived(session.project.tracks.filter(track => session.selection.tracks.includes(track.id)));
  const range = $derived.by(() => {
    const {start, end} = session.selection;
    if (end > start) return {start, end};
    const spans = tracks.map(track => clipSpan(track, 0, Infinity)).filter(Boolean);
    return spans.length ? {start: Math.min(...spans.map(span => span.from)), end: Math.max(...spans.map(span => span.to))} : null;
  });
  const target = $derived(!tracks.length ? "Select a track first" : !range && !generate ? "Select audio first"
    : generate ? (session.hasSelection ? `Fills ${formatTime(session.selection.end - session.selection.start, session.rate)} of ${tracks[0].name}` : `Inserts at the cursor in ${tracks[0].name}`)
    : `${tracks.length === 1 ? tracks[0].name : `${tracks.length} tracks`} · ${formatTime(range.start, session.rate)} to ${formatTime(range.end, session.rate)}`);
  const ready = $derived(generate || (tracks.length > 0 && range !== null));

  /** Command. Remembers one parameter of the current effect. */
  const set = (key, value) => { session.params = {...session.params, [item.id]: {...values, [key]: value}}; };
  const presets = $derived((PRESETS[item.id] ?? []).map(preset => ({value: preset.name, label: preset.name, run: () => { session.params = {...session.params, [item.id]: {...defaults, ...preset.params}}; }})));
  const presetMenu = $derived(presets.length ? presets : [{value: "none", label: "No presets for this effect", disabled: true, run: () => {}}]);
  /** Command. Picks another effect or generator. */
  const pick = id => { session.effectId = id; };
  /** Command. Applies the effect (or inserts the generated audio). */
  const apply = () => generate ? act.generate(item, values) : act.applyEffect(item, values);
</script>

<div class="panel">
  <div class="theme-toolbar">
    <span class="joined-control bar-label sq-3">Effect</span>
    <div class="bar-slot bar-fill"><SearchableDropdown label="Effect" items={choices} value={item.id} searchPlaceholder="Find effect or generator" onchange={pick} /></div>
  </div>
  <div class="theme-toolbar">
    <span class="joined-control bar-label sq-3">Preset</span>
    <Menu label="Choose a preset" items={presetMenu} fill squares={9} />
  </div>
  <div class="theme-toolbar"><span class="bar-text" class:warn={!ready} role="status">{target}</span></div>
  <div class="body">
    {#if CURVED.includes(item.id)}<EqCurve kind={item.id} {values} />{/if}
    {#if !params.length}<div class="theme-toolbar"><span class="bar-text">No settings</span></div>{/if}
    <ParamForm {params} {values} onchange={set} oninput={set} />
    <p class="about">{ABOUT[item.id]}</p>
  </div>
  <div class="theme-toolbar footer">
    <button class="theme-control icon-button" type="button" title="Reset settings" aria-label="Reset settings" onclick={() => { session.params = {...session.params, [item.id]: undefined}; }}><iconify-icon icon="mdi:restore"></iconify-icon></button>
    {#if item.id === "noisereduction"}
      <button class="theme-control sq-4" type="button" title="Learn the noise from the selection" onclick={act.captureNoiseProfile}>{session.noiseProfile ? "New profile" : "Get profile"}</button>
    {/if}
    <div class="bar-fill"></div>
    {#if !generate}<button class="theme-control sq-3" type="button" data-preview-effect disabled={!ready} title="Shift+Enter" onclick={() => act.previewEffect(item, values)}><iconify-icon icon="mdi:play"></iconify-icon>Preview</button>{/if}
    <button class="theme-control bar-primary sq-3" type="button" data-apply-effect disabled={!ready} title="Ctrl+Enter" onclick={apply}>{generate ? "Insert" : "Apply"}</button>
  </div>
</div>

<style>
  .panel { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); }
  .body { flex: 1; min-height: var(--zero); overflow: hidden auto; margin-top: calc(-1 * var(--line-width)); }
  .body :global(.theme-toolbar:first-child) { margin-top: var(--zero); }
  .footer { margin-top: calc(-1 * var(--line-width)); }
  .warn { color: var(--color-error); }
  .about { margin: var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; letter-spacing: normal; }
</style>
