// Runs one cart: the Lua VM, the framebuffer, input state, sound calls and persistent storage. No DOM: the browser shell
// (ui/Screen.svelte) and the headless runner (tools/run-cart.mjs) both drive it one frame at a time.
import {Gfx} from "./gfx.js";
import {LuaVM, CartError} from "./lua.js";
import {API} from "./api.js";
import {FPS, BUTTONS, PLAYERS, STORE_SLOTS, CHANNELS, SCREEN_W, SCREEN_H} from "./spec.js";

const REPEAT_DELAY = 15;  // frames a held button waits before btnp repeats (a quarter second)
const REPEAT_EVERY = 4;  // frames between btnp repeats after that
const TURN = 2 * Math.PI;  // sin, cos and atan2 work in turns

/**
 * Near-pure function (advances its own state). A small seeded random generator (mulberry32), so seed() makes levels repeatable.
 *
 * @param {number} seed
 * @returns {() => number} next value in [0, 1)
 *
 * @example const next = seededRandom(1); next() // 0.6270739405881613
 */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Machine {
  /**
   * Command. Loads a cart (a copy of its memory, so a running game never changes the editors' cart) and runs its code and init().
   * Throws CartError on a compile or init error.
   *
   * @param {object} cart - see cart.js newCart()
   * @param {{audio?: object, storage?: {get: Function, set: Function}, onTrace?: Function}} [hooks]
   *   audio: an object with playSfx/stopSfx/playSong/stopSong/playNote/stopChannel/stopAll (audio/audio.js), or null for silence;
   *   storage: get(key) -> string|null and set(key, string); onTrace(text) receives trace() output
   */
  constructor(cart, {audio = null, storage = null, onTrace = () => {}} = {}) {
    this.cart = cart;
    this.memory = {gfx: cart.gfx.slice(), map: cart.map.slice(), flags: cart.flags.slice()};
    this.gfx = new Gfx(this.memory);
    this.audio = audio;
    this.storage = storage;
    this.onTrace = onTrace;
    this.frameCount = 0;
    this.random = seededRandom(Date.now());
    this.buttons = Array.from({length: PLAYERS}, () => new Uint8Array(BUTTONS.length));
    this.held = Array.from({length: PLAYERS}, () => new Uint16Array(BUTTONS.length));  // frames each button has been held
    this.keys = new Set(); this.keysHeld = new Map();
    this.mouseState = {x: 0, y: 0, left: false, right: false, wheel: 0};
    this.storeKey = `floe8.store.${cart.meta.title}`;
    this.slots = this.loadSlots();
    this.vm = new LuaVM(this.bindings());
    this.checkBindings();
    this.gfx.cls(0);
    this.vm.run(cart.code);
    this.vm.call("init");
  }

  /** Query. The stored numbers for this cart (64 slots, 0 when never stored). */
  loadSlots() {
    const saved = this.storage?.get(this.storeKey);
    const slots = new Float64Array(STORE_SLOTS);
    if (saved) JSON.parse(saved).forEach((value, i) => { slots[i] = value; });
    return slots;
  }

  /** Query. Throws if the API list (api.js) and the bindings disagree: the help would lie about the machine. */
  checkBindings() {
    const bound = new Set(Object.keys(this.bindings()).filter(name => !name.startsWith("_")));
    const listed = new Set(API.filter(entry => !entry.callback).map(entry => entry.name));
    const missing = [...listed].filter(name => !bound.has(name)), extra = [...bound].filter(name => !listed.has(name));
    if (missing.length || extra.length) throw new Error(`API list and bindings differ. Not bound: ${missing.join(", ") || "none"}. Not listed: ${extra.join(", ") || "none"}.`);
  }

  /** Query. Lua global name -> JS implementation, for every API function (see api.js). */
  bindings() {
    const g = this.gfx;
    const colour = (c, fallback = 7) => (c === undefined ? fallback : c);
    const player = p => Math.max(0, Math.min(PLAYERS - 1, p ?? 0));
    const button = b => { if (!(b >= 0 && b < BUTTONS.length)) throw new Error(`button must be 0-${BUTTONS.length - 1}, got ${b}`); return Math.floor(b); };
    const slot = i => { if (!(i >= 0 && i < STORE_SLOTS)) throw new Error(`slot must be 0-${STORE_SLOTS - 1}, got ${i}`); return Math.floor(i); };
    return {
      cls: c => g.cls(c ?? 0),
      pix: (x, y, c) => g.pix(x, y, colour(c)),
      pget: (x, y) => g.pget(x, y),
      line: (x0, y0, x1, y1, c) => g.line(x0, y0, x1, y1, colour(c)),
      rect: (x, y, w, h, c) => g.rect(x, y, w, h, colour(c)),
      rectf: (x, y, w, h, c) => g.rectf(x, y, w, h, colour(c)),
      circ: (x, y, r, c) => g.circ(x, y, r, colour(c)),
      circf: (x, y, r, c) => g.circf(x, y, r, colour(c)),
      oval: (x, y, rx, ry, c) => g.oval(x, y, rx, ry, colour(c)),
      ovalf: (x, y, rx, ry, c) => g.oval(x, y, rx, ry, colour(c), true),
      tri: (x0, y0, x1, y1, x2, y2, c) => g.tri(x0, y0, x1, y1, x2, y2, colour(c)),
      trif: (x0, y0, x1, y1, x2, y2, c) => g.trif(x0, y0, x1, y1, x2, y2, colour(c)),
      text: (str, x, y, c, scale) => g.text(str ?? "", x ?? 0, y ?? 0, colour(c), scale ?? 1),
      textw: (str, scale) => g.textWidth(str ?? "", scale ?? 1),
      spr: (n, x, y, w, h, fx, fy, scale) => g.spr(n, x, y, w ?? 1, h ?? 1, Boolean(fx), Boolean(fy), Math.max(1, Math.floor(scale ?? 1))),
      sspr: (sx, sy, sw, sh, dx, dy, dw, dh, fx, fy) => g.sspr(sx, sy, sw, sh, dx, dy, dw ?? sw, dh ?? sh, Boolean(fx), Boolean(fy)),
      map: (cx, cy, sx, sy, cw, ch, layer) => g.map(cx ?? 0, cy ?? 0, sx ?? 0, sy ?? 0, cw, ch, layer ?? 0),
      camera: (x, y) => g.camera(x ?? 0, y ?? 0),
      clip: (x, y, w, h) => g.clip(x, y, w, h),
      pal: (a, b) => g.pal(a, b),
      palt: (c, t) => g.palt(c, t ?? true),
      swap: (a, b) => g.swap(a, b),
      dither: (pattern, alt) => g.dither(pattern ?? 0, alt ?? -1),

      mget: (x, y) => g.mget(x, y),
      mset: (x, y, n) => g.mset(x, y, n ?? 0),
      sget: (x, y) => g.sget(x, y),
      sset: (x, y, c) => g.sset(x, y, colour(c)),
      fget: (n, bit) => g.fget(n ?? 0, bit),
      fset: (n, a, b) => g.fset(n ?? 0, a ?? 0, b),

      btn: (b, p) => this.buttons[player(p)][button(b)] === 1,
      btnp: (b, p) => {
        const frames = this.held[player(p)][button(b)];
        return frames === 1 || (frames > REPEAT_DELAY && (frames - REPEAT_DELAY) % REPEAT_EVERY === 0);
      },
      key: name => this.keys.has(String(name).toLowerCase()),
      keyp: name => this.keysHeld.get(String(name).toLowerCase()) === 1,
      mouse: () => [this.mouseState.x, this.mouseState.y, this.mouseState.left, this.mouseState.right, this.mouseState.wheel],

      sfx: (n, channel, offset) => {
        if (n === undefined || n < 0) this.audio?.stopSfx(-1); else this.audio?.playSfx(Math.floor(n), channel ?? -1, offset ?? 0);
      },
      music: (n, order) => { if (n === undefined || n < 0) this.audio?.stopSong(); else this.audio?.playSong(Math.floor(n), order ?? 0); },
      note: (midi, instrument, ticks, channel) => {
        if (midi === undefined) throw new Error("note needs a midi number");
        this.audio?.playNote(channel ?? CHANNELS - 1, midi, instrument ?? 0, ticks ?? 30);
      },
      stop: channel => { if (channel === undefined) this.audio?.stopAll(); else this.audio?.stopChannel(Math.floor(channel)); },

      rnd: n => this.random() * (n ?? 1),
      rndi: (a, b) => { if (a === undefined || b === undefined) throw new Error("rndi needs a and b"); return Math.floor(a + this.random() * (Math.floor(b) - Math.floor(a) + 1)); },
      seed: n => { this.random = seededRandom(n ?? 0); },
      flr: x => Math.floor(x ?? 0),
      ceil: x => Math.ceil(x ?? 0),
      abs: x => Math.abs(x ?? 0),
      sgn: x => Math.sign(x ?? 0),
      min: (...values) => Math.min(...values.filter(v => typeof v === "number")),
      max: (...values) => Math.max(...values.filter(v => typeof v === "number")),
      mid: (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c)),
      lerp: (a, b, t) => a + (b - a) * t,
      sin: t => Math.sin((t ?? 0) * TURN),
      cos: t => Math.cos((t ?? 0) * TURN),
      atan2: (dx, dy) => { const turns = Math.atan2(dy ?? 0, dx ?? 0) / TURN; return turns < 0 ? turns + 1 : turns; },
      sqrt: x => Math.sqrt(x ?? 0),

      time: () => this.frameCount / FPS,
      frame: () => this.frameCount,
      _trace: text => this.onTrace(String(text)),
      trace: () => {},  // replaced by the Lua prelude's trace (varargs, tostring); listed here so the API check sees it
      store: (i, value) => { this.slots[slot(i)] = value ?? 0; this.storage?.set(this.storeKey, JSON.stringify(Array.from(this.slots))); },
      recall: i => this.slots[slot(i)],
    };
  }

  /**
   * Command. Sets the input for the next frame.
   *
   * @param {number} p - player 0 or 1
   * @param {boolean[]} down - 8 booleans, BUTTONS order
   */
  setButtons(p, down) { down.forEach((value, b) => { this.buttons[p][b] = value ? 1 : 0; }); }
  /** Command. Sets the keyboard keys held (lower-case names: "a", "space", "arrowleft", "shift"). */
  setKeys(names) { this.keys = new Set(names); }
  /** Command. Sets the mouse in screen pixels; wheel is the steps since the last frame. */
  setMouse(state) { Object.assign(this.mouseState, state); }

  /** Command. Advances held counters (for btnp and keyp) before a frame. */
  advanceInput() {
    this.buttons.forEach((down, p) => down.forEach((value, b) => { this.held[p][b] = value ? Math.min(this.held[p][b] + 1, 65535) : 0; }));  // 65535: the Uint16 ceiling
    const next = new Map();
    for (const key of this.keys) next.set(key, (this.keysHeld.get(key) ?? 0) + 1);
    this.keysHeld = next;
  }

  /** Command. Runs one 60 Hz frame: update() then draw(). Throws CartError. */
  frame() {
    this.frameCount++;
    this.advanceInput();
    this.vm.call("update");
    this.vm.call("draw");
    this.mouseState.wheel = 0;
  }

  /** Command. Stops the cart's sound and frees the VM. */
  close() { this.audio?.stopAll(); this.vm.close(); }
}

export {CartError, SCREEN_W, SCREEN_H};
