/**
 * The Hollow King, keeper of the Buried Halls (deep/biomes/halls.js): a crowned suit of iron that sits the throne of the lost city. It uses the dungeon
 * bosses' fight table (delve.js: slam, charge, summon, volley, nova, rain, a sealed arena) and adds one rule of its own: the WARD. Four braziers burn
 * round the dais, and while any of them is lit the King shrugs off almost every blow. Put the fires out (break them, or douse them) and he takes full damage.
 *
 * The check runs twice a second from his own AI: a count of campfire blocks within WARD_REACH of his post. The blow itself is cut in `hurt`.
 */
import {blk, limb, say, puff} from "./kit.js";
import {ID} from "../blocks.js";
import {creature, walker} from "./delve.js";

/** How far (blocks) from his post a lit brazier still holds the ward: sideways, and up and down (the dais braziers are 9 blocks off at most). */
const WARD_REACH = {side: 12, up: 6, down: 2};
/** Seconds between two looks at the braziers. */
const WARD_EVERY = 0.5;
/** The share of a blow that gets through while the ward holds. */
const WARD_LEAK = 0.08;
/** Spark colour of a blow turned aside by the ward, and how many sparks. */
const WARD_SPARK = [1, 0.75, 0.3], WARD_SPARKS = 6;

/**
 * Query (reads the world). How many campfire blocks stand round a post: the lit braziers of the ward.
 *
 * @param {{getBlock: (x: number, y: number, z: number) => number}} world @param {number} x @param {number} y @param {number} z - the post (block coordinates)
 * @returns {number}
 */
export function wardFires(world, x, y, z) {
  let n = 0;
  for (let dy = -WARD_REACH.down; dy <= WARD_REACH.up; dy++) for (let dz = -WARD_REACH.side; dz <= WARD_REACH.side; dz++) for (let dx = -WARD_REACH.side; dx <= WARD_REACH.side; dx++) {
    if (world.getBlock(x + dx, y + dy, z + dz) === ID.campfire) n++;
  }
  return n;
}

/** Pure function. The damage that gets through the ward: all of it with no fire lit, WARD_LEAK of it with any. @example wardDamage(10, 0) // 10 @example wardDamage(10, 3) // 0.8 */
export const wardDamage = (amount, fires) => fires > 0 ? amount * WARD_LEAK : amount;

const ROW = {
  id: "hollow_king", name: "Hollow King", boss: true, size: [1.3, 2.9], health: 360, speed: 1.5, rgb: [1, 0.78, 0.35], look: "pulse", minion: "hollowarmor", tag: "hollow_king",
  attacks: [["slam", "charge"], ["summon", "volley"], ["nova", "rain"]],
  model: () => [
    blk("body", "root", [1.2, 1.5, 0.8], [0, 1.9, 0], "#3c3a40"), blk("plate", "body", [1.3, 0.3, 0.9], [0, 0.5, 0], "#c89a3a"), blk("sash", "body", [1.25, 0.14, 0.85], [0, -0.1, 0], "#c89a3a"),
    blk("heart", "body", [0.4, 0.4, 0.06], [0, 0.15, -0.43], "#ffd070", {glow: true}),
    blk("head", "body", [0.7, 0.7, 0.7], [0, 1.1, 0], "#2b2a30"), blk("visor", "head", [0.55, 0.1, 0.05], [0, 0.04, -0.37], "#ffd070", {glow: true}),
    blk("crown", "head", [0.8, 0.2, 0.8], [0, 0.45, 0], "#e0b84a"), blk("spikeA", "crown", [0.12, 0.3, 0.12], [-0.28, 0.25, 0], "#e0b84a"), blk("spikeB", "crown", [0.12, 0.4, 0.12], [0, 0.3, 0], "#e0b84a"), blk("spikeC", "crown", [0.12, 0.3, 0.12], [0.28, 0.25, 0], "#e0b84a"),
    blk("cape", "body", [1.3, 2.2, 0.08], [0, -0.5, 0.46], "#5a1a2a"),
    limb("armR", "body", [0.4, 1.4, 0.4], [0.85, 0.5, 0], "#3c3a40"), blk("sceptre", "armR", [0.12, 1.8, 0.12], [0, -1.3, -0.3], "#c89a3a"), blk("orb", "sceptre", [0.34, 0.34, 0.34], [0, 1.0, 0], "#ffd070", {glow: true}),
    limb("armL", "body", [0.4, 1.4, 0.4], [-0.85, 0.5, 0], "#3c3a40"),
    ...walker("#2b2a30", 1.5, [0.4, 1.4, 0.4], [0.5, 1.5, 0.5], 0.85).filter(p => !/^arm/.test(p.name ?? ""))],
  drops: [["gnome_coin", 18, 30, 1], ["iron_ingot", 4, 8, 1], ["plate_scrap", 3, 6, 1], ["glow_dust", 2, 5, 1]],
};

const base = creature(ROW);
base.def.note = "Sits the buried throne. Four fires ward him; put them out.";

/** The Hollow King's creature entry: the dungeon boss with the ward added to its AI and to the blows it takes. */
export const HALLS_ENEMIES = {
  hollow_king: {
    ...base,
    ai(a) {
      const {m} = a, b = m.body;
      m.wardT = (m.wardT ?? 0) - a.dt;
      if (m.wardT <= 0) {
        m.wardT = WARD_EVERY;
        const post = m.home ?? [b.x, b.z], fires = wardFires(a.mobs.world, Math.floor(post[0]), Math.floor(b.y), Math.floor(post[1]));
        if (fires > 0 && !(m.fires > 0)) puff(a, WARD_SPARK, WARD_SPARKS * 3, 1.2, 0.12, 0.8, -0.2, 0.9);
        if (fires === 0 && m.fires > 0) { say(a, "foe_roar"); puff(a, WARD_SPARK, WARD_SPARKS * 8, 3, 0.14, 1, 1, 0.5); }
        m.fires = fires;
      }
      return base.ai(a);
    },
    hurt(m, amount, fromX, fromZ, mobs) {
      const through = base.hurt(m, amount, fromX, fromZ, mobs);
      if (!(m.fires > 0) || through === 0) return through;
      const bd = m.body;
      mobs.hooks.particles.burst([bd.x, bd.y + bd.h * 0.6, bd.z], WARD_SPARK, WARD_SPARKS, 2, 0.1, 0.5, 4);
      mobs.hooks.sound("foe_clank", bd.x, bd.y + 0.6, bd.z);
      return wardDamage(through, m.fires);
    },
  },
};
