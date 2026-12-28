/**
 * The kinds of the plague, as enemy plug-ins (enemies/index.js spreads `PLAGUE_ENEMIES`): five more zombies that stand among the plain ones (rules.js `ZOMBIE_MIX`
 * says how seldom), and the Rotted Pig, Cow, Sheep and Wolf a sick animal turns into. All walk the zombie's own AI (night.js `shamble`): they groan, close in, raise
 * their arms and strike, and the sun burns them.
 *
 *  - Runner: lean and quick, weak. Comes in a burst, so it is a test of aim and nerve.
 *  - Brute: huge, slow, heavy blow, hard to push. Run from it or fight it from range.
 *  - Spitter: keeps its distance and spits acid (a slow arc you can sidestep). Close in on it.
 *  - Bloater: a swollen walker that bursts when it reaches you (or when it dies): a green cloud that hurts and may carry the plague. Kill it far away.
 *  - Armored: plates and a helm turn most blows (and keep the sun off) until they break. Hit it again and again, or break the plates with a heavy tool.
 *  - Rotted animals: the grey-green, red-eyed form of a pig, cow, sheep or wolf. Only the plague makes them (plague/infection.js).
 */
import {blk} from "../enemies/kit.js";
import {NIGHT_ENEMIES, ZOMBIE, SKIN, SKIN_DARK, shamble, sunburn} from "../enemies/night.js";
import {inRange, steer, drive, wander, go, warn, say, eye, sees, shootAtPlayer} from "../enemies/kit.js";
import {BESTIARY} from "../bestiary/index.js";
import {ANIMAL_KINDS, ANIMAL_MODELS, animalVariant} from "../animals.js";
import {burst} from "./infection.js";
import {SAMPLE_KINDS, SAMPLE_CHANCE, sampleKey} from "./gear.js";

const base = NIGHT_ENEMIES.zombie;
/** What every plague zombie says and drops, as the plain zombie does. */
const UNDEAD = {hostile: true, dark: true, carrier: true, blood: [0.45, 0.5, 0.38], snd: base.def.snd};

/**
 * Pure function. Scales a model: each part's size, pivot and offset by [x, y, z].
 *
 * @param {object[]} parts @param {number[]} k - [x, y, z] factors
 * @returns {object[]}
 * @example scaled([{size: [1, 2, 1], pivot: [0, 1, 0], offset: [0, 0, 0]}], [2, 1, 2])[0].size // [2, 2, 2]
 */
export const scaled = (parts, k) => parts.map(p => ({...p, size: p.size.map((v, i) => v * k[i]), pivot: p.pivot.map((v, i) => v * k[i]), offset: p.offset.map((v, i) => v * k[i])}));

/**
 * Pure function. Recolours the parts whose colour is in a table; other parts stay.
 *
 * @param {object[]} parts @param {Record<string, string>} swap - old hex to new hex
 * @returns {object[]}
 * @example recoloured([{hex: "#7d8f6a"}, {hex: "#111111"}], {"#7d8f6a": "#8a9a55"}).map(p => p.hex) // ["#8a9a55", "#111111"]
 */
export const recoloured = (parts, swap) => parts.map(p => swap[p.hex] ? {...p, hex: swap[p.hex]} : p);

/** The plain zombie's parts for a look (the shirt is the one colour the plague kinds keep their own of). */
const zombieParts = (look = {shirt: "#6a7a4a", hat: false, cone: false}) => base.model(look);

/** The look every plague zombie variant shares: a shirt colour key, as the plain zombie's. */
const variant = key => base.variant(key);

/* ---------- runner ---------- */
const RUNNER = {...ZOMBIE, sight: 20, speed: 3.1, stroll: 0.8, reach: 1.2, wind: 0.35, damage: 1, knock: 2, every: 0.8, burn: 3, groan: 12, chaseGroan: 3, tag: "runner"};
const runner = {
  def: {...UNDEAD, name: "Runner", note: "Lean, fast zombie. Weak, but it comes in a rush.", size: [0.55, 1.75], health: 5, speed: RUNNER.speed, cap: 4,
    drops: [["bone", 1, 1, 1], ["fiber", 1, 2, 0.5], ["copper_lump", 1, 1, 0.15]]},
  variant,
  model: look => [...recoloured(scaled(zombieParts(look), [0.88, 1, 0.88]), {[SKIN]: "#8c7a5e", [SKIN_DARK]: "#6a5a44"}), blk("band", "head", [0.46, 0.07, 0.46], [0, 0.1, 0], "#a8322a")],
  ai: a => shamble(a, RUNNER),
  anim(m, ctx) {
    const {set, swing} = ctx, wind = m.state === "wind";
    set("armL", wind ? 2.6 : 1.1 - swing * 1.1, 0, 0.08); set("armR", wind ? 2.6 : 1.1 + swing * 1.1, 0, -0.08); // both arms thrown forward, pumping
    set("legL", swing * 1.1); set("legR", -swing * 1.1);
    set("body", -0.42); set("head", 0.3, Math.sin(m.age * 6 + m.id) * 0.1, 0.1); // leaning into the run
    ctx.g.rotation.z = Math.sin(m.phase) * 0.05;
  },
};

