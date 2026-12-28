// Keyboard + gamepad input for the game. Produces a plain state object each poll.
const KEYMAP = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyZ', 'KeyK', 'KeyC'],
  run: ['KeyX', 'ShiftLeft', 'ShiftRight', 'KeyJ'],
};

export const gamepadSupported = () => typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';

export class Input {
  constructor() {
    this.keys = new Set();
    this.state = { left: false, right: false, up: false, down: false, jump: false, run: false, pause: false, restart: false };
    this._pausePrev = false; this._restartPrev = false;
    this.pausePressed = false; this.restartPressed = false;
    this.padName = '';
    this.touch = { left: false, right: false, up: false, down: false, jump: false, run: false };
    this._jumpQ = false; this._pauseQ = false; this._restartQ = false;
    this._kd = (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (!e.repeat) {
        if (KEYMAP.jump.includes(e.code)) this._jumpQ = true;
        if (e.code === 'Escape' || e.code === 'KeyP') this._pauseQ = true;
        if (e.code === 'KeyR') this._restartQ = true;
      }
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    };
    this._ku = (e) => { this.keys.delete(e.code); };
    this._blur = () => { this.keys.clear(); };
  }
  attach() {
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    window.addEventListener('blur', this._blur);
  }
  detach() {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    window.removeEventListener('blur', this._blur);
    this.keys.clear();
  }
  held(name) { return KEYMAP[name].some((c) => this.keys.has(c)); }
  poll() {
    const s = this.state;
    let l = this.held('left'), r = this.held('right'), u = this.held('up'), d = this.held('down');
    let j = this.held('jump'), run = this.held('run');
    let pause = this.keys.has('Escape') || this.keys.has('KeyP');
    let restart = this.keys.has('KeyR');
    // gamepad
    this.padName = '';
    if (gamepadSupported()) {
      let pads = [];
      try { pads = navigator.getGamepads() || []; } catch (e) { pads = []; }
      for (const g of pads) {
        if (!g || !g.connected) continue;
        this.padName = g.id.slice(0, 40);
        const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
        const b = (i) => !!(g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.5));
        if (ax < -0.35 || b(14)) l = true;
        if (ax > 0.35 || b(15)) r = true;
        if (ay < -0.5 || b(12)) u = true;
        if (ay > 0.5 || b(13)) d = true;
        if (b(0) || b(3) || b(4)) j = true;
        if (b(2) || b(1) || b(5) || b(7)) run = true;
        if (b(9)) pause = true;
        if (b(8)) restart = true;
        break;
      }
    }
    const t = this.touch;
    s.left = l || t.left; s.right = r || t.right; s.up = u || t.up; s.down = d || t.down;
    s.jump = j || t.jump; s.run = run || t.run;
    if (this._jumpQ && !s.jump) { s.jump = true; }
    this._jumpQ = false;
    this.pausePressed = (pause && !this._pausePrev) || this._pauseQ; this._pausePrev = pause; this._pauseQ = false;
    this.restartPressed = (restart && !this._restartPrev) || this._restartQ; this._restartPrev = restart; this._restartQ = false;
    return s;
  }
}
