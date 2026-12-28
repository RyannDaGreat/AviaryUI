// The full-size bowling alley (src/game/leisure/alley*.js), without a browser: the lane's measures, the physics of a roll (the same shot gives the same pins, a gutter ball,
// a hook that reaches the pocket, a strike), the shot message, the blocks and the balls as items, and the blocks the Rec Hall is built from.
// The scoring rules themselves (strikes, spares, the tenth frame, 300) are tests/bowling.mjs; here a whole game is rolled through the physics and scored by them.
// Usage (from apps/voxel):  node tests/alley.mjs
import assert from "node:assert/strict";

const {SPOTS, BALLS, LANE_HALF, PIT_U, HEAD_U, BALL_R, PIN_R, makeShot, ballSpeed, ballAt, makeAlley, playAlley, previewBall, pinSpots} = await import("../src/game/leisure/alley.js");
const {standingAfter, freshRack, newGame, applyRoll, scoreGame, countStanding} = await import("../src/game/leisure/bowling.js");
const {parsePlay} = await import("../src/game/leisure/match.js");
const {blocks, ID} = await import("../src/game/blocks.js");
const {items, ITEM, recipes} = await import("../src/game/items.js");
const {ballItemKey} = await import("../src/game/leisure/alleyitems.js");
const {alleyKey} = await import("../src/game/leisure/alleyblocks.js");

let count = 0;
/** Command. Runs one named assertion block and prints it. */
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };
const rack = freshRack();
const down = s => 10 - countStanding(standingAfter(s));

test("measures: a lane is three blocks of boards, 18 to the head pin, and the ten pins fit between the gutters", () => {
  assert.equal(LANE_HALF * 2, 3);
  assert.equal(HEAD_U, 18);
  assert.equal(SPOTS.length, 10);
  assert.deepEqual(SPOTS[0], [18, 0]);
  for (const [u, v] of SPOTS) { assert.ok(Math.abs(v) + PIN_R < LANE_HALF); assert.ok(u + PIN_R < PIT_U); }
  assert.ok(SPOTS[9][1] - SPOTS[6][1] > 2 * PIN_R * 2, "neighbouring pins are a pin apart or more");
  assert.deepEqual(pinSpots(), SPOTS);
  assert.ok(BALL_R * 2 < 0.87 - PIN_R * 2 + 0.1, "a ball is about as wide as the gap between two pins");
});

test("balls: six of them, three weights, a heavy ball is thrown slower, a row of six racks shows each once", () => {
  assert.equal(BALLS.length, 6);
  assert.deepEqual([...new Set(BALLS.map(b => b.tier))], [0, 1, 2]);
  assert.ok(ballSpeed(1, 4) < ballSpeed(1, 0));
  assert.equal(ballSpeed(0, 0), 6);
  assert.equal(new Set(Array.from({length: 6}, (_, i) => ballAt(100 + i, 62, -40))).size, 6);
});

test("a shot: five rounded numbers; a backward throw is refused", () => {
  assert.deepEqual(makeShot(0, 0, 0, 0, 0), [0, 6, 0, 0, 0]);
  assert.equal(makeShot(0, Math.PI, 1, 0, 0), null);
  assert.equal(makeShot(0.123456789, 0, 1, 0.5, 3).length, 5);
  assert.equal(makeShot(0.123456789, 0, 1, 0.5, 3)[0], 0.1235);
  assert.equal(parsePlay({a: "shot", g: "alley", t: "1,2,3", n: 0, s: makeShot(0, 0, 1, 0, 0)}).s.length, 5);
  assert.throws(() => parsePlay({a: "shot", g: "alley", t: "1,2,3", n: 0, s: [1, 2, 3]}));
});

test("physics: the same shot gives the same pins and the same end, every time", () => {
  const shot = makeShot(-0.3, 0.02, 0.8, 0.4, 2), a = playAlley(rack, shot), b = playAlley(rack, shot);
  assert.deepEqual(standingAfter(a), standingAfter(b));
  assert.deepEqual([...a.x], [...b.x]);
  assert.equal(a.time, b.time);
});

