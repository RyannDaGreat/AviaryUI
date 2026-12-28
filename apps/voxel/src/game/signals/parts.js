/**
 * The signal parts: one `definePart` (light/parts.js) per kind, so they live in the light engine's net, save with it, show in the Lumen Ledger and
 * draw through the part views. The game's power is light, so a signal is a beam:
 *
 *   inputs    sources that send a beam while they are on (lever, buttons, plates, daylight sensor, light-break sensor, rail eye, observer, reader)
 *   logic     parts that read the light reaching them and send a new full beam (delay relay, inverter, beam pipe)
 *   outputs   parts that act while light reaches them (signal lamp, piston, door servo, note block, dropper, dispenser, hopper, sorter)
 *
 * Strength is the power of the beam (levelBins / levelOfPower in logic.js): a lantern-strong beam is 15, a long run loses a little, two beams
 * that meet on one part add. Sensors look out of their back and send the beam from their front. Everything the parts need from the game (entities,
 * doors, containers, sounds, the piston's block moves) comes through `net.sig`, the runtime (runtime.js).
 *
 * `own: true` tells the light engine that this folder registers the block, the tiles and the model (blockdefs.js, tiles.js, pieces.js).
 */
import {DIR_DX, DIR_DY, DIR_DZ, DOWN, POWER_MIN, UP} from "../light/constants.js";
import {opposite} from "../light/kinetics.js";
import {PARTS, definePart, nextFacing} from "../light/parts.js";
import {add, inventory, removeOne, total} from "../light/machines.js";
import {BODY_WEIGHT, BUTTON_TICKS, HOPPER_TICKS, PULSE_TICKS, RELAY_DELAYS, SORTER_TICKS, TRIPWIRE_HOLD, TRIPWIRE_RANGE, LEVELS} from "./constants.js";
import {bodyInCell, comparatorOut, delayStep, levelBins, levelOfPower, lineCells, nextNote, noteName, noteStepOf} from "./logic.js";

/** Facings a part may take: the four compass directions, or those and up and down. */
const FLAT = [0, 2, 4, 6], SIX = [0, 2, 4, 6, UP, DOWN];
/** Ticks a door servo waits before it tries again when the door is busy or something stands in its way, and when no door is there. */
const SERVO_RETRY = 6, SERVO_IDLE = 10;

/**
 * Query. The runtime of the signals on a net, or an error that says what is missing.
 *
 * @param {object} net - LightNet
 * @returns {import("./runtime.js").Signals}
 */
const need = net => {
  if (!net.sig) throw new Error("signals: this light net has no signal runtime (make a Signals for the game before the net ticks)");
  return net.sig;
};

/** Pure function. The cell next to a part in a direction. @example cellBeside({x: 1, y: 2, z: 3}, 2) // [2, 2, 3] */
export const cellBeside = (part, face) => [part.x + DIR_DX[face], part.y + DIR_DY[face], part.z + DIR_DZ[face]];

/** Pure function. The two sides of a facing, right then left: east and west for a vertical facing. @example sideFaces(0) // [2, 6] */
export const sideFaces = facing => (facing === UP || facing === DOWN ? [2, 6] : [(facing + 2) & 7, (facing + 6) & 7]);

/** Pure function. The cell a part reads or looks at: the one behind it. @example eyeCell({x: 0, y: 0, z: 0, facing: 0}) // [0, 0, 1] */
export const eyeCell = part => cellBeside(part, opposite(part.facing));

/** Command. The usual touch of a part: sneak turns it a step, a plain touch calls `plain`. Returns true. */
function turnOr(part, sneak, plain) {
  if (sneak) part.facing = nextFacing(PARTS.get(part.kind).faces, part.facing, 1);
  else plain();
  return true;
}

/**
 * Command. Defines a signal source: a part that sends a beam of strength `level(...)` out of its front.
 *
 * @param {string} kind
 * @param {object} spec - definePart fields, plus `level(part, power, net)` (the strength 0..15 this tick; may change the part's own state) and optional `initial(part)` (strength before the first tick)
 */
function signalSource(kind, spec) {
  const {level, initial, ...rest} = spec;
  definePart(kind, {
    own: true, faces: FLAT, place: "flat", ...rest,
    source: part => levelBins(part.lv ?? initial?.(part) ?? 0),
    tick(part, power, net) {
      const before = part.lv ?? initial?.(part) ?? 0, now = level(part, power, net);
      const first = part.lv === undefined;
      part.lv = now;
      return now !== before || first;
    },
  });
}

