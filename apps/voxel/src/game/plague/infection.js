/**
 * The plague at run time. A zombie that touches a gnome, pig, cow, sheep or wolf may, rarely, infect it (rules.js holds every number and the reasons it cannot
 * run away). A sick creature coughs, shivers, goes pale green and slows; when its timer ends it turns into the undead form of its kind (a zombie in the gnome's own
 * tunic, a Rotted Pig, Cow, Sheep or Wolf). An Antidote on a sick creature, or on one that has already turned, starts the cure: it floats up in a golden glow
 * and comes down well and immune, a gnome with a coin to thank you.
 *
 * State (mobs.js keeps one shape for every creature): `m.plague` ({left, total, gen, cough, warned}) while sick; `m.gen` generation of an undead creature;
 * `m.was` what an undead creature used to be (so a cure can restore it); `m.curing` ({left, y0}) during the cure; `m.immuneUntil` (mobs.time). Nothing is saved.
 * Online: a puppet shows a sick creature by the `sick` bit of net/online.js `mobBits` (the owner runs the sickness).
 *
 * Hooks in mobs.js: `plagueFrame` (update), `plagueTint` (animate), `plagueUse` (interact), `plagueKind` (randomSpawn).
 */
import {clinicUse} from "./clinic.js";
import {PLAYER, PLAGUE, TURNS, infectChance, sickSeconds, canCatch, zombieKind} from "./rules.js";

/** Key of the cure item (plague/items.js). */
export const CURE_ITEM = "antidote";
/** Key of the Plague Serum (plague/gear.js). */
export const SERUM_ITEM = "plague_serum";

/** Colours (rgb 0..1) of a cough, a bursting Bloater, the golden cure glow and the thanks. */
const COUGH = [0.55, 0.72, 0.3], BURST = [0.6, 0.78, 0.25], GLOW = [1, 0.85, 0.35], THANKS = [1, 0.5, 0.65];
/** Tint (multiplies the creature's colours) of a sick creature at the end of its sickness, and of an undead animal. */
const SICK_TINT = [0.6, 1.0, 0.45], ROT_TINT = [0.62, 0.8, 0.52], CURE_TINT = [1.5, 1.4, 0.95];
/** Share of the sick tint when the sickness starts, and how much more it gains by the end. */
const SICK_MIN = 0.7, SICK_GAIN = 0.3;
/** Sick creatures lose this share of their speed per second (drag). */
const SICK_DRAG = 1.2;
/** Seconds between coughs when the sickness starts and when it is about to turn the creature. */
const COUGH_EVERY = [3.5, 0.9];
/** A sick creature within this many blocks of the player makes the player notice (one line, once). */
const NOTICE_RANGE = 9;
/** Shiver of a sick creature (radians, hertz) at the start and the extra at the end. */
const SHIVER = {size: 0.02, extra: 0.05, hz: 18, extraHz: 22};
/** The cure: how high (blocks) the creature floats and how many turns it makes; the coins and the thanks. */
const CURE_LIFT = 0.55, CURE_TURNS = 1, THANKS_COINS = [2, 3];
/** Burst of a Bloater: damage to a player inside the radius, knock (blocks per second). */
const BURST_DAMAGE = 3, BURST_KNOCK = 4;
/** Share of an infected victim's tint at the first frame of a puppet's sickness (the puppet does not know the timer). */
const PUPPET_PROGRESS = 0.5;

/** Near-pure function (uses Math.random). A wild zombie of the table of rules.js `ZOMBIE_MIX`, or the same kind when it is not a plain zombie. @example plagueKind("mudmaw") // "mudmaw" */
export const plagueKind = kind => kind === "zombie" ? zombieKind(Math.random()) : kind;

/** Pure function. How far along the sickness is, 0 at the start, 1 at the turn. @example sickProgress({left: 25, total: 100}) // 0.75 */
export const sickProgress = plague => plague.total ? Math.min(1, Math.max(0, 1 - plague.left / plague.total)) : PUPPET_PROGRESS;

/** Pure function. Whether a creature has a plague name to show: a gnome's own name, else the kind's lower case name. @example speak({def: {name: "Pig"}}) // "pig" */
const speak = m => m.gnomeName ?? m.def.name.toLowerCase();

/** Command. Gives the manager the sets the plague keeps (called by the Mobs constructor). */
export function plagueState(mobs) { mobs.plagued = new Set(); mobs.curing = new Set(); mobs.plagueT = 0; mobs.cures = 0; }

