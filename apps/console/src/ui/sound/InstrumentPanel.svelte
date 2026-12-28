<!--
  InstrumentPanel: the tracker's instrument column. The 16 instruments as a 4x4 block (the selected one is what note
  entry writes), its name, its wave, its envelope drawn as a graph, and a slider row per setting (attack, decay,
  sustain, release, volume, vibrato depth and speed, pitch sweep) above the envelope graph, which takes the column's
  free height. The play button sounds a test note while held.
-->
<script>
  import {onMount} from "svelte";
  import SquareGrid from "./SquareGrid.svelte";
  import Slider from "./Slider.svelte";
  import Glyph from "./Glyph.svelte";
  import {app, getCart} from "../../state.svelte.js";
  import {checkpoint} from "../../history.js";
  import {WAVES, WAVE_SHORT, INSTRUMENT_COUNT} from "../../machine/spec.js";
  import {audio} from "../../sound.js";
  import {fitCanvas, themeColours, onThemeChange} from "../gfx/render.js";
  import {WAVE_GLYPHS, WAVE_COLOURS} from "./glyphs.js";
  import {editMusic, musicChanged} from "./music.js";

  const LEVEL = 15;  // instrument settings are 0..15 (spec)
  const SLIDERS = [
    {key: "attack", label: "Attack", min: 0, max: LEVEL},
    {key: "decay", label: "Decay", min: 0, max: LEVEL},
    {key: "sustain", label: "Sustain", min: 0, max: LEVEL},
    {key: "release", label: "Release", min: 0, max: LEVEL},
    {key: "volume", label: "Volume", min: 0, max: LEVEL},
    {key: "vibrato", label: "Vibrato", title: "Vibrato depth", min: 0, max: LEVEL},
    {key: "vibratoSpeed", label: "Vib speed", title: "Vibrato speed", min: 0, max: LEVEL},
    {key: "sweep", label: "Sweep", title: "Pitch sweep", min: -8, max: 7},
  ];
  const TEST_CHANNEL = 0;
  const TEST_MIDI = 60;  // C4
  const TEST_TICKS = 60;  // a key press plays half a second
  const HOLD_UNITS = 4;  // the graph's sustain plateau, in the units of one attack / decay / release step
  const FILL_ALPHA = 0.25;
  const GRAPH_PAD = 2;  // px above the graph's full-volume level, so its one-pixel stroke is not cut by the top edge
  const INDICES = Array.from({length: INSTRUMENT_COUNT}, (_, i) => i);

  let graph = $state(), graphW = $state(0), graphH = $state(0);
  let colours = $state(themeColours());

  const inst = $derived((void app.rev.music, void app.cartRev, {...getCart().instruments[app.selectedInstrument]}));
  const names = $derived((void app.rev.music, void app.cartRev, getCart().instruments.map(entry => entry.name)));  // the grid's tooltips: read here so a rename refreshes them
  const waves = $derived((void app.rev.music, void app.cartRev, getCart().instruments.map(entry => entry.wave)));

  onMount(() => onThemeChange(() => { colours = themeColours(); }));
  $effect(() => { if (graph && graphW) drawEnvelope(inst, graphW, graphH, colours); });

  /**
   * Pure function. The envelope as graph points: attack up to the volume, decay to the sustain level, a plateau, release
   * to silence. Each phase is as wide as its setting + 1 (so 0 still shows), the plateau HOLD_UNITS.
   *
   * @param {{attack:number, decay:number, sustain:number, release:number, volume:number}} entry
   * @param {number} w
   * @param {number} h
   * @returns {number[][]} [x, y] points, y down
   *
   * @example envelopePoints({attack: 0, decay: 0, sustain: 15, release: 0, volume: 15}, 70, 15)[1] // [10, 0]
   */
  function envelopePoints({attack, decay, sustain, release, volume}, w, h) {
    const widths = [attack + 1, decay + 1, HOLD_UNITS, release + 1], total = widths.reduce((a, b) => a + b), unit = w / total;
    const peak = h - volume / LEVEL * h, held = h - volume / LEVEL * sustain / LEVEL * h;
    const x = widths.map((_, i) => widths.slice(0, i + 1).reduce((a, b) => a + b) * unit);
    return [[0, h], [x[0], peak], [x[1], held], [x[2], held], [x[3], h]];
  }

  /** Command. Draws the envelope graph. */
  function drawEnvelope(entry, w, h, theme) {
    const {context} = fitCanvas(graph, w, h);
    context.fillStyle = theme.canvas;
    context.fillRect(0, 0, w, h);
    const points = envelopePoints(entry, w, h - GRAPH_PAD).map(([x, y]) => [x, y + GRAPH_PAD]);  // the peak's stroke stays inside the top edge
    const path = new Path2D(points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(""));
    context.globalAlpha = FILL_ALPHA;
    context.fillStyle = theme.accent;
    context.fill(path);
    context.globalAlpha = 1;
    context.strokeStyle = theme.accent;
    context.lineWidth = 1;
    context.stroke(path);
  }

  /** Command. Sets one setting of the selected instrument (the slider's gesture already made the undo step). */
  function set(key, value) {
    getCart().instruments[app.selectedInstrument][key] = value;
    musicChanged();
  }

  /** Command. Starts a held test note. */
  function testDown(event) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    audio.playNote(TEST_CHANNEL, TEST_MIDI, app.selectedInstrument, 0);
  }

  /** Pure function. One hex digit. @example hex1(11) // "B" */
  const hex1 = value => value.toString(16).toUpperCase();
