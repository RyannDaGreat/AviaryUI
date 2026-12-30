// Felling (src/game/nature/felling.js, fellrun.js): which blocks a cut log severs from the ground, which way and how far the tree tips, and that after it has landed every block is
// accounted for (a log is a log item, none floats, none is lost). Hand-made trees on a tiny world in memory. Run: node tests/felling.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {rulesOf, severedTree, fallDir, hingeOf, tipLimit, tipAngle, tipSeconds, rotateAbout, liftToFree, QUARTER_TURN, MAX_BLOCKS} from "../src/game/nature/felling.js";
import {Felling} from "../src/game/nature/fellrun.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const rules = rulesOf(blocks);
const key = (x, y, z) => `${x},${y},${z}`;

/** Command (allocates). A world of a dirt floor (y <= 0) and air above, with cells [x, y, z, id] added. */
function tinyWorld(cells) {
  const map = new Map(cells.map(([x, y, z, id]) => [key(x, y, z), id]));
  return {
    map,
    getBlock: (x, y, z) => map.get(key(x, y, z)) ?? (y <= 0 ? ID.dirt : 0),
    setBlock(x, y, z, id) { const old = this.getBlock(x, y, z); map.set(key(x, y, z), id); return old; },
  };
}
/** Pure function. The cells of a trunk of `h` logs at (x, z) from y = 1 with a ball of leaves of radius r round the top log. */
const treeCells = (x, z, h, r = 1) => {
  const cells = [];
  for (let y = 1; y <= h; y++) cells.push([x, y, z, ID.oak_log]);
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) if (dx * dx + dy * dy + dz * dz <= r * r + 1 && !(dx === 0 && dz === 0 && dy <= 0)) cells.push([x + dx, h + dy, z + dz, ID.oak_leaves]);
  return cells;
};
/** Command. Cut the log at a cell the way the player does (the block goes) and ask what comes down. */
function cutAt(world, cell) { world.setBlock(...cell, 0); return severedTree((x, y, z) => world.getBlock(x, y, z), cell, rules); }

// doc examples
{
  const {fellsOnBreak} = await import("../src/game/blockwork.js"), {items, ITEM} = await import("../src/game/items.js");
  check("fellsOnBreak: a log with an axe fells; bare hands, a pick, or another block do not", fellsOnBreak(blocks[ID.oak_log], items[ITEM.iron_hatchet]) && !fellsOnBreak(blocks[ID.oak_log], null) && !fellsOnBreak(blocks[ID.oak_log], items[ITEM.iron_pickaxe]) && !fellsOnBreak(blocks[ID.stone], items[ITEM.iron_hatchet]) && !fellsOnBreak(blocks[ID.oak_planks], items[ITEM.iron_hatchet]));
}
check("rulesOf: a standing log is a log, a lying one and planks are not; planks hold", rules.isLog(ID.oak_log) && !rules.isLog(ID.fallen_oak_x) && !rules.isLog(ID.oak_planks) && rules.isHolder(ID.oak_planks) && rules.isLeaf(ID.oak_leaves));
check("fallDir: away from the cutter", JSON.stringify(fallDir([10, 5, 10], [8.5, 10.5])) === "[1,0]" && JSON.stringify(fallDir([10, 5, 10], [10.5, 14])) === "[0,-1]");
check("rotateAbout: a quarter turn lays a standing block on its side away from the hinge", rotateAbout([0.5, 2.5, 0.5], [1, 1, 0.5], [1, 0], QUARTER_TURN).map(v => +v.toFixed(3)).join() === "2.5,1.5,0.5");
check("tipSeconds and tipAngle agree: the tree is flat at the end of its time, slow at first", Math.abs(tipSeconds(9, QUARTER_TURN) - 3.25) < 1e-9 && Math.abs(tipAngle(3.25, 9, QUARTER_TURN) - QUARTER_TURN) < 1e-9 && tipAngle(0.2, 9, QUARTER_TURN) === 0 && tipAngle(1.5, 9, QUARTER_TURN) < QUARTER_TURN / 2);
check("liftToFree", liftToFree((x, y) => y < 3, [4, 1, 4]).join() === "4,3,4");

