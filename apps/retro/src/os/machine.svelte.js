/*
  The machine: which system is running, its phase (boot manager, boot, desktop, shutdown, off), its disk, and the
  window manager. One instance, created by App.svelte and handed to everything inside the screen as the `os` prop.
  See README.md ("Program API") for what programs call.

  Windows are kept in creation order and stacked by `z`, so raising a window never moves its DOM node (moving it
  would drop focus and scroll positions).
*/
import {SKINS} from "./skins.js";
import * as vfs from "./vfs.js";
import {appById, appForType, appName, appsFor} from "./apps.js";
import {defaultSettings} from "./settings.js";
import {findShortcut, wordForSkin} from "./menus.js";
import {playSfx} from "./sfx.js";
import {iconUrl} from "./icons/index.js";
import {factoryDisk} from "../content/factory.js";

export const DISK_FORMAT = "penguin-retro-disk";
const DISK_VERSION = 1;
const CASCADE_STEP = 24;  // px between cascaded new windows, as the period systems offset them
const CASCADE_COUNT = 8;  // cascade restarts at the top-left after this many windows
const FRAME_ROOM = {w: 16, h: 48};  // room left around a new window's client area for its frame, title bar and menu bar
const ZOOM_MS = 220;      // minimize / restore outline animation

let nextWindowId = 1;

export class Machine {
  skin = $state("floe95");
  phase = $state("manager");      // "manager" | "boot" | "desktop" | "shutdown" | "off"
  shutdownMode = $state("off");   // "off" | "restart"
  disk = $state(null);
  windows = $state([]);
  focusedId = $state(null);
  popup = $state(null);           // {items, x, y, onclose, minWidth} — the one open popup menu (context menu, menu bar menu)
  zoomRect = $state(null);        // {from, to, start} — minimize / restore outline animation
  outline = $state(null);         // {x, y, w, h} — the dotted frame drawn while moving or resizing with dragFull off
  now = $state(new Date());
  fastBoot = $state(false);
  muted = $state(false);
  saverActive = $state(false);
  lastInput = performance.now();
  anchors = {};                   // window id -> {x, y, w, h} of its taskbar button, set by shells (not reactive)
  screenEl = null;                // the screen's root element, set by Screen.svelte
  pendingDemo = null;
  bootStage = null;               // boot sequence stage to start at (see boot), not reactive
  zTop = 0;

  constructor() {
    this.disk = factoryDisk();
    this.fs = makeFs(this);
    setInterval(() => { this.now = new Date(); }, 1000);
  }

  get def() { return SKINS[this.skin]; }
  get settings() { return this.disk.settings[this.skin]; }
  get volume() { return this.disk.volumes[this.skin]; }
  get screenSize() { return this.settings.screen ?? this.def.screen; }
  get workArea() {
    const {w, h} = this.screenSize, inset = this.def.insets;
    return {x: inset.left, y: inset.top, w: w - inset.left - inset.right, h: h - inset.top - inset.bottom};
  }
  get focused() { return this.windows.find(win => win.id === this.focusedId) ?? null; }
  get apps() { return appsFor(this.skin); }

  /** Query. Screen pixels per CSS pixel of the page (the screen is scaled to fit the browser window). */
  get scale() {
    return this.screenEl ? this.screenEl.getBoundingClientRect().width / this.screenSize.w : 1;
  }

  /** Query. Converts page coordinates (event.clientX/Y) to screen coordinates. */
  toScreen(clientX, clientY) {
    const rect = this.screenEl.getBoundingClientRect(), scale = rect.width / this.screenSize.w;
    return {x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale};
  }

  /** Query. The box of an element in screen coordinates. */
  rectOf(element) {
    const box = element.getBoundingClientRect(), {x, y} = this.toScreen(box.left, box.top), scale = this.scale;
    return {x, y, w: box.width / scale, h: box.height / scale};
  }

  /** Query. URL of an icon for the running skin. */
  icon(name, size = 32) { return iconUrl(name, size, this.skin); }

  /** Query. A program's name on the running skin. */
  appName(id) { return appName(appById(id), this.skin); }

  /** Command. Plays a system sound unless sounds are off. */
  sound(name) { if (!this.muted && this.settings.sounds) playSfx(name, this.skin); }

  // ---- phases ------------------------------------------------------------------------------------------------

