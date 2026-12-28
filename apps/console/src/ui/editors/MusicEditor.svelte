<!--
  MusicEditor: the tracker. The transport bar (play song, play pattern, stop, piano octave, edit step, instrument, cursor
  readout, and the switches of the two side columns); the song column (OrderList); the pattern on show with its bar (number, new / duplicate, copy / cut / paste, transpose,
  clear), the live oscilloscopes, the channel bar (follow, each channel's sounding note, mute, solo) and the grid
  (PatternGrid); and the instrument column (InstrumentPanel). A side column the user has not switched shows when it fits
  beside the tracker's 13 squares (the instruments give way first). Every edit is one undo step in the "music" domain and the
  chip hears it at once; mutes and solos silence channels in what the chip plays, not in the cart.
-->
<script>
  import {onMount} from "svelte";
  import OrderList from "../sound/OrderList.svelte";
  import PatternGrid from "../sound/PatternGrid.svelte";
  import InstrumentPanel from "../sound/InstrumentPanel.svelte";
  import NumberField from "../sound/NumberField.svelte";
  import {app, getCart} from "../../state.svelte.js";
  import {isTyping} from "../../runner.svelte.js";
  import {audio, syncAudio} from "../../sound.js";
  import {CHANNELS, PATTERN_COUNT, PATTERN_ROWS, INSTRUMENT_COUNT, noteName, NOTE_BASE_MIDI} from "../../machine/spec.js";
  import {listen} from "../gfx/listen.js";
  import {fitCanvas, themeColours, onThemeChange} from "../gfx/render.js";
  import {onStatus} from "../sound/status.js";
  import {musicPrefs as prefs} from "../sound/prefs.svelte.js";
  import {editMusic, syncMusic} from "../sound/music.js";
  import {mutedChannels, patternIsEmpty, cellFields, FIELDS} from "../sound/tracker.js";
  import {squareUnit, squaresWidth} from "../sound/units.js";

  const MIN_OCTAVE = 1, MAX_OCTAVE = 8;  // tracker notes run from C1 to B8 (spec)
  const MAX_STEP = PATTERN_ROWS - 1;  // a step of a whole pattern would land on the same row
  const OCTAVE_KEYS = {NumpadAdd: 1, NumpadSubtract: -1};
  const CHANNEL_NUMBERS = Array.from({length: CHANNELS}, (_, i) => i);
  const SCOPE_GAIN = 0.9;  // a full-scale sample reaches 90% of the scope's half height
  const TRACKER_SQUARES = 13, SIDE_SQUARES = 4;  // the tracker: row numbers + 4 channels of 3 squares; each side column: 4 squares (see the CSS tokens)

  let playhead = $state(null);  // {id, order, pattern, row} from the chip while music plays (id -1: pattern preview)
  let notes = $state(Array(CHANNELS).fill(-1));  // the MIDI note each channel sounds now, -1 silent
  let colours = $state(themeColours());
  const scopes = $state([]);  // the four scope canvases
  let bodyWidth = $state(0);
  let unit = $state({step: 0, line: 0});  // the square step and line in px (squareUnit)

  const muted = $derived(mutedChannels(prefs.mute, prefs.solo));
  const showSong = $derived(prefs.songColumn ?? bodyWidth >= squaresWidth(TRACKER_SQUARES + SIDE_SQUARES, unit));
  const showInstruments = $derived(prefs.instrumentColumn ?? bodyWidth >= squaresWidth(TRACKER_SQUARES + SIDE_SQUARES * (showSong ? 2 : 1), unit));
  const song = $derived((void app.rev.music, void app.cartRev, getCart().songs[app.selectedSong]));
  const playRow = $derived(playhead && playhead.pattern === app.selectedPattern ? playhead.row : -1);
  const cursorText = $derived.by(() => {
    void app.rev.music;
    const {row, channel, field} = prefs.cursor, text = cellFields(getCart().patterns[app.selectedPattern].rows[row][channel]);
    return `row ${pad2(row)} · ch ${channel + 1} · ${FIELDS[field].replace(/(Hi|Lo)$/, "")} · ${text.note} ${text.inst} ${text.vol} ${text.fx}${text.param}`;
  });

  onMount(() => {
    syncMusic();
    unit = squareUnit();
    const idle = new Float32Array(2);  // a flat line until the chip reports
    const stopTheme = onThemeChange(() => { colours = themeColours(); unit = squareUnit(); scopes.forEach(canvas => drawScope(canvas, idle)); });
    scopes.forEach(canvas => drawScope(canvas, idle));
    const stopStatus = onStatus(status => {
      const song = status.song, changed = !playhead !== !song || (song && (song.row !== playhead.row || song.pattern !== playhead.pattern || song.order !== playhead.order));
      if (changed) playhead = song ? {...song} : null;
      const now = status.channels.map(channel => channel.active ? Math.round(channel.note) : -1);
      if (now.some((note, c) => note !== notes[c])) notes = now;
      if (song && song.id >= 0 && prefs.follow && song.id === app.selectedSong) {
        if (app.selectedPattern !== song.pattern) app.selectedPattern = song.pattern;
        if (prefs.order !== song.order) prefs.order = song.order;
      }
      status.scope.forEach((samples, c) => drawScope(scopes[c], samples));
    });
    return () => {
      stopTheme(); stopStatus();
      if (muted.some(Boolean)) syncAudio();  // the game and the other editors hear every channel
    };
  });

  /** Command. Draws one oscilloscope trace. */
  function drawScope(canvas, samples) {
    if (!canvas || !canvas.clientWidth) return;
    const w = canvas.clientWidth, h = canvas.clientHeight, {context} = fitCanvas(canvas, w, h);
    context.fillStyle = colours.canvas;
    context.fillRect(0, 0, w, h);
    context.beginPath();
    const middle = Math.floor(h / 2) + 0.5;  // on a pixel centre: silence draws one crisp line
    samples.forEach((sample, i) => context[i ? "lineTo" : "moveTo"](i / (samples.length - 1) * w, middle - sample * SCOPE_GAIN * h / 2));
    context.strokeStyle = colours.accent;
    context.lineWidth = 1;
    context.stroke();
  }

  /** Command. Plays the selected song from the selected order entry. */
  function playSong() {
    if (!song.order.length) return;
    syncMusic();
    audio.playSong(app.selectedSong, Math.min(prefs.order, song.order.length - 1));
  }

  /** Command. Loops the pattern on show at the song's tempo. */
  function playPattern() {
    syncMusic();
    audio.previewPattern(app.selectedPattern, 0, song.bpm);
  }

  /** Command. Stops the music. */
  const stop = () => audio.stopSong();

  /** Command. Mutes or solos a channel; the chip hears the change at once. */
  function toggleChannel(kind, channel) {
    const before = mutedChannels(prefs.mute, prefs.solo);
    prefs[kind][channel] = !prefs[kind][channel];
    syncMusic();
    mutedChannels(prefs.mute, prefs.solo).forEach((now, c) => { if (now && !before[c]) audio.stopChannel(c); });
  }

  /** Command. Shows another pattern (wraps round the 64). */
  function showPattern(index) {
    app.selectedPattern = ((index % PATTERN_COUNT) + PATTERN_COUNT) % PATTERN_COUNT;
  }

  /** Query. The first empty pattern after the one on show, or -1. */
  function nextEmpty() {
    const patterns = getCart().patterns;
    for (let i = 1; i < PATTERN_COUNT; i++) { const index = (app.selectedPattern + i) % PATTERN_COUNT; if (patternIsEmpty(patterns[index])) return index; }
    return -1;
  }

  /** Command. Copies the pattern on show into the next empty pattern and shows it. */
  function duplicate() {
    const target = nextEmpty();
    if (target < 0) return;
    editMusic("duplicate pattern", cart => { cart.patterns[target] = structuredClone(cart.patterns[app.selectedPattern]); });
    showPattern(target);
  }

  /** Command. Clears the pattern on show. */
  const clearPattern = () => editMusic("clear pattern", cart => { cart.patterns[app.selectedPattern].rows.forEach(cells => cells.forEach((cell, c) => { cells[c] = {note: 0, inst: -1, vol: -1, fx: "", param: 0}; })); });

  /** Command. Sends a key to the pattern grid as if typed there (the bar's clipboard and transpose buttons). */
  function gridKey(key, options = {}) {
    const grid = document.querySelector(".music-editor .grid");
    grid.focus();
    grid.dispatchEvent(new KeyboardEvent("keydown", {key, ctrlKey: true, bubbles: true, cancelable: true, ...options}));
  }

  /** Command. The editor's keys (focus in the editor, not in a text field); the grid handles its own keys first. */
  function keydown(event) {
    if (isTyping(event.target) || event.altKey || event.ctrlKey || event.metaKey) return;
    const run = action => { event.preventDefault(); event.stopPropagation(); action(); };
    if (event.key === " ") run(() => event.shiftKey ? playSong() : playhead ? stop() : playPattern());
    else if (event.key === "Escape") run(stop);
    else if (event.code in OCTAVE_KEYS) run(() => { prefs.octave = Math.max(MIN_OCTAVE, Math.min(MAX_OCTAVE, prefs.octave + OCTAVE_KEYS[event.code])); });
    else if (event.key === "[" || event.key === "]") run(() => showPattern(app.selectedPattern + (event.key === "]" ? 1 : -1)));
  }

  /** Pure function. Two-digit number. @example pad2(3) // "03" */
  const pad2 = value => String(value).padStart(2, "0");
  /** Pure function. A channel's readout: its sounding note, or its number. @example channelLabel(60, 0) // "C-4" */
  const channelLabel = (midi, channel) => midi >= NOTE_BASE_MIDI + 1 ? noteName(midi - NOTE_BASE_MIDI) : `CH${channel + 1}`;
</script>

<section class="editor music-editor" {@attach listen({keydown})} aria-label="Music editor">
  <div class="theme-toolbar" aria-label="Transport bar">
    <button class={["icon-button theme-control", {active: playhead && playhead.id >= 0}]} type="button" aria-pressed={Boolean(playhead && playhead.id >= 0)} aria-label="Play song (Shift+Space)" disabled={!song.order.length} onclick={playSong}><iconify-icon icon="mdi:playlist-play"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: playhead && playhead.id < 0}]} type="button" aria-pressed={Boolean(playhead && playhead.id < 0)} aria-label="Play pattern (Space)" onclick={playPattern}><iconify-icon icon="mdi:play"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Stop (Esc)" disabled={!playhead} onclick={stop}><iconify-icon icon="mdi:stop"></iconify-icon></button>
    <NumberField label="Oct" title="Octave (numpad + −)" value={prefs.octave} min={MIN_OCTAVE} max={MAX_OCTAVE} squares={2} onchange={value => { prefs.octave = value; }} />
    <NumberField label="Step" title="Rows to move after an entry" value={prefs.step} min={0} max={MAX_STEP} squares={2} onchange={value => { prefs.step = value; }} />
    <NumberField label="Ins" title="Instrument for new notes" value={app.selectedInstrument} min={0} max={INSTRUMENT_COUNT - 1} radix={16} squares={2} onchange={value => { app.selectedInstrument = value; }} />
    <span class="bar-text readout" role="status">{cursorText}</span>
    <button class={["icon-button theme-control", {active: showSong}]} type="button" aria-pressed={showSong} aria-label="Song column" onclick={() => { prefs.songColumn = !showSong; }}><iconify-icon icon="mdi:playlist-music"></iconify-icon></button>
    <button class={["icon-button theme-control", {active: showInstruments}]} type="button" aria-pressed={showInstruments} aria-label="Instrument column" onclick={() => { prefs.instrumentColumn = !showInstruments; }}><iconify-icon icon="mdi:tune-vertical"></iconify-icon></button>
  </div>
  <div class="body" bind:clientWidth={bodyWidth}>
    {#if showSong}<OrderList playOrder={playhead && playhead.id === app.selectedSong ? playhead.order : -1} />{/if}
    <div class="centre">
      <div class="theme-toolbar" aria-label="Pattern bar">
        <button class="icon-button theme-control" type="button" aria-label="Previous pattern ([)" onclick={() => showPattern(app.selectedPattern - 1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
        <span class="joined-control bar-readout sq-1" title="Pattern number">{pad2(app.selectedPattern)}</span>
        <button class="icon-button theme-control" type="button" aria-label="Next pattern (])" onclick={() => showPattern(app.selectedPattern + 1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Next empty pattern" onclick={() => { const target = nextEmpty(); if (target >= 0) showPattern(target); }}><iconify-icon icon="mdi:file-plus-outline"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Duplicate pattern" onclick={duplicate}><iconify-icon icon="mdi:content-duplicate"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Copy (Ctrl+C)" onclick={() => gridKey("c")}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Cut (Ctrl+X)" onclick={() => gridKey("x")}><iconify-icon icon="mdi:content-cut"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Paste (Ctrl+V)" disabled={!prefs.clipboard} onclick={() => gridKey("v")}><iconify-icon icon="mdi:content-paste"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Transpose down (Ctrl+↓)" onclick={() => gridKey("ArrowDown")}><iconify-icon icon="mdi:arrow-down-bold-outline"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Transpose up (Ctrl+↑)" onclick={() => gridKey("ArrowUp")}><iconify-icon icon="mdi:arrow-up-bold-outline"></iconify-icon></button>
        <div class="bar-fill"></div>
        <button class="icon-button theme-control" type="button" aria-label="Clear pattern" onclick={clearPattern}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
      </div>
      <div class="scopes" aria-label="Oscilloscopes">
        <span class="scope-label" title="Oscilloscopes"><iconify-icon icon="mdi:waveform"></iconify-icon></span>
        {#each CHANNEL_NUMBERS as channel}<div class="scope"><canvas bind:this={scopes[channel]} aria-label="Channel {channel + 1} scope"></canvas></div>{/each}
        <span class="scope-rest"></span>
      </div>
      <div class="theme-toolbar" aria-label="Channel bar">
        <button class={["icon-button theme-control", {active: prefs.follow}]} type="button" aria-pressed={prefs.follow} aria-label="Follow playhead" onclick={() => { prefs.follow = !prefs.follow; }}><iconify-icon icon="mdi:arrow-collapse-down"></iconify-icon></button>
        {#each CHANNEL_NUMBERS as channel}
          <span class={["joined-control bar-readout sq-1 channel-note", {sounding: notes[channel] >= 0}]} title="Channel {channel + 1}">{channelLabel(notes[channel], channel)}</span>
          <button class={["icon-button theme-control", {active: prefs.mute[channel]}]} type="button" aria-pressed={prefs.mute[channel]} aria-label="Mute channel {channel + 1}" onclick={() => toggleChannel("mute", channel)}><iconify-icon icon="mdi:volume-off"></iconify-icon></button>
          <button class={["icon-button theme-control", {active: prefs.solo[channel]}]} type="button" aria-pressed={prefs.solo[channel]} aria-label="Solo channel {channel + 1}" onclick={() => toggleChannel("solo", channel)}><iconify-icon icon="mdi:headphones"></iconify-icon></button>
        {/each}
      </div>
      <PatternGrid {playRow} follow={prefs.follow} mutedChannels={muted} />
    </div>
    {#if showInstruments}<InstrumentPanel />{/if}
  </div>
</section>

<style>
  :global(:root) {
    --sound-side-width: calc(4 * var(--toolbar-step) + var(--line-width));  /* the song and instrument columns: four squares */
    --tracker-row: calc(var(--toolbar-height) / 2);  /* a pattern row and an order entry: half a square */
    --tracker-width: calc(13 * var(--toolbar-step) + var(--line-width));  /* row numbers (one square) + four channels of three squares */
    --tracker-beat: color-mix(in srgb, var(--text) 4%, transparent);  /* the first row of each beat */
    --tracker-cursor-row: color-mix(in srgb, var(--text) 9%, transparent);  /* the cursor's row: quieter than the playhead */
    --tracker-play: color-mix(in srgb, var(--accent) 38%, transparent);  /* the playhead row / order entry */
  }
  .editor { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); outline: none; }
  .body { position: relative; flex: 1; min-height: var(--zero); display: flex; margin-top: calc(-1 * var(--line-width)); background: var(--canvas); }  /* shares the bar's bottom line */
  /* The centre takes the free width: its bars run to the pane's edge, the tracker's columns keep their whole squares. */
  .centre { position: relative; flex: 1; min-width: var(--zero); display: flex; flex-direction: column; overflow: auto hidden; scrollbar-width: thin; }
  .centre:not(:first-child) { margin-left: calc(-1 * var(--line-width)); }  /* shares the song column's right line; alone it keeps its left line on screen */
  .centre > * { flex: none; min-width: var(--tracker-width); }
  .centre > * + * { margin-top: calc(-1 * var(--line-width)); }  /* stacked parts share one line */
  .centre > :global(.grid) { flex: 1; }
  .scopes { display: grid; grid-template-columns: var(--toolbar-step) repeat(4, calc(3 * var(--toolbar-step))) minmax(var(--zero), 1fr); grid-template-rows: minmax(var(--zero), 1fr);
    height: var(--toolbar-height); background: var(--line); gap: var(--zero); padding: var(--line-width) var(--zero); }  /* one row of the box's inner height: a canvas's own size never stretches it */
  .scopes > * { margin-left: var(--line-width); }  /* each part sits one line in from the last, so the line colour behind shows as the separators */
  .scope-label { display: flex; align-items: center; justify-content: center; background: var(--panel); color: var(--muted); }
  .scope-label iconify-icon { transform: scale(var(--button-icon-scale)); }  /* the same size as the bar buttons' icons */
  .scope { position: relative; min-width: var(--zero); background: var(--canvas); }
  .scope-rest { background: var(--panel); }  /* the free width beside the scopes, like a bar's free space */
  .scope canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
  .readout { flex: 1; font-family: var(--font-code); }
  .channel-note { color: var(--muted); }
  .channel-note.sounding { color: var(--text); }
</style>
