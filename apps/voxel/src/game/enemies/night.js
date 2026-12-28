/**
 * Creatures of the night: the zombie (a slow, weak walker of the night surface and dark caves that burns in direct daylight) and the nightkite
 * (a big night bird of the high open country that dives at you from the front, see kit.js `pester`). Spawn tables: biomes.js `night` rows and
 * enemies/index.js CAVE_POOLS; the darkness rule is `spawnDark` (mobs.js `randomSpawn` asks it for every hostile kind: hostiles appear only in the dark).
 */
import {part, blk, limb, touching, inRange, hurtPlayer, puff, say, go, warn, steer, drive, wander, pester} from "./kit.js";
import {isWaterId} from "../animals.js";

/* ---------- daylight rules ---------- */

/** Daylight (skyState `day`, 0 night .. 1 noon) from which the sun burns; full sky light (15) means open sky straight above. */
export const BURN_DAY = 0.35, OPEN_SKY = 15;
/** Brightest a spot may be for a hostile creature to appear there: max(block light, sky light x daylight), 0..15. A torch (14) lights about 10 blocks around it above this. */
export const DARK_SPAWN = 4;

/**
 * Pure function. Whether the sun burns an undead creature now: daytime, open sky straight above its head, not in water, no hat or helmet.
 * Shade (a roof, a tree, a cave: sky light under 15), water and headwear all protect.
 *
 * @param {{day: number, sky: number, wet: boolean, hat: boolean}} o - daylight 0..1, sky light at the head 0..15
 * @returns {boolean}
 * @example burnsInDaylight({day: 1, sky: 15, wet: false, hat: false}) // true (noon, open sky)
 * @example burnsInDaylight({day: 1, sky: 13, wet: false, hat: false}) // false (in shade)
 * @example burnsInDaylight({day: 1, sky: 15, wet: false, hat: true}) // false (wears a pail)
 * @example burnsInDaylight({day: 0, sky: 15, wet: false, hat: false}) // false (night)
 */
export const burnsInDaylight = ({day, sky, wet, hat}) => day >= BURN_DAY && sky >= OPEN_SKY && !wet && !hat;

/**
 * Pure function. Whether a spot is dark enough for a dark-loving creature to appear: block light and daylight both low.
 *
 * @param {{sky: number, block: number}} light - world light of the cell (0..15 each)
 * @param {number} day - daylight 0..1
 * @returns {boolean}
 * @example spawnDark({sky: 15, block: 0}, 0) // true (open field at midnight)
 * @example spawnDark({sky: 15, block: 0}, 1) // false (open field at noon)
 * @example spawnDark({sky: 15, block: 12}, 0) // false (next to a torch)
 * @example spawnDark({sky: 0, block: 2}, 1) // true (a dark cave at noon)
 */
export const spawnDark = (light, day) => Math.max(light.block, light.sky * day) <= DARK_SPAWN;

/* ---------- zombie: a slow, weak walker. It groans, shambles toward you, raises its arms (the tell) and swings; the sun burns it ---------- */
export const ZOMBIE = {sight: 16, speed: 1.15, stroll: 0.5, reach: 1.3, wind: 0.7, hitReach: 1.8, damage: 2, knock: 3, every: 1.4, groan: 9, chaseGroan: 4,
  burn: 2.5, smoke: 10, hatShare: 0.2, pailDrop: 0.5};
/** Grey-green skin, its shade, and the shirt colours a zombie may wear (picked per zombie). */
export const SKIN = "#7d8f6a", SKIN_DARK = "#5f6e50", SHIRTS = ["#5a6f8a", "#8a5a3a", "#6a7a4a", "#8a8478", "#7a4a5a"];
const FLAME = [1, 0.55, 0.15], SMOKE = [0.3, 0.3, 0.3];

/**
 * Pure function. A zombie's look from its key: "<shirt index>" or "<shirt index>p" when it wears a pail on its head, or "g<#rrggbb>" for a gnome that fell to
 * the plague (plague/infection.js): the tunic it wore and its drooping gnome hat (`cone`); a trailing "!" is a hood over it (`hat`: the sun does not burn it, as with a pail).
 * @example zombieLook("2p") // {hue: "2p", shirt: "#6a7a4a", hat: true, cone: false}
 * @example zombieLook("g#a03030") // {hue: "g#a03030", shirt: "#a03030", hat: false, cone: true}
 * @example zombieLook("g#a03030!") // {hue: "g#a03030!", shirt: "#a03030", hat: true, cone: true}
 */