  /**
   * Command. Starts a system: closes every window and shows its boot sequence. `stage` starts the sequence at a named
   * stage (log off on Floe XB goes straight back to the "login" screen); boot sequences read it as os.bootStage.
   */
  boot(skin, {stage = null} = {}) {
    if (!SKINS[skin]) throw new Error(`Unknown system ${skin}`);
    this.windows = []; this.focusedId = null; this.popup = null; this.saverActive = false;
    this.bootStage = stage;
    this.skin = skin; this.phase = "boot";
  }

  /** Command. Called by the boot sequence when it is over: shows the desktop and runs a waiting demo. */
  bootDone() {
    this.phase = "desktop";
    const demo = this.pendingDemo;
    this.pendingDemo = null;
    if (demo) queueMicrotask(() => demo.run(this));
  }

  /** Command. Asks every window to close (programs may ask to save), then shows the shutdown sequence. */
  async shutdown(mode = "off") {
    if (!(await this.closeAll())) return false;
    this.popup = null; this.shutdownMode = mode; this.phase = "shutdown";
    return true;
  }

  /** Command. Called by the shutdown sequence when it is over. */
  shutdownDone() {
    if (this.shutdownMode === "restart") this.boot(this.skin);
    else this.phase = "off";
  }

  /** Command. Back to the boot manager (power button on a switched-off machine). */
  powerOn() { this.phase = "manager"; }

  /** Command. Boots the demo's system and runs it once the desktop shows. */
  runDemo(demo) {
    this.pendingDemo = demo;
    this.boot(demo.skin);
  }

  // ---- windows -----------------------------------------------------------------------------------------------

  /**
   * Command. Opens a program. args.path opens a file. Returns the window (or the open window of a `single` program).
   */
  launch(appId, args = {}) {
    const app = appById(appId);
    if (!app) throw new Error(`No program ${appId}`);
    if (app.single) {
      const open = this.windows.find(win => win.appId === appId);
      if (open) { if (args.page) open.args = {...open.args, page: args.page}; this.restore(open.id); return open; }
    }
    return this.createWindow({appId, title: appName(app, this.skin), icon: app.icon, size: args.size ?? app.size,
      resizable: app.resizable !== false, minSize: app.minSize ?? {w: 120, h: 60}, args, load: app.load});
  }

  /** Command. Adds a window. Internal programs (message boxes, file dialogs) use this directly. */
  createWindow({appId, title, icon, size, resizable = true, minSize = {w: 120, h: 60}, args = {}, load, owner = null,
    buttons = {min: true, max: resizable}, at = null, autoSize = false}) {
    const area = this.workArea, n = this.windows.filter(win => !win.owner).length % CASCADE_COUNT;
    const w = Math.min(size.w, area.w - FRAME_ROOM.w), h = Math.min(size.h, area.h - FRAME_ROOM.h);
    const cascade = {x: area.x + 16 + n * CASCADE_STEP, y: area.y + 16 + n * CASCADE_STEP};
    const position = at ?? {  // a big window starts further up-left, so it fits on a small screen
      x: Math.min(cascade.x, area.x + area.w - w - FRAME_ROOM.w),
      y: Math.min(cascade.y, area.y + area.h - h - FRAME_ROOM.h)};
    const win = {id: nextWindowId++, appId, title, icon, x: position.x, y: position.y, w, h, z: ++this.zTop,
      minimized: false, maximized: false, resizable, minSize, args, load, owner, buttons, menus: [], status: null,
      chrome: {w: 8, h: 30}, beforeClose: null, autoSize, centerOn: autoSize ? (owner ?? 0) : null};
    this.windows.push(win);
    this.focusedId = win.id;
    return this.windows.at(-1);  // the reactive proxy
  }

  /** Query. The window with this id, or undefined. */
  win(id) { return this.windows.find(win => win.id === id); }

  /** Command. Raises and focuses a window (or its open dialog, which must be answered first). */
  focus(id) {
    const dialog = this.windows.find(win => win.owner === id);
    if (dialog) return this.focus(dialog.id);
    const win = this.win(id);
    if (!win) return;
    if (win.z !== this.zTop) win.z = ++this.zTop;
    this.focusedId = id;
  }

