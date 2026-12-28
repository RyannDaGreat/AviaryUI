/**
 * Editor state around the document: the active tool, colours, layer and frame, tool options, selection, the floating
 * (lifted) pixels of a move, onion skin and playback.
 */
import {Doc, celKey} from "./doc.svelte.js";
import {hexToPixel} from "./color.js";
import {Recorder} from "./recorder.js";
import {flattenDoc, shifted} from "./render.js";
import {maskBounds, flipBuffer, rotate90} from "./raster_ops.js";

export const TOOLS = [  // id, name, icon, shortcut key
  {id: "pencil", name: "Pencil", icon: "mdi:pencil", key: "b"},
  {id: "eraser", name: "Eraser", icon: "mdi:eraser", key: "e"},
  {id: "line", name: "Line", icon: "mdi:vector-line", key: "l"},
  {id: "rect", name: "Rectangle", icon: "mdi:rectangle-outline", key: "u"},
  {id: "ellipse", name: "Ellipse", icon: "mdi:ellipse-outline", key: "o"},
  {id: "fill", name: "Fill", icon: "mdi:format-color-fill", key: "g"},
  {id: "dither", name: "Dither", icon: "mdi:checkerboard", key: "d"},
  {id: "shade", name: "Shade", icon: "mdi:brightness-6", key: "s"},
  {id: "select", name: "Select", icon: "mdi:selection", key: "m"},
  {id: "wand", name: "Magic wand", icon: "mdi:auto-fix", key: "w"},
  {id: "move", name: "Move", icon: "mdi:cursor-move", key: "v"},
  {id: "picker", name: "Eyedropper", icon: "mdi:eyedropper", key: "i"},
  {id: "pan", name: "Hand", icon: "mdi:hand-back-right-outline", key: "h"},
];

export const DITHER_LEVELS = [2, 4, 6, 8, 10, 12, 14];  // sixteenths of the 4x4 ordered pattern that the brush paints

export class Editor {
  doc = new Doc(32, 32);
  tool = $state("pencil");
  primary = $state(hexToPixel("#e06c48"));
  secondary = $state(0);  // transparent: right-click erases with the pencil
  primaryTile = $state(1);  // tile number placed by the tools on a tilemap layer in Map mode
  secondaryTile = $state(0);
  layerId = $state(0);
  frame = $state(0);  // active frame index
  frameRange = $state(null);  // [from, to] frames selected in the timeline for frame operations, or null
  options = $state({size: 1, pixelPerfect: true, mirrorX: false, mirrorY: false, filled: false, contiguous: true, dither: 8, ditherFill: false});
  tileMode = $state("map");  // on a tilemap layer: "map" places tiles, "pixels" edits the tiles themselves
  selection = $state.raw(null);  // {mask: Uint8Array(w*h), bounds} or null
  floating = $state.raw(null);  // {layerId, frameId, pixels, mask, dx, dy, recorder}: pixels lifted by the Move tool
  onion = $state({enabled: false, before: 1, after: 1});
  grid = $state(true);  // pixel grid at high zoom
  tileGrid = $state(true);
  playing = $state(false);
  loopTag = $state(null);  // tag id playback is limited to, or null for all frames
  message = $state("");  // a short status line
  loadCount = $state(0);  // bumps when a document is opened, so views refit
  clipboard = null;  // {w, h, pixels, mask} copied pixels (canvas-sized)

  /** Command. Start with a blank document. */
  constructor() {
    this.layerId = this.doc.layers[0].id;
  }

  /** Query. The active layer. */
  get layer() {
    return this.doc.layer(this.layerId) ?? this.doc.layers.at(-1);
  }

  /** Query. The active frame object. */
  get frameObj() {
    return this.doc.frames[Math.min(this.frame, this.doc.frames.length - 1)];
  }