/* ---------- brute ---------- */
const BRUTE = {...ZOMBIE, sight: 14, speed: 0.95, stroll: 0.4, reach: 1.6, wind: 1.0, hitReach: 2.3, damage: 5, knock: 9, every: 2.2, burn: 1.4, smoke: 6, groan: 8, chaseGroan: 5, tag: "brute"};
const BRUTE_SCALE = [1.35, 1.35, 1.35];
const brute = {
  def: {...UNDEAD, name: "Brute", note: "Huge, slow zombie. One blow throws you far.", size: [0.85, 2.45], health: 26, speed: BRUTE.speed, cap: 2, weight: 0.3,
    drops: [["bone", 2, 3, 1], ["fiber", 1, 3, 0.7], ["iron_lump", 1, 2, 0.4], ["copper_lump", 1, 2, 0.4]]},
  variant,
  model: look => [...recoloured(scaled(zombieParts(look), BRUTE_SCALE), {[SKIN]: "#6b7a56", [SKIN_DARK]: "#4d5a3e"}),
    blk("padL", "body", [0.34, 0.16, 0.36], [-0.44, 0.38, 0], "#4a4640"), blk("padR", "body", [0.34, 0.16, 0.36], [0.44, 0.38, 0], "#4a4640"),
    blk("chain", "body", [0.7, 0.08, 0.42], [0, 0.12, 0], "#6a6e72")],
  ai: a => shamble(a, BRUTE),
  anim(m, ctx) {
    base.anim(m, ctx);
    ctx.g.rotation.z += Math.sin(m.phase * 0.5) * 0.04; // a heavy lurch from side to side
  },
};

/* ---------- spitter ---------- */
const SPITTER = {sight: 20, near: 4.5, far: 9.5, speed: 1.2, wind: 0.9, every: 2.2, shot: 11, gravity: 7, damage: 2, burn: 2.5, smoke: 10, groan: 9, stroll: 0.5};
const spitter = {
  def: {...UNDEAD, name: "Spitter", note: "Zombie that keeps away and spits acid. Sidestep it.", size: [0.6, 1.75], health: 7, speed: SPITTER.speed, cap: 3,
    drops: [["bone", 1, 2, 1], ["spore", 1, 2, 0.5], ["jelly", 1, 1, 0.3]]},
  variant,
  model: look => [...recoloured(zombieParts(look), {[SKIN]: "#8a9a55", [SKIN_DARK]: "#667538"}),
    blk("sac", "head", [0.32, 0.24, 0.2], [0, -0.3, -0.1], "#b6d03a"), blk("blister", "sac", [0.12, 0.1, 0.06], [0.06, 0.02, -0.11], "#e0f070", {glow: true})],
  ai(a) {
    const {m, toP} = a, T = SPITTER;
    if (sunburn(a, T)) return true;
    if (m.state === "wind") {
      steer(a, toP, 0); a.face(toP);
      if (m.timer <= 0) { say(a, "foe_cast"); shootAtPlayer(a, {from: eye(a, 0.85), speed: T.shot, damage: T.damage, look: "acid", gravity: T.gravity}); go(m, "chase", T.every); }
    } else if (inRange(a, T.sight) || (m.provoked > 0 && !a.ctx.player.dead)) {
      if (m.state !== "chase") go(m, "chase", 0);
      const away = a.dist < T.near, hold = a.dist >= T.near && a.dist <= T.far;
      steer(a, away ? toP + Math.PI : toP, hold ? 0 : T.speed, {face: false}); a.face(toP);
      if (a.dist <= T.far && m.timer <= 0 && sees(a, eye(a, 0.85))) { go(m, "wind", T.wind); warn(m, T.wind); }
      a.idleSound(5);
    } else {
      if (m.state === "chase") go(m, "idle", 1);
      wander(a, 10, T.stroll, [2, 4]);
      a.idleSound(T.groan);
    }
    return drive(a);
  },
  anim(m, ctx) {
    base.anim(m, ctx);
    if (m.state === "wind") { ctx.set("armL", 0.2, 0, 0.1); ctx.set("armR", 0.2, 0, -0.1); ctx.set("head", -0.55); ctx.set("body", 0.1); } // head thrown back to spit
  },
};

