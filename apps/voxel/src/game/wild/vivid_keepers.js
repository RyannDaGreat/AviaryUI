/**
 * The keepers of the rare vivid biomes (owner msg 295: the more vibrant a thing looks, the rarer and the more useful it should be). Each biome that is loud and rare has one wild place,
 * a small hut with a keeper who trades in what only that biome has (keeper_hut.js is the plan, keeper_shops.js the stock, fen_hermit.js the Moonspore Fen's own):
 *   Toadcap Hollow: the Cap Cutter, who sells spore pods (ammo for the Spore Popper, and the antidote) and mushroom blocks to build with;
 *   Bloom Meadow: the Beekeeper, who sells honey, wax, candles, the Swift Potion and beehives;
 *   Blossom Dell: the Orchard Keeper, who sells cider, tarts, pink and purple dye and blossom.
 * Rust Mesa is vivid and rare too but has no hut: it is a place for the eye (a Places row finds it).
 */
import {ID, BIOME} from "../structures/finds/wonders/shared.js";
import {keeperType, keeperLines} from "./keeper_hut.js";

/** Weight among the wild types allowed in the biome (the types with no biome list are allowed everywhere, so a low weight would lose most tries to them): the same as the hermit's. */
const KEEPER_WEIGHT = 20;

/** @type {import("./keeper_hut.js").Keeper[]} */
export const KEEPERS = [
  {key: "cap_cutter_hut", tag: "capcutter", name: "Cap Cutter's Hut", biome: BIOME.HOLLOW, weight: KEEPER_WEIGHT, shop: "cap_cutter", title: "Cap Cutter", look: "cap_cutter",
    lines: ["The caps grow back faster than I can cut them.", "Spore pods for the popper, and a tonic if one gets you."],
    wall: ID.cap_stem, roof: ID.cap_red, post: ID.cap_stem, tops: [ID.cap_red, ID.cap_brown, ID.cap_red, ID.cap_brown], plants: [ID.toadcap, ID.glowcap],
    blurb: "A hut of pale stem under a red cap roof in Toadcap Hollow, with a Cap Cutter at the door who sells spore pods and mushroom blocks.",
    hutLines: ["A hut of mushroom stem with a toadcap for a roof. A saw hangs by the door and the sawdust smells of rain.", "The Cap Cutter works the hollow one cap at a time and only the ones that fell by themselves."]},
  {key: "beekeeper_hut", tag: "beekeeper", name: "Beekeeper's Hut", biome: BIOME.BLOOM, weight: KEEPER_WEIGHT, shop: "beekeeper", title: "Beekeeper", look: "beekeeper",
    lines: ["The bees do the work. I only carry the jars.", "Honey, wax, and a hive of your own if you will mind it."],
    wall: ID.oak_planks, roof: ID.thatch, post: ID.fence, tops: [ID.flower_sunpoppy, ID.flower_pinkwhorl, ID.flower_marigold, ID.flower_tulip], plants: [ID.flower_tulip, ID.flower_sunpoppy, ID.flower_pinkwhorl],
    extras: [[-6, -1, ID.beehive], [-5, -1, ID.beehive], [4, 4, ID.beehive]],
    blurb: "A thatched hut in Bloom Meadow with rows of beehives and a Beekeeper who sells honey, wax and hives.",
    hutLines: ["A thatched hut among the flowers, with hives along the fence. The hum is steady and nobody has been stung.", "She keeps every hive by hand, and the meadow keeps her."]},
  {key: "orchard_keeper_hut", tag: "orchardist", name: "Orchard Keeper's Hut", biome: BIOME.DELL, weight: KEEPER_WEIGHT, shop: "orchard_keeper", title: "Orchard Keeper", look: "orchardist",
    lines: ["Press it, bake it, dye with it. The blossom is good for all three.", "Cider is the house drink. The house is small."],
    wall: ID.plaster_white, roof: ID.blossom_leaves, post: ID.fence, tops: [ID.blossom_leaves, ID.blossom_white_leaves, ID.blossom_leaves, ID.blossom_white_leaves], plants: [ID.flower_pinkwhorl, ID.flower_allium],
    extras: [[-6, -1, ID.hay_bale], [4, 4, ID.barrel]],
    blurb: "A white hut under a blossom roof in Blossom Dell, with an Orchard Keeper who sells cider, tarts and dye.",
    hutLines: ["A white hut with a roof of blossom. Petals come down every time the wind turns, and the path is pink.", "The keeper presses cider in the back. The press is older than the trees round it."]},
];

/** The place types of the keepers, in the shape of the finds registries (wild/index.js WILD). */
export const KEEPER_WILD = KEEPERS.map(keeperType);
/** What it says when you right click a hut (merged into wild/text.js). */
export const KEEPER_LINES = keeperLines(KEEPERS);
