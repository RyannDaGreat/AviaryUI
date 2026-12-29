// Frontier woods (src/game/frontier/world/ woods.js, worksync.js, workview.js, workfx.js, workacts.js): what stands in a town's grove is a pure function of the sim's cumulative wood
// (trees felled monotone and exact after any jump, no tree floats), the watched woodcutters deepen the cut only on landed blows and never run ahead of the sim.
// Run: node tests/frontier_woods.mjs
import {SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {makeGround, idOf} from "../src/game/frontier/world/paint.js";
import {felledOf, strokesOf, stageOf, treeBlocks, footprint, workRing, paintTree, groveItems, standAt, UNITS_PER_TREE, STROKES_PER_TREE, STAGES, TREE_APART} from "../src/game/frontier/world/woods.js";
import {workShare, shownAmount, settleDone, CATCHUP_STROKES} from "../src/game/frontier/world/worksync.js";
import {fallAngle, fallingBoxes} from "../src/game/frontier/world/workfx.js";
import {WorkView} from "../src/game/frontier/world/workview.js";
import {roundOf} from "../src/game/frontier/world/workrounds.js";
import {woodcutterRound} from "../src/game/frontier/world/woodround.js";
import {roundTimeline, roundAt} from "../src/game/frontier/world/rounds.js";
import {poseOf2, CYCLE, CONTACTS} from "../src/game/frontier/world/activities.js";
import {checkPainted, describe} from "../src/game/frontier/world/sanity.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// doc examples
check(same(felledOf(15), {q: 2, frac: 0.5, strokes: 4}) && strokesOf(15) === 20, "felledOf and strokesOf examples");
check(["full", "logs", "stump", "shoot", "young", "full", "logs"].join() === [0, 1, 2, 4, 6, 8, 9].map(q => stageOf(0, 8, q)).join(), "stageOf examples (a plot is felled, stumps, shoots, grows young, is full again)");
console.log("info: workShare", workShare(0.01), workShare(0.9), workShare(0.2), workShare(0.3));
check(workShare(0.01) === 0 && Math.abs(workShare(0.9) - 1) < 1e-9 && Math.abs(workShare(0.2) - workShare(0.3)) < 1e-9, "workShare: 0 before work, 1 after, flat over the market");
check(shownAmount(10, 16, 0.5) === 13 && settleDone(3, 10, true) === 3 && settleDone(3, 10, false) === 10 && settleDone(3, 300, true) === 300 && settleDone(12, 10, true) === 10, "shownAmount and settleDone examples");
check(fallAngle(0) === 0 && Math.abs(fallAngle(1) - Math.PI / 2) < 1e-12 && fallAngle(0.5) < Math.PI / 4 && fallingBoxes(5, "#000").length === 4, "a felled tree tips slowly at first, to a quarter turn");

// stages: the tree being worked is always standing; each felled tree changes exactly one plot to "logs"
{
  let bad = 0, jumps = 0;
  for (let n = 4; n <= 14; n++) {
    for (let q = 0; q < 6 * n; q++) {
      if (stageOf(q % n, n, q) !== "full") bad++;
      const logs = Array.from({length: n}, (_, p) => stageOf(p, n, q)).filter(s => s === "logs").length;
      if (logs !== (q === 0 ? 0 : 1)) bad++;
      const was = Array.from({length: n}, (_, p) => stageOf(p, n, q)), now = Array.from({length: n}, (_, p) => stageOf(p, n, q + 1));
      if (now[q % n] !== "logs") bad++; // the plot being worked is the one that comes down
      jumps += now.filter((s, p) => s !== was[p]).length;
    }
  }
  check(bad === 0, `for 4..14 plots: the plot being worked is standing, exactly one plot holds fresh logs, the felled plot is the worked one (${bad} bad; ${jumps} stage changes)`);
}

for (const id of SIM_CHOICES) {
  const plan = PLANS[id], ground = makeGround(plan), G = ground.groves;
  check(G.length === plan.towns.length, `sim ${id}: every town has a grove (${G.map(g => g.trees.length).join(", ")} trees)`);
  const bad = [];
  for (const g of G) {
    const t = plan.towns.find(x => x.id === g.town);
    for (const tr of g.trees) {
      const cells = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]];
      if (cells.some(([dx, dz]) => ground.waterAt(tr.x + dx, tr.z + dz) || ground.road(tr.x + dx, tr.z + dz))) bad.push(["wet or road", t.name, tr.x, tr.z]);
      if (ground.nearTown(tr.x, tr.z).out <= 0) bad.push(["in a town", t.name, tr.x, tr.z]);
      if (g.trees.some(o => o !== tr && Math.max(Math.abs(o.x - tr.x), Math.abs(o.z - tr.z)) < TREE_APART)) bad.push(["crowns touch", t.name, tr.x, tr.z]);
    }
  }
  check(bad.length === 0, `sim ${id}: every tree is on dry land clear of roads and towns, crowns apart (${bad.length} bad${bad[0] ? " " + JSON.stringify(bad[0]) : ""})`);

  // nothing lies where a woodcutter stands: no tree's felled blocks touch another tree's ring
  const onRing = [];
  for (const g of G) for (const tr of g.trees) { const lying = new Set(treeBlocks(tr, "logs", ground.heightAt).map(([x, y, z]) => x + "," + y + "," + z)); for (const o of g.trees) if (o !== tr && workRing(o).some(k => lying.has(k))) onRing.push([tr.p, o.p]); }
  check(onRing.length === 0, `sim ${id}: no felled tree lies where a woodcutter stands at another (${onRing.length} bad)`);

  // the picture is a function of the amount: any order of jumps gives the same blocks as drawing the end state directly
  const base = g => { const m = new Map(); for (const tr of g.trees) paintTree((x, y, z, b) => m.set(`${x},${y},${z}`, b), tr, "full", ground.heightAt, idOf, false); return m; };
  const apply = (m, items, last) => { for (const it of items) if (last.get(it.id) !== it.sig) { it.paint((x, y, z, b) => (b ? m.set(`${x},${y},${z}`, b) : m.delete(`${x},${y},${z}`))); last.set(it.id, it.sig); } };
  let mismatch = 0;
  for (const g of G) {
    const path = [0, 1, 2, 3, 40, 41, 7, 1000, 1001, 1002, 5 * g.trees.length, 3, 999, 12345, 0];
    const m = base(g), last = new Map(g.trees.map(tr => [`tree:${g.town}:${tr.p}`, "full"]));
    for (const q of path) {
      apply(m, groveItems(g, q, null, ground.heightAt, idOf), last);
      const direct = base(g), l2 = new Map(g.trees.map(tr => [`tree:${g.town}:${tr.p}`, "full"]));
      apply(direct, groveItems(g, q, null, ground.heightAt, idOf), l2);
      if (!same([...m].sort(), [...direct].sort())) mismatch++;
    }
  }
  check(mismatch === 0, `sim ${id}: the grove blocks at any felled count are the same whatever amounts came before (jumps up and down; ${mismatch} differ)`);

  // nothing floats at any felled count
  let floating = 0, first = null;
  for (const g of G) for (const q of [0, 1, 2, 5, 9, 14, 40, 1000]) {
    const problems = checkPainted(put => { for (const tr of g.trees) paintTree(put, tr, "full", ground.heightAt, idOf, false); for (const it of groveItems(g, q, null, ground.heightAt, idOf)) it.paint(put); }, {groundTop: (x, z) => ground.heightAt(x, z)});
    floating += problems.length; first ??= problems[0] && describe(problems[0]);
  }
  check(floating === 0, `sim ${id}: nothing in any grove floats or overhangs at 8 felled counts (${floating} problems${first ? ": " + first : ""})`);
}

