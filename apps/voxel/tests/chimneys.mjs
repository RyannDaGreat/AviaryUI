// Chimneys (node, no browser): the Smokestack and the Boiler Vent smoke when a fire burns below them in a clear shaft, the effect scan finds them,
// the player can make them, and the world's own stacks (steam workshop, Smoke Stack wonder) are built from the same blocks and draw on a fire.
// Run: node tests/chimneys.mjs      Exit code 1 on a failure.
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, recipes} from "../src/game/items.js";
import {HEAT, MAX_FLUE, flueDepth} from "../src/game/chimneys/heat.js";
import {scanSites, SITE, SITE_STRIDE, PLUME} from "../src/game/effects/sites.js";
import {RW} from "../src/game/light.js";
import {CS, LEGACY_H as H} from "../src/game/constants.js";
import {placeKinds, locate, terrainFor} from "../src/game/places.js";
import {LiteWorld} from "./lite_world.mjs";

const ok = (name, cond, detail = "") => { console.log(cond ? "ok  " : "FAIL", name, detail); if (!cond) process.exitCode = 1; };
const shaft = cells => (x, y) => cells[y] ?? 0; // a one column world: cells = {y: block id}

// 1. the heat rule: a fire below, a clear shaft between
ok("a campfire right under a stack draws", flueDepth(shaft({9: ID.campfire}), 0, 10, 0) === 1);
ok("a forge seven blocks down draws", flueDepth(shaft({3: ID.forge}), 0, 10, 0) === 7);
ok("a kiln, a fireplace and lava are fires too", [ID.kiln, ID.fireplace, ID.lava_8].every(id => HEAT[id] === 1));
ok("stone in the shaft shuts it", flueDepth(shaft({8: ID.stone, 3: ID.campfire}), 0, 10, 0) === 0);
ok("a ladder in the shaft leaves it open", flueDepth(shaft({8: ID.ladder_n, 3: ID.campfire}), 0, 10, 0) === 7);
ok("no fire, no draw", flueDepth(shaft({}), 0, 10, 0) === 0);
ok("a fire out of reach does not draw", flueDepth(shaft({[10 - MAX_FLUE - 1]: ID.campfire}), 0, 10, 0) === 0, `MAX_FLUE ${MAX_FLUE}`);
ok("a fire exactly MAX_FLUE down draws", flueDepth(shaft({[10 - MAX_FLUE]: ID.campfire}), 0, 10, 0) === MAX_FLUE);
ok("unloaded cells (-1) give no verdict, no crash", flueDepth(() => -1, 0, 10, 0) === 0);

// 2. the player can get them: an item, a bench recipe and a description for each (registry_ids.mjs guards that the ids sit last)
for (const key of ["smokestack", "boiler_vent"]) ok(`${key}: item, recipe, description`, ITEM[key] !== undefined && recipes.some(r => r.out === key && r.station === "bench") && blocks[ID[key]].desc.length > 0);

// 3. the effect scan finds a stack at its top face, with its plume
{
  const R = new Uint16Array(RW * RW * H), at = (x, y, z) => (y * RW + z) * RW + x;
  R[at(CS + 3, 20, CS + 4)] = ID.smokestack; R[at(CS + 6, 30, CS + 7)] = ID.boiler_vent;
  const out = scanSites(R, 0, 1, 40), sites = [];
  for (let i = 0; i < out.length; i += SITE_STRIDE) sites.push(Array.from(out.slice(i, i + SITE_STRIDE)));
  const stacks = sites.filter(s => s[0] === SITE.STACK);
  ok("two stack sites", stacks.length === 2, JSON.stringify(stacks));
  ok("a smokestack's site is its top face and smoke", stacks.some(s => s[1] === 3.5 && s[2] === 21 && s[3] === 4.5 && s[4] === PLUME.SMOKE));
  ok("a boiler vent's site is steam", stacks.some(s => s[2] === 31 && s[4] === PLUME.STEAM));
}

// 4. the world's own stacks are these blocks and every one draws on a fire (steam workshop: two stacks and the boiler vent; Smoke Stack wonder)
{
  const SEED = "penguin", terrain = terrainFor(SEED), world = new LiteWorld(SEED), SEARCH = 70, TOP = 130;
  const get = (x, y, z) => world.getBlock(x, y, z);
  for (const [id, want] of [["works:workshop", {smokestack: 2, boiler_vent: 1}], ["wonder:smoke_stack", {smokestack: 1}]]) {
    ok(`${id} is a place kind`, placeKinds().some(k => k.id === id));
    const spot = locate(id, terrain, {x: 0, z: 0}), found = {};
    for (let x = Math.floor(spot.x) - SEARCH; x <= spot.x + SEARCH; x++) for (let z = Math.floor(spot.z) - SEARCH; z <= spot.z + SEARCH; z++) for (let y = 0; y < TOP; y++) {
      const b = get(x, y, z);
      if (b !== ID.smokestack && b !== ID.boiler_vent) continue;
      (found[blocks[b].key] ??= []).push(flueDepth(get, x, y, z));
    }
    for (const [key, n] of Object.entries(want)) ok(`${id}: ${n} ${key}, each over a fire`, found[key]?.length === n && found[key].every(d => d > 0), JSON.stringify(found));
  }
}
