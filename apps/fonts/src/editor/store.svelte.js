/**
 * The editor's state and every action on it (Svelte 5 runes). One instance, `editor`.
 *
 * The font is an immutable document (`doc`, see fontdoc.js); every edit calls `commit`, which pushes the old document on the
 * undo stack. While a pointer drag is in progress the changed outline is kept in `live` and only committed when the drag ends,
 * so one drag is one undo step.
 */
import {say} from "../state.svelte.js";
import {saveFile, openFile} from "../lib/files.js";
import {fetchBytes} from "../lib/fontload.js";
import {editorStatus} from "./status.svelte.js";
import * as D from "./fontdoc.js";
import * as P from "./pathmodel.js";
import {exportOtf, exportWoff2} from "./export.js";
import {docFromBytes} from "./load.js";
import {parseGlyphRequest} from "./layout.js";

const NUDGE_STEP = 1, NUDGE_STEP_BIG = 10;  // arrow keys move points by 1 font unit, with Shift by 10
export const PEN_DRAG_THRESHOLD_PX = 3;     // the pen treats a press as a click-drag when the pointer moves this far (screen px)
const BROWSER_FONT_DELAY_MS = 250;          // wait this long after the last edit before re-exporting the font for the "browser" preview
const DEFAULT_PREVIEW_TEXT = "Hamburgefonstiv 0123";
const DEFAULT_PREVIEW_SIZE = 64;
const DEFAULT_ALTERNATE_FEATURE = "ss01";
const MIME = {otf: "font/otf", woff2: "font/woff2", project: "application/json"};
const PROJECT_EXTENSION = ".penguintype.json";
const OPEN_EXTENSIONS = [".ttf", ".otf", ".woff", ".woff2", ".json"];

/** Pure function. A file name for a document: family and style without spaces. @example fileStem({meta: {names: {fontFamily: "Penguin Hand", fontSubfamily: "Regular"}}}) // "PenguinHand-Regular" */
export const fileStem = doc => `${D.familyOf(doc).replace(/\s+/g, "")}-${D.styleOf(doc).replace(/\s+/g, "")}`;

class Editor {
  doc = $state.raw(null);
  past = $state.raw([]);       // [{doc, focus, label}]: the states undo returns to
  future = $state.raw([]);     // the states redo returns to
  savedDoc = $state.raw(null); // the document at the last save or open; `dirty` compares with it
  current = $state(0);         // index of the glyph on the canvas
  selection = $state.raw(new Set());  // node keys "contour:point" of the current glyph
  live = $state.raw(null);     // {contours, advance} during a drag, else null
  pen = $state.raw(null);      // {pts, out}: the open contour the pen is drawing
  tool = $state("select");     // select | pen | add | delete | convert | move | hand
  penMode = $state("cubic");   // cubic | quad: the curve the pen's next segment gets
  snap = $state(true);
  grid = $state(0);            // grid step in font units, 0 = none
  showHandles = $state(true);
  tab = $state("glyph");       // inspector tab
  query = $state("");          // glyph list search
  filter = $state("all");      // all | edited | new | empty
  error = $state("");          // last error, shown in a banner until dismissed
  busy = $state("");           // a long action in progress ("Exporting…")
  fitRequest = $state(0);      // bumped to ask the canvas to zoom to fit
  preview = $state({text: DEFAULT_PREVIEW_TEXT, size: DEFAULT_PREVIEW_SIZE, mode: "live", feature: ""});
  browser = $state({family: "", error: "", count: 0});  // the exported font loaded as a real FontFace, for the browser preview
  helpOpen = $state(false);

  glyph = $derived(this.doc ? this.doc.glyphs[this.current] ?? null : null);
  contours = $derived(this.live?.contours ?? (this.glyph ? D.contoursOf(this.glyph) : []));
  advance = $derived(this.live?.advance ?? this.glyph?.advance ?? 0);
  shownContours = $derived(this.pen ? [...this.contours, {closed: false, pts: this.pen.pts}] : this.contours);
  canUndo = $derived(this.past.length > 0);
  canRedo = $derived(this.future.length > 0);
  dirty = $derived(this.doc !== null && this.doc !== this.savedDoc);

