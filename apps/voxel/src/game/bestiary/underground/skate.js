/**
 * The Lava Skate (deep/biomes/lava_lakes.js): a broad flat ray the colour of cooled slag that skims the surface of the lava lakes. It does not wait on a bank like the magma eel: it comes for anything that
 * stands near the lava, and a ferry raft is exactly that. The lunge is the eel's (delta.js `lungeAi`: a wake and a hiss first, then one leap, then it dives) with a longer reach in every direction, a
 * longer tell and a harder shove, so a rider is more likely to be thrown off the raft than bitten. The counters: heat gear (the hit is fire damage, tag "lava_skate"), stand in the middle of the
 * raft, or step onto a dock while the skate is still under the glow.
 */
import {blk, tail, deco, pair, eyes, entry} from "../kit.js";
import {move} from "../schema.js";
import {lungeAi} from "./delta.js";

/**
 * The skate's numbers (the keys of delta.js EEL). Distances in blocks, times in seconds. `bank`: how far the lava may lie from the player; `rise`: how far under the player's feet; `cone` PI: all round.
 */
const SKATE = {sight: 32, runSight: 0, bank: 7, rise: 8, cone: Math.PI, tell: 1.3, scan: 0.3, swim: 2.2, stalk: 5.2, runSwim: 0, leap: 1.4, damage: 6, knock: 10, land: 1.2, cooldown: 7, depth: [0.2, 0.6], roam: 36, turn: 3,
  sounds: {tell: "ug_skate_hiss", leap: "ug_skate_slam"}};
const SKIN = "#2d2624", BACK = "#403431", SEAM = "#ff7a22", EYE = "#ffd36a";

const lava_skate = entry("lava_skate", {
  def: {name: "Lava Skate", note: "A lava ray that hunts ferries. Wear heat gear, or stand mid-raft.", size: [1.6, 0.5], health: 36, speed: 2.2, hostile: true, danger: 4, cap: 3,
    swim: true, fireproof: true, lit: true, blood: [1, 0.5, 0.15], weight: 0.6, drops: [["eel_scale", 1, 3, 0.8], ["glow_dust", 1, 2, 0.6]], snd: {idle: "ug_skate_hiss", hurt: "bst_hurt_big", die: "bst_die_big"},
    buddy: {element: "fire", rarity: 3, catch: 0.3, size: "large", moves: [move("slag_slam", "Slag Slam", "fire", 6, "melee"), move("skim", "Skim", "fire", 3, "area")]}},
  model: () => [
    blk("body", "root", [2.2, 0.3, 2.0], [0, 0.3, 0], SKIN),
    deco("back", "body", [1.4, 0.1, 1.2], [0, 0.18, 0.1], BACK),
    blk("seams", "body", [1.6, 0.04, 0.12], [0, 0.17, -0.3], SEAM, {glow: true, deco: true}),
    blk("seams2", "body", [1.0, 0.04, 0.1], [0, 0.17, 0.35], SEAM, {glow: true, deco: true}),
    ...pair("wing", "body", [0.9, 0.12, 1.6], [1.4, -0.04, 0], SKIN), ...pair("wingseam", "body", [0.5, 0.04, 0.1], [1.5, 0.04, -0.3], SEAM, {glow: true}),
    deco("snout", "body", [0.7, 0.2, 0.5], [0, 0.0, -1.2], SKIN), ...eyes("snout", 0.22, 0.14, -0.2, 0.09, EYE),
    tail("tail", "body", [0.14, 0.1, 1.6], [0, 0, 1.0], BACK), deco("tailseam", "tail", [0.16, 0.04, 0.6], [0, 0.06, 0.5], SEAM, {glow: true}),
  ],
  ai: a => lungeAi(a, SKATE, "lava_skate"),
  anim(m, {set}) { const flap = Math.sin(m.age * 3 + m.id) * (m.state === "leap" ? 0.9 : 0.25); set("wingL", 0, 0, flap); set("wingR", 0, 0, -flap); set("tail", 0, Math.sin(m.age * 2 + m.id) * 0.3); },
});

export const SKATE_KINDS = {lava_skate};