/** Command. Defines a part that only acts while light reaches it (it sends no beam). `act(part, on, power, net)` runs every tick. */
function receiver(kind, spec) {
  const {act, ...rest} = spec;
  definePart(kind, {own: true, faces: FLAT, place: "flat", ...rest, tick(part, power, net) { act(part, power >= POWER_MIN, power, net); return false; }});
}

/* ------------------------------------------------------------------ inputs */

signalSource("lever", {
  name: "Beam Lever", block: "sig_lever", color: "#8c93a3", box: [3, 0, 3, 13, 9, 13],
  hint: "Use it to switch. It sends a beam while it is on.", rule: part => (part.a ? "On: sends a full beam." : "Off: sends nothing."),
  initial: part => (part.a ? LEVELS : 0), level: part => (part.a ? LEVELS : 0),
  touch: (part, h) => turnOr(part, h.sneak, () => { part.a = part.a ? 0 : 1; h.sound("lock_turn", part, {pitch: part.a ? 1.1 : 0.85}); }),
});

for (const [kind, name, color, hold] of [["button_stone", "Stone Button", "#9a9a98", BUTTON_TICKS.button_stone], ["button_wood", "Wood Button", "#b08850", BUTTON_TICKS.button_wood]]) {
  signalSource(kind, {
    name, block: `sig_${kind}`, color, box: [4, 0, 4, 12, 5, 12],
    hint: `Use it for a short beam: ${hold / 20} seconds.`, rule: () => `Sends a full beam for ${hold / 20} seconds after a press.`,
    level: part => { if (part.a > 0) part.a--; return part.a > 0 ? LEVELS : 0; },
    touch: (part, h) => turnOr(part, h.sneak, () => { part.a = hold; h.sound("ui_click", part, {pitch: kind === "button_wood" ? 0.8 : 1.2}); }),
  });
}

/**
 * Query. The weight of everything standing on a plate cell: each body counts BODY_WEIGHT, each item drop counts its number of items.
 *
 * @param {Array<{x: number, y: number, z: number, w: number, h: number, living: boolean, n: number}>} entities
 * @param {object} part - the plate
 * @param {boolean} livingOnly - ignore item drops
 * @returns {number}
 */
function plateWeight(entities, part, livingOnly) {
  let weight = 0;
  for (const e of entities) if ((e.living || !livingOnly) && bodyInCell(e, [part.x, part.y, part.z], 1)) weight += e.living ? BODY_WEIGHT : e.n;
  return weight;
}

for (const [kind, name, color, livingOnly, weighted, hint] of [
  ["plate_wood", "Wood Plate", "#b08850", false, false, "Sends a beam while anything stands on it, items too."],
  ["plate_stone", "Stone Plate", "#9a9a98", true, false, "Sends a beam while a creature or you stand on it."],
  ["plate_weighted", "Weighted Plate", "#c4b27a", false, true, "Beam strength grows with what stands on it."],
]) {
  signalSource(kind, {
    name, block: `sig_${kind}`, color, box: [1, 0, 1, 15, 2, 15], hint, rule: () => (weighted ? "Strength is the weight on it, up to 15." : "Full beam while something stands on it."),
    level(part, power, net) {
      const weight = plateWeight(need(net).entities, part, livingOnly), now = weighted ? Math.min(LEVELS, weight) : weight > 0 ? LEVELS : 0;
      if ((now > 0) !== ((part.lv ?? 0) > 0)) net.hooks.sound?.(now > 0 ? "cog_click" : "ui_click", part.x + 0.5, part.y + 0.1, part.z + 0.5, {volume: 0.5, pitch: now > 0 ? 0.9 : 0.7});
      return now;
    },
  });
}

signalSource("daylight", {
  name: "Daylight Sensor", block: "sig_daylight", color: "#d6c27a", box: [0, 0, 0, 16, 6, 16], faces: [0, 2, 4, 6, UP], place: "flat",
  hint: "Beam strength follows the sun. Use it to follow the dark instead.",
  rule: part => (part.a ? "Strong at night, weak by day." : "Strong by day, weak at night."),
  level: (part, power, net) => { const sky = need(net).skyLevel(part.x, part.y, part.z); return part.a ? LEVELS - sky : sky; },
  touch: (part, h) => turnOr(part, h.sneak, () => { part.a = part.a ? 0 : 1; h.sound("ui_toggle_on", part, {pitch: 1}); }),
});