  #browserTimer = 0;
  #browserSerial = 0;
  #browserFaces = [];

  // ---- reporting ---------------------------------------------------------------------------------------------------

  /** Command. Shows an error to the user (status bar and the editor's banner). Nothing is swallowed: the message is the error's own. */
  report(error, doing) {
    const message = doing ? `${doing}: ${error.message}` : error.message;
    this.error = message;
    say(message);
    console.error(error);
  }

  /** Command. Runs an action; a thrown Error is reported to the user. Returns the action's result, or undefined after an error. */
  attempt(action, doing) {
    try { return action(); } catch (error) { this.report(error, doing); }
  }

  /** Command. Like `attempt` for an async action. */
  async attemptAsync(action, doing) {
    try { return await action(); } catch (error) { this.report(error, doing); }
  }

  // ---- documents and history --------------------------------------------------------------------------------------

  /** Command. Replaces the open font (a fresh history). `focus` names the glyph to show first (a character), default the first glyph with an outline. */
  load(doc, {focus = null, previewText = null, message = ""} = {}) {
    this.finishPen();
    this.doc = doc;
    this.savedDoc = doc;
    this.past = []; this.future = []; this.live = null; this.selection = new Set(); this.error = "";
    const wanted = focus ? D.indexOfChar(doc, focus.codePointAt(0)) : -1;
    this.current = wanted >= 0 ? wanted : Math.max(1, doc.glyphs.findIndex((glyph, i) => i > 0 && D.cmdsOf(glyph).length));
    if (this.current >= doc.glyphs.length) this.current = 0;
    if (previewText !== null) this.preview.text = previewText;
    this.preview.feature = "";
    this.fitRequest++;
    this.#syncStatus();
    this.#scheduleBrowserFont();
    if (message) say(message);
  }