  /** Command. Focuses the topmost visible window, or none. */
  focusTop() {
    const top = this.windows.filter(win => !win.minimized).sort((a, b) => b.z - a.z)[0];
    this.focusedId = top?.id ?? null;
  }

  /** Command. Minimizes a window to its taskbar button (Pebble: rolls it up to its title bar). */
  minimize(id) {
    const win = this.win(id);
    if (!win || win.minimized) return;
    if (this.def.shell === "taskbar") this.animateZoom(this.frameRect(win), this.anchors[id] ?? this.taskbarFallback());
    win.minimized = true;
    this.sound("minimize");
    if (this.def.shell === "taskbar") this.focusTop();
  }

  /** Command. Shows a minimized window again and focuses it. */
  restore(id) {
    const win = this.win(id);
    if (!win) return;
    if (win.minimized) {
      win.minimized = false;
      if (this.def.shell === "taskbar") this.animateZoom(this.anchors[id] ?? this.taskbarFallback(), this.frameRect(win));
      this.sound("restore");
    }
    this.focus(id);
  }

  /** Command. Maximizes a window to the work area, or restores it. */
  toggleMaximize(id) {
    const win = this.win(id);
    if (!win || !win.resizable) return;
    win.maximized = !win.maximized;
    this.sound(win.maximized ? "maximize" : "restore");
    this.focus(id);
  }

  /** Query. A window's outer box in screen coordinates. */
  frameRect(win) {
    if (win.maximized) return {...this.workArea};
    return {x: win.x, y: win.y, w: win.w + win.chrome.w, h: win.h + win.chrome.h};
  }

  /** Query. Where a minimize animation goes when the shell gave no taskbar button box. */
  taskbarFallback() {
    const {w, h} = this.screenSize;
    return {x: w / 2 - 40, y: h - this.def.insets.bottom, w: 80, h: this.def.insets.bottom};
  }

  /** Command. Starts the outline animation between two boxes (Screen.svelte draws it). */
  animateZoom(from, to) { this.zoomRect = {from, to, start: performance.now(), ms: ZOOM_MS}; }

  /**
   * Command. Closes a window. Its program may refuse (win.beforeClose returns false or a promise of false,
   * e.g. after "Save changes?" → Cancel). Returns true if it closed.
   */
  async close(id) {
    const win = this.win(id);
    if (!win) return true;
    for (const child of this.windows.filter(other => other.owner === id)) if (!(await this.close(child.id))) return false;
    if (win.beforeClose && !(await win.beforeClose())) return false;
    win.args.resolve?.(win.args.cancelValue ?? null);
    this.windows = this.windows.filter(other => other.id !== id);
    if (this.popup?.owner === id) this.popup = null;
    if (this.focusedId === id) this.focusTop();
    return true;
  }

  /** Command. Closes every window, oldest dialog first; stops at the first one that refuses. */
  async closeAll() {
    for (const win of [...this.windows].sort((a, b) => b.z - a.z)) if (!(await this.close(win.id))) return false;
    return true;
  }

  /**
   * Command. Changes window fields (x, y, w, h, chrome, title...). Programs and frames change windows only through
   * the machine, which owns them.
   */
  patch(win, fields) { Object.assign(this.win(win.id ?? win) ?? {}, fields); }

  /** Command. Changes the running system's settings (see settings.js); programs change settings only through here. */
  updateSettings(patch) { Object.assign(this.settings, $state.snapshot(patch)); }

  /** Command. Sets a window's title. */
  setTitle(win, title) { win.title = title; }

  /** Command. Sets a window's menus (see menus.js). Call it from an $effect so checked states stay current. */
  setMenus(win, menus) { win.menus = wordForSkin(menus, this.skin); }

  /** Command. Sets the text a window shows in its status bar, if the skin has one; null hides it. */
  setStatus(win, text) { win.status = text; }

  /** Command. Opens a file or folder with its program. */
  open(path) {
    if (path === vfs.BIN) this.fs.binItems();  // the bin folder is created on first use: make sure it exists before it is opened
    const node = this.fs.read(path);
    if (!node) return this.alert({title: "Error", message: `Cannot find ${this.fs.display(path)}.`, icon: "error"});
    const type = vfs.fileType(node);
    if (type === "app") return this.launch(node.data);
    if (type === "folder") return this.launch("explorer", {path});
    const app = appForType(type, this.skin);
    if (!app) return this.alert({title: node.name, message: "No program on this system opens this kind of file.", icon: "info"});
    return this.launch(app.id, {path});
  }