export const zombieLook = key => key.startsWith("g")
  ? {hue: key, shirt: key.slice(1, 8), hat: key.endsWith("!"), cone: true}
  : {hue: key, shirt: SHIRTS[parseInt(key, 10) % SHIRTS.length], hat: key.endsWith("p"), cone: false};

/** Near-pure function (uses Math.random). A random zombie look key. @example /^\dp?$/.test(randomZombieKey()) // true */
const randomZombieKey = () => `${Math.floor(Math.random() * SHIRTS.length)}${Math.random() < ZOMBIE.hatShare ? "p" : ""}`;

const zombie = {
  def: {name: "Zombie", size: [0.6, 1.8], health: 9, speed: ZOMBIE.speed, hostile: true, dark: true, carrier: true, cap: 10, blood: [0.45, 0.5, 0.38],
    drops: [["bone", 1, 2, 1], ["fiber", 1, 2, 0.5], ["copper_lump", 1, 1, 0.2], ["iron_lump", 1, 1, 0.06]],
    snd: {idle: "cr_undead_call", hurt: "cr_undead_hurt", die: "cr_undead_die"}},
  variant: key => zombieLook(key ?? randomZombieKey()),
  model: ({shirt, hat, cone}) => [
    limb("legL", "root", [0.24, 0.72, 0.26], [-0.13, 0.74, 0], "#4a4438"), blk("bootL", "legL", [0.26, 0.14, 0.32], [0, -0.65, -0.03], "#2e2a24"),
    limb("legR", "root", [0.24, 0.72, 0.26], [0.13, 0.74, 0], "#4a4438"), blk("bootR", "legR", [0.26, 0.14, 0.32], [0, -0.65, -0.03], "#2e2a24"),
    blk("knee", "legR", [0.18, 0.12, 0.03], [0, -0.38, -0.14], SKIN),
    blk("body", "root", [0.56, 0.66, 0.32], [0, 1.07, 0], shirt), blk("tear", "body", [0.18, 0.16, 0.03], [0.1, -0.1, -0.17], SKIN),
    blk("rope", "body", [0.58, 0.06, 0.34], [0, -0.27, 0], "#8a7a52"),
    limb("armL", "body", [0.18, 0.6, 0.2], [-0.37, 0.28, 0], shirt), blk("handL", "armL", [0.16, 0.14, 0.18], [0, -0.66, 0], SKIN),
    limb("armR", "body", [0.18, 0.6, 0.2], [0.37, 0.28, 0], shirt), blk("handR", "armR", [0.16, 0.14, 0.18], [0, -0.66, 0], SKIN),
    blk("head", "body", [0.44, 0.42, 0.42], [0, 0.54, 0], SKIN), blk("brow", "head", [0.46, 0.08, 0.08], [0, 0.07, -0.2], SKIN_DARK),
    blk("eyeL", "head", [0.11, 0.08, 0.03], [-0.1, 0, -0.215], "#1e2418"), blk("eyeR", "head", [0.11, 0.08, 0.03], [0.1, 0, -0.215], "#1e2418"),
    blk("glintL", "eyeL", [0.04, 0.04, 0.02], [0.02, 0, -0.01], "#d8cf6a", {glow: true}), blk("glintR", "eyeR", [0.04, 0.04, 0.02], [-0.02, 0, -0.01], "#d8cf6a", {glow: true}),
    blk("jaw", "head", [0.26, 0.08, 0.03], [0, -0.13, -0.215], "#2a2620"), blk("tooth", "jaw", [0.05, 0.04, 0.02], [0.05, 0.03, -0.01], "#d8d0b0"),
    blk("hair", "head", [0.46, 0.06, 0.44], [0, 0.22, 0.02], "#3a362c"), blk("tuft", "head", [0.1, 0.08, 0.1], [-0.12, 0.27, 0.06], "#3a362c"),
    ...(cone && hat ? [blk("hood", "head", [0.5, 0.32, 0.5], [0, 0.2, 0.01], "#4a4238"), blk("hoodTip", "hood", [0.18, 0.18, 0.2], [0.05, 0.2, 0.08], "#4a4238")] : []), // a hooded citizen of a fallen village
    ...(cone && !hat ? [blk("cone", "head", [0.42, 0.3, 0.42], [0, 0.34, 0.02], "#9a3a32"), blk("tip", "cone", [0.18, 0.2, 0.18], [0.06, 0.22, 0.04], "#9a3a32")] : []), // a gnome's hat, drooping
    ...(hat && !cone ? [
      blk("pail", "head", [0.48, 0.26, 0.48], [0, 0.32, 0], "#8a8e92"), blk("rim", "pail", [0.52, 0.04, 0.52], [0, -0.12, 0], "#6a6e72"),
      blk("dent", "pail", [0.14, 0.1, 0.02], [0.1, 0.04, -0.245], "#767a7e"), blk("handle", "pail", [0.04, 0.04, 0.56], [0.25, -0.02, 0], "#5a5e62"),
    ] : []),
  ],
  ai: a => shamble(a),
  anim(m, {set, swing, g}) {
    const up = m.state === "wind" ? 2.6 : 0;
    set("armL", (up || 1.35) + Math.sin(m.age * 1.7) * 0.08, 0, 0.1); // one arm reaches out, the other hangs and swings
    set("armR", up || 0.25 - swing * 0.6, 0, -0.08);
    set("legL", swing * 0.7); set("legR", -swing * 0.7);
    set("body", -0.18); // hunched
    set("head", 0.12, Math.sin(m.age * 0.8 + m.id) * 0.15, 0.2); // head lolls to one side
    g.rotation.z = Math.sin(m.phase) * 0.06;
  },
  /** A zombie with a pail on its head may leave the pail behind. */
  death: (mobs, m) => { if (m.variant.hat && Math.random() < ZOMBIE.pailDrop) { const b = m.body; mobs.hooks.drop("pail", 1, b.x, b.y + 1.6, b.z); } },
};