// a tree cut at its foot: every log above and the crown come down
{
  const w = tinyWorld(treeCells(0, 0, 5)), total = [...w.map.values()].length, r = cutAt(w, [0, 1, 0]);
  check("foot cut: the 4 logs above the cut and the whole crown are severed", r.logs?.length === 4 && r.leaves.length === treeCells(0, 0, 5).filter(c => c[3] === ID.oak_leaves).length, JSON.stringify(r.why ?? [r.logs.length, r.leaves.length]));
  check("foot cut: nothing but the tree is named", r.logs.every(([x, y, z]) => w.getBlock(x, y, z) === ID.oak_log) && r.leaves.every(([x, y, z]) => w.getBlock(x, y, z) === ID.oak_leaves) && total > 0);
}
// cut in the middle: the lower logs are a stump
{
  const w = tinyWorld(treeCells(0, 0, 6)), r = cutAt(w, [0, 3, 0]);
  check("middle cut: only the logs above the cut fall, the stump below stays", r.logs?.length === 3 && r.logs.every(p => p[1] > 3), JSON.stringify(r.why ?? r.logs));
}
// a fat trunk (2 x 2): one cut leaves the other three standing; the fourth brings it down
{
  const cells = [];
  for (let y = 1; y <= 5; y++) for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) cells.push([x, y, z, ID.oak_log]);
  for (let x = -1; x <= 2; x++) for (let z = -1; z <= 2; z++) cells.push([x, 6, z, ID.oak_leaves]);
  const w = tinyWorld(cells);
  const a = cutAt(w, [0, 1, 0]), b = cutAt(w, [1, 1, 0]), c = cutAt(w, [0, 1, 1]), d = cutAt(w, [1, 1, 1]);
  check("fat trunk: three cuts are held by the logs still on the ground, the fourth severs it", a.why === "held" && b.why === "held" && c.why === "held" && d.logs?.length === 16, [a.why, b.why, c.why, d.why ?? d.logs.length].join());
}
// a branch: cutting it takes the branch and its leaves, not the trunk
{
  const cells = treeCells(0, 0, 6, 1);
  for (let x = 1; x <= 3; x++) cells.push([x, 4, 0, ID.oak_log]);
  cells.push([4, 4, 0, ID.oak_leaves], [4, 5, 0, ID.oak_leaves], [3, 5, 0, ID.oak_leaves]);
  const w = tinyWorld(cells), r = cutAt(w, [1, 4, 0]);
  check("branch cut: the two logs beyond the cut and the leaves at its tip come down, the trunk stays", r.logs?.length === 2 && r.logs.every(p => p[0] >= 2) && r.leaves.length >= 3 && r.leaves.every(p => p[0] >= 2), JSON.stringify(r.why ?? [r.logs.length, r.leaves.length]));
}
// a log house and a bare log pile are never trees
{
  const cells = [];
  for (let y = 1; y <= 3; y++) for (const [x, z] of [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]]) cells.push([x, y, z, ID.oak_log]);
  for (let x = 0; x <= 2; x++) for (let z = 0; z <= 2; z++) cells.push([x, 4, z, ID.oak_planks]);
  const w = tinyWorld(cells);
  check("log house: a log cut from its wall brings nothing down", ["held", "built", "no leaves"].includes(cutAt(w, [1, 1, 0]).why), cutAt(w, [1, 1, 0]).why);
  const w2 = tinyWorld([[0, 1, 0, ID.oak_log], [0, 2, 0, ID.oak_log], [0, 3, 0, ID.oak_log]]);
  check("a trunk with no leaves is not a tree (a bare stack of logs)", cutAt(w2, [0, 1, 0]).why === "no leaves");
  const w3 = tinyWorld([...treeCells(0, 0, 4), [1, 2, 0, ID.oak_planks]]);
  check("a tree whose trunk touches something built does not fall", cutAt(w3, [0, 1, 0]).why === "built");
  check("no log near the cut: nothing", cutAt(tinyWorld([]), [5, 5, 5]).why === "no logs");
}
// two trees side by side: the crown of the neighbour stays
{
  const w = tinyWorld([...treeCells(0, 0, 5, 2), ...treeCells(4, 0, 5, 2)]), mine = new Set(treeCells(0, 0, 5, 2).filter(c => c[3] === ID.oak_leaves).map(c => key(...c.slice(0, 3))));
  const r = cutAt(w, [0, 1, 0]);
  const taken = r.leaves.filter(p => !mine.has(key(...p))).length, shared = r.leaves.filter(p => p[0] >= 2).length;
  check("two crowns that touch: the leaves nearer the other tree's logs stay with it", r.logs?.length === 4 && taken === 0 && shared < r.leaves.length, `leaves ${r.leaves.length}, at the neighbour's side ${shared}`);
  check("the neighbour keeps its logs and every leaf nearest its logs", [...w.map.entries()].filter(([k, id]) => id === ID.oak_log && +k.split(",")[0] === 4).length === 5);
}
// the tipping: free ground lies flat; a wall stops it; the farther log decides
{
  const logs = [[0, 2, 0], [0, 3, 0], [0, 4, 0], [0, 5, 0]], hinge = hingeOf([0, 1, 0], [1, 0]);
  const free = tipLimit(logs, hinge, [1, 0], () => false);
  check("free fall: the trunk lies flat", free.angle === QUARTER_TURN && !free.hit);
  const wall = tipLimit(logs, hinge, [1, 0], (x, y) => x >= 3 && y >= 1);
  check("a wall in the way stops the tree before it lies down, and it reports the hit", wall.hit && wall.angle > 0 && wall.angle < QUARTER_TURN, `angle ${wall.angle.toFixed(2)}`);
  const ground = tipLimit(logs, hinge, [1, 0], (x, y) => y <= 0);
  check("the ground is not in the way when the stump is level with the land", !ground.hit);
  const hill = tipLimit(logs, hinge, [1, 0], (x, y) => y <= (x >= 2 ? 1 : 0));
  check("a rise of ground under the trunk stops it early", hill.hit && hill.angle < QUARTER_TURN);
  check("the lying trunk's cells are level with the cut cell, running away from the stump", logs.map(p => rotateAbout([p[0] + 0.5, p[1] + 0.5, p[2] + 0.5], hinge, [1, 0], QUARTER_TURN).map(Math.floor).join()).join(" ") === "2,1,0 3,1,0 4,1,0 5,1,0");
}
// size bound: a set of logs larger than MAX_BLOCKS is left alone, and said so
{
  const cells = [];
  for (let x = 0; x <= MAX_BLOCKS + 2; x++) cells.push([x, 8, 0, ID.oak_log]);
  const r = cutAt(tinyWorld(cells), [0, 8, 0]);
  check("a log line longer than MAX_BLOCKS: left as an ordinary break ('too big')", r.why === "too big");
}

