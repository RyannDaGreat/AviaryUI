/**
 * Camera: follows the player with a little look-ahead and smoothing, adds screen shake, and builds the `view` object the renderer takes.
 * DOM-free (the zoom comes from the caller).
 */
import {TILE} from "../consts.js";
import {BackgroundState} from "./background.js";
import {biomeAt} from "../world/biomes.js";

const FOLLOW_RATE = 9;  // per second: how fast the camera closes the gap to its target
const LOOK_AHEAD = 28;  // px the camera leads in the facing direction
const LOOK_AHEAD_RATE = 3;  // per second: how fast the look-ahead swings when the player turns
const SHAKE_PX = 1.6;  // px of shake per unit of game.shake.amount
const BACKGROUND_RATE = 1.2;  // per second: how fast the background blends when the biome changes
const BIOME_CHECK_SECONDS = 0.25;
const BOSS_PULL = 0.5;  // during a boss fight the camera sits this fraction of the way from the player to the boss, so both stay on screen
const HORIZON_SAMPLE_TILES = 40;  // average the surface height over this many columns around the camera for the horizon line

export class Camera {
  constructor() {
    this.x = 0; this.y = 0;  // world px at the screen centre
    this.look = 0;
    this.bg = new BackgroundState();
    this.biome = "meadow";
    this.biomeTimer = 0;
    this.horizon = 0;
    this.placed = false;
  }

  /** Command. Jump to the player with no smoothing (after loading or teleporting). */
  snap(game) {
    const p = game.player;
    this.x = p.x + p.w / 2; this.y = p.y + p.h / 2; this.placed = true;
  }

  /** Command. Move toward the player by dt seconds; update the biome blend. */
  update(game, dt) {
    if (!this.placed) this.snap(game);
    const p = game.player, k = 1 - Math.exp(-FOLLOW_RATE * dt);
    this.look += (p.facing * LOOK_AHEAD - this.look) * (1 - Math.exp(-LOOK_AHEAD_RATE * dt));
    const focus = bossFocus(game, p);
    this.x += (p.x + p.w / 2 + this.look + focus.x - this.x) * k;
    this.y += (p.y + p.h / 2 + focus.y - this.y) * k;
    this.biomeTimer -= dt;
    if (this.biomeTimer <= 0) {
      this.biomeTimer = BIOME_CHECK_SECONDS;
      this.biome = biomeAt(game.world, Math.floor((p.x + p.w / 2) / TILE), Math.floor((p.y + p.h / 2) / TILE));
      this.horizon = surfaceNear(game.world, Math.floor(this.x / TILE)) * TILE;
    }
    this.bg.approach(this.biome, 1 - Math.exp(-BACKGROUND_RATE * dt));
  }

  /**
   * Query. Build the renderer's view for this frame.
   *
   * @param {import("../core/game.js").Game} game
   * @param {number} zoom screen px per world px
   * @param {number} time seconds, for animation
   * @param {{ambient?: number, shake?: boolean}} [o]
   */
  view(game, zoom, time, o = {}) {
    const sh = o.shake === false ? 0 : game.shake.amount * SHAKE_PX;
    return {
      camX: this.x + (Math.random() - 0.5) * 2 * sh, camY: this.y + (Math.random() - 0.5) * 2 * sh, zoom, hour: game.time.hour, time, horizon: this.horizon,
      bg: this.bg, lights: game.lights, ambient: o.ambient ?? 0, storm: game.events.stormLevel?.() ?? 0, skyTint: game.events.skyTint?.() ?? null,
    };
  }
}

/**
 * Query. How far (px) the camera moves from the player toward the boss in the running fight; {x: 0, y: 0} with no fight.
 *
 * @returns {{x: number, y: number}}
 */
function bossFocus(game, p) {
  const boss = game.bosses.fight?.main;
  if (!game.bosses.active || !boss || boss.dead) return {x: 0, y: 0};
  return {x: (boss.x + boss.w / 2 - (p.x + p.w / 2)) * BOSS_PULL, y: (boss.y + boss.h / 2 - (p.y + p.h / 2)) * BOSS_PULL};
}

/** Query. Average surface tile row of the columns around x (the horizon the sky fades to underground at). Uses `world.meta.surface` (one row per column). */
export function surfaceNear(world, x) {
  const surface = world.meta.surface;
  let sum = 0, n = 0;
  for (let i = -HORIZON_SAMPLE_TILES; i <= HORIZON_SAMPLE_TILES; i += 4) {
    const v = surface[Math.min(world.width - 1, Math.max(0, x + i))];
    sum += v; n++;
  }
  return sum / n;
}
