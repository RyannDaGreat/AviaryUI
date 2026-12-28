/**
 * Demos: ready-made games for the Demos menu. Each `build({generate, onProgress})` returns a Game. DOM-free apart from `generate`, which the caller supplies
 * (a worker in the browser, `generateWorld` in tests).
 */
import {Game} from "./core/game.js";
import {T} from "./data/tiles.js";
import {TILE} from "./consts.js";
import {ITEMS} from "./data/items.js";
import {giveLoadout, LOADOUTS} from "./data/loadouts.js";
import {buildTown, levelPlateau} from "./demo_town.js";

const DEMO_SEED = 20261221;
const TOWN_RESIDENTS = ["tinker", "nurse", "smith", "herbalist", "trader"];
const TOWN_TIER = 3;  // the base belongs to a player who has beaten two bosses
const TOWN_FLAGS = ["night_seen", "beat_vigil", "beat_tunnelmaw"];
const TOWN_COINS = 12500;
const TOWN_CHEST = [{id: "torch", n: 99}, {id: "heal_potion", n: 5}, {id: "rope", n: 40}];
const ARENA_TIER = 5;  // gear that matches the Gearwright (the bot test uses the same pairing)
const ARENA_ITEM = "cogwork_beacon";
const ARENA_HALF_WIDTH = 70;  // tiles of flat ground each side of the arena centre
const ARENA_PLATFORM_ROWS = [5, 10];  // wooden platforms this many rows above the floor, for dodging
const ARENA_PLATFORM_HALF = 7;
const ARENA_PLATFORM_OFFSET = 22;
const NIGHT_HOUR = 22;
const STAND_ROWS = 3;  // the player is dropped this many rows above the floor and lands

const TOOL_KINDS = ["pick", "axe", "hammer"];
const DEMO_TORCHES = 99;

/**
 * Command. Add the digging tools of a tier and torches to the pack, and mark every item up to that tier as found (so the crafting list shows what a character
 * of that tier knows). `giveLoadout` empties the pack and gives only weapons, ammo and potions, so a demo character could not dig, chop, reshape blocks or
 * light a cave, and its crafting list was empty. The tools are named like the tier's armour: "comet_helm" goes with "comet_pick".
 */
function giveTools(game, tier) {
  const prefix = LOADOUTS[tier].armor[0].replace(/_helm$/, "");
  for (const kind of TOOL_KINDS) { game.player.inv.add(`${prefix}_${kind}`, 1); game.player.discovered.add(`${prefix}_${kind}`); }
  game.player.inv.add("torch", DEMO_TORCHES);
  for (const item of ITEMS) if ((item.tier ?? 0) <= tier) game.player.discovered.add(item.key);
}

/** Command. Put the player on the surface at tile column `x`, a few rows above the ground, and let them land. */
function standAt(game, x) {
  const p = game.player, base = game.world.meta.surface[x];
  game.teleportPlayer(x * TILE, (base - STAND_ROWS) * TILE - p.h);
  for (let i = 0; i < TILE * 4; i++) game.update(1 / 60);
}

/** Command. The mid-game base: a town of five houses with residents, a stocked chest, tier 3 gear. */
async function buildBase({generate}) {
  const game = new Game(await generate({seed: DEMO_SEED + 2, size: "tiny"}), {});
  const cx = game.world.meta.spawn.x;
  for (const f of TOWN_FLAGS) game.setFlag(f, true);
  buildTown(game, cx, TOWN_RESIDENTS, TOWN_CHEST);
  giveLoadout(game, TOWN_TIER);
  giveTools(game, TOWN_TIER);
  game.player.coins = TOWN_COINS;
  standAt(game, cx);
  return game;
}

/** Command. The boss arena: a long flat floor with two platforms, night, a geared penguin holding the summon item for the Gearwright. */
async function buildArena({generate}) {
  const game = new Game(await generate({seed: DEMO_SEED + 3, size: "tiny"}), {});
  const w = game.world, cx = w.meta.spawn.x, base = w.meta.surface[cx];
  levelPlateau(w, cx - ARENA_HALF_WIDTH, cx + ARENA_HALF_WIDTH, base);
  for (const [i, rows] of ARENA_PLATFORM_ROWS.entries()) {
    const side = i % 2 === 0 ? -1 : 1;
    for (let dx = -ARENA_PLATFORM_HALF; dx <= ARENA_PLATFORM_HALF; dx++) w.setTile(cx + side * ARENA_PLATFORM_OFFSET + dx, base - rows, T.wood_platform);
  }
  giveLoadout(game, ARENA_TIER);
  giveTools(game, ARENA_TIER);
  game.player.inv.add(ARENA_ITEM, 1);
  game.player.selected = game.player.inv.slots.findIndex(s => s?.id === ARENA_ITEM);
  game.time.hour = NIGHT_HOUR;
  standAt(game, cx);
  return game;
}

export const DEMOS = [
  {
    key: "fresh", name: "Fresh small world", desc: "A new small world with the starter tools. Dig, build a house, find ore.",
    build: async ({generate}) => new Game(await generate({seed: DEMO_SEED, size: "tiny"}), {}),
  },
  {
    key: "base", name: "Mid-game base", desc: "A town of five houses with townspeople who sell things, and tier 3 gear. Talk to them with right click.",
    build: buildBase,
  },
  {
    key: "arena", name: "Boss arena", desc: "Night, a flat arena and full gear. Use the Cogwork Signal to call the Gearwright.",
    build: buildArena,
  },
  {
    key: "creative", name: "Creative sandbox", desc: "Every item, no damage, build anything. The item browser opens with B.",
    build: async ({generate}) => new Game(await generate({seed: DEMO_SEED + 1, size: "tiny"}), {creative: true}),
  },
];