// after the fall: the Felling class on a stub game. The tree leaves the world at the cut, nothing is dropped before it lands, and after it has landed
// the item counts are the blocks removed (every log one log; leaves each by dropBlock's own chance, here counted as calls).
{
  const w = tinyWorld(treeCells(0, 0, 6, 2)), calls = [], sounds = [], removed = [];
  const g = {
    world: w, sim: {set: (x, y, z, id) => { removed.push(w.getBlock(x, y, z)); w.setBlock(x, y, z, id); }}, player: {mode: "survival"}, particles: {add() {}},
    renderer: {scene: {add() {}, remove() {}}, tileData: null, origin: [0, 0, 0]},
    sound: (name, ...rest) => sounds.push(name), dropBlock: (x, y, z, id) => calls.push([x, y, z, id]),
  };
  const fell = new Felling(g); fell.meshesOf = () => []; fell.group = {add() {}, remove() {}};
  const logsBefore = [...w.map.values()].filter(id => id === ID.oak_log).length, leavesBefore = [...w.map.values()].filter(id => id === ID.oak_leaves).length;
  w.setBlock(0, 1, 0, 0);
  const r = fell.cut(0, 1, 0, [-3, 0.5]);
  check("cut: reports 5 logs and the crown, and a time to land", r.logs === 5 && r.leaves === leavesBefore && r.seconds > 0, JSON.stringify(r));
  check("cut: the tree is out of the world at once (no log above the stump, no leaf)", [...w.map.values()].filter(id => id === ID.oak_log || id === ID.oak_leaves).length === 0 && removed.length === 5 + leavesBefore);
  check("cut: the creak and crash start, the crack is heard", sounds.includes("town_tree_fall") && sounds.includes("break_wood"));
  fell.update(r.seconds / 2);
  check("half way: still tipping, no item yet", fell.trees.length === 1 && calls.length === 0);
  fell.update(r.seconds);
  const logItems = calls.filter(c => c[3] === ID.oak_log), leafItems = calls.filter(c => c[3] === ID.oak_leaves);
  check("landed: items equal blocks removed (5 logs, every leaf asks for its drop)", fell.trees.length === 0 && logItems.length === 5 && leafItems.length === leavesBefore && logsBefore - 1 === logItems.length);
  const blockedAt = (x, y, z) => w.getBlock(x, y, z) > 0;
  check("landed: no item starts below the top of the stump (the crown's leaves tipped past the ground's plane)", calls.every(c => c[1] >= 1), JSON.stringify(calls.filter(c => c[1] < 1)));
  check("landed: no item starts inside a block, and the trunk lies east of the stump (away from the cutter)", calls.every(c => !blockedAt(c[0], c[1], c[2])) && logItems.every(c => c[0] >= 1 && c[1] <= 2), JSON.stringify(logItems));
}
// creative mode: the tree falls, no drops
{
  const w = tinyWorld(treeCells(0, 0, 4, 1)), calls = [];
  const g = {world: w, sim: {set: (x, y, z, id) => w.setBlock(x, y, z, id)}, player: {mode: "creative"}, particles: {add() {}}, renderer: {scene: {add() {}, remove() {}}, tileData: null, origin: [0, 0, 0]}, sound() {}, dropBlock: (...a) => calls.push(a)};
  const fell = new Felling(g); fell.meshesOf = () => []; fell.group = {add() {}, remove() {}};
  w.setBlock(0, 1, 0, 0); const r = fell.cut(0, 1, 0, [0.5, 5]); fell.update(r.seconds + 1);
  check("creative: the tree comes down and nothing is dropped", calls.length === 0 && fell.trees.length === 0);
}
// a tree beside a wall: it stops at the wall, never breaks it
{
  const wall = [];
  for (let y = 1; y <= 8; y++) for (let z = -3; z <= 3; z++) wall.push([3, y, z, ID.stone]);
  const w = tinyWorld([...treeCells(0, 0, 7, 1), ...wall]), calls = [];
  const g = {world: w, sim: {set: (x, y, z, id) => w.setBlock(x, y, z, id)}, player: {mode: "survival"}, particles: {add() {}}, renderer: {scene: {add() {}, remove() {}}, tileData: null, origin: [0, 0, 0]}, sound() {}, dropBlock: (...a) => calls.push(a)};
  const fell = new Felling(g); fell.meshesOf = () => []; fell.group = {add() {}, remove() {}};
  w.setBlock(0, 1, 0, 0); const r = fell.cut(0, 1, 0, [-2, 0.5]); fell.update(r.seconds + 1);
  check("a wall in the fall: the tree stops against it, the wall is untouched, every log still becomes an item", [...w.map.values()].filter(id => id === ID.stone).length === wall.length && calls.filter(c => c[3] === ID.oak_log).length === 6 && fell.trees.length === 0, `tip ${(fell.trees.length, r.seconds.toFixed(2))} s`);
}
// the real trees of the generator: cut every log of the lowest row (a fat trunk has several) and the tree comes down whole: every log joined to that row above it, none left standing
{
  const {buildTree} = await import("../src/game/trees.js"), {rng} = await import("../src/game/noise.js");
  /** Pure function. The logs joined (26 neighbours) to a set of logs, not counting the set. */
  const joined = (logs, row) => {
    const rowKeys = new Set(row.map(p => key(...p))), have = new Set(logs.map(p => key(...p))), seen = new Set(rowKeys), queue = [...row], out = [];
    while (queue.length) {
      const [x, y, z] = queue.pop();
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const k = key(x + dx, y + dy, z + dz);
        if (have.has(k) && !seen.has(k)) { seen.add(k); out.push([x + dx, y + dy, z + dz]); queue.push([x + dx, y + dy, z + dz]); }
      }
    }
    return out;
  };
  for (const kind of ["oak", "pine", "cloud", "willow", "maple", "redwood", "spruce", "acacia", "cherry", "baobab", "cypress", "palm"]) {
    let tested = 0, gaps = 0; const bad = [];
    for (let seed = 1; seed <= 40; seed++) {
      const cells = buildTree(kind, rng(seed * 7919), {tint: 0.5, autumn: 0, open: false}), map = [];
      for (const [dx, dy, dz, id] of cells) map.push([dx + 30, dy + 1, dz + 30, id]);
      const w = tinyWorld(map), logs = [...w.map.entries()].filter(([k, id]) => rules.isLog(id)).map(([k]) => k.split(",").map(Number));
      if (!logs.length) continue;
      const low = Math.min(...logs.map(p => p[1])), row = logs.filter(p => p[1] === low), everyJoined = joined(logs, row), expected = everyJoined.filter(p => p[1] >= low + 2); /* root knees on the ground (cypress) are not the tree */
      tested++; if (everyJoined.length < logs.length - row.length) gaps++;
      let result = null;
      for (const p of row) { const r = cutAt(w, p); if (!r.why) { result = r; break; } }
      if (!result?.logs) { bad.push(`${kind} ${seed}: ${result?.why ?? "never severed"}`); continue; }
      const got = new Set(result.logs.map(p => key(...p))); if (!expected.every(p => got.has(key(...p)))) bad.push(`${kind} ${seed}: ${expected.filter(p => !got.has(key(...p))).length} of ${expected.length} joined logs stayed`);
    }
    check(`generated ${kind}: cutting the foot severs every log joined above it (${tested} trees)`, bad.length === 0 && tested > 0, bad.slice(0, 3).join(" | "));
    if (gaps) console.log(`info: ${gaps} of ${tested} generated ${kind} trees have a log set with a gap in the trunk (a part not joined to the foot; generator quirk, those parts hang in the air before any cut)`);
  }
}