signalSource("tripwire", {
  name: "Tripwire Lens", block: "sig_tripwire", color: "#b04a4a", box: [4, 0, 4, 12, 10, 12], faces: SIX, place: "axis",
  hint: "A red line runs out of its back. Anything crossing it sends a beam.",
  rule: () => "Sends a beam out of its front while its red line is broken.",
  level(part, power, net) {
    const sig = need(net), step = [DIR_DX[opposite(part.facing)], DIR_DY[opposite(part.facing)], DIR_DZ[opposite(part.facing)]];
    const cells = lineCells((x, y, z) => sig.blocksLine(x, y, z), [part.x, part.y, part.z], step, TRIPWIRE_RANGE);
    part.line = cells.length;
    if (cells.some(c => sig.entities.some(e => bodyInCell(e, c, 1)))) part.a = TRIPWIRE_HOLD;
    else if (part.a > 0) part.a--;
    return part.a > 0 ? LEVELS : 0;
  },
});

signalSource("rail_eye", {
  name: "Rail Eye", block: "sig_rail_eye", color: "#7c8ca8", box: [4, 0, 4, 12, 9, 12], faces: SIX, place: "axis",
  hint: "Looks at the rail behind it. A cart on that rail sends a beam.",
  rule: () => "Sends a beam out of its front while a cart is on the rail behind it.",
  level(part, power, net) {
    const sig = need(net), at = eyeCell(part);
    if (sig.cartIn(at)) part.a = PULSE_TICKS;
    else if (part.a > 0) part.a--;
    return part.a > 0 ? LEVELS : 0;
  },
});

signalSource("observer", {
  name: "Observer", block: "sig_observer", color: "#6c7a6a", box: [2, 0, 2, 14, 14, 14], faces: SIX, place: "axis",
  hint: "Watches the block behind it. A change there sends a short beam.",
  rule: () => "Sends a short beam out of its front when the block behind it changes.",
  level: part => { if (part.a > 0) part.a--; return part.a > 0 ? LEVELS : 0; },
});

signalSource("reader", {
  name: "Beam Reader", block: "sig_reader", color: "#9a8a6a", box: [1, 0, 1, 15, 4, 15], place: "flat",
  hint: "Reads how full the chest behind it is. Use it to change mode.",
  rule: part => ["Sends the fullness of the chest behind it.", "Sends it only if it is at least the light that reaches the reader.", "Sends it minus the light that reaches the reader."][part.a ?? 0],
  level(part, power, net) { return comparatorOut(part.a ?? 0, Math.max(0, need(net).fillOf(eyeCell(part))), levelOfPower(power)); },
  touch: (part, h) => turnOr(part, h.sneak, () => { part.a = ((part.a ?? 0) + 1) % 3; h.sound("ui_click", part, {pitch: 0.9 + part.a * 0.15}); h.say(["Reads the chest", "Compares with the light that arrives", "Subtracts the light that arrives"][part.a]); }),
});

/* ------------------------------------------------------------------ logic */

signalSource("relay", {
  name: "Delay Relay", block: "sig_relay", color: "#a79a74", box: [1, 0, 1, 15, 5, 15],
  hint: "Sends a full beam a moment after light arrives. Use it to set the wait.",
  rule: part => `Sends a full beam ${RELAY_DELAYS[part.b ?? 0] / 20} seconds after light arrives, and stops the same time after it ends.`,
  level(part, power) { part.q ??= []; return delayStep(part.q, power >= POWER_MIN ? LEVELS : 0, RELAY_DELAYS[part.b ?? 0]); },
  touch: (part, h) => turnOr(part, h.sneak, () => { part.b = ((part.b ?? 0) + 1) % RELAY_DELAYS.length; part.q = []; h.sound("ui_click", part, {pitch: 0.8 + part.b * 0.2}); h.say(`Wait ${RELAY_DELAYS[part.b] / 20} seconds`); }),
});

signalSource("inverter", {
  name: "Inverter", block: "sig_inverter", color: "#8a7a9a", box: [2, 0, 2, 14, 8, 14],
  hint: "Sends a beam only while no light reaches it.",
  rule: () => "Sends a full beam while no light reaches it, and nothing while light does.",
  initial: () => LEVELS, level: (part, power) => (power >= POWER_MIN ? 0 : LEVELS),
});

definePart("conduit", {
  name: "Beam Pipe", block: "sig_conduit", color: "#7a8494", box: [0, 0, 0, 16, 16, 16], faces: SIX, place: "axis", own: true,
  hint: "Light entering from any side leaves out of its front.",
  respond: (part, dir, bins) => (dir === opposite(part.facing) ? [] : [{dir: part.facing, bins: Int32Array.from(bins)}]),
  rule: () => "Bends a beam to the way it points, and carries it through walls.",
});

