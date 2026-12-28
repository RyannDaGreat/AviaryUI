// Magic (src/game/magic/): the rules, the spell table, the runtime with a fake game, the handlers, the items and the spellbooks. Run: node tests/magic296.mjs
import assert from "node:assert/strict";
import "../src/game/summon/register.js"; // the magic items and the spellbooks are late items
import {items, ITEM} from "../src/game/items.js";
import {blocks, ID} from "../src/game/blocks.js";
import {SPELLS, SCHOOLS, spellById, spellsOf} from "../src/game/magic/spells.js";
import {masteryOf, costAt, reachAt, regenStep, tryCast, fillSlots, wheelOf} from "../src/game/magic/rules.js";
import {MAX_MANA, REGEN_DELAY, REGEN_PER_SECOND, MASTERY_CASTS, DUST_MANA, POTION_SHARE, FIREBOLT, FEATHER, DIZZY_SECONDS} from "../src/game/magic/tuning.js";
import {CASTS, landing, growable, rainAt} from "../src/game/magic/cast.js";
import {Magic} from "../src/game/magic/runtime.js";
import {FOCI} from "../src/game/magic/items.js";
import {TOMES, SPELLBOOKS, itemKeyOf, tomeById, KINDS} from "../src/game/tomes/catalog.js";
import {spellPages, pagesOf} from "../src/game/tomes/pages.js";
import {resolveShortcut} from "../src/game/shortcuts.js";
import {fromSaveObject, toSaveObject} from "../src/game/save.js";
import {DEMOS} from "../src/game/demos.js";
import {recipes} from "../src/game/items.js";

let checks = 0;
const ok = (cond, label) => { assert.ok(cond, label); checks++; console.log("ok  ", label); };
const eq = (a, b, label) => { assert.deepEqual(a, b, label); checks++; console.log("ok  ", label); };

// ---------- the table ----------
eq(new Set(SPELLS.map(s => s.id)).size, SPELLS.length, "spell ids are unique");
for (const s of SPELLS) {
  ok(typeof CASTS[s.id] === "function", `${s.id}: has a handler`);
  ok(s.cost > 0 && s.cd >= 0 && s.reach >= 0 && s.tier >= 1 && s.name && s.desc && s.hint && s.icon.startsWith("mdi:"), `${s.id}: table row is complete`);
  ok(SCHOOLS.some(c => c.id === s.school), `${s.id}: its group exists`);
}
for (const id of Object.keys(CASTS)) ok(spellById(id), `handler ${id} has a spell`);
eq(spellsOf("light").map(s => s.id), ["light", "bridge"], "the Light group");
ok(Object.isFrozen(SPELLS), "the table is frozen");

// ---------- pure rules (the doctests) ----------
eq([0, 10, 119, 120].map(masteryOf), [0, 1, 2, 3], "masteryOf");
eq([costAt({cost: 8}, 0), costAt({cost: 8}, 2), costAt({cost: 5}, 3)], [8, 7, 4], "costAt rounds up");
eq([reachAt({reach: 16}, 1), reachAt({reach: 0}, 3)], [20, 0], "reachAt");
eq(regenStep({mana: 50, since: 0}, 1), {mana: 50, since: 1}, "no regen while resting");
eq(regenStep({mana: 50, since: REGEN_DELAY}, 1), {mana: 50 + REGEN_PER_SECOND, since: REGEN_DELAY + 1}, "regen after the rest");
eq(regenStep({mana: 99, since: 5}, 1).mana, 100, "regen stops at the max");
eq(regenStep({mana: 50, since: 1}, 1).mana, 52, "only the part of the step after the rest counts");
eq(tryCast(20, {tier: 1}, 8, false), {result: "ok", mana: 12}, "tryCast ok");
eq(tryCast(3, {tier: 1}, 8, false), {result: "fizzle", mana: 3}, "tryCast fizzle");
eq(tryCast(3, {tier: 1}, 8, true), {result: "overcast", mana: 0}, "tryCast overcast");
eq(tryCast(3, {tier: 4}, 8, true), {result: "fizzle", mana: 3}, "big spells cannot be pushed");
eq(fillSlots(undefined, 2, ["light", "bridge", "grow"]), ["light", "bridge"], "fillSlots fresh");
eq(fillSlots(["grow", null], 2, ["light", "grow"]), ["grow", "light"], "fillSlots keeps and fills");
eq(fillSlots(["fire"], 2, ["light"]), ["light", null], "fillSlots drops forgotten and never repeats a spell");
eq(fillSlots([], 2, []), [null, null], "fillSlots empty");
eq(wheelOf(["light", null, "grow"], id => ({name: id.toUpperCase(), icon: "i"})), [{slot: 0, id: "light", name: "LIGHT", icon: "i"}, {slot: 2, id: "grow", name: "GROW", icon: "i"}], "wheelOf skips empty slots");
eq(landing([0, 10, 0], [0, 0, -1], 12, {t: 5}), [0, 10, -4.5], "landing before a surface");
eq(landing([0, 10, 0], [0, 0, -1], 12, null), [0, 10, -12], "landing at the end of the reach");
ok(growable({key: "crop_carrot_sprout", ripens: "crop_carrot_young"}) && !growable({key: "tilled_wet", ripens: "tilled"}) && !growable({key: "stone"}), "growable: crops yes, soil and stone no");