/**
 * Command. The sun on an undead creature: sets `m.burning`, and while it burns takes health, smokes and hisses. A hat, plates (`m.armorHp`), shade and water protect.
 * @param {object} a - the AI step of mobs.js `think` @param {{burn: number, smoke: number}} T - health per second, smoke puffs per second
 * @returns {boolean} true when the sun killed it (it is removed)
 */
export function sunburn(a, T) {
  const {m, dt} = a, b = m.body, world = a.mobs.world;
  const fx = Math.floor(b.x), fz = Math.floor(b.z), headY = Math.floor(b.y + b.h - 0.2);
  const wet = isWaterId(world.getBlock(fx, Math.floor(b.y + 0.2), fz)) || isWaterId(world.getBlock(fx, headY, fz));
  m.burning = burnsInDaylight({day: a.ctx.day, sky: world.getLight(fx, headY, fz).sky, wet, hat: m.variant.hat || m.armorHp > 0 || !!m.buddy}); // a tamed zombie (a Buddy) is not burned: it only runs this AI while it fights, so the sun would burn it in fights alone
  if (!m.burning) return false;
  m.health -= T.burn * dt;
  if (Math.random() < dt * T.smoke) a.mobs.hooks.particles.add([b.x + (Math.random() - 0.5) * 0.4, b.y + Math.random() * b.h, b.z + (Math.random() - 0.5) * 0.4], [0, 1.4, 0], Math.random() < 0.6 ? FLAME : SMOKE, 0.09, 0.7, -0.5);
  if (Math.random() < dt) say(a, "foe_hiss", 0.4);
  if (m.health <= 0) { a.mobs.kill(m); return true; }
  return false;
}

/**
 * Command. One step of a walking undead: burns in the sun (unless it wears a hat, or plates: `m.armorHp`), shambles after the player, raises its arms (the tell) and
 * strikes. The zombie and every plague kind of plague/zombies.js share it; each passes its own numbers.
 *
 * @param {object} a - the AI step of mobs.js `think`
 * @param {object} T - tuning, ZOMBIE's fields plus optional `pop` (true: at the end of the tell it bursts instead of striking: the Bloater) and `tag` (the death card name)
 * @returns {true}
 */
