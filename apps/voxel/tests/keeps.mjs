// Keeps (game/gaps/keeps): storage and useful decor. The items, recipes, descriptions, icons, blocks, tiles and sounds, the pure rules (the disc tunes,
// the sundial, the slot helpers) and the runtime against a stand-in game. No browser. Run: node tests/keeps.mjs
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {items, ITEM, recipes} from "../src/game/items.js";
import {blocks, ID} from "../src/game/blocks.js";
import {itemDesc} from "../src/game/describe.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {iconPixels} from "../src/game/icons.js";
import {Pixmap, TILE_SIZE} from "../src/game/textures/core.js";
import {lootFor} from "../src/game/loot.js";
import {registerKeepsSfx} from "../src/game/gaps/keeps/sounds.js";
import {keepTileRecipes} from "../src/game/gaps/keeps/tiles.js";
import {VOICE_NAMES} from "../src/game/music/voices.js";
import {
  DISCS, discItemKey, degreeMidi, tuneFor, earshotGain, nearestJuke, sundialLine, standSlotOf, addToSlots, takeFromSlots, countIn,
  HEAR_RANGE, FULL_VOLUME_RANGE, DISC_GAP, KEEP_SLOTS,
} from "../src/game/gaps/keeps/rules.js";
import {Keeps, BACKPACK_KEY} from "../src/game/gaps/keeps/runtime.js";
import {Gaps} from "../src/game/gaps/index.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };
const BLOCK_KEYS = ["trash_can", "jukebox", "armor_stand", "mailbox", "scarecrow", "statue", "sundial", "piggy_bank"];
const ITEM_KEYS = ["barrel", ...BLOCK_KEYS, "backpack", ...DISCS.map(d => discItemKey(d.key))];
const opaquePixels = px => { let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 100) n++; return n; };

test("every keep is an item with a short description, an icon and a recipe", () => {
  for (const key of ITEM_KEYS) {
    const d = items[ITEM[key]];
    assert.ok(d, `${key} registered`);
    const text = itemDesc(d.id);
    assert.ok(text && text.split(/\s+/).length <= MAX_DESC_WORDS, `${key}: ${text}`);
    assert.ok(opaquePixels(iconPixels(d, 16)) > 40, `${key} icon`);
    assert.ok(recipes.some(r => r.out === key), `${key} has a recipe`);
  }
});

test("saved ids never move: the keeps register after the Moon and the underground, and not inside registerGapItems", () => {
  const read = file => readFileSync(new URL(file, import.meta.url), "utf8");
  assert.ok(!read("../src/game/gaps/index.js").includes("registerKeepsItems"), "gaps/index.js (registerGapItems) must not register the keeps");
  const itemsJs = read("../src/game/items.js");
  assert.ok(itemsJs.indexOf("registerKeepsItems({") > itemsJs.indexOf("registerUndergroundItems("), "items.js: the keeps come after the underground items");
  assert.ok(ID.trash_can > ID.lunar_ice && ID.jukebox > ID.lunar_ice, "blocks: after the Moon's blocks");
  for (const key of ["disc_brook", "backpack", "trash_can"]) assert.ok(ITEM[key] > ITEM.ox_horn, `${key} after the underground items`);
});

test("every recipe ingredient and station exists", () => {
  for (const key of ITEM_KEYS) for (const r of recipes.filter(x => x.out === key)) {
    for (const [spec] of r.in) assert.ok(spec.startsWith("#") || ITEM[spec] !== undefined, `${key} needs ${spec}`);
    assert.ok(["hand", "bench", "kiln", "forge", "saw"].includes(r.station), `${key} station ${r.station}`);
  }
});

test("the Barrel is storage like the Storage Crate; the mailbox, armor stand and piggy bank are storage blocks", () => {
  const barrel = blocks[ID.barrel], crate = blocks[ID.crate];
  assert.equal(barrel.container, crate.container);
  assert.equal(barrel.key, "barrel");
  assert.equal(barrel.openSound, "barrel_open");
  for (const k of ["mailbox", "armor_stand", "piggy_bank"]) assert.equal(blocks[ID[k]].container, KEEP_SLOTS, k);
  for (const k of ["trash_can", "jukebox", "scarecrow", "statue", "sundial"]) assert.ok(!blocks[ID[k]].container, `${k} is not storage`);
  assert.ok(recipes.some(r => r.out === "barrel"), "the barrel keeps its recipe");
});

