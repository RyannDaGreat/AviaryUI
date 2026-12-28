/*
  The document life cycle every editing program shares (Jotter, Doodle...): the open file's path, the unsaved-changes
  flag, the title ("letter.txt - Jotter", "*" while unsaved on the 2000s style), New / Open / Save / Save As, and the
  "Save changes?" question before the window closes or another file replaces this one.

  Usage in a program:
    const doc = new Document({os, win, types: ["text"], ext: "txt", dir: "/Documents",
      read: data => { text = data; }, write: () => text, blank: () => { text = ""; }});
    doc.markDirty();      // after each edit
    doc.save(); doc.open(); ...
*/
import {basename, dirname, extOf} from "../../os/vfs.js";

export class Document {
  path = $state(null);   // null: untitled
  dirty = $state(false);

  /**
   * Args:
   *   os, win: the program's props
   *   types (string[]): file types this program opens (vfs FILE_TYPES values), for the file dialog
   *   ext (string): extension added to new names ("txt")
   *   dir (string): folder the dialogs start in when the document is untitled
   *   untitled (string): name of an unsaved document ("Untitled")
   *   read (data => void): show a file's data
   *   write ((path) => string | Promise<string>): the data to save at `path` (programs may pick a format by its extension)
   *   blank (() => void): show an empty document
   *   changedMessage ((name) => string): the "Save changes?" question (default: the text editor's wording)
   */
  constructor({os, win, types, ext, dir = "/Documents", untitled = "Untitled", read, write, blank,
    changedMessage = name => `The text in the ${name} file has changed.\n\nDo you want to save the changes?`}) {
    Object.assign(this, {os, win, types, ext, dir, untitled, read, write, blank, changedMessage});
    os.patch(win, {beforeClose: () => this.confirmDiscard()});
    $effect(() => { os.setTitle(win, this.title); });
  }

  /** Query. Display name of the document. */
  get name() { return this.path ? basename(this.path) : this.untitled; }

  /** Query. The window title in the period form. */
  get title() {
    const star = this.dirty && this.os.skin === "floexb" ? "*" : "";
    return `${star}${this.name} - ${this.os.appName(this.win.appId)}`;
  }

  /** Command. Notes an unsaved change. */
  markDirty() { this.dirty = true; }

  /**
   * Command. If there are unsaved changes, asks whether to save them. Resolves true when it is fine to go on
   * (saved, or the user chose not to save), false on Cancel.
   */
  async confirmDiscard() {
    if (!this.dirty) return true;
    const pebble = this.os.skin === "pebble";  // the classic-Mac-style wording and buttons
    const answer = await this.os.alert({title: this.os.appName(this.win.appId), icon: "warning", owner: this.win,
      message: pebble ? `Save changes to the document “${this.name}”?` : this.changedMessage(this.name),
      buttons: pebble ? ["Save", "Don’t Save", "Cancel"] : ["Yes", "No", "Cancel"]});
    if (answer === 2) return false;
    if (answer === 1) return true;
    return this.save();
  }

  /** Command. Loads a file into the program; shows an error box if it cannot be read. */
  load(path) {
    try {
      this.read(this.os.fs.readText(path));
    } catch (error) {
      this.os.alert({title: this.os.appName(this.win.appId), message: error.message, icon: "error", owner: this.win});
      return false;
    }
    this.path = path; this.dirty = false;
    return true;
  }

  /** Command. New empty document, after the unsaved-changes question. */
  async newDoc() {
    if (!(await this.confirmDiscard())) return;
    this.blank(); this.path = null; this.dirty = false;
  }

  /** Command. Asks for a file and opens it, after the unsaved-changes question. */
  async open() {
    if (!(await this.confirmDiscard())) return;
    const path = await this.os.pickFile({mode: "open", types: this.types, dir: this.path ? dirname(this.path) : this.dir, owner: this.win});
    if (path) this.load(path);
  }

  /** Command. Saves to the current path (or asks, if untitled). Resolves true if saved. */
  async save() {
    if (!this.path) return this.saveAs();
    return this.writeTo(this.path);
  }

  /** Command. Asks for a name and saves there. Resolves true if saved. */
  async saveAs() {
    const name = this.path ? basename(this.path) : `${this.untitled}.${this.ext}`;
    let path = await this.os.pickFile({mode: "save", types: this.types, dir: this.path ? dirname(this.path) : this.dir, name, owner: this.win});
    if (!path) return false;
    if (!extOf(path)) path += `.${this.ext}`;
    return this.writeTo(path);
  }

  /** Command. Writes the document to a path; shows an error box on failure. */
  async writeTo(path) {
    try {
      this.os.fs.write(path, await this.write(path));
    } catch (error) {
      await this.os.alert({title: this.os.appName(this.win.appId), message: error.message, icon: "error", owner: this.win});
      return false;
    }
    this.path = path; this.dirty = false;
    return true;
  }
}
