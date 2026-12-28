/**
 * The app's state: models on the plate, settings, profiles, undo history, the slice result and the preview playhead.
 * One instance (`store`) is shared by every component. Models are immutable objects (see lib/placement.js): an edit replaces them.
 */
import {DEFAULTS, keysOf} from "../engine/settings.js";
import {BUILTIN, KINDS, firstOf, isModified, importProfile} from "../lib/profiles.js";
import {bakeTriangles, fitWarnings, newId} from "../lib/placement.js";

/** The colour families, colour modes and views the app has; the page address may name one of each. */
export const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
export const THEMES = ["dark", "light"];
export const VIEWS = ["prepare", "preview"];

const STORAGE_KEY = "penguin-slicer:v1";
const COALESCE_MS = 900;  // edits of the same setting within this time are one undo step
const MESSAGE_MS = 6000;  // how long a notice stays in the status bar

/** Query. Reads the saved preferences; returns {} (and tells the user) when the browser blocks storage. */
function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch (error) {
    console.error("localStorage unavailable", error);
    return {error: `Browser storage is unavailable, profiles will not be remembered (${error.message})`};
  }
}

class Store {
  // ---- document ----
  models = $state.raw([]);
  selected = $state(null);
  values = $state({...DEFAULTS});
  active = $state({printer: firstOf("printer").id, filament: firstOf("filament").id, process: firstOf("process").id});
  userProfiles = $state.raw([]);
  revision = $state(0);  // advances with every change that makes a slice result out of date

  // ---- interface ----
  view = $state("prepare");
  tool = $state("move");
  family = $state("nocturne");
  theme = $state("dark");
  settingsKind = $state("process");
  showOverhangs = $state(false);
  layFlatMode = $state(false);
  message = $state(null);  // {id, text, kind: "info"|"error"}

  // ---- slicing ----
  slice = $state.raw({status: "idle", progress: 0, stage: "", gcode: null, parsed: null, warnings: [], error: null, revision: -1, name: "print"});

  // ---- preview ----
  preview = $state({head: 0, playing: false, speed: 60, colorBy: "feature", showTravel: false, singleLayer: false, hidden: [], range: [0, 1]});

  #past = [];
  #revisionCounter = 0;
  #future = [];
  #lastCoalesce = {key: null, at: 0};
  historyDepth = $state({undo: 0, redo: 0});

  constructor() {
    const saved = readSaved();
    if (saved.error) this.message = {id: 0, text: saved.error, kind: "error"};
    this.family = saved.family ?? this.family;
    this.theme = saved.theme ?? this.theme;
    this.userProfiles = (saved.userProfiles ?? []).map(profile => ({...profile, builtin: false}));
    if (saved.active) this.active = {...this.active, ...saved.active};
    this.#repairActive();
    for (const kind of KINDS) Object.assign(this.values, this.activeProfile(kind).values);  // unsaved edits are not remembered: only profiles are
  }

  // ---- derived ----
  get allProfiles() { return [...BUILTIN, ...this.userProfiles]; }
  profilesOf(kind) { return this.allProfiles.filter(profile => profile.kind === kind); }
  activeProfile(kind) { return this.allProfiles.find(profile => profile.id === this.active[kind]); }
  isModified(kind) { return isModified(this.activeProfile(kind), this.values); }
  get selectedModel() { return this.models.find(model => model.id === this.selected) ?? null; }
  get stale() { return this.slice.status === "done" && this.slice.revision !== this.revision; }
  modelWarnings(model) { return fitWarnings(model, this.values.bedX, this.values.bedY, this.values.maxZ); }

