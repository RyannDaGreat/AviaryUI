<!--
  SfxEditor: the sound-effect editor. The SFX bar (play / stop / repeat, speed, loop start and end, piano octave), the
  step lanes (SfxLanes: ruler, pitch, volume, wave, effect), a side column of brushes (wave, volume, effect) and
  instant-sound generators, and below the slots bar (slot number, readout, copy / paste / clear: the slot controls sit
  by the slots) over the 64 slots (each with its pitch contour). Every edit is one
  undo step in the "sfx" domain and is sent to the chip at once, so a playing SFX is heard with the change.
-->
<script>
  import {onMount} from "svelte";
  import SplitPane from "../../aviary/svelte/SplitPane.svelte";
  import SfxLanes from "../sound/SfxLanes.svelte";
  import SquareGrid from "../sound/SquareGrid.svelte";
  import NumberField from "../sound/NumberField.svelte";
  import Glyph from "../sound/Glyph.svelte";
  import {app, getCart, touch} from "../../state.svelte.js";
  import {checkpoint} from "../../history.js";
  import {isTyping} from "../../runner.svelte.js";
  import {audio, syncAudio} from "../../sound.js";
  import {emptySfx} from "../../machine/cart.js";
  import {SFX_COUNT, SFX_STEPS, SFX_PITCHES, SFX_VOLUMES, WAVES, WAVE_SHORT, SFX_EFFECTS, noteName, SFX_BASE_MIDI, NOTE_BASE_MIDI} from "../../machine/spec.js";
  import {sfxDurationSeconds, sfxLength, PREVIEW_SFX_ID} from "../../machine/audio/chip.js";
  import {listen} from "../gfx/listen.js";
  import {onStatus} from "../sound/status.js";
  import {sfxPrefs as prefs} from "../sound/prefs.svelte.js";
  import {WAVE_GLYPHS, EFFECT_GLYPHS, EFFECT_SHORT, WAVE_COLOURS, glyphPath} from "../sound/glyphs.js";
  import {GENERATORS} from "../sound/generators.js";
  import {pianoSemitone} from "../sound/piano.js";
  import {squareUnit, squaresWidth} from "../sound/units.js";

  const MAX_SPEED = 255;  // ticks per step: the cart text and the chip hold speed in one byte
  const MIN_OCTAVE = 2, MAX_OCTAVE = 7;  // SFX pitches run from C2 (0) to D#7 (63): the piano's base octave stays in that range
  const NOTE_PREVIEW_TICKS = 12;  // a piano note sounds at least 0.1 s, even in a fast SFX
  const OCTAVE = 12;
  const SLOT_COLUMNS = [16, 8, 4];  // the slot block: 16x4, 8x8 or 4x16 squares, the widest that fits the pane
  const VOLUMES = Array.from({length: SFX_VOLUMES}, (_, i) => i);

  let playStep = $state(-1);  // the step sounding now (from the chip's status), -1 when the SFX is silent
  let hoverStep = $state(-1);  // the step under the pointer in the lanes, -1 none
  let lanesFocused = false;
  let slotsWidth = $state(0);
  let unit = $state(null);  // the square step and line in px (squareUnit), for the slot block's columns

  const sfx = $derived((void app.rev.sfx, void app.cartRev, getCart().sfx[app.selectedSfx]));
  const fields = $derived.by(() => {  // the bar's number fields: a fresh object per change, because the ruler edits the loop in place (the same `sfx` object would not update them)
    void app.rev.sfx; void app.cartRev;
    const {speed, loopStart, loopEnd} = getCart().sfx[app.selectedSfx];
    return {speed, loopStart, loopEnd};
  });
  const summary = $derived.by(() => {
    void app.rev.sfx;
    const length = sfxLength(sfx), seconds = sfxDurationSeconds(sfx);
    return {length, seconds};
  });
  const hoverInfo = $derived.by(() => {  // the hovered step's values, read from the cart so edits and undo update it
    void app.rev.sfx;  // an edit changes the step in place, so the same `sfx` object would not refresh the readout
    if (hoverStep < 0) return null;
    const step = getCart().sfx[app.selectedSfx].steps[hoverStep];
    return {step: hoverStep, pitch: noteName(step.pitch + SFX_BASE_MIDI - NOTE_BASE_MIDI), wave: WAVES[step.wave], vol: step.vol, fx: SFX_EFFECTS[step.fx]};
  });
  const slots = $derived((void app.rev.sfx, void app.cartRev, getCart().sfx.map(contour)));
  const slotColumns = $derived(SLOT_COLUMNS.find(columns => !unit || squaresWidth(columns, unit) <= slotsWidth) ?? SLOT_COLUMNS.at(-1));

  onMount(() => {
    unit = squareUnit();
    syncAudio();
    return onStatus(status => {
      const channel = status.channels.find(entry => entry.sfx === app.selectedSfx || entry.sfx === PREVIEW_SFX_ID);
      const step = channel ? channel.step : -1;
      if (step !== playStep) playStep = step;
    });
  });

  /**
   * Pure function. An SFX's pitch contour as glyph strokes (one stroke per run of audible steps), or null when silent.
   * It spans the SFX's own length and pitch range (at least an octave, centred), so a short or narrow sound still shows
   * its shape in a slot.
   *
   * @param {{steps: {pitch:number, vol:number}[]}} entry
   * @returns {number[][][]|null} strokes of [x, y] points in 0..1, y down
   *
   * @example contour({steps: [{pitch: 30, vol: 1}, {pitch: 18, vol: 1}, {pitch: 0, vol: 0}]})[0] // [[0, 0], [0.5, 0], [0.5, 1], [1, 1]]
   */
  function contour(entry) {
    const length = sfxLength(entry);
    if (!length) return null;
    const pitches = entry.steps.slice(0, length).filter(step => step.vol).map(step => step.pitch);
    const low = Math.min(...pitches), high = Math.max(...pitches), span = Math.max(OCTAVE, high - low), base = (low + high - span) / 2;
    const strokes = [];
    entry.steps.slice(0, length).forEach((step, i) => {
      if (!step.vol) return;
      const y = 1 - (step.pitch - base) / span, points = [[i / length, y], [(i + 1) / length, y]];
      if (i && entry.steps[i - 1].vol) strokes.at(-1).push(...points); else strokes.push(points);
    });
    return strokes;
  }

  /** Query. The selected SFX in the cart (read fresh: undo replaces the objects). */
  const current = () => getCart().sfx[app.selectedSfx];

  /** Command. Marks the SFX changed and sends it to the chip; a repeating preview restarts with the change where it was. */
  function changed() {
    touch("sfx");
    syncAudio();
    if (prefs.loop && playStep >= 0 && playStep < sfxLength(current())) audio.previewSfx(repeating(current()), -1, playStep);
  }

  /**
   * Command. One undo step that changes the selected SFX.
   *
   * @param {string} label
   * @param {(sfx: object) => void} change - mutates the SFX
   */
  function edit(label, change) {
    checkpoint("sfx", label);
    change(current());
    changed();
  }

  /** Pure function. A copy of an SFX that loops all its audible steps (an SFX with its own loop is kept). @example repeating({speed: 1, loopStart: 0, loopEnd: 0, steps: [{vol: 1}]}).loopEnd // 1 */
  function repeating(entry) {
    return entry.loopEnd > entry.loopStart ? entry : {...entry, loopStart: 0, loopEnd: sfxLength(entry)};
  }

  /** Command. Plays the selected SFX (repeating when Repeat is on). */
  function play() {
    syncAudio();
    stop();
    if (prefs.loop) audio.previewSfx(repeating(current()));
    else audio.playSfx(app.selectedSfx);
  }

  /** Command. Stops the selected SFX and the preview. */
  function stop() {
    audio.stopSfx(app.selectedSfx);
    audio.stopSfx(PREVIEW_SFX_ID);
  }

  /** Command. Play or stop. */
  const toggle = () => playStep >= 0 ? stop() : play();

  /** Command. Selects an SFX slot (wraps round). */
  function select(index) {
    stop();
    app.selectedSfx = ((index % SFX_COUNT) + SFX_COUNT) % SFX_COUNT;
  }

  /** Command. Copies the selected SFX to the editor clipboard. */
  const copy = () => { prefs.clipboard = structuredClone(current()); };

  /** Command. Pastes the clipboard over the selected SFX. */
  function paste() {
    if (!prefs.clipboard) return;
    edit("paste sfx", () => { getCart().sfx[app.selectedSfx] = structuredClone($state.snapshot(prefs.clipboard)); });
  }

  /** Command. Clears the selected SFX. */
  const clear = () => edit("clear sfx", () => { getCart().sfx[app.selectedSfx] = emptySfx(); });

  /** Command. Replaces the selected SFX with a generated one and plays it. */
  function generate(generator) {
    edit(generator.label.toLowerCase(), () => { getCart().sfx[app.selectedSfx] = generator.make(Math.random); });
    play();
  }

  /** Command. Sets speed, loop start or loop end (the loop end never falls below the start). */
  function setField(key, value) {
    edit(key, entry => {
      entry[key] = value;
      if (key === "loopStart" && entry.loopEnd < value) entry.loopEnd = value;
      if (key === "loopEnd" && entry.loopStart > value) entry.loopStart = value;
    });
  }

  /** Command. Enters a piano note at the entry cursor, plays it, and moves the cursor on. */
  function enterNote(semitone) {
    const pitch = (prefs.octave - MIN_OCTAVE) * OCTAVE + semitone;
    if (pitch >= SFX_PITCHES) return;  // above D#7: the chip has no such SFX pitch
    edit("note", entry => {
      const step = entry.steps[prefs.cursor];
      Object.assign(step, {pitch, wave: prefs.wave, vol: step.vol || prefs.volume});
    });
    const step = current().steps[prefs.cursor];
    audio.previewSfx({speed: Math.max(current().speed, NOTE_PREVIEW_TICKS), loopStart: 0, loopEnd: 0, steps: [step, ...emptySfx().steps.slice(1)]});
    prefs.cursor = Math.min(SFX_STEPS - 1, prefs.cursor + 1);
  }

  /** Command. The editor's keys (focus in the editor, not in a text field). Handled keys stop here, so a running game does not see them. */
  function keydown(event) {
    if (isTyping(event.target) || event.altKey) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    const run = action => { event.preventDefault(); event.stopPropagation(); action(); };
    if (mod) {
      if (key === "c") run(copy);
      else if (key === "x") run(() => { copy(); clear(); });
      else if (key === "v") run(paste);
      return;
    }
    if (key === " ") run(toggle);
    else if (key === "[" || key === "]") run(() => select(app.selectedSfx + (key === "]" ? 1 : -1)));
    else if (!lanesFocused) return;
    else if (pianoSemitone(event.code) !== null && !event.shiftKey) run(() => { if (!event.repeat) enterNote(pianoSemitone(event.code)); });
    else if (key === "arrowleft" || key === "arrowright") run(() => { prefs.cursor = Math.max(0, Math.min(SFX_STEPS - 1, prefs.cursor + (key === "arrowright" ? 1 : -1))); });
    else if (key === "home" || key === "end") run(() => { prefs.cursor = key === "home" ? 0 : SFX_STEPS - 1; });
    else if (key === "arrowup" || key === "arrowdown") run(() => edit("pitch", entry => {
      const step = entry.steps[prefs.cursor], by = (key === "arrowup" ? 1 : -1) * (event.shiftKey ? OCTAVE : 1);
      step.pitch = Math.max(0, Math.min(SFX_PITCHES - 1, step.pitch + by));
    }));
    else if (key === "delete") run(() => edit("silence step", entry => { entry.steps[prefs.cursor].vol = 0; }));
    else if (key === "backspace") run(() => { prefs.cursor = Math.max(0, prefs.cursor - 1); edit("silence step", entry => { entry.steps[prefs.cursor].vol = 0; }); });
  }

  /** Pure function. Two-digit slot number. @example pad2(7) // "07" */
  const pad2 = value => String(value).padStart(2, "0");
