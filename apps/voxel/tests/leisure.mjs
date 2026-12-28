// The shared part of the alley's games (src/game/leisure/): seats and turns of a match (match.js), the registered blocks, and two players' copies of one lane
// kept the same by the `play` messages, with a fake network between two fake games. No browser: the meshes are made, the canvas of the score board is a stub.
// Usage (from apps/voxel):  node tests/leisure.mjs
import assert from "node:assert/strict";
import * as THREE from "three";

globalThis.document = {createElement: () => ({width: 0, height: 0, getContext: () => new Proxy({}, {get: () => () => {}, set: () => true})})};

const {newMatch, seat, leave, whoseTurn, mayShoot, parsePlay, tableKey, SEATS} = await import("../src/game/leisure/match.js");
const {Leisure} = await import("../src/game/leisure/runtime.js");
const {blocks, ID, FACING_STEP} = await import("../src/game/blocks.js");
const {items, ITEM, recipes} = await import("../src/game/items.js");
const {laneLength} = await import("../src/game/leisure/bowlsite.js");
const {scoreGame, newGame} = await import("../src/game/leisure/bowling.js");
const {poolKey, tableColor, poolTileRecipes, CLOTH_HEIGHT} = await import("../src/game/leisure/poolblocks.js");
const {toWorld} = await import("../src/game/leisure/frame.js");
const {CUE, startBalls} = await import("../src/game/leisure/pool.js");

let count = 0;
/** Command. Runs one named assertion block and prints it. */
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };
const make = n => ({players: n});

