/**
 * The open sprite document: its structure (layers, frames, tags, palette, tileset) as Svelte state, its pixel buffers
 * as plain typed arrays, and the undo history.
 *
 * Buffers live outside Svelte state (they are large); `rev` counts pixel changes so views can redraw.
 * Buffer keys: "cel:<layerId>:<frameId>" (a layer's content in a frame: Uint32Array pixels, or Int32Array tile numbers
 * for a tiles layer) and "tile:<index>" (a tileset tile's pixels).
 *
 * Undo: two kinds of entries. A pixel entry stores, per buffer key, the changed indices with their old and new values;
 * it is applied in place. A state entry stores whole snapshots of the structure before and after; snapshots share the
 * buffer arrays by reference. That is safe because structural operations never write into an existing buffer (they make
 * new ones), and the history is a stack: by the time a state entry is undone, every later pixel entry is undone too.
 */
import {gridSize} from "./composite.js";
import {placeBuffer, resampleBuffer} from "./raster_ops.js";
import {TAG_COLORS} from "./playback.js";

export const DEFAULT_PALETTE = [  // "Penguin 24": an original general-purpose palette, ramps dark to light
  "#0d0b14", "#24203a", "#3e3b5e", "#636a8c", "#9aa6bd", "#d4dde6", "#ffffff",
  "#2a1630", "#5b2340", "#a33a3f", "#e06c48", "#f5a65b", "#ffd98a",
  "#123a2e", "#1f6b45", "#4ea24a", "#a5d35a",
  "#13294f", "#1f5d8c", "#3a9bc4", "#7fd6e0",
  "#4a2a1c", "#8a5a34", "#c98f5a",
];
const DEFAULT_DURATION = 100;  // ms per frame: 10 fps, a common sprite rate
const LAYER_NAME = {pixels: "Layer", tiles: "Tilemap"};

let nextId = 1;
const newId = () => nextId++;

/** Pure function. The buffer key of a layer's cel in a frame. @example celKey(3, 7) // "cel:3:7" */
export const celKey = (layerId, frameId) => `cel:${layerId}:${frameId}`;

export class Doc {
  name = $state("Untitled");
  width = $state(32);
  height = $state(32);
  palette = $state([...DEFAULT_PALETTE]);
  layers = $state([]);  // bottom to top: {id, name, kind: "pixels"|"tiles", visible, opacity, locked}
  frames = $state([]);  // {id, duration}
  tags = $state([]);  // {id, name, from, to, color, direction}: inclusive frame indices
  tileset = $state.raw(null);  // {tileWidth, tileHeight, tiles: Uint32Array[]}; replaced, never mutated, on structural change
  rev = $state(0);  // bumps on every pixel change
  dirty = $state(false);  // unsaved changes
  undoStack = $state.raw([]);
  redoStack = $state.raw([]);
  cels = new Map();  // celKey -> typed array

  /** Command. Start a blank document. */
  constructor(width = 32, height = 32) {
    this.reset(width, height);
  }

  /** Command. Replace the document with a blank one of the given size (one layer, one frame); clears history. */
  reset(width, height, palette = DEFAULT_PALETTE) {
    this.load({name: "Untitled", width, height, palette: [...palette], layers: [{name: "Layer 1", kind: "pixels", visible: true, opacity: 1}],
      frames: [{duration: DEFAULT_DURATION}], tags: [], cels: {}, tileset: null});
  }

  // -- Buffers --------------------------------------------------------------

  /** Query. Columns and rows of the tile grid, or null without a tileset. */
  get grid() {
    return this.tileset ? gridSize(this.width, this.height, this.tileset) : null;
  }

  /** Query. Layer by id. */
  layer(id) {
    return this.layers.find(layer => layer.id === id);
  }

  /** Query. The typed array behind a buffer key, or undefined. */
  buffer(key) {
    if (key.startsWith("tile:")) return this.tileset?.tiles[Number(key.slice(5))];
    return this.cels.get(key);
  }

  /** Command (creates an empty cel when missing). The typed array behind a buffer key. */
  ensureBuffer(key) {
    const found = this.buffer(key);
    if (found) return found;
    if (!key.startsWith("cel:")) throw new Error(`No buffer ${key}`);
    const layer = this.layer(Number(key.split(":")[1]));
    const made = layer.kind === "tiles" ? new Int32Array(this.grid.cols * this.grid.rows) : new Uint32Array(this.width * this.height);
    this.cels.set(key, made);
    return made;
  }

  /** Command. Tell views that pixels changed. */
  touch() {
    this.rev++;
    this.dirty = true;
  }

  // -- History --------------------------------------------------------------

