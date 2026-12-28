<!--
  SfxLanes: the 32 steps of one SFX as stacked lanes that share their step columns: a ruler (drag sets the loop), the
  pitch lane (drag paints a contour), volume, wave and effect lanes. Left button paints, right button erases (pitch,
  volume, effect) or picks the brush (wave). With focus in the lanes the keyboard is a piano that enters notes at the
  entry cursor. Every gesture that changes something is one undo step: onbegin(label) just before its first change, onchange() after each change in it.
-->
<script>
  import {onMount} from "svelte";
  import {app, getCart} from "../../state.svelte.js";
  import {SFX_STEPS, SFX_PITCHES, SFX_VOLUMES, noteName, SFX_BASE_MIDI, NOTE_BASE_MIDI} from "../../machine/spec.js";
  import {fitCanvas, strokeGrid, themeColours, onThemeChange} from "../gfx/render.js";
  import {WAVE_GLYPHS, EFFECT_GLYPHS, WAVE_COLOURS, glyphPath} from "./glyphs.js";
  import {sfxPrefs as prefs} from "./prefs.svelte.js";

  let {rev, playStep = -1, onbegin, onchange, onhover, onfocus} = $props();
  // rev: redraw key (app.rev.sfx); playStep: the step sounding now, -1 none; onhover(step): the hovered step, -1 none; onfocus(bool)

  const LANES = [
    {id: "ruler", label: "Loop (drag; right-click clears)", icon: "mdi:repeat"},
    {id: "pitch", label: null, icon: null},
    {id: "vol", label: "Volume", icon: "mdi:volume-high"},
    {id: "wave", label: "Wave (right-click picks)", icon: "mdi:sine-wave"},
    {id: "fx", label: "Effect (right-click clears)", icon: "mdi:auto-fix"},
  ];
  const MAX_VOLUME = SFX_VOLUMES - 1;
  const BEAT_STEPS = 4;  // a stronger column line every 4 steps, and a step number on the ruler
  const OCTAVE = 12;
  const BODY_ALPHA = 0.3, HEAD_MIN_PX = 3;  // a pitch bar's body is a tint; its head (the pitch) is solid and at least 3 px tall
  const LOOP_ALPHA = 0.12, PLAY_ALPHA = 0.28, HOVER_ALPHA = 0.08, CURSOR_ALPHA = 0.1;  // tints over the lanes: loop region, sounding step, hovered step, entry cursor
  const GLYPH_INSET = 3;  // px between a step cell's edge and its glyph
  const GLYPH_INK = "#0b0d17";  // palette colour 0: dark ink on the bright wave colours, the same in every theme

  const canvases = $state({}), sizes = $state(Object.fromEntries(LANES.map(lane => [lane.id, {w: 0, h: 0}])));
  let colours = $state(laneColours());
  let hover = $state(-1);  // hovered step
  let focused = $state(false);
  let gesture = null;  // {lane, button, start, last, lastPitch, label, began}

  const sfx = $derived((void rev, void app.cartRev, getCart().sfx[app.selectedSfx]));
  const pitchRow = $derived(sizes.pitch.h / SFX_PITCHES);
  const octaveLabels = $derived(Array.from({length: Math.ceil(SFX_PITCHES / OCTAVE)}, (_, i) => ({pitch: i * OCTAVE, y: sizes.pitch.h - (i * OCTAVE + 0.5) * pitchRow})));

  onMount(() => onThemeChange(() => { colours = laneColours(); }));

  /** Query. The theme colours the lanes draw with (render.js's set plus the muted ink). */
  function laneColours() {
    return {...themeColours(), muted: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim()};
  }

  $effect(() => {  // redraw every lane on any change that shows
    void rev; void app.cartRev; void app.selectedSfx;
    const state = {sfx, playStep, hover, cursor: prefs.cursor, focused, colours};
    for (const lane of LANES) if (canvases[lane.id] && sizes[lane.id].w) draw(lane.id, canvases[lane.id], sizes[lane.id], state);
  });

  /** Pure function. Left x of a step column in a lane `width` px wide (whole pixels). @example stepX(2, 320) // 20 */
  const stepX = (step, width) => Math.round(step * width / SFX_STEPS);

  /** Command. Draws one lane. */
  function draw(id, canvas, {w, h}, {sfx, playStep, hover, cursor, focused, colours}) {
    const {context, ratio} = fitCanvas(canvas, w, h);
    context.fillStyle = colours.canvas;
    context.fillRect(0, 0, w, h);
    const column = (step, colour, alpha) => { context.globalAlpha = alpha; context.fillStyle = colour; context.fillRect(stepX(step, w), 0, stepX(step + 1, w) - stepX(step, w), h); context.globalAlpha = 1; };
    if (sfx.loopEnd > sfx.loopStart) for (let s = sfx.loopStart; s < sfx.loopEnd; s++) column(s, colours.accent, LOOP_ALPHA);
    column(cursor, focused ? colours.accent : colours.text, CURSOR_ALPHA);  // a tint, not a box: a box would double the lane lines it touches
    if (hover >= 0) column(hover, colours.text, HOVER_ALPHA);
    if (playStep >= 0) column(playStep, colours.accent, PLAY_ALPHA);
    const all = Array.from({length: SFX_STEPS - 1}, (_, i) => i + 1), span = {x0: 0, y0: 0, x1: w, y1: h};
    strokeGrid(context, ratio, all.filter(s => s % BEAT_STEPS).map(s => stepX(s, w)), [], span, colours.artGrid);
    strokeGrid(context, ratio, all.filter(s => !(s % BEAT_STEPS)).map(s => stepX(s, w)), [], span, colours.artGridStrong);
    const cell = step => ({x: stepX(step, w), w: stepX(step + 1, w) - stepX(step, w)});
    if (id === "ruler") {
      context.fillStyle = colours.muted;
      context.font = `${parseFloat(getComputedStyle(canvas).fontSize)}px ${getComputedStyle(canvas).fontFamily}`;
      context.textBaseline = "middle";
      for (let s = 0; s < SFX_STEPS; s += BEAT_STEPS) context.fillText(String(s), cell(s).x + GLYPH_INSET, h / 2);
      context.fillStyle = focused ? colours.accent : colours.muted;  // the entry cursor's mark on the ruler
      context.fillRect(cell(cursor).x + 1, 0, cell(cursor).w - 1, GLYPH_INSET);
      if (sfx.loopEnd > sfx.loopStart) {
        const left = stepX(sfx.loopStart, w), right = stepX(sfx.loopEnd, w);
        context.fillStyle = colours.accent;
        context.fillRect(left, h - GLYPH_INSET, right - left, GLYPH_INSET);
      }
    }
    if (id === "pitch") {
      strokeGrid(context, ratio, [], octaveLabels.slice(1).map(label => label.y), span, colours.artGrid);  // no line at C2: it would run beside the lane's bottom line
      sfx.steps.forEach((step, s) => {
        if (!step.vol) return;
        const {x, w: cw} = cell(s), top = Math.round(h - (step.pitch + 1) * pitchRow), head = Math.max(HEAD_MIN_PX, Math.round(pitchRow));
        context.fillStyle = WAVE_COLOURS[step.wave];
        context.globalAlpha = BODY_ALPHA * (0.4 + 0.6 * step.vol / MAX_VOLUME);
        context.fillRect(x + 1, top, cw - 1, h - top);
        context.globalAlpha = 1;
        context.fillRect(x + 1, top, cw - 1, head);
      });
    }
    if (id === "vol") sfx.steps.forEach((step, s) => {
      if (!step.vol) return;
      const {x, w: cw} = cell(s), top = Math.round(h - step.vol * h / MAX_VOLUME);
      context.fillStyle = WAVE_COLOURS[step.wave];
      context.fillRect(x + 1, top, cw - 1, h - top);
    });
    const glyph = (shape, s, colour) => {
      const {x, w: cw} = cell(s), gw = Math.min(cw - 2 * GLYPH_INSET, (h - 2 * GLYPH_INSET) * 1.6), gh = gw / 1.6;
      context.strokeStyle = colour;
      context.lineWidth = 1;
      context.lineJoin = context.lineCap = "round";
      context.stroke(new Path2D(glyphPath(shape, x + (cw - gw) / 2, (h - gh) / 2, gw, gh)));
    };
    if (id === "wave") sfx.steps.forEach((step, s) => {
      if (!step.vol) return;
      const {x, w: cw} = cell(s);
      context.fillStyle = WAVE_COLOURS[step.wave];
      context.fillRect(x + 1, 0, cw - 1, h);
      glyph(WAVE_GLYPHS[step.wave], s, GLYPH_INK);
    });
    if (id === "fx") sfx.steps.forEach((step, s) => { if (step.fx) glyph(EFFECT_GLYPHS[step.fx], s, step.vol ? colours.text : colours.muted); });
  }

  /** Query. The step and lane value under a pointer event. */
  function at(event, lane) {
    const rect = canvases[lane].getBoundingClientRect();
    const step = Math.max(0, Math.min(SFX_STEPS - 1, Math.floor((event.clientX - rect.left) / rect.width * SFX_STEPS)));
    const fraction = 1 - (event.clientY - rect.top) / rect.height;  // 0 at the bottom, 1 at the top
    return {step, pitch: Math.max(0, Math.min(SFX_PITCHES - 1, Math.floor(fraction * SFX_PITCHES))), vol: Math.max(0, Math.min(MAX_VOLUME, Math.round(fraction * MAX_VOLUME)))};
  }

  /**
   * Command. Applies a lane gesture to one step.
   *
   * @param {string} lane
   * @param {number} button - 0 paint, 2 erase / pick
   * @param {{step:number, pitch:number, vol:number}} point
   * @returns {boolean} the SFX changed
   */
  function apply(lane, button, point) {
    const step = sfx.steps[point.step], next = {...step};
    if (lane === "pitch") {
      if (button === 2) next.vol = 0;
      else Object.assign(next, {pitch: point.pitch, wave: prefs.wave, vol: step.vol || prefs.volume});
    } else if (lane === "vol") next.vol = button === 2 ? 0 : point.vol;
    else if (lane === "wave") { if (button === 2) { prefs.wave = step.wave; return false; } next.wave = prefs.wave; }
    else if (lane === "fx") next.fx = button === 2 ? 0 : prefs.effect;
    if (JSON.stringify(next) === JSON.stringify(step)) return false;
    begin();
    Object.assign(step, next);
    return true;
  }

  /** Command. Makes the gesture's undo step, once, just before its first change: a gesture that changes nothing (a click that only focuses, a wave pick) leaves no empty step. */
  function begin() {
    if (gesture.began) return;
    gesture.began = true;
    onbegin(gesture.label);
  }

  /** Command. Sets the loop to the steps between two ruler points (both included), or clears it. */
  function setLoop(a, b, clear) {
    const [loopStart, loopEnd] = clear ? [0, 0] : [Math.min(a, b), Math.max(a, b) + 1];
    if (sfx.loopStart === loopStart && sfx.loopEnd === loopEnd) return false;
    begin();
    Object.assign(sfx, {loopStart, loopEnd});
    return true;
  }

  /** Command. Starts a lane gesture (one undo step). */
  function pointerDown(event, lane) {
    if (event.button !== 0 && event.button !== 2) return;
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = at(event, lane);
    gesture = {lane, button: event.button, start: point.step, last: point.step, lastPitch: point.pitch, label: lane === "ruler" ? "loop" : `paint ${lane}`, began: false};
    prefs.cursor = point.step;
    if (lane === "ruler" ? setLoop(point.step, point.step, event.button === 2) : apply(lane, event.button, point)) onchange();
  }

  /** Command. Continues a gesture: paints every step between the last point and this one, so a fast drag leaves no gaps. */
  function pointerMove(event, lane) {
    const point = at(event, lane);
    hover = point.step;
    if (!gesture) { report(point.step); return; }
    let changed = false;
    if (gesture.lane === "ruler") changed = gesture.button === 0 && setLoop(gesture.start, point.step, false);
    else {
      const from = gesture.last, to = point.step, direction = Math.sign(to - from) || 1;
      for (let s = from; s !== to + direction; s += direction) {
        const between = to === from ? point : {...point, step: s, pitch: Math.round(interpolate(gesture, from, to, s, point))};
        changed = apply(gesture.lane, gesture.button, between) || changed;
      }
      gesture.lastPitch = point.pitch;
    }
    gesture.last = point.step;
    if (changed) onchange();
    report(point.step);
  }

  /** Pure function. Pitch for a step passed over between two pointer samples (straight line between their pitches). @example // interpolate({lastPitch: 10}, 0, 2, 1, {pitch: 20}) → 15 */
  function interpolate(state, from, to, step, point) {
    const start = state.lastPitch ?? point.pitch;
    return from === to ? point.pitch : start + (point.pitch - start) * (step - from) / (to - from);
  }

  /** Command. Ends a gesture. */
  function pointerUp() { gesture = null; }

  /** Command. Reports the hovered step to the parent (-1 when none); the parent reads the step's values itself, so its readout follows edits and undo. */
  function report(step) {
    onhover(step);
  }
