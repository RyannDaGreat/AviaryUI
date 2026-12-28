<!--
  Piano roll: the selected channel's notes in the selected pattern on a keyboard-and-grid canvas, with a lane under it
  (velocity; for a singing voice also vibrato, breath, dynamics and a pitch-bend curve) and, for a voice, a lyrics bar: the
  selected note's lyric and phonemes, previous and next note, the phoneme view, and the Lyrics panel for a whole text.
  Draw tool: click an empty cell to add a note (drag sideways to set its length), drag a note to move it, drag its right end to
  resize, right-click or right-drag to erase. Select tool (or Shift): drag a box. Delete, Ctrl+A/C/X/V/D, arrows and Ctrl+Q
  quantize work on the selection. Ctrl+wheel zooms time, Alt+wheel zooms the rows. Keys on the left play the channel.
-->
<script>
  import {tick, untrack} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import LyricsDialog from "./LyricsDialog.svelte";
  import {app, edit, beginGesture, endGesture, selectedPattern, selectedChannel, noteOn, noteOff, previewNote} from "../state/app.svelte.js";
  import {theme} from "../state/theme.svelte.js";
  import {createNote, uid} from "../model/project.js";
  import {STEP, NOTE_NAMES, barTicks, snapTick, floorTick, pitchName, formatPosition} from "../model/time.js";
  import {patternTickAt, clamp01, ensureNotes, quantizeNotes, scalePitchClasses, SCALES} from "../model/notes.js";
  import {MIDI_PITCH_COUNT, tickToX, xToTick, pitchToY, yToPitch, hitNote, notesInRect, lengthToHold} from "../model/roll.js";
  import {drawGrid, drawKeys, drawRuler, drawLane} from "./rollDraw.js";
  import {LANES, LANE_NAMES, laneValue, valueAtFraction, addBendPoint, nearestBendPoint, BEND_LANE_SEMITONES} from "../model/lanes.js";
  import {orderedNotes, flowText, typedFlow, noteLabel, editorText, notesText, trackLine, fitLyrics, HOLD_LYRIC} from "../model/lyrics.js";
  import {tokenizeLyrics} from "../audio/voice/lyricText.js";
  import {startSinging} from "../state/channels.svelte.js";
  import {parsePhonemes} from "../audio/voice/pronounce.js";
  import {checkOneSyllable} from "../audio/voice/phonemes.js";

  const KEYS_UNITS = 2, RULER_UNITS = 0.75, ROW_UNITS = 0.5, LANE_UNITS = 2;  // sizes in toolbar squares
  const EDGE_GRAB_PX = 7;  // width of a note's right-end resize handle
  const PREVIEW_SECONDS = 0.25;
  const DEFAULT_VELOCITY = 0.8;
  const ZOOM_PER_WHEEL_PIXEL = 0.0015;  // zoom factor exponent per wheel delta pixel
  const ZOOM_BUTTON_FACTOR = 1.35;
  const LANE_PICK_PX = 8;  // how close (pixels) a click in the velocity lane must be to a note's bar
  const BEND_PICK_PX = 9;  // how close (pixels) a click in the bend lane must be to a point to grab it
  const VOICE_PREVIEW_SECONDS = 0.5;  // a note's syllable is sung this long after its lyric is typed
  const LANE_ITEMS = LANE_NAMES.map(value => ({value, label: value === "bend" ? "Bend" : LANES[value].label}));
  const SNAPS = [{value: 96, label: "1/4"}, {value: 48, label: "1/8"}, {value: 24, label: "1/16"}, {value: 12, label: "1/32"}, {value: 32, label: "1/8 triplet"}, {value: 16, label: "1/16 triplet"}, {value: 0, label: "Off"}];
  const ROOTS = NOTE_NAMES.map((label, value) => ({value, label}));
  const SCALE_ITEMS = Object.keys(SCALES).map(value => ({value, label: value}));

  let scroller = $state(), canvas = $state(), laneCanvas = $state();
  let unit = $state(40);  // the toolbar square in pixels, read from the theme
  let viewport = $state({width: 800, height: 400});
  let scroll = $state({x: 0, y: 0});
  let pixelsPerTick = $state(0);  // set from the unit on mount: one step = one square
  let rowHeight = $state(0);
  let tool = $state("draw");
  let grid = $state(STEP);
  let ghosts = $state(true);
  let scaleRoot = $state(0), scaleName = $state("chromatic");
  let selected = $state(new Set());
  let marquee = $state(null);
  let colors = $state(null);
  let lastDuration = STEP;
  let gesture = null;
  let clipboard = [];
  let lyricsDialog, lyricInput = $state(), phonemeInput = $state();
  let laneMode = $state("velocity"), phonemeView = $state(false);
  let lyricText = $state(""), phonemeText = $state("");

  const pattern = $derived(selectedPattern());
  const channel = $derived(selectedChannel());
  const notes = $derived(pattern && channel ? pattern.notes[channel.id] ?? [] : []);
  const isVoice = $derived(channel?.instrument.type === "voice");
  const lane = $derived(isVoice ? laneMode : "velocity");
  const current = $derived(orderedNotes(notes.filter(note => selected.has(note.id)))[0] ?? null);  // the note the lyrics bar edits: the first selected one
  const bendNote = $derived(selected.size === 1 ? current : null);
  const timeSig = $derived(app.project.timeSig);
  const bar = $derived(barTicks(timeSig));
  const keysWidth = $derived(KEYS_UNITS * unit), rulerHeight = $derived(RULER_UNITS * unit), laneHeight = $derived(LANE_UNITS * unit);
  const scaleClasses = $derived(new Set(scalePitchClasses(scaleRoot, scaleName)));
  const contentWidth = $derived(pattern ? tickToX(pattern.length + bar, pixelsPerTick) : 0);  // a spare bar past the end: room to draw beyond the pattern
  const view = $derived({pixelsPerTick, rowHeight, scrollX: scroll.x, scrollY: scroll.y, keysWidth, rulerHeight, width: viewport.width, height: viewport.height});
  const nowTick = $derived(app.playing && pattern ? patternTickAt(app.project, app.mode, pattern.id, app.position) : null);
  const nowX = $derived(nowTick === null ? null : keysWidth + tickToX(nowTick, pixelsPerTick) - scroll.x);

  /** Query. Resolve the CSS tokens the canvases paint with into concrete colour strings. */
  function readColors() {
    const probe = document.createElement("div");
    document.body.append(probe);
    const get = name => { probe.style.color = `var(--${name})`; return getComputedStyle(probe).color; };
    const style = getComputedStyle(document.documentElement);
    const result = {
      background: get("background"), panel: get("panel"), line: get("line"), strongLine: get("strong-line"), text: get("text"), muted: get("muted"), accent: get("accent"),
      accentContrast: get("accent-contrast"), keyWhite: get("key-white"), keyBlack: get("key-black"), keyLabel: get("key-label"), rowWhite: get("roll-row-white"),
      rowBlack: get("roll-row-black"), scaleTint: get("roll-scale"), beyond: get("roll-beyond"), marqueeFill: get("roll-marquee"), noteBase: get("roll-note-base"),
      noteEdge: get("roll-note-edge"), noteText: get("roll-note-text"), gridLine: get("grid-line"), gridBeat: get("grid-beat"), gridBar: get("grid-bar"),
      fontCode: style.getPropertyValue("--font-code"), fontSizeSmall: parseFloat(getComputedStyle(probe).fontSize) * 0.68,
    };
    probe.remove();
    return result;
  }

  /** Command. Re-read the colours after the theme attributes are on <html>. */
  $effect(() => {
    theme.family; theme.mode;
    tick().then(() => requestAnimationFrame(() => { colors = readColors(); }));
  });

  /** Command. Read the square size, size the view, and keep it in step with the scroller. */
  $effect(() => {
    if (!scroller) return;
    untrack(() => {
      unit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--toolbar-height"));
      pixelsPerTick ||= (unit - 1) / STEP;
      rowHeight ||= unit * ROW_UNITS;
    });
    const observer = new ResizeObserver(() => { viewport = {width: scroller.clientWidth, height: scroller.clientHeight}; });
    observer.observe(scroller);
    return () => observer.disconnect();
  });

  /** Command. Ctrl+wheel zooms time about the pointer, Alt+wheel zooms rows; other wheel input scrolls natively. */
  $effect(() => {
    if (!canvas) return;
    const onwheel = event => {
      if (!event.ctrlKey && !event.altKey) return;
      event.preventDefault();
      const box = canvas.getBoundingClientRect(), factor = Math.exp(-event.deltaY * ZOOM_PER_WHEEL_PIXEL);
      if (event.ctrlKey) zoomTime(factor, event.clientX - box.left - keysWidth);
      else zoomRows(factor, event.clientY - box.top - rulerHeight);
    };
    canvas.addEventListener("wheel", onwheel, {passive: false});
    return () => canvas.removeEventListener("wheel", onwheel);
  });

  /** Command. Multiply the time zoom, keeping the tick under `anchor` (pixels from the grid's left) fixed. Zoom has no limit beyond staying positive. */
  async function zoomTime(factor, anchor = (viewport.width - keysWidth) / 2) {
    const anchorTick = xToTick(scroll.x + anchor, pixelsPerTick);
    pixelsPerTick *= factor;
    await tick();
    scroller.scrollLeft = tickToX(anchorTick, pixelsPerTick) - anchor;
  }
  /** Command. Multiply the row zoom, keeping the row under `anchor` (pixels from the grid's top) fixed. */
  async function zoomRows(factor, anchor = (viewport.height - rulerHeight) / 2) {
    const anchorY = (scroll.y + anchor) / rowHeight;
    rowHeight *= factor;
    await tick();
    scroller.scrollTop = anchorY * rowHeight - anchor;
  }

  /** Command. When the channel or pattern changes: clear the selection and scroll to the notes (middle C when empty). */
  $effect(() => {
    const patternId = app.patternId, channelId = app.channelId;
    if (!scroller) return;
    untrack(() => {
      selected = new Set();
      const pitches = (app.project.patterns.find(each => each.id === patternId)?.notes[channelId] ?? []).map(note => note.pitch).sort((a, b) => a - b);
      const middle = pitches.length ? pitches[Math.floor(pitches.length / 2)] : 60;
      tick().then(() => {
        scroller.scrollTop = pitchToY(middle, rowHeight) - (viewport.height - rulerHeight) / 2;
        scroller.scrollLeft = 0;
      });
    });
  });

  /** Command. Paint all three canvases. Every state read here re-runs the painting. */
  $effect(() => {
    if (!canvas || !colors || !pattern || !channel) return;
    const dpr = window.devicePixelRatio || 1;
    for (const [element, height] of [[canvas, viewport.height], [laneCanvas, laneHeight]]) {
      element.width = Math.round(viewport.width * dpr); element.height = Math.round(height * dpr);
      element.style.width = `${viewport.width}px`; element.style.height = `${height}px`;
    }
    const data = {notes, ghosts: ghosts ? ghostNotes() : [], selected, color: channel.color, timeSig, grid, patternLength: pattern.length, scaleClasses, marquee,
      lane, bendNote, noteText: isVoice ? note => noteLabel(note, phonemeView) : note => pitchName(note.pitch)};
    const ctx = canvas.getContext("2d"), laneCtx = laneCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); laneCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = colors.background; ctx.fillRect(0, 0, viewport.width, viewport.height);
    drawGrid(ctx, viewport, view, colors, dpr, data);
    drawKeys(ctx, viewport, view, colors, dpr, app.held);
    drawRuler(ctx, viewport, view, colors, dpr, data);
    drawLane(laneCtx, {width: viewport.width, height: laneHeight}, view, colors, dpr, data);
  });

  /** Query. Other channels' notes in this pattern, drawn faint behind the editable ones. */
  function ghostNotes() {
    return app.project.channels.filter(each => each.id !== channel.id && pattern.notes[each.id]?.length).map(each => ({color: each.color, notes: pattern.notes[each.id]}));
  }

  /** Command. Mirror the scroller's position into state. */
  function onscroll() { scroll = {x: scroller.scrollLeft, y: scroller.scrollTop}; }

  /** Command. While playing, scroll sideways to keep the playhead visible. */
  $effect(() => {
    if (nowX === null || !scroller) return;
    if (nowX < keysWidth || nowX > viewport.width) scroller.scrollLeft = Math.max(0, tickToX(nowTick, pixelsPerTick) - viewport.width / 4);
  });

  /** Query. Pointer position as grid content pixels and the canvas-relative position. */
  function locate(event) {
    const box = canvas.getBoundingClientRect(), px = event.clientX - box.left, py = event.clientY - box.top;
    return {px, py, cx: px - keysWidth + scroll.x, cy: py - rulerHeight + scroll.y};
  }
  const snapOf = event => (event.altKey ? 0 : grid);  // Alt: place freely
  const keepLength = end => { if (end > pattern.length) pattern.length = lengthToHold(pattern.length, end, bar); };
  const clampPitch = pitch => Math.min(MIDI_PITCH_COUNT - 1, Math.max(0, pitch));

  /** Command. Select exactly these notes, or add them (Shift). */
  function select(list, add = false) { selected = new Set([...(add ? selected : []), ...list.map(note => note.id)]); }

  /** Command. Double-click on a note of a voice channel: the cursor goes to the Lyric field with its text selected, to type the lyric. (A pointerdown event has no click count, so this is the dblclick event.) */
  async function doubleClick(event) {
    if (!isVoice) return;
    const {px, py, cx, cy} = locate(event);
    if (py < rulerHeight || px < keysWidth || !hitNote(notes, cx, cy, view, EDGE_GRAB_PX)) return;
    await tick();
    lyricInput?.focus();
    lyricInput?.select();
  }

  /** Command. Pointer down on the roll: a key, the ruler, a note, or empty space, by tool and button. */
  function down(event) {
    const {px, py, cx, cy} = locate(event);
    canvas.focus({preventScroll: true});
    if (py < rulerHeight) return;
    if (px < keysWidth) {
      const pitch = yToPitch(cy, rowHeight);
      gesture = {kind: "key", pitch};
      noteOn(pitch, DEFAULT_VELOCITY);
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    const hit = hitNote(notes, cx, cy, view, EDGE_GRAB_PX);
    if (event.button === 2) {
      beginGesture();
      gesture = {kind: "erase"};
      if (hit) erase(hit.note);
    } else if (event.button === 0 && hit) {
      if (event.shiftKey && selected.has(hit.note.id)) { selected = new Set([...selected].filter(id => id !== hit.note.id)); return; }
      if (!selected.has(hit.note.id)) select([hit.note], event.shiftKey);
      beginGesture();
      if (event.ctrlKey && hit.zone === "body") duplicateSelection();
      const group = selectedNotes();
      if (hit.zone === "edge") gesture = {kind: "resize", origin: group.map(note => ({note, dur: note.dur})), startTick: xToTick(cx, pixelsPerTick) };
      else {
        gesture = {kind: "move", origin: group.map(note => ({note, tick: note.tick, pitch: note.pitch})), startTick: xToTick(cx, pixelsPerTick), startPitch: yToPitch(cy, rowHeight), lastPitch: hit.note.pitch};
        previewNote(channel.id, hit.note.pitch, hit.note.vel, PREVIEW_SECONDS, $state.snapshot(hit.note));
      }
    } else if (event.button === 0 && tool === "draw" && !event.shiftKey) {
      beginGesture();
      const tickAt = Math.max(0, floorTick(xToTick(cx, pixelsPerTick), snapOf(event))), pitch = yToPitch(cy, rowHeight);
      const note = createNote(tickAt, pitch, grid > 1 ? Math.max(grid, lastDuration) : lastDuration, DEFAULT_VELOCITY);
      ensureNotes(pattern, channel.id).push(note);
      keepLength(note.tick + note.dur);
      select([note]);
      previewNote(channel.id, pitch, note.vel, PREVIEW_SECONDS);
      const placed = pattern.notes[channel.id].find(each => each.id === note.id);
      gesture = {kind: "resize", origin: [{note: placed, dur: placed.dur}], startTick: placed.tick + placed.dur, created: true};
    } else if (event.button === 0) {
      gesture = {kind: "marquee", x0: cx, y0: cy, base: event.shiftKey ? new Set(selected) : new Set()};
      if (!event.shiftKey) selected = new Set();
    } else return;
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  /** Query. The live note objects of the selection. */
  const selectedNotes = () => notes.filter(note => selected.has(note.id));

  /** Command. Delete one note. */
  function erase(note) {
    pattern.notes[channel.id] = pattern.notes[channel.id].filter(each => each.id !== note.id);
    selected.delete(note.id);
  }

  /** Command. Copy the selected notes in place and select the copies (Ctrl-drag, Ctrl+D). */
  function duplicateSelection() {
    const copies = selectedNotes().map(note => ({...$state.snapshot(note), id: uid()}));
    pattern.notes[channel.id].push(...copies);
    selected = new Set(copies.map(note => note.id));
  }

  /** Command. Pointer move: continue the running gesture, else show the right cursor. */
  function move(event) {
    const {px, py, cx, cy} = locate(event);
    if (!gesture) {
      const hit = px >= keysWidth && py >= rulerHeight ? hitNote(notes, cx, cy, view, EDGE_GRAB_PX) : null;
      canvas.style.cursor = px < keysWidth && py >= rulerHeight ? "pointer" : hit?.zone === "edge" ? "ew-resize" : hit ? "grab" : tool === "draw" ? "crosshair" : "default";
      return;
    }
    const grid_ = snapOf(event), now = xToTick(cx, pixelsPerTick);
    if (gesture.kind === "move") {
      const deltaTick = snapTick(now - gesture.startTick, grid_), deltaPitch = yToPitch(cy, rowHeight) - gesture.startPitch;
      for (const {note, tick, pitch} of gesture.origin) { note.tick = Math.max(0, tick + deltaTick); note.pitch = clampPitch(pitch + deltaPitch); keepLength(note.tick + note.dur); }
      const lead = gesture.origin[0].note.pitch;
      if (lead !== gesture.lastPitch) { gesture.lastPitch = lead; previewNote(channel.id, lead, gesture.origin[0].note.vel, PREVIEW_SECONDS, $state.snapshot(gesture.origin[0].note)); }
    } else if (gesture.kind === "resize") {
      const delta = snapTick(now - gesture.startTick, grid_);
      for (const {note, dur} of gesture.origin) { note.dur = Math.max(grid_ > 1 ? grid_ : 1, dur + delta); keepLength(note.tick + note.dur); }
      lastDuration = gesture.origin[0].note.dur;
    } else if (gesture.kind === "erase") {
      const hit = hitNote(notes, cx, cy, view, 0);
      if (hit) erase(hit.note);
    } else if (gesture.kind === "marquee") {
      marquee = {x0: gesture.x0, y0: gesture.y0, x1: cx, y1: cy};
      select(notesInRect(notes, marquee, view), false);
      selected = new Set([...gesture.base, ...selected]);
    } else if (gesture.kind === "key") {
      const pitch = yToPitch(cy, rowHeight);
      if (px >= 0 && px < keysWidth && pitch !== gesture.pitch) { noteOff(gesture.pitch); gesture.pitch = pitch; noteOn(pitch, DEFAULT_VELOCITY); }
    }
  }

  /** Command. Pointer up: finish the gesture as one undo step. */
  function up() {
    if (!gesture) return;
    if (gesture.kind === "key") noteOff(gesture.pitch);
    else endGesture();
    marquee = null;
    gesture = null;
  }

  /** Command. Pointer down or move in a value lane: set the value of the note whose bar is under the pointer (the whole selection when it is part of it). */
  function laneSet(event) {
    const box = laneCanvas.getBoundingClientRect();
    const x = event.clientX - box.left - keysWidth + scroll.x, fraction = 1 - (event.clientY - box.top) / box.height;
    let best = null;
    for (const note of notes) {
      const distance = Math.abs(tickToX(note.tick, pixelsPerTick) + LANE_PICK_PX / 2 - x);
      if (distance <= LANE_PICK_PX && (!best || distance < best.distance)) best = {note, distance};
    }
    if (!best) return;
    const targets = selected.has(best.note.id) ? selectedNotes() : [best.note];
    for (const note of targets) note[LANES[lane].key] = valueAtFraction(lane, fraction);
  }

  /** Query. The bend lane's pointer in the selected note's own terms: {t: 0..1 along the note, s: semitones, near: index of a point within reach, or -1}. */
  function bendAt(event) {
    const box = laneCanvas.getBoundingClientRect(), note = bendNote;
    const x0 = tickToX(note.tick, pixelsPerTick), width = tickToX(note.dur, pixelsPerTick);
    const px = event.clientX - box.left - keysWidth + scroll.x, py = event.clientY - box.top;
    const t = Math.min(1, Math.max(0, (px - x0) / width)), s = (0.5 - py / box.height) * 2 * BEND_LANE_SEMITONES;
    const near = nearestBendPoint(note.bend, point => Math.hypot(x0 + point.t * width - px, (0.5 - point.s / BEND_LANE_SEMITONES / 2) * box.height - py), BEND_PICK_PX);
    return {t, s: Math.min(BEND_LANE_SEMITONES, Math.max(-BEND_LANE_SEMITONES, s)), near, inside: px >= x0 - BEND_PICK_PX && px <= x0 + width + BEND_PICK_PX};
  }
  function laneDown(event) {
    if (event.button !== 0 && event.button !== 2) return;
    beginGesture();
    gesture = {kind: "lane"};
    laneCanvas.setPointerCapture(event.pointerId);
    if (lane !== "bend") { if (event.button === 0) laneSet(event); return; }
    if (!bendNote) return;
    const at = bendAt(event);
    if (event.button === 2 || event.altKey) {
      if (at.near >= 0) bendNote.bend = bendNote.bend.filter((_, index) => index !== at.near);
      return;
    }
    if (!at.inside) return;
    const point = at.near >= 0 ? bendNote.bend[at.near] : {t: at.t, s: at.s};
    if (at.near < 0) bendNote.bend = addBendPoint(bendNote.bend, point);
    gesture = {kind: "bend", t: point.t, s: point.s};
    previewNote(channel.id, bendNote.pitch, bendNote.vel, VOICE_PREVIEW_SECONDS, $state.snapshot(bendNote));
  }
  function laneMove(event) {
    if (gesture?.kind === "lane") laneSet(event);
    else if (gesture?.kind === "bend") {
      const at = bendAt(event), point = bendNote.bend.find(each => each.t === gesture.t && each.s === gesture.s);
      if (!point) return;
      point.t = at.t; point.s = at.s;
      gesture.t = at.t; gesture.s = at.s;
      bendNote.bend = [...bendNote.bend].sort((a, b) => a.t - b.t);
    }
  }

  /** Command. Select the note before or after the current one in singing order, scroll it into view and keep the lyric field ready. */
  function stepNote(delta) {
    const ordered = orderedNotes(notes);
    const index = current ? ordered.findIndex(note => note.id === current.id) : -1;
    const target = ordered[index < 0 ? (delta > 0 ? 0 : ordered.length - 1) : index + delta];
    if (!target) return;
    selected = new Set([target.id]);
    const x = tickToX(target.tick, pixelsPerTick), visible = viewport.width - keysWidth;
    if (x < scroll.x || x + tickToX(target.dur, pixelsPerTick) > scroll.x + visible) scroller.scrollLeft = Math.max(0, x - visible / 4);
    previewNote(channel.id, target.pitch, target.vel, VOICE_PREVIEW_SECONDS, $state.snapshot(target));
  }

  /** Command. The lyrics bar's fields follow the current note. */
  $effect(() => {
    lyricText = current ? editorText(current, false) : "";
    phonemeText = current?.ph?.join(" ") ?? "";
  });

  /**
   * Command. A typed lyric goes on the current note and, for a word of several syllables, on the notes after it (one undo
   * step), and the voice sings it. Returns how many notes were filled, or -1 when the text is not usable (the message is in
   * the status bar).
   */
  function commitLyric() {
    if (!current) return 0;
    const ordered = orderedNotes(notes), targets = ordered.slice(ordered.findIndex(note => note.id === current.id));
    let flow;
    try { flow = typedFlow(targets, lyricText); } catch (error) { app.status = error.message; return -1; }
    const same = flow.changes.every(change => { const note = notes.find(each => each.id === change.id); return change.lyric === (note.lyric ?? "") && change.ph.join(" ") === (note.ph ?? []).join(" "); });
    if (!same) edit(() => { for (const change of flow.changes) { const note = notes.find(each => each.id === change.id); note.lyric = change.lyric; note.ph = change.ph; } });
    app.status = flow.leftover ? `${flow.leftover} syllables do not fit: no more notes` : "";
    return flow.changes.length;
  }
  /** Command. Typed phonemes replace the current note's sounds (the lyric text stays). */
  function commitPhonemes() {
    if (!current) return true;
    let ph;
    try { ph = checkOneSyllable(parsePhonemes(phonemeText)); } catch (error) { app.status = error.message; return false; }
    const note = current;
    if (ph.join(" ") !== (note.ph ?? []).join(" ")) edit(() => { note.ph = ph; });
    app.status = "";
    previewNote(channel.id, note.pitch, note.vel, VOICE_PREVIEW_SECONDS, $state.snapshot(note));
    return true;
  }
  /** Command. Keys in the lyric field: Enter, Space and Tab commit and go to the next note (Shift+Tab: the previous one). */
  async function lyricKey(event) {
    if (event.key === "Enter" || event.key === "Tab" || (event.key === " " && !lyricText.trim().startsWith("["))) {
      event.preventDefault();
      const filled = commitLyric();
      if (filled < 0) return;
      const note = current;
      if (note) previewNote(channel.id, note.pitch, note.vel, VOICE_PREVIEW_SECONDS, $state.snapshot(note));
      for (let step = 0; step < (event.shiftKey ? 1 : Math.max(1, filled)); step++) stepNote(event.shiftKey ? -1 : 1);
      await tick();
      lyricInput?.select();
    }
  }
  /** Command. Enter in the phonemes field applies them. */
  function phonemeKey(event) {
    if (event.key === "Enter") { event.preventDefault(); commitPhonemes(); }
  }

  /** Command. Open the Lyrics panel on the selected notes (two or more), or from the selected note to the end, or on every note. */
  function openLyrics() {
    const ordered = orderedNotes(notes), chosen = ordered.filter(note => selected.has(note.id));
    const first = chosen.length ? ordered.indexOf(chosen[0]) : 0;
    const targets = chosen.length > 1 ? chosen : ordered.slice(first);
    const scope = chosen.length > 1 ? "the selected notes" : chosen.length ? "this note and the ones after it" : "all notes of this channel";
    const line = trackLine(app.project, channel.id);
    lyricsDialog.open({text: notesText(targets), noteCount: targets.length, scope, fitCount: line.length, fit: text => fitPreview(line, text),
      apply: text => {
        const {changes, leftover} = flowText(targets, text);
        edit(() => { for (const change of changes) { const note = notes.find(each => each.id === change.id); note.lyric = change.lyric; note.ph = change.ph; } });
        app.status = leftover ? `Lyrics: ${changes.length} notes filled, ${leftover} syllables left over` : `Lyrics: ${changes.length} notes filled`;
      },
      clear: () => edit(() => { for (const target of targets) { const note = notes.find(each => each.id === target.id); delete note.lyric; delete note.ph; } })});
  }

  /**
   * Query (reads the pronunciation dictionary). What Fit lyrics would do with a text: one syllable per note over the whole
   * channel (every pattern, in song order), "_" on the surplus notes, extra syllables flagged. Nothing is changed until `apply`.
   *
   * @param {{id: string, tick: number, dur: number, pitch: number}[]} line - trackLine of the channel
   * @param {string} text
   * @returns {{rows: {position: string, pitch: string, lyric: string, kind: "word" | "hold" | "extra"}[], summary: string, extras: number, apply: () => void}}
   */
  function fitPreview(line, text) {
    const tokens = tokenizeLyrics(text), fit = fitLyrics(line, tokens), channelId = channel.id, name = channel.name;
    const rows = [
      ...fit.assignments.map((each, index) => ({position: formatPosition(line[index].tick, timeSig), pitch: pitchName(line[index].pitch), lyric: each.hold ? HOLD_LYRIC : each.lyric, kind: each.hold ? "hold" : "word"})),
      ...fit.extras.map(extra => ({position: "no note", pitch: "", lyric: extra, kind: "extra"})),
    ];
    const summary = `${tokens.length} syllables on ${line.length} notes: ${fit.holds} held with ${HOLD_LYRIC}${fit.extras.length ? `, ${fit.extras.length} extra syllables have no note` : ""}`;
    const apply = () => {
      const byId = new Map(app.project.patterns.flatMap(each => each.notes[channelId] ?? []).map(note => [note.id, note]));
      edit(() => { for (const change of fit.changes) { const note = byId.get(change.id); note.lyric = change.lyric; note.ph = change.ph; } });
      app.status = `Fit lyrics: ${fit.changes.length} notes of ${name} filled${fit.extras.length ? `, ${fit.extras.length} syllables left over` : ""}`;
    };
    return {rows, summary, extras: fit.extras.length, apply};
  }

  /** Command. A request to open the Lyrics panel (from "Sing" in the import summary or the button here) opens it once the channel is a voice. */
  $effect(() => {
    if (!app.wantLyrics || !isVoice || !pattern) return;
    app.wantLyrics = false;
    tick().then(openLyrics);
  });

  /** Command. Keyboard on the roll: delete, select all, clipboard, nudge, quantize. */
  function keydown(event) {
    const ctrl = event.ctrlKey || event.metaKey;
    const handled = () => { event.preventDefault(); };
    if (!pattern || !channel) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      handled();
      const gone = new Set(selected);
      if (gone.size) edit(() => { pattern.notes[channel.id] = notes.filter(note => !gone.has(note.id)); selected = new Set(); });
    } else if (ctrl && event.code === "KeyA") { handled(); select(notes); }
    else if (ctrl && event.code === "KeyD") { handled(); edit(() => duplicateSelection()); }
    else if (ctrl && (event.code === "KeyC" || event.code === "KeyX")) {
      handled();
      const group = selectedNotes();
      if (!group.length) return;
      const first = Math.min(...group.map(note => note.tick));
      clipboard = group.map(note => ({...$state.snapshot(note), tick: note.tick - first}));
      if (event.code === "KeyX") edit(() => { pattern.notes[channel.id] = notes.filter(note => !selected.has(note.id)); selected = new Set(); });
    } else if (ctrl && event.code === "KeyV") {
      handled();
      if (!clipboard.length) return;
      const at = floorTick(xToTick(scroll.x, pixelsPerTick), grid);
      const copies = clipboard.map(note => ({...note, id: uid(), tick: at + note.tick}));
      edit(() => { ensureNotes(pattern, channel.id).push(...copies); keepLength(Math.max(...copies.map(note => note.tick + note.dur))); });
      selected = new Set(copies.map(note => note.id));
    } else if (ctrl && event.code === "KeyQ") { handled(); quantize(); }
    else if (event.key === "Escape") { handled(); selected = new Set(); }
    else if (event.key.startsWith("Arrow") && selected.size) {
      handled();
      const step = grid > 1 ? grid : 1, group = selectedNotes();
      const octave = event.shiftKey ? 12 : 1;
      edit(() => {
        for (const note of group) {
          if (event.key === "ArrowLeft") note.tick = Math.max(0, note.tick - step);
          else if (event.key === "ArrowRight") { note.tick += step; keepLength(note.tick + note.dur); }
          else note.pitch = clampPitch(note.pitch + (event.key === "ArrowUp" ? octave : -octave));
        }
      });
      if (event.key === "ArrowUp" || event.key === "ArrowDown") previewNote(channel.id, group[0].pitch, group[0].vel, PREVIEW_SECONDS);
    }
  }

  /** Command. Quantize the selection (or every note when nothing is selected) to the grid. */
  function quantize() {
    if (!channel || !notes.length || grid <= 1) return;
    const group = selected.size ? selectedNotes() : notes;
    const changes = quantizeNotes(group, grid, 1, false);
    edit(() => group.forEach((note, index) => { note.tick = changes[index].tick; }));
  }

  const count = $derived(`${notes.length} note${notes.length === 1 ? "" : "s"}${selected.size ? ` · ${selected.size} selected` : ""}`);
</script>

<div class="theme-toolbar" aria-label="Piano roll bar">
  <button class="icon-button theme-control" class:active={tool === "draw"} type="button" aria-pressed={tool === "draw"} aria-label="Draw" onclick={() => { tool = "draw"; }}><iconify-icon icon="mdi:pencil"></iconify-icon></button>
  <button class="icon-button theme-control" class:active={tool === "select"} type="button" aria-pressed={tool === "select"} aria-label="Select" onclick={() => { tool = "select"; }}><iconify-icon icon="mdi:selection-drag"></iconify-icon></button>
  <div class="bar-slot sq-2"><Dropdown items={SNAPS} value={grid} ariaLabel="Snap" onchange={value => { grid = value; }} /></div>
  <button class="icon-button theme-control" type="button" aria-label="Quantize (Ctrl+Q)" disabled={!notes.length || grid <= 1} onclick={quantize}><iconify-icon icon="mdi:magnet"></iconify-icon></button>
  <div class="bar-slot sq-5"><SearchableDropdown label="Channel" items={app.project.channels.map(each => ({value: each.id, label: each.name}))} value={app.channelId} searchPlaceholder="Find channel" onchange={value => { app.channelId = value; }} /></div>
  {#if channel && !isVoice}<button class="theme-control sq-3" type="button" aria-label="Sing this track" title="Switch this channel to the Penguin Voice and put your lyrics on it" onclick={() => startSinging(channel.id)}><iconify-icon icon="mdi:microphone"></iconify-icon>Sing</button>{/if}
  <span class="bar-label joined-control sq-2">Scale</span>
  <div class="bar-slot sq-2"><Dropdown items={ROOTS} value={scaleRoot} ariaLabel="Scale root" onchange={value => { scaleRoot = value; }} /></div>
  <div class="bar-slot sq-4"><Dropdown items={SCALE_ITEMS} value={scaleName} ariaLabel="Scale" onchange={value => { scaleName = value; }} /></div>
  <div class="bar-fill"></div>
  <span class="bar-text count">{count}</span>
  <button class="icon-button theme-control" class:active={ghosts} type="button" aria-pressed={ghosts} aria-label="Show other channels" onclick={() => { ghosts = !ghosts; }}><iconify-icon icon="mdi:layers-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Zoom out" onclick={() => zoomTime(1 / ZOOM_BUTTON_FACTOR)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Zoom in" onclick={() => zoomTime(ZOOM_BUTTON_FACTOR)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
</div>

{#if isVoice}
  <div class="theme-toolbar" aria-label="Lyrics bar">
    <button class="theme-control sq-3" type="button" title="Put a whole text on the notes" onclick={openLyrics}><iconify-icon icon="mdi:text-box-edit-outline"></iconify-icon>Lyrics</button>
    <span class="bar-label joined-control sq-2">Lyric</span>
    <label class="bar-field"><input bind:this={lyricInput} aria-label="Lyric of the selected note" placeholder={current ? "type a syllable" : "select a note"} disabled={!current} bind:value={lyricText} onkeydown={lyricKey} /></label>
    <span class="bar-label joined-control sq-2">Sounds</span>
    <label class="bar-field"><input bind:this={phonemeInput} aria-label="Phonemes of the selected note" placeholder={current ? "HH AH L OW" : ""} disabled={!current} bind:value={phonemeText} onkeydown={phonemeKey} onchange={commitPhonemes} /></label>
    <button class="icon-button theme-control" type="button" aria-label="Previous note" disabled={!notes.length} onclick={() => stepNote(-1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Next note" disabled={!notes.length} onclick={() => stepNote(1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={phonemeView} type="button" aria-pressed={phonemeView} aria-label="Show phonemes on notes" onclick={() => { phonemeView = !phonemeView; }}><iconify-icon icon="mdi:alphabetical-variant"></iconify-icon></button>
    <div class="bar-slot sq-3"><Dropdown items={LANE_ITEMS} value={laneMode} ariaLabel="Lane" onchange={value => { laneMode = value; }} /></div>
  </div>
{/if}

<div class="roll">
  {#if !pattern || !channel}
    <p class="hint">Pick a pattern and a channel to edit notes.</p>
  {:else}
    <div class="scroller" bind:this={scroller} {onscroll} role="application" aria-label={`Piano roll, ${channel.name}`}>
      <div class="content" style:width={`${keysWidth + contentWidth}px`} style:height={`${rulerHeight + MIDI_PITCH_COUNT * rowHeight}px`}>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <canvas bind:this={canvas} tabindex="0" aria-label="Notes" onpointerdown={down} ondblclick={doubleClick} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={keydown} oncontextmenu={event => event.preventDefault()}></canvas>
      </div>
    </div>
    {#if nowX !== null && nowX >= keysWidth && nowX <= viewport.width}<div class="playhead" style:left={`${nowX}px`} style:top={`${rulerHeight}px`}></div>{/if}
    <canvas class="lane" bind:this={laneCanvas} aria-label={lane === "bend" ? "Pitch bend" : LANES[lane].label} onpointerdown={laneDown} onpointermove={laneMove} onpointerup={up} onpointercancel={up} oncontextmenu={event => event.preventDefault()}></canvas>
  {/if}
</div>

<LyricsDialog bind:this={lyricsDialog} />

<style>
  .count { flex: none; }
  .roll { flex: 1; min-height: var(--zero); position: relative; display: flex; flex-direction: column; background: var(--background); overflow: hidden; }
  .hint { margin: var(--space-large); color: var(--muted); }
  .scroller { flex: 1; min-height: var(--zero); overflow: auto; position: relative; }
  .content { position: relative; }
  canvas { display: block; touch-action: none; outline: none; }
  .content canvas { position: sticky; top: var(--zero); left: var(--zero); }
  .lane { flex: none; cursor: ns-resize; }
  .playhead { position: absolute; width: var(--line-width); bottom: calc(var(--toolbar-height) * 2); background: var(--playhead); pointer-events: none; z-index: var(--sticky-layer); }
</style>