test("physics: a ball thrown off the boards runs down the gutter and knocks nothing; a ball at the boards' edge does the same", () => {
  assert.equal(down(playAlley(rack, makeShot(1.45, 0.1, 0.6, 0, 1))), 0);
  assert.equal(down(playAlley(rack, makeShot(0, 0, 0.6, 1, 1))) < 10, true);
  assert.equal(down(playAlley(rack, makeShot(-1.4, -0.2, 0.6, 0, 3))), 0);
});

test("physics: a straight ball down the middle hits the head pin and knocks several; a hook from the edge reaches the pocket and strikes", () => {
  const straight = playAlley(rack, makeShot(0, 0, 1, 0, 4));
  assert.ok(down(straight) >= 4, `straight ball knocked ${down(straight)}`);
  assert.ok(straight.hit >= 1);
  let strikes = 0;
  for (let v = -1.5; v <= 1.5; v += 0.1) if (down(playAlley(rack, makeShot(v, 0, 1, 1, 4))) === 10) strikes++;
  assert.ok(strikes > 0, "some hooked shot strikes");
});

test("physics: a hook pulls the ball the way of its spin (and the other way for the other sign)", () => {
  const end = spin => { const out = new Float64Array(400); const n = previewBall(makeShot(0, 0, 0.6, spin, 0), 0.05, out); return out[2 * n - 1]; };
  assert.ok(end(1) > 0.5);
  assert.ok(end(-1) < -0.5);
  assert.ok(Math.abs(end(0)) < 1e-9);
});

test("physics: a roll always ends (it is settled or timed out), and a ball that stops short of the pins leaves all ten", () => {
  const slow = makeAlley(rack, [0, 0.3, 0, 0, 0]), s = playAlley(rack, [0, 0.3, 0, 0, 0]);
  assert.ok(slow.mass[0] > 0 && s.time < 16);
  assert.equal(down(s), 0);
});

test("a whole game rolled through the physics is scored by the rules: ten pins or fewer a ball, two balls a frame, the game ends", () => {
  let game = newGame(1), balls = 0;
  const aim = [[0, 1], [-0.6, 1], [0.6, -1], [0, 0]];
  while (!game.over && balls < 30) {
    const [v, spin] = aim[balls % aim.length], roll = playAlley(game.standing, makeShot(v, 0, 1, spin, 4 - (balls % 2)));
    game = applyRoll(game, standingAfter(roll)); balls++;
  }
  assert.equal(game.over, true);
  assert.ok(balls >= 11 && balls <= 21, `${balls} balls`);
  const total = scoreGame(game.rolls[0]).total;
  assert.ok(total > 0 && total <= 300, `score ${total}`);
});

test("blocks and items: the pinsetter, the ball return and the rack in four facings; six ball items; the three blocks have items and recipes", () => {
  for (const stem of ["pinsetter", "ball_return", "bowling_rack"]) {
    for (let f = 0; f < 4; f++) { const b = blocks[ID[alleyKey(stem, f)]]; assert.equal(b.facing, f); assert.equal(b.item, stem); assert.ok(b.boxes.length > 1); }
    assert.ok(ITEM[stem] !== undefined, `${stem} item`);
    assert.ok(recipes.some(r => r.out === stem && r.station === "bench"), `${stem} recipe`);
  }
  assert.equal(blocks[ID.pinsetter].bowl, "alley");
  assert.equal(blocks[ID.ball_return].bowl, "return");
  assert.equal(blocks[ID.bowling_rack].bowl, "rack");
  BALLS.forEach((_, i) => { const it = items[ITEM[ballItemKey(i)]]; assert.equal(it.kind, "gadget"); assert.equal(it.stack, 1); assert.equal(it.icon.kind, "bowling_ball"); });
  assert.ok(ID.pinsetter > ID.pool_left_w, "the new blocks come after the pool table's");
});

