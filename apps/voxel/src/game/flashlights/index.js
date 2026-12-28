/**
 * The directional lights in play: which light is lit, its tank, its beam, and the spots the renderer lights the world with. One object per game
 * (`game.flashlights`), updated once a frame after the interaction code. The maths are in beam.js and fuel.js, the numbers in table.js.
 *
 * What is lit: the light in hand when it is switched on (R click, or the Hand light key), and the first hotbar lamp (carry "hotbar", the Mushroom Lamp)
 * whenever it has a tank. The hand light takes spot 0 (the renderer's first slot, the only one the Fast graphics level keeps), the hotbar lamp the next.
 * The tank is the stack's `dur`. Nothing is saved but `dur`: the switch and the focus start off and in the middle in a new session.
 */
import {items, ITEM} from "../items.js";
import {blocks} from "../blocks.js";
import {skyState} from "../render.js";
import {LIGHTS, coneOf, focusSteps} from "./table.js";
import {peakIntensity, spotRange, rad, beamReach, easeToward} from "./beam.js";
import {burnTank, chargeTank, dimOf, feedChoice, eatItem, autoFeedChoice, sunShare} from "./fuel.js";
import {resolveShortcut} from "../shortcuts.js";

/** Hotbar slots (inventory.js HOTBAR_SLOTS): a "hotbar" lamp is lit in any of them. */
const HOTBAR = 9;
/** Where the beam seems to leave the hand, in blocks: right of the eye, below it, ahead of it. */
const HAND = {right: 0.28, down: 0.2, ahead: 0.3};
/** Blocks ahead at which the beam from the hand points at the same spot as the crosshair (so what you aim at is what is lit). */
const CONVERGE = 24;
/** How fast the hit distance catches up with the wall (1 / seconds): quick enough to follow a turn, slow enough that the edge of the lit patch does not flicker. */
const HIT_RATE = 14;
/** Seconds the "hisses out" message waits before it can show again (the damage still lands every time). */
const HISS_QUIET = 1.5;
/** Hit distance (blocks) the shader reads for "nothing stops this light": far past any range, so the cut never shows. */
const CLEAR = 1e6;
/** An outer angle of this many degrees means "all round": the cone term is 1 everywhere (cosines below -1 give a smoothstep that is 1 for every direction). */
const WHOLE_SPHERE = 180, AURA_COS = [-2, -1.5];
/** A full turn (the table's `drift` is colour cycles per second). */
const TWO_PI = Math.PI * 2;

/**
 * Pure function. The colour of a light at a time: its own, or for a drifting lamp a slow blend between its two colours.
 *
 * @param {{color: number[], colorB?: number[], drift?: number}} def
 * @param {number} t - seconds
 * @returns {number[]} [r, g, b] 0..1
 *
 * @example lightColor({color: [1, 0, 0]}, 5) // [1, 0, 0]
 * @example lightColor({color: [1, 0, 0], colorB: [0, 0, 1], drift: 0.5}, 1) // [0, 0, 1] (half a cycle in: all colour B)
 */
export function lightColor(def, t) {
  if (!def.colorB) return def.color;
  const k = 0.5 - 0.5 * Math.cos(TWO_PI * (def.drift ?? 0) * t);
  return def.color.map((c, i) => c + (def.colorB[i] - c) * k);
}

/**
 * Pure function. The flicker multiplier of a dim or flickering light at a time (1 for a steady one). A light that is fading out (dim under 0.5) gutters.
 *
 * @param {{flicker?: number}} def @param {number} dim - 0..1 @param {number} t - seconds
 * @returns {number} 0..1
 *
 * @example flickerOf({}, 1, 3) // 1
 * @example flickerOf({flicker: 0.1}, 1, 0.3) <= 1 // true
 */
export function flickerOf(def, dim, t) {
  const gutter = dim < 0.5 ? (0.5 - dim) * 0.8 : 0, amount = (def.flicker ?? 0) + gutter;
  return 1 - amount * (0.5 + 0.5 * Math.sin(t * 23.1 + Math.sin(t * 7.7) * 2));
}

/**
 * Pure function. A spot for the renderer from a light's state: its cone from the focus step, its colour, and the intensity and range worked out from the power
 * (beam.js) with the dim applied, so a weak tank is a short, dim light.
 *
 * @param {object} def - a row of LIGHTS
 * @param {{focus: number, dim: number, t: number, pos: number[], dir: number[], hit: number}} s
 * @returns {{pos: number[], dir: number[], range: number, cosOuter: number, cosInner: number, intensity: number, hit: number, normalWeight: number, color: number[]}}
 *
 * @example const s = makeSpot({power: 1, cone: [5, 14], color: [1, 1, 1], normalWeight: 0.9}, {focus: 0, dim: 1, t: 0, pos: [0, 0, 0], dir: [0, 0, -1], hit: 20}); Math.round(s.range) // 65
 */