  #syncStatus() {
    editorStatus.hasFont = this.doc !== null;
    editorStatus.dirty = this.dirty;
    editorStatus.name = this.doc ? `${D.familyOf(this.doc)} ${D.styleOf(this.doc)}` : "";
  }

  /** Command. Treats the open document as saved (no "unsaved changes", no warning when the page closes). Used for demos: they can be rebuilt at any time. */
  markClean() { this.savedDoc = this.doc; this.#syncStatus(); }

  /** Command. Makes `next` the document, remembering the old one for undo. */
  commit(next, label, focus = this.current) {
    this.past = [...this.past, {doc: this.doc, focus, label}];
    this.future = [];
    this.doc = next;
    this.live = null;
    this.#syncStatus();
    this.#scheduleBrowserFont();
  }

  /** Command. Undo one step. */
  undo() {
    this.finishPen(false);
    const entry = this.past.at(-1);
    if (!entry) return;
    this.past = this.past.slice(0, -1);
    this.future = [...this.future, {doc: this.doc, focus: this.current, label: entry.label}];
    this.#restore(entry, `Undo: ${entry.label}`);
  }

  /** Command. Redo one step. */
  redo() {
    this.finishPen(false);
    const entry = this.future.at(-1);
    if (!entry) return;
    this.future = this.future.slice(0, -1);
    this.past = [...this.past, {doc: this.doc, focus: this.current, label: entry.label}];
    this.#restore(entry, `Redo: ${entry.label}`);
  }

  #restore(entry, message) {
    this.doc = entry.doc;
    this.current = Math.min(entry.focus, entry.doc.glyphs.length - 1);
    this.selection = new Set(); this.live = null;
    this.#syncStatus();
    this.#scheduleBrowserFont();
    say(message);
  }

  /** Command. Commits new outline commands (and optionally advance) for the current glyph; no history entry if nothing changed. */
  commitGlyph(cmds, advance, label) {
    const glyph = this.glyph, same = P.commandsToSvg(cmds) === P.commandsToSvg(D.cmdsOf(glyph));
    if (same && advance === glyph.advance) { this.live = null; return; }
    this.commit(D.setGlyphCmdsAndAdvance(this.doc, this.current, cmds, advance), label);
  }

  /** Command. Commits contours as the current glyph's outline. */
  commitContours(contours, label, advance = this.glyph.advance) {
    this.commitGlyph(P.contoursToCommands(contours), advance, label);
  }

  /** Command. Commits the drag in progress (see `live`). */
  commitLive(label) {
    const live = this.live;
    if (!live) return;
    this.commitContours(live.contours, label, live.advance);
    this.live = null;
  }

  // ---- glyph list --------------------------------------------------------------------------------------------------

  /** Command. Shows glyph `index` on the canvas. */
  selectGlyph(index) {
    if (index === this.current || !this.doc?.glyphs[index]) return;
    this.finishPen();
    this.current = index; this.selection = new Set(); this.live = null;
    this.fitRequest++;
  }

  /** Command. Adds glyphs from what the user typed ("abc", "U+00E9", "a.alt") and shows the first new one. */
  addGlyphs(text) {
    const requests = parseGlyphRequest(text);
    if (!requests.length) throw new Error("Type the characters to add, a code like U+00E9, or a glyph name like a.alt.");
    let doc = this.doc, first = -1;
    const advance = Math.round(this.doc.meta.unitsPerEm * 0.6);
    for (const request of requests) {
      if (D.indexOfName(doc, request.name) >= 0 || (request.unicode !== null && D.indexOfChar(doc, request.unicode) >= 0)) { if (first < 0) first = D.indexOfName(doc, request.name); continue; }
      doc = D.addGlyph(doc, {...request, advance});
      if (first < 0) first = doc.glyphs.length - 1;
    }
    const changed = doc !== this.doc;
    if (changed) this.commit(doc, requests.length > 1 ? `Add ${requests.length} glyphs` : `Add glyph ${requests[0].name}`);
    this.selectGlyph(first);
    say(changed ? `Added ${requests.length} glyph${requests.length > 1 ? "s" : ""}.` : "Those glyphs already exist.");
  }

  /** Command. Adds the printable ASCII glyphs (U+0021 to U+007E) that are missing, as empty slots. */
  addBasicLatin() {
    const first = 0x21, last = 0x7E;
    this.addGlyphs(String.fromCodePoint(...Array.from({length: last - first + 1}, (_, i) => first + i)));
  }

  /** Command. Deletes the current glyph (only glyphs added in the editor). */
  deleteGlyph() {
    const index = this.current;
    this.commit(D.removeGlyph(this.doc, index), `Delete glyph ${this.glyph.name}`);
    this.current = Math.min(index, this.doc.glyphs.length - 1); this.selection = new Set();
  }

  /** Command. Removes every contour of the current glyph. */
  clearGlyph() { this.commitContours([], `Clear ${this.glyph.name}`); this.selection = new Set(); }

  /** Command. Renames the current glyph. */
  renameGlyph(name) { this.commit(D.renameGlyph(this.doc, this.current, name.trim()), `Rename glyph to ${name.trim()}`); }

  /** Command. Sets the character of the current glyph from text ("" for none, one character, or U+0041). */
  setCharacter(text) {
    const request = text.trim() ? parseGlyphRequest(text)[0] : null;
    this.commit(D.setUnicode(this.doc, this.current, request ? request.unicode : null), "Set character");
  }

  /** Command. Copies the current glyph as `<name>.alt`, makes it the alternate of the glyph under a feature, and shows it. */
  makeAlternate(feature = DEFAULT_ALTERNATE_FEATURE) {
    const source = this.glyph;
    let name = `${source.name}.alt`;
    for (let n = 2; D.indexOfName(this.doc, name) >= 0; n++) name = `${source.name}.alt${n}`;
    let doc = D.addGlyph(this.doc, {name, advance: source.advance, cmds: D.cloneCommands(D.cmdsOf(source))});
    doc = D.setAlternate(doc, name, source.name, feature);
    this.commit(doc, `New alternate ${name}`);
    this.selectGlyph(doc.glyphs.length - 1);
  }

  /** Command. Sets which glyph the current one replaces under a feature ("" removes the substitution). */
  setAlternateOf(fromName, feature) {
    if (fromName && D.indexOfName(this.doc, fromName) < 0) throw new Error(`There is no glyph called ${fromName}.`);
    this.commit(D.setAlternate(this.doc, this.glyph.name, fromName || null, feature), fromName ? `${this.glyph.name} replaces ${fromName} (${feature})` : "Remove substitution");
  }

  /** Command. Removes one substitution from the font's alternates. */
  removeSubstitution(sub) { this.commit({...this.doc, subs: this.doc.subs.filter(each => each !== sub)}, `Remove ${sub.feature} ${sub.to}`); }

  // ---- metrics -----------------------------------------------------------------------------------------------------

  setAdvance(value) { this.commit(D.setAdvance(this.doc, this.current, value), "Set advance width"); }
  setLsb(value) { this.commit(D.setLsb(this.doc, this.current, value), "Set left side bearing"); this.selection = new Set(); }
  setRsb(value) { this.commit(D.setRsb(this.doc, this.current, value), "Set right side bearing"); }
  setMeta(patch, label) { this.commit(D.setMeta(this.doc, patch), label); }
  setKern(left, right, value) { this.commit(D.setKerning(this.doc, left, right, value), `Kern ${left} ${right}`); }
  setFamily(name) { this.commit(D.setFamily(this.doc, name), "Rename family"); }
  setNames(patch, label) { this.commit(D.setNames(this.doc, patch), label); }

  // ---- selection ---------------------------------------------------------------------------------------------------

  select(keys) { this.selection = new Set(keys); }
  clearSelection() { if (this.selection.size) this.selection = new Set(); }
  selectAll() { this.selection = new Set(this.contours.flatMap((contour, ci) => contour.pts.map((p, pi) => P.nodeKey(ci, pi)).filter(key => contour.pts[P.parseKey(key).pi].t === P.ON))); }

  /** Pure function. Keys of the on-curve points of `contours` that sit at one of `positions` (`"x,y"` strings). */
  static keysAt(contours, positions) {
    const keys = [];
    contours.forEach((contour, ci) => contour.pts.forEach((p, pi) => { if (p.t === P.ON && positions.has(`${p.x},${p.y}`)) keys.push(P.nodeKey(ci, pi)); }));
    return keys;
  }

  /** Query. Positions of the selected on-curve points, so a selection can be rebuilt after an edit that renumbers points. */
  #selectedPositions() {
    const positions = new Set();
    for (const key of this.selection) { const {ci, pi} = P.parseKey(key), p = this.contours[ci]?.pts[pi]; if (p?.t === P.ON) positions.add(`${p.x},${p.y}`); }
    return positions;
  }

  // ---- editing the selection ---------------------------------------------------------------------------------------

  /** Command. Applies an operation to the contours and commits it, keeping the selected on-curve points selected where they are. */
  #editKeepingSelection(operation, label) {
    const positions = this.#selectedPositions();
    const next = operation(this.contours);
    const sameShape = next.length === this.contours.length && next.every((contour, i) => contour.pts.length === this.contours[i].pts.length);  // no point was added or removed, so the keys still name the same points
    this.commitContours(next, label);
    if (!sameShape) this.selection = new Set(Editor.keysAt(next, positions));
  }

  /** Command. Moves the selection by a step (arrow keys). */
  nudge(dx, dy, big = false) {
    if (!this.selection.size) return;
    const step = big ? NUDGE_STEP_BIG : NUDGE_STEP;
    this.commitContours(P.moveSelected(this.contours, this.selection, dx * step, dy * step), "Nudge");
  }

  /** Command. Deletes the selected points. */
  deleteSelection() {
    if (!this.selection.size) return;
    const {contours} = P.deleteSelected(this.contours, this.selection);
    this.commitContours(contours, "Delete points");
    this.selection = new Set();
  }

  /** Command. Makes the selected on-curve points smooth or corner. */
  setSmooth(smooth) { if (this.selection.size) this.#editKeepingSelection(contours => P.setSmooth(contours, this.selection, smooth), smooth ? "Make smooth" : "Make corner"); }

  /** Command. Toggles smooth/corner: smooth if any selected on-curve point is a corner. */
  toggleSmooth() {
    const onPoints = [...this.selection].map(key => { const {ci, pi} = P.parseKey(key); return this.contours[ci]?.pts[pi]; }).filter(p => p?.t === P.ON);
    if (onPoints.length) this.setSmooth(onPoints.some(p => !p.smooth));
  }

  /** Command. Gives the segment after each selected on-curve point a kind: "line", "quad" or "cubic". */
  setSegmentKind(kind) {
    if (!this.selection.size) return;
    const keys = [...this.selection].map(P.parseKey).filter(({ci, pi}) => this.contours[ci]?.pts[pi]?.t === P.ON).sort((a, b) => b.pi - a.pi);
    this.#editKeepingSelection(contours => keys.reduce((result, {ci, pi}) => P.setSegmentKind(result, ci, pi, kind), contours), `Make segments ${kind}`);
  }

  /** Command. Reverses the contours that have a selected point (all contours when nothing is selected). */
  reverse() {
    const indices = this.selection.size ? new Set([...this.selection].map(key => P.parseKey(key).ci)) : new Set(this.contours.map((_, i) => i));
    this.commitContours(P.reverseContours(this.contours, indices), "Reverse direction");
    this.selection = new Set();
  }

  /** Command. Sets outer contours counter-clockwise and holes clockwise. */
  fixDirections() { this.commitContours(P.fixDirections(this.contours), "Fix directions"); this.selection = new Set(); }

  /** Command. Scales, flips, rotates or shears the selected points (the whole glyph if none) about the centre of what is chosen. */
  transform(spec, label) {
    const chosen = P.effectiveSelection(this.contours, this.selection), centre = P.boxCentre(this.contours, chosen);
    this.#editKeepingSelection(contours => P.transformPoints(contours, chosen, point => P.transformAbout(point, centre, spec)), label);
  }

  /** Command. Aligns the selected points ("left", "right", "top", "bottom", "hcentre", "vcentre"). */
  align(mode) {
    if (this.selection.size < 2) throw new Error("Select two or more points to align.");
    this.#editKeepingSelection(contours => P.alignPoints(contours, this.selection, mode), `Align ${mode}`);
  }

  /** Command. Inserts a point on a segment (the shape is kept) and selects it. */
  insertPoint(ci, start, t) {
    const {contours, index} = P.insertPoint(this.contours, ci, start, t);
    this.commitContours(contours, "Add point");
    this.selection = new Set([P.nodeKey(ci, index)]);
  }

  // ---- the pen -----------------------------------------------------------------------------------------------------

  /** Command. Starts or extends the pen's contour with a click at a font-space position; `drag` is set while the pointer is dragged. */
  penPress(point, drag) {
    this.pen = this.pen ? P.penAppend(this.pen.pts, this.pen.out, point, drag, this.penMode) : P.penStart(point, drag);
  }

  /** Command. Updates the point being placed while the pointer is dragged: `base` is the pen state before the press. */
  penDrag(base, point, drag) {
    this.pen = base ? P.penAppend(base.pts, base.out, point, drag, this.penMode) : P.penStart(point, drag);
  }

  /**
   * Command. Ends the contour the pen is drawing. `close` true commits it (closed); a contour too small to have an area is dropped.
   * The new contour's direction follows the nesting rule (outer counter-clockwise, holes clockwise).
   */
  finishPen(close = true) {
    const pen = this.pen;
    if (!pen) return;
    this.pen = null;
    const onCount = pen.pts.filter(p => p.t === P.ON).length, curved = pen.pts.some(p => p.t !== P.ON);
    if (!close || onCount < 2 || (onCount < 3 && !curved)) return;
    const contour = P.penClose(pen.pts, pen.out, this.penMode);
    const all = P.fixDirections([...this.contours, contour]);
    this.commitContours([...this.contours, all.at(-1)], "Draw contour");
  }

  /** Command. Sets the tool; an unfinished pen contour is closed first. */
  setTool(tool) {
    if (tool !== "pen") this.finishPen();
    this.tool = tool;
  }

  // ---- file actions ------------------------------------------------------------------------------------------------

  /** Command. Opens a library font style in the editor. */
  async openLibrary(entry, key) {
    this.busy = `Opening ${entry.name}…`;
    try {
      const bytes = await fetchBytes(entry, key);
      const doc = await docFromBytes(new Uint8Array(bytes), `${entry.name}`, `library:${entry.id}/${key}`);
      this.load(doc, {message: `Opened ${entry.name} ${D.styleOf(doc)}: ${doc.glyphs.length} glyphs (the library file is the ${entry.subset ?? "latin"} subset).${doc.meta.flattened ? " Variable font: reduced to its default instance." : ""}`, focus: "a"});
    } finally { this.busy = ""; }
  }

  /** Command. Opens a user file: a font (TTF, OTF, WOFF, WOFF2) or a project (JSON). */
  async openFileObject(file) {
    this.busy = `Opening ${file.name}…`;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const looksLikeProject = bytes[0] === "{".charCodeAt(0) || (bytes[0] === 0xEF && bytes[3] === "{".charCodeAt(0));
      if (looksLikeProject) this.openProject(new TextDecoder().decode(bytes));
      else {
        const doc = await docFromBytes(bytes, file.name, `file:${file.name}`);
        this.load(doc, {focus: "a", message: `Opened ${file.name}: ${doc.glyphs.length} glyphs, ${Object.keys(doc.kerning).length} kerning pairs.${doc.meta.flattened ? " Variable font: reduced to its default instance." : ""}`});
      }
    } finally { this.busy = ""; }
  }

  /** Command. Loads a project from its JSON text. */
  openProject(text) {
    const doc = D.parseProject(text);
    this.load(doc, {focus: "a", message: `Opened project ${D.familyOf(doc)}: ${doc.glyphs.length} glyphs.`});
  }

  /** Command. A new empty font (.notdef and space). */
  newFont(family) {
    this.load(D.newDoc(family), {message: `New font ${family}: draw its first glyph (add glyphs with + in the glyph list).`, previewText: DEFAULT_PREVIEW_TEXT});
    this.current = 1;
  }

  /** Command. Asks for a file and opens it. */
  async chooseFile() {
    const file = await openFile(OPEN_EXTENSIONS, "Fonts and projects");
    if (file) await this.openFileObject(file);
  }

  /** Command. Saves the project (JSON) to the user's computer. */
  async saveProject() {
    const name = `${fileStem(this.doc)}${PROJECT_EXTENSION}`;
    const saved = await saveFile(D.serializeProject(this.doc), name, MIME.project);
    if (saved) { this.savedDoc = this.doc; this.#syncStatus(); say(`Saved project ${saved}.`); }
  }

  /** Command. Exports the font as OTF or WOFF2 and saves the file. */
  async exportFont(kind) {
    this.busy = "Exporting…";
    try {
      const {bytes, notes} = kind === "woff2" ? await exportWoff2(this.doc) : exportOtf(this.doc);
      const saved = await saveFile(bytes, `${fileStem(this.doc)}.${kind}`, MIME[kind]);
      if (saved) say(`Exported ${saved} (${Math.round(bytes.length / 1000)} KB).${notes.length ? " " + notes.join(" ") : ""}`);
    } finally { this.busy = ""; }
  }

  // ---- the browser preview font ------------------------------------------------------------------------------------

  #scheduleBrowserFont() {
    if (this.preview.mode !== "browser") return;
    clearTimeout(this.#browserTimer);
    this.#browserTimer = setTimeout(() => this.refreshBrowserFont(), BROWSER_FONT_DELAY_MS);
  }

  /** Command. Exports the current document and loads it as a real FontFace named `pt-edit-N`; the browser preview draws text with it. */
  async refreshBrowserFont() {
    if (!this.doc) return;
    const serial = ++this.#browserSerial;
    try {
      const {bytes} = exportOtf(this.doc);
      const family = `pt-edit-${serial}`;
      const face = new FontFace(family, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      await face.load();
      if (serial !== this.#browserSerial) return;
      document.fonts.add(face);
      for (const old of this.#browserFaces) document.fonts.delete(old);
      this.#browserFaces = [face];
      this.browser = {family, error: "", count: this.browser.count + 1};
    } catch (error) {
      this.browser = {family: "", error: error.message, count: this.browser.count};
      this.report(error, "The browser could not load the exported font");
    }
  }

  /** Command. Sets the preview's mode ("live" or "browser") and feature; a browser render needs the exported font. */
  setPreview(patch) {
    Object.assign(this.preview, patch);
    if (this.preview.mode === "browser") this.#scheduleBrowserFont();
  }
}

export const editor = new Editor();
