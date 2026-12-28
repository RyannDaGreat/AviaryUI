/**
 * Playlist drawing: the track rows, grid, loop tint and clips on one canvas. Functions take the 2D context and a
 * "scene" (sizes, zoom, scroll, theme, project, selection) and paint it; nothing here reads the DOM or the store.
 *
 * scene = {width, height, dpr, theme, zoom (px per tick), scrollX, scrollY, pitch (row pitch px), heard (boolean per track: playlistAudibility), project, selection (Set of clip ids), previews (Map patternId -> notes)}
 * Lines are one device pixel wide: positions are snapped to the device grid with `snap`.
 */
import {automationValueAt} from "../model/project.js";
import {gridLines} from "./playlistMath.js";
import {previewNotes, allNotes} from "./playlistMath.js";
import {withAlpha} from "./themeProbe.js";

/** Pixels of empty space between two clips on one row. */
const CLIP_GAP = 1;
/** A clip narrower than this (px) shows no name. */
const NAME_MIN_WIDTH = 14;
/** Text inset inside a clip, px. */
const NAME_INSET = 4;
/** Height of the name line in a clip, as a multiple of the small font size. */
const NAME_LINE = 1.35;
/** A pattern repeat narrower than this (px) draws no note preview: the notes would be one smear. */
const PREVIEW_MIN_REPEAT = 4;
/** A clip needs this much height (px) under its name line to give the preview its own band; shorter clips draw it behind the name, dimmed. */
const PREVIEW_MIN_BAND = 8;
/** Alpha of a preview drawn behind the name. */
const BEHIND_NAME_ALPHA = 0.4;
/** Note rectangles in the preview: height range in px (a rack of notes stays readable, one pitch stays a band). */
const PREVIEW_NOTE_HEIGHT = [2, 4];
/** Fill alpha of a clip body, a selected one, and a clip on a muted track. */
const CLIP_ALPHA = {body: 0.3, selected: 0.55, mutedFactor: 0.4};
/** Alpha of the note preview and of the automation fill. */
const PREVIEW_ALPHA = 0.85, CURVE_FILL_ALPHA = 0.18;
/** Padding above and below an automation curve inside its clip, px. */
const CURVE_PAD = 3;

/**
 * Pure function. Snap a CSS-pixel coordinate to the device pixel grid, so a one-device-pixel line is crisp.
 *
 * Examples:
 *     >>> snap(10.3, 2)  // 10.5
 *     >>> snap(10.3, 1)  // 10
 */
export const snap = (value, dpr) => Math.round(value * dpr) / dpr;

/**
 * Pure function. The rectangle of a clip in the clip area (px). Rows share their top line, so a clip starts one line
 * below its row's top and ends on the next row's line; clips on a row keep a one-pixel gap.
 *
 * Args:
 *     clip ({track, start, length}), geometry ({zoom, scrollX, scrollY, pitch})
 *
 * Returns:
 *     {x, y, w, h}
 *
 * Examples:
 *     >>> clipRect({track: 1, start: 96, length: 384}, {zoom: 0.5, scrollX: 0, scrollY: 0, pitch: 30})  // {x: 48, y: 31, w: 191, h: 29}
 */
export function clipRect(clip, {zoom, scrollX, scrollY, pitch}) {
  return {x: clip.start * zoom - scrollX, y: clip.track * pitch - scrollY + 1, w: Math.max(1, clip.length * zoom - CLIP_GAP), h: pitch - 1};
}

/** Command. Fill the track rows (every second one a step lighter) and their top and closing lines. */
function drawRows(ctx, scene) {
  const {width, height, theme, scrollY, pitch, dpr, project} = scene, line = 1 / dpr;
  ctx.fillStyle = theme.color.background;
  ctx.fillRect(0, 0, width, height);
  const first = Math.max(0, Math.floor(scrollY / pitch)), last = Math.min(project.tracks.length, Math.ceil((scrollY + height) / pitch));
  for (let row = first; row < last; row++) {
    const y = row * pitch - scrollY;
    if (row % 2) { ctx.fillStyle = theme.color.rowAlt; ctx.fillRect(0, y, width, pitch); }
  }
  ctx.fillStyle = theme.color.line;
  for (let row = first; row <= last; row++) ctx.fillRect(0, snap(row * pitch - scrollY, dpr), width, line);
}

/** Command. Vertical grid lines of the visible ticks over the track rows only (the lines stop at the last row's line). */
function drawGrid(ctx, scene) {
  const {width, theme, zoom, scrollX, scrollY, pitch, dpr, project} = scene, line = 1 / dpr;
  const bottom = Math.min(scene.height, project.tracks.length * pitch - scrollY);
  const colors = {step: theme.color.gridStep, beat: theme.color.gridBeat, bar: theme.color.gridBar};
  for (const {tick, kind} of gridLines(scrollX / zoom, (scrollX + width) / zoom, zoom, project.timeSig)) {
    ctx.fillStyle = colors[kind];
    ctx.fillRect(snap(tick * zoom - scrollX, dpr), 0, line, bottom);
  }
}

/** Command. The loop region as a tint over the rows (stronger while the loop is on). */
function drawLoop(ctx, scene) {
  const {theme, zoom, scrollX, project, height} = scene, {loop} = project;
  if (!loop.enabled || loop.end <= loop.start) return;
  ctx.fillStyle = theme.color.loopTint;
  ctx.fillRect(loop.start * zoom - scrollX, 0, (loop.end - loop.start) * zoom, height);
}

/**
 * Command. Mini piano roll of a pattern inside a box: each note as a small rectangle, for every repeat of the pattern
 * that falls inside [clip.start, clip.start + clip.length).
 */
