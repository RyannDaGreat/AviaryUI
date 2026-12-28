/**
 * Steampunk machinery: the kinetic parts (shafts, cogs, gearbox, clutch), item transport (conveyor belt, hopper) and working machines
 * (saw, millstone, mixer, press, steam oven). Each is one `definePart` call, so blocks, items, models, saving and the net pick them up like any
 * other part. Everything is integer state advancing on whole ticks.
 *
 * To add a machine, call `station(kind, {...})` with a recipe function (item key -> {out: [[key, n]], work} | null) and a view name, or
 * `definePart` directly. To put machines in the world from another module, use `placePart` (workshop.js) with these kinds, and give
 * the net item hooks (see LightNet `hooks`): items are keys, never ids.
 *
 * Item flow: a part that accepts items has `accept(part, key, n, fromFace, net) -> accepted count`; `offer()` hands items to the cell in
 * a direction (a part there takes them; open air drops them into the world; anything else refuses).
 */
import {DIR_DX, DIR_DY, DIR_DZ, DOWN, POWER_MIN, UP} from "./constants.js";
import {SOURCE_SPEED, opposite} from "./kinetics.js";
import {PARTS, definePart} from "./parts.js";

/** Ticks of work at full speed (SOURCE_SPEED) that one input item needs, per machine. */
const WORK_TICKS = {saw: 40, millstone: 60, mixer: 50, press: 50, oven: 70};
/** Machine sounds (sfx/machines.js): work ticks between two strokes of the sound of each machine, the effect it plays, and the one played when an item is done. */
const STROKE_TICKS = {saw: 30, millstone: 40, mixer: 25, press: 25, oven: 50}, STROKE_SOUND = {saw: "saw_cut", millstone: "millstone_grind", mixer: "mixer_whir", press: "piston_thud", oven: "oven_roar"}, DONE_SOUND = "hopper_clunk";
/** Planks one log makes at the saw (the bench makes 4). */
const SAW_PLANKS = 6;
/** What the press makes of each item it takes, one for one: an ingot beaten into a plate, berries and spores crushed into dye, snow packed into ice. */
const PRESSED = {iron_ingot: "iron_plate", berries: "dye_red", blueberries: "dye_blue", spore: "dye_purple", snow: "ice"};
/** Items a machine holds as input and as output (a buffer: it stops accepting when full, so a belt backs up instead of losing items). */
const INPUT_CAP = 8, OUTPUT_CAP = 16;
/** Ticks between two items a machine pushes out. */
const DISPENSE_TICKS = 6;
/** Belt: position units per block, units moved per tick at full speed (one block a second), closest two items may sit, items per block. */
export const BELT_UNIT = 1000, BELT_STEP = 50, BELT_SPACING = 480, BELT_CAP = 2;
/** Hopper: items held and ticks between two it drops. */
const HOPPER_CAP = 16, HOPPER_TICKS = 6;
/** Load (units of the network's capacity) each consumer uses, and the capacity a rotor gets per milli-lumen: see kinetics.js POWER_PER_LOAD. */
const LOADS = {saw: 8, millstone: 6, mixer: 6, press: 8, oven: 0, conveyor: 1, drive: 10};

/**
 * Pure function. The recipe of a station for an item key, or null.
 *
 * @param {string} kind - saw, millstone, mixer, press or oven
 * @param {string} key - item key
 * @returns {{out: Array<[string, number]>, work: number}|null}
 *
 * @example recipeOf("saw", "oak_log") // {out: [["oak_planks", 6]], work: 40}
 * @example recipeOf("millstone", "grain") // {out: [["flour", 1]], work: 60}
 * @example recipeOf("millstone", "wheat") // {out: [["flour", 1]], work: 60} (the farm's wheat goes straight to the stone)
 * @example recipeOf("press", "iron_ingot") // {out: [["iron_plate", 1]], work: 50}
 * @example recipeOf("mixer", "stone") // null
 */
