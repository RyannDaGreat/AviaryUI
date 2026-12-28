/**
 * Piano roll drawing: the keyboard, ruler, grid, notes and velocity lane on 2D canvases. Every function paints into a
 * context already scaled to CSS pixels; lines are one device pixel wide and snapped to the device grid.
 *
 * Shared argument shapes:
 *   view   = {pixelsPerTick, rowHeight, scrollX, scrollY, keysWidth, rulerHeight}  scroll in content pixels
 *   colors = resolved CSS colours (see readColors in PianoRoll.svelte)
 */
import {tickToX, pitchToY, MIDI_PITCH_COUNT, gridLines} from "../model/roll.js";
import {pitchName, barTicks, beatTicks} from "../model/time.js";
import {isBlackKey} from "../model/notes.js";
import {LANES, laneValue, laneFraction, BEND_LANE_SEMITONES} from "../model/lanes.js";

const MIN_LINE_GAP = 7;  // grid lines closer than this many pixels are thinned out (halved until they fit): a 1/32 grid zoomed far out would be a smear
const BLACK_KEY_FRACTION = 0.62;  // a black key's length as a fraction of the key column
const NOTE_LABEL_MIN_WIDTH = 34;  // notes narrower than this carry no pitch label
const NOTE_INSET = 1;  // notes sit one pixel inside their row so neighbours stay separate
const NOTE_FILL_MIN = 0.35;  // a quiet note keeps this much of its colour: velocity 0 is still visible
const GHOST_ALPHA = 0.28;
const BEND_DOT_RADIUS = 4;  // a bend point's handle in the bend lane
const BEND_LINE_ALPHA = 0.8;  // the pitch curve drawn over a note

/** Pure function. Snap a CSS-pixel coordinate to the device pixel grid. @example snap(10.3, 2) // 10.5 */
export const snap = (value, dpr) => Math.round(value * dpr) / dpr;

/** Command. Fill a one-device-pixel vertical line. */
function vline(ctx, x, y0, y1, dpr, color) { ctx.fillStyle = color; ctx.fillRect(snap(x, dpr), y0, 1 / dpr, y1 - y0); }
/** Command. Fill a one-device-pixel horizontal line. */
function hline(ctx, y, x0, x1, dpr, color) { ctx.fillStyle = color; ctx.fillRect(x0, snap(y, dpr), x1 - x0, 1 / dpr); }

/**
 * Pure function. The grid step actually drawn: the snap step doubled until its lines are at least MIN_LINE_GAP apart.
 *
 * Examples:
 *     >>> drawnStep(24, 1)    // 24 (24 px apart: fine)
 *     >>> drawnStep(24, 0.1)  // 96 (2.4 px apart: doubled until 7 px or more)
 */
export function drawnStep(step, pixelsPerTick) {
  let drawn = step;
  while (drawn * pixelsPerTick < MIN_LINE_GAP) drawn *= 2;
  return drawn;
}