/**
 * Command. Infects a creature: it starts its sickness. The generation is the carrier's plus one.
 *
 * @param {object} mobs @param {object} m - a living creature (rules.js `canCatch`) @param {number} generation - 1 for a victim of a wild zombie
 */
export function infect(mobs, m, generation) {
  const total = sickSeconds(Math.random());
  m.plague = {left: total, total, gen: generation, cough: Math.random() * COUGH_EVERY[0], warned: false};
  mobs.plagued.add(m);
}

/** Command. The player in contact with a carrier may fall sick: chance p (the creature's) times PLAYER.factor, less what the hazmat set takes off. @param {object} mobs @param {{x:number,y:number,z:number}} b - the carrier's body @param {number} p */
function catchFromContact(mobs, b, p) {
  const pl = mobs.ctx?.player;
  if (!pl || pl.dead || Math.hypot(pl.x - b.x, pl.z - b.z) >= PLAGUE.contact || Math.abs(pl.y - b.y) >= PLAGUE.contactY) return;
  const guard = mobs.hooks.plagueGuard?.() ?? 0; // the two player hooks belong to the game (game.js); the many headless test harnesses of Mobs have no player to protect or sicken
  if (Math.random() < p * PLAYER.factor * (1 - guard)) mobs.hooks.sicken?.();
}

/** Command. Exposure: each undead creature of a generation that can still infect may infect a living one in contact with it, with the chance of rules.js `infectChance` for the seconds since the last scan. */
function exposure(mobs, seconds) {
  const carriers = mobs.list.filter(c => c.def.carrier && !c.removed && !c.puppet && !c.held && infectChance(c.gen) > 0);
  if (!carriers.length) return;
  const victims = mobs.list.filter(v => canCatch(v, mobs.time));
  for (const c of carriers) {
    const p = infectChance(c.gen) * seconds, b = c.body;
    catchFromContact(mobs, b, p);
    for (const v of victims) {
      if (v.plague) continue;
      if (Math.hypot(v.body.x - b.x, v.body.z - b.z) < PLAGUE.contact && Math.abs(v.body.y - b.y) < PLAGUE.contactY && Math.random() < p) infect(mobs, v, c.gen + 1);
    }
  }
}

/**
 * Command. A Bloater bursts (its `death`): a green cloud, damage to a player close by, and a small chance for each living creature in the cloud to be infected.
 * The chance falls with the Bloater's generation like any other infection.
 */
export function burst(mobs, m) {
  const b = m.body, p = mobs.ctx?.player;
  mobs.hooks.particles.burst([b.x, b.y + b.h * 0.5, b.z], BURST, 40, 3, 0.16, 1.1, -0.3);
  if (p && !p.dead && Math.hypot(p.x - b.x, p.z - b.z) < PLAGUE.burstRadius && Math.abs(p.y - b.y) < PLAGUE.burstRadius) mobs.hooks.hurtPlayer(BURST_DAMAGE, b.x, b.z, BURST_KNOCK, m.kind);
  const chance = PLAGUE.burstChance * PLAGUE.decay ** m.gen;
  if (m.gen >= PLAGUE.maxGeneration) return;
  for (const v of mobs.list) if (canCatch(v, mobs.time) && Math.hypot(v.body.x - b.x, v.body.z - b.z) < PLAGUE.burstRadius && Math.random() < chance) infect(mobs, v, m.gen + 1);
}

/** Command. A sick creature's turn: it is replaced by the undead form of its kind, in the same place, remembering what it was. */
function turn(mobs, m) {
  const b = m.body, was = {kind: m.kind, hue: m.variant.hue ?? m.variant.look, tunic: m.variant.tunic, name: m.gnomeName ?? m.name ?? null, appearance: m.appearance};
  const hue = m.kind === "gnome" ? `g${was.tunic}` : was.hue;
  const z = mobs.spawn(TURNS[m.kind], b.x, b.y, b.z, {variant: {hue}, home: m.home});
  z.gen = m.plague.gen; z.was = was; z.outbreak = m.outbreak; // a turned patient keeps the mark of its outbreak (plague/outbreak.js) z.yaw = m.yaw; z.provoked = 0;
  mobs.hooks.particles.burst([b.x, b.y + b.h * 0.6, b.z], BURST, 24, 2.2, 0.12, 0.9, -0.3);
  mobs.hooks.sound("cr_undead_call", b.x, b.y + 0.8, b.z);
  mobs.remove(m);
  if (mobs.ctx && Math.hypot(b.x - mobs.ctx.player.x, b.z - mobs.ctx.player.z) < PLAGUE.burstRadius * 4) mobs.hooks.say(`The ${m.kind === "gnome" ? "gnome" : speak(m)} has turned`);
}