/* ------------------------------------------------------------------ outputs */

definePart("lamp_block", {
  name: "Signal Lamp", block: "sig_lamp", color: "#e8c870", box: [0, 0, 0, 16, 16, 16], own: true, place: "flat", cube: true,
  hint: "A lamp block. It shines while light reaches it.",
  rule: () => "Shines while light reaches it.",
  tick(part, power, net) { need(net).setLamp(part, power >= POWER_MIN); return false; },
});

receiver("block_piston", {
  name: "Piston", block: "sig_piston", color: "#b4a58a", box: [1, 0, 1, 15, 15, 15], faces: SIX, place: "axis",
  hint: "Pushes the blocks in front of it while light arrives.",
  rule: part => (part.a ? "Extended." : "Retracted."),
  act(part, on, power, net) { pistonStep(part, on, need(net), false); },
});
receiver("block_piston_sticky", {
  name: "Sticky Piston", block: "sig_piston_sticky", color: "#8fa86a", box: [1, 0, 1, 15, 15, 15], faces: SIX, place: "axis",
  hint: "Pushes blocks out, and pulls one back when light stops.",
  rule: part => (part.a ? "Extended." : "Retracted."),
  act(part, on, power, net) { pistonStep(part, on, need(net), true); },
});

/**
 * Command. One tick of a piston: pushes on the edge where light arrives (once per arrival, so a blocked piston does not click every tick), pulls the arm
 * back when it stops, and forgets an arm that somebody broke.
 */
function pistonStep(part, on, sig, sticky) {
  if (part.a && !sig.armStands(part)) part.a = 0;
  if (on && !part.a && !part.tried) {
    part.tried = true;
    if (sig.pistonExtend(part, sticky)) part.a = 1; else sig.sound("machine_jam", part, {volume: 0.4});
  } else if (!on) {
    part.tried = false;
    if (part.a) { sig.pistonRetract(part, sticky); part.a = 0; }
  }
}

receiver("servo", {
  name: "Door Servo", block: "sig_servo", color: "#8d7a56", box: [3, 0, 3, 13, 12, 13], faces: SIX, place: "axis",
  hint: "Opens the door, trapdoor or gate it points at while light arrives.",
  rule: () => "Opens what it points at while light arrives, and closes it when it stops.",
  act(part, on, power, net) {
    part.cool = (part.cool ?? 0) - 1;
    if (part.cool > 0) return;
    const state = need(net).setDoor(cellBeside(part, part.facing), on);
    part.cool = state === "none" ? SERVO_IDLE : state === "busy" ? SERVO_RETRY : 0;
  },
});

receiver("note", {
  name: "Note Block", block: "sig_note", color: "#b8884a", box: [1, 0, 1, 15, 14, 15], faces: [0], place: "flat",
  hint: "Plays a note when light arrives. Use it to tune it.",
  rule: part => `Plays ${noteName(noteStepOf(part.b ?? 0))}. The block under it picks the sound.`,
  act(part, on, power, net) {
    if (part.lit === undefined) part.lit = on;
    if (on && !part.lit) need(net).playNote(part);
    part.lit = on;
  },
  touch: (part, h) => { part.b = nextNote(part.b ?? 0, h.sneak); h.note(part); return true; },
});

/**
 * Command. Puts items into a holder part (dropper, dispenser, hopper). A holder takes any number of any items: its contents are a list of
 * (key, count) like the buffers of the light engine's machines, with no slot grid behind it, so there is nothing to fill up.
 *
 * @param {object} part @param {string} key @param {number} n
 * @returns {number} how many went in (all of them)
 */
export function holderAdd(part, key, n) {
  add(inventory(part).in, key, n);
  return n;
}

/** Command. Touch of a holder: an item in hand goes in (the whole stack), an empty hand takes everything out, sneaking turns it. */
function holderTouch(part, h) {
  if (h.sneak && !h.held) { part.facing = nextFacing(PARTS.get(part.kind).faces, part.facing, 1); return true; }
  if (h.held) {
    h.consume(holderAdd(part, h.held.key, h.stack.n));
    return true;
  }
  const out = inventory(part).in;
  if (out.length) { h.give(out.map(e => ({key: e.key, n: e.n}))); part.inv = {in: [], out: []}; h.sound("pickup", part); } else h.say("Empty");
  return true;
}

/** Command. Takes the next item of a holder out, or null. */
function holderTakeOne(part) {
  const inv = inventory(part);
  return inv.in.length ? removeOne(inv.in) : null;
}