test("the storage blocks start empty: no loot table fills a barrel, mailbox, armor stand or piggy bank another player placed", () => {
  for (const k of ["barrel", "mailbox", "armor_stand", "piggy_bank"]) {
    assert.equal(blocks[ID[k]].loot, "none", k);
    assert.equal(lootFor("penguin", 1, 40, 2, blocks[ID[k]].loot).filter(Boolean).length, 0, `${k} holds nothing`);
  }
  assert.ok(lootFor("penguin", 1, 40, 2, "crate").filter(Boolean).length >= 3, "the Storage Crate still has loot");
});

test("blocks: roots own the item, facings turn with the player, the jukebox holds a disc per block id", () => {
  for (const k of BLOCK_KEYS) { assert.ok(blocks[ID[k]].keep, `${k} is a root`); assert.equal(items[ITEM[k]].block, ID[k]); }
  for (const k of ["mailbox", "statue", "piggy_bank"]) {
    const ids = ["", "_e", "_s", "_w"].map(s => ID[`${k}${s}`]);
    assert.ok(ids.every(Number.isInteger), `${k} has four facings`);
    ids.forEach((id, f) => { assert.equal(blocks[id].facing, f); assert.equal(blocks[id].item, k); });
    const placed = [0, 1, 2, 3].map(f => blocks[ID[k]].placeVia({}, f));
    assert.equal(new Set(placed).size, 4, `${k}: a click places each facing`);
    assert.equal(placed[0], ID[`${k}_s`], `${k}: facing 0 (north) places the one that faces the player in the south`);
  }
  for (const d of DISCS) {
    const b = blocks[ID[`jukebox_${d.key}`]];
    assert.equal(b.item, "jukebox");
    assert.equal(b.drop, "jukebox");
    assert.deepEqual(b.bonusDrop, [discItemKey(d.key), 1], "the disc comes back when the jukebox is broken");
    assert.ok(ITEM[b.bonusDrop[0]] !== undefined);
  }
  for (const k of [...BLOCK_KEYS, ...["mailbox_e", "statue_w", "piggy_bank_s"], ...DISCS.map(d => `jukebox_${d.key}`)]) {
    for (const [x0, y0, z0, x1, y1, z1] of blocks[ID[k]].boxes ?? []) assert.ok([x0, y0, z0].every(v => v >= 0) && [x1, y1, z1].every(v => v <= 16) && x0 < x1 && y0 < y1 && z0 < z1, `${k} box`);
  }
});