export function shamble(a, T = ZOMBIE) {
  const {m, toP} = a;
  if (sunburn(a, T)) return true;
  if (m.state === "wind") {
    steer(a, toP, 0); a.face(toP);
    if (m.timer <= 0) {
      if (T.pop) { a.mobs.kill(m); return true; }
      if (touching(a, T.hitReach)) { hurtPlayer(a, T.damage, T.knock, T.tag ?? "zombie"); say(a, "cr_undead_attack"); }
      go(m, "chase", T.every);
    }
  } else if (inRange(a, T.sight) || (m.provoked > 0 && !a.ctx.player.dead)) {
    if (m.state !== "chase") go(m, "chase", 0);
    steer(a, toP, T.speed);
    if (touching(a, T.reach) && m.timer <= 0) { go(m, "wind", T.wind); warn(m, T.wind); }
    a.idleSound(T.chaseGroan);
  } else {
    if (m.state === "chase") go(m, "idle", 1);
    wander(a, 10, T.stroll, [2, 4]);
    a.idleSound(T.groan);
  }
  return drive(a);
}

/* ---------- nightkite: a big night bird of the high open country (mesa, peaks). It hovers in front of you and up, raises its wings and screeches (the tell) and dives; it soon flies off ---------- */
const KITE = {sight: 26, ring: 6, height: 3.5, speed: 3.5, wind: 1.1, strikeSpeed: 8, strike: 1.4, reach: 1.3, damage: 3, knock: 4, rest: 3,
  giveUp: 14, ignore: 30, leash: 40, cone: 0.8, spread: 0.3, tag: "nightkite", warnSound: "mob_nightkite_screech", hitSound: "mob_nightkite_dive", away: true,
  dawn: 4, dayRise: 3};
const nightkite = {
  def: {name: "Nightkite", size: [0.9, 0.5], health: 8, speed: KITE.speed, fly: true, hostile: true, cap: 3, blood: [0.3, 0.3, 0.5],
    drops: [["feather", 1, 2, 1], ["hide", 1, 1, 0.4]], snd: {idle: "mob_nightkite_screech", hurt: "mob_nightkite_screech", die: "mob_nightkite_screech"}},
  model: () => [
    blk("body", "root", [0.42, 0.36, 0.84], [0, 0.28, 0], "#2a3a6a"),
    blk("head", "body", [0.34, 0.3, 0.36], [0, 0.06, -0.54], "#3a4a7a"), blk("beak", "head", [0.12, 0.08, 0.28], [0, -0.04, -0.3], "#f0c04a"),
    blk("eyeL", "head", [0.07, 0.07, 0.03], [-0.1, 0.06, -0.19], "#ff5a5a", {glow: true}), blk("eyeR", "head", [0.07, 0.07, 0.03], [0.1, 0.06, -0.19], "#ff5a5a", {glow: true}),
    part("wingL", "body", [1.26, 0.05, 0.56], [-0.2, 0.11, 0], [-0.63, 0, 0.03], "#222c52"), part("wingR", "body", [1.26, 0.05, 0.56], [0.2, 0.11, 0], [0.63, 0, 0.03], "#222c52"),
    part("tail", "body", [0.16, 0.05, 0.84], [0, 0, 0.42], [0, 0, 0.42], "#e0587a"), blk("tailFin", "tail", [0.42, 0.05, 0.22], [0, 0, 0.86], "#e0587a"),
    blk("edgeL", "wingL", [1.2, 0.06, 0.08], [-0.63, 0, -0.26], "#bcd0ff", {glow: true}), blk("edgeR", "wingR", [1.2, 0.06, 0.08], [0.63, 0, -0.26], "#bcd0ff", {glow: true}), // pale glowing leading edges: it shows on the night sky
  ],
  ai(a) {
    const {m, dt} = a, b = m.body;
    if (a.ctx.day >= BURN_DAY) { // daybreak: it climbs away and is gone
      m.dawn = (m.dawn ?? 0) + dt; m.dir += dt; steer(a, m.dir, KITE.speed, {fly: true}); b.vy = KITE.dayRise;
      if (m.dawn > KITE.dawn) { puff(a, [1, 0.6, 0.4], 12, 2, 0.1, 0.6, 0); a.mobs.remove(m); return true; }
      return drive(a, {gravity: 0, jump: 0});
    }
    a.idleSound(10);
    return pester(a, KITE);
  },
  anim(m, {set, g}) {
    const strike = m.state === "strike";
    const wind = m.state === "wind", flap = wind ? -0.9 : Math.sin(m.age * (strike ? 4 : 10)) * (strike ? 0.1 : 0.6); // the tell: wings held high
    set("wingL", 0, 0, flap); set("wingR", 0, 0, -flap);
    g.rotation.x = strike ? -0.7 : m.state === "wind" ? 0.25 : 0.1;
  },
};

export const NIGHT_ENEMIES = {zombie, nightkite};
