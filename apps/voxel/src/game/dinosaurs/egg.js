/**
 * Dinosaur eggs: a nest in Dinosaur Valley (dinosaurs/site.js) holds three eggs. Stand near an egg and it warms up; after HATCH_TIME seconds it hatches
 * and the hatchling is yours: its Buddyball goes to your pack, level 1 (buddies/runtime.js `grant`). Walk away and it cools down, slower than it warmed.
 * An egg is a creature like any other (any creature can be caught), so a Buddyball thrown at an egg also takes it.
 */
import {blk, deco, entry, steer, drive} from "../bestiary/kit.js";
import {move} from "../bestiary/schema.js";
import {hash3} from "../noise.js";

/** Seconds of warmth an egg needs, the distance (blocks) a player warms it from, and how much slower it cools than it warms (share). */
export const HATCH_TIME = 12, WARM_RANGE = 6, COOL_RATE = 0.4;
/** What hatches: [kind, weight]. The common small ones most; the big biped one egg in twenty. */
export const HATCHLINGS = [["compsognathus", 6], ["dragonfly", 3], ["dilophosaur", 4], ["raptor", 3], ["duckbill", 2], ["ankylosaur", 1], ["threehorn", 1], ["tyrant", 1]];
const SHELL = ["#e8dcc0", "#cdbf9a", "#7a8a4a"];

/**
 * Pure function. The kind an egg hatches, from a number in 0..1 (an egg's own roll).
 * @param {number} roll - 0..1
 * @returns {string}
 * @example hatchKind(0) // "compsognathus"
 * @example hatchKind(0.99) // "tyrant"
 */
export function hatchKind(roll) {
  const total = HATCHLINGS.reduce((s, [, w]) => s + w, 0);
  let at = Math.min(roll, 0.999999) * total;
  for (const [kind, w] of HATCHLINGS) { if (at < w) return kind; at -= w; }
  throw new Error("dinosaurs/egg.js: the roll fell outside the table");
}

/**
 * Pure function. The warmth of an egg after a step: it warms by `dt` with a player in range, and cools slower out of range; never below 0.
 * @example warmth(0, 1, true) // 1
 * @example warmth(2, 1, false) // 1.6
 * @example warmth(0.2, 1, false) // 0
 */
export const warmth = (was, dt, near) => Math.max(0, was + (near ? dt : -dt * COOL_RATE));

/** Command. The egg hatches: its Buddy goes to the player's pack, a puff and a line say so, the egg goes away. `g` is the game. */
export function hatchEgg(g, m) {
  const b = m.body, kind = hatchKind((hash3(m.id, 7, 11, 13) >>> 0) / 4294967296);
  const id = g.buddies.grant(kind, 1);
  g.particles.burst([b.x, b.y + 0.4, b.z], [0.93, 0.88, 0.75], 24, 1.8, 0.1, 0.9, -0.5);
  g.sound("buddy_level", b.x, b.y + 0.5, b.z);
  g.say(`The egg hatched: a ${g.buddies.roster.records[id].name} joins your Buddies`);
  g.mobs.remove(m);
}

const EGG = entry("dinoegg", {
  def: {name: "Dinosaur Egg", note: "A speckled egg in a hay nest. Stand close to warm it.", size: [0.5, 0.6], health: 6, speed: 0, cap: 6, leash: 6,
    blood: [0.9, 0.85, 0.6], drops: [], snd: {idle: "bst_turtle_huff", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "beast", rarity: 2, catch: 0.7, size: "tiny", moves: [move("wobble", "Wobble", "beast", 1, "melee")]}},
  model: () => [
    blk("egg", "root", [0.42, 0.56, 0.42], [0, 0.3, 0], SHELL[0]), deco("tip", "egg", [0.3, 0.14, 0.3], [0, 0.32, 0], SHELL[1]),
    deco("spotA", "egg", [0.1, 0.1, 0.44], [0.0, 0.05, 0], SHELL[2]), deco("spotB", "egg", [0.44, 0.08, 0.1], [0, -0.12, 0.05], SHELL[2]),
  ],
  ai(a) {
    const {m, dt} = a;
    m.bst.warm = warmth(m.bst.warm ?? 0, dt, a.dist < WARM_RANGE);
    if (m.bst.warm >= HATCH_TIME) { a.mobs.hooks.hatch?.(m); return true; }
    steer(a, m.dir, 0);
    return drive(a, {jump: 0});
  },
  anim(m, {set}) { const w = m.bst.warm ?? 0; set("egg", 0, 0, w > HATCH_TIME * 0.3 ? Math.sin(m.age * (6 + w)) * 0.08 * Math.min(1, w / HATCH_TIME * 2) : 0); },
});

/** The egg kind for bestiary/index.js. */
export const EGG_KINDS = {dinoegg: EGG};
