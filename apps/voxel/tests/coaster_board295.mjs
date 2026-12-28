// Boarding a coaster (rails/boarding.js): from the station's standing spot at eye height, every way the owner may click boards, and the clicks that cannot board say why.
// Checked on every great coaster (the inverted one hangs its cart UNDER rails that hang 2.2 blocks over the cart's path) and the park's circuit: the car, the rails ahead and
// overhead, the deck's edge, the gate post; a block in hand; a click too far away and a click that misses.
// Run: node tests/coaster_board295.mjs     Exit code 1 when a check fails.
import {planAt} from "../src/game/structures.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {terrainFor} from "../src/game/places.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {Track} from "../src/game/rails/track.js";
import {RailNet} from "../src/game/rails/net.js";
import {Cart} from "../src/game/rails/cart.js";
import {segmentData} from "../src/game/coasters/plan.js";
import {railHang} from "../src/game/coasters/body.js";
import {DECK_HALF, GATE} from "../src/game/coasters/tunnels.js";
import {RIDGE_REQUEST, HYPER_REQUEST, EXTREME_REQUEST, WOODEN_REQUEST, INVERTED_REQUEST, LAUNCH_REQUEST, HELL_REQUEST, standAtStation} from "../src/game/coasters/demos.js";
import {coasterTrack} from "../src/game/themepark/coaster.js";
import {PLAYER} from "../src/game/player.js";
import {aimBoard, clickMessage, promptText, STATION, BOARD, NEAR} from "../src/game/rails/boarding.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
/** Pure function. A result as one short line (a track is its id). */
const show = r => JSON.stringify(r, (k, v) => k === "track" ? v?.id : v);
const sub = (a, b) => a.map((v, k) => v - b[k]), norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);

/** Natural coasters of the sample world (grid cells), and the forced requests of the demos. */
const CELLS = {wild: [-1, 1], sky: [0, -3]};
const FORCED = {ridge: RIDGE_REQUEST, hyper: HYPER_REQUEST, extreme: EXTREME_REQUEST, wooden: WOODEN_REQUEST, inverted: INVERTED_REQUEST, launch: LAUNCH_REQUEST, hell: HELL_REQUEST};
/** How far along the track (blocks) the rails aimed at "ahead" are from the stop. */
const RAILS_AHEAD = 4;

/** Pure function. A ray from the eye at a point: the unit direction. */
const lookAt = (eye, pt) => norm(sub(pt, eye));

/** Command. The scene of one coaster at its station: the tracks on a network, the waiting car, the standing spot and eye of the visitor. Returns what `check` needs. */
function scene(name, plan, style) {
  const {course, ranges} = plan.coaster;
  const tracks = ranges.map(([a, b], k) => { const d = segmentData(course, a, b); return new Track({pts: d.pts, ups: d.ups, zones: d.zones, id: `${name}#${k}`, flags: {coaster: true, great: true, style, hang: railHang(style)}}); });
  const stand = standAtStation(course);
  return {name, tracks, stand, hang: railHang(style), spots: course};
}