// clearing ground (fellwork.js): the plan for a lot with two trees, a boulder, a flower and a tree that would fall on a house; done through a stub of the villager layer
// (breakBlock = what the player's break does, then fellAfter) until the lot is clear.
{
  const {footOf, bestFall, obstaclesIn} = await import("../src/game/nature/fellwork.js");
  const house = []; // a wall of planks east of the lot, two blocks from the second tree
  for (let y = 1; y <= 6; y++) for (let z = 4; z <= 12; z++) house.push([12, y, z, ID.oak_planks]);
  const cells = [...treeCells(2, 2, 5, 2), ...treeCells(9, 8, 5, 2), [5, 1, 5, ID.stone], [5, 2, 5, ID.stone], [6, 1, 6, ID.flower_red ?? ID.grass_short]];
  const w = tinyWorld([...cells, ...house]), get = (x, y, z) => w.getBlock(x, y, z);
  const box = {x0: 0, z0: 0, x1: 11, z1: 11, floor: 1, top: 14}, isPlant = id => !!blocks[id].replaceable;
  const jobs = obstaclesIn(get, box, rules, isPlant);
  check("obstaclesIn: two trees (once each, by foot), then the other blocks highest first, no plant", jobs.filter(j => j.kind === "tree").length === 2 && jobs.slice(0, 2).every(j => j.kind === "tree") && jobs.filter(j => j.kind === "block" && get(...j.cell) === ID.stone).map(j => j.cell[1]).join() === "2,1" && jobs.filter(j => j.kind === "block").every((j, i, all) => i === 0 || all[i - 1].cell[1] >= j.cell[1]) && !jobs.some(j => j.kind === "block" && j.cell.join() === "6,1,6"), JSON.stringify(jobs.map(j => j.kind === "tree" ? j.foot : j.cell)).slice(0, 200));
  check("footOf: a thin trunk's foot is its lowest log, from any log of it", footOf(get, [2, 4, 2], rules).join() === "2,1,2");
  const stops = (x, y, z) => { const id = get(x, y, z); return id > 0 && blocks[id].solid !== false && !blocks[id].liquid && !rules.isLeaf(id); };
  const fall = bestFall(get, footOf(get, [9, 3, 8], rules), rules, stops);
  check("bestFall: the tree beside the house falls away from the wall (west, not east)", fall.dir?.[0] === -1 && fall.angle === QUARTER_TURN, JSON.stringify(fall));
  const open = bestFall(get, footOf(get, [2, 3, 2], rules), rules, stops);
  check("bestFall: the tree in the open falls the first free way and its cutter stands behind it", open.angle === QUARTER_TURN && open.stand.join() === [2 + 0.5 - open.dir[0], 2 + 0.5 - open.dir[1]].join(), JSON.stringify(open));
  // the stub villager: breaks each job's cells with the same steps as the player's (the block goes, its drop is made, fellAfter fells), and walks to `stand`
  const drops = [], wood = [], g = {world: w, sim: {set: (x, y, z, id) => w.setBlock(x, y, z, id)}, player: {mode: "creative"}, particles: {add() {}}, renderer: {scene: {add() {}, remove() {}}, tileData: null, origin: [0, 0, 0]}, sound() {}, dropBlock: (x, y, z, id) => drops.push([x, y, z, id])};
  const fell = new Felling(g); fell.meshesOf = () => []; fell.group = {add() {}, remove() {}};
  let felled = 0, brokenBlocks = 0;
  const breakBlock = (cell, from) => { const id = w.getBlock(...cell); if (id <= 0) return; w.setBlock(...cell, 0); g.dropBlock(...cell, id); if (rules.isLog(id)) { const r = fell.cut(...cell, from, {drops: true}); if (r.logs) felled++; } else brokenBlocks++; };
  for (const job of jobs) {
    if (job.kind === "tree") { const f = bestFall(get, footOf(get, job.foot[0], rules), rules, stops); for (const cell of job.foot) breakBlock(cell, f.stand); }
    else breakBlock(job.cell, [job.cell[0] + 0.5, job.cell[2] + 0.5]);
  }
  fell.update(60);
  const left = [];
  for (let x = box.x0; x <= box.x1; x++) for (let z = box.z0; z <= box.z1; z++) for (let y = 1; y <= 14; y++) { const id = get(x, y, z); if (id > 0 && !isPlant(id)) left.push([x, y, z, blocks[id].key]); }
  check("clearing: the lot is clear (no log, leaf or stone left above the floor)", left.length === 0 && felled === 2, JSON.stringify(left.slice(0, 4)) + ` felled ${felled}`);
  check("clearing: the house was not touched", [...w.map.values()].filter(id => id === ID.oak_planks).length === house.length);
  const logs = drops.filter(d => d[3] === ID.oak_log).length, stones = drops.filter(d => d[3] === ID.stone).length;
  check("clearing: every log became an item once (10), both stones too", logs === 10 && stones === 2, `logs ${logs} stones ${stones}`);
  check("clearing: nothing is left floating (no tree block outside the lot, no fallen piece inside a wall)", [...w.map.entries()].every(([k, id]) => !(rules.isLog(id) || rules.isLeaf(id))), "");
}

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
