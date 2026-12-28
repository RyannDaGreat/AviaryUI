/**
 * The geodes of the Geode Field (geode_field.js) as the player meets them: tap one, listen, crack the good ones.
 *
 *  - Tap (right-click a Geode with anything): a dull one gives a short knock, a bright one a clear ring, a rich one a deep ring that goes on. The knock tells you the grade before you spend the pick.
 *  - Crack (break it with a pick): the lump splits with a snap, gives its loot (CRACK, rolled per grade) and leaves an Open Geode of its own kind. Without a pick it only crumbles and gives nothing.
 *  - Hum: a rich geode hums softly when you are within HUM_REACH blocks of it, so a quiet player can find one by ear.
 * The grade is the block (field_blocks.js), so nothing is stored. game.js makes one per world (`game.cracks`); interact.js calls `tap` on a right click and `onBreak` from `breakAt`.
 */
import {ID} from "../../blocks.js";
import {hexRgb} from "../../color.js";
import {pickDrop} from "./brushing.js";
import {worldBiomeAt} from "./index.js";
import {GRADES, lumpKey} from "./field_blocks.js";

/** The biome record's id. */
const BIOME_ID = "geode_field";
/** The six crystal shards, as table rows with the same weight each: [item key, least, most, weight]. */
const shards = (least, most, weight) => ["amber", "teal", "rose", "violet", "azure", "jade"].map(h => [`shard_${h}`, least, most, weight]);
/**
 * What a crack gives, by grade: `rolls` is [least, most] rolls on `rows` (rows are [item key, least, most, weight], as loot.js).
 * A dull geode is mostly rock; a bright one pays for the pick; a rich one is a find.
 */
export const CRACK = {
  dull: {rolls: [1, 2], rows: [["agate_chip", 2, 4, 8], ["gnome_coin", 1, 2, 2], ...shards(1, 1, 0.3)]},
  bright: {rolls: [2, 3], rows: [...shards(1, 3, 1.4), ["agate_chip", 2, 4, 4], ["gnome_coin", 2, 5, 3], ["glow_dust", 2, 4, 2], ["moon_glass", 1, 2, 1]]},
  rich: {rolls: [4, 5], rows: [...shards(2, 4, 1.3), ["sunstone", 1, 2, 2], ["frostgem", 1, 2, 2], ["moon_glass", 1, 3, 1.2], ["star_marble", 1, 3, 1.2], ["gnome_coin", 4, 9, 3], ["lumen_pearl", 1, 1, 0.6]]},
};
/** The sound a tap gives, by grade, and its colour for the little puff of dust and the crack. */
const TAP_SOUND = {dull: "ug_geode_knock", bright: "ug_geode_ring", rich: "ug_geode_deep"};
const GRADE_RGB = Object.fromEntries(GRADES.map(([grade, , colour]) => [grade, hexRgb(colour)]));
/** What the world says the first time you tap or crack each grade (plain words). */
const TAP_SAY = {dull: "A dull knock. Solid rock inside.", bright: "It rings. There is a hollow in it.", rich: "A deep ring that goes on. Something big is hollow in there."};
const CRACK_SAY = {dull: "Plain rock inside. A little agate.", bright: "Crystal inside.", rich: "Full of crystal and bright things."};
const NO_PICK_SAY = "It only crumbles. A pick cracks a geode.";
/** Particles of a crack (count, speed, size, life, gravity) and of a tap. */
const CRACK_PUFF = [18, 3.2, 0.12, 0.9, -1], TAP_PUFF = [4, 1, 0.06, 0.5, -1];
/** The hum: how far (blocks) round the player a rich geode is heard, seconds between two looks for one, and seconds before the same geode hums again. */
const HUM_REACH = 8, LOOK_EVERY = 0.6, HUM_AGAIN = 5;

/**
 * Pure function. The loot of one crack: stacks {key, n} from a grade's table and a stream of random rolls.
 *
 * @param {string} grade - "dull", "bright" or "rich" @param {() => number} rand - rolls in [0, 1)
 * @returns {{key: string, n: number}[]}
 * @example crackLoot("dull", () => 0).length // 1
 * @example crackLoot("rich", () => 0.99).length // 5
 * @example crackLoot("dull", () => 0)[0].key // "agate_chip"
 */