export function recipeOf(kind, key) {
  const work = WORK_TICKS[kind];
  switch (kind) {
    case "saw": return key.endsWith("_log") ? {out: [[`${key.slice(0, -4)}_planks`, SAW_PLANKS]], work} : null;
    case "millstone": return key === "grain" || key === "wheat" ? {out: [["flour", 1]], work} : null;
    case "mixer": return key === "flour" ? {out: [["dough", 1]], work} : null;
    case "press": return PRESSED[key] ? {out: [[PRESSED[key], 1]], work} : null;
    case "oven": return key === "dough" ? {out: [["bread", 1]], work} : null;
    default: return null;
  }
}

/** Pure function. Total count in a stack list. @example total([{key: "a", n: 2}, {key: "b", n: 3}]) // 5 */
export const total = list => list.reduce((s, e) => s + e.n, 0);

/** Command. Adds `n` of a key to a stack list (merging). @example (() => { const l = []; add(l, "a", 2); add(l, "a", 1); return l[0].n; })() // 3 */
export function add(list, key, n) {
  const e = list.find(s => s.key === key);
  if (e) e.n += n; else list.push({key, n});
}

/** Command. Removes one of the first stack of a list. Returns its key. @example (() => { const l = [{key: "a", n: 1}]; return removeOne(l); })() // "a" */
export function removeOne(list) {
  const e = list[0];
  if (--e.n <= 0) list.shift();
  return e.key;
}

/** Command. The item buffers of a machine, created on first use (so a part restored from a save without them still works). */
export const inventory = part => (part.inv ??= {in: [], out: []});

/**
 * Command. Offers items to the cell in a direction: a part there takes what it accepts, open air takes them as world drops.
 *
 * @param {import("./net.js").LightNet} net
 * @param {object} from - the giving part
 * @param {number} face - direction index from `from` toward the receiver
 * @param {string} key @param {number} n
 * @returns {number} items taken
 */
export function offer(net, from, face, key, n) {
  const x = from.x + DIR_DX[face], y = from.y + DIR_DY[face], z = from.z + DIR_DZ[face];
  const nbr = net.partAt(x, y, z);
  if (nbr) return PARTS.get(nbr.kind).accept?.(nbr, key, n, opposite(face), net) ?? 0;
  if (!net.cellOpen(x, y, z)) return 0;
  net.hooks.drop(key, n, x + 0.5, y + 0.2, z + 0.5);
  return n;
}

/** Query. Signed speed of a part in rpm (0 when it is in no powered network). */
const speedOf = (part, net) => net.kinetic.get(part.key)?.speed ?? 0;

/** Facings of belts and machines: the four straight compass directions (they push items the way they point). */
const FLAT = [0, 2, 4, 6];

/* ------------------------------------------------------------------ kinetic parts */

const AXES = [2, 0, UP];
definePart("shaft", {
  name: "Brass Shaft", block: "beam_shaft", color: "#c9a24a", box: [4, 4, 4, 12, 12, 12], faces: AXES, place: "axis", view: "shaft",
  hint: "Carries turning along its length. Use it to change its direction.", kin: {role: "conductor"},
  rule: () => "Passes turning on, unchanged.",
});
definePart("cog", {
  name: "Cogwheel", block: "beam_cog", color: "#b8863a", box: [2, 2, 2, 14, 14, 14], faces: AXES, place: "axis", view: "cog",
  hint: "Meshes with cogs beside it. They turn the other way.", kin: {role: "cog", radius: 1},
  rule: () => "Turns cogs beside it the other way.",
});
definePart("big_cog", {
  name: "Great Cog", block: "beam_big_cog", color: "#a8742e", box: [0, 0, 0, 16, 16, 16], faces: AXES, place: "axis", view: "big_cog",
  hint: "Twice the size: it turns a cogwheel beside it twice as fast.", kin: {role: "cog", radius: 2},
  rule: () => "Turns a small cog twice as fast, and takes half its speed from one.",
});
definePart("gearbox", {
  name: "Gearbox", block: "beam_gearbox", color: "#8e7a52", box: [1, 1, 1, 15, 15, 15], view: "gearbox",
  hint: "Passes turning to every side. A turn round a corner reverses it.", kin: {role: "gearbox"},
  rule: () => "Joins shafts on all sides.",
});
definePart("clutch", {
  name: "Beam Clutch", block: "beam_clutch", color: "#9a8a6a", box: [3, 3, 3, 13, 13, 13], faces: AXES, place: "axis", view: "clutch",
  hint: "Passes turning only while a beam reaches it.", kin: {role: "clutch"},
  tick: (part, power) => { part.engaged = power >= POWER_MIN; return false; },
  rule: part => (part.engaged ? "Engaged." : "Open."),
});

