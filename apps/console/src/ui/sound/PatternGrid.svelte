<!--
  PatternGrid: the tracker's pattern as a table — 32 rows x 4 channels of "NNN II V FPP" cells, row numbers with every
  beat (4 rows) marked, the cursor on one field, a block selection, and the playhead row. With focus it takes the
  tracker keys: the piano layout enters notes in the note field (1 or = enters a note-off), hex digits fill the other
  fields, effect letters the effect field; arrows / Tab move, Shift extends the selection; Ctrl+C / X / V copy, cut and
  paste blocks; Ctrl+Up / Down transpose (with Shift by an octave); Delete clears, Insert and Backspace shift the channel.
-->
<script>
  import {tick} from "svelte";
  import {app, getCart} from "../../state.svelte.js";
  import {PATTERN_ROWS, CHANNELS, NOTE_OFF, NOTE_MAX, NOTE_BASE_MIDI, ROWS_PER_BEAT, TRACKER_EFFECTS, INSTRUMENT_COUNT} from "../../machine/spec.js";
  import {audio} from "../../sound.js";
  import {listen} from "../gfx/listen.js";
  import {musicPrefs as prefs} from "./prefs.svelte.js";
  import {editMusic} from "./music.js";
  import {pianoSemitone} from "./piano.js";
  import {FIELDS, FIELD_COUNT, cellFields, typeDigit, clearField, boxBetween, inCellBox, readCells, writeCells, mapCells, transposeCell, shiftChannel} from "./tracker.js";

  let {playRow = -1, follow = false, mutedChannels = []} = $props();  // playRow: the playhead's row in this pattern (-1 none); follow: keep it in view
  const OCTAVE = 12;
  const PAGE_ROWS = PATTERN_ROWS / 2;  // PageUp / PageDown move half a pattern
  const HEX = "0123456789abcdef";
  const HELD = new Map();  // key code -> channel of a piano note held for audition

  let grid = $state();
  let focused = $state(false);
  let anchor = $state(null);  // selection anchor {row, channel}; the selection is the box from it to the cursor
  let dragging = false;

  const rows = $derived((void app.rev.music, void app.cartRev, getCart().patterns[app.selectedPattern].rows.map(cells => cells.map(cellFields))));
  const cursor = $derived(prefs.cursor);
  const selection = $derived(anchor ? boxBetween(anchor, cursor) : null);

  $effect(() => { void app.selectedPattern; void app.cartRev; anchor = null; });
  $effect(() => { if (follow && playRow >= 0) scrollRow(playRow, "center"); });

  /** Command. Scrolls a row into view. */
  function scrollRow(row, block = "nearest") {
    tick().then(() => grid?.querySelector(`[data-row="${row}"]`)?.scrollIntoView({block}));
  }

  /** Command. Moves the cursor (rows wrap round the pattern, fields move across channels). */
  function moveTo(row, channel, field, extend = false) {
    if (extend && !anchor) anchor = {row: cursor.row, channel: cursor.channel};
    if (!extend) anchor = null;
    prefs.cursor = {row: ((row % PATTERN_ROWS) + PATTERN_ROWS) % PATTERN_ROWS, channel: Math.max(0, Math.min(CHANNELS - 1, channel)), field};
    scrollRow(prefs.cursor.row);
  }

  /** Command. Moves one field left or right, across channel borders. */
  function stepField(by, extend) {
    let {channel, field} = cursor;
    field += by;
    if (field < 0) { if (channel === 0) return; channel--; field = FIELD_COUNT - 1; }
    if (field >= FIELD_COUNT) { if (channel === CHANNELS - 1) return; channel++; field = 0; }
    moveTo(cursor.row, channel, field, extend);
  }

  /** Command. Changes the pattern on show (one undo step); `change(rows)` returns the new rows. */
  function change(label, mutate) {
    editMusic(label, cart => { const pattern = cart.patterns[app.selectedPattern]; pattern.rows = mutate(pattern.rows); });
  }

  /** Query. The selection, or the cursor's cell. */
  const target = () => selection ?? {row: cursor.row, channel: cursor.channel, rows: 1, channels: 1};

  /** Command. Changes the cursor's cell and moves down by the edit step. */
  function enter(label, mutate) {
    const {row, channel} = cursor;
    change(label, current => current.map((cells, r) => r === row ? cells.map((cell, c) => c === channel ? mutate(cell) : cell) : cells));
    moveTo(row + prefs.step, channel, cursor.field);
  }

  /** Command. Copies the selection (or the cursor's cell). */
  const copy = () => { prefs.clipboard = readCells(getCart().patterns[app.selectedPattern].rows, target()); };

  /** Command. Clears the selection (or the cursor's field group). */
  function clear() {
    if (selection) change("clear", current => mapCells(current, selection, () => ({note: 0, inst: -1, vol: -1, fx: "", param: 0})));
    else enter("clear", cell => clearField(cell, FIELDS[cursor.field]));
  }

  /** Command. Pastes the clipboard at the cursor's cell. */
  function paste() {
    if (!prefs.clipboard) return;
    const block = $state.snapshot(prefs.clipboard);
    change("paste", current => writeCells(current, cursor.row, cursor.channel, block));
  }

  /** Command. Transposes the selection (or the cursor's cell). */
  const transpose = semitones => change("transpose", current => mapCells(current, target(), cell => transposeCell(cell, semitones)));

  /** Command. Enters a note at the cursor with the selected instrument, and plays it until the key is released. */
  function enterNote(note, code) {
    if (note < 1 || note > NOTE_MAX) return;  // outside C1..B8: no tracker note
    const channel = cursor.channel;
    enter("note", cell => ({...cell, note, inst: app.selectedInstrument}));
    audio.playNote(channel, note + NOTE_BASE_MIDI, app.selectedInstrument, 0);
    HELD.set(code, channel);
  }

  /** Command. The tracker keys. Handled keys stop here, so the editor and a running game do not see them. */
  function keydown(event) {
    if (event.altKey) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase(), field = FIELDS[cursor.field];
    const run = action => { event.preventDefault(); event.stopPropagation(); action(); };
    if (mod) {
      if (key === "c") run(copy);
      else if (key === "x") run(() => { copy(); clear(); });
      else if (key === "v") run(paste);
      else if (key === "a") run(() => { anchor = {row: 0, channel: 0}; prefs.cursor = {...cursor, row: PATTERN_ROWS - 1, channel: CHANNELS - 1}; });
      else if (key === "arrowup" || key === "arrowdown") run(() => transpose((key === "arrowup" ? 1 : -1) * (event.shiftKey ? OCTAVE : 1)));
      return;
    }
    const moves = {arrowup: [-1, 0], arrowdown: [1, 0], pageup: [-PAGE_ROWS, 0], pagedown: [PAGE_ROWS, 0]};
    if (key in moves) run(() => moveTo(cursor.row + moves[key][0], cursor.channel, cursor.field, event.shiftKey));
    else if (key === "arrowleft" || key === "arrowright") run(() => event.shiftKey ? moveTo(cursor.row, cursor.channel + (key === "arrowright" ? 1 : -1), cursor.field, true) : stepField(key === "arrowright" ? 1 : -1, false));
    else if (key === "tab") run(() => moveTo(cursor.row, (cursor.channel + (event.shiftKey ? CHANNELS - 1 : 1)) % CHANNELS, 0));
    else if (key === "home" || key === "end") run(() => moveTo(key === "home" ? 0 : PATTERN_ROWS - 1, cursor.channel, cursor.field, event.shiftKey));
    else if (key === "escape") { anchor = null; }  // not stopped: the editor also stops playback
    else if (key === "delete") run(clear);
    else if (key === "insert") run(() => change("insert row", current => shiftChannel(current, cursor.channel, cursor.row, true)));
    else if (key === "backspace") run(() => change("delete row", current => shiftChannel(current, cursor.channel, cursor.row, false)));
    else if (field === "note" && (key === "1" || key === "=")) run(() => enter("note off", cell => ({...cell, note: NOTE_OFF, inst: -1})));
    else if (field === "note" && pianoSemitone(event.code) !== null && !event.shiftKey) run(() => { if (!event.repeat) enterNote((prefs.octave - 1) * OCTAVE + pianoSemitone(event.code) + 1, event.code); });
    else if (field === "fx" && key.toUpperCase() in TRACKER_EFFECTS && key.length === 1) run(() => enter("effect", cell => ({...cell, fx: key.toUpperCase()})));
    else if (field !== "note" && field !== "fx" && key.length === 1 && HEX.includes(key)) run(() => {
      const cell = getCart().patterns[app.selectedPattern].rows[cursor.row][cursor.channel];
      if (field.startsWith("param") && !cell.fx) return;  // a parameter belongs to an effect: type the effect letter first
      enter("value", before => typeDigit(before, field, HEX.indexOf(key), INSTRUMENT_COUNT));
    });
    else if (key === ".") run(() => enter("clear", cell => clearField(cell, field)));
  }

  /** Command. Releases a piano note held for audition. */
  function keyup(event) {
    if (!HELD.has(event.code)) return;
    audio.releaseNote(HELD.get(event.code));
    HELD.delete(event.code);
  }

  /** Query. The row, channel and field under a pointer position, or null outside the cells. */
  function hit(x, y) {
    const element = document.elementFromPoint(x, y)?.closest("[data-channel]");
    if (!element || !grid.contains(element)) return null;
    const fieldElement = document.elementFromPoint(x, y)?.closest("[data-field]");
    return {row: Number(element.dataset.row), channel: Number(element.dataset.channel), field: fieldElement ? Number(fieldElement.dataset.field) : 0};
  }

  /** Command. Click puts the cursor on a field (Shift extends the selection); a drag selects a block. */
  function pointerDown(event) {
    if (event.button !== 0) return;
    const at = hit(event.clientX, event.clientY);
    if (!at) return;
    grid.focus();
    moveTo(at.row, at.channel, at.field, event.shiftKey);
    if (!event.shiftKey) anchor = {row: at.row, channel: at.channel};
    dragging = true;
    grid.setPointerCapture(event.pointerId);
  }

  /** Command. Extends a drag selection. */
  function pointerMove(event) {
    if (!dragging) return;
    const at = hit(event.clientX, event.clientY);
    if (at && (at.row !== cursor.row || at.channel !== cursor.channel)) prefs.cursor = {...at, field: cursor.field};
  }

  /** Command. Ends a drag; a click without a drag leaves no selection. */
  function pointerUp() {
    dragging = false;
    if (anchor && anchor.row === cursor.row && anchor.channel === cursor.channel) anchor = null;
  }

  /** Pure function. Two-digit row number. @example pad2(4) // "04" */
  const pad2 = value => String(value).padStart(2, "0");
  /** Pure function. Is a field's text empty (dots)? @example blank("..") // true */
  const blank = text => /^\.+$/.test(text);