  /** Pure function (reads only). A snapshot of the structure; buffers shared by reference (see top of file). */
  snapshot() {
    return {name: this.name, width: this.width, height: this.height, palette: [...this.palette], layers: this.layers.map(l => ({...l})),
      frames: this.frames.map(f => ({...f})), tags: this.tags.map(t => ({...t})), tileset: this.tileset && {...this.tileset, tiles: [...this.tileset.tiles]},
      cels: new Map(this.cels)};
  }

  /** Command. Restore a snapshot. */
  restore(snap) {
    Object.assign(this, {name: snap.name, width: snap.width, height: snap.height, palette: [...snap.palette], layers: snap.layers.map(l => ({...l})),
      frames: snap.frames.map(f => ({...f})), tags: snap.tags.map(t => ({...t})), tileset: snap.tileset && {...snap.tileset, tiles: [...snap.tileset.tiles]}});
    this.cels = new Map(snap.cels);
    this.touch();
  }

  /** Command. Push an undo entry and clear redo. */
  record(entry) {
    this.undoStack = [...this.undoStack, entry];
    this.redoStack = [];
    this.dirty = true;
  }

  /**
   * Command. Run a structural change as one undo step. `fn` may change any state and add or replace buffers, but must
   * not write into an existing buffer. Returns fn's result.
   */
  transact(label, fn) {
    const before = this.snapshot();
    const result = fn();
    this.record({type: "state", label, before, after: this.snapshot()});
    this.touch();
    return result;
  }

  /** Command. Apply one side of a pixel entry. */
  applyPixels(entry, side) {
    for (const change of entry.changes) {
      const buf = this.ensureBuffer(change.key), values = change[side];
      change.indices.forEach((index, n) => { buf[index] = values[n]; });
    }
    this.touch();
  }

  /** Command. Undo the last step; returns its label or null. */
  undo() {
    const entry = this.undoStack.at(-1);
    if (!entry) return null;
    this.undoStack = this.undoStack.slice(0, -1);
    entry.type === "pixels" ? this.applyPixels(entry, "before") : this.restore(entry.before);
    this.redoStack = [...this.redoStack, entry];
    return entry.label;
  }

  /** Command. Redo the last undone step; returns its label or null. */
  redo() {
    const entry = this.redoStack.at(-1);
    if (!entry) return null;
    this.redoStack = this.redoStack.slice(0, -1);
    entry.type === "pixels" ? this.applyPixels(entry, "after") : this.restore(entry.after);
    this.undoStack = [...this.undoStack, entry];
    return entry.label;
  }

  /**
   * Command. Replace whole buffers as one pixel undo step: each change is {key, data} with data the new contents (same
   * length). Only the differing indices are stored.
   */
  replaceBuffers(label, changes) {
    const recorded = [];
    for (const {key, data} of changes) {
      const buf = this.ensureBuffer(key), indices = [], before = [], after = [];
      for (let i = 0; i < buf.length; i++) if (buf[i] !== data[i]) { indices.push(i); before.push(buf[i]); after.push(data[i]); buf[i] = data[i]; }
      if (indices.length) recorded.push({key, indices: Int32Array.from(indices), before: buf.constructor.from(before), after: buf.constructor.from(after)});
    }
    if (!recorded.length) return;
    this.record({type: "pixels", label, changes: recorded});
    this.touch();
  }

  // -- Loading and saving ---------------------------------------------------

  /** Command. Load ProjectData (see composite.js); clears history. Buffers are copied, so the source stays untouched. */
  load(data) {
    const layers = data.layers.map((l, i) => ({id: newId(), name: l.name ?? `${LAYER_NAME[l.kind ?? "pixels"]} ${i + 1}`, kind: l.kind ?? "pixels",
      visible: l.visible ?? true, opacity: l.opacity ?? 1, locked: l.locked ?? false}));
    const frames = data.frames.map(f => ({id: newId(), duration: f.duration ?? DEFAULT_DURATION}));
    const cels = new Map();
    for (const [key, buf] of Object.entries(data.cels)) {
      const [l, f] = key.split(":").map(Number);
      if (!layers[l] || !frames[f]) throw new Error(`Cel ${key} points past the layers or frames`);
      cels.set(celKey(layers[l].id, frames[f].id), buf.slice());
    }
    Object.assign(this, {name: data.name ?? "Untitled", width: data.width, height: data.height, palette: [...data.palette], layers, frames,
      tags: (data.tags ?? []).map(t => ({id: newId(), direction: "forward", color: "#5b8def", ...t})),
      tileset: data.tileset ? {tileWidth: data.tileset.tileWidth, tileHeight: data.tileset.tileHeight, tiles: data.tileset.tiles.map(t => t.slice())} : null});
    this.cels = cels;
    this.undoStack = [];
    this.redoStack = [];
    this.touch();
    this.dirty = false;
  }