// ---------- items, books, shortcuts, demos ----------
for (const key of ["magic_wand", "magic_staff", "mana_potion", "glimmer_wand"]) ok(items[ITEM[key]], `item ${key} exists`);
eq([items[ITEM.magic_wand].focus.slots, items[ITEM.magic_staff].focus.slots, items[ITEM.glimmer_wand].focus.fixed], [2, 4, "bridge"], "focus fields");
ok(items[ITEM.glimmer_wand].dur === 40, "the Glimmer Wand keeps its durability");
ok(items[ITEM.mana_potion].potion === "mana", "the Mana Potion is a potion");
ok(recipes.some(r => r.out === "magic_wand") && recipes.some(r => r.out === "magic_staff") && recipes.some(r => r.out === "mana_potion"), "recipes exist");
ok(SPELLBOOKS.length === 4 && SPELLBOOKS.every(t => items[ITEM[itemKeyOf(t.id)]]?.tome === t.id), "every spellbook is an item");
ok(ITEM[itemKeyOf(SPELLBOOKS[0].id)] > ITEM.mana_potion, "spellbook items come after the magic items (registered last)");
ok(SPELLBOOKS.every(t => t.spells.every(id => spellById(id))) && KINDS.spells, "spellbooks teach real spells");
eq(spellPages({title: "T", spells: ["firebolt"]}).map(p => p.title), ["Casting", "Firebolt"], "spell pages");
eq(spellPages({title: "T", spells: ["firebolt"]})[1].lines[1], "Mana 5. Wait 0.6 s. Reach 16 blocks.", "spell page numbers come from the table");
ok(pagesOf(tomeById("spells_light"), recipes, k => k).length === 3, "pagesOf reads a spellbook");
eq(resolveShortcut("sprint", {focus: true}), "nextSpell", "R with a focus picks the next spell");
eq(resolveShortcut("sprint", {container: true, focus: true}), "takeAll", "an open chest wins over the focus");
eq(resolveShortcut("sprint", {gun: true, focus: true}), "reload", "a gun wins over the focus");
ok(DEMOS.some(d => d.id === "magic_practice" && d.name && d.blurb) && DEMOS.some(d => d.id === "magic_books"), "the magic demos are in the Demos menu");

// ---------- the runtime with a fake game ----------
/** A fake game: just what Magic and the handlers touch. */
function fakeGame(over = {}) {
  const say = [], particles = [], blocksSet = [], hurt = [];
  const g = {
    said: say, bursts: particles, grown: [], hurt, set: blocksSet, slowTimer: 0, openCrate: null,
    player: {mode: "survival", sneaking: false, eye: [0, 10, 0], dir: [0, 0, -1], body: {x: 0, y: 9, z: 0}, speedBoost: 0},
    inventory: {slots: [], selected: 0, held: null, takeOne(i) { this.slots[i].n--; if (this.slots[i].n <= 0) this.slots[i] = null; this.held = this.slots[i]; }},
    world: {raycast: () => null, getBlock: () => 0},
    sim: {grow(x, y, z) { g.grown.push([x, y, z]); }, set: (...a) => blocksSet.push(a)},
    mobs: {rayHit: () => null, hurt: (m, n) => hurt.push([m, n])},
    particles: {burst: (...a) => particles.push(a)},
    interact: {bridges: [], castBridge(n) { this.bridges.push(n); }},
    hand: {swingNow() {}, eatNow() {}},
    input: {wasPressed: () => false},
    weather: {active: false},
    sound() {}, say: t => say.push(t),
    ...over,
  };
  return g;
}
const hold = (g, key, n = 1) => { const s = {id: ITEM[key], n}; g.inventory.slots = [s]; g.inventory.held = s; return s; };
const fresh = (g = fakeGame()) => ({g, m: new Magic(g)});

