/**
 * The overhead score screen of a lane: a painted board with a row for each player (ten frames, the marks of the balls, the running score) and a picture of the pins
 * that still stand. Painted on a canvas once per change (leisure/alleysite.js), so it costs one texture and no work per frame.
 */
import {scoreGame, frameMark, nextBall, freshRack, FRAMES} from "./bowling.js";
import {SPOTS, HEAD_U, LANE_HALF} from "./alley.js";

/** Pixels of the canvas. */
export const SCREEN_W = 1024, SCREEN_H = 352;
/** Colours. */
export const DEFAULT_INK = {back: "#0c1230", cell: "#1c2552", cellNow: "#34408a", text: "#f4f0e6", dim: "#8a93c8", strike: "#ffd23a", spare: "#5be0a0", gutter: "#8a93c8", pin: "#f4f0e6", pinDown: "#2a3166", rim: "#ffc83a"};
/** Layout (pixels): the name column, the width of a frame cell, the row height, and the top of the first row. */
const NAME_W = 150, CELL_W = 82, ROW_H = 104, TOP = 12;
/** Pixels of the pin picture's block: its centre and the size of a pin dot. */
const PINS_AT = {x: 130, y: 330}, PIN_DOT = 9, PINS_SCALE = 26;

/**
 * Command. Paints the screen.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {{game: object, names: string[], flash: string|null, over: string|null, ink?: object, notice?: string|null}} state - the game (bowling.js newGame), the players' names, the big mark of the last ball ("X", "/", "-" or null), the result text of a finished game,
 *   the colours (lanestyle.js, default DEFAULT_INK) and a notice that covers the scores ("OUT OF ORDER" while the mechanic is at the machine)
 */
export function paintScreen(ctx, state) {
  const {game, names, flash} = state, INK = state.ink ?? DEFAULT_INK;
  ctx.fillStyle = INK.back; ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  ctx.strokeStyle = INK.rim; ctx.lineWidth = 6; ctx.strokeRect(3, 3, SCREEN_W - 6, SCREEN_H - 6);
  ctx.textBaseline = "middle"; ctx.textAlign = "left";
  game.rolls.forEach((rolls, p) => {
    const y = TOP + p * ROW_H, score = scoreGame(rolls), now = !game.over && game.turn === p;
    ctx.fillStyle = now ? INK.cellNow : INK.cell; ctx.fillRect(10, y, SCREEN_W - 20, ROW_H - 8);
    ctx.fillStyle = INK.text; ctx.font = "bold 30px monospace"; ctx.fillText(names[p].slice(0, 6), 22, y + (ROW_H - 8) / 2);
    for (let f = 0; f < FRAMES; f++) {
      const x = NAME_W + f * CELL_W, frame = score.frames[f];
      ctx.strokeStyle = INK.dim; ctx.lineWidth = 2; ctx.strokeRect(x, y + 6, CELL_W - 6, ROW_H - 20);
      if (!frame) continue;
      const marks = frameMark(frame.rolls);
      ctx.font = "bold 26px monospace"; ctx.textAlign = "right";
      [...marks].forEach((ch, k) => { ctx.fillStyle = ch === "X" ? INK.strike : ch === "/" ? INK.spare : ch === "-" ? INK.gutter : INK.text; ctx.fillText(ch, x + CELL_W - 12 - (marks.length - 1 - k) * 22, y + 26); });
      ctx.font = "bold 32px monospace"; ctx.textAlign = "center"; ctx.fillStyle = INK.text;
      if (frame.score !== null) ctx.fillText(String(frame.score), x + (CELL_W - 6) / 2, y + 64);
      ctx.textAlign = "left";
    }
  });
  paintPins(ctx, game.standing ?? freshRack(), INK);
  if (flash) { ctx.font = "bold 120px monospace"; ctx.textAlign = "center"; ctx.fillStyle = flash === "X" ? INK.strike : flash === "/" ? INK.spare : INK.gutter; ctx.fillText(flash, SCREEN_W - 170, 280); }
  if (state.over) { ctx.font = "bold 30px monospace"; ctx.textAlign = "left"; ctx.fillStyle = INK.strike; ctx.fillText(state.over, 330, 300); }
  else { const b = nextBall(game.rolls[game.turn]); ctx.font = "bold 28px monospace"; ctx.textAlign = "left"; ctx.fillStyle = INK.dim; ctx.fillText(`${b.frame}`, 330, 300); }
  if (state.notice) { // a notice over everything: the machine is being mended
    ctx.fillStyle = INK.back; ctx.globalAlpha = 0.92; ctx.fillRect(10, 10, SCREEN_W - 20, SCREEN_H - 20); ctx.globalAlpha = 1;
    ctx.fillStyle = INK.strike; ctx.font = "bold 96px monospace"; ctx.textAlign = "center"; ctx.fillText(state.notice, SCREEN_W / 2, SCREEN_H / 2 - 20);
    ctx.fillStyle = INK.dim; ctx.font = "bold 34px monospace"; ctx.fillText("THE MECHANIC IS ON THE WAY", SCREEN_W / 2, SCREEN_H / 2 + 70);
  }
}

/** Command. Paints the ten pins as dots in their triangle (head pin at the bottom), white while they stand and dark once down. */
function paintPins(ctx, standing, INK) {
  SPOTS.forEach(([u, v], i) => {
    const x = PINS_AT.x + (v / LANE_HALF) * PINS_SCALE, y = PINS_AT.y - 30 - (u - HEAD_U) * PINS_SCALE * 1.2; // the head pin at the bottom
    ctx.fillStyle = standing[i] ? INK.pin : INK.pinDown;
    ctx.beginPath(); ctx.arc(x, y, PIN_DOT, 0, Math.PI * 2); ctx.fill();
  });
}
