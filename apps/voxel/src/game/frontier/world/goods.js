/**
 * How the Frontier sim's goods and jobs meet the game's items and outfits: which pack item stands for each good (what the player
 * carries, buys and sells), which good each job makes, and which tunic colour a job wears. Plain data. Every pairing is invented,
 * not approved by owner. No new items: each good is an item the game already has.
 */
/** Pack item key of each sim good (items.js). One unit of a good is one item. */
export const GOOD_ITEM = {
  grain: "wheat", fish: "raw_fish", bread: "bread", wood: "oak_log", plank: "oak_planks", stone: "cobble", ore: "iron_ore",
  tools: "copper_spade", paper: "paper", fireworks: "firework_rocket",
};
/** What the pack is asked for when it must hold a good: the item itself, except planks (any plank counts: items.js tag "plank"). */
export const GOOD_SPEC = Object.fromEntries(Object.entries(GOOD_ITEM).map(([good, item]) => [good, good === "plank" ? "#plank" : item]));
/** The good each sim job makes (the job's output in v3/data.js JOB). */
export const JOB_GOOD = {
  farmer: "grain", fisher: "fish", baker: "bread", woodcutter: "wood", sawyer: "plank", quarrier: "stone", miner: "ore",
  smith: "tools", papermaker: "paper", pyrotechnist: "fireworks",
};
/** Tunic colour of each job, so trades can be told apart at a glance (a gnome's `tunic`, mobs.js); jobs not listed (idle) wear their biome's clothes. */
export const JOB_TUNIC = {
  farmer: "#6a9a3a", fisher: "#3a7ab0", baker: "#d89a3a", woodcutter: "#7a5a34", sawyer: "#b89a6a", quarrier: "#8a8f98", miner: "#4a4448",
  smith: "#a8483a", papermaker: "#e8dcc0", pyrotechnist: "#8a4a9a", scribe: "#6a4a8a", guard: "#4a5a8a", builder: "#c0803a", trader: "#2a8a7a", musician: "#c04a7a",
};
/**
 * The people/outfits.js role word each job's residents dress as, so a baker looks like a baker. An outfit's own hand tool is removed (see `workerAppearance`):
 * the animated prop of the act is the only tool shown. Jobs not listed (idle) wear everyday clothes. Every pairing is invented (not approved by owner).
 */
export const JOB_ROLE = {
  farmer: "farmer", fisher: "fisher", baker: "baker", woodcutter: "carpenter", sawyer: "carpenter", quarrier: "miner", miner: "miner", smith: "blacksmith",
  papermaker: "artist", pyrotechnist: "tinker", scribe: "scholar", builder: "builder", trader: "merchant", guard: "guard", musician: "bard",
};
/** Brass coin item key (the game's gnome currency; the Frontier's sim coin is paid out in it). */
export const COIN_ITEM = "gnome_coin";