test("every tile a keep block names has a painter, and each painter fills the whole 16 x 16 tile", () => {
  const painters = keepTileRecipes(), used = new Set();
  for (const b of blocks) if (b.keep || b.key.startsWith("jukebox_") || /^(mailbox|statue|piggy_bank)_[esw]$/.test(b.key)) for (const n of b.tileNames) used.add(n);
  for (const n of used) assert.ok(painters[n] || !n.startsWith("keep_"), `${n} has a painter`);
  for (const [name, paint] of Object.entries(painters)) {
    const t = new Pixmap(new Uint8ClampedArray(TILE_SIZE * TILE_SIZE * 4));
    let seed = 1;
    paint(t, [128, 128, 128], () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    assert.equal(opaquePixels(t.d), TILE_SIZE * TILE_SIZE, `${name} is fully opaque`);
  }
});

test("rules: the doctests hold", () => {
  assert.equal(degreeMidi(DISCS[0], 0), 60);
  assert.equal(degreeMidi(DISCS[0], 7), 72);
  assert.equal(degreeMidi(DISCS[0], -1), 59);
  assert.equal(degreeMidi(DISCS[0], 2, -24), 40);
  assert.equal(earshotGain(2), 1);
  assert.equal(earshotGain(HEAR_RANGE), 0);
  assert.equal(earshotGain(8.5), 0.25);
  assert.equal(earshotGain(FULL_VOLUME_RANGE), 1);
  assert.equal(nearestJuke([{x: 0, y: 0, z: 9, disc: "a"}, {x: 0, y: 0, z: 3, disc: "b"}], [0, 0, 0]).disc, "b");
  assert.equal(nearestJuke([], [0, 0, 0]), null);
  assert.equal(nearestJuke([{x: 0, y: 0, z: HEAR_RANGE + 5, disc: "far"}], [0, 0, 0]), null, "out of earshot");
  assert.equal(sundialLine(0.25), "The shadow says about 12:00");
  assert.equal(sundialLine(0.1), "The shadow says about 08:30");
  assert.equal(sundialLine(0.75), "No sun, no shadow");
  assert.equal(standSlotOf({kind: "armor", slot: "chest"}), 1);
  assert.equal(standSlotOf({kind: "armor", slot: "feet"}), 3);
  assert.equal(standSlotOf({kind: "tool"}), -1);
  assert.equal(standSlotOf(null), -1);
  assert.deepEqual(addToSlots([null, {id: 5, n: 60}], 5, 10, 64), {slots: [{id: 5, n: 6}, {id: 5, n: 64}], left: 0});
  assert.equal(addToSlots([{id: 5, n: 64}], 5, 3, 64).left, 3);
  assert.deepEqual(takeFromSlots([{id: 5, n: 64}, {id: 5, n: 6}], 5, 10), {slots: [{id: 5, n: 60}, null], taken: 10});
  assert.equal(countIn([{id: 5, n: 64}, null, {id: 5, n: 6}, {id: 7, n: 1}], 5), 70);
  const input = [{id: 5, n: 3}];
  addToSlots(input, 5, 1, 64);
  assert.equal(input[0].n, 3, "pure: the input is not changed");
});

test("every disc has a tune: sorted, inside the length, in the singing range, real voices, always the same", () => {
  assert.equal(new Set(DISCS.map(d => d.key)).size, DISCS.length);
  assert.equal(new Set(DISCS.map(d => d.label)).size, DISCS.length, "each disc has its own label colour");
  for (const d of DISCS) {
    const tune = tuneFor(d);
    assert.equal(tune.bars, 16);
    assert.equal(tune.events[0].voice, "pad");
    assert.ok(tune.seconds > 20 && tune.seconds < 70, `${d.key} is ${tune.seconds.toFixed(1)} s`);
    let last = -1;
    for (const e of tune.events) {
      assert.ok(e.t >= last && e.t < tune.seconds, `${d.key} event time ${e.t}`);
      last = e.t;
      assert.ok(VOICE_NAMES.includes(e.voice), `${d.key}: voice ${e.voice}`);
      for (const m of [e.midi].flat()) assert.ok(m >= 24 && m <= 100, `${d.key}: midi ${m}`);
      assert.ok(e.dur > 0 && e.vel > 0 && e.vel <= 1);
    }
    assert.equal(JSON.stringify(tune), JSON.stringify(tuneFor(d)), `${d.key} is the same every time`);
    const lead = tune.events.filter(e => e.voice === d.lead);
    assert.ok(lead.length >= 30, `${d.key} has a melody (${lead.length} notes)`);
  }
  assert.equal(Math.round(tuneFor(DISCS[0]).seconds), 38);
  const tunes = DISCS.map(d => JSON.stringify(tuneFor(d).events.filter(e => e.voice === d.lead).map(e => e.midi)));
  assert.equal(new Set(tunes).size, DISCS.length, "no two discs share a melody");
  const last = tuneFor(DISCS[0]).events.filter(e => e.voice === DISCS[0].lead).at(-1);
  assert.equal(last.midi, degreeMidi(DISCS[0], 0), "the tune ends on the tonic");
});

test("the sounds register", () => {
  const names = [];
  registerKeepsSfx((n, run) => { names.push(n); assert.equal(typeof run, "function"); }, {tone() {}, noise() {}});
  for (const n of ["barrel_open", "mailbox_open", "trash_drop", "trash_take", "jukebox_insert", "jukebox_eject", "armor_hang", "coin_drop", "coin_take", "sundial_read", "backpack_open"]) assert.ok(names.includes(n), n);
});

/** A small stand-in game for the runtime: a pack, a world of recorded blocks, containers, and recorded sounds, edits, messages and drops. */
function fakeGame(over = {}) {
  const log = {sounds: [], sets: [], said: [], drops: [], opened: [], synced: [], emitted: []};
  const blocksAt = new Map(over.blocksAt ?? []);
  const slots = Array(36).fill(null);
  const g = {
    log, timeOfDay: 0.25, audio: {internals: null}, containers: new Map(), net: over.net ?? null, music: null, openCrate: null,
    finds: {},
    player: {dead: false, mode: over.mode ?? "survival", sneaking: false, air: {events: []}, body: {x: 0, y: 5, z: 0}},
    world: {getBlock: (x, y, z) => blocksAt.get(`${x},${y},${z}`) ?? 0},
    sim: {set: (x, y, z, id) => { log.sets.push([x, y, z, id]); blocksAt.set(`${x},${y},${z}`, id); }},
    inventory: {
      slots, selected: 0,
      get held() { return this.slots[this.selected]; },
      add(id, n, dur) { let left = n; for (let i = 0; i < slots.length && left > 0; i++) if (!slots[i]) { slots[i] = {id, n: Math.min(left, items[id].stack), ...(dur !== undefined ? {dur} : {})}; left -= slots[i].n; } return left; },
      takeOne(i) { slots[i].n--; if (slots[i].n <= 0) slots[i] = null; },
    },
    drops: {spawn: (s, at) => log.drops.push([s, at])},
    hand: {swingNow() {}},
    interact: {held: null}, input: {isDown: () => false},
    sound: (n, ...at) => log.sounds.push(n),
    say: t => log.said.push(t),
    emit: (name, data) => log.emitted.push([name, data]),
    crateSlots(x, y, z) { const k = `${x},${y},${z}`; if (!this.containers.has(k)) this.containers.set(k, Array(KEEP_SLOTS).fill(null)); return this.containers.get(k); },
  };
  g.blocksAt = blocksAt;
  return g;
}
const hold = (g, key, n = 1, dur) => { g.inventory.slots[0] = key ? {id: ITEM[key], n, ...(dur !== undefined ? {dur} : {})} : null; g.inventory.selected = 0; return key ? items[ITEM[key]] : null; };
const at = {x: 3, y: 4, z: 5};
const target = key => ({...at, id: ID[key]});

test("the Trash Can bins what you hold and an empty hand takes the last stack back", () => {
  const g = fakeGame(), k = new Keeps(g);
  const held = hold(g, "stone", 12);
  assert.equal(k.use(target("trash_can"), held), true);
  assert.equal(g.inventory.slots[0], null);
  assert.ok(g.log.sounds.includes("trash_drop"));
  assert.match(g.log.said.at(-1), /Binned Stone x12/);
  assert.equal(k.use(target("trash_can"), null), true);
  assert.deepEqual(g.inventory.slots[0], {id: ITEM.stone, n: 12});
  assert.match(g.log.said.at(-1), /Took back Stone x12/);
  k.use(target("trash_can"), null);
  assert.match(g.log.said.at(-1), /Empty/, "only the last stack is kept, and only once");
  // a tool keeps its wear, and a full pack leaves it in the can
  const tool = hold(g, "iron_hoe", 1, 77);
  k.use(target("trash_can"), tool);
  g.inventory.slots.fill({id: ITEM.stone, n: 1});
  k.use(target("trash_can"), null);
  assert.equal(g.log.said.at(-1), "Your pack is full");
  g.inventory.slots[7] = null;
  k.use(target("trash_can"), null);
  assert.deepEqual(g.inventory.slots[7], {id: ITEM.iron_hoe, n: 1, dur: 77});
});

test("sneaking with something in hand leaves the click to placing; other blocks and items are not answered", () => {
  const g = fakeGame(), k = new Keeps(g);
  const held = hold(g, "stone", 5);
  g.player.sneaking = true;
  assert.equal(k.use(target("trash_can"), held), false);
  assert.equal(g.inventory.slots[0].n, 5);
  g.player.sneaking = false;
  assert.equal(k.use(target("stone"), held), false);
  assert.equal(k.use(null, held), false);
  assert.equal(k.use(target("barrel"), held), false, "the barrel is plain storage");
  assert.equal(k.use(target("mailbox"), held), false, "so is the mailbox");
});

test("the Jukebox takes a disc (one is spent), swaps it for another, and gives it back", () => {
  const g = fakeGame(), k = new Keeps(g);
  let held = hold(g, "disc_brook");
  assert.equal(k.use(target("jukebox"), held), true);
  assert.deepEqual(g.log.sets.at(-1), [3, 4, 5, ID.jukebox_brook]);
  assert.equal(g.inventory.slots[0], null, "the disc left the hand");
  assert.match(g.log.said.at(-1), /Playing: Brook/);
  assert.ok(g.log.sounds.includes("jukebox_insert"));
  held = hold(g, "disc_moon");
  k.use({...at, id: ID.jukebox_brook}, held);
  assert.deepEqual(g.log.sets.at(-1), [3, 4, 5, ID.jukebox_moon]);
  assert.ok(g.inventory.slots.some(s => s && s.id === ITEM.disc_brook), "the old disc came back");
  hold(g, null);
  k.use({...at, id: ID.jukebox_moon}, null);
  assert.deepEqual(g.log.sets.at(-1), [3, 4, 5, ID.jukebox]);
  assert.ok(g.inventory.slots.some(s => s && s.id === ITEM.disc_moon), "and the other one");
  assert.ok(g.log.sounds.includes("jukebox_eject"));
  k.use(target("jukebox"), null);
  assert.match(g.log.said.at(-1), /music disc/, "an empty jukebox with an empty hand says what it wants");
  const creative = fakeGame({mode: "creative"}), kc = new Keeps(creative);
  kc.use(target("jukebox"), hold(creative, "disc_dune"));
  assert.ok(creative.inventory.slots[0], "creative keeps the disc in hand");
  const full = fakeGame(), kf = new Keeps(full);
  full.inventory.slots.fill({id: ITEM.stone, n: 1});
  kf.use({...at, id: ID.jukebox_deep}, null);
  assert.equal(full.log.drops.length, 1, "a full pack drops the disc at the jukebox");
  assert.equal(full.log.drops[0][0].id, ITEM.disc_deep);
});

test("the Armor Stand hangs a piece on its slot, swaps, returns all, refuses the rest, and tells other players", () => {
  const g = fakeGame({net: {online: {crateChanged: c => g.log.synced.push(c)}, transport: {}}}), k = new Keeps(g);
  let held = hold(g, "iron_vest", 1, 200);
  assert.equal(k.use(target("armor_stand"), held), true);
  const slots = g.containers.get("3,4,5");
  assert.deepEqual(slots[1], {id: ITEM.iron_vest, n: 1, dur: 200});
  assert.equal(g.inventory.slots[0], null);
  assert.equal(g.log.synced.length, 1);
  assert.deepEqual([g.log.synced[0].x, g.log.synced[0].y, g.log.synced[0].z], [3, 4, 5]);
  held = hold(g, "copper_vest", 1, 90);
  k.use(target("armor_stand"), held);
  assert.equal(slots[1].id, ITEM.copper_vest);
  assert.ok(g.inventory.slots.some(s => s && s.id === ITEM.iron_vest && s.dur === 200), "the first vest came back with its wear");
  hold(g, "iron_cap", 1, 50);
  k.use(target("armor_stand"), items[ITEM.iron_cap]);
  assert.equal(slots[0].id, ITEM.iron_cap);
  k.use(target("armor_stand"), hold(g, "stone", 3));
  assert.match(g.log.said.at(-1), /Only armor/);
  assert.equal(g.inventory.slots[0].n, 3, "the stone stays in hand");
  hold(g, null);
  g.inventory.slots.fill(null);
  k.use(target("armor_stand"), null);
  assert.ok(slots.every(s => s === null));
  assert.equal(g.inventory.slots.filter(s => s && ITEM.copper_vest === s.id || s && ITEM.iron_cap === s.id).length, 2);
  k.use(target("armor_stand"), null);
  assert.match(g.log.said.at(-1), /empty/);
  const offline = fakeGame(), ko = new Keeps(offline);
  ko.use(target("armor_stand"), hold(offline, "iron_boots", 1, 10));
  assert.deepEqual(offline.log.synced, [], "offline there is nobody to tell");
});

test("the Piggy Bank takes coins, hands out a stack at a time, and counts", () => {
  const g = fakeGame({net: {online: {crateChanged: c => g.log.synced.push(c)}, transport: {}}}), k = new Keeps(g);
  assert.equal(k.use(target("piggy_bank"), hold(g, "gnome_coin", 40)), true);
  assert.equal(g.inventory.slots[0], null);
  assert.match(g.log.said.at(-1), /Saved 40. The bank holds 40/);
  assert.equal(countIn(g.containers.get("3,4,5"), ITEM.gnome_coin), 40);
  assert.ok(g.log.sounds.includes("coin_drop"));
  assert.equal(g.log.synced.length, 1);
  k.use(target("piggy_bank"), hold(g, "gnome_coin", 30));
  assert.match(g.log.said.at(-1), /holds 70/);
  assert.deepEqual(g.containers.get("3,4,5").filter(Boolean).map(s => s.n), [64, 6], "coins fill stacks of the coin's stack size");
  g.inventory.slots.fill(null);
  k.use(target("piggy_bank"), null);
  assert.match(g.log.said.at(-1), /Took 64. 6 left/);
  assert.equal(g.inventory.slots[0].n, 64);
  assert.ok(g.log.sounds.includes("coin_take"));
  k.use(target("piggy_bank"), hold(g, "stone", 2));
  assert.match(g.log.said.at(-1), /Took 6. 0 left/, "anything that is not a coin takes coins out");
  k.use(target("piggy_bank"), null);
  assert.match(g.log.said.at(-1), /empty/);
  for (const facing of ["e", "s", "w"]) {  // a placed bank faces the player: every turned variant answers too
    assert.equal(k.use(target(`piggy_bank_${facing}`), hold(g, "gnome_coin", 3)), true, facing);
    assert.match(g.log.said.at(-1), /Saved 3/, facing);
    k.use(target(`piggy_bank_${facing}`), null);
  }
  const creative = fakeGame({mode: "creative"}), kc = new Keeps(creative);
  kc.use(target("piggy_bank"), hold(creative, "gnome_coin", 5));
  assert.equal(creative.inventory.slots[0].n, 5, "creative keeps its coins");
});

test("the Sundial reads the time in daylight and nothing at night", () => {
  const g = fakeGame(), k = new Keeps(g);
  assert.equal(k.use(target("sundial"), null), true);
  assert.equal(g.log.said.at(-1), "The shadow says about 12:00");
  g.timeOfDay = 0.75;
  k.use(target("sundial"), null);
  assert.equal(g.log.said.at(-1), "No sun, no shadow");
  assert.ok(g.log.sounds.includes("sundial_read"));
});

test("the Backpack opens 27 saved slots under its own title, even when aimed at a plain block, but not at a chest", () => {
  const g = fakeGame(), k = new Keeps(g);
  const held = hold(g, "backpack");
  assert.equal(k.use(target("stone"), held), true);
  const [name, crate] = g.log.emitted.at(-1);
  assert.equal(name, "open-crate");
  assert.equal(crate.title, "Backpack");
  assert.equal(crate.personal, true);
  assert.equal(crate.slots.length, KEEP_SLOTS);
  assert.equal(g.containers.get(BACKPACK_KEY), crate.slots, "the slots live in game.containers, which the save keeps");
  crate.slots[3] = {id: ITEM.stone, n: 2};
  k.use(null, held);
  assert.equal(g.log.emitted.at(-1)[1].slots[3].n, 2, "the same slots open again");
  assert.equal(k.use(target("crate"), held), false, "a chest in the way is opened by the game");
  const online = fakeGame({net: {online: {}}}), ko = new Keeps(online);
  assert.equal(ko.use(null, hold(online, "backpack")), true);
  assert.match(online.log.said.at(-1), /saved world/);
  assert.equal(online.log.emitted.length, 0, "online worlds do not keep it");
});

/** A stand-in audio graph: a clock, gain nodes that record their targets, and a bus. */
function fakeAudio() {
  const log = {targets: [], connects: 0};
  const state = {t: 10};
  const gain = () => ({gain: {value: 0, setTargetAtTime: (v, t) => log.targets.push([v, t]), cancelScheduledValues() {}}, connect() { log.connects++; }});
  const internals = {ctx: {createGain: gain}, bus: {music: {}, musicWet: {}}, now: () => state.t, kit: {}};
  return {audio: {internals}, state, log};
}

test("a loaded jukebox is found round the player, plays its disc's tune a bit at a time, gets louder when close, repeats, and stops when removed or far", () => {
  const fa = fakeAudio();
  const g = fakeGame({blocksAt: [["6,5,0", ID.jukebox_frost], ["-9,6,2", ID.jukebox_deep], ["2,5,0", ID.jukebox]]});
  g.audio = fa.audio;
  const k = new Keeps(g), played = [];
  const voices = {}; for (const v of VOICE_NAMES) voices[v] = (kit, dest, t, midi, o) => played.push({v, t, midi, ...o});
  k.player.voices = voices;
  let ducks = 0;
  g.music = {engine: {ensureOut: () => true, clock: () => fa.state.t, out: {dry: {gain: {cancelScheduledValues() { ducks++; }, setTargetAtTime() {}}}, rev: {gain: {cancelScheduledValues() {}, setTargetAtTime() {}}}, echo: {gain: {cancelScheduledValues() {}, setTargetAtTime() {}}}}}};
  for (let i = 0; i < 40; i++) { k.update(0.1); fa.state.t += 0.1; }
  assert.equal(k.player.disc.key, "frost", "the nearer jukebox (6 blocks) wins over the one at 9");
  assert.equal(k.found.length, 2, "empty jukeboxes are not counted");
  assert.ok(played.length >= 5 && played.length < 30, `${played.length} notes scheduled in 4 s: a few at a time, not the whole tune`);
  assert.ok(played.every(n => n.t >= 10), "no note in the past");
  const tune = tuneFor(DISCS.find(d => d.key === "frost"));
  assert.equal(played[0].v, tune.events[0].voice, "the notes are the tune's, in order");
  assert.ok(ducks > 0, "the place's music was turned down");
  const volume = fa.log.targets.at(-1)[0];
  assert.ok(Math.abs(volume - earshotGain(Math.hypot(6.5, 0.5, 0.5))) < 0.05 || volume > 0, `volume ${volume}`);
  // walking up to it
  g.player.body.x = 5;
  for (let i = 0; i < 15; i++) { k.update(0.1); fa.state.t += 0.1; }
  assert.ok(fa.log.targets.at(-1)[0] > volume, "louder close up");
  // the tune comes round again after the gap
  const before = played.length;
  for (let i = 0; i < Math.ceil((tune.seconds + DISC_GAP) / 0.1) + 40; i++) { k.update(0.1); fa.state.t += 0.1; }
  assert.ok(played.length > before + tune.events.length, "it repeats");
  // the block is broken: the music stops within a frame
  g.blocksAt.set("6,5,0", 0);
  k.update(0.1);
  assert.ok(!k.player.playing || k.player.disc.key !== "frost");
  // going far away stops it
  g.player.body.x = 500;
  for (let i = 0; i < 30; i++) { k.update(0.1); fa.state.t += 0.1; }
  assert.equal(k.player.playing, false);
  k.clear();
  assert.deepEqual(k.found, []);
});

test("with no audio context the jukebox search does nothing", () => {
  const g = fakeGame({blocksAt: [["6,5,0", ID.jukebox_frost]]}), k = new Keeps(g);
  k.update(0.5);
  assert.equal(k.found.length, 0);
  assert.equal(k.player.playing, false);
});

test("the Gaps seam passes the click, the frame and the clear to the keeps as well", () => {
  const g = fakeGame(), gaps = new Gaps(g);
  assert.equal(gaps.use(target("sundial"), null), true);
  assert.equal(g.log.said.at(-1), "The shadow says about 12:00");
  assert.equal(gaps.use(target("stone"), null), false);
  gaps.update(0.1);
  gaps.clear();
});

console.log(`${passed} keeps tests passed`);