// WorkView with a stand-in runtime: exactness after jumps, strokes only on landed blows, never ahead of the sim
{
  const plan = PLANS.v7, ground = makeGround(plan), town = plan.towns[4], grove = ground.groves.find(g => g.town === town.id), n = grove.trees.length;
  const sounds = [], bursts = []; let items = [], clock = 0, tod = 0.15;
  const rt = {g: {renderer: {scene: {add() {}, remove() {}}, crackTextures: []}, player: {body: {x: 0, z: 0}}, particles: {burst: (...a) => bursts.push(a)}, sound: (...a) => sounds.push(a)},
    ground, live: {setWorks: i => { items = i; }}, avatars: {acts: {get now() { return clock; }, lightAt: () => 1}}, state: {people: {[town.id]: Array.from({length: 7}, () => ({job: "woodcutter"}))}}, timeOfDay: () => tod};
  const view = new WorkView(rt), stage = () => new Map(items.filter(i => i.id.startsWith(`tree:${town.id}:`)).map(i => [i.id, i.sig]));
  const snap = (day, wood) => ({day, towns: plan.towns.map(t => ({id: t.id, produced: {wood: t.id === town.id ? wood : 0}}))});
  const direct = q => new Map(groveItems(grove, q, null, ground.heightAt, idOf).map(i => [i.id, i.sig]));
  view.take(snap(1200, 10078)); view.update(0.1);
  check(view.town(town.id).done === strokesOf(10078) && same([...stage()], [...direct(felledOf(10078).q)]), `WorkView: the first snapshot shows exactly the trees ${felledOf(10078).q} felled (cut ${view.town(town.id).done})`);
  let prev = view.town(town.id).done, mono = true, exact = true;
  for (const [day, wood] of [[1260, 10500], [1500, 14000], [2400, 30000], [2401, 30010], [2500, 31000]]) {
    view.take(snap(day, wood)); tod = 0.9; clock += 10; view.update(0.1);
    const d = view.town(town.id).done; if (d < prev) mono = false; prev = d;
    if (d !== strokesOf(wood) || !same([...stage()], [...direct(felledOf(wood).q)])) exact = false;
  }
  check(mono && exact, "WorkView: after jumps of days, months and years (nobody watching) the cut and the trees felled are exactly the sim's amount, never going back");

  // one day acted out, watched: the next day's output is struck blow by blow
  view.take(snap(2501, 31030)); tod = 0.9; // prev 31000 -> cum 31030: 5 trees = 40 strokes at share 1 (too many to replay: CATCHUP_STROKES) so use a smaller day below
  view.update(0.1);
  const SL = () => (view.stationOf(town.id, 0).active ? 0 : 3); // a slot whose group is at the tree being cut
  const s = view.town(town.id), e = {person: {id: 7, job: "woodcutter"}, town: {id: town.id}};
  const startDone = s.done, smallDay = (day, add) => { view.take(snap(day, s.cum + add)); };
  smallDay(2502, 14); tod = 0.01; clock += 1; view.update(0.1); // a new day begins: share 0, nothing to strike yet
  check(s.target === s.done, "WorkView: at dawn the day's output has not been struck yet (target equals done)");
  tod = 0.5; clock += 1; view.seen(e, "fell"); view.update(0.1); // by the end of the day's work all 14 units (13 strokes) are called for
  view.take(snap(2502, s.cum)); // same day again: no change
  check(s.target - s.done === strokesOf(s.cum) - startDone, `WorkView: with a worker in sight the cut waits for blows (${s.target - s.done} strokes behind)`);
  const behind = s.target - s.done;
  view.woodcutterAt(7, town.id, SL()); clock += 0.01; // the worker starts a swing
  const w0 = view.woodcutterAt(7, town.id, SL());
  check(w0.act === "fell" && !w0.moving, "WorkView: a woodcutter whose town is behind the sim swings");
  let strokes = 0, fells = 0, over = false;
  for (let i = 0; i < behind + 5; i++) {
    const before = s.done; clock += 3.3; view.woodcutterAt(7, town.id, SL()); view.seen(e, "fell"); view.update(0.05); // each swing: lands one blow
    const fallsBefore = s.falling.size; view.impact(e, "fell", {body: {}});
    if (s.done === before + 1) strokes++; if (s.falling.size > fallsBefore) fells++; if (s.done > s.target) over = true;
    for (let k = 0; k < 40; k++) { clock += 0.1; view.seen(e, "fell"); view.update(0.05); } // the fall completes (the worker stays in sight)
  }
  check(strokes === behind && !over && s.done === s.target, `WorkView: each landed blow adds exactly one stroke (${strokes} of ${behind}), never past the sim's amount`);
  check(sounds.filter(x => x[0] === "town_tree_fall").length === fells && fells === Math.floor(s.done / STROKES_PER_TREE) - Math.floor(startDone / STROKES_PER_TREE), `WorkView: the town_tree_fall sound plays once for each tree that fell (${fells})`);
  check(s.falling.size === 0 && same([...stage()], [...direct(Math.floor(s.done / STROKES_PER_TREE))]), "WorkView: when the falling trees have landed the grove shows exactly the sim's felled trees");
  const lean = view.woodcutterAt(7, town.id, SL()); clock += 4; const lean2 = view.woodcutterAt(7, town.id, SL());
  check(lean2.act === "fell_wait" && !lean2.moving && lean.t >= 0, "WorkView: with nothing left to cut the woodcutter leans on the axe");
  tod = 0.5; view.take(snap(2900, s.cum + 100000)); clock += 1; view.seen(e, "fell"); view.update(0.1);
  check(s.done === strokesOf(s.cum) && s.target - startDone > CATCHUP_STROKES, "WorkView: a jump far past what blows could replay snaps to the sim even in sight");
  const tree = grove.trees[Math.floor(s.done / STROKES_PER_TREE) % n];
  for (const slot of [0, 1, 2]) { const {stand} = standAt(tree, slot), toStand = [stand[0] - tree.x - 0.5, stand[1] - tree.z - 0.5]; check(toStand[0] * tree.dir[0] + toStand[1] * tree.dir[1] <= 1e-9, `woodcutter slot ${slot} never stands where the tree falls`); }

  // a crew of 7: three at the tree being cut, three waiting at the next, who are already in place when it comes down
  { s.done = 8 * 400; // even q
    const at0 = [0, 1, 2, 3, 4, 5, 6].map(sl => view.stationOf(town.id, sl)), q0 = 400;
    check(at0.slice(0, 3).every(x => x.active && x.tree.p === q0 % n) && at0.slice(3, 6).every(x => !x.active && x.tree.p === (q0 + 1) % n), "a crew of 7: slots 0-2 stand at the tree being cut, slots 3-5 wait at the next");
    s.done = 8 * 401; // the tree came down
    const at1 = [0, 1, 2, 3, 4, 5, 6].map(sl => view.stationOf(town.id, sl));
    check(at1.slice(3, 6).every((x, i) => x.active && x.tree.p === at0[3 + i].tree.p && same(x.stand, at0[3 + i].stand)) && at1.slice(0, 3).every(x => !x.active && x.tree.p === (q0 + 2) % n), "when the tree comes down the waiting group is already in place and takes over; the others go to the tree after");
    s.done = strokesOf(s.cum); }
  // the round: a live step follows the view; the act has contacts and poses
  const round = roundOf({job: "woodcutter", id: 7}, 0, {fish: null, wood: {grove, view}}), tl = roundTimeline(round.morning, [0, 0], (a, b) => [b]);
  const at = roundAt(tl, 1e4); // far into the stretch: on the live step
  check(round.carryOut === null && ["fell", "fell_wait", null].includes(roundAt(tl, tl.segs.filter(x => x.kind === "walk").reduce((a, x) => a + x.seconds, 0) + 1).act), "a woodcutter's round is one live step (no carried goods)");
  check(roundOf({job: "woodcutter", id: 7}, 0, {fish: null, wood: null}) === null && roundOf({job: "smith", id: 1}, 0, {fish: null, wood: {grove, view}}) === null, "a town without a grove or another job has no wood round");
  check(CYCLE.fell === 3.2 && CONTACTS.fell[0][0] === 0.64 && poseOf2("fell_wait", 1).show.join() === "axe" && Math.abs(poseOf2("fell", 0.64 * 3.2).armR[0] - 2) < 1e-3 && poseOf2("fell", 0.5 * 3.2).armR[0] > poseOf2("fell", 0.64 * 3.2).armR[0], "fell: a 3.2 s swing, the axe wound up over the shoulder, the blow at 0.64 of it with the arms at 2 rad, the lean pose holds the axe");
}

// cost: the per-frame update of 7 towns, and the block edits of one tree falling
{
  const plan = PLANS.v7, ground = makeGround(plan), grove = ground.groves[0];
  let puts = 0; const count = (x, y, z, b) => { puts++; };
  const it = groveItems(grove, 3, null, ground.heightAt, idOf).filter(i => i.sig !== "full");
  it.forEach(i => i.paint(count));
  console.log(`info: one tree coming down repaints ${Math.round(puts / it.length)} blocks (${it.length} plots differ at q=3, ${puts} writes)`);
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