for (const [kind, name, color, hint, dispensing] of [
  ["dropper", "Dropper", "#a39a8a", "Drops one item in front of it for each beam that arrives. Use to fill.", false],
  ["dispenser", "Dispenser", "#8f9aa8", "Like a dropper, but places a block it holds into the cell in front.", true],
]) {
  receiver(kind, {
    name, block: `sig_${kind}`, color, box: [1, 0, 1, 15, 15, 15], faces: SIX, place: "axis", hint,
    rule: () => (dispensing ? "Puts one item out, as a placed block when it can." : "Drops one item for each beam that arrives."),
    act(part, on, power, net) {
      if (part.lit === undefined) part.lit = on;
      if (on && !part.lit) {
        const sig = need(net), key = holderTakeOne(part);
        if (key === null) sig.sound("ui_error", part, {volume: 0.4, pitch: 0.8});
        else {
          const dir = part.facing;
          if (!sig.offerTo(part, dir, key, true, dispensing)) { add(inventory(part).in, key, 1); sig.sound("machine_jam", part, {volume: 0.4}); } else sig.sound("hammer_tap", part, {volume: 0.6});
        }
      }
      part.lit = on;
    },
    accept: (part, key, n) => holderAdd(part, key, n),
    take: part => { const out = inventory(part).in; part.inv = {in: [], out: []}; return out; },
    touch: holderTouch,
  });
}

receiver("hopper_sig", {
  name: "Hopper", block: "sig_hopper", color: "#6a6e7a", box: [1, 4, 1, 15, 16, 15], faces: [DOWN, 0, 2, 4, 6], place: "axis",
  hint: "Pulls items from the chest or drop above, and passes them on. Light stops it.",
  rule: () => "Moves items from above to the way it points, one at a time, unless light reaches it.",
  act(part, on, power, net) {
    part.cool = (part.cool ?? 0) - 1;
    if (on || part.cool > 0) return;
    const sig = need(net), inv = inventory(part);
    let moved = false;
    if (inv.in.length && sig.offerTo(part, part.facing, inv.in[0].key, false, false)) { removeOne(inv.in); moved = true; }
    const from = cellBeside(part, part.facing === UP ? DOWN : UP), key = sig.peekFrom(from);
    if (key !== null) { holderAdd(part, key, 1); sig.takeFrom(from, key); moved = true; }
    part.cool = moved ? HOPPER_TICKS : 0;
  },
  accept: (part, key, n) => holderAdd(part, key, n),
  take: part => { const out = inventory(part).in; part.inv = {in: [], out: []}; return out; },
  touch: holderTouch,
});

receiver("sorter", {
  name: "Sorter", block: "sig_sorter", color: "#8a6a9a", box: [2, 0, 2, 14, 12, 14], faces: FLAT, place: "flat",
  hint: "Passes the item you set it to ahead, anything else to the side.",
  rule: part => (part.f ? "Sends the chosen item ahead and everything else to its right, then its left." : "No item set: everything goes ahead."),
  act(part, on, power, net) {
    part.cool = (part.cool ?? 0) - 1;
    if (!part.item || part.cool > 0) return;
    const sig = need(net), [right, left] = sideFaces(part.facing), match = !part.f || part.f === part.item;
    const ways = match ? [part.facing] : [right, left];
    if (ways.some(face => sig.offerTo(part, face, part.item, false, false))) { part.item = null; part.cool = SORTER_TICKS; }
  },
  accept: (part, key, n) => { if (part.item) return 0; part.item = key; return 1; },
  take: part => { const out = part.item ? [{key: part.item, n: 1}] : []; part.item = null; return out; },
  touch(part, h) {
    if (h.sneak && !h.held) { part.f = undefined; h.say("Sorter cleared"); return true; }
    if (h.held) { part.f = h.held.key; h.sound("ui_click", part, {pitch: 1.1}); h.say(`Sorter keeps ${h.held.name} ahead`); return true; }
    h.say(part.f ? `Set to ${h.sig.nameOf(part.f)}` : "No item set"); return true;
  },
  persist: ["f", "item"],
});

/** Query. Every signal part kind, in registration order. */
export const SIGNAL_KINDS = [...PARTS.values()].filter(spec => spec.own).map(spec => spec.kind);

/** Pure function. Total items in a holder part (for the model). @example holderCount({inv: {in: [{key: "a", n: 3}], out: []}}) // 3 */
export const holderCount = part => total(part.inv?.in ?? []);