/* ---------- bloater ---------- */
const BLOATER = {...ZOMBIE, sight: 16, speed: 0.85, stroll: 0.4, reach: 1.6, wind: 0.9, burn: 2, tag: "bloater", pop: true};
const bloater = {
  def: {...UNDEAD, name: "Bloater", note: "Swollen zombie. Bursts in a sick green cloud. Kill it far off.", size: [0.85, 1.8], health: 12, speed: BLOATER.speed, cap: 2,
    drops: [["spore", 1, 3, 0.7], ["jelly", 1, 2, 0.6], ["bone", 1, 1, 0.5]]},
  variant,
  model: look => [...recoloured(scaled(zombieParts(look), [1.15, 1, 1.15]), {[SKIN]: "#9aaa5a", [SKIN_DARK]: "#76853f"}),
    blk("belly", "body", [0.84, 0.72, 0.66], [0, -0.06, -0.1], "#a9b865"), blk("boil1", "belly", [0.16, 0.16, 0.08], [0.22, 0.12, -0.35], "#d8e070", {glow: true}),
    blk("boil2", "belly", [0.12, 0.12, 0.08], [-0.2, -0.1, -0.35], "#d8e070", {glow: true})],
  ai: a => shamble(a, BLOATER),
  anim(m, ctx) {
    base.anim(m, ctx);
    const swell = m.state === "wind" ? 1 + Math.sin(m.age * 30) * 0.08 + (1 - m.timer / BLOATER.wind) * 0.35 : 1 + Math.sin(m.age * 2) * 0.03; // swells as it is about to burst
    if (ctx.P.belly) ctx.P.belly.scale.set(swell, swell, swell);
  },
  death: (mobs, m) => burst(mobs, m),
};

/* ---------- armored ---------- */
/** Health the plates and helm soak up before they break, and the share of each blow they take while they hold. */
const PLATE_HEALTH = 10, PLATE_SHARE = 0.6;
const ARMORED = {...ZOMBIE, speed: 1.0, damage: 3, knock: 4, burn: 2.5, tag: "armored"};
const armored = {
  def: {...UNDEAD, name: "Armored Zombie", note: "Zombie in plates. Keeps the sun off. Hit it until they break.", size: [0.65, 1.85], health: 12, speed: ARMORED.speed, cap: 2,
    drops: [["bone", 1, 2, 1], ["iron_lump", 1, 2, 0.6], ["iron_ingot", 1, 1, 0.12]]},
  variant,
  model: look => [...zombieParts(look),
    blk("helm", "head", [0.52, 0.3, 0.52], [0, 0.2, 0], "#6e747a"), blk("visor", "helm", [0.46, 0.06, 0.04], [0, -0.06, -0.27], "#25292d"),
    blk("plate", "body", [0.62, 0.5, 0.38], [0, 0.06, 0], "#7e848a", {solid: "the anim shows and hides it (P.plate.visible)"}), blk("plateRim", "plate", [0.66, 0.05, 0.4], [0, 0.26, 0], "#5e646a")],
  ai(a) { a.m.armorHp ??= PLATE_HEALTH; return shamble(a, ARMORED); },
  /** Plates and helm take PLATE_SHARE of every blow until they have taken PLATE_HEALTH, then they break. */
  hurt(m, amount) {
    m.armorHp ??= PLATE_HEALTH;
    if (m.armorHp <= 0) return amount;
    const soaked = Math.min(m.armorHp, amount * PLATE_SHARE);
    m.armorHp -= soaked;
    return amount - soaked;
  },
  anim(m, ctx) {
    base.anim(m, ctx);
    const on = m.armorHp === undefined || m.armorHp > 0;
    if (ctx.P.helm) ctx.P.helm.visible = on;
    if (ctx.P.plate) ctx.P.plate.visible = on;
  },
};

/* ---------- rotted animals ---------- */
/**
 * What each rotted kind is made from: the living kind, the eyes' place on its head ([x, y, z], blocks, mirrored), and how it fights (speed, damage, knock, sight).
 * The living kind's own model and look are reused; the plague tint (infection.js `plagueTint`) turns it grey green and the eyes glow.
 */
