/**
 * Keeping birds, in the game (farm1): the commands that apply farm/needs.js to the creatures once a second under the "real" rules (numbers.js): the hunger bar, pecking
 * feed off the ground and grass, starving, laying (fertile only with a rooster near), sitting on fertile eggs, hatching, and a chick growing up. A hen or rooster has `m.needs`
 * {hunger, layProgress, ageDays, broodDays, sitting, lastDay}; all times are game days (the world clock), so a long sleep or a fast clock changes nothing in the rules.
 */
import {ITEM, items} from "../items.js";
import {blocks} from "../blocks.js";
import {CHICKEN, rulesKeyOf} from "./numbers.js";
import {stepBird, layStep, fedBy, fertileEgg, sexFromRoll, hungerWord, FULL} from "./needs.js";
import {clockSeason} from "../seasons.js";
import {setSize, hearts, BABY_SCALE} from "./look.js";
import {worldIdOf} from "../universe/profiles.js";

/** Query. Whether this game runs the real rules of keeping animals (numbers.js WORLD_RULES). @param {object} g - the game */
export const realRules = g => rulesKeyOf(worldIdOf(g.world)) === "real";

/** Share of a full bar a bird starts with when the game first sees it (a wild bird has been feeding itself; not approved by owner). */
const START_HUNGER = 0.8;
/** Where a hatchling appears: this far (blocks) from the nest in a random direction, and how high above the feet of the hen. */
const CHICK_SPREAD = 0.4, CHICK_LIFT = 0.1;
/** Volume of the sounds of keeping birds (peck, hatch). */
const BIRD_VOLUME = 0.6;

/** Query. Whether a creature is a bird kept under the real rules (a sexed chicken). */
export const isBird = m => m.kind === "chicken" && m.variant.sex !== undefined;

/**
 * Query. The world clock in game days: the Frontier's own clock when it runs one, else the days and the time of day of the game.
 *
 * @param {object} g - the game
 * @returns {number}
 */
export const worldDays = g => g.ages?.run?.clock ?? g.sundries.days + g.timeOfDay;

/** Query. The first needs of a bird the game sees: a half-full bar, a random place in its laying cycle and, for a chick, a random age (a wild one has lived a while). */
function newNeeds(m, day) {
  return {hunger: START_HUNGER, layProgress: Math.random(), ageDays: m.variant.young ? Math.random() * CHICKEN.adultDays : CHICKEN.adultDays, broodDays: 0, sitting: false, lastDay: day};
}

/** Query. Whether the creature stands on open grass (it can forage): the block under its feet is grass and it is not winter. */
function onGrass(g, m, season) {
  const b = m.body;
  return season !== "winter" && blocks[g.world.getBlock(Math.floor(b.x), Math.floor(b.y - 0.1), Math.floor(b.z))]?.key === "grass";
}

/** Query. The feed lying on the ground within a bird's reach: [drop, fill] of the nearest, or null. @param {object} g @param {object} m */
function feedNear(g, m) {
  const b = m.body;
  let best = null, bestD = CHICKEN.peckRange;
  for (const d of g.drops.list) {
    const key = items[d.stack.id].key, fill = CHICKEN.feed[key];
    const dist = Math.hypot(d.body.x - b.x, d.body.y - b.y, d.body.z - b.z);
    if (fill !== undefined && dist < bestD) { best = d; bestD = dist; }
  }
  return best;
}

/** Command. Takes one item off a drop (the drop goes when it was the last). @param {object} g @param {object} drop */
function takeOne(g, drop) {
  drop.stack.n--;
  if (drop.stack.n <= 0) g.drops.remove(drop); else g.drops.net?.changed?.(drop);
}

/**
 * Command. A bird eats one item of feed that a hand holds out or the ground has: the bar fills. Returns false when the item is not feed.
 *
 * @param {object} farm @param {object} m @param {string} key - the item
 * @returns {boolean}
 */
export function peck(farm, m, key) {
  const g = farm.g, hunger = fedBy(m.needs.hunger, key);
  if (hunger === null) return false;
  m.needs.hunger = hunger;
  g.sound("farm_egg", m.body.x, m.body.y + 0.2, m.body.z, {volume: BIRD_VOLUME / 2});
  return true;
}

/** Command. A hen lays `n` eggs where she stands: each is fertile when a grown rooster is within range. */
function lay(farm, m, n) {
  const g = farm.g, b = m.body;
  const roosters = g.mobs.list.filter(o => isBird(o) && o.variant.sex === "rooster" && !o.variant.young && !o.removed).map(o => Math.hypot(o.body.x - b.x, o.body.z - b.z));
  for (let i = 0; i < n; i++) {
    g.drop(fertileEgg(roosters) ? "fertile_egg" : "egg", 1, b.x, b.y + 0.3, b.z);
    g.sound("farm_egg", b.x, b.y + 0.3, b.z);
  }
}

/** Query. The drops of fertile eggs lying under a hen (within the nest range). */
const nestOf = (g, m) => g.drops.list.filter(d => d.stack.id === ITEM.fertile_egg && Math.hypot(d.body.x - m.body.x, d.body.z - m.body.z) <= CHICKEN.nestRange && Math.abs(d.body.y - m.body.y) < 1);