  /** Query. Whether the tools work on tile numbers (a tilemap layer in Map mode). */
  get mapMode() {
    return this.layer.kind === "tiles" && this.tileMode === "map";
  }

  /** Command. Show a status message. */
  say(text) {
    this.message = text;
  }

  /** Command. Load ProjectData as the document; selects the top layer and first frame. */
  open(data) {
    this.commitFloating();
    this.selection = null;
    this.playing = false;
    this.doc.load(data);
    this.loadCount++;
    this.layerId = this.doc.layers.at(-1).id;
    this.frame = 0;
    this.frameRange = null;
    this.loopTag = null;
    this.primaryTile = 1;
    if (data.palette.length) this.primary = hexToPixel(data.palette[Math.min(data.palette.length - 1, Math.floor(data.palette.length / 2))]);
  }

  /** Command. Keep the active layer and frame valid after a structural change or an undo. */
  clamp() {
    if (!this.doc.layer(this.layerId)) this.layerId = this.doc.layers.at(-1).id;
    this.frame = Math.max(0, Math.min(this.frame, this.doc.frames.length - 1));
    if (this.loopTag && !this.doc.tags.some(t => t.id === this.loopTag)) this.loopTag = null;
  }

  /** Command. Undo (committing a move first). */
  undo() {
    if (this.floating) return this.cancelFloating();
    const label = this.doc.undo();
    this.clamp();
    this.say(label ? `Undo ${label.toLowerCase()}` : "Nothing to undo");
  }

  /** Command. Redo. */
  redo() {
    this.commitFloating();
    const label = this.doc.redo();
    this.clamp();
    this.say(label ? `Redo ${label.toLowerCase()}` : "Nothing to redo");
  }

  // -- Painting targets -----------------------------------------------------

  /**
   * Query. What the tools paint on, in the active layer and frame. Coordinates are canvas pixels, or tile cells in Map
   * mode. loc(x, y) gives the [bufferKey, index] a point writes, or null where nothing can be written.
   */
  target() {
    const doc = this.doc, layer = this.layer, frame = this.frameObj, key = celKey(layer.id, frame.id);
    const W = doc.width, H = doc.height;
    if (layer.kind === "pixels") {
      return {kind: "pixels", w: W, h: H, loc: (x, y) => [key, y * W + x], get: (x, y) => doc.cels.get(key)?.[y * W + x] ?? 0};
    }
    const {tileWidth: tw, tileHeight: th} = doc.tileset, {cols, rows} = doc.grid;
    if (this.tileMode === "map") return {kind: "map", w: cols, h: rows, loc: (x, y) => [key, y * cols + x], get: (x, y) => doc.cels.get(key)?.[y * cols + x] ?? 0};
    const tileAt = (x, y) => doc.cels.get(key)?.[Math.floor(y / th) * cols + Math.floor(x / tw)] ?? 0;
    return {kind: "tilepixels", w: W, h: H,
      loc: (x, y) => { const n = tileAt(x, y); return n ? [`tile:${n - 1}`, (y % th) * tw + (x % tw)] : null; },
      get: (x, y) => { const n = tileAt(x, y); return n ? doc.tileset.tiles[n - 1][(y % th) * tw + (x % tw)] : 0; }};
  }

  /** Query. Whether a canvas pixel may be painted: inside the selection when there is one. */
  allowed(x, y) {
    return !this.selection || this.selection.mask[y * this.doc.width + x] === 1;
  }

  /** Query. The value painted by a mouse button: a colour, or a tile number in Map mode. */
  ink(button) {
    if (this.mapMode) return button === 2 ? this.secondaryTile : this.primaryTile;
    return button === 2 ? this.secondary : this.primary;
  }

  /** Query. The flattened pixels of the active frame (visible layers, floating pixels included). */
  flatten(frameIndex = this.frame) {
    return flattenDoc(this.doc, this.doc.frames[frameIndex].id, {floating: this.floating});
  }

  // -- Selection ------------------------------------------------------------

