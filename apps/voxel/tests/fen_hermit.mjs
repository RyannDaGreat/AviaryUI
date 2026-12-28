// The Spore Hermit of the Moonspore Fen (wild/fen_hermit.js, wild/fen_shop.js), without a browser:
//  1. the shop: every item in stock exists, every offer is priced, the hermit sells fen light and food and buys what the fen gives
//  2. the click: the `shop` act opens a trade card with the hermit's offers
//  3. the place: it is declared (World Profile, Places row, right-click lines), only plans inside a Moonspore Fen, and fens on several seeds hold one
// Run: node tests/fen_hermit.mjs     (exit code 1 on a failure)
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
import {hermitAt} from "../src/game/wild/fen_hermit.js";
import {findMushroomHollow} from "../src/game/biomes2/places.js";
import {EXTRA_ACTS, EXTRA_HINTS} from "../src/game/vignettes/acts.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/* ---------- 1. the shop ---------- */
const shop = SHOPS.fen_hermit, KEY = "spore_hermit_hut";
check("the shop is a special one (towns never draw it) with sells and buys", shop?.special && shop.sells.length >= 5 && shop.buys.length >= 3);
const names = o => [...o.give, ...o.get].filter((v, i) => i % 2 === 0);
check("every item of every offer exists and has a value", [...shop.sells, ...shop.buys].every(o => names(o).every(k => ITEM[k] !== undefined && valueOf(k) > 0)));
check("every offer is a coin trade at a whole price", [...shop.sells, ...shop.buys].every(o => (o.give[0] === "gnome_coin" || o.get[0] === "gnome_coin") && Number.isInteger(o.give[1]) && Number.isInteger(o.get[1]) && o.give[1] > 0 && o.get[1] > 0));
const sold = new Set(shop.sells.map(o => o.get[0])), bought = new Set(shop.buys.map(o => o.give[0]));
check("he sells glowing caps (light), the stew and the cap hat", ["lumcap_blue", "lumcap_violet", "lumcap_pink", "moon_stew", "sporecap_hat"].every(k => sold.has(k)), [...sold].join(" "));
check("he buys what the fen gives: toadcap, glowcap, snail shell, spore heart", ["toadcap", "glowcap", "snail_shell", "spore_heart"].every(k => bought.has(k)), [...bought].join(" "));
check("the World Profile declares the shop (home allows it, a moon world does not)", allows("home", "shop:fen_hermit") && !allows("moon", "shop:fen_hermit"));

/* ---------- 2. the click ---------- */
const emitted = [], seen = [];
const vg = {g: {emit: (name, data) => emitted.push([name, data])}, discover: e => seen.push(e)};
const hermit = hermitAt({x: 100, z: 200, L: 40, seed: 1}, 0);
EXTRA_ACTS.shop(vg, hermit);
check("the shop act opens a trade card with all his offers", emitted.length === 1 && emitted[0][0] === "trade" && emitted[0][1].offers.length === shop.sells.length + shop.buys.length && emitted[0][1].shop === shop.name && emitted[0][1].card.title === hermit.title);
check("the shop act has a hint", EXTRA_HINTS.shop === hermit.hint);
let threw = false;
try { EXTRA_ACTS.shop(vg, {...hermit, shop: "nowhere"}); } catch (e) { threw = /unknown shop/.test(e.message); }
check("an unknown shop key is an error, not a silent empty trade", threw);
check("the hermit stands on the yard, turned with the place", (() => { const a = hermitAt({x: 0, z: 0, L: 40, seed: 1}, 0), b = hermitAt({x: 0, z: 0, L: 40, seed: 1}, 1); return a.y === 41 && (a.x !== b.x || a.z !== b.z) && a.rot !== b.rot; })());

/* ---------- 3. the place ---------- */
check("the place is a wild type with its Places row and right-click lines", WILD.some(t => t.key === KEY) && placeKinds().some(k => k.id === `wild:${KEY}`) && WILD_LINES[KEY]?.length > 0);
const type = WILD.find(t => t.key === KEY);
check("it takes only the Moonspore Fen", type.biomes.length === 1 && type.biomes[0] === BIOME.MOONSPORE);
const SEEDS = ["penguin", "tide", "mondrian", "garden", "ember", "orchid"], SPAN = 4, c = WILD_GRID.cell;
let withHut = 0, fensSeen = 0, huts = 0;
for (const seed of SEEDS) {
  const gen = createTerrain(seed), fen = findMushroomHollow(gen, 0, 0);
  if (!fen) continue;
  fensSeen++;
  const fx = Math.floor(fen.x / c), fz = Math.floor(fen.z / c);
  let here = 0;
  for (let iz = fz - SPAN; iz <= fz + SPAN; iz++) for (let ix = fx - SPAN; ix <= fx + SPAN; ix++) {
    const plan = planAt(gen, "wild", ix, iz);
    if (plan?.type !== KEY) continue;
    here++;
    const biome = gen.profile(plan.centre[0], plan.centre[1]).biome;
    check(`${seed} ${ix},${iz}: the hut stands in the fen`, biome === BIOME.MOONSPORE);
    const e = plan.parts.length && plan.entities?.[0];
    check(`${seed} ${ix},${iz}: the plan carries the hermit`, e?.act === "shop" && e.shop === "fen_hermit" && Number.isFinite(e.x));
  }
  huts += here; if (here) withHut++;
  console.log(`     ${seed}: fen at ${Math.round(fen.x)},${Math.round(fen.z)}, ${here} huts in the ${2 * SPAN + 1}x${2 * SPAN + 1} cells round it`);
}
check("fens on most seeds have a hermit hut near", fensSeen >= 4 && withHut >= fensSeen / 2, `${withHut} of ${fensSeen} fens, ${huts} huts`);

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