  /** Pure function (reads only). The document as ProjectData (see composite.js), buffers shared, not copied. */
  toData() {
    const cels = {};
    this.layers.forEach((layer, l) => this.frames.forEach((frame, f) => {
      const buf = this.cels.get(celKey(layer.id, frame.id));
      if (buf && buf.some(v => v)) cels[`${l}:${f}`] = buf;
    }));
    return {name: this.name, width: this.width, height: this.height, palette: [...this.palette],
      layers: this.layers.map(({name, kind, visible, opacity, locked}) => ({name, kind, visible, opacity, locked})),
      frames: this.frames.map(({duration}) => ({duration})), tags: this.tags.map(({name, from, to, color, direction}) => ({name, from, to, color, direction})),
      cels, tileset: this.tileset};
  }

  // -- Layers ---------------------------------------------------------------

  /** Command (undoable). Add an empty layer above index `at`; returns its id. A tiles layer needs a tileset. */
  addLayer(kind = "pixels", at = this.layers.length - 1, name) {
    if (kind === "tiles" && !this.tileset) throw new Error("A tilemap layer needs a tileset");
    return this.transact("New layer", () => {
      const count = this.layers.filter(l => l.kind === kind).length + 1;
      const layer = {id: newId(), name: name ?? `${LAYER_NAME[kind]} ${count}`, kind, visible: true, opacity: 1, locked: false};
      this.layers.splice(at + 1, 0, layer);
      return layer.id;
    });
  }

  /** Command (undoable). Copy a layer (cels copied) just above it; returns the new id. */
  duplicateLayer(id) {
    return this.transact("Duplicate layer", () => {
      const index = this.layers.findIndex(l => l.id === id), source = this.layers[index];
      const copy = {...$state.snapshot(source), id: newId(), name: `${source.name} copy`};
      for (const frame of this.frames) {
        const buf = this.cels.get(celKey(id, frame.id));
        if (buf) this.cels.set(celKey(copy.id, frame.id), buf.slice());
      }
      this.layers.splice(index + 1, 0, copy);
      return copy.id;
    });
  }

  /** Command (undoable). Remove a layer; the last layer cannot go (a sprite always has one). */
  removeLayer(id) {
    if (this.layers.length < 2) return;
    this.transact("Delete layer", () => { this.layers = this.layers.filter(l => l.id !== id); });
  }

  /** Command (undoable). Move a layer to a new index (0 = bottom). */
  moveLayer(id, to) {
    const from = this.layers.findIndex(l => l.id === id);
    if (from === to || to < 0 || to >= this.layers.length) return;
    this.transact("Move layer", () => { const [layer] = this.layers.splice(from, 1); this.layers.splice(to, 0, layer); });
  }

  /** Command (undoable). Change layer fields (name, visible, opacity, locked). */
  setLayer(id, fields, label = "Layer properties") {
    this.transact(label, () => Object.assign(this.layer(id), fields));
  }

  /** Command (undoable). Merge a layer into the one below it (pixels layers only); returns the lower layer's id. */
  mergeDown(id, flatten) {
    const index = this.layers.findIndex(l => l.id === id), lower = this.layers[index - 1];
    if (!lower || lower.kind !== "pixels") return null;
    return this.transact("Merge down", () => {
      for (const frame of this.frames) {
        const merged = flatten(this, [lower, this.layers[index]], frame.id);
        this.cels.set(celKey(lower.id, frame.id), merged);
      }
      this.layers.splice(index, 1);
      return lower.id;
    });
  }

  // -- Frames ---------------------------------------------------------------

  /** Command (undoable). Insert a frame after index `at`, blank or copying frame `at`'s cels; returns its index. */
  addFrame(at, copy = false) {
    return this.transact(copy ? "Duplicate frame" : "New frame", () => {
      const source = this.frames[at];
      const frame = {id: newId(), duration: source?.duration ?? DEFAULT_DURATION};
      if (copy && source) for (const layer of this.layers) {
        const buf = this.cels.get(celKey(layer.id, source.id));
        if (buf) this.cels.set(celKey(layer.id, frame.id), buf.slice());
      }
      this.frames.splice(at + 1, 0, frame);
      for (const tag of this.tags) { if (tag.from > at) tag.from++; if (tag.to > at) tag.to++; }
      return at + 1;
    });
  }

  /** Command (undoable). Remove frames by index; at least one frame stays. Tags shrink or go with them. */
  removeFrames(indices) {
    const drop = new Set(indices);
    if (drop.size >= this.frames.length) return;
    this.transact(drop.size > 1 ? "Delete frames" : "Delete frame", () => {
      const shift = i => i - [...drop].filter(d => d < i).length;
      this.tags = this.tags.map(tag => {
        const kept = [];
        for (let i = tag.from; i <= tag.to; i++) if (!drop.has(i)) kept.push(shift(i));
        return kept.length ? {...tag, from: kept[0], to: kept.at(-1)} : null;
      }).filter(Boolean);
      this.frames = this.frames.filter((_, i) => !drop.has(i));
    });
  }

