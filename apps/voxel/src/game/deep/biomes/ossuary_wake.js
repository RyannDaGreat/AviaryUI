/**
 * The bones wake (owner msg 301: "rising skeletons when you take loot"). The first time you take something out of a hoard chest in the Ossuary, the floor round you starts to rattle:
 * WAKE.warn seconds of dust and rattling at the spots, then 3 to 5 skeletons rise out of them (bestiary/underground/ossuary.js `riseSpots`, `spawnRising`). One wave per chest: a chest that
 * has woken once stays quiet, even if you take more.
 *
 * game.js makes one per world (`game.ossuaryWake`), calls `take` on its "crate-take" event (clickSlot and quickMove take an item out of the open crate) and `update` every frame.
 * The woken chests are remembered for the world's session only (they are not saved): leaving and coming back lets a chest wake once more.
 */
import {ID} from "../../blocks.js";
import {worldBiomeAt} from "./index.js";
import {riseSpots, waveSize, spawnRising, cellOf} from "../../bestiary/underground/ossuary.js";
import {isTargetable} from "../../targeting.js";

/** The biome the bones wake in; seconds of warning; strength (0..1) of the view's tremble when the rattle starts; dust colour and size of the puffs at the spots, and seconds between them. */
export const WAKE = {biome: "ossuary", warn: 1.2, tremble: 0.12, dust: [0.62, 0.56, 0.46], puffs: 4, puffEvery: 0.2};
/** Pure function. The key of a chest cell. @example chestKey({x: 3, y: -400, z: 7}) // "3,-400,7" */
export const chestKey = ({x, y, z}) => `${x},${y},${z}`;

export class OssuaryWake {
  /** @param {object} game - the Game (world, mobs, player, particles, sound, say, shakeView) @param {(world, x, y, z) => ({biome: {id: string}}|null)} [biomeAt] - the biome query (a test passes its own) */
  constructor(game, biomeAt = (world, x, y, z) => worldBiomeAt(world.terrain, x, y, z)) {
    this.g = game; this.biomeAt = biomeAt;
    this.woken = new Set(); // chest keys
    this.pending = []; // {t: seconds until the rise, puffT, spots}
  }

  /**
   * Command. An item was taken out of the open crate: if it is a hoard chest of the Ossuary that has not woken yet, the bones start to wake.
   * @param {{x: number, y: number, z: number}} crate - the open crate's cell (game.openCrate)
   */
  take(crate) {
    const g = this.g, key = chestKey(crate);
    if (this.woken.has(key) || ![ID.hoard_chest, ID.bone_chest].includes(g.world.getBlock(crate.x, crate.y, crate.z)) || !isTargetable(g.player)) return; // the bones rise for a player they may hunt: a creative one empties the chest in peace, the chest stays unwoken
    if (this.biomeAt(g.world, crate.x, crate.y, crate.z)?.biome.id !== WAKE.biome) return;
    this.woken.add(key);
    const b = g.player.body;
    this.pending.push({t: WAKE.warn, puffT: 0, spots: riseSpots(cellOf(g.world), [b.x, b.y, b.z], waveSize(Math.random))});
    g.sound("ug_bone_rattle", b.x, b.y, b.z);
    g.shakeView(WAKE.tremble);
    g.say("The bones begin to rattle");
  }

  /** Command. Dust at the spots while the warning runs; the skeletons rise when it is out. */
  update(dt) {
    const g = this.g;
    for (const w of [...this.pending]) {
      w.t -= dt;
      if ((w.puffT -= dt) <= 0) { w.puffT = WAKE.puffEvery; for (const [x, y, z] of w.spots) g.particles.burst([x, y + 0.1, z], WAKE.dust, WAKE.puffs, 1, 0.09, 0.6, 2); }
      if (w.t > 0) continue;
      this.pending.splice(this.pending.indexOf(w), 1);
      for (const [x, y, z] of w.spots) spawnRising(g.mobs, x, y, z);
    }
  }
}
