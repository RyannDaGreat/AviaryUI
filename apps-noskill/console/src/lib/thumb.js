// Headless "attract mode" runs used for demo thumbnails and cartridge labels.
import { Machine } from './machine.js';

export function renderThumb(cart, frames = 150) {
  const m = new Machine(cart, { onLog: () => {}, timeLimit: 800 });
  try {
    if (!m.start()) return fallbackThumb(cart);
    let best = null;
    for (let f = 0; f < frames; f++) {
      let mask = 0;
      if (f >= 25 && f < 28) mask = 16 | 64; // tap A + START to leave title screens
      else if (f >= 40) mask = 16 | ((Math.floor(f / 35) % 2) ? 2 : 1); // hold A and sway
      m.setButtons(0, mask);
      if (!m.runFrame()) { break; }
      best = f > 20 ? m.snapshot() : best;
    }
    m.stop();
    return best || fallbackThumb(cart);
  } catch (e) {
    return fallbackThumb(cart);
  }
}

export function fallbackThumb(cart) {
  // show the sprite sheet top-left as the label
  const o = new Uint8Array(128 * 128);
  o.set(cart.gfx);
  return o;
}

// Gives a cart a label if it has none (does not mark the cart as edited)
export function ensureLabel(cart) {
  if (!cart.label) cart.label = renderThumb(cart, 120);
  return cart.label;
}