</script>

<div class={["grid", {focused}]} bind:this={grid} role="grid" tabindex="0" aria-label="Pattern {pad2(app.selectedPattern)}"
  {@attach listen({keydown, keyup, pointerdown: pointerDown, pointermove: pointerMove, pointerup: pointerUp, pointercancel: pointerUp, focus: () => { focused = true; }, blur: () => { focused = false; }})}>
  {#each rows as cells, row}
    <div class={["row", {beat: row % ROWS_PER_BEAT === 0, "cursor-row": row === cursor.row, playing: row === playRow}]} role="row" data-row={row}>
      <span class="number" role="rowheader">{pad2(row)}</span>
      {#each cells as text, channel}
        <span class={["cell", {selected: inCellBox(selection, row, channel), muted: mutedChannels[channel]}]} role="gridcell" data-row={row} data-channel={channel}>
          {#each [[text.note, 0], [text.inst[0], 1], [text.inst[1], 2], [text.vol, 3], [text.fx, 4], [text.param[0], 5], [text.param[1], 6]] as [part, field]}
            {#if field === 1 || field === 3 || field === 4}{" "}{/if}<span class={["field", {blank: blank(part), cursor: row === cursor.row && channel === cursor.channel && field === cursor.field}]} data-field={field}>{part}</span>
          {/each}
        </span>
      {/each}
    </div>
  {/each}
</div>

<style>
  /* No scroll bar (it would narrow the channels off the bar squares above): the wheel, the keys and the playhead scroll it. */
  .grid { flex: 1; min-height: var(--zero); overflow: hidden auto; scrollbar-width: none; outline: none; background: var(--canvas);
    font-family: var(--font-code); font-size: var(--font-size-normal); letter-spacing: normal; font-variant-ligatures: none;  /* "===" is a note-off, not an arrow ligature */
    cursor: text; user-select: none; touch-action: none; }
  /* Columns: a row number square, then four channels of three squares; each starts on the line of the bar squares above it. */
  .row { width: var(--tracker-width); display: grid; grid-template-columns: var(--toolbar-step) repeat(4, calc(3 * var(--toolbar-step))) var(--line-width); height: var(--tracker-row); line-height: var(--tracker-row); }
  .row::after { content: ""; background: var(--line); }  /* the grid's right line, under the last channel's right edge in the bars above */
  .row.beat { background: var(--tracker-beat); }
  .row.cursor-row { background: var(--tracker-cursor-row); }
  .row.playing { background: var(--tracker-play); }
  .number { text-align: center; color: var(--muted); }
  .beat .number { color: var(--text); }
  .playing .number { color: var(--accent); }
  .cell { border-left: var(--line-width) solid var(--line); text-align: center; white-space: pre; color: var(--text); }
  .cell.selected { background: var(--selection); }
  .cell.muted { opacity: var(--disabled-ink); }
  .field.blank { color: var(--muted); }
  .field.cursor { background: var(--selection); color: var(--text); }
  .focused .field.cursor { background: var(--accent); color: var(--accent-contrast); }
</style>
