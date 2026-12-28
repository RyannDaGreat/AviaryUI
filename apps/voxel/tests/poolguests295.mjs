// The pool guests of the Backrooms (places295): their look is the pool_guest outfit, the spots stand on dry deck in the right place, the post makes a guest when the player is near and
// takes it out when the player is far, and the kind lives only in the Backrooms (only guests.js makes it).
// Run: node tests/poolguests295.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {poolGuestAppearance, hotelDeckSpots, poolHallSpots, GuestPost, GUEST_ENEMIES} from "../src/game/liminal/guests.js";
import {WINGS, floorY, POOL_STOREYS} from "../src/game/liminal/levels/hotel/plan.js";
import {yellowRoomsGenerator, nearestPiece, pieceSpot} from "../src/game/liminal/gen.js";
import {FLOOR} from "../src/game/liminal/layout.js";
import {colIndex} from "../src/game/constants.js";
import {ID} from "../src/game/blocks.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const HERE = path.dirname(fileURLToPath(import.meta.url));

test("poolGuestAppearance: the pool_guest outfit, adult, bare legs and a vest, the same for a seed and varied across seeds", () => {
  const a = poolGuestAppearance(1);
  assert.equal(a.outfit, "pool_guest");
  assert.equal(a.look.top, "vest"); assert.equal(a.look.bottom, "shorts");
  assert.equal(poolGuestAppearance(1).key, a.key);
  assert.ok(new Set(Array.from({length: 20}, (_, i) => poolGuestAppearance(i).key)).size > 10, "twenty guests are not twenty copies");
});

test("the kind: a harmless designer creature with a one line answer", () => {
  const d = GUEST_ENEMIES.pool_guest.def;
  assert.equal(d.hostile, false); assert.equal(d.danger, 0); assert.equal(d.designer, true);
  const said = []; const m = {};
  assert.equal(d.interact({hooks: {say: t => said.push(t)}}, m), true);
  assert.equal(said.length, 1); assert.ok(said[0].startsWith("Pool guest: "));
  assert.ok(said[0].split(" ").length <= 20, "one short line (talk/style.js)");
});

test("hotelDeckSpots: five spots on the pool deck's floor, inside the north wing", () => {
  const spots = hotelDeckSpots(), [x0, z0, x1, z1] = WINGS.north.rect;
  assert.equal(spots.length, 5);
  for (const s of spots) {
    assert.ok(s.x > x0 && s.x < x1 + 1 && s.z > z0 && s.z < z1 + 1, `${s.key} is inside the wing`);
    assert.equal(s.y, floorY(POOL_STOREYS[0]) + 1);
  }
  assert.equal(new Set(spots.map(s => s.key)).size, 5);
});

test("poolHallSpots: guests of a pool hall stand on dry floor (not in water or inside a pillar) in the real generated hall", () => {
  const seed = 1234, gen = yellowRoomsGenerator(seed), found = nearestPiece(seed, "pools", 0, 0, 40);
  assert.ok(found, "a pool hall near the first room");
  const at = pieceSpot(found.plan), spots = poolHallSpots(gen, at.x, at.z).filter(s => s.key.includes(`${found.plan.rect[0]},${found.plan.rect[1]}`));
  assert.equal(spots.length, 4);
  const CS = 16, cols = new Map();
  const block = (x, y, z) => { const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = `${cx},${cz}`; if (!cols.has(k)) cols.set(k, gen.column(cx, cz).blocks); return cols.get(k)[colIndex(x - cx * CS, y, z - cz * CS)]; };
  for (const s of spots) {
    const x = Math.floor(s.x), z = Math.floor(s.z);
    assert.equal(block(x, FLOOR, z), ID.lim_pool_tile, `${s.key} stands on tile`);
    assert.equal(block(x, s.y - 0, z), 0, `${s.key}: feet cell is air`); assert.equal(block(x, s.y + 1, z), 0, `${s.key}: head cell is air`);
  }
});

test("GuestPost: makes a guest when the player is near, none when far, and takes it out when the player leaves; dispose removes all", () => {
  const mobs = {list: [], spawn(kind, x, y, z, extra) { const m = {kind, body: {x, y, z}, removed: false, extra}; this.list.push(m); return m; }, remove(m) { m.removed = true; }};
  const player = {body: {x: 0, y: 50, z: 0}}, game = {player, mobs};
  const spots = [{key: "near", x: 10, y: 50, z: 0}, {key: "far", x: 200, y: 50, z: 0}, {key: "other_storey", x: 5, y: 120, z: 0}];
  const post = new GuestPost(game, () => spots);
  post.update(0);
  assert.deepEqual(mobs.list.map(m => m.kind), ["pool_guest"]);
  assert.deepEqual(mobs.list[0].extra.home, [10, 0]);
  post.update(0.5); assert.equal(mobs.list.length, 1, "no second guest for the same spot, and no check inside a second");
  post.update(1); assert.equal(mobs.list.length, 1);
  player.body.x = 170; post.update(1.5);
  assert.ok(mobs.list[0].removed, "the near guest is taken out when the player is far");
  assert.equal(mobs.list.length, 2, "and the guest of the spot the player came to is made"); assert.equal(mobs.list[1].extra.home[0], 200);
  post.dispose(); assert.ok(mobs.list.every(m => m.removed));
});

test("the kind stays in the Backrooms: only guests.js and the enemy table name it", () => {
  const users = [];
  const walk = dir => { for (const e of fs.readdirSync(dir, {withFileTypes: true})) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|svelte)$/.test(e.name) && fs.readFileSync(p, "utf8").includes("\"pool_guest\"")) users.push(path.relative(path.join(HERE, "..", "src"), p)); } };
  walk(path.join(HERE, "..", "src"));
  const allowed = ["game/liminal/guests.js", "game/people/outfits.js", "game/summon/egg_order.js"];
  for (const u of users) assert.ok(allowed.some(a => u.endsWith(a)), `${u} names pool_guest`);
});

console.log(`${passed} poolguests295 tests passed`);