{ // a new Magic: full Mana, nothing known; a wand with no spells says so and costs nothing
  const {g, m} = fresh(); hold(g, "magic_wand");
  eq([m.mana, m.known.size], [MAX_MANA, 0], "a new player: full Mana, no spells");
  ok(m.use(g.inventory.held) === true && g.said.at(-1).includes("No spell"), "a wand with no spell in its slot says so");
  ok(m.mana === MAX_MANA, "nothing was spent");
  ok(m.hud() === null || m.hud().slots.every(s => !s.id), "the HUD shows an empty strip");
}
{ // learn, cast Light: cost, motes, cooldown, mastery
  const {g, m} = fresh(); const wand = hold(g, "magic_wand");
  eq(m.learn(["light", "bridge", "nonsense"]), ["light", "bridge"], "learn returns the new spells and ignores unknown ids");
  eq(m.slotsOf(items[wand.id]), ["light", "bridge"], "learned spells fill the wand's slots");
  ok(m.use(wand), "right click with a wand is handled");
  eq([m.mana, m.motes.length, m.casts.light], [MAX_MANA - 4, 1, 1], "Light costs 4 Mana, lights a mote and counts a cast");
  ok(m.cd.light > 0, "Light is on cooldown");
  m.use(wand);
  eq([m.mana, m.motes.length], [MAX_MANA - 4, 1], "a cast during the wait does nothing and costs nothing");
  m.update(0.6);
  ok(m.cd.light === undefined, "the wait runs down");
  ok(m.lights([0, 10, 0]).length === 1 && m.lights([1000, 10, 0]).length === 0, "a mote lights only near the eye");
  for (let i = 0; i < MASTERY_CASTS[0] - 1; i++) { m.cd = {}; m.cast(spellById("light")); }
  eq(m.mastery("light"), 1, "ten casts make mastery 1");
  ok(g.said.some(t => t.includes("mastery 1")), "the mastery step is announced");
}
{ // regen
  const {g, m} = fresh(); m.mana = 10; m.since = 0;
  m.update(REGEN_DELAY); eq(m.mana, 10, "Mana waits during the rest delay");
  m.update(2); ok(Math.abs(m.mana - (10 + 2 * REGEN_PER_SECOND)) < 1e-9, "Mana comes back after the rest");
  m.mana = MAX_MANA - 1; m.update(10); eq(m.mana, MAX_MANA, "Mana stops at the maximum");
}
{ // fizzle and overcast
  const {g, m} = fresh(); const wand = hold(g, "magic_wand"); m.learn(["light"]);
  m.mana = 2;
  ok(m.use(wand), "a click with too little Mana is still handled");
  eq([m.mana, m.motes.length, m.casts.light ?? 0, m.cd.light], [2, 0, 0, undefined], "a fizzle costs nothing, casts nothing, starts no wait");
  ok(m.flash > 0, "the bar flashes");
  g.player.sneaking = true; m.use(wand);
  eq([m.mana, m.motes.length, g.slowTimer], [0, 1, DIZZY_SECONDS], "sneaking pushes a small spell: Mana 0 and slowed");
  ok(g.player.speedBoost < 0, "dizzy slows the walk");
}
{ // creative: unlimited, all known, no wait; spectator cannot cast
  const {g, m} = fresh(); const wand = hold(g, "magic_wand"); g.player.mode = "creative";
  eq(m.knownIds().length, SPELLS.length, "creative knows every spell");
  m.use(wand); m.use(wand); m.update(0);
  eq([m.mana, m.motes.length], [MAX_MANA, 2], "creative casts with no wait and no Mana cost");
  g.player.mode = "spectator"; ok(m.use(wand) === false, "a spectator cannot cast");
}
{ // slots: the fixed Glimmer Wand slot, cycling, setSlot swaps
  const {g, m} = fresh(); const wand = hold(g, "glimmer_wand"); m.learn(["light", "grow"]);
  const def = items[wand.id];
  eq(m.slotsOf(def), ["bridge", "light"], "the Glimmer Wand keeps the bridge in slot 0 and takes a learned spell in slot 1");
  ok(m.use(wand) === false, "slot 0 of the Glimmer Wand is left to the old wand code (durability, no Mana)");
  m.setSlot(def, 0, "grow"); eq(m.slotsOf(def)[0], "bridge", "slot 0 cannot be changed");
  m.setSlot(def, 1, "grow"); eq(m.slotsOf(def), ["bridge", "grow"], "slot 1 takes Grow");
  m.cycle(1); eq(m.selectedSlot(def), 1, "R selects the next slot");
  ok(m.use(wand) && m.mana === MAX_MANA && g.said.at(-1) === "Nothing here can grow.", "slot 1 casts Grow: with nothing to grow it says so and costs nothing");
  m.cycle(-1); eq(m.selectedSlot(def), 0, "sneak R goes back");
  const w2 = hold(g, "magic_staff"); const d2 = items[w2.id];
  m.learn(["bridge", "firebolt"]);
  m.setSlot(d2, 3, "light"); m.setSlot(d2, 0, "light"); ok(m.slotsOf(d2).filter(s => s === "light").length === 1, "a spell sits in one slot of a focus");
}
{ // potion, dust
  const {g, m} = fresh(); const dust = hold(g, "glow_dust", 3); m.learn(["light"]); m.mana = 50;
  ok(m.use(dust) && m.mana === 50 + DUST_MANA && dust.n === 2, "Glow Dust in hand gives Mana and is used up");
  m.mana = MAX_MANA; ok(m.use(dust) === false && dust.n === 2, "a full bar keeps the dust and lets the click go on");
  m.mana = 10; ok(m.restore(POTION_SHARE) && m.mana === 10 + MAX_MANA * POTION_SHARE, "a potion fills half the bar");
  m.mana = MAX_MANA; ok(m.restore(POTION_SHARE) === false, "a potion is kept when the bar is full");
}
{ // save round trip, and an old file
  const {g, m} = fresh(); const wand = hold(g, "magic_wand"); m.learn(["light", "firebolt"]); m.use(wand); m.setSlot(items[wand.id], 1, "firebolt");
  const json = JSON.parse(JSON.stringify(m.toJSON())), {m: m2} = fresh(); m2.start(json);
  eq([m2.mana, [...m2.known], m2.casts, m2.motes.length, m2.slotsOf(items[wand.id])], [m.mana, ["light", "firebolt"], {light: 1}, 1, ["light", "firebolt"]], "Magic survives the save");
  ok(!("cd" in json), "waits are not saved");
  const {m: m3} = fresh(); m3.start(null); eq([m3.mana, m3.known.size], [MAX_MANA, 0], "no saved magic means the defaults");
  const {m: m4} = fresh(); m4.start({known: ["light", "removed_spell"]}); eq([...m4.known], ["light"], "a spell no longer in the table is forgotten");
  const file = toSaveObject({seed: "a", player: {}, inventory: {}, edits: new Map(), containers: [], zips: [], magic: json});
  eq(fromSaveObject(JSON.parse(JSON.stringify(file))).magic, json, "the world file carries magic");
  eq(fromSaveObject({format: "penguin-voxel-world", version: 1, seed: "a", edits: []}).magic, null, "an old world file has no magic");
}