</script>

<section class="editor sfx-editor" {@attach listen({keydown})} aria-label="SFX editor">
  <div class="theme-toolbar" aria-label="SFX bar">
    <button class={["icon-button theme-control", {active: playStep >= 0}]} type="button" aria-pressed={playStep >= 0} aria-label="Play (Space)" onclick={play}><iconify-icon icon="mdi:play"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Stop (Space)" disabled={playStep < 0} onclick={stop}><iconify-icon icon="mdi:stop"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: prefs.loop}]} type="button" aria-pressed={prefs.loop} aria-label="Repeat preview" onclick={() => { prefs.loop = !prefs.loop; if (playStep >= 0) play(); }}><iconify-icon icon="mdi:repeat"></iconify-icon></button>
    <NumberField label="Speed" title="Ticks per step" value={fields.speed} min={1} max={MAX_SPEED} squares={2} onchange={value => setField("speed", value)} />
    <NumberField label="Loop" title="Loop start step" value={fields.loopStart} min={0} max={SFX_STEPS - 1} squares={2} onchange={value => setField("loopStart", value)} />
    <NumberField label="End" title="Loop end step (not played)" value={fields.loopEnd} min={0} max={SFX_STEPS} squares={2} onchange={value => setField("loopEnd", value)} />
    <NumberField label="Oct" title="Piano octave (Z = C)" value={prefs.octave} min={MIN_OCTAVE} max={MAX_OCTAVE} squares={2} onchange={value => { prefs.octave = value; }} />
    <div class="bar-fill"></div>
  </div>
  <div class="body">
    <SplitPane orientation="vertical" splits={[0.74]}>
      {#snippet children(pane)}
        {#if pane === 0}
          <div class="pane top">
            <SfxLanes rev={app.rev.sfx} {playStep} onbegin={label => checkpoint("sfx", label)} onchange={changed} onhover={step => { hoverStep = step; }} onfocus={value => { lanesFocused = value; }} />
            <div class="side">
              <div class="theme-toolbar side-bar" aria-label="Wave brush"><span class="bar-label">Wave</span><span class="bar-text">{WAVES[prefs.wave]}</span></div>
              <div class="stacked"><SquareGrid items={WAVES} selected={prefs.wave} label="Waves" title={() => undefined} onpick={index => { prefs.wave = index; }}>
                {#snippet cell(_, index)}<Glyph glyph={WAVE_GLYPHS[index]} colour={WAVE_COLOURS[index]} />{WAVE_SHORT[index]}{/snippet}
              </SquareGrid></div>
              <div class="theme-toolbar side-bar stacked" aria-label="Volume brush"><span class="bar-label">Volume</span></div>
              <div class="stacked"><SquareGrid items={VOLUMES} selected={prefs.volume} label="Volumes" title={() => undefined} onpick={index => { prefs.volume = index; }}>
                {#snippet cell(volume)}<span class="level" style:--level={volume / (SFX_VOLUMES - 1)}></span>{volume}{/snippet}
              </SquareGrid></div>
              <div class="theme-toolbar side-bar stacked" aria-label="Effect brush"><span class="bar-label">Effect</span><span class="bar-text">{SFX_EFFECTS[prefs.effect]}</span></div>
              <div class="stacked"><SquareGrid items={SFX_EFFECTS} selected={prefs.effect} label="Effects" title={() => undefined} onpick={index => { prefs.effect = index; }}>
                {#snippet cell(_, index)}<Glyph glyph={EFFECT_GLYPHS[index]} />{EFFECT_SHORT[index]}{/snippet}
              </SquareGrid></div>
              <div class="theme-toolbar side-bar stacked" aria-label="Generators"><span class="bar-label">Generate</span></div>
              <div class="stacked"><SquareGrid items={GENERATORS} label="Generators" title={item => item.label} onpick={index => generate(GENERATORS[index])}>
                {#snippet cell(item)}<iconify-icon icon={item.icon}></iconify-icon>{/snippet}
              </SquareGrid></div>
              <div class="side-rest stacked"></div>
            </div>
          </div>
        {:else}
          <div class="pane bottom">
            <div class="theme-toolbar" aria-label="Slots bar">
              <button class="icon-button theme-control" type="button" aria-label="Previous SFX ([)" onclick={() => select(app.selectedSfx - 1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
              <span class="joined-control bar-readout sq-1" title="SFX number">{pad2(app.selectedSfx)}</span>
              <button class="icon-button theme-control" type="button" aria-label="Next SFX (])" onclick={() => select(app.selectedSfx + 1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
              <span class="bar-text readout" role="status">{#if hoverInfo}step {pad2(hoverInfo.step)} · {hoverInfo.vol ? `${hoverInfo.pitch} · ${hoverInfo.wave} · vol ${hoverInfo.vol}${hoverInfo.fx === "none" ? "" : ` · ${hoverInfo.fx}`}` : "rest"}{:else}{summary.length} steps · {summary.seconds === null ? "loops" : `${summary.seconds.toFixed(2)} s`}{/if}</span>
              <button class="icon-button theme-control" type="button" aria-label="Copy SFX (Ctrl+C)" onclick={copy}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Paste SFX (Ctrl+V)" disabled={!prefs.clipboard} onclick={paste}><iconify-icon icon="mdi:content-paste"></iconify-icon></button>
              <button class="icon-button theme-control" type="button" aria-label="Clear SFX" onclick={clear}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
            </div>
            <div class="slots" bind:clientWidth={slotsWidth}>
              <SquareGrid items={slots} columns={slotColumns} selected={app.selectedSfx} label="SFX slots" title={() => undefined} onpick={select}>
                {#snippet cell(strokes, index)}
                  <span class={["slot-number", {used: strokes}]}>{pad2(index)}</span>
                  <svg class="contour" viewBox="0 0 32 16" aria-hidden="true">{#if strokes}<path d={glyphPath(strokes, 1, 1, 30, 14)} />{/if}</svg>
                {/snippet}
              </SquareGrid>
            </div>
          </div>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
</section>

<style>
  :global(:root) {
    --sound-side-width: calc(4 * var(--toolbar-step) + var(--line-width));  /* the brush column: four squares, like the sprite editor's */
    --contour-width: calc(var(--toolbar-height) * 0.7);  /* a slot's pitch contour */
    --level-width: calc(var(--toolbar-height) / 5);  /* a volume square's level bar */
    --level-height: calc(var(--toolbar-height) / 4);
  }
  .editor { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); outline: none; }
  .body { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }  /* shares the bar's bottom line */
  .pane { position: absolute; inset: var(--zero); display: flex; overflow: hidden; }
  .bottom { flex-direction: column; }
  /* The side column: its left line is the divider; every square inside starts on that line. */
  .side { position: relative; flex: none; width: var(--sound-side-width); display: flex; flex-direction: column; margin-left: calc(-1 * var(--line-width)); background: var(--canvas); overflow: hidden auto; scrollbar-width: none; }  /* a short pane scrolls the column (wheel) */
  .stacked { margin-top: calc(-1 * var(--line-width)); }  /* shares the line above */
  :global(:root body) .side .side-bar { box-shadow: inset var(--zero) var(--line-width) var(--line), inset var(--zero) calc(-1 * var(--line-width)) var(--line), inset var(--line-width) var(--zero) var(--line); }  /* the column's left line runs through its bars */
  .side-bar .bar-text { padding-left: var(--zero); }  /* the value follows its label as one phrase */
  .side-rest { flex: 1; box-shadow: inset var(--line-width) var(--zero) var(--line); }  /* the column's left line runs on to the pane's end */
  .level { width: var(--level-width); height: var(--level-height); border: var(--line-width) solid currentColor; background: linear-gradient(to top, currentColor calc(var(--level) * 100%), transparent calc(var(--level) * 100%)); }
  .slots { position: relative; flex: 1; min-height: var(--zero); overflow: auto; margin-top: calc(-1 * var(--line-width)); background: var(--canvas); }
  .slot-number { opacity: var(--disabled-ink); }
  .slot-number.used { opacity: 1; }
  .contour { width: var(--contour-width); aspect-ratio: 2; }
  .contour path { fill: none; stroke: currentColor; stroke-width: var(--glyph-stroke); stroke-linejoin: round; stroke-linecap: round; }
  .readout { flex: 1; font-family: var(--font-code); }
</style>