// ---- the Rec Hall, built into a mock world: every block id exists, every piece of furniture exists, nothing lands outside the hall, and the lanes keep their parts
const {buildHallBlocks, builderFor, HALL, LANES, pinsetterAt} = await import("../src/game/leisure/hall.js");
const {HALL_SOUNDS, ROOMS} = await import("../src/game/leisure/hallrooms.js");
const {STAFF, staffSpots} = await import("../src/game/leisure/hallstaff.js");
const {LANE_STYLES, styleOfFloor} = await import("../src/game/leisure/lanestyle.js");
const {WING, sealCells} = await import("../src/game/leisure/hallwing.js");
const {patronShot} = await import("../src/game/leisure/alley.js");

test("the Rec Hall builds: all ids and pieces exist, all cells are inside the hall, four lanes with pinsetters and returns, six racks per pair", () => {
  const o = {x: 100, y: 40, z: -300}, cells = new Map();
  const world = {setBlock(x, y, z, id) {
    assert.ok(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z), `whole cell ${x},${y},${z}`);
    assert.ok(Number.isInteger(id) && id >= 0 && id < blocks.length, `block id ${id} at ${x - o.x},${y - o.y},${z - o.z}`);
    cells.set(`${x - o.x},${y - o.y},${z - o.z}`, id);
  }};
  buildHallBlocks(builderFor(world, o));
  for (const key of cells.keys()) {
    const [x, y, z] = key.split(",").map(Number);
    assert.ok(x >= HALL.x0 && x <= HALL.x1 && z >= HALL.z0 && z <= HALL.z1 && y >= -2 && y <= HALL.wall + 1, "inside the hall: " + key);
  }
  const count = name => [...cells.values()].filter(id => id === ID[name]).length;
  assert.equal(count(alleyKey("pinsetter", 0)), LANES.x.length);
  assert.equal(count(alleyKey("ball_return", 0)), 3);
  assert.equal(count(alleyKey("bowling_rack", 2)), 12);
  assert.equal([0, 1, 2, 3].reduce((n, f) => n + count(alleyKey("bowling_rack", f)), 0), 18, "six racks beside each of three ball returns");
  assert.equal(count("pool_table_cell"), 14);
  LANES.x.forEach((cx, i) => assert.equal(cells.get([cx, -2, LANES.foul + LANES.length].join(",")), ID[alleyKey("pinsetter", 0)], "pinsetter of lane " + i));
  assert.deepEqual(pinsetterAt({x: 0, y: 0, z: 0}, 1), [LANES.x[1], -2, LANES.foul + LANES.length]);
  assert.ok(HALL_SOUNDS.length >= 5);
  for (const {x, z} of staffSpots({x: 0, y: 0, z: 0})) assert.ok(x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1 + 3, "staff start inside the hall");
  assert.equal(new Set(STAFF.map(p => p.id)).size, STAFF.length, "staff ids are unique");
  assert.equal(LANES.style.length, LANES.x.length);
  for (const st of LANES.style) assert.ok(LANE_STYLES[st], "style exists: " + st);
  for (const [x, y, z] of sealCells()) assert.ok(x >= HALL.x0 && x <= HALL.x1 && z >= HALL.z0 && z <= HALL.z1 && y >= 0, "seal inside hall");
  assert.ok(WING.fame.seal.height > 0);
});

test("lane styles: floor block picks the style, only the kids lane has bumpers, bumpers keep a wide ball on the boards", () => {
  assert.equal(styleOfFloor("plaster_yellow"), "kids");
  assert.equal(styleOfFloor("plaster_black"), "cosmic");
  assert.equal(styleOfFloor("nonsense"), "classic");
  assert.deepEqual(Object.keys(LANE_STYLES).filter(k => LANE_STYLES[k].bumpers), ["kids"]);
  const wide = makeShot(1.45, 0.1, 0.6, 0, 1);
  assert.equal(down(playAlley(rack, wide)), 0, "gutter without bumpers");
  assert.ok(down(playAlley(rack, wide, true)) > 0, "bumpers bring the ball back");
});