  #repairActive() {
    for (const kind of KINDS) if (!this.activeProfile(kind)) this.active[kind] = firstOf(kind).id;
  }

  /** Command. Writes preferences and profiles to localStorage; reports (does not hide) a failure. */
  persist() {
    const payload = {family: this.family, theme: this.theme, active: {...this.active}, userProfiles: this.userProfiles};
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (error) {
      console.error("persist failed", error);
      this.notify(`Could not save preferences: ${error.message}`, "error");
    }
  }

  /** Command. Shows a notice in the status bar. */
  notify(text, kind = "info") {
    const id = (this.message?.id ?? 0) + 1;
    this.message = {id, text, kind};
    if (kind === "info") setTimeout(() => { if (this.message?.id === id) this.message = null; }, MESSAGE_MS);
  }

  // ---- history ----
  #snapshot() { return {models: this.models, selected: this.selected, values: {...this.values}, active: {...this.active}, revision: this.revision}; }

  /** Command. Marks the slice result out of date. Every edit gets a fresh number; undo restores the number its state had, so undoing back to the sliced state makes the result current again. */
  #touch() { this.revision = ++this.#revisionCounter; }

  #syncDepth() { this.historyDepth = {undo: this.#past.length, redo: this.#future.length}; }

  /** Command. Remembers the current state as an undo step. Call before a change; same `key` within a short time merges into one step. */
  checkpoint(key = null) {
    const now = performance.now();
    if (key && key === this.#lastCoalesce.key && now - this.#lastCoalesce.at < COALESCE_MS) { this.#lastCoalesce.at = now; return; }
    this.#lastCoalesce = {key, at: now};
    this.#past.push(this.#snapshot());
    this.#future = [];
    this.#syncDepth();
  }

  #restore(snapshot) {
    this.models = snapshot.models;
    this.selected = snapshot.selected;
    this.values = {...snapshot.values};
    this.active = {...snapshot.active};
    this.revision = snapshot.revision;
  }

  /** Command. Steps back one edit. */
  undo() {
    if (!this.#past.length) return;
    this.#future.push(this.#snapshot());
    this.#restore(this.#past.pop());
    this.#lastCoalesce = {key: null, at: 0};
    this.#syncDepth();
  }

  /** Command. Steps forward one undone edit. */
  redo() {
    if (!this.#future.length) return;
    this.#past.push(this.#snapshot());
    this.#restore(this.#future.pop());
    this.#lastCoalesce = {key: null, at: 0};
    this.#syncDepth();
  }

  // ---- models ----
  /** Command. Replaces the model list (no undo step: call checkpoint first). */
  setModels(models, selected = this.selected) {
    this.models = models;
    this.selected = models.some(model => model.id === selected) ? selected : null;
    this.#touch();
  }

  /** Command. Applies `change(model)` to one model, as one undo step (`key` merges repeated edits). */
  editModel(id, change, key = null) {
    this.checkpoint(key);
    this.setModels(this.models.map(model => model.id === id ? change(model) : model));
  }

  /** Command. Adds models, selects the last one. */
  addModels(added) {
    this.checkpoint();
    this.setModels([...this.models, ...added], added.at(-1)?.id ?? this.selected);
  }

  /** Command. Duplicates the selected model beside itself. */
  duplicateSelected() {
    const model = this.selectedModel;
    if (!model) return;
    this.addModels([{...model, id: newId(), name: model.name, pos: [model.pos[0] + 10, model.pos[1] + 10, model.pos[2]]}]);
  }

  /** Command. Deletes the selected model. */
  deleteSelected() {
    if (this.selected === null) return;
    this.checkpoint();
    this.setModels(this.models.filter(model => model.id !== this.selected), null);
  }

  /** Command. Removes every model. */
  clearModels() {
    this.checkpoint();
    this.setModels([], null);
  }

  // ---- settings and profiles ----
  /** Command. Sets one setting (one undo step per burst of edits to the same key). */
  setValue(key, value) {
    if (this.values[key] === value) return;
    this.checkpoint(`value:${key}`);
    this.values[key] = value;
    this.#touch();
    this.persist();
  }

  /** Command. Switches to a profile: its values replace the working values of its kind. */
  chooseProfile(kind, id) {
    const profile = this.allProfiles.find(entry => entry.id === id);
    if (!profile) throw new Error(`unknown profile ${id}`);
    this.checkpoint();
    this.active[kind] = id;
    Object.assign(this.values, profile.values);
    this.#touch();
    this.persist();
  }

  /** Command. Saves the working values as a profile: overwrites a user profile, or makes a new one with `name`. */
  saveProfile(kind, name = null) {
    const current = this.activeProfile(kind);
    const values = Object.fromEntries(keysOf(kind).map(key => [key, this.values[key]]));
    if (!name && !current.builtin) {
      this.userProfiles = this.userProfiles.map(profile => profile.id === current.id ? {...profile, values} : profile);
    } else {
      const id = `user-${kind}-${Date.now()}`;
      this.userProfiles = [...this.userProfiles, {id, name: name ?? `${current.name} copy`, kind, builtin: false, values}];
      this.active[kind] = id;
    }
    this.persist();
  }

  /** Command. Renames a user profile. */
  renameProfile(id, name) {
    this.userProfiles = this.userProfiles.map(profile => profile.id === id ? {...profile, name} : profile);
    this.persist();
  }

  /** Command. Deletes the active user profile and falls back to the first built-in of its kind. */
  deleteProfile(kind) {
    const current = this.activeProfile(kind);
    if (current.builtin) throw new Error("Built-in profiles cannot be deleted.");
    this.userProfiles = this.userProfiles.filter(profile => profile.id !== current.id);
    this.chooseProfile(kind, firstOf(kind).id);
  }

  /** Command. Adds a profile from file text and selects it; throws a readable Error for a bad file. */
  importProfileText(text) {
    const profile = importProfile(text, `user-import-${Date.now()}`);
    this.userProfiles = [...this.userProfiles, profile];
    this.settingsKind = profile.kind;
    this.chooseProfile(profile.kind, profile.id);
    return profile;
  }

  /** Command. Discards edits to the active profile of a kind. */
  resetProfile(kind) { this.chooseProfile(kind, this.active[kind]); }

  // ---- slicing ----
  /** Query. The placed models as slicer input: world-space triangle soups. */
  slicerObjects() { return this.models.map(model => ({name: model.name, triangles: bakeTriangles(model)})); }

  /** Command. Merges a patch into the slice state. */
  setSlice(patch) { this.slice = {...this.slice, ...patch}; }

  // ---- ui ----
  setTheme(theme, family = this.family) {
    this.theme = theme;
    this.family = family;
    Object.assign(document.documentElement.dataset, {theme, family});
    this.persist();
  }
}

export const store = new Store();