// ---------- handlers ----------
{ // Light
  const {g, m} = fresh(); CASTS.light(g, {mastery: 0, reach: 12, magic: m});
  eq(m.motes[0].at, [0, 10, -12], "Light hangs at the end of the reach");
  g.world.raycast = () => ({t: 4}); CASTS.light(g, {mastery: 3, reach: 12, magic: m});
  eq([m.motes[1].at, m.motes[1].t], [[0, 10, -3.5], 600], "Light hangs in front of a wall, and lasts longer at mastery 3");
}
{ // Bridge
  const {g, m} = fresh(); CASTS.bridge(g, {reach: 22.5}); eq(g.interact.bridges, [23], "Bridge asks for a bridge of the reach's length");
}
{ // Firebolt: hostile only, rain
  const {g, m} = fresh(); const hostile = {def: {hostile: true}}, animal = {def: {}};
  g.mobs.rayHit = () => ({mob: hostile, t: 5}); CASTS.firebolt(g, {reach: 16});
  eq(g.hurt, [[hostile, FIREBOLT.damage]], "Firebolt hurts a hostile creature");
  g.mobs.rayHit = () => ({mob: animal, t: 5}); CASTS.firebolt(g, {reach: 16});
  eq(g.hurt.length, 1, "Firebolt never hurts a creature that is not hostile");
  g.weather = {active: true, local: {rain: 1}, coverAt: () => ({open: 1})};
  ok(typeof CASTS.firebolt(g, {reach: 16}) === "string", "heavy rain over the caster puts the flame out (nothing spent)");
  g.weather.coverAt = () => ({open: 0}); eq(CASTS.firebolt(g, {reach: 16}), null, "under a roof the same rain does not matter (the weather cover rule)");
  eq(rainAt(g, [0, 0, 0]), 0, "rainAt is 0 under cover");
  g.weather.coverAt = () => ({open: 0.5}); eq(rainAt(g, [0, 0, 0]), 0.5, "rainAt scales with the open share");
  g.weather = {active: false}; eq(rainAt(g, [0, 0, 0]), 0, "no weather system active means no rain");
  const {g: g2, m: m2} = fresh(); hold(g2, "magic_staff"); m2.learn(["firebolt"]); g2.weather = {active: true, local: {rain: 1}, coverAt: () => ({open: 1})};
  m2.use(g2.inventory.held); eq([m2.mana, m2.cd.firebolt], [MAX_MANA, undefined], "a rained-out Firebolt costs nothing and starts no wait");
}
{ // Grow: counts what moved on, not soil, not stone
  const wheat = ID.crop_wheat_sprout, soil = ID.tilled_wet ?? ID.tilled;
  assert.ok(wheat > 0);
  const {g, m} = fresh(); const cells = new Map([["5,5,5", wheat], ["6,5,5", soil], ["5,6,5", ID.stone]]);
  g.world.getBlock = (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0;
  g.world.raycast = () => ({x: 5, y: 5, z: 5, t: 3});
  g.sim.grow = (x, y, z) => { g.grown.push([x, y, z]); if (cells.get(`${x},${y},${z}`) === wheat) cells.set(`${x},${y},${z}`, ID.crop_wheat_young); };
  eq(CASTS.grow(g, {mastery: 0, reach: 6, magic: m}), null, "Grow works where a plant can grow");
  eq(g.grown, [[5, 5, 5]], "Grow touches only the plant (not the soil, not the stone)");
  eq(typeof CASTS.grow(g, {mastery: 0, reach: 6, magic: m}), "string", "Grow with a plant that did not move on (or none) says nothing happened");
  const dark = new Map([["5,5,5", wheat]]); g.world.getBlock = (x, y, z) => dark.get(`${x},${y},${z}`) ?? 0; g.sim.grow = () => {};
  ok(typeof CASTS.grow(g, {mastery: 0, reach: 6, magic: m}) === "string", "a crop in the dark does not grow: nothing spent");
}
{ // Feather Fall
  const {g, m} = fresh(); const gear = {fall: 0, x: 1}; eq(m.wornGear(gear), gear, "no change without the spell");
  CASTS.feather_fall(g, {magic: m}); eq(m.wornGear(gear), {fall: 1, x: 1}, "Feather Fall makes falls harmless");
  m.update(FEATHER.seconds + 1); eq(m.wornGear(gear), gear, "and then it ends");
}
{ // the wheel
  const {g, m} = fresh(); hold(g, "magic_wand"); m.learn(["light", "bridge"]);
  eq(m.wheelChoices().map(c => c.id), ["light", "bridge"], "the Cast Wheel lists the focus's spells");
  m.pickSlot(1); eq(m.selectedSlot(items[g.inventory.held.id]), 1, "the wheel picks a slot");
  g.inventory.slots = [{id: ITEM.iron_sword, n: 1}]; g.inventory.held = g.inventory.slots[0]; eq(m.wheelChoices(), null, "without a focus the wheel shows weapons");
}
{ // the HUD
  const {g, m} = fresh(); eq(m.hud(), null, "nothing to show for a player with no spells and a full bar");
  hold(g, "magic_wand"); m.learn(["light"]); const h = m.hud();
  eq([h.mana, h.max, h.cost, h.slots[0].id, h.slots[0].selected], [MAX_MANA, MAX_MANA, 4, "light", true], "HUD: bar, cost and strip");
}
{ // the shared keys and the focus really are shared with the Glimmer Wand item
  eq(Object.keys(FOCI).sort(), ["glimmer_wand", "magic_staff", "magic_wand"], "the focus table");
}

console.log(`magic296: ${checks} checks passed`);