/* ------------------------------------------------------------------ moving contraptions (see contraptions.js) */

definePart("drive", {
  name: "Contraption Drive", block: "beam_drive", color: "#9a7a3a", box: [0, 0, 0, 16, 16, 16], faces: [0, 2, 4, 6, UP], place: "flat", view: "drive",
  hint: "Moves the blocks it points at while a shaft turns it: up makes an elevator, sideways a drawbridge. Use it to change what it points at.",
  kin: {role: "consumer", load: LOADS.drive},
  rule: () => "Moves its blocks at the speed of the shaft, and back when the shaft turns back.",
});

/* ------------------------------------------------------------------ item transport */

definePart("conveyor", {
  name: "Conveyor Belt", block: "beam_conveyor", color: "#6e5a3a", box: [0, 0, 0, 16, 5, 16], faces: FLAT, place: "flat", view: "conveyor",
  hint: "Carries items the way it points while shafts turn it. Turning it backwards reverses it.", kin: {role: "consumer", load: LOADS.conveyor},
  accept(part, key, n, from, net) {
    const belt = (part.belt ??= []);
    if (belt.length >= BELT_CAP) return 0;
    const front = speedOf(part, net) < 0 ? opposite(part.facing) : part.facing;
    const t = from === opposite(front) ? 0 : BELT_UNIT / 2;
    if (belt.some(it => Math.abs(it.t - t) < BELT_SPACING)) return 0;
    belt.push({key, t});
    return 1;
  },
  take(part) { const out = (part.belt ?? []).map(it => ({key: it.key, n: 1})); part.belt = []; return out; },
  tick(part, power, net) {
    const belt = (part.belt ??= []), speed = speedOf(part, net);
    if (!belt.length) return false;
    const step = Math.trunc(speed * BELT_STEP / SOURCE_SPEED), front = speed < 0 ? opposite(part.facing) : part.facing;
    belt.sort((a, b) => b.t - a.t); // front item first
    for (let i = 0; i < belt.length; i++) {
      const it = belt[i], limit = i === 0 ? BELT_UNIT : belt[i - 1].t - BELT_SPACING;
      it.t = Math.min(limit, it.t + Math.abs(step));
      if (it.t >= BELT_UNIT && i === 0 && offer(net, part, front, it.key, 1)) belt.shift();
    }
    return false;
  },
  rule: () => "Moves items one block a second at full speed.",
});

definePart("hopper", {
  name: "Chute", block: "beam_hopper", color: "#7a6a4a", box: [1, 4, 1, 15, 16, 15], view: "hopper",
  hint: "Hold items and drops them one at a time into what is below. Put things in with use.",
  accept(part, key, n) {
    const inv = inventory(part), room = HOPPER_CAP - total(inv.in);
    const take = Math.min(n, room);
    if (take > 0) add(inv.in, key, take);
    return Math.max(0, take);
  },
  take(part) { const out = inventory(part).in; part.inv = {in: [], out: []}; return out; },
  tick(part, power, net) {
    const inv = inventory(part);
    part.cool = (part.cool ?? 0) - 1;
    if (!inv.in.length || part.cool > 0) return false;
    if (offer(net, part, DOWN, inv.in[0].key, 1)) { removeOne(inv.in); part.cool = HOPPER_TICKS; }
    return false;
  },
  rule: () => "Drops what it holds into the block below.",
});