/** Command. The checks of one scene. */
function checkScene({name, tracks, stand, hang, deck: hasDeck = true}) {
  const track = tracks[0], zone = track.zones.find(z => z.kind === "station" && z.park), stop = zone.stop, net = new RailNet({getBlock: () => 0}, () => undefined);
  tracks.forEach(t => net.addSpline(t));
  const cart = new Cart({track, s: stop, v: 0}); cart.holdAt(zone, track); cart.refresh();
  const eye = [stand.x, stand.y + PLAYER.eye, stand.z], waiting = [{track, frame: cart.frame, s: cart.s}], base = {tracks: net.splines.values(), eye};
  const p = cart.frame.p, u = cart.frame.u, T = cart.frame.t, side = [-T[2], 0, T[0]];
  const aim = (pt, extra = {}) => { const o = {...base, tracks: net.splines.values(), waiting, dir: lookAt(eye, pt), block: null, holdsBlock: false, ...extra}; return aimBoard(o); };

  // 1. the car: its tub (low), and its rim
  for (const h of [0.1, 0.5]) { const r = aim(add(p, u, h)); check(`${name}: aimed at the car (${h} over its path) boards that car`, r?.kind === "board" && r.part === "car" && Math.abs(r.s - stop) < 0.01, show(r)); }
  // 2. the rails: ahead of the car along the track, and the rails overhead (an inverted coaster hangs them `hang` over the car)
  const ahead = track.sample(stop + RAILS_AHEAD, {p: [0, 0, 0], t: [0, 0, -1], u: [0, 1, 0], k: [0, 0, 0]}), railsAhead = add(ahead.p, ahead.u, hang);
  const noCar = aim(railsAhead, {waiting: []});
  check(`${name}: aimed at the rails ${RAILS_AHEAD} blocks ahead of the station stop${hang ? " (overhead)" : ""}, with no car waiting, boards at the stop`, noCar?.kind === "board" && Math.abs(noCar.s - stop) < 0.01, show(noCar));
  const overhead = aim(add(p, u, hang || 0.3), {waiting: []});
  check(`${name}: aimed at the rails right over the stop boards`, overhead?.kind === "board", show(overhead));
  // 3. the deck's edge and the gate post (blocks): the deck's top face, DECK_HALF to the side of the track at the stop; the gate post (GATE.side to the side, 3 high)
  if (hasDeck) {
  const deckY = Math.floor(p[1] - 0.25) - 1, deckAt = [Math.floor(p[0] + side[0] * DECK_HALF), deckY, Math.floor(p[2] + side[2] * DECK_HALF)];
  const deckPt = [deckAt[0] + 0.5, deckAt[1] + 1, deckAt[2] + 0.5], deck = aim(deckPt, {waiting: [], block: {x: deckAt[0], y: deckAt[1], z: deckAt[2], t: Math.hypot(...sub(deckPt, eye))}});
  check(`${name}: aimed at the deck's edge boards at the stop`, deck?.kind === "board" && deck.part === "station", show(deck));
  const first = track.P[0], T0 = track.T[0], side0 = [-T0[2], 0, T0[0]], postAt = [Math.floor(first[0] + side0[0] * GATE.side), Math.floor(first[1] - 0.25) + 3, Math.floor(first[2] + side0[2] * GATE.side)], postPt = postAt.map(v => v + 0.5);
  const post = aim(postPt, {waiting: [], block: {x: postAt[0], y: postAt[1], z: postAt[2], t: Math.hypot(...sub(postPt, eye))}});
  check(`${name}: aimed at the gate post boards`, post?.kind === "board", show(post));
  }
  if (!hasDeck) { // the park's coaster stands among other buildings: a block beside the station is that block's click, not a boarding
    const beside = [Math.floor(p[0] + side[0] * 2), Math.floor(p[1]), Math.floor(p[2] + side[2] * 2)], at2 = beside.map(v => v + 0.5), wall = aim(at2, {waiting: [], block: {x: beside[0], y: beside[1], z: beside[2], t: Math.hypot(...sub(at2, eye))}});
    check(`${name}: a block beside the station is not a boarding`, wall?.kind !== "board" || wall.part !== "station", show(wall));
  }
  // 4. a block in hand: the car boards (in front of the block aimed at), the rails and the deck say "put your block away"
  const carBlock = aim(add(p, u, 0.5), {holdsBlock: true, block: {x: Math.floor(p[0]), y: Math.floor(p[1]) - 2, z: Math.floor(p[2]), t: 20}});
  check(`${name}: a block in hand, aimed at the car in front of a block, boards`, carBlock?.kind === "board" && carBlock.part === "car", show(carBlock));
  const railsBlock = aim(railsAhead, {waiting: [], holdsBlock: true}), msg = clickMessage(railsBlock, "here");
  check(`${name}: a block in hand aimed at the rails says to put it away`, railsBlock?.kind === "held" && /Put your block away/.test(msg ?? ""), `${show(railsBlock)} ${msg}`);
  check(`${name}: the crosshair label says to ride, or to put the block away`, promptText(carBlock) === "Right-click to ride" && promptText(railsBlock) === "Put your block away to ride");
  // 5. too far (past reach, within the far reach): a message, no boarding. Stand back along the track's line: 12 blocks behind the stop's side.
  const back = add(eye, side, BOARD.reach + 6), far = aimBoard({...base, tracks: net.splines.values(), eye: back, waiting, dir: lookAt(back, add(p, u, 0.5)), block: null, holdsBlock: false});
  check(`${name}: aimed at the car from ${BOARD.reach + 6} blocks says to walk up`, far?.kind === "far" && /Walk up/.test(clickMessage(far, "here") ?? ""), show(far));
  const hidden = aimBoard({...base, tracks: net.splines.values(), eye: back, waiting, dir: lookAt(back, add(p, u, 0.5)), block: {x: 0, y: 0, z: 0, t: 3}, holdsBlock: false});
  check(`${name}: the same far aim with ground in the way says nothing (the click is for the ground)`, hidden === null, show(hidden));
  // 6. a miss near the car: a hint that names the car; with no car waiting: the train is on its way
  const missPt = add(add(p, u, 0.5), side, 2.4), miss = aim(missPt);
  check(`${name}: a click 2.4 blocks beside the car is a near miss with a hint`, miss?.kind === "near" && /Right-click the car/.test(clickMessage(miss, "here") ?? ""), show(miss));
  const away = aim(missPt, {waiting: []});
  check(`${name}: the same click with no car in the station says the train is on its way`, (away?.kind === "near") && clickMessage(away, "away") === "The train is on its way, wait at the station", show(away));
  // 7. looking at the sky from the station: nothing to say
  const sky = aim(add(eye, [0, 1, 0], 30));
  if (hang || eye[1] - p[1] > 1.2) check(hang ? `${name}: looking straight up at the overhead rails boards` : `${name}: looking straight up from the platform does not board`, hang ? sky?.kind === "board" : sky === null || sky.kind !== "board", show(sky));
  const away2 = aim(add(eye, norm([side[0], 0.3, side[2]]), 100));
  check(`${name}: looking out over the side to the sky does not board`, away2 === null || away2.kind !== "board", show(away2));
  // 8. the old rule (a ray within 0.9 of the cart's path, reach 5) misses the rails of an inverted coaster: the owner's click
  if (hang) { const old = net.rayTrack(eye, lookAt(eye, railsAhead), 5, 0.9); check(`${name}: (the old rule of 0.9 blocks round the cart's path misses the overhead rails)`, old === null, show(old && {s: old.s, t: old.t})); }
  // 9. the whole station deck reachable: from the standing spot the car, and the first sample of the station, are within reach
  const d = Math.hypot(...sub(p, eye));
  check(`${name}: the car is within reach (${d.toFixed(1)} blocks) of the standing spot`, d <= BOARD.reach);
}

const gen = terrainFor(UNIVERSE_SEED), scenes = [];
for (const style of ["ridge", "wild", "hyper", "extreme", "sky", "wooden", "inverted", "launch", "hell"]) scenes.push(scene(style, FORCED[style] ? forcedPlan(gen, FORCED[style]) : planAt(gen, "greatcoaster", ...CELLS[style]), style));
// the park's circuit: one track, a station at the start
const park = coasterTrack([0, 0, 0]), parkStand = {x: park.P[8][0], y: Math.floor(park.P[8][1] - 0.25), z: park.P[8][2]};
scenes.push({name: "park", tracks: [park], stand: parkStand, hang: 0, deck: false});
for (const s of scenes) checkScene(s);

check("station footprint matches the deck and the gate (tunnels.js DECK_HALF, GATE)", STATION.half >= GATE.side + 0.5 && STATION.half >= DECK_HALF + 0.5 && STATION.over >= GATE.height + 1, show({STATION, DECK_HALF, GATE}));
check("a near miss radius is wider than the boarding radius", NEAR.radius > BOARD.radius && NEAR.farReach > BOARD.reach);
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