export function makeSpot(def, {focus, dim, t, pos, dir, hit}) {
  const [inner, outer] = coneOf(def, focus), strength = dim * flickerOf(def, dim, t), intensity = peakIntensity(def.power, inner, outer) * strength;
  const [cosOuter, cosInner] = outer >= WHOLE_SPHERE ? AURA_COS : [Math.cos(rad(outer)), Math.cos(rad(inner))];
  return {pos, dir, range: spotRange(intensity), cosOuter, cosInner, intensity, hit, normalWeight: def.normalWeight, color: lightColor(def, t)};
}

export class Flashlights {
  /** @param {object} g - the game */
  constructor(g) {
    this.g = g;
    this.on = false; // the switch of the light in hand
    this.focus = 1; // the focus step of a Prism Spotlight (the middle one)
    this.t = 0; this.hitDist = NaN; this.hissQuiet = 0; this.heat = 0;
    this.spotList = []; this.levelNow = 0; this.handLit = false; this.litKey = null;
  }

  /** Query. The light item in hand: {key, def, stack, slot}, or null. */
  heldLight() {
    const inv = this.g.inventory, stack = inv.held, def = stack && items[stack.id].light ? LIGHTS[items[stack.id].light] : null;
    return def ? {key: items[stack.id].light, def, stack, slot: inv.selected} : null;
  }

  /** Query. The spots the renderer lights the world with this frame (0 to 2, hand light first). */
  spots() { return this.spotList; }

  /** Query. The light level carried (0 none; torch scale): bats keep away from it, the hand looks lit. */
  level() { return this.levelNow; }

  /** Query. What the shortcut keys mean for the light in hand: "focus" for a Prism Spotlight, "toggle" for any hand light, else null. @returns {{focusLight: boolean, heldLight: boolean}} */
  shortcutContext() {
    const held = this.heldLight();
    return {focusLight: !!held && focusSteps(held.def) > 1, heldLight: !!held && held.def.carry === "hand"};
  }

  /**
   * Command. The use button (or the Hand light key) with a light in hand: switches it on or off. A hand light with an empty tank first takes one fuel item
   * from the pack and says so; with none to take it says what it needs. A light that is lit from the hotbar has no switch.
   *
   * @param {{key: string, def: object, stack: object}} held
   */
  toggle(held = this.heldLight()) {
    const g = this.g;
    if (!held) return;
    if (held.def.carry === "hotbar") return g.say(`${held.def.name}: lit while it is in your hotbar. Move it to the pack to put it out.`);
    if (this.on) { this.on = false; return g.sound("torch_place", undefined, undefined, undefined, {volume: 0.4}); }
    if (held.def.tank && !(held.stack.dur > 0) && !this.refill(held)) return;
    this.on = true;
    g.sound("torch_place", undefined, undefined, undefined, {volume: 0.4});
  }

  /** Command. Takes one fuel item from the pack into the tank of a hand-fed light; says what happened. Returns whether the tank has fuel now. */
  refill(held) {
    const g = this.g, inv = g.inventory, key = feedChoice(held.def, k => inv.count(k));
    if (!key) {
      if (held.def.feed) g.say(`${held.def.name} is empty. It burns ${Object.keys(held.def.feed.items).map(k => items[ITEM[k]].name).join(" or ")}.`);
      return held.stack.dur > 0;
    }
    inv.remove(key, 1);
    held.stack.dur = eatItem(held.stack.dur ?? 0, held.def, key);
    g.say(`${held.def.name} filled with ${items[ITEM[key]].name}`);
    return true;
  }

  /** Command. Steps the Prism Spotlight's focus one step (wide, middle, tight, then wide again). */
  cycleFocus() {
    const held = this.heldLight();
    if (!held) return;
    this.focus = (this.focus + 1) % focusSteps(held.def);
    this.g.sound("torch_place", undefined, undefined, undefined, {volume: 0.3, pitch: 1.4});
    this.g.say(`Focus: ${["wide", "middle", "tight"][this.focus] ?? this.focus + 1}`);
  }

  /** Command. One frame: keys, burning and feeding and charging, the Magma Lantern's heat, and the spot list. */
  update(dt) {
    const g = this.g, p = g.player, input = g.input;
    this.t += dt; this.hissQuiet = Math.max(0, this.hissQuiet - dt);
    this.spotList = []; this.levelNow = 0; this.handLit = false; this.litKey = null;
    const held = this.heldLight();
    if (!held && this.on) this.on = false; // put away: switched off (a light in a pocket is dark)
    if (p.dead || p.mode === "spectator") return;
    const free = p.mode === "creative"; // creative: nothing burns
    if (held && input.wasPressed("sprint") && resolveShortcut("sprint", {container: !!g.openCrate, ...this.shortcutContext()}) === "focus") this.cycleFocus();
    this.chargeAll(dt);
    const eye = p.eye, dir = p.dir;
    let handSpot = null;
    if (held && held.def.carry === "hand" && this.on) handSpot = this.burnHeld(held, dt, free, eye, dir);
    const hotbar = this.hotbarLamp(dt, free);
    if (handSpot) this.spotList.push(handSpot);
    if (hotbar) this.spotList.push(this.spotFor(hotbar.def, hotbar.dim, eye, dir, dt));
    if (handSpot) { this.handLit = true; this.litKey = held.key; this.levelNow = Math.max(this.levelNow, held.def.level); }
    if (hotbar) this.levelNow = Math.max(this.levelNow, hotbar.def.level);
  }