/* ------------------------------------------------------------------ working machines */

/**
 * Command. Defines a station: a machine that turns items of one kind into another while it has turning (or, for the oven, beam light).
 *
 * @param {string} kind - saw, millstone, mixer, press or oven (a key of WORK_TICKS)
 * @param {object} spec - name, block, color, box, view, hint, rule; `heat: true` powers it from beam light instead of shafts
 */
export function station(kind, spec) {
  const {heat, ...rest} = spec;
  definePart(kind, {
    faces: FLAT, place: "flat", kin: {role: "consumer", load: LOADS[kind]}, ...rest,
    accept(part, key, n, from, net) {
      const r = recipeOf(kind, key);
      if (!r || !r.out.every(([k]) => net.hooks.hasItem(k))) return 0;
      const inv = inventory(part), take = Math.min(n, INPUT_CAP - total(inv.in));
      if (take > 0) add(inv.in, key, take);
      return Math.max(0, take);
    },
    take(part) { const inv = inventory(part), out = [...inv.out, ...inv.in]; part.inv = {in: [], out: []}; part.work = 0; return out; },
    tick(part, power, net) {
      const inv = inventory(part), speed = heat ? (power >= POWER_MIN ? SOURCE_SPEED : 0) : Math.abs(speedOf(part, net));
      part.working = false;
      part.cool = (part.cool ?? 0) - 1;
      if (inv.in.length && total(inv.out) < OUTPUT_CAP && speed > 0) {
        const r = recipeOf(kind, inv.in[0].key);
        const before = part.work ?? 0, stroke = STROKE_TICKS[kind] * SOURCE_SPEED;
        part.work = before + speed; part.working = true;
        if (Math.floor(before / stroke) !== Math.floor(part.work / stroke)) net.hooks.sound?.(STROKE_SOUND[kind], part.x + 0.5, part.y + 0.5, part.z + 0.5);
        if (part.work >= r.work * SOURCE_SPEED) { part.work = 0; removeOne(inv.in); for (const [k, n] of r.out) add(inv.out, k, n); net.hooks.sound?.(DONE_SOUND, part.x + 0.5, part.y + 0.5, part.z + 0.5); }
      }
      if (inv.out.length && part.cool <= 0) {
        if (offer(net, part, part.facing, inv.out[0].key, 1)) { removeOne(inv.out); part.cool = DISPENSE_TICKS; } else part.cool = 0;
      }
      return false;
    },
  });
}

station("saw", {
  name: "Mechanical Saw", block: "beam_saw", color: "#a0a4ac", box: [1, 0, 1, 15, 15, 15], view: "saw",
  hint: "Saws logs into planks while a shaft turns it. Items come out the way it points.", rule: () => "Turns one log into six planks.",
});
station("millstone", {
  name: "Millstone", block: "beam_millstone", color: "#b4ac9c", box: [1, 0, 1, 15, 12, 15], view: "millstone",
  hint: "Grinds grain into flour while a shaft turns it.", rule: () => "Grinds one grain into one flour.",
});
station("mixer", {
  name: "Mixing Basin", block: "beam_mixer", color: "#a06a3a", box: [1, 0, 1, 15, 16, 15], view: "mixer",
  hint: "Works flour into dough while a shaft turns it.", rule: () => "Turns one flour into one dough.",
});
station("press", {
  name: "Mechanical Press", block: "beam_press", color: "#6a6e78", box: [1, 0, 1, 15, 16, 15], view: "press",
  hint: "Presses iron ingots into plates, berries and spores into dye and snow into ice while a shaft turns it.", rule: () => "Presses one iron ingot into one iron plate, one berry or spore into one dye, one snow into one ice.",
});
station("oven", {
  name: "Steam Oven", block: "beam_oven", color: "#7a4a3a", box: [1, 0, 1, 15, 16, 15], view: "oven", heat: true,
  hint: "Bakes dough into bread. It needs a beam of light on it for heat.", rule: () => "Bakes one dough into one bread while a beam heats it.",
});