/** Command. Paint the whole piano roll grid area: rows, grid lines, beyond-the-end shade, ghost notes, notes, marquee. */
export function drawGrid(ctx, size, view, colors, dpr, data) {
  const {width, height} = size, {keysWidth, rulerHeight, pixelsPerTick, rowHeight, scrollX, scrollY} = view;
  const {timeSig, grid, patternLength} = data;
  ctx.save();
  ctx.beginPath(); ctx.rect(keysWidth, rulerHeight, width - keysWidth, height - rulerHeight); ctx.clip();
  ctx.translate(keysWidth - scrollX, rulerHeight - scrollY);
  const left = scrollX, right = scrollX + width - keysWidth, top = scrollY, bottom = scrollY + height - rulerHeight;

  const firstRow = Math.max(0, Math.floor(top / rowHeight)), lastRow = Math.min(MIDI_PITCH_COUNT - 1, Math.ceil(bottom / rowHeight));
  for (let row = firstRow; row <= lastRow; row++) {
    const pitch = MIDI_PITCH_COUNT - 1 - row, y = row * rowHeight;
    const inScale = data.scaleClasses.has(((pitch % 12) + 12) % 12);
    ctx.fillStyle = isBlackKey(pitch) ? colors.rowBlack : colors.rowWhite;
    ctx.fillRect(left, y, right - left, rowHeight);
    if (inScale && data.scaleClasses.size < 12) { ctx.fillStyle = colors.scaleTint; ctx.fillRect(left, y, right - left, rowHeight); }
    if (pitch % 12 === 0) hline(ctx, y + rowHeight, left, right, dpr, colors.gridBar);
    else hline(ctx, y + rowHeight, left, right, dpr, colors.gridLine);
  }

  const step = drawnStep(grid > 1 ? grid : 1, pixelsPerTick);
  for (const line of gridLines(left / pixelsPerTick, right / pixelsPerTick, step, beatTicks(timeSig), barTicks(timeSig))) {
    vline(ctx, tickToX(line.tick, pixelsPerTick), top, bottom, dpr, line.kind === "bar" ? colors.gridBar : line.kind === "beat" ? colors.gridBeat : colors.gridLine);
  }
  const endX = tickToX(patternLength, pixelsPerTick);
  if (endX < right) { ctx.fillStyle = colors.beyond; ctx.fillRect(endX, top, right - endX, bottom - top); }
  vline(ctx, endX, top, bottom, dpr, colors.strongLine);

  for (const ghost of data.ghosts) drawNotes(ctx, ghost.notes, view, ghost.color, GHOST_ALPHA, null, colors, null);
  drawNotes(ctx, data.notes, view, data.color, 1, data.selected, colors, data.noteText);
  if (data.marquee) {
    const {x0, y0, x1, y1} = data.marquee;
    ctx.fillStyle = colors.marqueeFill; ctx.strokeStyle = colors.accent; ctx.lineWidth = 1 / dpr;
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  }
  ctx.restore();
}

/**
 * Command. Paint notes (content coordinates). Velocity sets how much of the colour fills the note; selected notes get an accent frame.
 * `noteText(note)` gives a note's label (null: no labels); a pitch bend is drawn as a line over the note, one row per semitone.
 */
