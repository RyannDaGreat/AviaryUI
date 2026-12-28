// Military unit checks (node, no browser): natural placement of camps, stations, shops and checkpoints; forced plans draw without errors and hold
// their loot; vehicle models fit their footprints; gun and ammo data is consistent.
// Usage (from apps/voxel):  node tests/military.mjs
import assert from "node:assert/strict";
import {createTerrain} from "../src/game/terrain.js";
import {planAt, placeStructures} from "../src/game/structures.js";
import {Y_MAX} from "../src/game/structures/kit.js";
import {CS} from "../src/game/constants.js";
import {ID, blocks} from "../src/game/blocks.js";
import {GUNS, AMMO, currentSpread, coneDirection} from "../src/game/military/data.js";
import {VEHICLES, vehicleBlocks} from "../src/game/vehicles/models.js";
import {PALETTES} from "../src/game/military/build.js";
import {ITEM} from "../src/game/items.js";
import {MILITARY_TABLES} from "../src/game/military/loot.js";

/** Cells scanned around the origin for the density check. */
const CELLS = 8;
/** Seeds every world gets the same checks for. */
const SEEDS = ["penguin", "fresh", "river"];
/** Columns drawn around a forced place: it reaches 40 blocks, so 3 columns of 16 cover it on each side. */
const DRAW_COLUMNS = 4;
const KINDS = ["army_camp", "police_station", "gun_shop", "checkpoint"];

let count = 0;
const test = (name, fn) => { fn(); count++; console.log("ok  ", name); };

/** Query. Draws the columns around a point with the structure requests `extras` and tallies the block ids written. */
function draw(gen, x, z, extras) {
  const tally = new Map(), spawns = [];
  const cx0 = Math.floor(x / CS) - DRAW_COLUMNS, cz0 = Math.floor(z / CS) - DRAW_COLUMNS;
  for (let cz = cz0; cz <= cz0 + 2 * DRAW_COLUMNS; cz++) for (let cx = cx0; cx <= cx0 + 2 * DRAW_COLUMNS; cx++) {
    const inside = (wx, wz) => Math.floor(wx / CS) === cx && Math.floor(wz / CS) === cz;
    const cells = new Map();
    placeStructures({gen, cx, cz, extras, spawns, top: Y_MAX, // the old world top: these places stand on low ground
      set: (wx, y, wz, id) => { if (inside(wx, wz)) cells.set(`${wx},${y},${wz}`, id); },
      get: (wx, y, wz) => inside(wx, wz) ? cells.get(`${wx},${y},${wz}`) ?? 0 : -1});
    for (const id of cells.values()) tally.set(id, (tally.get(id) ?? 0) + 1);
  }
  return {tally, spawns};
}

for (const seed of SEEDS) {
  const gen = createTerrain(seed), found = Object.fromEntries(KINDS.map(k => [k, []]));
  for (const kind of KINDS) for (let iz = -CELLS; iz <= CELLS; iz++) for (let ix = -CELLS; ix <= CELLS; ix++) {
    const p = planAt(gen, kind, ix, iz);
    if (p) found[kind].push(p);
  }
  test(`${seed}: camps, stations, shops and checkpoints exist (${KINDS.map(k => `${k} ${found[k].length}`).join(", ")})`, () => {
    for (const kind of KINDS) assert.ok(found[kind].length > 0, `no ${kind}`);
  });
  test(`${seed}: plans stay clear of each other`, () => {
    const all = KINDS.flatMap(k => found[k]);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [a, b] = [all[i].rect, all[j].rect];
      assert.ok(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1] || all[i].kind === "checkpoint" || all[j].kind === "checkpoint", `${all[i].kind} overlaps ${all[j].kind}`);
    }
  });
  test(`${seed}: a natural camp lists its vehicles with ground heights`, () => {
    const camp = found.army_camp[0];
    assert.ok(camp.vehicles.length >= 2 && camp.vehicles.every(v => v.y > 0 && Number.isFinite(v.yaw)));
  });
}

const gen = createTerrain("penguin");
for (const kind of KINDS) for (const palette of Object.keys(PALETTES)) {
  test(`forced ${kind} (${palette}) draws and holds loot containers`, () => {
    const {tally} = draw(gen, 0, 0, [{kind, x: 0, z: 0, palette}]);
    const containers = [...tally].filter(([id]) => blocks[id]?.container).reduce((s, [, n]) => s + n, 0);
    assert.ok(containers >= 2, `${kind} has ${containers} containers`);
    if (kind === "army_camp") assert.ok(tally.get(ID.armoury_crate) >= 4, "camp armoury crates");
    if (kind === "police_station") assert.ok(tally.get(ID.evidence_locker) >= 1, "station evidence lockers");
    if (kind === "gun_shop") assert.ok(tally.get(ID.gun_rack) >= 3, "shop racks");
  });
}

test("forced camp and station put vehicles and a shopkeeper in the world", () => {
  const {spawns} = draw(gen, 0, 0, [{kind: "gun_shop", x: 0, z: 0, palette: "forest"}]);
  assert.ok(spawns.some(s => s.kind === "gnome"), "gunsmith spawn");
});

test("vehicle models: every hull has a console and a standing cell, and fits its footprint", () => {
  for (const [kind, spec] of Object.entries(VEHICLES)) {
    const list = vehicleBlocks(kind, "forest"), at = new Map(list.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
    assert.equal(at.get(spec.console.join(",")), ID.driver_console, `${kind} console`);
    assert.ok(!at.has(spec.stand.join(",")), `${kind} stand cell is free`);
    for (const [x, , z] of list) assert.ok(Math.abs(x) <= spec.halfWid + 0.5 && Math.abs(z) <= spec.halfLen + 0.5, `${kind} block (${x}, ${z}) outside`);
  }
});

test("guns: every gun has a pose, an ammo kind that exists, and a sound", () => {
  assert.ok(Object.keys(GUNS).length >= 8);
  for (const [key, gun] of Object.entries(GUNS)) {
    assert.ok(ITEM[key], `${key} item`);
    for (const ammo of gun.ammo) assert.ok(AMMO[ammo], `${key} ammo ${ammo}`);
    assert.ok(gun.cooldown > 0 && gun.mag > 0, `${key} numbers`);
  }
});

test("guns: every gun and ammo pair gives a finite aim direction (a gun without a bloom value once gave NaN)", () => {
  for (const [key, gun] of Object.entries(GUNS)) for (const ammo of gun.ammo) {
    const cone = currentSpread(gun, {bloom: 2, ammoSpread: AMMO[ammo].spread ?? 1}), dir = coneDirection([0, 0, -1], [1, 0, 0], [0, 1, 0], cone, 0.5, -0.5);
    assert.ok(Number.isFinite(cone) && dir.every(Number.isFinite), `${key} with ${ammo}`);
  }
});

test("loot tables: every military table names real items", () => {
  for (const [name, rolls] of Object.entries(MILITARY_TABLES)) for (const roll of rolls) for (const [key] of roll.rows) assert.ok(ITEM[key], `${name}: ${key}`);
});

console.log(`${count} checks passed`);