/** Command. One frame of a sick creature: it slows, coughs, the player is told once, and at the end it turns. */
function sickFrame(mobs, m, dt, ctx) {
  const pl = m.plague, b = m.body, k = Math.max(0, 1 - SICK_DRAG * dt), u = sickProgress(pl);
  pl.left -= dt;
  b.vx *= k; b.vz *= k;
  pl.cough -= dt;
  if (pl.cough <= 0) {
    pl.cough = COUGH_EVERY[0] + (COUGH_EVERY[1] - COUGH_EVERY[0]) * u;
    mobs.hooks.particles.burst([b.x, b.y + b.h * 0.85, b.z], COUGH, 6, 0.9, 0.07, 0.7, -0.2);
  }
  if (!pl.warned && Math.hypot(b.x - ctx.player.x, b.z - ctx.player.z) < NOTICE_RANGE) {
    pl.warned = true;
    mobs.hooks.say(m.kind === "gnome" ? `${speak(m)} looks pale and shaky` : `The ${speak(m)} is coughing and unsteady`);
  }
  if (pl.left <= 0) { mobs.plagued.delete(m); turn(mobs, m); }
}

/** Command. Starts the cure: the creature is held, floats up in a golden glow and comes down well. */
function startCure(mobs, m) {
  const b = m.body;
  mobs.plagued.delete(m); m.plague = null;
  m.curing = {left: PLAGUE.cureSeconds, y0: b.y};
  m.held = true; b.vx = b.vz = b.vy = 0;
  mobs.curing.add(m);
  mobs.hooks.sound("mob_gnome_hello", b.x, b.y + 1, b.z);
  mobs.hooks.say(m.was ? `The ${speak(m)} is changing back` : `The ${speak(m)} is taking the cure`);
}

/** Command. One frame of the cure: lift, one turn, rising gold sparks; at the end the creature is well (or restored from its undead form). */
function cureFrame(mobs, m, dt) {
  const c = m.curing, b = m.body, g = m.model.group;
  c.left -= dt;
  const u = Math.min(1, 1 - c.left / PLAGUE.cureSeconds), lift = CURE_LIFT * Math.sin(Math.PI * u);
  g.position.set(b.x, c.y0 + lift, b.z);
  g.rotation.y = m.yaw + u * CURE_TURNS * Math.PI * 2;
  m.model.lit.color.setRGB(...CURE_TINT);
  const a = Math.random() * Math.PI * 2;
  mobs.hooks.particles.add([b.x + Math.cos(a) * 0.5, c.y0 + u * b.h, b.z + Math.sin(a) * 0.5], [0, 1.2, 0], GLOW, 0.08, 0.8, -0.2);
  if (c.left <= 0) finishCure(mobs, m);
}

/** Command. The cure is done: the creature is well and immune; an undead one is replaced by what it was. A gnome drops a coin or two. */
function finishCure(mobs, m) {
  const b = m.body;
  mobs.curing.delete(m);
  mobs.cures++;
  let well = m;
  if (m.was) {
    const w = m.was;
    well = mobs.spawn(w.kind, b.x, b.y, b.z, {variant: {hue: w.hue, look: w.hue, tunic: w.tunic}, tunic: w.tunic, home: m.home, appearance: w.appearance});
    if (w.name) well.gnomeName = w.name;
    well.yaw = m.yaw;
    mobs.remove(m);
  } else { m.held = false; m.curing = null; m.model.lit.color.setRGB(1, 1, 1); }
  well.immuneUntil = mobs.time + PLAGUE.immune;
  mobs.hooks.particles.burst([b.x, b.y + b.h * 0.8, b.z], THANKS, 14, 1.6, 0.1, 1, -1);
  if (well.kind === "gnome") mobs.hooks.drop("gnome_coin", THANKS_COINS[0] + Math.floor(Math.random() * (THANKS_COINS[1] - THANKS_COINS[0] + 1)), b.x, b.y + 0.6, b.z);
  mobs.hooks.say(`The ${speak(well)} is well`);
}

