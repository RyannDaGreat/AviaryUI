// The quarries and mines: a gallery is dug under each pit lot, block by block, as the sim's stone and ore grow, without end; miners strike it, the block comes off on the landed blow and is carried up the shaft and out. Run: node tests/frontier_pits.mjs
import {PLANS} from "../src/game/frontier/world/plan.js";
import {doorOf} from "../src/game/frontier/world/paint.js";
import {pitStrokes, pickStand, pitRoute, pitStore, hauledTarget, STROKES_PER_BLOCK, FIRST_COLUMN, GALLERY_LIFT, LOWER_Y, UPPER_Y, PILLAR_EVERY, isPillar, columnsUpTo, ringColumns, columnAt, columnIndex, columnDug, digFace, rubbleColumns, galleryRings, faceCell, pitOrigin} from "../src/game/frontier/world/pits.js";
import {PICK_REACH, PICK_BLOW, swingPose, WORK_CYCLE} from "../src/game/frontier/world/workacts.js";
import {PitView} from "../src/game/frontier/world/pitview.js";
import {pitRound} from "../src/game/frontier/world/pitround.js";
import {eventsBetween, stateAt, runOf} from "../src/game/frontier/world/rigplan.js";
import {GROUND_Y} from "../src/game/frontier/world/paint.js";
import {rackOf, frontageOf} from "../src/game/frontier/world/rigthings.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lotOf = {x0: 0, z0: 0, x1: 6, z1: 6, face: "n"};

// doc examples
check(pitStrokes(2.5) === 7 && pitStrokes(0) === 0, "pitStrokes examples");
check(isPillar(4, -8) && !isPillar(0, 0) && !isPillar(4, 1), "isPillar examples");
check(columnsUpTo(0) === 1 && columnsUpTo(3) === 49 && columnsUpTo(4) === 73, "columnsUpTo examples");
check(same(ringColumns(0), [[0, 0]]) && ringColumns(1).length === 8 && same(ringColumns(1)[0], [0, -1]) && ringColumns(4).length === 24 && same(ringColumns(2)[0], [1, -2]), "ringColumns examples");
check(columnAt(0).r === 0 && columnAt(1).r === 1 && columnIndex(0, 0) === 0 && columnIndex(4, 4) === -1, "columnAt, columnIndex examples");
check(columnDug(0, 0, 0) && !columnDug(1, -2, 1) && columnDug(1, -2, 2) && !columnDug(4, 4, 999), "columnDug examples");
check(same(digFace(0), {col: [1, -2], layer: 1, stand: [1, -1], dir: [0, -1], deep: true}) && digFace(1).layer === 2 && same(digFace(2).col, [2, -1]), "digFace examples");
check(same(pickStand({col: [3, 0], dir: [1, 0], deep: true, layer: 1}).map(v => +v.toFixed(3)), [1.252, 0]) && same(pickStand({col: [1, 0], dir: [1, 0], deep: false, layer: 1}), [-0.45, 0]), "pickStand examples");
check(same(rubbleColumns(5, 4), [FIRST_COLUMN + 2]) && same(rubbleColumns(6, 4), [FIRST_COLUMN + 2]) && hauledTarget(6) === 1 && hauledTarget(7) === 2 && hauledTarget(0) === 0, "rubbleColumns, hauledTarget examples");
check(galleryRings([10, 10], 0, [])[0].dug.length === 5 && galleryRings([10, 10], 1, []).length === 3 && same(galleryRings([10, 10], 1, [FIRST_COLUMN])[2].rubble, [[11, LOWER_Y, 8]]), "galleryRings examples");
check(same(faceCell([10, 10], 0), [11, LOWER_Y, 8]) && same(faceCell([10, 10], 1), [11, UPPER_Y, 8]), "faceCell examples");
check(same(pitRoute(lotOf, [3.5, 4], [1.5, 4]), [[1.5, 4]]) && same(pitRoute(lotOf, [3.5, 4], [3.5, -2]), [[3.5, 1.5], [3.5, 0.5], [3.5, -0.5], [3.5, -2]]), "pitRoute examples");
check(same(pitStore({x0: 905, z0: 360, x1: 911, z1: 366, face: "n"}).face, [910.5, 359.5]) && same(pitOrigin({x0: 905, z0: 360, x1: 911, z1: 366}), [908, 363]), "pitStore, pitOrigin examples");

