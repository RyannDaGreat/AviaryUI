// A tall plant stalk (bamboo, corn) falls from the broken cell up: break the base and the whole stalk above goes (each piece drops, as a cactus does);
// break a middle piece and only the pieces above it go. Same support rule as the cactus (support.js). Run: node tests/stalk_collapse.mjs   Exit code 1 when a check fails.
import {Sim} from "../src/game/sim.js";
import {ID, blocks} from "../src/game/blocks.js";

/** Game seconds the sim runs after a break: a piece falls per tick, so a stalk of 12 needs well under this. */
const RUN_SECONDS = 3, STEP = 1 / 20, STALK_HEIGHT = 6;

/** Command (allocates). A world of a stone floor at y 0 and air above, with the cells given as [x, y, z, id]. */
function tinyWorld(cells) {
  const map = new Map(cells.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
  return {
    getBlock: (x, y, z) => map.get(`${x},${y},${z}`) ?? (y <= 0 ? ID.stone : 0),
    setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); map.set(`${x},${y},${z}`, id); return old; },
  };
}

/** Command. Builds a stalk of `pieces` ([id] from y 1 up), breaks the piece at height `breakY` as the player would (sim.set to air), runs the sim; returns the world and the dropped [y, id] list. */
function breakAt(pieces, breakY) {
  const world = tinyWorld(pieces.map((id, i) => [0, i + 1, 0, id])), drops = [];
  const sim = new Sim(world, {onBreak: (x, y, z, id) => drops.push([y, id]), sound: () => {}, landed: () => {}, quench: () => {}});
  sim.set(0, breakY, 0, 0);
  for (let t = 0; t < RUN_SECONDS; t += STEP) sim.update(STEP);
  return {world, drops};
}

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const column = (world, n) => Array.from({length: n}, (_, i) => blocks[world.getBlock(0, i + 1, 0)].key).join(",");

const bamboo = Array(STALK_HEIGHT).fill(ID.bamboo);
{
  const {world, drops} = breakAt(bamboo, 1);
  check("bamboo: break the base, the whole stalk above is gone", column(world, STALK_HEIGHT) === "air,".repeat(STALK_HEIGHT - 1) + "air", column(world, STALK_HEIGHT));
  check("bamboo: every piece above the base drops", drops.length === STALK_HEIGHT - 1, `${drops.length} drops`);
}
{
  const {world, drops} = breakAt(bamboo, 3);
  const left = column(world, STALK_HEIGHT);
  check("bamboo: break the middle, only the pieces above go", left === "bamboo,bamboo,air,air,air,air", left);
  check("bamboo: the pieces above the middle drop", drops.length === STALK_HEIGHT - 3, `${drops.length} drops`);
}
{
  const {world} = breakAt(bamboo, STALK_HEIGHT);
  check("bamboo: break the top, the rest stays", column(world, STALK_HEIGHT) === "bamboo,".repeat(STALK_HEIGHT - 1) + "air", column(world, STALK_HEIGHT));
}
{
  const {world, drops} = breakAt([ID.corn_stalk, ID.corn_top], 1);
  check("corn: break the stalk, the top comes down with it", column(world, 2) === "air,air" && drops.length === 1, `${column(world, 2)}, ${drops.length} drops`);
}
{
  const {world} = breakAt([ID.spikepost, ID.spikepost, ID.spikepost], 1);
  check("cactus (reference): break the base, the rest is gone", column(world, 3) === "air,air,air", column(world, 3));
}
if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