test("match: players are sorted by id, a third is refused, any change starts a fresh game", () => {
  let m = newMatch("bowl", "k", make);
  m = seat(m, {id: "b", name: "Bea"}, make).match;
  const ab = seat(m, {id: "a", name: "Al"}, make);
  assert.equal(ab.status, "joined");
  assert.deepEqual(ab.match.players.map(p => p.id), ["a", "b"]);
  assert.equal(ab.match.game.players, 2);
  assert.equal(seat(ab.match, {id: "c", name: "Cy"}, make).status, "full");
  assert.equal(seat(ab.match, {id: "a", name: "Al"}, make).status, "already");
  assert.equal(SEATS, 2);
  const one = leave(ab.match, "a", make);
  assert.deepEqual(one.players.map(p => p.id), ["b"]);
  assert.equal(one.game.players, 1);
  assert.equal(leave(one, "zz", make), one, "nobody left: the same match");
});
test("match: only the player to move may shoot, with the next number", () => {
  let m = seat(seat(newMatch("bowl", "k", n => ({players: n, turn: 0})), {id: "a", name: "A"}, n => ({players: n, turn: 0})).match, {id: "b", name: "B"}, n => ({players: n, turn: 0})).match;
  assert.equal(whoseTurn(m).id, "a");
  assert.equal(mayShoot(m, "a", 0), null);
  assert.match(mayShoot(m, "b", 0), /not b's turn/);
  assert.match(mayShoot(m, "a", 1), /not the next shot/);
});
test("messages: good ones pass, bad ones throw", () => {
  assert.equal(parsePlay({a: "join", g: "bowl", t: "1,2,3", name: "Bea"}).a, "join");
  assert.equal(parsePlay({a: "shot", g: "bowl", t: "1,2,3", n: 0, s: [1, 2, 3, 4]}).n, 0);
  assert.throws(() => parsePlay({a: "dance"}), /bad play message/);
  assert.throws(() => parsePlay({a: "shot", g: "bowl", t: "k", n: 0, s: [1, 2, 3]}), /bad play message/);
  assert.throws(() => parsePlay({a: "shot", g: "bowl", t: "k", n: 0, s: [1, 2, 3, NaN]}), /bad play message/);
  assert.throws(() => parsePlay(null), /bad play message/);
  assert.equal(tableKey(1, 2, -3), "1,2,-3");
});

test("blocks: the deck in four facings, two lane axes, a rack; each has an item and a recipe from existing items", () => {
  for (const key of ["pin_deck", "pin_deck_e", "pin_deck_s", "pin_deck_w", "bowling_lane", "bowling_lane_x", "ball_rack"]) assert.ok(ID[key] > 0, key);
  for (const key of ["pin_deck", "bowling_lane", "ball_rack"]) {
    assert.ok(ITEM[key] > 0, `item ${key}`);
    assert.ok(items[ITEM[key]].desc.length > 10, `${key} has a tooltip`);
    assert.ok(recipes.some(r => r.out === key && r.station === "bench"), `recipe ${key}`);
  }
  for (let f = 0; f < 4; f++) assert.equal(blocks[ID[f ? `pin_deck_${"nesw"[f]}` : "pin_deck"]].facing, f);
  assert.equal(blocks[ID.pin_deck].bowl, "deck");
  assert.equal(blocks[ID.bowling_lane_x].bowl, "lane");
  assert.equal(blocks[ID.pin_deck_s].placeVia({}, 0), ID.pin_deck_s, "the front of a deck faces the player: looking north, the front faces south");
  assert.equal(blocks[ID.bowling_lane].placeVia({}, 1), ID.bowling_lane_x, "looking east, the lane runs east to west");
  assert.equal(blocks[ID.bowling_lane].placeVia({}, 0), ID.bowling_lane);
});

/** Query. A fake world with a deck at (0, 64, 0) opening toward `facing` and `lanes` lane blocks in a row out of its front. */
function fakeAlley(facing, lanes) {
  const cells = new Map(), [fx, fz] = FACING_STEP[facing];
  cells.set("0,64,0", ID[facing ? `pin_deck_${"nesw"[facing]}` : "pin_deck"]);
  for (let k = 1; k <= lanes; k++) cells.set(`${fx * k},64,${fz * k}`, fz !== 0 ? ID.bowling_lane : ID.bowling_lane_x);
  return (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0;
}

test("a lane is the row of lane blocks out of the front of the deck, on the right axis", () => {
  for (let f = 0; f < 4; f++) {
    const get = fakeAlley(f, 5);
    assert.equal(laneLength(get, {x: 0, y: 64, z: 0, facing: f}), 5, `facing ${f}`);
  }
  assert.equal(laneLength(fakeAlley(0, 0), {x: 0, y: 64, z: 0, facing: 0}), 0);
  const wrong = new Map([["0,64,0", ID.pin_deck], ["0,64,-1", ID.bowling_lane_x]]);
  assert.equal(laneLength((x, y, z) => wrong.get(`${x},${y},${z}`) ?? 0, {x: 0, y: 64, z: 0, facing: 0}), 0, "a lane across the deck is not its lane");
});

/** Command. A fake game for one player: a scene, a world, a body at the near end of the lane, and a network that delivers to the other game. */
function fakeGame(id, name, get) {
  const messages = [], game = {
    renderer: {scene: new THREE.Scene()}, world: {getBlock: get}, said: [], sounds: [],
    player: {body: {x: 0.5, y: 64, z: -6.5}, sneaking: false, eye: [0.5, 65.6, -6.5], dir: [0, -0.22, 1]},
    say: text => game.said.push(text), sound: name => game.sounds.push(name),
    net: {selfId: id, me: {display: name}, transport: {}, online: {hiPeers: () => game.peers, broadcast: (type, payload) => messages.push({type, payload, to: null})}, send: (type, payload, to) => messages.push({type, payload, to}), report: err => { throw err; }},
    peers: [],
  };
  game.out = messages;
  game.leisure = new Leisure(game);
  return game;
}

/** Command. Moves every queued message to its receiver (`to` null: everybody else). */
function deliver(games) {
  let moved = true;
  while (moved) {
    moved = false;
    for (const from of games) for (const m of from.out.splice(0)) for (const to of games) {
      if (to === from || (m.to && m.to !== to.net.selfId)) continue;
      moved = true;
      to.leisure.onRemote({id: from.net.selfId, display: from.net.me.display}, m.payload);
    }
  }
}

/** Command. Runs frames of a game pair until nothing rolls at either. */
function settle(games) {
  for (let i = 0; i < 3000 && games.some(g => [...g.leisure.sites.values()].some(s => s.run)); i++) for (const g of games) g.leisure.update(1 / 30);
}

test("two players on one lane: seats agree, turns alternate, both copies play the same game", () => {
  const get = fakeAlley(0, 6);
  const A = fakeGame("peer-a", "Ann", get), B = fakeGame("peer-b", "Bo", get);
  A.peers = [{id: "peer-b"}]; B.peers = [{id: "peer-a"}];
  for (const g of [A, B]) g.leisure.rescan();
  const siteA = [...A.leisure.sites.values()][0], siteB = [...B.leisure.sites.values()][0];
  assert.ok(siteA && siteB, "both found the lane");
  assert.equal(siteA.laneLen, 6);
  assert.equal(A.leisure.use({target: {x: 0, y: 64, z: 0}}, null, A.player), true, "a right click on the deck sits Ann down");
  deliver([A, B]);
  assert.equal(siteA.seated, true);
  assert.equal(siteB.seated, false, "Bo only watches until he sits");
  assert.deepEqual(siteB.match.players.map(p => p.name), ["Ann"], "Bo sees Ann at the table");
  B.leisure.use({target: {x: 0, y: 64, z: -3}}, null, B.player); // a lane block
  deliver([A, B]);
  for (const s of [siteA, siteB]) assert.deepEqual(s.match.players.map(p => p.id), ["peer-a", "peer-b"], "same seats on both");
  assert.equal(siteA.myTurn, true); assert.equal(siteB.myTurn, false);
  // Bo cannot roll out of turn
  B.leisure.use({target: null}, null, B.player);
  assert.ok(B.said.some(t => /Wait for Ann/.test(t)));
  assert.equal(B.out.length, 0, "an out of turn click sends nothing");
  // Ann rolls at the head pin
  A.leisure.use({target: null}, null, A.player);
  assert.ok(siteA.run, "Ann's ball is rolling");
  deliver([A, B]);
  assert.ok(siteB.run, "and so is the copy on Bo's machine");
  settle([A, B]);
  assert.deepEqual(siteA.match.game.rolls, siteB.match.game.rolls, "the same pins fell");
  assert.equal(siteA.match.shot, 1); assert.equal(siteB.match.shot, 1);
  assert.ok(siteA.match.game.rolls[0][0] >= 1, `Ann knocked ${siteA.match.game.rolls[0][0]}`);
  const turnAfter = siteA.match.game.turn;
  assert.equal(turnAfter, siteB.match.game.turn, "same turn");
  assert.ok(A.said.some(t => /Ann: /.test(t)));
  // play the whole game: whoever's turn it is rolls at the head pin from slightly different aims
  let guard = 0;
  while (!siteA.match.game.over && guard++ < 60) {
    const mover = siteA.match.game.turn === 0 ? A : B, other = mover === A ? B : A;
    mover.player.dir = [((guard % 7) - 3) * 0.006, -0.22, 1];
    mover.leisure.use({target: null}, null, mover.player);
    deliver([A, B]); settle([A, B]);
    assert.deepEqual(siteA.match.game.rolls, siteB.match.game.rolls, `copies agree after ball ${guard}`);
    void other;
  }
  assert.equal(siteA.match.game.over, true, "the game ended");
  assert.equal(siteB.match.game.over, true);
  assert.ok(scoreGame(siteA.match.game.rolls[0]).total >= 0);
  assert.ok(A.said.some(t => /Game over/.test(t)), "the end is announced");
});

test("a third player is told the table is taken, and a player who leaves frees a seat", () => {
  const get = fakeAlley(2, 3);
  const A = fakeGame("peer-a", "Ann", get), B = fakeGame("peer-b", "Bo", get), C = fakeGame("peer-c", "Cy", get);
  A.peers = [{id: "peer-b"}, {id: "peer-c"}]; B.peers = [{id: "peer-a"}, {id: "peer-c"}]; C.peers = [{id: "peer-a"}, {id: "peer-b"}];
  for (const g of [A, B, C]) { g.leisure.rescan(); g.player.body = {x: 0.5, y: 64, z: 4.5}; }
  const sites = [A, B, C].map(g => [...g.leisure.sites.values()][0]);
  A.leisure.use({target: {x: 0, y: 64, z: 0}}, null, A.player); deliver([A, B, C]);
  B.leisure.use({target: {x: 0, y: 64, z: 0}}, null, B.player); deliver([A, B, C]);
  C.leisure.use({target: {x: 0, y: 64, z: 0}}, null, C.player); deliver([A, B, C]);
  assert.equal(sites[2].seated, false);
  assert.ok(C.said.some(t => /taken|are playing/.test(t)), C.said.join(" | "));
  A.player.sneaking = true;
  A.leisure.use({target: null}, null, A.player); deliver([A, B, C]);
  assert.deepEqual(sites[1].match.players.map(p => p.id), ["peer-b"]);
  assert.equal(sites[1].match.game.players, 1, "a game on your own starts afresh");
  C.leisure.use({target: {x: 0, y: 64, z: 0}}, null, C.player); deliver([A, B, C]);
  assert.equal(sites[2].seated, true, "now there is room");
});

test("a block in hand places instead of playing; solo play works with no network", () => {
  const get = fakeAlley(1, 4), A = fakeGame("local", "Ann", get);
  A.net = null; A.player.body = {x: 4.5 + 4, y: 64, z: 0.5};
  A.player.dir = [-1, -0.2, 0]; A.player.eye = [8.5, 65.6, 0.5];
  A.leisure.rescan();
  assert.equal(A.leisure.use({target: {x: 0, y: 64, z: 0}}, {kind: "block"}, A.player), false);
  assert.equal(A.leisure.use({target: {x: 0, y: 64, z: 0}}, null, A.player), true);
  const site = [...A.leisure.sites.values()][0];
  assert.equal(site.seated, true);
  assert.equal(site.names()[0], "You");
  A.leisure.use({target: null}, null, A.player);
  assert.ok(site.run, "rolled alone");
  settle([A]);
  assert.equal(site.match.game.rolls[0].length, 1);
  assert.equal(site.match.shot, 1);
});

test("a right click on a finished game starts a new one", () => {
  const get = fakeAlley(1, 4), A = fakeGame("local", "Ann", get);
  A.net = null; A.player.body = {x: 8.5, y: 64, z: 0.5}; A.player.dir = [-1, -0.2, 0]; A.player.eye = [8.5, 65.6, 0.5];
  A.leisure.rescan();
  A.leisure.use({target: {x: 0, y: 64, z: 0}}, null, A.player);
  const site = [...A.leisure.sites.values()][0];
  site.match.game = {...site.match.game, over: true, rolls: [[10, 10, 10]]};
  assert.equal(A.leisure.use({target: null}, null, A.player), true);
  assert.equal(site.seated, true, "still at the lane");
  assert.equal(site.match.game.over, false); assert.deepEqual(site.match.game.rolls, [[]], "a fresh game");
});

/* ---------------------------------------------------------------- pool ---------------------------------------------------------------- */

test("pool blocks: both halves in four facings, an item and a bench recipe each, the top tile differs by facing", () => {
  for (let h = 0; h < 2; h++) for (let f = 0; f < 4; f++) {
    const key = poolKey(h, f), b = blocks[ID[key]];
    assert.ok(ID[key] > 0, key);
    assert.equal(b.facing, f); assert.equal(b.pool, h ? "left" : "right");
    assert.equal(b.placeVia({}, (f + 2) % 4), ID[key], "the front faces the player");
  }
  for (const key of ["pool_right", "pool_left"]) {
    assert.ok(ITEM[key] > 0, `item ${key}`);
    assert.ok(items[ITEM[key]].desc.length > 10, `${key} has a tooltip`);
    assert.ok(recipes.some(r => r.out === key && r.station === "bench"), `recipe ${key}`);
  }
  const tops = new Set(Array.from({length: 4}, (_, f) => blocks[ID[poolKey(0, f)]].boxes[0][6][2]));
  assert.equal(tops.size, 4, "each facing has its own top tile");
});

test("pool tops: the cloth, rails and pockets are the same table in every facing (the top is the facing-0 top turned)", () => {
  const recipes_ = poolTileRecipes(), paint = name => { const px = []; recipes_[name]({each: fn => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px[y * 16 + x] = fn(x, y).join(","); }}, null, () => 0.9); return px; };
  for (let h = 0; h < 2; h++) {
    const base = paint(`pool_top_${h ? "left" : "right"}_0`);
    for (let f = 1; f < 4; f++) {
      const turned = paint(`pool_top_${h ? "left" : "right"}_${f}`);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        let px = x, py = y;
        for (let k = 0; k < f; k++) [px, py] = [15 - py, px]; // a quarter turn, as turnBox does
        assert.equal(turned[py * 16 + px], base[y * 16 + x], `half ${h} facing ${f} texel ${x},${y}`);
      }
    }
  }
  assert.equal(tableColor(0.8, 0.4, 0.9).join(), "42,134,80", "cloth");
  assert.equal(tableColor(0.8, 0.05, 0.5).join(), "112,70,40", "rail");
  assert.equal(tableColor(0.19, 0.19, 0.9).join(), "12,12,14", "a corner pocket is dark");
});

