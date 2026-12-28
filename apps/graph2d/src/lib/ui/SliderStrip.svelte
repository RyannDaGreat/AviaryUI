<!--
  SliderStrip — the strip under a slider row: minimum, the track, maximum, play/pause and speed. Moving the track writes the
  row's LaTeX (`a=1.5`); the engine then takes its fast path, so dragging redraws without recompiling.
-->
<script>
  import {graph} from "../state/doc.svelte.js";
  import {boundLatex, boundText, parseBound, sliderLatex, sliderStep} from "../state/sliders.js";

  let {item, info, tick, onoptions} = $props();

  const value = $derived.by(() => { tick; return info.sliderValue ?? 0; });
  const min = $derived(parseBound(item.slider.min, -10));
  const max = $derived(parseBound(item.slider.max, 10));
  const step = $derived(sliderStep(min, max, item.slider.step));
  const track = $derived(Math.min(max, Math.max(min, value)));
  const percent = $derived(max > min ? ((track - min) / (max - min)) * 100 : 0);

  /** Command. Writes the slider's new value into its row (one undo step per drag). */
  function setValue(next) {
    graph.update(item.id, {latex: sliderLatex(info.name, next)}, `slider:${item.id}`);
  }
  /** Command. Sets a slider field (min, max, speed, loop, playing) with one undo step. */
  function setSlider(fields) {
    graph.update(item.id, {slider: {...$state.snapshot(item.slider), ...fields}}, `slidermeta:${item.id}`);
  }
</script>

<div class="strip" aria-label="Slider {info.name}">
  <label class="bound"><span class="sr">Minimum</span><input class="plain" value={boundText(item.slider.min)} aria-label="Minimum of {info.name}" onchange={event => setSlider({min: boundLatex(event.currentTarget.value)})} /></label>
  <input
    class="track"
    type="range"
    {min} {max} {step}
    value={track}
    style:--fill="{percent}%"
    aria-label="Value of {info.name}"
    oninput={event => setValue(Number(event.currentTarget.value))}
  />
  <label class="bound"><span class="sr">Maximum</span><input class="plain" value={boundText(item.slider.max)} aria-label="Maximum of {info.name}" onchange={event => setSlider({max: boundLatex(event.currentTarget.value)})} /></label>
  <button class="tool" type="button" aria-pressed={item.slider.playing} aria-label={item.slider.playing ? "Pause" : "Play"} onclick={() => setSlider({playing: !item.slider.playing})}>
    <iconify-icon icon={item.slider.playing ? "mdi:pause" : "mdi:play"}></iconify-icon>
  </button>
  <button class="tool" type="button" aria-label="Slider options" onclick={onoptions}><iconify-icon icon="mdi:tune-variant"></iconify-icon></button>
</div>

<style>
  .strip { display: flex; align-items: center; height: var(--row-tool-size); gap: var(--zero); padding-right: var(--space-small); }
  .sr { position: absolute; width: var(--line-width); height: var(--line-width); overflow: hidden; clip-path: inset(50%); }
  .bound { width: calc(var(--toolbar-height) * 1.3); height: var(--full); display: block; }
  .bound input { text-align: center; color: var(--muted); font-size: var(--font-size-small); }
  .track { flex: 1; min-width: var(--zero); appearance: none; height: var(--row-tool-size); background: transparent; margin: var(--zero); cursor: pointer; }
  .track::-webkit-slider-runnable-track { height: var(--slider-track); background: linear-gradient(to right, var(--accent) var(--fill), var(--line) var(--fill)); }
  .track::-moz-range-track { height: var(--slider-track); background: linear-gradient(to right, var(--accent) var(--fill), var(--line) var(--fill)); }
  .track::-webkit-slider-thumb { appearance: none; width: var(--slider-thumb); height: var(--slider-thumb); margin-top: calc((var(--slider-track) - var(--slider-thumb)) / 2); background: var(--accent); border: var(--dot-ring) solid var(--panel); border-radius: var(--full); }
  .track::-moz-range-thumb { width: var(--slider-thumb); height: var(--slider-thumb); background: var(--accent); border: var(--dot-ring) solid var(--panel); border-radius: var(--full); }
  .track:focus { outline: none; }
  .tool { width: var(--row-tool-size); height: var(--row-tool-size); display: grid; place-items: center; background: transparent; border: var(--zero); color: var(--muted); cursor: pointer; }
  .tool:hover { background: var(--hover); color: var(--text); }
  .tool[aria-pressed="true"] { color: var(--accent); }
</style>