/** Command. The eggs of a nest hatch: each becomes a chick of either sex, of the hen's colour, standing round the nest. Returns the chicks. */
function hatch(farm, m, nest) {
  const g = farm.g, b = m.body, chicks = [];
  for (const d of nest) {
    for (let i = 0; i < d.stack.n; i++) {
      const a = Math.random() * Math.PI * 2;
      const chick = g.mobs.spawn("chicken", b.x + Math.cos(a) * CHICK_SPREAD, b.y + CHICK_LIFT, b.z + Math.sin(a) * CHICK_SPREAD, {variant: {hue: `${m.variant.hue[0]}y`, sex: sexFromRoll(Math.random())}});
      setSize(chick, BABY_SCALE);
      chick.needs = {...newNeeds(chick, m.needs.lastDay), hunger: FULL, ageDays: 0, layProgress: 0};
      farm.own(chick);
      chicks.push(chick);
    }
    g.drops.remove(d);
  }
  g.sound(m.def.snd.idle, b.x, b.y + 0.4, b.z, {volume: BIRD_VOLUME});
  g.say(`${chicks.length === 1 ? "A chick hatches" : `${chicks.length} chicks hatch`}`);
  return chicks;
}

/** Command. A chick is grown: its body and model become a hen's or a rooster's (the model is built again, in place). */
function growUp(farm, m) {
  setSize(m, 1);
  farm.g.mobs.restyle(m, {});
  farm.g.sound(m.def.snd.idle, m.body.x, m.body.y + 0.5, m.body.z, {volume: BIRD_VOLUME});
}

/**
 * Command. One second of a bird's life under the real rules. Reads the world clock and the season; writes `m.needs`, may lay, sit, hatch, grow the chick up, or starve it
 * (a starved bird leaves nothing: `kill(m, true)`).
 *
 * @param {object} farm @param {object} m - a creature with isBird(m)
 * @param {number} day - worldDays(g) @param {string} season - clockSeason of the year phase
 * @returns {void}
 */
export function liveBird(farm, m, day, season) {
  const g = farm.g;
  m.needs ??= newNeeds(m, day);
  const n = m.needs, days = Math.max(0, day - n.lastDay);
  n.lastDay = day;
  const meal = n.hunger < FULL - CHICKEN.feed.wheat_seeds ? feedNear(g, m) : null; // hungry enough to bother with feed lying near
  if (meal) { peck(farm, m, items[meal.stack.id].key); takeOne(g, meal); }
  const next = stepBird({hunger: n.hunger, health: m.health}, days, {forage: onGrass(g, m, season), maxHealth: m.def.health});
  n.hunger = next.hunger; m.health = next.health;
  if (next.starved) { g.say(`${m.def.name} starved`); g.mobs.kill(m, true); return; }
  if (m.variant.young) {
    n.ageDays += days * (n.hunger > 0 ? 1 : 0); // a starving chick does not grow
    if (n.ageDays >= CHICKEN.adultDays) growUp(farm, m);
    return;
  }
  if (m.variant.sex !== "hen") return;
  const nest = nestOf(g, m);
  n.sitting = nest.length > 0 && n.hunger >= CHICKEN.layMinHunger;
  n.broodDays = n.sitting ? n.broodDays + days : 0;
  if (n.sitting && n.broodDays >= CHICKEN.hatchDays) { n.broodDays = 0; n.sitting = false; hatch(farm, m, nest); return; }
  const laid = layStep(n.layProgress, days, season, n.hunger);
  n.layProgress = laid.progress;
  if (laid.eggs) lay(farm, m, laid.eggs);
}

/**
 * Command. The bird step for every bird of the creature list (called by care.js tick under the real rules).
 *
 * @param {object} farm
 */
export function liveBirds(farm) {
  const g = farm.g, phase = g.seasons.phase;
  if (phase === undefined) return; // the season clock has not run a frame yet
  const day = worldDays(g), season = clockSeason(phase);
  for (const m of [...g.mobs.list]) if (isBird(m) && !m.puppet && !m.removed) liveBird(farm, m, day, season);
}

/**
 * Command. Feed in the hand on a bird: one item is used up and the bar fills; a full bird refuses (nothing is spent). Returns whether the click was used.
 *
 * @param {object} farm @param {object} m @param {{key: string}|undefined} held
 * @returns {boolean}
 */
export function feedBird(farm, m, held) {
  const g = farm.g;
  if (!held || CHICKEN.feed[held.key] === undefined) return false;
  m.needs ??= newNeeds(m, worldDays(g));
  if (m.needs.hunger >= FULL) { g.say(`${m.def.name} is full`); return true; }
  peck(farm, m, held.key);
  g.mobs.hooks.consumeHeld();
  farm.own(m);
  hearts(g, m);
  g.say(`${m.def.name}: ${hungerWord(m.needs.hunger).toLowerCase()}`);
  return true;
}

/** Query. The needs of a bird as the record of a saved animal keeps them (the times are days, relative to nothing: they stay as they are). */
export const needsRecord = m => (m.needs ? {...m.needs} : null);

/** Command. Gives a restored bird its saved needs, as of the world clock now. */
export function restoreNeeds(m, record, day) {
  if (record) m.needs = {...record, lastDay: day};
}

