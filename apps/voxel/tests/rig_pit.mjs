// The miner's rig plans (src/game/frontier/world/ mineplans.js, rigplan.js, pits.js ladder): for four bodies, on a pit lot with a gallery dug to a few columns, every frame of fetching the pick, going down the ladder,
// striking the face (both layers, several faces), hauling rubble up and tipping it on the heap, and returning the pick has every hand on its grip or rung and every foot planted (the plan's `ok`), the pick head
// touches the face on every landed blow and never goes through it, the pick and the basket move from peg to hand to back to hand the way the plan says, the soles are on the floor under ground and on the
// lot's floor at the top, the basket is full from the load to the tip, and the events come once. The heap of rock is a stable cone.
// Run: node tests/rig_pit.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {lineOf, planAt, stateAt, eventsBetween, TURN_SECONDS} from "../src/game/frontier/world/rigplan.js";
import {scaledRig} from "../src/game/frontier/world/rigscene.js";
import {rackOf, frontageOf} from "../src/game/frontier/world/rigthings.js";
import {fetchPlan, strikePlan, haulPlan, returnPlan, shiftPlan, basketSpot, loadSpot, tipSpot, heapCells, heapSlot, heapRadius, heapSite, HEAP_PIECE, routeThrough} from "../src/game/frontier/world/mineplans.js";
import {digFace, pickStand, columnDug, FIRST_COLUMN, GALLERY_LIFT, ladderCells, ladderStand, LOWER_Y} from "../src/game/frontier/world/pits.js";
import {GROUND_Y} from "../src/game/frontier/world/paint.js";
import {climbHook} from "../src/game/frontier/world/minecrew.js";

/** Seconds between the frames of the checks (about a game frame at 30 fps). */
const FRAME = 1 / 30;
/** Seconds until the last step of a plan begins (the last step of most plans goes on without end). */
const planSeconds = plan => lineOf(plan).at(-1).start;
/** Blocks a landed blow's head may be off the face (float noise) and the least it may be inside it (never through: negative clearance). */
const TOUCH = 1e-3;
/** Blocks a sole may be off the height the plan says. */
const NEAR = 1e-6;
/** Bodies checked: [age, build, scale] (ages.js AGE_CLASSES). */
const BODIES = [["adult", "average", 1], ["adult", "stout", 1], ["elder", "lean", 0.95], ["adult", "lean", 0.88]];
/** Blocks broken in the gallery of the test: five columns past the chamber, and the faces tried (blocks broken before the one struck). */
const BROKEN = 12, FACES = [0, 1, 2, 3, 6, 7, 10, 11];

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const lot = {x0: 20, z0: 20, x1: 26, z1: 26, face: "s"}, origin = [23, 23], top = GROUND_Y + 1, floor = top + GALLERY_LIFT;
const open = (x, z) => columnDug(x - origin[0], z - origin[1], BROKEN), outside = (a, b) => [b], groundAt = () => top;
const frames = (rig, plan, extra = 1) => { const out = []; for (let t = 0; t <= planSeconds(plan) + extra; t += FRAME) out.push([t, planAt(rig, plan, t, groundAt)]); return out; };
const faceOf = blocks => { const f = digFace(blocks), s = pickStand(f); return {stand: [origin[0] + 0.5 + s[0], origin[1] + 0.5 + s[1]], face: [origin[0] + 0.5 + f.col[0], origin[1] + 0.5 + f.col[1]], layer: f.layer, dir: f.dir, stand0: f.stand, col: f.col}; };

