/*
  A simple pinball bot for tests: it plunges, and flips a flipper when a ball is close to it and falling.
  Shared by tests/rules.mjs and tests/tables.mjs.
*/
import {Game} from "../src/game/game.js";
import {mulberry32} from "../src/game/geom.js";

const FPS = 60;
const REACH = 1.35;        // a flipper reacts to balls within this many flipper lengths of its pivot
const HOLD_SECONDS = 0.28; // how long it holds a flip

/**
 * Command. Plays one game with the bot and returns statistics.
 * @param {object} table
 * @param {{seconds?: number, seed?: number, skill?: number, onFrame?: Function}} [options]  skill 0..1: reaction quality (1 = always flips in time)
 * @returns {object} {score, balls, seconds, events: {name: count}, maxStuck, game}
 */
export function playBot(table, {seconds = 600, seed = 1, skill = 0.85, onFrame} = {}) {
  const game = new Game(table, {seed});
  const rng = mulberry32(seed * 7 + 1);
  const events = {};
  const input = {left: false, right: false, plunger: false};
  const holdUntil = {left: 0, right: 0};
  let plungeFor = 0, stuck = 0, maxStuck = 0, drains = 0;
  game.start();
  const world = game.world;
  for (let frame = 0; frame < seconds * FPS; frame++) {
    const t = frame / FPS;
    if (game.phase === "attract") break;
    if (game.phase === "over") break;
    if (game.phase === "launch" && !game.autoLaunch) {
      if (plungeFor === 0) plungeFor = (0.55 + rng() * 0.45) * 0.85;
      input.plunger = world.plunger.pull < plungeFor / 0.85;
    } else { input.plunger = false; plungeFor = 0; }
    for (const side of ["left", "right"]) {
      let want = false;
      for (const f of world.flippers.filter(each => each.side === side)) {
        for (const ball of world.balls) {
          if (ball.held || ball.layer !== 0) continue;
          const dx = ball.x - f.x, dy = ball.y - f.y;
          if (Math.hypot(dx, dy) < f.length * REACH && dy > -f.length * 0.5 && ball.vy > -300 && rng() < skill * 0.5 + 0.3) want = true;
        }
      }
      if (want) holdUntil[side] = t + HOLD_SECONDS;
      input[side] = t < holdUntil[side];
    }
    game.update(1 / FPS, input);
    for (const out of game.takeOutput()) if (out.kind === "sfx" || out.kind === "fx") events[out.kind === "sfx" ? out.name : `fx:${out.type}`] = (events[out.kind === "sfx" ? out.name : `fx:${out.type}`] ?? 0) + 1;
    const live = world.balls.filter(ball => !ball.held && ball.x < 470);
    const slow = live.length > 0 && live.every(ball => Math.hypot(ball.vx, ball.vy) < 25) && !input.left && !input.right;
    stuck = slow ? stuck + 1 / FPS : 0;
    maxStuck = Math.max(maxStuck, stuck);
    onFrame?.(game, t);
  }
  return {score: game.score, ball: game.ballNo, phase: game.phase, seconds: game.clock, events, maxStuck, drains, game};
}