</script>

<div class="instrument-column">
  <div class="theme-toolbar framed" aria-label="Instrument bar">
    <span class="bar-label">Instrument</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Test note (hold)" onpointerdown={testDown}
      onpointerup={() => audio.releaseNote(TEST_CHANNEL)} onpointercancel={() => audio.releaseNote(TEST_CHANNEL)}
      onkeydown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); audio.playNote(TEST_CHANNEL, TEST_MIDI, app.selectedInstrument, TEST_TICKS); } }}><iconify-icon icon="mdi:play"></iconify-icon></button>
  </div>
  <div class="stacked"><SquareGrid items={INDICES} selected={app.selectedInstrument} label="Instruments" title={index => names[index]} onpick={index => { app.selectedInstrument = index; }}>
    {#snippet cell(index)}<Glyph glyph={WAVE_GLYPHS[waves[index]]} colour={WAVE_COLOURS[waves[index]]} />{hex1(index)}{/snippet}
  </SquareGrid></div>
  <div class="theme-toolbar framed stacked" aria-label="Instrument name bar">
    <label class="bar-field" title="Instrument name"><input type="text" value={inst.name} aria-label="Instrument name" spellcheck="false"
      onchange={event => { const name = event.currentTarget.value; if (name !== inst.name) editMusic("instrument name", cart => { cart.instruments[app.selectedInstrument].name = name; }); }} /></label>
  </div>
  <div class="stacked"><SquareGrid items={WAVES} selected={inst.wave} label="Instrument wave" title={item => item} onpick={index => editMusic("instrument wave", cart => { cart.instruments[app.selectedInstrument].wave = index; })}>
    {#snippet cell(_, index)}<Glyph glyph={WAVE_GLYPHS[index]} colour={WAVE_COLOURS[index]} />{WAVE_SHORT[index]}{/snippet}
  </SquareGrid></div>
  {#each SLIDERS as slider}
    <Slider label={slider.label} title={slider.title} value={inst[slider.key]} min={slider.min} max={slider.max}
      onbegin={() => checkpoint("music", slider.key)} onchange={value => set(slider.key, value)} />
  {/each}
  <div class="graph stacked" bind:clientWidth={graphW} bind:clientHeight={graphH}><canvas bind:this={graph} aria-label="Envelope"></canvas></div>
</div>

<style>
  :global(:root) { --envelope-height: calc(2 * var(--toolbar-step)); }  /* the envelope graph: at least two squares tall */
  .instrument-column { position: relative; flex: none; width: var(--sound-side-width); display: flex; flex-direction: column; margin-left: calc(-1 * var(--line-width)); background: var(--canvas); overflow: hidden auto; scrollbar-width: none; }
  .stacked { margin-top: calc(-1 * var(--line-width)); }  /* shares the line above */
  .graph { position: relative; flex: 1 0 var(--envelope-height); border: var(--line-width) solid var(--line); }
  .graph canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); }
</style>