// the ladder and the heap, pure
check(ladderCells(origin).length === 6 && ladderCells(origin)[0][1] === LOWER_Y && ladderCells(origin).at(-1)[1] === top, "the ladder fills the shaft: from the gallery floor to one block above the lot's floor");
check(Math.abs(ladderStand(origin).stand[0] - (origin[0] + 1 - 3 / 32 - 0.22)) < NEAR, "the climber stands one reach of hands from the middle of the ladder plate");
const cells = heapCells(400), prefixStable = JSON.stringify(heapCells(50)) === JSON.stringify(cells.slice(0, 50));
const key = c => c.join(","), seen = new Set(cells.map(key));
check(prefixStable && cells.every(([i, j, l]) => l === 0 || seen.has(key([i, j, l - 1]))), "the heap's first n pieces are the same for every larger heap, and every piece lies on another one (400 pieces)");
check([1, 2, 5, 50, 400].every((n, k, a) => k === 0 || heapRadius(n) >= heapRadius(a[k - 1])) && heapRadius(400) > heapRadius(50), "the heap's radius never shrinks as it grows");
const slot = heapSlot(heapSite(lot), top, 0);
check(Math.abs(slot.pos[1] - (top + HEAP_PIECE / 2)) < NEAR, "the first piece of the heap lies on the ground");