function drawNotes(ctx, notes, view, color, alpha, selected, colors, noteText) {
  const {pixelsPerTick, rowHeight, scrollX, scrollY} = view;
  ctx.globalAlpha = alpha;
  ctx.font = `${Math.max(8, rowHeight * 0.55)}px ${colors.fontCode}`;
  ctx.textBaseline = "middle";
  for (const note of notes) {
    const x = tickToX(note.tick, pixelsPerTick), w = Math.max(2, note.dur * pixelsPerTick - NOTE_INSET), y = pitchToY(note.pitch, rowHeight) + NOTE_INSET, h = rowHeight - 2 * NOTE_INSET;
    if (x + w < scrollX || x > scrollX + view.width || y + h < scrollY || y > scrollY + view.height) continue;
    const isSelected = selected?.has(note.id);
    ctx.fillStyle = colors.noteBase;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = alpha * (NOTE_FILL_MIN + (1 - NOTE_FILL_MIN) * note.vel);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = alpha;
    if (isSelected) { ctx.strokeStyle = colors.text; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
    else { ctx.strokeStyle = colors.noteEdge; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
    if (note.bend?.length) {
      ctx.strokeStyle = colors.noteText; ctx.lineWidth = 1; ctx.globalAlpha = alpha * BEND_LINE_ALPHA; ctx.beginPath();
      const at = point => [x + point.t * w, y + h / 2 - point.s * rowHeight];
      ctx.moveTo(x, at(note.bend[0])[1]);
      for (const point of note.bend) ctx.lineTo(...at(point));
      ctx.lineTo(x + w, at(note.bend.at(-1))[1]); ctx.stroke(); ctx.globalAlpha = alpha;
    }
    if (noteText && w >= NOTE_LABEL_MIN_WIDTH) { ctx.fillStyle = colors.noteText; ctx.fillText(noteText(note), x + 4, y + h / 2 + 1); }
  }
  ctx.globalAlpha = 1;
}

/** Command. Paint the keyboard column (clipped under the ruler), with held keys lit. */
export function drawKeys(ctx, size, view, colors, dpr, held) {
  const {height} = size, {keysWidth, rulerHeight, rowHeight, scrollY} = view;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, rulerHeight, keysWidth, height - rulerHeight); ctx.clip();
  ctx.translate(0, rulerHeight - scrollY);
  ctx.font = `${Math.max(8, rowHeight * 0.55)}px ${colors.fontCode}`; ctx.textBaseline = "middle";
  const firstRow = Math.max(0, Math.floor(scrollY / rowHeight)), lastRow = Math.min(MIDI_PITCH_COUNT - 1, Math.ceil((scrollY + height) / rowHeight));
  for (let row = firstRow; row <= lastRow; row++) {
    const pitch = MIDI_PITCH_COUNT - 1 - row, y = row * rowHeight, black = isBlackKey(pitch);
    ctx.fillStyle = held[pitch] ? colors.accent : colors.keyWhite;
    ctx.fillRect(0, y, keysWidth, rowHeight);
    if (black) { ctx.fillStyle = held[pitch] ? colors.accent : colors.keyBlack; ctx.fillRect(0, y, keysWidth * BLACK_KEY_FRACTION, rowHeight); }
    hline(ctx, y + rowHeight, 0, keysWidth, dpr, colors.line);
    if (pitch % 12 === 0) { ctx.fillStyle = held[pitch] ? colors.accentContrast : colors.keyLabel; ctx.fillText(pitchName(pitch), keysWidth * BLACK_KEY_FRACTION + 4, y + rowHeight / 2 + 1); }
  }
  ctx.restore();
}

/** Command. Paint the ruler: bar numbers and beat ticks, the loop end, and the corner above the keyboard. */
export function drawRuler(ctx, size, view, colors, dpr, data) {
  const {width} = size, {keysWidth, rulerHeight, pixelsPerTick, scrollX} = view;
  ctx.fillStyle = colors.panel; ctx.fillRect(0, 0, width, rulerHeight);
  ctx.save();
  ctx.beginPath(); ctx.rect(keysWidth, 0, width - keysWidth, rulerHeight); ctx.clip();
  ctx.translate(keysWidth - scrollX, 0);
  const bar = barTicks(data.timeSig), beat = beatTicks(data.timeSig);
  ctx.font = `${colors.fontSizeSmall}px ${colors.fontCode}`; ctx.textBaseline = "middle";
  const first = scrollX / pixelsPerTick, last = (scrollX + width) / pixelsPerTick;
  const step = drawnStep(beat, pixelsPerTick);
  for (const line of gridLines(first, last, step, beat, bar)) {
    const x = tickToX(line.tick, pixelsPerTick), isBar = line.kind === "bar";
    vline(ctx, x, isBar ? 0 : rulerHeight / 2, rulerHeight, dpr, isBar ? colors.gridBar : colors.gridBeat);
    if (isBar) { ctx.fillStyle = colors.text; ctx.fillText(String(line.tick / bar + 1), x + 4, rulerHeight / 2); }
  }
  ctx.restore();
  hline(ctx, rulerHeight - 1 / dpr, 0, width, dpr, colors.line);
  vline(ctx, keysWidth, 0, rulerHeight, dpr, colors.line);
}

/**
 * Command. Paint the lane under the notes (its own canvas). Value lanes (see model/lanes.js): one bar per note start, height =
 * the note's value in that lane, selected notes framed. The bend lane draws the one selected note's pitch curve. The
 * lane scrolls horizontally with the grid.
 */
export function drawLane(ctx, size, view, colors, dpr, data) {
  const {width, height} = size, {keysWidth, pixelsPerTick, scrollX} = view;
  ctx.fillStyle = colors.background; ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath(); ctx.rect(keysWidth, 0, width - keysWidth, height); ctx.clip();
  ctx.translate(keysWidth - scrollX, 0);
  const left = scrollX / pixelsPerTick, right = (scrollX + width) / pixelsPerTick;
  const step = drawnStep(data.grid > 1 ? data.grid : 1, pixelsPerTick);
  for (const line of gridLines(left, right, step, beatTicks(data.timeSig), barTicks(data.timeSig))) {
    vline(ctx, tickToX(line.tick, pixelsPerTick), 0, height, dpr, line.kind === "bar" ? colors.gridBar : line.kind === "beat" ? colors.gridBeat : colors.gridLine);
  }
  if (data.lane === "bend") drawBend(ctx, height, view, colors, dpr, data);
  else {
    const barWidth = Math.max(3, Math.min(8, pixelsPerTick * 8)), centred = data.lane === "dynamics";
    if (centred) hline(ctx, height / 2, left * pixelsPerTick, right * pixelsPerTick, dpr, colors.strongLine);
    for (const note of data.notes) {
      const x = tickToX(note.tick, pixelsPerTick), top = (1 - laneFraction(data.lane, laneValue(data.lane, note))) * (height - 2 * dpr) + dpr;
      const y0 = centred ? height / 2 : height, y = Math.min(top, y0), h = Math.abs(y0 - top);
      if (x + barWidth < scrollX || x > scrollX + width) continue;
      ctx.fillStyle = data.color; ctx.fillRect(x, y, barWidth, Math.max(h, 1));
      if (data.selected.has(note.id)) { ctx.strokeStyle = colors.text; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, barWidth - 1, Math.max(h, 1) - 1); }
    }
  }
  ctx.restore();
  ctx.fillStyle = colors.panel; ctx.fillRect(0, 0, keysWidth, height);
  ctx.fillStyle = colors.muted; ctx.font = `${colors.fontSizeSmall}px ${colors.fontCode}`; ctx.textBaseline = "middle";
  ctx.fillText((data.lane === "bend" ? "BEND" : LANES[data.lane].label).toUpperCase(), 8, height / 2);
  vline(ctx, keysWidth, 0, height, dpr, colors.line);
  hline(ctx, 0, 0, width, dpr, colors.line);
}

