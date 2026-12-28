import { newCart, serialize, deserialize, cartToPngBlob, bytesToCart, cloneCart } from './cart.js';
import { Machine } from './machine.js';
import { AudioEngine } from './audio.js';
import { saveFile, openFile, envNote, canUsePicker } from './fileio.js';
import { DEMOS } from '../demos/index.js';
import { ensureLabel } from './thumb.js';
import { encodeGif } from './gif.js';
import { W, H, PALETTE_RGB } from './spec.js';

const AUTOSAVE_KEY = 'penguin-console:autosave:v1';
const FRAME_MS = 1000 / 60;

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

class App {
  cart = $state.raw(newCart());
  rev = $state({ code: 0, gfx: 0, map: 0, sfx: 0, song: 0, meta: 0, cart: 0 });
  tab = $state('code');
  running = $state(false);
  paused = $state(false);
  playMode = $state(false); // full-window play overlay
  error = $state(null);
  logs = $state([]);
  toasts = $state([]);
  modal = $state('start'); // null | 'start' | 'help' | 'about' | 'meta' | 'confirm'
  fileName = $state('');
  dirty = $state(false);
  fps = $state(0);
  audioStatus = $state('idle');
  audioError = $state('');
  muted = $state(false);
  volume = $state(0.8);
  crt = $state(false);
  hasAutosave = $state(false);
  apiOpen = $state(false);
  gameFocus = $state(false);
  helpTopic = $state('keys');
  status = $state('Ready.');
  confirm = $state(null); // {title, text, ok, cancel, onOk}
  clipboardNote = '';

  audio = new AudioEngine();
  machine = null;
  histories = {};
  canvases = new Set();
  keys = new Set();
  vpad = [0, 0];
  raf = 0;
  acc = 0;
  last = 0;
  fpsCount = 0;
  fpsT = 0;
  img = null;
  u32 = null;
  logId = 1;
  autosaveTimer = 0;
  labelTimer = 0;

  constructor() {
    this.audio.onStatus = (s, e) => { this.audioStatus = s; this.audioError = e || ''; };
    this.audio.setCart(this.cart);
    try { this.hasAutosave = !!localStorage.getItem(AUTOSAVE_KEY); } catch (e) { this.hasAutosave = false; }
  }

  // ---------- notifications ----------
  toast(text, kind = 'info', ms = 4200) {
    const id = this.logId++;
    this.toasts.push({ id, text, kind });
    setTimeout(() => { this.toasts = this.toasts.filter((t) => t.id !== id); }, ms);
    if (kind === 'error') this.log('error', text);
  }
  log(level, text, line = 0) {
    this.logs.push({ id: this.logId++, level, text: String(text), line, t: Math.floor((this.machine ? this.machine.frames : 0) / 6) / 10 });
    if (this.logs.length > 400) this.logs.splice(0, this.logs.length - 400);
  }
  clearLogs() { this.logs = []; this.error = null; }

  // ---------- cart lifecycle ----------
  touch(kind = 'meta') {
    this.rev[kind]++;
    this.dirty = true;
    clearTimeout(this.autosaveTimer);
    this.autosaveTimer = setTimeout(() => this.autosave(), 1500);
  }
  autosave() {
    try {
      localStorage.setItem(AUTOSAVE_KEY, b64(serialize(this.cart)));
      this.hasAutosave = true;
    } catch (e) {
      if (!this._warnedStorage) { this._warnedStorage = true; this.toast('Auto-save to browser storage failed (' + e.message + '). Use File > Save to keep your work.', 'warn', 7000); }
    }
  }
  restoreAutosave() {
    try {
      const s = localStorage.getItem(AUTOSAVE_KEY);
      if (!s) return false;
      this.setCart(deserialize(unb64(s)), 'restored.png', false);
      this.toast('Restored your last session.', 'ok');
      return true;
    } catch (e) {
      this.toast('Could not restore the last session: ' + e.message, 'error');
      return false;
    }
  }
  setCart(cart, name = '', fromUser = true) {
    this.stop();
    this.cart = cart;
    this.audio.setCart(cart);
    this.fileName = name;
    this.dirty = false;
    this.error = null;
    for (const k in this.rev) this.rev[k]++;
    for (const h of Object.values(this.histories)) h.reset();
    void fromUser;
  }
  newCart() {
    const c = newCart();
    this.setCart(c, '');
    this.tab = 'code';
    this.modal = null;
    this.toast('New empty cart. Press F5 to run.');
  }
  loadDemo(id) {
    const d = DEMOS.find((x) => x.id === id);
    if (!d) return;
    try {
      const c = d.build();
      this.setCart(c, '');
      this.tab = 'code';
      this.modal = null;
      this.log('info', `Loaded demo "${d.title}" (${d.kind}).`);
      this.status = `Loaded demo ${d.title}`;
      ensureLabel(c);
    } catch (e) {
      this.toast('Could not load demo: ' + e.message, 'error');
    }
  }
  askConfirm(title, text, onOk, okLabel = 'Discard changes') {
    this.confirm = { title, text, onOk, okLabel };
  }
  guardDirty(action) {
    if (!this.dirty) return action();
    this.askConfirm('Unsaved changes', 'The current cart has changes that have not been saved to a file. Continue anyway?', action);
  }