/**
 * Command. The plague for one update step: the exposure scan about once a second, every sick creature, every cure in progress.
 *
 * @param {object} mobs @param {number} dt @param {{player: {x: number, z: number}}} ctx
 */
export function plagueFrame(mobs, dt, ctx) {
  mobs.plagueT += dt;
  if (mobs.plagueT >= PLAGUE.scanPeriod) { exposure(mobs, mobs.plagueT); mobs.plagueT = 0; }
  for (const m of mobs.plagued) { if (m.removed) mobs.plagued.delete(m); else sickFrame(mobs, m, dt, ctx); }
  for (const m of mobs.curing) { if (m.removed) mobs.curing.delete(m); else cureFrame(mobs, m, dt); }
}

/**
 * Command. A Plague Cure used on oneself (nothing aimed at): ends the player's sickness and uses one up. @param {object} g - the game @param {{key: string}|null} held @returns {boolean} whether the click was used
 */
export function cureSelf(g, held) {
  if (held?.key !== CURE_ITEM || g.slowTimer <= 0) return false;
  g.mobs.hooks.consumeHeld();
  g.slowTimer = 0; if (g.player.speedBoost < 0) g.player.speedBoost = 0;
  g.say("You feel well again");
  return true;
}

/** Pure function. Whether the Antidote in hand would cure this creature: it is sick, or an undead form of a gnome or animal, and not already being cured. @example curable({plague: {}, def: {}}, "antidote") // true */
const curable = (m, heldKey) => heldKey === CURE_ITEM && !m.curing && Boolean(m.plague || (m.def.carrier && m.was));

/** Pure function. Whether a click with the Antidote on the puppet of another player's creature asks its owner for the cure (online). @example puppetCurable({puppet: true, plague: {puppet: true}, def: {}}, "antidote") // true */
export const puppetCurable = (m, heldKey) => m.puppet && curable(m, heldKey);

/** Command. The cure of a creature this player owns, asked for by another player (online): starts it when the creature is still curable. */
export function cureOwned(mobs, m) {
  if (curable(m, CURE_ITEM)) startCure(mobs, m);
}

/**
 * Command. The right click of the Antidote on a creature: starts the cure of a sick one, or of an undead one that used to be a gnome or an animal.
 *
 * @param {object} mobs @param {object} m @param {string|undefined} heldKey
 * @returns {boolean} whether the click was used
 */
export function plagueUse(mobs, m, heldKey) {
  if (clinicUse(mobs, m, heldKey)) return true; // a zombie sample handed to the doctor (plague/clinic.js)
  if (heldKey === SERUM_ITEM && !m.puppet && TURNS[m.kind] && !m.plague && !m.curing && m.immuneUntil <= mobs.time + PLAGUE.serumSeconds / 2) { // the serum: immune for ten days (a creature already protected longer is left alone)
    mobs.hooks.consumeHeld();
    m.immuneUntil = mobs.time + PLAGUE.serumSeconds;
    mobs.hooks.particles.burst([m.body.x, m.body.y + m.body.h * 0.7, m.body.z], GLOW, 12, 1.2, 0.08, 0.9, -0.5);
    mobs.hooks.say(`The ${speak(m)} is protected`);
    return true;
  }
  if (m.puppet || !curable(m, heldKey)) return false;
  mobs.hooks.consumeHeld();
  startCure(mobs, m);
  return true;
}

/** Command. Colours a sick creature pale green and shivers it, an undead animal grey green (called by mobs.js `animate` after the creature's own tint). */
export function plagueTint(m) {
  const color = m.model.lit.color;
  if (m.plague) {
    const u = sickProgress(m.plague);
    color.setRGB(color.r * lerp1(1, SICK_TINT[0], SICK_MIN + SICK_GAIN * u), color.g * lerp1(1, SICK_TINT[1], SICK_MIN + SICK_GAIN * u), color.b * lerp1(1, SICK_TINT[2], SICK_MIN + SICK_GAIN * u));
    m.model.group.rotation.z += Math.sin(m.age * (SHIVER.hz + SHIVER.extraHz * u)) * (SHIVER.size + SHIVER.extra * u);
  } else if (m.def.rotted) color.setRGB(color.r * ROT_TINT[0], color.g * ROT_TINT[1], color.b * ROT_TINT[2]);
}

/** Pure function. Linear blend. @example lerp1(1, 0.5, 0.5) // 0.75 */
const lerp1 = (a, b, t) => a + (b - a) * t;
