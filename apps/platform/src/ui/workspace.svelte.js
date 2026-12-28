/* The workspace: the levels being worked on, as tabs (a level pack in memory), and the editor showing the active one.
   Switching tabs keeps each level's own undo history. A pack file saves every tab in order; "Play all" plays them in order. */

import {Editor} from "./editor.svelte.js";
import {createLevel, packToFile, readLevelFile, readLevelObject} from "../game/level.js";
import {createHistory} from "../game/history.js";

export class Workspace {
  editor = new Editor();
  packName = $state("My levels");
  tabs = $state.raw([]);  // {id, level, history, handle, dirty}; the active tab's live data is in the editor
  activeId = $state(0);
  nextId = 1;
  packHandle = null;  // where Save pack writes back to (File System Access API)
  pristineId = 0;  // the id of the starting blank level, while it is untouched: opening a demo or file replaces it instead of piling up

  constructor() { this.replace("My levels", [createLevel({name: "My first level"})]); this.pristineId = this.activeId; }

  /** Query. The tabs as the tab strip shows them: id and the level's current name. */
  get tabList() {
    void this.editor.version;
    return this.tabs.map(tab => ({id: tab.id, name: tab.id === this.activeId ? this.editor.level.name : tab.level.name}));
  }

  /** Query. The index of the active tab. */
  get activeIndex() { return this.tabs.findIndex(tab => tab.id === this.activeId); }

  /** Command. Writes the editor's live level and history back into the active tab. */
  commit() {
    const {editor} = this;
    this.tabs = this.tabs.map(tab => (tab.id === this.activeId ? {...tab, level: editor.level, history: editor.history, handle: editor.fileHandle, dirty: editor.dirty} : tab));
  }

  /** Command. Makes a tab the active one. */
  open(id) {
    if (id === this.activeId) return;
    this.commit();
    this.show(this.tabs.find(tab => tab.id === id));
    this.activeId = id;
  }

  /** Command. Shows a tab's level in the editor. */
  show(tab) { this.editor.swapIn(tab); }

  /** Command. Adds a level as a new active tab (after the active one). */
  add(level, handle = null) {
    if (this.tabs.length === 1 && this.tabs[0].id === this.pristineId && !this.editor.dirty && !this.editor.history.undo.length) this.tabs = [];  // the blank starting level, never touched
    else this.commit();
    const tab = {id: this.nextId++, level, history: createHistory(), handle, dirty: false};
    const at = this.activeIndex + 1;
    this.tabs = [...this.tabs.slice(0, at), tab, ...this.tabs.slice(at)];
    this.activeId = tab.id;
    this.show(tab);
    return tab;
  }

  /** Command. Closes a tab; the last one is replaced by a blank level so the workspace is never empty. */
  close(id) {
    this.commit();
    const index = this.tabs.findIndex(tab => tab.id === id);
    const rest = this.tabs.filter(tab => tab.id !== id);
    if (!rest.length) { this.replace(this.packName, [createLevel({name: "My first level"})]); return; }
    this.tabs = rest;
    if (id === this.activeId) {
      const next = rest[Math.min(index, rest.length - 1)];
      this.activeId = next.id;
      this.show(next);
    }
  }

  /** Command. Puts the tabs in a new order (a list of tab ids). */
  reorder(ids) {
    this.tabs = ids.map(id => this.tabs.find(tab => tab.id === id));
  }

  /** Command. Renames the level in a tab. */
  rename(id, name) {
    if (id === this.activeId) { this.editor.setSetting("name", name); return; }
    this.tabs = this.tabs.map(tab => (tab.id === id ? {...tab, level: {...tab.level, name}, dirty: true} : tab));
  }

  /** Command. Replaces every tab with the levels of a pack. */
  replace(name, levels, packHandle = null) {
    this.packName = name; this.packHandle = packHandle;
    this.tabs = levels.map(level => ({id: this.nextId++, level, history: createHistory(), handle: null, dirty: false}));
    this.activeId = this.tabs[0].id;
    this.show(this.tabs[0]);
  }

  /** Query. The levels in tab order, with the active one as the editor has it now. */
  levels() {
    void this.editor.version;
    return this.tabs.map(tab => (tab.id === this.activeId ? this.editor.level : tab.level));
  }

  /** Query. The pack as a file object. */
  packFile() { return packToFile(this.packName, this.levels()); }

  /**
   * Command. Loads the text of a level file or pack file. A level joins the tabs; a pack replaces them.
   *
   * @returns {{kind: "level"|"pack", warnings: string[], count: number}}
   */
  loadText(text, handle = null) {
    const result = readLevelFile(text);
    if (result.kind === "pack") this.replace(result.name, result.levels, handle);
    else this.add(result.levels[0], handle);
    return {kind: result.kind, warnings: result.warnings, count: result.levels.length};
  }

  /** Command. Restores the workspace stored in the browser: {pack: pack file object, active: tab index}. */
  loadStored({pack, active}) {
    const result = readLevelObject(pack);
    this.replace(result.name, result.levels);
    if (this.tabs[active]) this.open(this.tabs[active].id);
  }

  /** Query. Whether any tab has unsaved changes. */
  get dirty() {
    void this.editor.version;
    return this.editor.dirty || this.tabs.some(tab => tab.id !== this.activeId && tab.dirty);
  }

  /** Command. Marks every tab saved. */
  markSaved() {
    this.editor.dirty = false;
    this.tabs = this.tabs.map(tab => ({...tab, dirty: false}));
  }
}
