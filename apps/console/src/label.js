// The PNG cart's label: the last frame of the latest run, or, if the cart has not run, a frame from a short silent run.
import {Machine} from "./machine/machine.js";
import {SCREEN_W, SCREEN_H, PALETTE} from "./machine/spec.js";
import {cloneCart} from "./machine/cart.js";
import {runner} from "./runner.svelte.js";

const LABEL_FRAMES = 90;  // a silent run of 1.5 s: past most title screens' fade-in

/**
 * Command (runs the cart silently when it has not run; prints to the console when that fails). A 160x120 RGBA label.
 *
 * @param {object} cart
 * @returns {Uint8ClampedArray} SCREEN_W * SCREEN_H * 4
 */
export function labelShot(cart) {
  if (runner.lastShot) return runner.lastShot;
  const rgba = new Uint8ClampedArray(SCREEN_W * SCREEN_H * 4);
  try {
    const machine = new Machine(cloneCart(cart), {storage: null});
    for (let i = 0; i < LABEL_FRAMES; i++) machine.frame();
    machine.gfx.toRGBA(rgba);
    machine.close();
  } catch (error) {
    if (error.name !== "CartError") throw error;
    runner.print("error", `label: the cart stopped (${error.message}); saved with a plain label`, error.line);
    const [r, g, b] = PALETTE[1].rgb;
    for (let i = 0; i < rgba.length; i += 4) rgba.set([r, g, b, 255], i);
  }
  return rgba;
}