test("patrons throw real shots: any random draw gives a shot that rolls, and a mid draw is the same shot every time", () => {
  assert.deepEqual(patronShot(() => 0.5), patronShot(() => 0.5));
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let knocked = 0, gutters = 0;
  for (let i = 0; i < 60; i++) { const shot = patronShot(rand); assert.equal(shot.length, 5); const r = playAlley(rack, shot); knocked += down(r); if (down(r) === 0) gutters++; }
  assert.ok(knocked > 60 * 2, "patrons knock pins down on average: " + knocked / 60);
});

// ---- the full-size pool table (leisure/bigpool*.js)
const {bigTableCells, paintTable} = await import("../src/game/leisure/bigpoolsite.js");
const {bigPoolKey, TABLE_K, TABLE_CELLS} = await import("../src/game/leisure/bigpoolblocks.js");
const {makeFrame, toWorld, toLocal} = await import("../src/game/leisure/frame.js");
const {LENGTH, WIDTH, RAIL, BALL_R: POOL_BALL_R, POCKETS} = await import("../src/game/leisure/pool.js");

test("pool table: eight cells for any facing, the long side of four along the quarter turn, the corner block first", () => {
  for (let f = 0; f < 4; f++) {
    const cells = bigTableCells(10, 5, f);
    assert.equal(cells.length, 8);
    assert.deepEqual(cells[0], [10, 5]);
    assert.equal(new Set(cells.map(c => c.join())).size, 8);
  }
  assert.deepEqual(bigTableCells(10, 5, 1).slice(0, 4), [[10, 5], [10, 6], [10, 7], [10, 8]]);
});

test("pool table: a frame that is scaled turns blocks into table units and back, and the size is real (4 by 2 blocks with rails, a cloth of 3.25 by 1.25)", () => {
  const f = makeFrame(10, 20, 1, 0, TABLE_K), w = toWorld(f, LENGTH, WIDTH, []);
  assert.deepEqual(w, [10 + LENGTH * TABLE_K, 20 + WIDTH * TABLE_K]);
  assert.deepEqual(toLocal(f, w[0], w[1], []), [LENGTH, WIDTH]);
  assert.equal(LENGTH * TABLE_K, TABLE_CELLS.long);
  assert.ok((LENGTH - 2 * RAIL) * TABLE_K > 2.5 && (WIDTH - 2 * RAIL) * TABLE_K > 1.2, "a playing surface of a real table's size or more (2.5 by 1.3 m at a block to the metre)");
  assert.ok(POOL_BALL_R * TABLE_K > 0.0286, "a ball is at least a real ball's size");
  assert.equal(POCKETS.length, 6);
});

test("pool table: the corner block in four facings with the item and recipe, the cell block, and the painter runs", () => {
  for (let f = 0; f < 4; f++) { const b = blocks[ID[bigPoolKey(f)]]; assert.equal(b.pool, "big"); assert.equal(b.facing, f); }
  for (const key of ["pool_table", "pool_table_cell"]) { assert.ok(ITEM[key] !== undefined, key); assert.ok(recipes.some(r => r.out === key && r.station === "bench"), `recipe ${key}`); }
  const calls = []; const ctx = new Proxy({}, {get: (_, k) => k === "createLinearGradient" ? () => ({addColorStop() {}}) : (...a) => { calls.push(k); }, set: () => true});
  paintTable(ctx, 640, 320);
  assert.ok(calls.filter(k => k === "arc").length >= 6 + 2 + 6 + 6, "pockets, spots and sights are painted");
});

console.log(`${count} alley checks passed`);
