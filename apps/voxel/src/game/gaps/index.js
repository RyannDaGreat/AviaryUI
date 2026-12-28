/**
 * The item gaps (agents/reports/voxel-item-gaps.md): items Minecraft, Terraria and the genre have that Voxel lacked. One module per group, and this
 * file is the single seam between them and the game: the items and recipes (items.js), the icon painters (icons.js), the sounds (audio.js), and
 * the runtime (game.js: update, HUD readout, world clear; interact.js: right click and the spyglass zoom). Adding a group means adding it here.
 *
 * Groups: handtools (Hoe, Clock, Depth Meter, Spyglass, Magic Mirror, Flint and Steel).
 * movegear (Speed Boots, Jump Boots, Jump Bottle, Water Walking Boots, Ice Skates, Climbing Claws, Umbrella, Rocket Boots).
 * keeps (Barrel, Trash Can, Jukebox and Music Discs, Armor Stand, Mailbox, Scarecrow, Statue, Sundial, Piggy Bank, Backpack).
 * Fishing (String, Fishing Rod, Bait, Fish, Salmon and their cooked kinds; the Boat is boats/).
 * Snowballs live in throwables/ (their own seam, earlier).
 */
import {registerHandTools} from "./handtools/items.js";
import {HANDTOOL_ICON_PAINTERS} from "./handtools/icons.js";
import {registerHandToolSfx} from "./handtools/sounds.js";
import {HandTools} from "./handtools/runtime.js";
import {MOVEGEAR_ICON_PAINTERS} from "./movegear/icons.js";
import {registerMovegearSfx} from "./movegear/sounds.js";
import {MoveGear} from "./movegear/runtime.js";
import {LARDER_ICON_PAINTERS} from "./larder/icons.js";
import {registerLarderSfx} from "./larder/sounds.js";
import {Larder} from "./larder/runtime.js";
import {KEEPS_ICON_PAINTERS} from "./keeps/icons.js";
import {registerKeepsSfx} from "./keeps/sounds.js";
import {Keeps} from "./keeps/runtime.js";
import {FISHING_ICON_PAINTERS} from "./fishing/icons.js";
import {registerFishingSfx} from "./fishing/sounds.js";
import {Fishing} from "./fishing/runtime.js";
import {Work} from "../work/index.js"; // villagers at work: plowland, apiary, dog walkers (work/)

/**
 * Command. Registers every group's items and recipes (called at the end of items.js, so saved item ids never move).
 *
 * @param {object} reg - items.js internals the groups need: {item, R, TIERS, HEAD, STATION}
 */
export function registerGapItems(reg) {
  registerHandTools(reg);
}

/** Icon painters of every group, by icon kind (spread into icons.js PAINTERS). */
export const GAP_ICON_PAINTERS = {...HANDTOOL_ICON_PAINTERS, ...MOVEGEAR_ICON_PAINTERS, ...KEEPS_ICON_PAINTERS, ...FISHING_ICON_PAINTERS};
Object.assign(GAP_ICON_PAINTERS, LARDER_ICON_PAINTERS); // the larder (larder/icons.js)

/**
 * Command. Registers every group's sounds.
 *
 * @param {Function} sfx - audio.js `sfx(name, run, wet)`
 * @param {{tone: Function, noise: Function}} voices
 */
export function registerGapSfx(sfx, voices) {
  registerHandToolSfx(sfx, voices);
  registerMovegearSfx(sfx, voices);
  registerLarderSfx(sfx, voices);
  registerKeepsSfx(sfx, voices);
  registerFishingSfx(sfx, voices);
}

export class Gaps {
  /** @param {object} game */
  constructor(game) { this.larder = new Larder(game); this.handtools = new HandTools(game); this.movegear = new MoveGear(game); this.keeps = new Keeps(game); this.fishing = new Fishing(game); this.work = new Work(game); }

  /**
   * Command. Right click with the aimed block and the item in hand; true when a group handled it.
   *
   * @param {{x: number, y: number, z: number, id: number}|null} target
   * @param {object|null} held - item definition in hand
   */
  use(target, held) { return this.larder.use(target, held) || this.handtools.use(target, held) || this.keeps.use(target, held) || this.fishing.use(held) || this.work.use(target, held); }

  /** Command. One frame of every group. */
  update(dt) { this.handtools.update(dt); this.movegear.update(dt); this.keeps.update(dt); this.fishing.update(dt); this.work.update(dt); }

  /** Command. Forgets what runs in the background (a new world). */
  clear() { this.handtools.clear(); this.movegear.clear(); this.keeps.clear(); this.fishing.clear(); this.work.clear(); }

  /** Query. View-field multiplier of everything that zooms (the spyglass); 1 when nothing does. */
  get zoom() { return this.handtools.zoom; }

  /** Query. The HUD pill for the item in hand ({text, note}), or null. */
  readout() { return this.handtools.readout() ?? this.fishing.readout(); }

  /**
   * Query. The gear the player reads this frame: the worn effects plus what the held item and the status effects add (movegear/rules.js `moveGear`).
   *
   * @param {object} worn - armor/catalog.js `wornEffects`
   * @param {object|null} held - item definition in hand
   */
  gear(worn, held) { return this.movegear.gear(worn, held); }
}