  /** Command. Set the selection from a mask (null or an empty mask deselects). */
  setSelection(mask) {
    const bounds = mask && maskBounds(mask, this.doc.width, this.doc.height);
    this.selection = bounds ? {mask, bounds} : null;
  }

  /** Command. Select the whole canvas. */
  selectAll() {
    this.commitFloating();
    this.setSelection(new Uint8Array(this.doc.width * this.doc.height).fill(1));
  }

  /** Command. Drop the selection (committing a move). */
  deselect() {
    this.commitFloating();
    this.selection = null;
  }

  /** Command. Invert the selection. */
  invertSelection() {
    this.commitFloating();
    const size = this.doc.width * this.doc.height;
    this.setSelection(this.selection ? this.selection.mask.map(v => 1 - v) : new Uint8Array(size).fill(1));
  }

  // -- Floating pixels (Move tool, paste) -------------------------------------

  /** Command. Lift the selected pixels (or the whole layer) of a pixels layer into a floating buffer. */
  lift() {
    if (this.floating) return true;
    const layer = this.layer;
    if (layer.kind !== "pixels") { this.say("Move works on pixel layers"); return false; }
    if (layer.locked) { this.say("Layer is locked"); return false; }
    const doc = this.doc, W = doc.width, key = celKey(layer.id, this.frameObj.id), buf = doc.cels.get(key);
    const mask = this.selection?.mask ?? (buf ? buf.map(v => (v ? 1 : 0)) : new Uint8Array(W * doc.height));
    const pixels = new Uint32Array(W * doc.height), recorder = new Recorder(doc);
    if (buf) for (let i = 0; i < mask.length; i++) if (mask[i] && buf[i]) { pixels[i] = buf[i]; recorder.write(key, i, 0); }
    this.floating = {layerId: layer.id, frameId: this.frameObj.id, pixels, mask: Uint8Array.from(mask), dx: 0, dy: 0, recorder};
    doc.touch();
    return true;
  }

  /** Command. Move the floating pixels to an offset from where they were lifted; the selection follows. */
  moveFloating(dx, dy) {
    const f = this.floating;
    this.floating = {...f, dx, dy};
    this.setSelection(shifted(f.mask, this.doc.width, this.doc.height, dx, dy));
    this.doc.touch();
  }

  /** Command. Drop the floating pixels onto their layer at their offset, as one undo step. */
  commitFloating() {
    const f = this.floating;
    if (!f) return;
    this.floating = null;
    const doc = this.doc, W = doc.width, H = doc.height, key = celKey(f.layerId, f.frameId);
    if (doc.layer(f.layerId) && doc.frames.some(fr => fr.id === f.frameId)) {
      const moved = shifted(f.pixels, W, H, f.dx, f.dy);
      for (let i = 0; i < moved.length; i++) if (moved[i]) f.recorder.write(key, i, moved[i]);
    }
    f.recorder.commit(f.pasted ? "Paste" : "Move");
    doc.touch();
  }

  /** Command. Put lifted pixels back where they were (a move undone before it was committed). */
  cancelFloating() {
    const f = this.floating;
    if (!f) return;
    this.floating = null;
    f.recorder.revertAll();
    this.setSelection(f.pasted ? null : f.mask);
    this.doc.touch();
    this.say(f.pasted ? "Paste cancelled" : "Move cancelled");
  }

  /** Command. Copy the selected pixels (or the whole layer) of the active cel. */
  copy() {
    const layer = this.layer;
    if (layer.kind !== "pixels") return this.say("Copy works on pixel layers");
    const W = this.doc.width, H = this.doc.height;
    const buf = this.floating ? shifted(this.floating.pixels, W, H, this.floating.dx, this.floating.dy) : this.doc.cels.get(celKey(layer.id, this.frameObj.id)) ?? new Uint32Array(W * H);
    const mask = this.selection?.mask ?? new Uint8Array(W * H).fill(1);
    this.clipboard = {w: W, h: H, pixels: buf.map((v, i) => (mask[i] ? v : 0)), mask: Uint8Array.from(mask)};
    this.say("Copied");
  }

