/*
  The dot-matrix display: a 128 x 32 grid of round dots. Text and shapes are drawn to a small hidden canvas in a pixel font
  (Silkscreen, bundled), then every pixel becomes a dot whose brightness follows the pixel. Screens: attract (title, best
  score, press start), play (score, ball, mode, multiplier), and messages that take over the display for a moment.
*/
import {rgba} from "./art.js";
import {TAU, clamp} from "./geom.js";

export const DMD_COLS = 128, DMD_ROWS = 32;
const FONT = 'Silkscreen, "Press Start 2P", monospace';
const SMALL = 8, BIG = 16;                  // font sizes in dots: one and two times the pixel font's own size
const ATTRACT_SCREEN_SECONDS = 3.2;
const DOT_RADIUS = 0.4;                      // share of a cell
const OFF_ALPHA = 0.08;                      // an unlit dot is still visible, like the glass of a real display
const FLASH_HZ = 5;
const FLASH_SECONDS = 0.7;                   // a new message blinks this long, then holds
const SLIDE_SECONDS = 0.16;

/**
 * Pure function. A score with thousands separators.
 * @example formatScore(1234567) // "1,234,567"
 * @example formatScore(0) // "0"
 */
export const formatScore = score => Math.round(score).toLocaleString("en-US");

export class Dmd {
  /**
   * Command. Wraps a visible canvas (any size; it is scaled to the grid).
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.buf = document.createElement("canvas");
    this.buf.width = DMD_COLS; this.buf.height = DMD_ROWS;
    this.b = this.buf.getContext("2d", {willReadFrequently: true});
    this.b.imageSmoothingEnabled = false;
  }

  /** Command. Draws text into the dot buffer. align: left | center | right (about x). */
  text(str, x, y, size = SMALL, align = "left") {
    const b = this.b;
    b.font = `${size}px ${FONT}`;
    b.textBaseline = "top"; b.textAlign = align;
    b.fillStyle = "#fff";
    b.fillText(str, Math.round(x), Math.round(y));
  }

  /** Query. Width in dots of text at a size. */
  width(str, size = SMALL) {
    this.b.font = `${size}px ${FONT}`;
    return this.b.measureText(str).width;
  }

  /** Command. Text at the biggest size that fits the display. */
  fit(str, y, align = "center", sizes = [BIG, SMALL]) {
    const size = sizes.find(candidate => this.width(str, candidate) <= DMD_COLS - 4) ?? sizes.at(-1);
    const x = align === "center" ? DMD_COLS / 2 : align === "right" ? DMD_COLS - 2 : 2;
    this.text(str, x, size === BIG ? y : y + 4, size, align);
    return size;
  }

  /**
   * Command. Draws the display for the current game state.
   * @param {object} game  the Game
   * @param {number} time  seconds (wall clock, for blinking)
   * @param {{title: string, tagline?: string, scores: {name: string, score: number}[], color: string, prompt?: string}} info
   */
  draw(game, time, info) {
    const b = this.b;
    b.clearRect(0, 0, DMD_COLS, DMD_ROWS);
    const message = game.messages.at(-1);
    if (game.phase === "attract") this.attract(time, info);
    else if (message) this.message(message, time);
    else this.play(game, time);
    this.paintDots(info.color);
  }

  /** Command. The attract loop. */
  attract(time, info) {
    const screens = [
      () => { this.fit(info.title.toUpperCase(), 8); },
      () => { this.text("HIGH SCORE", DMD_COLS / 2, 4, SMALL, "center"); this.fit(info.scores[0] ? formatScore(info.scores[0].score) : "NONE YET", 14); },
      () => { if (Math.floor(time * 2) % 2 === 0) this.fit(info.prompt ?? "PRESS ENTER", 6, "center", [SMALL]); this.text("TO START", DMD_COLS / 2, 18, SMALL, "center"); },
      () => { const line = (info.tagline || info.title).toUpperCase(); const w = this.width(line); const x = DMD_COLS - ((time * 40) % (w + DMD_COLS)); this.text(line, x, 12, SMALL, "left"); },
    ];
    const index = Math.floor(time / ATTRACT_SCREEN_SECONDS) % screens.length;
    screens[index]();
  }

  /** Command. The normal play screen. */
  play(game, time) {
    const size = this.fit(formatScore(game.score), 1, "right", [BIG, SMALL]);
    this.text(`BALL ${game.ballNo}`, 2, 21, SMALL, "left");
    const mode = [...game.modes.values()].at(-1);
    const middle = game.phase === "launch" ? "PLUNGE" : game.tilted ? "TILT" : mode ? `${mode.title.slice(0, 9)}${mode.left < Infinity ? ` ${Math.ceil(mode.left)}` : ""}` : game.multiball ? "MULTIBALL" : "";
    if (middle) this.text(middle, DMD_COLS / 2 + 6, 21, SMALL, "center");
    const right = game.mult > 1 ? `X${game.mult}` : game.ballSaveLeft > 0 ? "SAVE" : "";
    if (right && (right.startsWith("X") || Math.floor(time * 3) % 2 === 0)) this.text(right, DMD_COLS - 2, 21, SMALL, "right");
    return size;
  }

  /** Command. A message over the whole display, with a short slide-in and blink. */
  message(message, time) {
    const age = message.total - message.left;
    if (age < FLASH_SECONDS && Math.floor(age * FLASH_HZ * 2) % 2 === 1 && message.style !== "big") return;
    const slide = clamp(1 - age / SLIDE_SECONDS, 0, 1) * DMD_COLS;
    this.b.save();
    this.b.translate(Math.round(slide), message.style === "big" && Math.floor(age * 30) % 2 ? 1 : 0);
    const textY = message.sub ? 3 : 8;
    const size = this.fit(message.text, textY);
    if (message.sub) this.text(message.sub, DMD_COLS / 2, size === BIG ? 21 : 18, SMALL, "center");
    this.b.restore();
  }

  /** Command. Turns the buffer into dots on the visible canvas. */
  paintDots(color) {
    const canvas = this.canvas;
    const ctx = canvas.getContext("2d");
    const {width, height} = canvas;
    const cell = Math.min(width / DMD_COLS, height / DMD_ROWS);
    const ox = (width - cell * DMD_COLS) / 2, oy = (height - cell * DMD_ROWS) / 2;
    const data = this.b.getImageData(0, 0, DMD_COLS, DMD_ROWS).data;
    ctx.fillStyle = "#070504"; ctx.fillRect(0, 0, width, height);
    for (let y = 0; y < DMD_ROWS; y++) {
      for (let x = 0; x < DMD_COLS; x++) {
        const level = data[(y * DMD_COLS + x) * 4 + 3] / 255;
        ctx.fillStyle = rgba(color, OFF_ALPHA + level * (1 - OFF_ALPHA));
        ctx.beginPath(); ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, cell * DOT_RADIUS, 0, TAU); ctx.fill();
      }
    }
  }
}