  /** Command. Opens the popup menu (context menu or menu-bar menu) at screen coordinates; replaces any open one. */
  openMenu(items, x, y, options = {}) {
    this.popup = {items, x, y, ...options};
  }

  /** Command. Closes the popup menu. */
  closeMenu() {
    const popup = this.popup;
    this.popup = null;
    popup?.onclose?.();
  }

  /**
   * Command. Shows a message box and resolves with the index of the button pressed (Escape / close: the last one,
   * or `cancel`). icon: "info" | "warning" | "error" | "question".
   */
  alert({title = this.def.name, message, icon = "info", buttons = ["OK"], cancel = buttons.length - 1, owner = null}) {
    this.sound(icon === "error" ? "error" : icon === "warning" ? "warning" : "ding");
    return new Promise(resolve => {
      const ownerWin = owner ? this.win(owner.id ?? owner) : null;
      this.createWindow({appId: "__msg", title, icon: null, size: {w: 300, h: 100}, resizable: false, autoSize: true,
        buttons: {min: false, max: false}, owner: ownerWin?.id ?? null, load: () => import("./ui/MessageBox.svelte"),
        args: {message, icon, buttons, resolve, cancelValue: cancel}});
    });
  }

  /**
   * Command. Shows the open or save file dialog. Resolves with the chosen path, or null on cancel.
   * options: {mode: "open"|"save", types: ["text"], dir: "/Documents", name: "Untitled.txt", title, owner}
   */
  pickFile({mode = "open", types = null, dir = "/", name = "", title = mode === "open" ? "Open" : "Save As", owner = null} = {}) {
    return new Promise(resolve => {
      const ownerWin = owner ? this.win(owner.id ?? owner) : null;
      this.createWindow({appId: "__file", title, icon: null, size: {w: 420, h: 280}, resizable: false, autoSize: true,
        buttons: {min: false, max: false}, owner: ownerWin?.id ?? null, load: () => import("../apps/explorer/FileDialog.svelte"),
        args: {mode, types, dir, name, resolve, cancelValue: null}});
    });
  }

  /** Command. Centres a window over another window (or the work area), using its measured frame size. */
  center(win, over = null) {
    const area = over ? this.frameRect(over) : this.workArea, frame = this.frameRect(win), work = this.workArea;
    win.x = Math.max(work.x, Math.round(area.x + (area.w - frame.w) / 2));
    win.y = Math.max(work.y, Math.round(area.y + (area.h - frame.h) / 3));
  }

  /** Command. Routes a key press in the screen to the focused window's menu shortcuts. Returns true if used. */
  handleKey(event) {
    const win = this.focused;
    const item = win && findShortcut(win.menus ?? [], event);
    if (!item) return false;
    event.preventDefault();
    item.action();
    return true;
  }

  // ---- disk images -------------------------------------------------------------------------------------------

  /** Query. The disk image as text (JSON), for saving to the real computer. */
  exportDisk() {
    return JSON.stringify({format: DISK_FORMAT, version: DISK_VERSION, ...$state.snapshot(this.disk)});
  }

  /** Command. Replaces the disk with a saved image and restarts the running system. Throws on a bad file. */
  importDisk(text) {
    const notDisk = () => new Error("This file is not a Penguin Retro disk image.");
    let image;
    try { image = JSON.parse(text); } catch { throw notDisk(); }  // a wrong file (not JSON) is an expected mistake; the user gets a clear message
    if (image?.format !== DISK_FORMAT || !image.volumes || !image.settings) throw notDisk();
    if (image.version > DISK_VERSION) throw new Error(`This disk image is version ${image.version}; this app reads up to ${DISK_VERSION}.`);
    const factory = factoryDisk();
    for (const skin of Object.keys(SKINS)) {  // an image from an older build may lack a newer system: give it the factory one
      image.volumes[skin] ??= factory.volumes[skin];
      image.settings[skin] = {...defaultSettings(skin), ...image.settings[skin]};
    }
    this.disk = {volumes: image.volumes, settings: image.settings};
    if (this.phase === "desktop") this.boot(this.skin);
  }

