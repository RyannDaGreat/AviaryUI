/**
 * Demo test (Node, no DOM): every demo builds, runs 20 seconds without a crash, and has what its description promises.
 * Run from apps/burrow: `node tests/demos.mjs`. Exits 1 if a check failed.
 */
import {generateWorld} from "../src/game/world/gen/index.js";
import {DEMOS} from "../src/game/demos.js";
import {BOSSES} from "../src/game/data/bosses.js";
import {ITEM} from "../src/game/data/items.js";
import {DT} from "../src/game/consts.js";

const RUN_SECONDS = 20;
const TOWN_HOMES = 5;
const MIN_COINS = 1000;

let failed = 0;
/** Command. Print a check result; count failures. */
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
}

const generate = async options => generateWorld(options);
const games = {};
for (const demo of DEMOS) {
  const t0 = performance.now();
  const game = await demo.build({generate, onProgress: () => {}});
  const built = performance.now() - t0;
  for (let i = 0; i < RUN_SECONDS / DT; i++) game.update(DT);
  check(`${demo.key}: builds and runs ${RUN_SECONDS} s`, !game.player.dead, `build ${(built / 1000).toFixed(1)} s, y=${Math.round(game.player.y)}`);
  check(`${demo.key}: has a name and a description`, demo.name.length > 0 && demo.desc.length > 0);
  games[demo.key] = game;
}
check("at least four demos", DEMOS.length >= 4, `${DEMOS.length}`);

const base = games.base;
const TOWN_RADIUS = 60;  // tiles around the spawn column that belong to the town (the world also has abandoned cabins elsewhere)
const homes = base.npcManager.housing().filter(h => Math.abs(h.x - base.world.meta.spawn.x) < TOWN_RADIUS);
check("base: the five town houses are valid", homes.length === TOWN_HOMES && homes.every(h => h.valid), homes.map(h => h.reason ?? "ok").join("; "));
check("base: every house has a resident (more may move into free cabins)", base.npcs.length >= TOWN_HOMES && homes.every(h => h.npc), `${base.npcs.length} npcs`);
check("base: player has gear and coins", base.player.armor.every(Boolean) && base.player.coins >= MIN_COINS);
check("base: tier 3", base.tier() === 3, `tier ${base.tier()}`);

const arena = games.arena;
const beacon = ITEM.cogwork_beacon;
check("arena: holds the summon item", arena.player.inv.has("cogwork_beacon"));
check("arena: it is night", arena.isNight());
const summoned = arena.bosses.trySummon(beacon, arena.player);
check("arena: the beacon starts the Gearwright fight", summoned && arena.bosses.active, BOSSES.gearwright.name);
for (let i = 0; i < 10 / DT; i++) arena.update(DT);
check("arena: the fight runs for 10 s without a crash", !arena.player.dead || arena.bosses.hud() !== null);

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all demo checks passed");
