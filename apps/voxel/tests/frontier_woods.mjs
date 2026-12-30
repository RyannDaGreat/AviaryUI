// Frontier woods (src/game/frontier/world/ woods.js, worksync.js, workview.js, workfx.js, workacts.js): what stands in a town's grove is a pure function of the sim's cumulative wood
// (trees felled monotone and exact after any jump, no tree floats), the watched woodcutters deepen the cut only on landed blows and never run ahead of the sim.
// Run: node tests/frontier_woods.mjs
import {SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {makeGround, idOf} from "../src/game/frontier/world/paint.js";
import {haulTarget, felledOf, strokesOf, stageOf, treeBlocks, footprint, workRing, paintTree, groveItems, standAt, UNITS_PER_TREE, STROKES_PER_TREE, STAGES, TREE_APART} from "../src/game/frontier/world/woods.js";
import {workShare, shownAmount, settleDone, CATCHUP_STROKES} from "../src/game/frontier/world/worksync.js";
import {fallAngle, fallingBlocks, fallenAt, FALL_SECONDS} from "../src/game/frontier/world/workfx.js";
import {fellPose, leanPose, WORK_CYCLE} from "../src/game/frontier/world/workacts.js";
import {treeFallPlay, TREE_CRASH_AT} from "../src/game/sfx/town.js";
import {TILE_SIZE} from "../src/game/textures.js";
/** Tile layers of the stand-in renderer texture data (more than any block face uses; the test draws no pixels). */
const TILE_LAYERS_STAND_IN = 4096;
import {WorkView} from "../src/game/frontier/world/workview.js";
import {roundOf} from "../src/game/frontier/world/workrounds.js";
import {woodcutterRound} from "../src/game/frontier/world/woodround.js";
import {roundTimeline, roundAt} from "../src/game/frontier/world/rounds.js";
import {eventsBetween, runOf} from "../src/game/frontier/world/rigplan.js";
import {REST_DOING} from "../src/game/frontier/world/woodcrew.js";
import {landingOf, stripCells, offWall} from "../src/game/frontier/world/landing.js";
import {rickCount, rickOf, slotOf, RICK_STACKS, RICK_COURSES} from "../src/game/frontier/world/rigpile.js";
/** Seconds of one frame of the played plans, and the most frames a played plan may run before the test calls it stuck (technical: a plan that never ends would hang the test). */
const PLAY_STEP = 0.05, PLAY_LIMIT = 40000, REST_LIMIT = 300;
import {poseOf2, CYCLE, CONTACTS} from "../src/game/frontier/world/activities.js";
import {checkPainted, describe} from "../src/game/frontier/world/sanity.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// doc examples
check(same(felledOf(15), {q: 2, frac: 0.5, strokes: 4}) && strokesOf(15) === 20, "felledOf and strokesOf examples");
check(["full", "logs", "stump", "shoot", "young", "full", "logs"].join() === [0, 1, 2, 3, 5, 7, 9].map(q => stageOf(0, 8, q)).join(), "stageOf examples (a plot is felled, stumps, shoots, grows young, is full again)");
console.log("info: workShare", workShare(0.01), workShare(0.9), workShare(0.2), workShare(0.3));
check(workShare(0.01) === 0 && Math.abs(workShare(0.9) - 1) < 1e-9 && Math.abs(workShare(0.2) - workShare(0.3)) < 1e-9, "workShare: 0 before work, 1 after, flat over the market");
check(shownAmount(10, 16, 0.5) === 13 && settleDone(3, 10, true) === 3 && settleDone(3, 10, false) === 10 && settleDone(3, 300, true) === 300 && settleDone(12, 10, true) === 10, "shownAmount and settleDone examples");
check(fallAngle(0) === 0 && Math.abs(fallAngle(1) - Math.PI / 2) < 1e-12 && fallAngle(0.5) < Math.PI / 4 && fallingBlocks({x: 0, z: 0, h: 40, trunk: 5, dir: [1, 0], log: "oak_log", leaves: "oak_leaves"}).filter(b => b.block === "oak_log").length === 4, "a felled tree tips slowly at first, to a quarter turn");

// the felled tree's crash: whichever take plays, the trunk's hit is heard exactly when the tree lands (call + wait + (crash in the take - skipped) = landing)
for (const [r, label] of [[0, "first take"], [0.9, "second take"]]) {
  const play = treeFallPlay(FALL_SECONDS, () => r), heard = play.at + TREE_CRASH_AT[play.take] - play.from;
  check(Math.abs(heard - FALL_SECONDS) < 1e-9 && play.at >= 0 && play.from >= 0, `town_tree_fall (${label}): the crash is heard ${heard.toFixed(3)} s after the call, the tree lands at ${FALL_SECONDS}`);
}

// the swing's end and the waiting pose are the same pose: no pop where one act changes to the other
{
  const blank = () => ({body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: [], drop: 0});
  const swingEnd = fellPose(WORK_CYCLE.fell - 1e-9, blank()), swingStart = fellPose(0, blank()), wait = leanPose(0, blank(), "axe");
  const gapTo = s => Math.max(...["armL", "armR", "legL", "legR"].flatMap(k => s[k].map((v, i) => Math.abs(v - wait[k][i]))), Math.abs(s.body[0] - wait.body[0]), Math.abs(s.head[0] - wait.head[0]));
  const gap = Math.max(gapTo(swingEnd), gapTo(swingStart));
  check(gap < 1e-9, `the end of the swing and the waiting pose are one pose (largest joint gap ${gap.toExponential(1)} rad)`);
}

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

  // every grove has a landing for the axes and the rick: flat, dry, off the roads, outside the towns
  const badLanding = G.filter(g => { const l = landingOf(g, plan.towns.find(t => t.id === g.town), ground), ys = new Set(stripCells(l).map(([x, z]) => ground.heightAt(x, z))); return ys.size !== 1 || stripCells(l).some(([x, z]) => ground.waterAt(x, z) || ground.road(x, z) || ground.nearTown(x, z).out <= 0 || !offWall([x, z], plan.towns.find(t => t.id === g.town))); });
  check(badLanding.length === 0, `sim ${id}: every grove has a flat, dry landing off the roads and outside the towns (${badLanding.length} bad)`);

  // the falling tree ends exactly where the lying one is drawn: every lying log and leaf block has a falling block at its middle when the fall is complete (no pop at the landing)
  const apart = [];
  for (const g of G) for (const tr of g.trees) {
    const falling = fallingBlocks(tr).map(b => ({block: b.block, c: fallenAt(tr, b.at, 1)}));
    for (const [x, y, z, block] of treeBlocks(tr, "logs", ground.heightAt)) {
      if (x === tr.x && z === tr.z) continue; // the stump stays
      const isLog = block !== tr.leaves, near = falling.some(f => (f.block === tr.leaves) === !isLog && Math.hypot(f.c[0] - x - 0.5, f.c[1] - y - 0.5, f.c[2] - z - 0.5) < 1e-6);
      if (!near) apart.push([tr.p, block, x, y, z]);
    }
  }
  check(apart.length === 0, `sim ${id}: a landed tree is drawn where the falling one ends (${apart.length} blocks off${apart[0] ? " " + JSON.stringify(apart[0]) : ""})`);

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
  const rt = {g: {renderer: {scene: {add() {}, remove() {}}, crackTextures: [], tileData: new Uint8Array(TILE_LAYERS_STAND_IN * TILE_SIZE * TILE_SIZE * 4)}, player: {body: {x: 0, z: 0}}, particles: {burst: (...a) => bursts.push(a)}, sound: (...a) => sounds.push(a)},
    ground, sitesOf: () => ({}), live: {setWorks: i => { items = i; }}, plan, avatars: {acts: {get now() { return clock; }, lightAt: () => 1}, openOf: () => () => true}, state: {people: {[town.id]: Array.from({length: 7}, () => ({job: "woodcutter"}))}}, timeOfDay: () => tod};
  const view = new WorkView(rt), stage = () => new Map(items.filter(i => i.id.startsWith(`tree:${town.id}:`)).map(i => [i.id, i.sig]));
  const STOCK = 40, snap = (day, wood, stock = STOCK) => ({day, towns: plan.towns.map(t => ({id: t.id, stock: {wood: t.id === town.id ? stock : 0, stone: 0, ore: 0}, produced: {wood: t.id === town.id ? wood : 0, stone: 0, ore: 0, tools: 0, plank: 0, bread: 0, paper: 0, fireworks: 0}}))}); // the town holds STOCK logs
  const direct = (q, hauled = 0) => new Map(groveItems(grove, q, null, ground.heightAt, idOf, hauled).map(i => [i.id, i.sig]));
  const hauledOf = done => { const q = Math.floor(done / STROKES_PER_TREE), tr = q > 0 ? grove.trees[(q - 1) % n] : null; return tr && stageOf(tr.p, n, q) === "logs" ? haulTarget(done % STROKES_PER_TREE, tr.trunk - 1) : 0; }; // out of sight, the logs gone are the sim's strokes into the next tree
  view.take(snap(1200, 10078)); view.update(0.1);
  check(view.town(town.id).done === strokesOf(10078) && same([...stage()], [...direct(felledOf(10078).q, hauledOf(strokesOf(10078)))]), `WorkView: the first snapshot shows exactly the trees ${felledOf(10078).q} felled (cut ${view.town(town.id).done})`);
  let prev = view.town(town.id).done, mono = true, exact = true;
  for (const [day, wood] of [[1260, 10500], [1500, 14000], [2400, 30000], [2401, 30010], [2500, 31000]]) {
    view.take(snap(day, wood)); tod = 0.9; clock += 10; view.update(0.1);
    const d = view.town(town.id).done; if (d < prev) mono = false; prev = d;
    if (d !== strokesOf(wood) || !same([...stage()], [...direct(felledOf(wood).q, hauledOf(strokesOf(wood)))])) exact = false;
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
  // plays a worker's plan for `seconds`, with the events of the plan (a blow lands, a hand opens) given to the view as activities.js playRig gives them
  const seen = new Map(), played = [];
  const play = (id, slot, seconds, who) => {
    let r;
    for (let i = 0; i < Math.round(seconds / PLAY_STEP); i++) {
      clock += PLAY_STEP; view.seen(who, "fell"); r = view.woodcutterAt(id, town.id, slot(), clock, Infinity);
      const prev = seen.get(id), t0 = prev?.run === runOf(r.rig.plan) ? prev.t : 0;
      for (const ev of eventsBetween(r.rig.plan, t0, r.rig.t)) { played.push(ev); view.rigEvent(who, ev, {body: {x: ev.step.st?.x, y: 0, z: ev.step.st?.z}}); }
      seen.set(id, {run: runOf(r.rig.plan), t: r.rig.t}); view.update(PLAY_STEP);
    }
    return r;
  };
  const w0 = play(7, SL, 1, e);
  check(!w0.act && w0.rig.mode !== undefined, "WorkView: a woodcutter is on a rig plan");
  let strokes = 0, fells = 0, over = false, guard = 0;
  while (s.done < s.target && guard++ < PLAY_LIMIT) {
    const before = s.done, fallsBefore = s.falling.size; play(7, SL, PLAY_STEP, e);
    if (s.done === before + 1) strokes++; if (s.falling.size > fallsBefore) fells++; if (s.done > s.target) over = true;
  }
  play(7, SL, 8, e); // the last blow's tree comes down and the worker lowers the axe
  check(strokes === behind && !over && s.done === s.target, `WorkView: each landed blow adds exactly one stroke (${strokes} of ${behind}), never past the sim's amount`);
  check(sounds.filter(x => x[0] === "town_tree_fall").length === fells && fells === Math.floor(s.done / STROKES_PER_TREE) - Math.floor(startDone / STROKES_PER_TREE), `WorkView: the town_tree_fall sound plays once for each tree that fell (${fells})`);
  for (let k = 0; k < 40; k++) { clock += 0.1; view.seen(e, "fell"); view.update(0.05); } // the fall completes (the worker stays in sight)
  check(s.falling.size === 0 && same([...stage()], [...direct(Math.floor(s.done / STROKES_PER_TREE))]), "WorkView: when the falling trees have landed the grove shows exactly the sim's felled trees");
  let rest = play(7, SL, 6, e);
  for (let i = 0; i < REST_LIMIT && rest.rig.mode !== "done"; i++) rest = play(7, SL, 1, e); // the last logs are carried off, then the axe goes back
  check(rest.rig.mode === "done" && !rest.moving && rest.doing === REST_DOING && view.crew.toolState(7)?.place && !view.crew.toolState(7).held, "WorkView: with nothing left to cut or carry the axe hangs on the rail and the woodcutter rests at the landing (the card says so)");
  const OWED_UNITS = 12; tod = 0.5; view.take(snap(2899, s.cum + OWED_UNITS)); clock += 1; view.seen(e, "fell"); view.update(0.1); // the sim makes wood again: the resting woodcutter fetches the axe
  const again = play(7, SL, 0.5, e);
  check(s.done < s.target && again.rig.mode === "fetch" , `WorkView: when the sim has wood to cut again the resting woodcutter takes the axe from the rail and goes out (${s.target - s.done} strokes owed)`);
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

  // logs carried to the woodpile: out of sight the sim's strokes decide how many are gone; in sight a woodcutter cuts them from the trunk and carries them one by one, the block going as the log is cut loose
  {
    rt.plan = plan; rt.g.player.body.x = grove.x; rt.g.player.body.z = grove.z; rt.avatars.openOf = () => () => true; tod = 0.5;
    const v = new WorkView(rt), t = v.town(town.id), W0 = 3000, lyingTree = grove.trees[499 % n], logs = lyingTree.trunk - 1, plotSig = () => items.find(i => i.id === `tree:${town.id}:${lyingTree.p}`).sig;
    v.take(snap(5000, W0)); clock += 10; v.update(0.1);
    check(t.done === strokesOf(W0) && t.hauled === 0 && plotSig() === "logs", `logs: a tree just down lies whole (${logs} logs)`);
    v.take(snap(5001, W0 + 3)); clock += 10; v.update(0.1);
    check(t.hauled === haulTarget(t.done % STROKES_PER_TREE, logs) && t.hauled > 0 && plotSig() === `logs:${t.hauled}`, `logs: with the next tree 4 strokes in and nobody watching, ${t.hauled} of ${logs} logs are gone, as the sim's strokes say`);
    check(t.delivered === t.hauled, "logs: out of sight the gone logs are on the pile");
    const want = t.hauled; t.hauled = t.claimed = t.delivered = 0; v.dirty = true; // as if nobody had carried them yet; now a woodcutter is in sight
    const e2 = {person: {id: 8, job: "woodcutter"}, town: {id: town.id}}; let last = 0, ordered = true, mode = "";
    check(v.crew.rackFor(town.id, 0) !== null && v.crew.rickFor(town.id) !== null, "logs: the grove has a landing with a rack for the axe and a place for the rick");
    let seenAt = null, pile = v.crew.pileOf(t), pilesRight = true;
    for (let i = 0; i < PLAY_LIMIT && (t.delivered < want || t.hauler !== null); i++) {
      clock += PLAY_STEP; v.seen(e2, "fell"); const r = v.woodcutterAt(8, town.id, 0, clock, Infinity); mode = r.rig.mode;
      const prev = seenAt, t0 = prev?.run === runOf(r.rig.plan) ? prev.t : 0;
      for (const ev of eventsBetween(r.rig.plan, t0, r.rig.t)) v.rigEvent(e2, ev, {body: {x: ev.step.st?.x, y: 0, z: ev.step.st?.z}});
      seenAt = {run: runOf(r.rig.plan), t: r.rig.t}; v.update(PLAY_STEP);
      if (t.hauled < last || t.delivered > t.hauled) ordered = false; last = t.hauled;
      const now = v.crew.pileOf(t); if (now !== pile && now !== pile + 1) pilesRight = false; pile = now; // the pile grows by the log laid, never otherwise
    }
    check(t.hauled === want && t.claimed === want && t.delivered === want && t.hauler === null, `logs: the woodcutter cut and carried off exactly the ${want} logs the sim's strokes call for, one at a time`);
    check(ordered, "logs: a log is cut loose before it is laid on the pile, and the count never goes back");
    check(plotSig() === `logs:${want}`, "logs: the lying tree shows the logs left");
    check(pilesRight, "logs: while the woodcutter works the pile grows by exactly the log laid, and by nothing else");
    // the pile is the town's stock (less what the day's acting has not reached and the lying tree's logs not laid yet): no limit
    const lying = grove.trees[(t.hauledQ - 1) % n], unlaid = delivered => lying.trunk - 1 - delivered;
    check(v.crew.pileOf({...t, stock: 5000, cum: 100, shown: 100}, 0) === 5000 - unlaid(0), "logs: a stock of 5000 logs shows 5000 logs (less the lying tree's, not yet laid), with no cap");
    check(v.crew.pileOf({...t, stock: 40, cum: 110, shown: 100}, 0) === 40 - 10 - unlaid(0) && v.crew.pileOf({...t, stock: 3, cum: 100, shown: 100}, 0) === 0, "logs: wood the sim made today that the trees have not come down for is not on the pile yet; a small stock never shows below nothing");
    // where the logs lie: no two on one place, however many (stacks side by side, rows going out)
    const rickAt = rickOf(v.crew.landingOf(town.id), 41), places = Array.from({length: 2000}, (_, i) => slotOf(rickAt, i).place.pos), keys = new Set(places.map(p => p.map(c => c.toFixed(3)).join()));
    check(keys.size === places.length, "logs: 2000 logs lie on 2000 different places");
    check(places.every(p => Number.isFinite(p[0])) && slotOf(rickAt, RICK_STACKS * RICK_COURSES).place.pos[1] === slotOf(rickAt, 0).place.pos[1], "logs: after a row of stacks full of courses the next piece starts a new row on the ground (the stack is as high as a hand reaches, the pile goes on in rows)");
  }
  // the round: a live step follows the view; the act has contacts and poses
  const round = roundOf({job: "woodcutter", id: 7}, 0, {fish: null, wood: {grove, view}}), tl = roundTimeline(round.morning, [0, 0], (a, b) => [b]);
  const at = roundAt(tl, 1e4); // far into the stretch: on the live step
  check(round.carryOut === null && ["fell", "fell_wait", "haul_take", "put_log", null].includes(roundAt(tl, tl.segs.filter(x => x.kind === "walk").reduce((a, x) => a + x.seconds, 0) + 1).act), "a woodcutter's round is one live step (no carried goods)");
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
