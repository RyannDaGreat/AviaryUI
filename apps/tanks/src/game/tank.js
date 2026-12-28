/** A tank and its penguin driver: plain data plus a few geometry helpers. */
import {TANK_CY, TANK_R, BARREL_PIVOT, BARREL_LEN} from "./consts.js";

/** Penguin colours (the scarf and tank paint). Names are for the setup dialog. */
export const PLAYER_COLORS = [
  {id: "ice", name: "Ice", value: "#4ec3f0"},
  {id: "ember", name: "Ember", value: "#ff6a3d"},
  {id: "moss", name: "Moss", value: "#7bd05a"},
  {id: "gold", name: "Gold", value: "#ffc83d"},
  {id: "plum", name: "Plum", value: "#b46bff"},
  {id: "rose", name: "Rose", value: "#ff6fa8"},
  {id: "mint", name: "Mint", value: "#3fe0b0"},
  {id: "sand", name: "Sand", value: "#d9b27c"},
];

/** One tank. `x`, `y` are the feet (y is the first ground pixel under it). */
export class Tank {
  /**
   * Command. Makes a tank standing at (x, y).
   *
   * @param {number} index - player index (also its place in game.tanks)
   * @param {{name:string, color:string}} player
   * @param {{x:number, y:number}} spot
   * @param {{hp:number, fuel:number}} cfg
   */
  constructor(index, player, spot, cfg) {
    this.index = index; this.name = player.name; this.color = player.color; this.dummy = false;
    this.x = spot.x; this.y = spot.y; this.vx = 0; this.vy = 0; this.air = false; this.fallFrom = spot.y; this.tilt = 0;
    this.maxHp = cfg.hp; this.hp = cfg.hp; this.alive = true; this.shield = 0; this.reflect = 0;
    this.fuel = cfg.fuel; this.maxFuel = cfg.fuel;
    this.angle = spot.x > 640 ? 120 : 60; this.power = 55; this.sel = 0; this.face = spot.x > 640 ? -1 : 1;
    this.weapons = []; this.ai = null; this.burn = 0; this.recoil = 0; this.hurt = 0; this.stuck = 0;
    this.frozen = 0; this.pied = 0; this.powerCap = 100;  // status effects: turns left (see Game.freeze, glue, pie)
  }

  /** Pure function. Centre of the hit circle. */
  get cy() { return this.y - TANK_CY; }

  /**
   * Query. Muzzle position and unit direction for the current angle.
   *
   * @returns {{x:number, y:number, dx:number, dy:number}} dy is negative when aiming up (screen coordinates)
   */
  muzzle(angle = this.angle) {
    const a = angle * Math.PI / 180, dx = Math.cos(a), dy = -Math.sin(a);
    const px = this.x, py = this.y - BARREL_PIVOT;
    return {x: px + dx * BARREL_LEN, y: py + dy * BARREL_LEN, dx, dy, px, py};
  }

  /** Query. True when the point is inside the hit circle. */
  contains(x, y, extra = 0) { return Math.hypot(x - this.x, y - this.cy) <= TANK_R + extra; }

  /** Query. Selected weapon slot, or undefined when the arsenal is empty. */
  get slot() { return this.weapons[this.sel]; }

  /** Query. True while it still has a weapon with a use left. */
  get armed() { return this.weapons.some((w) => w.left > 0); }
}
