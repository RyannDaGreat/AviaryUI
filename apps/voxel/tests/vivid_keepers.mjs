// The keepers of the rare vivid biomes (wild/vivid_keepers.js), without a browser: the Cap Cutter of Toadcap Hollow, the Beekeeper of Bloom Meadow and the Orchard Keeper of Blossom Dell.
//  1. the shop: every item exists and has a value, every offer is a whole coin price, each keeper sells what his biome is for and buys what it grows
//  2. the click: the `shop` act opens a trade card with his offers
//  3. the place: declared (World Profile, Places rows, right-click lines), takes only its own biome, and the world makes it (fixed cells that held one)
//  4. the Places rows of the four vivid biomes (the three above and Rust Mesa) each find a region of their biome
// Run: node tests/vivid_keepers.mjs     (exit code 1 on a failure)
import {createTerrain} from "../src/game/terrain.js";
import {planAt} from "../src/game/structures.js";
import {BIOME} from "../src/game/biomes.js";
import {ITEM} from "../src/game/items.js";
import {SHOPS} from "../src/game/trades.js";
import {valueOf} from "../src/game/shops/value.js";
import {allows} from "../src/game/universe/profiles.js";
import {placeKinds} from "../src/game/places.js";
import {WILD, WILD_GRID} from "../src/game/wild/index.js";
import {WILD_LINES} from "../src/game/wild/text.js";
import {KEEPERS} from "../src/game/wild/vivid_keepers.js";
import {keeperAt} from "../src/game/wild/keeper_hut.js";
import {findBiomeHeart, VIVID_MARGIN, PLACES} from "../src/game/biomes2/places.js";
import {EXTRA_ACTS} from "../src/game/vignettes/acts.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** What each keeper must sell and buy: the reason his biome is worth the trip. */
const MUST = {
  cap_cutter: {sells: ["spore", "potion_antidote", "cap_red"], buys: ["toadcap", "spore"]},
  beekeeper: {sells: ["honey", "wax", "beehive", "potion_swift"], buys: ["flower_sunpoppy", "flower_pinkwhorl"]},
  orchard_keeper: {sells: ["cider", "dye_pink", "dye_purple"], buys: ["apple", "petals_pink"]},
};
const names = o => [...o.give, ...o.get].filter((v, i) => i % 2 === 0);
/** Wild grid cells [seed, ix, iz] where the hut of each keeper stood when this test was written (found by scanning the cells round a region of the biome); each is scanned with SPAN cells round it, so small moves of the grid do not break the test. The Places row finds the nearest hut of a kind within 6000 blocks (spawn to hut on the seeds tried: 500 to 1700 blocks). */
const HUT_CELLS = {
  cap_cutter_hut: [["mondrian", -4, 1], ["garden", 1, -7], ["penguin", -9, 8]],
  beekeeper_hut: [["tide", -8, -5], ["garden", 6, 6]],
  orchard_keeper_hut: [["tide", 10, -6], ["ember", 6, -4], ["orchid", 1, -1]],
};
const SPAN = 1, CELL = WILD_GRID.cell;

for (const k of KEEPERS) {
  console.log(`--- ${k.title} (${k.name})`);
  const shop = SHOPS[k.shop];
  check("the shop is a special one (towns never draw it) with sells and buys", shop?.special && shop.sells.length >= 4 && shop.buys.length >= 3);
  check("every item of every offer exists and has a value", [...shop.sells, ...shop.buys].every(o => names(o).every(i => ITEM[i] !== undefined && valueOf(i) > 0)));
  check("every offer is a coin trade at a whole price", [...shop.sells, ...shop.buys].every(o => (o.give[0] === "gnome_coin" || o.get[0] === "gnome_coin") && Number.isInteger(o.give[1]) && Number.isInteger(o.get[1]) && o.give[1] > 0 && o.get[1] > 0));
  const sold = new Set(shop.sells.map(o => o.get[0])), bought = new Set(shop.buys.map(o => o.give[0]));
  check("he sells what his biome is for", MUST[k.shop].sells.every(i => sold.has(i)), [...sold].join(" "));
  check("he buys what his biome grows", MUST[k.shop].buys.every(i => bought.has(i)), [...bought].join(" "));
  check("the World Profile declares the shop (home allows it, a moon world does not)", allows("home", `shop:${k.shop}`) && !allows("moon", `shop:${k.shop}`));

  const emitted = [], vg = {g: {emit: (name, data) => emitted.push([name, data])}, discover: () => {}};
  const keeper = keeperAt(k, {x: 100, z: 200, L: 40, seed: 1}, 0);
  EXTRA_ACTS.shop(vg, keeper);
  check("the shop act opens a trade card with all his offers", emitted.length === 1 && emitted[0][0] === "trade" && emitted[0][1].offers.length === shop.sells.length + shop.buys.length && emitted[0][1].shop === shop.name && emitted[0][1].card.title === k.title);

  check("the place is a wild type with its Places row and right-click lines", WILD.some(t => t.key === k.key) && placeKinds().some(p => p.id === `wild:${k.key}`) && WILD_LINES[k.key]?.length > 0);
  const type = WILD.find(t => t.key === k.key);
  check("it takes only its own biome", type.biomes.length === 1 && type.biomes[0] === k.biome);
  let huts = 0;
  for (const [seed, cx, cz] of HUT_CELLS[k.key]) {
    const gen = createTerrain(seed);
    for (let iz = cz - SPAN; iz <= cz + SPAN; iz++) for (let ix = cx - SPAN; ix <= cx + SPAN; ix++) {
      const plan = planAt(gen, "wild", ix, iz);
      if (plan?.type !== k.key) continue;
      huts++;
      check(`${seed} ${ix},${iz}: the hut stands in its biome and carries the keeper`, gen.profile(plan.centre[0], plan.centre[1]).biome === k.biome && plan.entities?.[0]?.shop === k.shop && Number.isFinite(plan.entities[0].x));
    }
  }
  check("the world makes this hut where it did when the test was written (see HUT_CELLS)", huts >= HUT_CELLS[k.key].length, `${huts} huts near ${HUT_CELLS[k.key].length} cells`);
}

console.log("--- Places rows");
for (const [id, biome] of [["toadcap_hollow", BIOME.HOLLOW], ["bloom_meadow", BIOME.BLOOM], ["blossom_dell", BIOME.DELL], ["rust_mesa", BIOME.MESA]]) {
  const row = PLACES.find(p => p.id === id), gen = createTerrain("penguin"), spot = row?.find(gen, 0, 0);
  check(`${id}: a Places row exists and finds a region of its biome`, !!spot && gen.biomeAt(Math.floor(spot.x), Math.floor(spot.z)) === biome, spot ? `${Math.round(Math.hypot(spot.x, spot.z))} blocks away` : "none");
}

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