  /** Command. Copy, then clear the selected pixels. */
  cut() {
    this.copy();
    this.clearSelected("Cut");
  }

  /** Command. Paste the clipboard as floating pixels on the active layer, at the place it was copied from. */
  paste() {
    const clip = this.clipboard;
    if (!clip) return this.say("Clipboard is empty");
    if (this.layer.kind !== "pixels") return this.say("Paste works on pixel layers");
    this.commitFloating();
    const W = this.doc.width, H = this.doc.height;
    const pixels = new Uint32Array(W * H), mask = new Uint8Array(W * H);
    for (let y = 0; y < Math.min(H, clip.h); y++) for (let x = 0; x < Math.min(W, clip.w); x++) {
      pixels[y * W + x] = clip.pixels[y * clip.w + x];
      mask[y * W + x] = clip.mask[y * clip.w + x];
    }
    this.floating = {layerId: this.layer.id, frameId: this.frameObj.id, pixels, mask, dx: 0, dy: 0, recorder: new Recorder(this.doc), pasted: true};
    this.setSelection(Uint8Array.from(mask));
    this.tool = "move";
    this.doc.touch();
    this.say("Pasted: drag to place, Enter to drop");
  }

  /** Command. Clear the selected pixels (or the whole active cel) as one undo step. */
  clearSelected(label = "Clear") {
    this.commitFloating();
    const t = this.target(), recorder = new Recorder(this.doc);
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) {
      const inside = t.kind === "map" ? !this.selection || this.cellSelected(x, y) : this.allowed(x, y);
      const loc = inside && t.loc(x, y);
      if (loc) recorder.write(loc[0], loc[1], 0);
    }
    if (recorder.commit(label)) this.doc.touch();
  }

  /** Query. Whether a tile cell overlaps the selection. */
  cellSelected(col, row) {
    const {tileWidth: tw, tileHeight: th} = this.doc.tileset, W = this.doc.width, H = this.doc.height;
    for (let y = row * th; y < Math.min(H, (row + 1) * th); y++) for (let x = col * tw; x < Math.min(W, (col + 1) * tw); x++) if (this.selection.mask[y * W + x]) return true;
    return false;
  }

  /**
   * Command. Flip or rotate the selection's pixels (inside its bounds) or, without a selection, the active cel; one
   * undo step. op: "flipX" | "flipY" | "rotateCW" | "rotateCCW". Rotation needs a square area.
   */
  transform(op) {
    this.commitFloating();
    const layer = this.layer;
    if (layer.kind !== "pixels") return this.say("Transform works on pixel layers");
    const W = this.doc.width, H = this.doc.height, key = celKey(layer.id, this.frameObj.id);
    const buf = this.doc.cels.get(key);
    if (!buf) return;
    const box = this.selection?.bounds ?? {x: 0, y: 0, w: W, h: H};
    if (op.startsWith("rotate") && box.w !== box.h) return this.say("Rotate needs a square area: select a square");
    const part = new Uint32Array(box.w * box.h);
    for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) part[y * box.w + x] = buf[(box.y + y) * W + box.x + x];
    const done = op === "flipX" ? flipBuffer(part, box.w, box.h, "x") : op === "flipY" ? flipBuffer(part, box.w, box.h, "y") : rotate90(part, box.w, box.h, op === "rotateCW" ? 1 : -1).buf;
    const next = buf.slice();
    for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) next[(box.y + y) * W + box.x + x] = done[y * box.w + x];
    this.doc.replaceBuffers({flipX: "Flip horizontal", flipY: "Flip vertical", rotateCW: "Rotate", rotateCCW: "Rotate"}[op], [{key, data: next}]);
  }
}