/** Command. Paint the bend lane's content (already translated to content x): the selected note's span, the zero line, the curve and its handles. */
function drawBend(ctx, height, view, colors, dpr, data) {
  const {pixelsPerTick} = view, note = data.bendNote;
  if (!note) {
    ctx.fillStyle = colors.muted; ctx.font = `${colors.fontSizeSmall}px ${colors.fontCode}`; ctx.textBaseline = "middle";
    ctx.fillText("Select one note to bend its pitch", view.scrollX + 12, height / 2);
    return;
  }
  const x0 = tickToX(note.tick, pixelsPerTick), x1 = tickToX(note.tick + note.dur, pixelsPerTick);
  ctx.fillStyle = colors.marqueeFill; ctx.fillRect(x0, 0, x1 - x0, height);
  hline(ctx, height / 2, x0, x1, dpr, colors.strongLine);
  const at = point => [x0 + point.t * (x1 - x0), height / 2 - point.s / BEND_LANE_SEMITONES * (height / 2)];
  const points = note.bend ?? [];
  ctx.strokeStyle = data.color; ctx.lineWidth = 2; ctx.beginPath();
  if (points.length) { ctx.moveTo(x0, at(points[0])[1]); for (const point of points) ctx.lineTo(...at(point)); ctx.lineTo(x1, at(points.at(-1))[1]); }
  else { ctx.moveTo(x0, height / 2); ctx.lineTo(x1, height / 2); }
  ctx.stroke();
  ctx.fillStyle = colors.text;
  for (const point of points) { const [x, y] = at(point); ctx.beginPath(); ctx.arc(x, y, BEND_DOT_RADIUS, 0, 2 * Math.PI); ctx.fill(); }
}