/** Query. A fake world with a Pool Table Right at (0, 64, 0) facing `facing` and (unless `missing`) its Left beside it. */
function fakeTable(facing, missing = false) {
  const cells = new Map(), [ax, az] = FACING_STEP[(facing + 1) % 4];
  cells.set("0,64,0", ID[poolKey(0, facing)]);
  if (!missing) cells.set(`${ax},64,${az}`, ID[poolKey(1, facing)]);
  return (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0;
}

test("a table's frame: u runs from the right half over the left, v from the front rail to the back, in every facing", () => {
  for (let f = 0; f < 4; f++) {
    const G = fakeGame("local", "Ann", fakeTable(f)); G.leisure.rescan();
    const site = [...G.leisure.sites.values()][0], [ax, az] = FACING_STEP[(f + 1) % 4], [fx, fz] = FACING_STEP[f], at = (u, v) => toWorld(site.frame, u, v, []).map(n => Math.round(n * 1000) / 1000);
    assert.deepEqual(at(0.5, 0.5), [0.5, 0.5], `the middle of the right half, facing ${f}`);
    assert.deepEqual(at(1.5, 0.5), [0.5 + ax, 0.5 + az], "the middle of the left half");
    assert.deepEqual(at(0.5, 0), [0.5 + fx / 2, 0.5 + fz / 2], "the front rail is on the side the block faces");
    assert.equal(site.owns(0, 64, 0), true); assert.equal(site.owns(ax, 64, az), true); assert.equal(site.owns(-ax, 64, -az), false);
    assert.ok(Math.abs(site.top - 64 - CLOTH_HEIGHT) < 1e-9);
  }
});

test("a table without its left half cannot be played, and a left half that is broken stands the player up", () => {
  const G = fakeGame("local", "Ann", fakeTable(0, true)); G.leisure.rescan();
  const site = [...G.leisure.sites.values()][0];
  assert.equal(G.leisure.use({target: {x: 0, y: 64, z: 0}}, null, G.player), true);
  assert.equal(site.seated, false);
  assert.ok(G.said.some(t => /Left/.test(t)), G.said.join(" | "));
  const cells = new Map([["0,64,0", ID.pool_right], ["1,64,0", ID.pool_left]]), G2 = fakeGame("local", "Ann", (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0);
  G2.leisure.rescan();
  const site2 = [...G2.leisure.sites.values()][0];
  G2.leisure.use({target: {x: 1, y: 64, z: 0}}, null, G2.player);
  assert.equal(site2.seated, true);
  cells.delete("1,64,0"); site2.refresh();
  assert.equal(site2.seated, false, "the table is gone: the player stands");
});

test("two players on one pool table: seats agree, the break and the turns match on both copies for a whole run of shots", () => {
  const get = fakeTable(0);
  const A = fakeGame("peer-a", "Ann", get), B = fakeGame("peer-b", "Bo", get);
  A.peers = [{id: "peer-b"}]; B.peers = [{id: "peer-a"}];
  for (const g of [A, B]) { g.leisure.rescan(); g.player.body = {x: 1, y: 64, z: -1.5}; g.player.eye = [1, 65.6, -1.5]; }
  const siteA = [...A.leisure.sites.values()][0], siteB = [...B.leisure.sites.values()][0];
  assert.equal(siteA.kind, "pool");
  A.leisure.use({target: {x: 0, y: 64, z: 0}}, null, A.player); deliver([A, B]);
  B.leisure.use({target: {x: 1, y: 64, z: 0}}, null, B.player); deliver([A, B]);
  for (const s of [siteA, siteB]) assert.deepEqual(s.match.players.map(p => p.id), ["peer-a", "peer-b"]);
  assert.equal(siteA.myTurn, true); assert.equal(siteB.myTurn, false);
  B.leisure.use({target: null}, null, B.player);
  assert.ok(B.said.some(t => /Wait for Ann/.test(t)));
  assert.equal(B.out.length, 0, "an out of turn click sends nothing");
  /** Command. The mover shoots toward table spot (u, v) on the cloth plane. */
  const shootAt = (g, u, v) => { const top = 64 + CLOTH_HEIGHT, e = g.player.eye, tx = u, tz = v, d = [tx - e[0], top - e[1], tz - e[2]], n = Math.hypot(...d); g.player.dir = d.map(c => c / n); g.leisure.use({target: null}, null, g.player); };
  let moves = 0;
  for (let n = 0; n < 14 && !siteA.match.game.over; n++) {
    const mover = siteA.match.game.turn === 0 ? A : B, cue = siteA.match.game.balls[CUE];
    const aim = n === 0 ? [1.9, 0.5] : [Math.min(1.7, Math.max(0.4, cue[0] + 0.6 * Math.cos(n))), Math.min(0.8, Math.max(0.2, cue[1] + 0.4 * Math.sin(n * 2.3)))];
    shootAt(mover, aim[0], aim[1]);
    assert.ok([siteA, siteB].some(s => s.run), `shot ${n} is rolling`);
    deliver([A, B]); settle([A, B]); moves++;
    assert.deepEqual(siteA.match.game, siteB.match.game, `both copies agree after shot ${n}`);
    assert.equal(siteA.match.shot, moves);
  }
  assert.ok(A.said.some(t => /Foul|potted|Nothing potted/.test(t)), A.said.join(" | "));
  assert.notDeepEqual(siteA.match.game.balls, startBalls(), "the break moved the balls");
});

console.log(`${count} leisure checks passed`);