  /** Command. Puts every system back to its factory disk. */
  resetDisk() {
    this.disk = factoryDisk();
    if (this.phase === "desktop") this.boot(this.skin);
  }
}

/**
 * Command (factory). The file API programs use: `os.fs`. Every path is on the running system's volume.
 * Methods throw an Error with a message fit to show the user (show it with os.alert).
 */
function makeFs(machine) {
  const root = () => machine.volume;
  return {
    /** Query. The node at a path, or null. */
    read: path => vfs.findNode(root(), path),
    /** Query. Text of a file; throws if it is missing. */
    readText(path) {
      const node = vfs.findNode(root(), path);
      if (!node || node.kind !== "file") throw new Error(`Cannot find ${this.display(path)}.`);
      return node.data;
    },
    /** Query. True if something is at the path. */
    exists: path => !!vfs.findNode(root(), path),
    /** Query. Children of a folder, without hidden ones (names starting with "."), unless hidden is true. */
    list(path, {hidden = false} = {}) {
      const node = vfs.findNode(root(), path);
      if (!node || node.kind !== "dir") throw new Error(`Cannot find the folder ${this.display(path)}.`);
      return hidden ? node.children : node.children.filter(child => !child.name.startsWith("."));
    },
    /** Command. Writes a file, creating it and its folders. */
    write: (path, data) => vfs.writeFile(root(), path, data),
    /** Command. Makes a new folder in `dir` named `name` (made unique). Returns its path. */
    mkdir: (dir, name = "New Folder") => vfs.attach(root(), dir, vfs.mkdirNode(name)),
    /** Command. Moves a file or folder to the bin. Returns its path in the bin. */
    remove(path) {
      if (vfs.isInside(path, vfs.BIN)) return this.destroy(path);
      const node = vfs.detach(root(), path);
      if (!node) throw new Error(`Cannot find ${this.display(path)}.`);
      node.from = path;
      return vfs.attach(root(), vfs.BIN, node);
    },
    /** Command. Deletes for good. */
    destroy(path) {
      if (!vfs.detach(root(), path)) throw new Error(`Cannot find ${this.display(path)}.`);
      return null;
    },
    /** Command. Puts a binned item back where it came from. Returns its new path. */
    restore(binPath) {
      const node = vfs.detach(root(), binPath);
      if (!node) throw new Error("That item is no longer in the bin.");
      const from = node.from ?? "/" + node.name;
      delete node.from;
      return vfs.attach(root(), vfs.dirname(from), node);
    },
    /** Command. Deletes everything in the bin. */
    emptyBin() { vfs.ensureDir(root(), vfs.BIN).children = []; },
    /** Query. Items in the bin. */
    binItems: () => vfs.ensureDir(root(), vfs.BIN).children,
    /** Command. Renames; throws on a bad or taken name. Returns the new path. */
    rename(path, name) {
      const bad = vfs.badNameChar(name);
      if (bad) throw new Error(`A file name cannot contain ${bad}`);
      if (!name.trim()) throw new Error("You must type a file name.");
      const node = vfs.findNode(root(), path);
      if (!node) throw new Error(`Cannot find ${this.display(path)}.`);
      const target = vfs.joinPath(vfs.dirname(path), name);
      const clash = vfs.findNode(root(), target);
      if (clash && clash !== node) throw new Error(`There is already a file named ${name}.`);
      node.name = name; node.modified = Date.now();
      return target;
    },
    /** Command. Moves into a folder (renaming on a clash). Returns the new path. */
    move(path, dir) {
      if (vfs.isInside(dir, path)) throw new Error("A folder cannot be moved into itself.");
      const node = vfs.detach(root(), path);
      if (!node) throw new Error(`Cannot find ${this.display(path)}.`);
      delete node.pos;
      return vfs.attach(root(), dir, node);
    },
    /** Command. Copies into a folder (renaming on a clash). Returns the new path. */
    copy(path, dir) {
      const node = vfs.findNode(root(), path);
      if (!node) throw new Error(`Cannot find ${this.display(path)}.`);
      const copy = vfs.cloneNode(node);
      delete copy.pos;
      return vfs.attach(root(), dir, copy);
    },
    /** Query. A path as the running system shows it ("C:\\Documents\\a.txt"). */
    display: path => vfs.displayPath(path, machine.def.path),
  };
}
