// The miner on scripted mines, headless on the real block table: chasms of 3, 5 and 9, a 12-block drop, lava and water pockets, gravel, a dead end, torches broken.
// Run: node tests/mining_scenarios.mjs   Exit code 1 on a failure. Every number in mining/ is invented, not approved by owner.
import {ID, blocks} from "../src/game/blocks.js";
import {StandInActor} from "../src/game/frontier/world/mining/standin.js";
import {runMiner, KIT} from "../src/game/frontier/world/mining/miner.js";
import * as S from "../src/game/frontier/world/mining/scenarios.js";
const F = S.FLOOR;

let failed = 0;
const check = (ok, label, extra = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, extra); };
const ORE_ITEMS = ["copper_lump", "gold_nugget", "silver_lump"];
const isOre = id => id === ID.copper_ore || id === ID.gold_ore || id === ID.silver_ore;
const DEPOT = () => new Map([["torch", 64], ["ladder", 32], ["oak_planks", 40]]);
const HOUR = 3600;
/** Command. Breaks every torch (floor or wall) in the test mine: someone has been through with a pick. */
const breakAllTorches = world => { for (let x = -2; x <= 45; x++) for (let y = F - 1; y <= F + 2; y++) for (let z = -10; z <= 10; z++) if (blocks[world.getBlock(x, y, z)]?.light === 14) world.setBlock(x, y, z, 0); };

/** Runs a scenario; returns the result with the world's counters. */
function run(sc, o = {}) {
  const actor = new StandInActor(sc.world, {});
  const r = runMiner(sc.world, actor, sc.door, {isOre, oreItem: ORE_ITEMS, want: 1, maxSeconds: HOUR, seed: 1, dir: 0, depot: DEPOT(), ...o});
  return {...r, actor, copper: ORE_ITEMS.reduce((s, i) => s + (r.heap.get(i) ?? 0), 0), ev: r.events.filter(e => e.what !== "start" && e.what !== "end").map(e => e.what)};
}
const report = (name, r) => console.log(`     ${name}: ended ${r.ended}, ${Math.round(r.seconds)} s, ore home ${r.copper}, fell ${r.fell}, planks used ${r.world.placed.get("oak_planks") ?? 0}, ladders ${r.world.placed.get("ladder") ?? 0}, torches ${r.world.placed.get("torch") ?? 0}, hits ${r.world.hits.length}`);

for (const w of [3, 5, 9]) {
  const r = run(S.chasm(w)); report(`chasm ${w}`, r);
  check(r.ended === "done" && r.copper === 1, `(a) chasm ${w} wide: bridges, crosses, mines the ore, brings it home`);
  check((r.world.placed.get("oak_planks") ?? 0) >= w && r.fell === 0, `(a) chasm ${w}: at least ${w} blocks laid and no fall`);
  check(r.pos.x === 0, `(a) chasm ${w}: back at the door`);
}
{
  const r = run(S.drop(12)); report("drop 12", r);
  check(r.ended === "done" && r.heap.get("gold_nugget") >= 1, "(b) 12-block drop: sees the gold from the lip, down by ladders, ore out, back up");
  check(r.fell === 0 && (r.world.placed.get("ladder") ?? 0) >= 1, "(b) drop 12: no fall, ladders placed");
}
for (const [name, id] of [["lava", ID.lava_8], ["water", ID.water_8]]) {
  const r = run(S.pocket(id)); report(`${name} pocket`, r);
  check(r.ended === "done" && r.copper === 1, `(c) ore behind a ${name} pocket: gets it`);
  const liquidLeft = [15, 16, 17].every(x => [F, F + 1].every(y => r.world.getBlock(x, y, 0) === id));
  check(liquidLeft && r.fell === 0 && r.world.hits.length === 0, `(c) ${name} pocket: liquid untouched, nothing flooded, no fall`);
}
{
  const r = run(S.gravelRoof()); report("gravel", r);
  check(r.ended === "done" && r.copper === 1, "(d) ore under gravel: taken from the side");
  check(r.world.hits.length === 0, "(d) gravel: no gravel fell on the miner");
}
{
  const r = run(S.deadEnd()); report("dead end", r);
  check(r.ended === "done" && r.copper === 1, "(e) dead end: prospects on and finds the ore");
}
{ // light: torches broken behind the miner
  const sc = S.longGallery(); let broke = false;
  const tick = (pos, world) => { if (!broke && pos.x >= 14) { broke = true; breakAllTorches(world); } };
  const actor = new StandInActor(sc.world, {}), lightAtBreaks = [], breakBlock = actor.breakBlock.bind(actor);
  actor.breakBlock = cell => { lightAtBreaks.push(sc.world.miner ? sc.world.lightAt(sc.world.miner.x, sc.world.miner.y, sc.world.miner.z) : 15); return breakBlock(cell); };
  const r = runMiner(sc.world, actor, sc.door, {isOre, oreItem: ORE_ITEMS, want: 1, maxSeconds: HOUR, seed: 1, dir: 0, depot: DEPOT(), tick});
  report("torches broken, with spare torches", {...r, copper: r.heap.get("copper_lump") ?? 0});
  check(broke && r.events.some(e => e.what === "dark") && r.events.some(e => e.what === "relit"), "light: torches broken behind it, it notices the dark and relights");
  check(lightAtBreaks.every(l => l >= 3), "light: it broke no block while the light at its feet was below 3");
}
{ // no torches left: must not dig on
  const sc = S.longGallery(); let broke = false;
  const tick = (pos, world) => { if (!broke && pos.x >= 14) { broke = true; breakAllTorches(world); } };
  const actor = new StandInActor(sc.world, {}), counts = [];
  const tick2 = (pos, world, t) => { tick(pos, world, t); if (broke) actor.items.set("torch", 0); }; // the spare torches are gone as well
  const breakBlock = actor.breakBlock.bind(actor); actor.breakBlock = c => { counts.push(sc.world.miner ? sc.world.lightAt(sc.world.miner.x, sc.world.miner.y, sc.world.miner.z) : 15); return breakBlock(c); };
  const r = runMiner(sc.world, actor, sc.door, {isOre, oreItem: ORE_ITEMS, want: 1, maxSeconds: HOUR, seed: 1, dir: 0, depot: DEPOT(), tick: tick2});
  console.log(`     no torches: ended ${r.ended}`);
  check(/dark/.test(r.ended) && counts.every(l => l >= 3), "light: with no torch to relight, it stops in the dark and digs nothing there");
}
console.log(failed ? `${failed} FAILED` : "all passed"); process.exit(failed ? 1 : 0);
