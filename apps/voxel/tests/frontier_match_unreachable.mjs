// Every villager whose body cannot reach the place the day sends them (a bed, a table, a work spot), in every town: the house lot, what the day wanted, the goal cell, the nearest standing cell the route search reached, and the blocks in the way.
// Run: node tests/frontier_match_unreachable.mjs [--sim v7] [--days 1]
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {ID} from "../src/game/blocks.js";

const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const simId = arg("sim", "v7"), days = Number(arg("days", 1));
const NAME = Object.fromEntries(Object.entries(ID).map(([k, v]) => [v, k]));
/** Blocks along the straight line between two cells that are in the body's way: at the standing height and the head height, every 0.5 block. Query. */
function inTheWay(world, from, to, y) {
  const seen = new Map(), n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.5);
  for (let i = 0; i <= n; i++) {
    const x = Math.floor(from[0] + (to[0] - from[0]) * i / Math.max(1, n)), z = Math.floor(from[1] + (to[1] - from[1]) * i / Math.max(1, n));
    for (const dy of [0, 1]) { const id = world.getBlock(x, y + dy, z); if (id > 0) seen.set(`${NAME[id] ?? id}@${x},${y + dy},${z}`, true); }
  }
  return [...seen.keys()];
}

const {sim} = makeSim(simId);
let total = 0, people = 0;
console.log(`UNREACHABLE PLACES (sim ${simId}, ${days} day): town | person | house lot (x0,z0 face) | what the day wanted | goal cell (x,z) | body stood (x,y,z) | nearest standing cell reached (x,y,z) | blocks between them (name@x,y,z)`);
for (const t of sim.snapshot().towns) {
  const head = makeHeadTown({simId, townId: t.id, sim});
  head.rt.clock = 1;
  runDays(head, days);
  people += head.entries.length;
  for (const ev of head.rt.events.filter(x => x.kind === "stuck")) {
    const e = head.entries.find(x => x.person.id === ev.actors[0]), lot = e?.places.homeLot, what = /\((.*)\)/.exec(ev.text)?.[1] ?? "?";
    const body = ev.at.body ?? ev.at.spot, goal = ev.at.goal ?? [body[0], body[2]], reach = ev.at.reach ?? [0, 0, 0], y = Math.floor(body[1]);
    const between = ev.at.reach ? inTheWay(head.world, [reach[0], reach[2]], goal, y) : [];
    console.log(`${head.town.name} | ${e?.person.name ?? ev.actors[0]} | ${lot ? `${lot.x0},${lot.z0} ${lot.face}` : "no house"} | ${what} | ${goal.map(v => v.toFixed(1)).join(",")} | ${body.map(v => v.toFixed(1)).join(",")} | ${reach.map(v => v.toFixed(1)).join(",")} | ${between.join(" ") || "nothing solid in a straight line (a wall or furniture edge the route cannot pass)"}`);
    total++;
  }
}
console.log(`${total} of ${people} villagers cannot get to where the day sends them.`);