  // ---------- files ----------
  safeName() { return (this.cart.title || 'cart').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cart'; }
  async savePng() {
    try {
      ensureLabel(this.cart);
      const blob = await cartToPngBlob(this.cart);
      const r = await saveFile(blob, this.safeName() + '.pgn.png', [{ description: 'Penguin Console cartridge (PNG)', accept: { 'image/png': ['.png'] } }]);
      if (!r) { this.status = 'Save cancelled.'; return; }
      this.fileName = r.name; this.dirty = false;
      this.toast(r.how === 'picker' ? `Saved cartridge ${r.name}` : `Downloaded ${r.name} (browser download${canUsePicker() ? '' : '; file picker needs https'})`, 'ok');
    } catch (e) { this.toast('Save failed: ' + e.message, 'error'); }
  }
  async saveBin() {
    try {
      const bytes = serialize(this.cart);
      const r = await saveFile(new Blob([bytes], { type: 'application/octet-stream' }), this.safeName() + '.pgn', [{ description: 'Penguin Console binary cart', accept: { 'application/octet-stream': ['.pgn'] } }]);
      if (r) this.toast(`Saved ${r.name} (${bytes.length} bytes)`, 'ok');
    } catch (e) { this.toast('Save failed: ' + e.message, 'error'); }
  }
  async exportLua() {
    try {
      const r = await saveFile(new Blob([this.cart.code], { type: 'text/plain' }), this.safeName() + '.lua', [{ description: 'Lua source', accept: { 'text/plain': ['.lua', '.txt'] } }]);
      if (r) this.toast(`Exported code to ${r.name}`, 'ok');
    } catch (e) { this.toast('Export failed: ' + e.message, 'error'); }
  }
  async openCart() {
    try {
      const f = await openFile('.png,.pgn,.lua,.txt', [{ description: 'Cartridge or Lua', accept: { 'image/png': ['.png'], 'application/octet-stream': ['.pgn'], 'text/plain': ['.lua', '.txt'] } }]);
      if (!f) { this.status = 'Open cancelled.'; return; }
      await this.loadBytes(f.name, f.bytes);
    } catch (e) { this.toast('Open failed: ' + e.message, 'error'); }
  }
  async loadBytes(name, bytes) {
    try {
      if (/\.(lua|txt)$/i.test(name) && !(bytes[0] === 0x50 && bytes[1] === 0x47)) {
        const code = new TextDecoder().decode(bytes);
        const c = this.cart;
        c.code = code; this.touch('code'); this.rev.cart++;
        this.histories.code?.reset();
        this.modal = null;
        this.toast(`Imported Lua code from ${name}`, 'ok');
        return;
      }
      const c = await bytesToCart(bytes);
      this.setCart(c, name);
      this.modal = null;
      this.toast(`Loaded cartridge "${c.title}" from ${name}`, 'ok');
    } catch (e) {
      this.toast(`Cannot load ${name}: ${e.message}`, 'error', 7000);
    }
  }
  async screenshot() {
    if (!this.machine) { this.toast('Run a cart first, then take a screenshot.', 'warn'); return; }
    const snap = this.machine.snapshot();
    const cv = document.createElement('canvas'); cv.width = 128 * 4; cv.height = 128 * 4;
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const id = ctx.createImageData(128, 128);
    for (let i = 0; i < 16384; i++) { const c = PALETTE_RGB[snap[i]]; id.data[i * 4] = c[0]; id.data[i * 4 + 1] = c[1]; id.data[i * 4 + 2] = c[2]; id.data[i * 4 + 3] = 255; }
    const small = document.createElement('canvas'); small.width = 128; small.height = 128; small.getContext('2d').putImageData(id, 0, 0);
    ctx.drawImage(small, 0, 0, 512, 512);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const res = await saveFile(blob, this.safeName() + '-screenshot.png', [{ description: 'PNG image', accept: { 'image/png': ['.png'] } }]);
    if (res) this.toast('Screenshot saved: ' + res.name, 'ok');
  }
  captureLabel() {
    if (!this.machine) { this.toast('Run the cart, then press F7 to use the current frame as its cartridge label.', 'warn'); return; }
    this.cart.label = this.machine.snapshot();
    this.dirty = true;
    this.toast('Cartridge label captured from the screen.', 'ok');
  }
  envNote() { return envNote(); }

  // ---------- undo hub ----------
  undo() { const h = this.histories[this.tab]; if (h && !h.undo()) this.status = 'Nothing to undo.'; }
  redo() { const h = this.histories[this.tab]; if (h && !h.redo()) this.status = 'Nothing to redo.'; }
  register(name, h) { this.histories[name] = h; }

  // ---------- runtime ----------
  registerCanvas(cv) {
    const ctx = cv.getContext('2d');
    const entry = { cv, ctx };
    this.canvases.add(entry);
    this.blit();
    return () => this.canvases.delete(entry);
  }
  blit() {
    if (!this.img) { this.img = new ImageData(W, H); this.u32 = new Uint32Array(this.img.data.buffer); }
    if (this.machine) this.machine.toRGBA(this.u32);
    for (const c of this.canvases) c.ctx.putImageData(this.img, 0, 0);
  }
  clearScreen() {
    if (!this.img) { this.img = new ImageData(W, H); this.u32 = new Uint32Array(this.img.data.buffer); }
    this.u32.fill(0xff1f0e0a);
    for (const c of this.canvases) c.ctx.putImageData(this.img, 0, 0);
  }

  run() {
    this.stop(true);
    this.error = null;
    const ok = this.audio.ensure();
    if (!ok && this.audio.error) this.log('warn', this.audio.error);
    this.audio.setCart(this.cart);
    this.audio.synth.stopAll();
    const key = 'penguin-console:data:' + this.cart.title;
    const store = { load: () => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }, save: (d) => { try { localStorage.setItem(key, JSON.stringify(d)); } catch (e) { /* storage unavailable */ } } };
    const m = new Machine(this.cart, { synth: this.audio.synth, store, onLog: (lv, t) => this.log(lv, t) });
    this.machine = m;
    this.log('info', `▶ running "${this.cart.title}"`);
    const started = m.start();
    if (!started) { this.reportError(m.error); this.running = false; this.blit(); return false; }
    this.running = true; this.paused = false;
    this.acc = 0; this.last = performance.now(); this.fpsT = this.last; this.fpsCount = 0;
    this.status = 'Running. Esc stops, Alt+Enter toggles full-screen play.';
    if (!this.playMode) queueMicrotask(() => this.focusScreen());
    this.raf = requestAnimationFrame((t) => this.loop(t));
    clearTimeout(this.labelTimer);
    if (!this.cart.label) this.labelTimer = setTimeout(() => { if (this.machine === m && this.running && !this.cart.label) this.cart.label = m.snapshot(); }, 2500);
    return true;
  }
  reportError(err) {
    if (!err) return;
    this.error = err;
    this.log('error', (err.line ? `line ${err.line}: ` : '') + err.message, err.line);
    for (const t of err.trace || []) this.log('trace', t, 0);
    this.status = 'Error: ' + err.message;
    this.toast('Runtime error: ' + err.message, 'warn', 3500);
  }
  stop(silent = false) {
    cancelAnimationFrame(this.raf);
    const was = this.running;
    this.running = false; this.paused = false;
    clearTimeout(this.labelTimer);
    if (this.machine) { this.machine.stop(); }
    this.audio.synth.stopAll();
    if (was && !silent) { this.log('info', '■ stopped'); this.status = 'Stopped.'; }
  }
  togglePause() { if (this.running) { this.paused = !this.paused; this.last = performance.now(); const c = this.audio.ctx; this.audio.userSuspended = this.paused; try { if (c) { if (this.paused) c.suspend(); else c.resume(); } } catch (e) { /* ignore */ } } }
  loop(ts) {
    if (!this.running) return;
    this.raf = requestAnimationFrame((t) => this.loop(t));
    if (this.paused) return;
    this.acc += Math.min(ts - this.last, 100); this.last = ts;
    let n = 0;
    const m = this.machine;
    while (this.acc >= FRAME_MS - 0.5 && n < 3) {
      this.acc -= FRAME_MS; n++;
      this.pollInput(m);
      if (!m.runFrame()) {
        this.blit();
        const wasRunning = this.running;
        this.running = false;
        cancelAnimationFrame(this.raf);
        this.audio.synth.stopAll();
        if (m.error) this.reportError(m.error);
        else if (wasRunning) { this.log('info', 'cart called quit()'); this.status = 'Cart finished.'; }
        return;
      }
    }
    if (this.acc > FRAME_MS * 2) this.acc = 0;
    if (n > 0) {
      this.blit(); this.fpsCount += n;
      if (this.recording && this.recFrames && (m.frames & 1) === 0) {
        this.recFrames.push(m.snapshot()); this.recSecs = this.recFrames.length / 30;
        if (this.recFrames.length >= 600) this.finishRecord();
      }
    }
    if (ts - this.fpsT >= 1000) { this.fps = Math.round((this.fpsCount * 1000) / (ts - this.fpsT)); this.fpsCount = 0; this.fpsT = ts; }
  }