const pitLots = plan => plan.towns.flatMap(t => t.lots.filter(l => /^workplace:(miner|quarrier)$/.test(l.kind)).map(lot => ({town: t, lot, job: lot.kind.slice("workplace:".length)})));

// the gallery's shape, far past anything the sim reaches: no end, every block has a stand, nothing hangs
{
  const BLOCKS = 4000; let nonDeep = 0, noStand = 0, badReach = 0, standClosed = 0, standPillar = 0;
  for (let b = 0; b < BLOCKS; b++) {
    const f = digFace(b), s = pickStand(f), cell = [Math.floor(s[0] + 0.5), Math.floor(s[1] + 0.5)];
    if (!f.deep) nonDeep++;
    if (!columnDug(...f.stand, b)) standClosed++;
    if (columnIndex(...f.col) < 0) standPillar++;
    if (!columnDug(...cell, b)) noStand++; // the miner's own cell must be open
    const toFace = (f.col[0] - f.dir[0] * 0.5 - s[0]) * f.dir[0] + (f.col[1] - f.dir[1] * 0.5 - s[1]) * f.dir[1]; // distance along the facing from the miner to the block's near face
    if (f.deep ? Math.abs(toFace - PICK_REACH[f.layer]) > 1e-9 : toFace > PICK_REACH[f.layer]) badReach++;
  }
  check(standClosed === 0 && standPillar === 0 && noStand === 0 && badReach === 0, `${BLOCKS} blocks dug: every miner stands in a dug column, the pick reaches the face, no face is a pillar (${standClosed} closed, ${noStand} no stand, ${badReach} bad reach)`);
  console.log("info", `${nonDeep} of ${BLOCKS} faces have no second open column behind the stand (the pick then bites into the block)`);
  // each dug column is reachable: walk neighbours from the origin through dug columns only
  const blocks = 600, seen = new Set(["0,0"]), todo = [[0, 0]];
  while (todo.length) { const [x, z] = todo.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${z + dz}`; if (!seen.has(k) && columnDug(x + dx, z + dz, blocks)) { seen.add(k); todo.push([x + dx, z + dz]); } } }
  const dugCount = FIRST_COLUMN + Math.floor(blocks / 2);
  check(seen.size === dugCount, `every dug column joins the shaft by open ground (${seen.size} reached of ${dugCount})`);
  // a column's upper block is never dug while its lower is whole; a dug upper has a dug lower (nothing hangs)
  let hang = 0;
  for (const b of [0, 1, 2, 3, 50, 51, 599]) for (const ring of galleryRings([0, 0], b, [])) { const lows = new Set(ring.dug.filter(c => c[1] === LOWER_Y).map(c => `${c[0]},${c[2]}`)); for (const c of ring.dug) if (c[1] === UPPER_Y && !lows.has(`${c[0]},${c[2]}`)) hang++; }
  check(hang === 0, "no upper block is dug over an undug lower block");
  // pillars: left standing at every PILLAR_EVERY, never dug
  const rings = galleryRings([0, 0], 2000, []), dug = new Set(rings.flatMap(r => r.dug.filter(c => c[1] === LOWER_Y).map(c => `${c[0]},${c[2]}`)));
  let pillars = 0, wrong = 0;
  for (let x = -20; x <= 20; x += PILLAR_EVERY) for (let z = -20; z <= 20; z += PILLAR_EVERY) if (x || z) { pillars++; if (dug.has(`${x},${z}`)) wrong++; }
  check(pillars > 0 && wrong === 0, `rock pillars stand at every ${PILLAR_EVERY}th cell (${pillars} checked, ${wrong} dug)`);
  check(GALLERY_LIFT === LOWER_Y - 41 + 0 && GALLERY_LIFT < 0, "the gallery's miners stand below the lot's floor");
}

// geometry of the pits of every sim: a lot's door, a shaft cell inside the lot
for (const sim of Object.keys(PLANS)) {
  const plan = PLANS[sim]; if (!plan) continue;
  let lots = 0, bad = 0;
  for (const {lot} of pitLots(plan)) {
    lots++;
    const [ox, oz] = pitOrigin(lot), {door} = doorOf(lot);
    if (!(ox > lot.x0 && ox < lot.x1 && oz > lot.z0 && oz < lot.z1) || (ox === door[0] && oz === door[1])) bad++;
  }
  check(lots > 0 && bad === 0, `sim ${sim}: ${lots} pits: the shaft is inside the lot, off the door (${bad} bad)`);
}

// the pick's blow
check(PICK_BLOW[2].arm > PICK_BLOW[1].arm && swingPose(0.64 * WORK_CYCLE.fell, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: []}, "pickaxe", 2.6, 0.4).armR[0] === 2.6, "swingPose: the blow lands at the contact share of the cycle with the given arm angle");

// PitView with a stand-in runtime
{
  const plan = PLANS.v7, quarry = pitLots(plan).find(x => x.town.id === 4 && x.job === "quarrier"), job = "quarrier";
  const cracks = []; let clock = 0, tod = 0.15;
  const USED = 17; // units of stone the town has used (the sim's stock is its production less its use)
  const view0 = {crack: (key, at, stage) => cracks.push([key, at, stage])};
  const bursts = [], rt = {g: {player: {body: {x: 0, z: 0}}, particles: {burst: (...a) => bursts.push(a)}}, ground: {heightAt: () => GROUND_Y}, work: {routeOf: (town, a, b) => [b]}, plan, state: {people: {}}, avatars: {acts: {get now() { return clock; }}}, timeOfDay: () => tod};
  const pits = new PitView(rt, view0);
  const snap = (day, stone, ore = 0) => ({day, towns: plan.towns.map(t => ({id: t.id, produced: {wood: 0, stone: t.id === 4 ? stone : 0, ore: t.id === 4 ? ore : 0}, stock: {stone: t.id === 4 ? stone - USED : 0, ore: t.id === 4 ? ore : 0}}))});
  const rec = () => pits.pitsOf(4, job)[0];
  const sigs = () => Object.fromEntries(pits.items().filter(i => i.id.startsWith(`pit:${rec().key}:`)).map(i => [i.id, i.sig]));
  const expected = done => { const blocks = Math.floor(done / STROKES_PER_BLOCK); return Object.fromEntries(galleryRings(rec().origin, blocks, rubbleColumns(blocks, hauledTarget(done))).map(r => [`pit:${rec().key}:r${r.r}`, `${quarry.lot.kind}|${r.dug.length}|${r.rubble.map(c => c.join(",")).join(";")}|${r.lamps.length}`])); };
  pits.take(snap(1200, 2480)); pits.update(0.1);
  check(rec().done === pitStrokes(2480 / pits.pitsOf(4, job).length) && same(sigs(), expected(rec().done)), `the first snapshot shows exactly the gallery the sim's 2480 stone give (${rec().done} blows, ${Math.floor(rec().done / STROKES_PER_BLOCK)} blocks, ${Object.keys(sigs()).length} rings)`);
  let prev = rec().done, mono = true, exact = true;
  for (const [day, stone] of [[1260, 2600], [1500, 3000], [2400, 9000], [2401, 9007], [2500, 9100]]) {
    pits.take(snap(day, stone)); tod = 0.9; clock += 10; pits.update(0.1);
    const d = rec().done; if (d < prev) mono = false; prev = d;
    if (d !== pitStrokes(stone / pits.pitsOf(4, job).length) || !same(sigs(), expected(d))) exact = false;
  }
  check(mono && exact, "after jumps of days, months and years (nobody watching) the blows and the gallery are exactly the sim's amount, never going back, no reset");

  // one day, watched: the gallery changes on landed blows only
  const e = {person: {id: 5, job}, town: {id: 4}};
  pits.take(snap(2501, 9100 + 4)); tod = 0.01; clock += 1; pits.update(0.1);
  const startDone = rec().done, clock0 = clock;
  rt.g.player.body.x = quarry.lot.x0; rt.g.player.body.z = quarry.lot.z0;
  pits.minerAt(5, 4, job, 0, 0, Infinity); pits.seen(e, "pick"); // a miner arrives in sight
  tod = 0.5; clock += 1; pits.seen(e, "pick"); pits.update(0.1);
  const behind = rec().target - rec().done;
  check(behind === pitStrokes((9100 + 4) / pits.pitsOf(4, job).length) - startDone && behind > 0, `with the day's output called for the pit is ${behind} blows behind the sim`);
  const round = pitRound({view: pits, town: 4}, {id: 5, job}, 0), rack = rackOf(frontageOf(quarry.lot), 0, GROUND_Y + 1);
  check(round !== null && round.morning.loop[0].act === "pick" && Math.abs(round.morning.loop[0].at[0] - rack.stand[0]) < 1e-9 && Math.abs(round.morning.loop[0].at[1] - rack.stand[1]) < 1e-9, "a miner's round is one live step that starts at the pick rack outside the door");
  const {door} = doorOf(quarry.lot), [ox, oz] = rec().origin, inLot = c => c[0] >= quarry.lot.x0 && c[0] <= quarry.lot.x1 && c[1] >= quarry.lot.z0 && c[1] <= quarry.lot.z1;
  const shell = c => (c[0] === quarry.lot.x0 || c[0] === quarry.lot.x1 || c[1] === quarry.lot.z0 || c[1] === quarry.lot.z1) && !(c[0] === door[0] && c[1] === door[1]);
  let struck = 0, trespass = 0, lastHauled = rec().hauled, lastTipped = rec().tipped, orderBad = 0, sawBack = false, sawHeld = false, sawUp = false, sawDown = false, offFrame = 0, steps = 0, loads = 0, tips = 0, heapBack = 0, lastHeap = rec().heap, sawCrack = false;
  let seen = {run: null, t: 0};
  const sim = () => { // one frame: the miner's plan, the events that fell in it, the pit
    clock += 0.05; const w = pits.minerAt(5, 4, job, 0, clock - clock0, Infinity); pits.seen(e, "pick"); pits.update(0.02);
    const {plan, t} = w.rig, at = stateAt(plan, t), cell = [Math.floor(w.x), Math.floor(w.z)], blocks = Math.floor(rec().done / STROKES_PER_BLOCK), under = at.s.y !== undefined && at.s.y < GROUND_Y + 1 || at.s.kind === "climb" && at.u > 0.4;
    if (at.s.kind === "climb") { if (cell[0] !== ox || cell[1] !== oz) trespass++; if (at.s.y1 < at.s.y0) sawDown = true; else sawUp = true; }
    else if (under) { if (!columnDug(cell[0] - ox, cell[1] - oz, blocks)) trespass++; } else if (inLot(cell) && shell(cell)) trespass++;
    const mine = at.objects["basket:" + rec().key];
    if (mine?.held) { sawHeld = true; if (mine.hold === "back") sawBack = true; }
    const prev = seen.run === runOf(plan) ? seen.t : 0;
    for (const ev of eventsBetween(plan, prev, t)) {
      const before = rec().done;
      pits.crew.event(e, ev, {body: {y: GROUND_Y + 1}});
      if (ev.type === "hit" && rec().done === before + 1) { struck++; const dugOf = x => Object.values(x).map(v => v.split("|")[1]).join(); if (dugOf(sigs()) !== dugOf(expected(rec().done))) offFrame++; }
      if (ev.type === "open" && ev.step.tag === "load") loads++;
      if (ev.type === "open" && ev.step.tag === "tip") tips++;
    }
    seen = {run: runOf(plan), t};
    if (rec().hauled < lastHauled || rec().tipped < lastTipped || rec().tipped > rec().hauled || rec().hauled > rec().claimed) orderBad++;
    lastHauled = rec().hauled; lastTipped = rec().tipped;
    if (rec().heap < lastHeap) heapBack++; lastHeap = rec().heap;
    if (cracks.some(c => c[2] >= 0)) sawCrack = true;
    return w;
  };
  while (steps++ < 200000 && (rec().done < rec().target || rec().hauled < hauledTarget(rec().done) || rec().tipped < hauledTarget(rec().done) || rec().hauler !== null)) sim();
  check(steps < 200000 && struck === behind && rec().done === rec().target, `each landed blow adds exactly one blow to the pit (${struck} of ${behind}), never past the sim's amount`);
  check(offFrame === 0, "on every landing frame the gallery shows exactly the blocks the blows have broken (the block comes off with the last blow)");
  check(trespass === 0 && sawDown && sawUp, `the miner goes in through the door, down the ladder, along dug ground only, and back up: never through a wall, pillar or face (${trespass} steps wrong)`);
  check(sawHeld && sawBack && loads === rec().hauled - hauledTarget(startDone) && tips === loads && rec().hauled === hauledTarget(rec().done) && rec().tipped === rec().hauled && rec().hauler === null && orderBad === 0, `broken blocks are carried up and out one at a time: in the basket from the load, on the back on the ladder, tipped on the heap (${loads} loaded, ${tips} tipped, ${rec().hauled} of ${hauledTarget(rec().done)} carried)`);
  check(rec().heap === Math.max(0, Math.floor((9100 + 4 - USED - (9100 + 4)) / pits.pitsOf(4, job).length + rec().tipped)) && heapBack === 0, `the heap shows the blocks tipped less the stone the town has used (${rec().heap} pieces) and never shrinks while the miner works`);
  check(sawCrack, "the block being broken shows crack stages");
  check(bursts.length >= struck, "every landed blow throws rock chips");
  // the stretch ends: the pick goes back on its peg
  let returned = false;
  for (let i = 0; i < 20000 && !returned; i++) { clock += 0.05; const w = pits.minerAt(5, 4, job, 0, clock - clock0, 0); pits.seen(e, "pick"); returned = w.rig.mode === "done"; }
  const tool = pits.crew.toolState(5);
  check(returned && tool.pick.place && Math.abs(tool.pick.place.pos[0] - rack.peg[0]) < 1e-9 && Math.abs(tool.pick.place.pos[1] - rack.peg[1]) < 1e-9, "when the stretch has no time left the miner brings the pick back to its peg on the rack");
  pits.take(snap(2900, 9100 + 4 + 2000)); tod = 0.5; clock += 1; pits.seen(e, "pick"); pits.update(0.1);
  check(rec().done === rec().target && same(sigs(), expected(rec().done)), "a jump far past what blows could replay snaps the gallery to the sim even in sight");
  // x100: a frame is 100 / 30 game seconds long; a whole working stretch goes by in a few hundred frames, the person is never half-carrying at its end and the pick hangs on its peg
  const FAST_FRAME = 100 / 30, STRETCH_SECONDS = 600, FAST_OUTPUT = 12;
  const fastStart = clock; let fastLeft = STRETCH_SECONDS, fastMode = null;
  pits.take(snap(3000, 9100 + 4 + 2000 + FAST_OUTPUT)); tod = 0.5; clock += 1;
  const fastSeen = {run: null, t: 0};
  for (let i = 0; i < STRETCH_SECONDS / FAST_FRAME + 400 && !(fastLeft <= 0 && fastMode === "done"); i++) {
    clock += FAST_FRAME; fastLeft = Math.max(0, STRETCH_SECONDS - (clock - fastStart)); pits.seen(e, "pick"); pits.update(FAST_FRAME);
    const w = pits.minerAt(5, 4, job, 0, clock - fastStart, fastLeft), prev = fastSeen.run === runOf(w.rig.plan) ? fastSeen.t : 0;
    for (const ev of eventsBetween(w.rig.plan, prev, w.rig.t)) pits.crew.event(e, ev, {body: {y: GROUND_Y + 1}});
    Object.assign(fastSeen, {run: runOf(w.rig.plan), t: w.rig.t}); fastMode = w.rig.mode;
  }
  const fastTool = pits.crew.toolState(5), fastObjects = stateAt(pits.crew.workers.get(5).plan, 1e9).objects;
  check(fastMode === "done" && fastTool.pick.place && Math.abs(fastTool.pick.place.pos[0] - rack.peg[0]) < 1e-9 && !Object.values(fastObjects).some(o => o.held) && rec().hauler === null && rec().hauled === rec().tipped, "x100: at the end of the stretch the pick hangs on its peg, nothing is half-carried, no block is left on the way");
}

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