  /** Command (undoable). Move frame `from` to index `to` (tags keep their indices). */
  moveFrame(from, to) {
    if (from === to || to < 0 || to >= this.frames.length) return;
    this.transact("Move frame", () => { const [frame] = this.frames.splice(from, 1); this.frames.splice(to, 0, frame); });
  }

  /** Command (undoable). Set the duration (ms) of frames by index. */
  setDuration(indices, ms) {
    this.transact("Frame duration", () => { for (const i of indices) this.frames[i].duration = ms; });
  }

  /** Command (undoable). Reverse the order of frames from..to (inclusive). */
  reverseFrames(from, to) {
    this.transact("Reverse frames", () => { this.frames.splice(from, to - from + 1, ...this.frames.slice(from, to + 1).reverse()); });
  }

  // -- Tags -----------------------------------------------------------------

  /** Command (undoable). Add a tag over frames from..to; returns its id. */
  addTag(from, to, name = `Tag ${this.tags.length + 1}`) {
    return this.transact("New tag", () => {
      const tag = {id: newId(), name, from, to, color: TAG_COLORS[this.tags.length % TAG_COLORS.length].value, direction: "forward"};
      this.tags.push(tag);
      return tag.id;
    });
  }

  /** Command (undoable). Change tag fields. */
  setTag(id, fields) {
    this.transact("Tag properties", () => Object.assign(this.tags.find(t => t.id === id), fields));
  }

  /** Command (undoable). Remove a tag. */
  removeTag(id) {
    this.transact("Delete tag", () => { this.tags = this.tags.filter(t => t.id !== id); });
  }

  // -- Palette --------------------------------------------------------------

  /** Command (undoable). Replace the palette. */
  setPalette(colors, label = "Palette") {
    this.transact(label, () => { this.palette = [...colors]; });
  }

  // -- Canvas ---------------------------------------------------------------

  /**
   * Command (undoable). Change the canvas size. `mode` "crop" keeps pixels at their place relative to `anchor`
   * ([0..1, 0..1], e.g. [0.5, 0.5] centre); "scale" resamples every pixels cel (nearest neighbour).
   */
  resize(width, height, {mode = "crop", anchor = [0.5, 0.5]} = {}) {
    if (width === this.width && height === this.height) return;
    this.transact(mode === "scale" ? "Scale sprite" : "Canvas size", () => {
      const dx = Math.round((width - this.width) * anchor[0]), dy = Math.round((height - this.height) * anchor[1]);
      const oldGrid = this.grid;
      const newGrid = this.tileset && gridSize(width, height, this.tileset);
      for (const [key, buf] of this.cels) {
        const layer = this.layer(Number(key.split(":")[1]));
        if (!layer) continue;
        if (layer.kind === "tiles") {
          const tdx = Math.round(dx / this.tileset.tileWidth), tdy = Math.round(dy / this.tileset.tileHeight);
          this.cels.set(key, placeBuffer(buf, oldGrid.cols, oldGrid.rows, newGrid.cols, newGrid.rows, mode === "scale" ? 0 : tdx, mode === "scale" ? 0 : tdy));
        } else {
          this.cels.set(key, mode === "scale" ? resampleBuffer(buf, this.width, this.height, width, height) : placeBuffer(buf, this.width, this.height, width, height, dx, dy));
        }
      }
      this.width = width;
      this.height = height;
    });
  }

  // -- Tileset --------------------------------------------------------------

  /** Command (undoable). Create the tileset (empty) with a tile size; replaces nothing if one exists. */
  createTileset(tileWidth, tileHeight) {
    if (this.tileset) throw new Error("The sprite already has a tileset");
    this.transact("New tileset", () => { this.tileset = {tileWidth, tileHeight, tiles: []}; });
  }

  /** Command (undoable). Append tiles (pixel arrays of tileWidth*tileHeight); returns the first new tile number. */
  addTiles(tiles, label = "New tile") {
    return this.transact(label, () => {
      const first = this.tileset.tiles.length + 1;
      this.tileset = {...this.tileset, tiles: [...this.tileset.tiles, ...tiles]};
      return first;
    });
  }

  /**
   * Command (undoable). Remove a tile; map cells that used it become empty and higher numbers shift down. Map buffers
   * are replaced, not written, so the history stays sound.
   */
  removeTile(number) {
    this.transact("Delete tile", () => {
      this.tileset = {...this.tileset, tiles: this.tileset.tiles.filter((_, i) => i !== number - 1)};
      for (const [key, buf] of this.cels) {
        const layer = this.layer(Number(key.split(":")[1]));
        if (layer?.kind === "tiles") this.cels.set(key, buf.map(v => (v === number ? 0 : v > number ? v - 1 : v)));
      }
    });
  }
}