function drawPreview(ctx, scene, clip, pattern, box, color) {
  const {zoom, scrollX, width} = scene;
  if (pattern.length * zoom < PREVIEW_MIN_REPEAT || box.h < PREVIEW_NOTE_HEIGHT[0]) return;
  if (!scene.previews.has(pattern.id)) scene.previews.set(pattern.id, previewNotes(allNotes(pattern)));
  const notes = scene.previews.get(pattern.id);
  const origin = clip.start - (clip.offset ?? 0), end = clip.start + clip.length;
  const noteHeight = Math.min(PREVIEW_NOTE_HEIGHT[1], Math.max(PREVIEW_NOTE_HEIGHT[0], box.h / 8));
  const viewFrom = scrollX / zoom, viewTo = (scrollX + width) / zoom;
  ctx.fillStyle = withAlpha(color, PREVIEW_ALPHA);
  for (let repeat = Math.floor((clip.start - origin) / pattern.length); origin + repeat * pattern.length < end; repeat++) {
    const base = origin + repeat * pattern.length;
    if (base + pattern.length < viewFrom || base > viewTo) continue;
    for (const note of notes) {
      const tick = base + note.tick;
      if (tick < clip.start || tick >= end || tick > viewTo || tick + note.dur < viewFrom) continue;
      const x = tick * zoom - scrollX, w = Math.max(1, Math.min(note.dur, end - tick) * zoom);
      ctx.fillRect(x, box.y + (1 - note.y) * (box.h - noteHeight), w, noteHeight);
    }
  }
}

/** Command. An automation clip's curve inside a box: a line with a light fill under it, flat before the first and after the last point. */
function drawCurve(ctx, scene, clip, automation, box, color) {
  const {zoom, scrollX} = scene, points = automation.points;
  if (!points.length) return;
  const top = box.y + CURVE_PAD, span = box.h - 2 * CURVE_PAD, x0 = box.x, x1 = box.x + box.w;
  const yOf = value => top + (1 - value) * span, xOf = tick => clip.start * zoom + tick * zoom - scrollX;
  ctx.beginPath();
  ctx.moveTo(x0, yOf(points[0].value));
  for (const point of points) ctx.lineTo(Math.min(x1, Math.max(x0, xOf(point.tick))), yOf(point.value));
  ctx.lineTo(x1, yOf(automationValueAt(points, clip.length)));
  ctx.strokeStyle = withAlpha(color, PREVIEW_ALPHA);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.lineTo(x1, box.y + box.h); ctx.lineTo(x0, box.y + box.h); ctx.closePath();
  ctx.fillStyle = withAlpha(color, CURVE_FILL_ALPHA);
  ctx.fill();
}

/** Command. One clip: body, frame, name and content (note preview or curve). */
function drawClip(ctx, scene, clip, patterns, automations) {
  const {theme, dpr, project, selection} = scene, rect = clipRect(clip, scene);
  if (rect.x + rect.w < 0 || rect.x > scene.width || rect.y + rect.h < 0 || rect.y > scene.height) return;
  const item = clip.type === "pattern" ? patterns.get(clip.ref) : automations.get(clip.ref);
  if (!item) return;
  const selected = selection.has(clip.id), muted = project.tracks[clip.track]?.mute || (clip.type === "pattern" && scene.heard[clip.track] === false);  // automation keeps running under solo
  ctx.save();
  if (muted) ctx.globalAlpha = CLIP_ALPHA.mutedFactor;
  ctx.fillStyle = withAlpha(item.color, selected ? CLIP_ALPHA.selected : CLIP_ALPHA.body);
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = selected ? theme.color.text : withAlpha(item.color, 1);
  ctx.lineWidth = 1 / dpr;
  if (rect.w > 2) ctx.strokeRect(rect.x + 0.5 / dpr, rect.y + 0.5 / dpr, rect.w - 1 / dpr, rect.h - 1 / dpr);
  ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
  const nameHeight = rect.w >= NAME_MIN_WIDTH ? theme.font.small * NAME_LINE : 0;
  const tall = rect.h - nameHeight >= PREVIEW_MIN_BAND;
  const box = {x: rect.x, y: rect.y + (tall ? nameHeight : 0), w: rect.w, h: rect.h - (tall ? nameHeight : 0)};
  const contentAlpha = ctx.globalAlpha;
  if (!tall && nameHeight) ctx.globalAlpha *= BEHIND_NAME_ALPHA;
  if (clip.type === "pattern") drawPreview(ctx, scene, clip, item, box, item.color);
  else drawCurve(ctx, scene, clip, item, box, item.color);
  ctx.globalAlpha = contentAlpha;
  if (nameHeight) {
    ctx.font = `${theme.font.small}px ${theme.font.family}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.color.text;
    ctx.fillText(item.name, rect.x + NAME_INSET, rect.y + (tall ? nameHeight / 2 : rect.h / 2) + 1);
  }
  ctx.restore();
}

/**
 * Command. Paint the whole playlist scene: rows, grid, loop tint, then every visible clip (selected ones last, on top).
 *
 * @param {CanvasRenderingContext2D} ctx - Context of the playlist canvas (scaled to CSS pixels by the caller)
 * @param {object} scene - See the file header
 */
export function drawPlaylist(ctx, scene) {
  drawRows(ctx, scene);
  drawGrid(ctx, scene);
  drawLoop(ctx, scene);
  const patterns = new Map(scene.project.patterns.map(pattern => [pattern.id, pattern]));
  const automations = new Map(scene.project.automations.map(automation => [automation.id, automation]));
  const {clips} = scene.project;
  for (const clip of clips) if (!scene.selection.has(clip.id)) drawClip(ctx, scene, clip, patterns, automations);
  for (const clip of clips) if (scene.selection.has(clip.id)) drawClip(ctx, scene, clip, patterns, automations);
}