  /** Command. Charges every light in the hotbar that charges (the Sun Lens), by the sun it sees. */
  chargeAll(dt) {
    const g = this.g, inv = g.inventory, b = g.player.body;
    let sun = -1;
    for (let i = 0; i < HOTBAR; i++) {
      const s = inv.slots[i], def = s && items[s.id].light ? LIGHTS[items[s.id].light] : null;
      if (!def?.charge) continue;
      if (sun < 0) sun = sunShare(skyState(g.timeOfDay).day, g.world.getLight(Math.floor(b.x), Math.floor(b.y + 1.2), Math.floor(b.z)).sky);
      s.dur = chargeTank(s.dur ?? 0, def, sun, dt);
    }
  }

  /** Command. Burns the light in hand for dt, feeds it if it feeds itself, applies the Magma Lantern's heat; returns its spot, or null when it went out. */
  burnHeld(held, dt, free, eye, dir) {
    const g = this.g, def = held.def, stack = held.stack;
    if (def.tank) {
      if (!free) stack.dur = burnTank(stack.dur ?? 0, def, dt);
      if (!(stack.dur > 0)) { this.on = false; g.say(`${def.name} ran out. ${def.charge ? "Leave it in the hotbar in daylight." : "Switch it on to refill it."}`); return null; }
    }
    if (def.wetHurt && g.player.inWater) { this.hiss(def); return null; }
    if (def.hot) this.heatTick(def, dt);
    return this.spotFor(def, def.tank ? dimOf(stack.dur, def) : 1, eye, dir, dt);
  }

  /** Command. The Magma Lantern in water: it hisses out and burns the hand (damage `wetHurt`). */
  hiss(def) {
    const g = this.g, b = g.player.body;
    this.on = false;
    g.hurtPlayer(def.wetHurt, b.x, b.z, 0, "magma_lantern");
    g.sound("fire_extinguish", b.x, b.y + 1, b.z, {volume: 0.6});
    if (this.hissQuiet <= 0) { this.hissQuiet = HISS_QUIET; g.say(`${def.name} hisses out in the water and burns your hand`); }
  }

  /** Command. The Magma Lantern sets burnable blocks within `reach` of the player alight, every `every` seconds (weather/gameplay.js Fires.ignite checks that the block burns). */
  heatTick(def, dt) {
    this.heat += dt;
    if (this.heat < def.hot.every) return;
    this.heat = 0;
    const g = this.g, b = g.player.body, fires = g.weather?.fires, r = def.hot.reach;
    if (!fires) return;
    const x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
    for (let dy = -1; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) fires.ignite(x0 + dx, y0 + dy, z0 + dz);
  }

  /** Command. The first light in the hotbar that is lit from there (carry "hotbar") and has a tank: burns it, feeds it from the pack, returns {def, dim} or null. */
  hotbarLamp(dt, free) {
    const inv = this.g.inventory;
    for (let i = 0; i < HOTBAR; i++) {
      const s = inv.slots[i], def = s && items[s.id].light ? LIGHTS[items[s.id].light] : null;
      if (!def || def.carry !== "hotbar") continue;
      s.dur ??= def.tank;
      const eat = autoFeedChoice(s.dur, def, k => inv.count(k));
      if (eat) { inv.remove(eat, 1); s.dur = eatItem(s.dur, def, eat); this.g.say(`${def.name} eats a ${items[ITEM[eat]].name}`); }
      if (!free) s.dur = burnTank(s.dur, def, dt);
      const dim = dimOf(s.dur, def);
      if (dim > 0) return {def, dim};
    }
    return null;
  }

  /** Query (reads the world to find the wall). The spot of a light at the eye: from the hand for a beam, from the eye for an aura; for a beam the hit distance is found and eased. */
  spotFor(def, dim, eye, dir, dt) {
    const [inner, outer] = coneOf(def, this.focus), range = spotRange(peakIntensity(def.power, inner, outer));
    if (def.mode !== "beam") return makeSpot(def, {focus: this.focus, dim, t: this.t, pos: eye, dir, hit: CLEAR});
    const yaw = this.g.player.yaw, right = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const pos = [0, 1, 2].map(i => eye[i] + right[i] * HAND.right + (i === 1 ? -HAND.down : 0) + dir[i] * HAND.ahead);
    const target = [0, 1, 2].map(i => eye[i] + dir[i] * CONVERGE), aim = [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]], len = Math.hypot(...aim);
    const axis = aim.map(v => v / len), world = this.g.world;
    const reach = beamReach((o, d, r) => world.raycast(o, d, r, false), hit => !blocks[hit.id].opaque, pos, axis, range);
    this.hitDist = easeToward(this.hitDist, reach, dt, HIT_RATE);
    return makeSpot(def, {focus: this.focus, dim, t: this.t, pos, dir: axis, hit: this.hitDist >= range - 0.5 ? CLEAR : this.hitDist});
  }
}