for (const [age, build, scale] of BODIES) {
  const rig = scaledRig(rigOfParts(designParts(makeAppearance({seed: "p" + build, age, build}), {})), scale), body = `${age} ${build} x${scale}`;
  const rack = rackOf(frontageOf(lot), 0, top), pickId = "pick:test", basketId = "basket:test";
  const first = faceOf(FACES[0]), common = {lot, origin, rack, outside, open, top, floor, pickId};

  // fetch: take the pick, in, down the ladder with the pick on the back, to the face
  const fetch = fetchPlan({...common, stand: first.stand, face: first.face}), fs = frames(rig, fetch), line = lineOf(fetch);
  check(fs.every(([, s]) => s.ok), `${body}: fetching the pick: every frame has the hands on the grip or rungs and the feet planted (${fs.filter(([, s]) => !s.ok).length} bad)`);
  const climb = line.find(e => e.step.kind === "climb"), mid = stateAt(fetch, climb.start + climb.dur / 2).objects[pickId], end = stateAt(fetch, planSeconds(fetch) + 1).objects[pickId];
  check(!stateAt(fetch, 0).objects[pickId].held && mid.held && mid.hold === "back" && end.held && end.hold === "one_hand", `${body}: the pick hangs on its peg, is slung on the back for the climb and is in the hand at the bottom`);
  check(Math.abs(planAt(rig, fetch, 0, groundAt).ground - top) < NEAR && Math.abs(planAt(rig, fetch, climb.start + TURN_SECONDS + (climb.dur - TURN_SECONDS) / 2, groundAt).ground - (top + floor) / 2) < NEAR && Math.abs(planAt(rig, fetch, planSeconds(fetch) + 1, groundAt).ground - floor) < NEAR, `${body}: the soles go from the lot's floor to the gallery's through the climb`);
  const walkUnderOpen = line.filter(e => e.step.kind === "walk" && e.step.y === floor).every(e => e.step.path.every(([x, z]) => open(Math.floor(x), Math.floor(z))));
  check(walkUnderOpen, `${body}: the way under ground goes over dug cells only`);

  // strike: every face, both layers
  let bad = 0, through = 0, hitsBad = 0, nHits = 0;
  for (const blocks of FACES) {
    const f = faceOf(blocks), plan = strikePlan({start: {x: f.stand[0], z: f.stand[1], yaw: 0}, stand: f.stand, face: f.face, layer: f.layer, strikes: 3, floor, pickId});
    for (const [, s] of frames(rig, plan)) { if (!s.ok) bad++; if (s.clear !== null && s.clear < -TOUCH) through++; if (s.hit) { nHits++; if (Math.abs(s.clear) > TOUCH) hitsBad++; } }
    if (eventsBetween(plan, 0, 99).filter(e => e.type === "hit").length !== 3) hitsBad++;
  }
  check(bad === 0 && through === 0 && hitsBad === 0 && nHits > 0, `${body}: striking ${FACES.length} faces (both layers): every frame ok, the head touches the face on every landed blow and never goes through (${bad} bad, ${through} inside, ${nHits} hit frames)`);

  // haul: lay the pick, fill the basket, up the ladder, tip, back down, pick up
  for (const blocks of [BROKEN, 5]) {
    const f = faceOf(blocks), c = FIRST_COLUMN + Math.floor((blocks - 1) / 2), rf = digFace(2 * (c - FIRST_COLUMN)), basketAt = basketSpot(origin, floor), load = loadSpot(origin, rf, floor), count = 37, tip = tipSpot(lot, count + 1, top);
    const plan = haulPlan({...common, start: {x: f.stand[0], z: f.stand[1], yaw: 0}, basketId, stand: f.stand, face: f.face, basketAt, load, tip}), hs = frames(rig, plan), hl = lineOf(plan);
    check(hs.every(([, s]) => s.ok), `${body}: hauling the rubble of block ${blocks}: every frame ok (${hs.filter(([, s]) => !s.ok).length} bad)`);
    const ev = eventsBetween(plan, 0, 999), loads = ev.filter(e => e.type === "open" && e.step.tag === "load").length, tips = ev.filter(e => e.type === "open" && e.step.tag === "tip").length;
    check(loads === 1 && tips === 1, `${body}: the basket is filled once and tipped once`);
    const at = (kind, tag, nth = 0) => hl.filter(e => e.step.kind === kind && (!tag || e.step.tag === tag))[nth], modelAt = t => stateAt(plan, t).objects[basketId].model;
    const loadE = at("put", "load"), tipE = at("put", "tip");
    check(modelAt(loadE.start) === "basket" && modelAt(loadE.start + loadE.dur) === "basket_full" && modelAt(tipE.start + 0.1) === "basket_full" && modelAt(tipE.start + tipE.dur) === "basket" && modelAt(planSeconds(plan) + 1) === "basket", `${body}: the basket is empty, full from the load to the tip, empty after`);
    const climbs = hl.filter(e => e.step.kind === "climb"), up = climbs[0], down = climbs[1], on = t => stateAt(plan, t).objects[basketId];
    check(on(up.start + up.dur / 2).hold === "back" && on(up.start + up.dur / 2).held && on(down.start + down.dur / 2).hold === "back" && !stateAt(plan, up.start + up.dur / 2).objects[pickId].held, `${body}: the basket is on the back on both climbs, the pick lies on the floor`);
    const endS = stateAt(plan, planSeconds(plan) + 1).objects;
    check(endS[pickId].held && !endS[basketId].held && endS[basketId].place.pos[1] === basketAt.place.pos[1] && Math.abs(planAt(rig, plan, planSeconds(plan) + 1, groundAt).ground - floor) < NEAR, `${body}: at the end the pick is in the hand at the face and the basket stands in its place`);
    const tipGround = planAt(rig, plan, tipE.start + tipE.dur / 2, groundAt).ground;
    check(Math.abs(tipGround - top) < NEAR, `${body}: the basket is tipped on the lot's floor`);
  }

  // shift to a new face and return the pick
  const f2 = faceOf(FACES[3]), shift = shiftPlan({start: {x: first.stand[0], z: first.stand[1], yaw: 0}, open, from: first.stand, stand: f2.stand, face: f2.face, floor, pickId}), ss = frames(rig, shift);
  check(ss.every(([, s]) => s.ok), `${body}: walking to the next face: every frame ok`);
  const back = returnPlan({...common, start: {x: f2.stand[0], z: f2.stand[1], yaw: 0}, from: f2.stand}), bs = frames(rig, back), bo = stateAt(back, planSeconds(back) + 1).objects[pickId];
  check(bs.every(([, s]) => s.ok) && !bo.held && bo.place.pos[1] === rack.peg[1], `${body}: returning the pick: every frame ok, the pick on its peg at the end`);
}

check(routeThrough(lot, outside, [23.5, 24.5], [23.5, 29]).length >= 3, "the way out of the lot goes through the door");
const hookMid = climbHook({s: {kind: "climb", y0: 36, y1: 41}, u: TURN_SECONDS + 2.5 / 0.9, x: 10.4, z: 20.5}), hookTurn = climbHook({s: {kind: "climb", y0: 36, y1: 41}, u: 0.1, x: 10.4, z: 20.5});
check(hookMid.needs.cell.join() === "10,38,20" && Math.abs(hookMid.climb.u - 0.5) < 1e-9 && hookTurn.climb.u === 0 && climbHook({s: {kind: "walk"}, u: 1, x: 0, z: 0}) === null, "the body hook: the ladder cell and the climb progress while climbing (none in the turn), nothing on other steps");
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