const ROTTED = {
  rot_pig: {from: "pig", eye: [0.1, 0.06, -0.19], speed: 1.9, damage: 2, knock: 3, sight: 14},
  rot_cow: {from: "cow", eye: [0.13, 0.06, -0.21], speed: 1.5, damage: 3, knock: 5, sight: 14},
  rot_sheep: {from: "sheep", eye: [0.08, 0.06, -0.27], speed: 1.8, damage: 2, knock: 3, sight: 14},
  rot_wolf: {from: "wolf", eye: [0.1, 0.05, -0.16], speed: 3.3, damage: 3, knock: 4, sight: 20},
  rot_goat: {from: "goat", eye: [0.06, 0.08, -0.26], speed: 2.2, damage: 2, knock: 3, sight: 14},
  rot_ox: {from: "ox", eye: [0.11, 0.06, -0.24], speed: 1.5, damage: 3, knock: 6, sight: 14},
  rot_boar: {from: "boar", eye: [0.09, 0.05, -0.2], speed: 2.6, damage: 3, knock: 4, sight: 16},
  rot_fox: {from: "fox", eye: [0.06, 0.03, -0.12], speed: 3.1, damage: 2, knock: 2, sight: 18},
};
/** Rotted animals take their strike from the zombie's pace, a little quicker. */
const ROT_FIGHT = {wind: 0.55, every: 1.1, hitReach: 1.9, reach: 1.4, stroll: 0.6};

/** Pure function. The model parts of a living kind for a look: a bestiary entry brings them baked, an old animal builds them from its look. */
const livingParts = (from, v) => BESTIARY[from] ? BESTIARY[from].model(v) : ANIMAL_MODELS[from](v);

/** Pure function. The definition of a rotted kind from its living kind's (size and health kept, health a fifth higher). */
const rottedDef = (from, o) => {
  const d = BESTIARY[from]?.def ?? ANIMAL_KINDS[from];
  return {...UNDEAD, name: `Rotted ${d.name}`, note: `A ${d.name.toLowerCase()} the plague turned. Grey, red-eyed, hungry.`, size: d.size, health: Math.ceil(d.health * 1.2), speed: o.speed, cap: 3, rotted: true, skinAs: from, weight: d.weight,
    drops: [["bone", 1, 2, 1], ["fiber", 1, 2, 0.5], ["hide", 1, 1, 0.3]]};
};

/** Pure function. The entry of one rotted kind. */
function rottedEntry(kind, o) {
  const T = {...ZOMBIE, ...ROT_FIGHT, speed: o.speed, damage: o.damage, knock: o.knock, sight: o.sight, tag: kind};
  return {
    def: rottedDef(o.from, o),
    /** The living kind's look (a hue key, or a sheep's wool look) kept under `hue`, so a creature a puppet shows online keeps it. */
    variant: hue => { const v = BESTIARY[o.from] ? BESTIARY[o.from].variant(hue) : animalVariant(o.from, {look: hue}); return {...v, hue: v.hue ?? v.look}; },
    model: v => [...livingParts(o.from, v),
      blk("rotEyeL", "head", [0.06, 0.06, 0.03], [-o.eye[0], o.eye[1], o.eye[2]], "#d8f04a", {glow: true}), blk("rotEyeR", "head", [0.06, 0.06, 0.03], o.eye, "#d8f04a", {glow: true})],
    ai: a => shamble(a, T),
    anim(m, {set, swing, g}) {
      for (const [leg, s] of [["legFL", 1], ["legBR", 1], ["legFR", -1], ["legBL", -1]]) set(leg, s * swing * 1.2);
      set("head", 0.3 + Math.sin(m.age * 1.3 + m.id) * 0.15, Math.sin(m.age * 0.7 + m.id) * 0.3, m.state === "wind" ? 0 : 0.15); // head low and swaying
      g.rotation.z = Math.sin(m.phase) * 0.05;
    },
  };
}

export const PLAGUE_ENEMIES = {runner, brute, spitter, bloater, armored, ...Object.fromEntries(Object.entries(ROTTED).map(([kind, o]) => [kind, rottedEntry(kind, o)]))};

/** Each of the six zombie kinds sometimes leaves a sample of its rot, which the clinic's research asks for (clinic.js). The plain zombie's definition is changed in place. */
for (const kind of SAMPLE_KINDS) (PLAGUE_ENEMIES[kind] ?? NIGHT_ENEMIES[kind]).def.drops.push([sampleKey(kind), 1, 1, SAMPLE_CHANCE]);