</script>

<div class="lanes" role="group" aria-label="SFX steps">
  {#each LANES as lane}
    <div class={["label", lane.id]} title={lane.label ?? undefined}>
      {#if lane.icon}<iconify-icon icon={lane.icon}></iconify-icon>{/if}
      {#if lane.id === "pitch"}{#each octaveLabels as label}<span class="octave" style:top="{label.y}px">{noteName(label.pitch + SFX_BASE_MIDI - NOTE_BASE_MIDI)}</span>{/each}{/if}
    </div>
    <div class={["lane", lane.id]} bind:clientWidth={sizes[lane.id].w} bind:clientHeight={sizes[lane.id].h}>
      <canvas bind:this={canvases[lane.id]} tabindex="-1" aria-label={lane.label ?? "Pitch (drag to draw)"}
        onpointerdown={event => pointerDown(event, lane.id)} onpointermove={event => pointerMove(event, lane.id)} onpointerup={pointerUp} onpointercancel={pointerUp}
        onpointerleave={() => { hover = -1; if (!gesture) report(-1); }} oncontextmenu={event => event.preventDefault()}
        onfocus={() => { focused = true; onfocus?.(true); }} onblur={() => { focused = false; onfocus?.(false); }}></canvas>
    </div>
  {/each}
</div>

<style>
  :global(:root) {
    --lane-label-width: var(--toolbar-height);  /* one square: a lane's icon, or the pitch lane's octave names */
    --lane-half: calc(var(--toolbar-height) / 2);  /* the ruler, wave and effect lanes are half a square tall */
  }
  /* Lanes share one-pixel lines: every cell draws its top line, and the first row's top line is the bar's bottom line. */
  .lanes { flex: 1; min-width: var(--zero); display: grid; grid-template-columns: var(--lane-label-width) 1fr;
    grid-template-rows: var(--lane-half) 1fr var(--toolbar-height) var(--lane-half) var(--lane-half); margin-top: calc(-1 * var(--line-width)); background: var(--canvas); }
  .label, .lane { position: relative; min-height: var(--zero); border-top: var(--line-width) solid var(--line); }
  .label { display: flex; align-items: center; justify-content: center; border-right: var(--line-width) solid var(--line); background: var(--panel); color: var(--muted); font-size: var(--icon-size); }  /* icons at the plain icon size, not a button's scale: three lanes are half a square tall */
  .lane canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; cursor: crosshair; touch-action: none; outline: none;
    font-family: var(--font-code); font-size: var(--font-size-small); }  /* the ruler's step numbers take the code face */
  .lane.ruler canvas { cursor: col-resize; }
  .octave { position: absolute; left: var(--zero); right: var(--zero); transform: translateY(-50%); text-align: center; font-family: var(--font-code); font-size: var(--font-size-small); line-height: 1; }
</style>