  // ---------- input ----------
  keyMask(p) {
    const k = this.keys;
    const map = p === 0
      ? [['ArrowLeft'], ['ArrowRight'], ['ArrowUp'], ['ArrowDown'], ['KeyZ', 'KeyC', 'Space'], ['KeyX', 'KeyV'], ['Enter']]
      : [['KeyA'], ['KeyD'], ['KeyW'], ['KeyS'], ['KeyF'], ['KeyG'], ['KeyH']];
    let m = 0;
    map.forEach((codes, i) => { if (codes.some((c) => k.has(c))) m |= 1 << i; });
    return m;
  }
  padMask(pad) {
    if (!pad) return 0;
    const b = pad.buttons, ax = pad.axes;
    const on = (i) => b[i] && (b[i].pressed || b[i].value > 0.5);
    let m = 0;
    if (on(14) || (ax[0] || 0) < -0.5) m |= 1;
    if (on(15) || (ax[0] || 0) > 0.5) m |= 2;
    if (on(12) || (ax[1] || 0) < -0.5) m |= 4;
    if (on(13) || (ax[1] || 0) > 0.5) m |= 8;
    if (on(0) || on(2)) m |= 16;
    if (on(1) || on(3)) m |= 32;
    if (on(9) || on(8)) m |= 64;
    return m;
  }
  pollInput(m) {
    let pads = [];
    try { pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : []; } catch (e) { pads = []; }
    this.padCount = pads.length;
    const focus = this.playMode || this.gameFocus;
    for (let p = 0; p < 2; p++) {
      let mask = this.vpad[p] | this.padMask(pads[p]);
      if (focus) mask |= this.keyMask(p);
      m.setButtons(p, mask);
    }
    if (this.mouseInfo) m.mouseState = this.mouseInfo;
  }
  isGameKey(code) {
    return ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'Space', 'Enter', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG', 'KeyH'].includes(code);
  }
  setVpad(p, bit, on) { if (on) this.vpad[p] |= 1 << bit; else this.vpad[p] &= ~(1 << bit); }

