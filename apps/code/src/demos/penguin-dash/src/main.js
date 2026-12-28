// Entry point: sizes the canvas, runs the fixed-step game loop, and connects input to the game.
import {Game} from "./game.js";
import {Input} from "./input.js";

const VIEW_HEIGHT = 360;      // the game is designed for 360 units of height; everything scales from this
const MIN_VIEW_WIDTH = 560;   // narrow screens zoom out so you can always see this far ahead
const STEP = 1 / 120;         // physics step in seconds; fixed so jumps feel the same at any frame rate
const MAX_FRAME = 0.1;        // a frame longer than this (tab was hidden) is not replayed in full

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const game = new Game();
const view = {width: 0, height: 0, scale: 1, dpr: 1};

/**
 * Command. Matches the canvas backing store to its CSS size times devicePixelRatio, so lines stay crisp.
 */
function resize() {
  const rect = canvas.getBoundingClientRect();
  view.dpr = window.devicePixelRatio || 1;
  view.scale = Math.min(rect.height / VIEW_HEIGHT, rect.width / MIN_VIEW_WIDTH);
  view.width = rect.width / view.scale;
  view.height = rect.height / view.scale;
  canvas.width = Math.round(rect.width * view.dpr);
  canvas.height = Math.round(rect.height * view.dpr);
}

new ResizeObserver(resize).observe(canvas);
resize();

new Input(canvas, game);
// The canvas takes focus on the first click or tap (input.js); focusing it here would be refused in a sandboxed preview.
window.addEventListener("blur", () => game.autoPause());
document.addEventListener("visibilitychange", () => document.hidden && game.autoPause());

let last = performance.now();
let pending = 0;

/**
 * Command. One animation frame: advance the simulation in fixed steps, then draw once.
 */
function frame(now) {
  pending += Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  while (pending >= STEP) {
    game.update(STEP, view);
    pending -= STEP;
  }
  const s = view.scale * view.dpr;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  game.draw(ctx, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
