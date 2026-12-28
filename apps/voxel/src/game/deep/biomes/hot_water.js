/**
 * The hot water of the Sinter Terraces (sinter_terraces.js). The colour of the sinter on the bed is the temperature of the water over it, and the game reads that block under the player's feet:
 *  - teal, green and white (travertine) beds are warm: standing in the water heals a little, a second at a time;
 *  - yellow, orange and rust beds are hot: the water scalds, once a second, more the redder it is. Heat gear cuts it (armor/wear.js HEAT_CAUSES).
 * Nothing is saved, and nothing runs while the player is out of the water (one flag read a frame).
 */
import {ID, blocks} from "../../blocks.js";
import {PLAYER} from "../../player.js";

/** Health points a second that the water heals, by the key of the bed block. */
export const HEALS = {sinter_teal: 0.6, sinter_green: 1, travertine: 0.5};
/** Health points one scald takes, by the key of the bed block, and the seconds between two scalds. */
export const SCALDS = {sinter_yellow: 1, sinter_orange: 2, sinter_rust: 4};
export const SCALD_EVERY = 1;
/** The cause tag of a scald (armor/wear.js HEAT_CAUSES cuts it with heat gear). */
export const SCALD_TAG = "hot_spring";
/** How far under the feet the bed is looked for (blocks), and the seconds between two looks. */
const BED_REACH = 12, LOOK_EVERY = 0.25;
/** What the player is told the first time, and the seconds out of the water before it is told again. */
const WARM_TOLD = "The warm water eases your aches.", HOT_TOLD = "The water is scalding. Get out. The redder the crust, the hotter the water.", FORGET_AFTER = 30;

/**
 * Pure function. What water over a bed block does: heal (points a second), scald (points a hit), or nothing.
 *
 * @param {string} key - the key of the bed block
 * @returns {{heal: number, scald: number}}
 * @example waterEffect("sinter_green") // {heal: 1, scald: 0}
 * @example waterEffect("sinter_orange") // {heal: 0, scald: 2}
 * @example waterEffect("sand") // {heal: 0, scald: 0}
 */
export const waterEffect = key => ({heal: HEALS[key] ?? 0, scald: SCALDS[key] ?? 0});

/**
 * Query (reads blocks). The key of the first block under a cell that is not water, looking down at most BED_REACH blocks, or null.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock @param {number} x @param {number} y @param {number} z - the feet cell
 * @returns {string|null}
 * @example bedKeyUnder((x, y) => y <= -2 ? ID.sand : ID.water_8, 0, 0, 0) // "sand" (two cells of water, then the bed)
 * @example bedKeyUnder(() => ID.water_8, 0, 0, 0) // null (water all the way down)
 */
export function bedKeyUnder(getBlock, x, y, z) {
  for (let dy = 0; dy <= BED_REACH; dy++) {
    const b = blocks[getBlock(x, y - dy, z)];
    if (b && !b.liquid) return b.key;
  }
  return null;
}

/** Command (keeps state). The hot water at run time, one per game (game.hotWater). */
export class HotWater {
  /** @param {object} game */
  constructor(game) { this.g = game; this.reset(); }

  /** Command. Forgets everything about the last world. */
  reset() { this.effect = waterEffect(null); this.look = 0; this.scaldT = 0; this.away = 0; this.told = {warm: false, hot: false}; }

  /** Command. One game step: look at the bed under the player a few times a second, heal or scald. @param {number} dt - seconds */
  update(dt) {
    const g = this.g, p = g.player;
    if (!p || g.loading || p.dead || p.mode !== "survival" || !p.inWater) { this.effect = waterEffect(null); this.away += dt; if (this.away > FORGET_AFTER) this.told = {warm: false, hot: false}; return; }
    this.away = 0;
    if ((this.look -= dt) <= 0) {
      this.look = LOOK_EVERY;
      const b = p.body;
      this.effect = waterEffect(bedKeyUnder((x, y, z) => g.world.getBlock(x, y, z), Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)));
    }
    const {heal, scald} = this.effect;
    if (heal > 0) {
      p.health = Math.min(PLAYER.maxHealth, p.health + heal * dt);
      if (!this.told.warm) { this.told.warm = true; g.say(WARM_TOLD); }
    }
    if (scald > 0) {
      if (!this.told.hot) { this.told.hot = true; g.say(HOT_TOLD); }
      if ((this.scaldT -= dt) <= 0) {
        this.scaldT = SCALD_EVERY;
        const b = p.body;
        g.sound("ug_scald_hiss", b.x, b.y, b.z);
        g.hurtPlayer(scald, b.x, b.z, 0, SCALD_TAG);
      }
    } else this.scaldT = 0;
  }
}