export function crackLoot(grade, rand) {
  const {rolls, rows} = CRACK[grade], count = rolls[0] + Math.floor(rand() * (rolls[1] - rolls[0] + 1));
  return Array.from({length: count}, () => pickDrop(rows, rand(), rand()));
}

/**
 * Pure function. The grade a block is a lump of, or null.
 *
 * @param {object} def - blocks.js entry @example lumpGradeOf({geode: "rich"}) // "rich" @example lumpGradeOf({}) // null
 */
export const lumpGradeOf = def => def.geode ?? null;

/** Pure function. The block ids of the rich lumps. @example richIds().length // 1 */
export const richIds = () => [ID[lumpKey(GRADES.findIndex(g => g[0] === "rich"))]];

/** Command (keeps state). The taps, cracks and hums of a world. */
export class GeodeCrack {
  /** @param {object} game - the Game (world, player, particles, sound, say, drop) */
  constructor(game) { this.g = game; this.clear(); }

  /** Command. Forgets what was said and which geodes hummed (a world stops or a new one starts). */
  clear() { this.said = new Set(); this.lookT = 0; this.hummed = new Map(); }

  /** Command. Says a line the first time a key comes up. */
  sayOnce(key, line) { if (!this.said.has(key)) { this.said.add(key); this.g.say(line); } }

  /**
   * Command. A right click on a block. A Geode answers with the sound of its grade. True when the click was used.
   *
   * @param {object} def - the block's definition @param {number} x @param {number} y @param {number} z - its cell
   */
  tap(def, x, y, z) {
    const grade = lumpGradeOf(def);
    if (!grade) return false;
    const g = this.g, at = [x + 0.5, y + 0.5, z + 0.5];
    g.sound(TAP_SOUND[grade], ...at);
    g.particles.burst(at, GRADE_RGB[grade], ...TAP_PUFF);
    this.sayOnce(`tap_${grade}`, TAP_SAY[grade]);
    return true;
  }

  /**
   * Command. A Geode was broken (interact.js `breakAt`). With a pick it cracks: the snap, a puff, the loot in survival. Without, it crumbles.
   *
   * @param {object} def @param {number} x @param {number} y @param {number} z @param {boolean} harvest - whether the tool was strong enough to lift the block
   */
  onBreak(def, x, y, z, harvest) {
    const grade = lumpGradeOf(def);
    if (!grade) return;
    const g = this.g;
    if (!harvest) { this.sayOnce("crumble", NO_PICK_SAY); return; }
    const at = [x + 0.5, y + 0.5, z + 0.5];
    g.sound("ug_geode_crack", ...at);
    if (grade === "rich") g.sound("ug_geode_find", ...at);
    g.particles.burst(at, GRADE_RGB[grade], ...CRACK_PUFF);
    this.sayOnce(`crack_${grade}`, CRACK_SAY[grade]);
    if (g.player.mode !== "survival") return;
    for (const {key, n} of crackLoot(grade, Math.random)) g.drop(key, n, at[0], y + 0.4, at[2]);
  }

  /** Command. One frame: inside a Geode Field, every LOOK_EVERY seconds look for rich geodes near the player and let them hum. */
  update(dt) {
    if ((this.lookT -= dt) > 0) return;
    this.lookT = LOOK_EVERY;
    const g = this.g, b = g.player.body;
    if (worldBiomeAt(g.world.terrain, b.x, b.y, b.z)?.biome.id !== BIOME_ID) return;
    const [rich] = richIds(), now = g.playTime, px = Math.floor(b.x), py = Math.floor(b.y), pz = Math.floor(b.z);
    for (let dy = -HUM_REACH; dy <= HUM_REACH; dy++) for (let dz = -HUM_REACH; dz <= HUM_REACH; dz++) for (let dx = -HUM_REACH; dx <= HUM_REACH; dx++) {
      if (g.world.getBlock(px + dx, py + dy, pz + dz) !== rich) continue;
      const key = `${px + dx},${py + dy},${pz + dz}`;
      if ((this.hummed.get(key) ?? 0) > now) continue;
      this.hummed.set(key, now + HUM_AGAIN);
      g.sound("ug_geode_hum", px + dx + 0.5, py + dy + 0.5, pz + dz + 0.5);
    }
    for (const [key, until] of this.hummed) if (until < now) this.hummed.delete(key);
  }
}
