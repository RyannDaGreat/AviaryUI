/**
 * The Spore Hermit's Hut: the one wild place of the Moonspore Fen, the glowing mushroom forest (owner msg 295: the more vibrant a thing looks, the rarer and the more useful it
 * should be). The fen itself is rare (regions.js BLOB_RARITY); this is why to go there. A hut of glow stem under a toadcap roof, glowing caps on stem posts as lamps, a
 * barrel, and the hermit at the door: right click to trade (trades.js SHOPS.fen_hermit, stock in fen_shop.js). He sells the light and the food that only the fen gives,
 * and buys what it grows. The plan is the shared keeper hut (keeper_hut.js).
 */
import {ID, BIOME} from "../structures/finds/wonders/shared.js";
import {keeperAt, keeperType, keeperLines} from "./keeper_hut.js";

/** The hermit's hut as a keeper config (keeper_hut.js). */
const HERMIT = {key: "spore_hermit_hut", tag: "hermit", name: "Spore Hermit's Hut", biome: BIOME.MOONSPORE, weight: 20, shop: "fen_hermit", title: "Spore Hermit", look: "hermit",
  lines: ["He lives on what the fen grows, and sells the light.", "Caps for lamps, stew for the road."],
  wall: ID.lumstem, roof: ID.cap_red, post: ID.lumstem, tops: [ID.lumcap_blue, ID.lumcap_violet, ID.lumcap_pink, ID.lumcap_blue], plants: [ID.glowcap, ID.toadcap],
  blurb: "A hut of glow stem under a toadcap roof in the Moonspore Fen, lamp posts topped with glowing caps and a hermit at the door who trades in the light and the food of the fen.",
  hutLines: ["A hermit's hut in the fen. The walls are glow stem and the roof is a toadcap, and the lamps on the posts are mushrooms that were never told to go out.", "He has lived here longer than the fen has been rare. Ask him about the caps."]};

/**
 * Pure function. The hermit as a vignette entity, standing at the door of the hut (turned with the place).
 *
 * @param {{x: number, z: number, L: number}} spec - the place @param {number} rot - quarter turns of the place's frame
 * @returns {object} entity in the shape the vignette runtime reads (world x, y, z and rot)
 * @example hermitAt({x: 100, z: 200, L: 40, seed: 1}, 0).act // "shop"
 * @example hermitAt({x: 100, z: 200, L: 40, seed: 1}, 0).shop // "fen_hermit"
 */
export const hermitAt = (spec, rot) => keeperAt(HERMIT, spec, rot);

/** The place type, in the shape of the finds registries. */
export const FEN_WILD = [keeperType(HERMIT)];

/** What it says when you right click the hut itself (merged into wild/text.js). */
export const FEN_LINES = keeperLines([HERMIT]);