  // ---------- full-screen play ----------
  async enterPlay() {
    if (!this.running && !this.error) this.run();
    this.playMode = true;
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    } catch (e) {
      this.toast('Browser full-screen was refused (' + (e && e.message ? e.message : 'unsupported') + '); using a full-window view instead.', 'warn');
    }
  }
  async exitPlay() {
    this.playMode = false;
    try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) { /* ignore */ }
  }
  togglePlay() { if (this.playMode) this.exitPlay(); else this.enterPlay(); }

  recording = $state(false);
  recSecs = $state(0);
  recFrames = null;
  toggleRecord() {
    if (this.recording) { this.finishRecord(); return; }
    if (!this.running) { this.toast('Run a cart first, then press F9 to record a GIF (up to 20 s).', 'warn'); return; }
    this.recFrames = []; this.recording = true; this.recSecs = 0;
    this.status = 'Recording GIF… press F9 again to stop and save.';
  }
  async finishRecord() {
    const frames = this.recFrames; this.recording = false; this.recFrames = null;
    if (!frames || frames.length < 2) { this.toast('Recording too short, nothing saved.', 'warn'); return; }
    try {
      const bytes = encodeGif(frames, 128, 128, 3, 2);
      const r = await saveFile(new Blob([bytes], { type: 'image/gif' }), this.safeName() + '.gif', [{ description: 'GIF animation', accept: { 'image/gif': ['.gif'] } }]);
      if (r) this.toast(`Saved ${r.name} (${frames.length} frames, ${(bytes.length / 1024).toFixed(0)} KB)`, 'ok');
    } catch (e) { this.toast('GIF export failed: ' + e.message, 'error'); }
  }
  screenEl = null;
  focusScreen() { try { this.screenEl?.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  refocus() { if (document.activeElement && document.activeElement === this.screenEl) { document.activeElement.blur(); window.dispatchEvent(new Event('pc-refocus')); } }
  goto = $state(null);
  gotoN = 0;
  gotoLine(line) { this.tab = 'code'; this.goto = { line, n: ++this.gotoN }; }

  cloneCart() { return cloneCart(this.cart); }
}

export const app = new App();
export { DEMOS };
