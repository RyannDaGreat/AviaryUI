/**
 * Farm work with an item in hand: shearing, milking, feeding and breeding, name tags; and the slow things that happen to animals while the
 * game runs (wool grows back, babies grow up, birds lay eggs). Every time is a moment on the creature manager's clock (`mobs.time`) stored on the
 * creature (`woolAt`, `milkAt`, `growAt`, `layAt`, `loveUntil`, `bredUntil`), so nothing counts down every frame: `tick` looks at all creatures once a second.
 */
import {ITEM} from "../items.js";
import {findStandSpot} from "../animals.js";
import {USES, GROW_SECONDS, BREED_COOLDOWN} from "./uses.js";
import {showShorn, setSize, hearts, BABY_SCALE} from "./look.js";
import {isBird, realRules, feedBird, liveBirds} from "./flock.js";
import {liveDeers} from "./deer.js";
import {tickFields} from "./fields.js";

/** [least, most] seconds a shorn animal takes to grow its wool back. */
const WOOL_REGROW = [180, 300];
/** [least, most] pieces of wool one shearing gives. */
const WOOL_PIECES = [1, 3];
/** Seconds before an animal that was milked can be milked again. */
const MILK_WAIT = 120;
/** Seconds an animal that was fed stays ready to breed, and how close (blocks) two ready animals must be to breed. */
const LOVE_SECONDS = 20, BREED_RANGE = 8;
/** Share of its growing time a baby skips when it is fed. */
const FEED_GROWTH_SHARE = 0.1;
/** Volume of an animal's voice when it is fed, milked or sheared. */
const VOICE_VOLUME = 0.6;

/** Pure function. A whole number from lo to hi, both included, from a uniform [0, 1) value. @example between([1, 3], 0.99) // 3 @example between([1, 3], 0) // 1 */
export const between = ([lo, hi], unit) => lo + Math.floor(unit * (hi - lo + 1));

/** Pure function. A time within [lo, hi] from a uniform [0, 1) value. @example timeBetween([180, 300], 0.5) // 240 */
export const timeBetween = ([lo, hi], unit) => lo + unit * (hi - lo);

/** Pure function. What to call a creature in a message: its own name, else its kind. @example nameOf({name: "Dolly", def: {name: "Sheep"}}) // "Dolly" @example nameOf({def: {name: "Sheep"}}) // "Sheep" */
export const nameOf = m => m.name ?? m.def.name;

/** Query. Whether a creature is young: a baby of ours, or one the bestiary's farm animals were born as (`variant.young`). */
const young = m => m.baby || m.variant.young;

/** Query. The creature manager's clock. */
const now = farm => farm.g.mobs.time;

/** Command. Spends one of the held item (not in Creative). */
const spendHeld = farm => farm.g.mobs.hooks.consumeHeld();

/** Command. An animal's voice at a volume. */
const voice = (farm, m) => farm.g.sound(m.def.snd.idle, m.body.x, m.body.y + 0.5, m.body.z, {volume: VOICE_VOLUME});

/**
 * Command. Shears on a creature that has something to shear: takes its wool, which grows back.
 *
 * @param {object} farm @param {object} m
 * @param {{key: string}|undefined} held
 * @returns {boolean} whether the click was used
 */
export function shear(farm, m, held) {
  const g = farm.g, u = USES[m.kind];
  if (held?.key !== "shears" || !u?.shear) return false;
  if (young(m)) { g.say(`${nameOf(m)} is too young to shear`); return true; }
  if (m.shorn) { g.say(`${nameOf(m)} has no wool right now`); return true; }
  const b = m.body;
  g.drop(u.shear.replace("{look}", m.variant.look), between(WOOL_PIECES, Math.random()), b.x, b.y + b.h * 0.7, b.z);
  m.shorn = true; m.woolAt = now(farm) + timeBetween(u.regrow ?? WOOL_REGROW, Math.random());
  showShorn(m, true); farm.own(m);
  g.sound("farm_shear", b.x, b.y + 0.6, b.z);
  voice(farm, m);
  g.interact.wearHeld(1);
  return true;
}

/**
 * Command. A bucket (`pail`) on an animal that gives milk: the bucket comes back full as a Milk Bucket.
 *
 * @returns {boolean} whether the click was used
 */
export function milk(farm, m, held) {
  const g = farm.g, u = USES[m.kind];
  if (held?.key !== "pail" || !u?.milk) return false;
  if (young(m)) { g.say(`${nameOf(m)} is too young to milk`); return true; }
  if (m.milkAt > now(farm)) { g.say(`${nameOf(m)} needs a while before more milk`); return true; }
  g.inventory.slots[g.inventory.selected] = {id: ITEM.milk_pail, n: 1};
  m.milkAt = now(farm) + MILK_WAIT; farm.own(m);
  g.sound("farm_milk", m.body.x, m.body.y + 0.5, m.body.z);
  voice(farm, m);
  return true;
}

/**
 * Query. The nearest other adult of the same kind that is ready to breed and close enough, or null.
 *
 * @param {object} farm @param {object} m
 * @returns {object|null}
 */
function mateOf(farm, m) {
  let best = null, bestD = BREED_RANGE;
  for (const o of farm.g.mobs.list) {
    if (o === m || o.kind !== m.kind || young(o) || o.puppet || !(o.loveUntil > now(farm))) continue;
    const d = Math.hypot(o.body.x - m.body.x, o.body.z - m.body.z);
    if (d < bestD) { best = o; bestD = d; }
  }
  return best;
}

/** Command. Makes a creature a baby that grows up in GROW_SECONDS. */
export function makeBaby(farm, m) {
  m.baby = true; m.growAt = now(farm) + GROW_SECONDS;
  setSize(m, BABY_SCALE);
}

/**
 * Command. Two ready animals have a baby between them: a new young one of the same kind and one of the parents' looks.
 *
 * @returns {object} the baby
 */
function breed(farm, a, b) {
  const g = farm.g, mx = (a.body.x + b.body.x) / 2, mz = (a.body.z + b.body.z) / 2, my = Math.max(a.body.y, b.body.y);
  const y = findStandSpot(g.world, Math.floor(mx), Math.floor(my), Math.floor(mz)) ?? my;
  const parent = Math.random() < 0.5 ? a : b, baby = g.mobs.spawn(a.kind, mx, y, mz, {variant: {...parent.variant, ...(parent.variant.young === undefined ? {} : {young: true})}}); // one parent's look; a kind with a `young` flag is built young
  makeBaby(farm, baby);
  for (const parent of [a, b]) { parent.loveUntil = 0; parent.bredUntil = now(farm) + BREED_COOLDOWN; farm.own(parent); hearts(g, parent); }
  farm.own(baby); hearts(g, baby);
  g.sound(a.def.snd.idle, mx, y + 0.5, mz, {volume: VOICE_VOLUME});
  g.say(`A baby ${a.def.name} is born`);
  return baby;
}

/**
 * Command. Food in hand on an animal that eats it: feeding an adult makes it ready to breed (two ready ones nearby have a baby); feeding a baby
 * makes it grow up sooner.
 *
 * @returns {boolean} whether the click was used
 */
export function feed(farm, m, held) {
  const g = farm.g, u = USES[m.kind];
  if (isBird(m) && realRules(g)) return feedBird(farm, m, held); // real rules: feed fills the hunger bar, it does not breed (hens and a rooster make fertile eggs, flock.js)
  if (!held || !u?.breed?.includes(held.key)) return false;
  if (m.variant.young && !m.baby) makeBaby(farm, m); // a young one born in the wild grows up from now on
  if (m.baby) { spendHeld(farm); m.growAt -= GROW_SECONDS * FEED_GROWTH_SHARE; hearts(g, m); voice(farm, m); return true; }
  if (m.bredUntil > now(farm) || m.loveUntil > now(farm)) { g.say(`${nameOf(m)} is not ready to breed`); return true; }
  spendHeld(farm);
  m.loveUntil = now(farm) + LOVE_SECONDS; farm.own(m);
  hearts(g, m); voice(farm, m);
  const mate = mateOf(farm, m);
  if (mate) breed(farm, m, mate);
  return true;
}

/**
 * Command. A Name Tag on an animal that takes one: asks the UI for the name (`name-animal`); `Farm.setName` does the rest when it is given.
 *
 * @returns {boolean} whether the click was used
 */
export function nameTag(farm, m, held) {
  if (held?.key !== "name_tag" || !USES[m.kind]?.tag) return false;
  farm.g.emit("name-animal", {mob: m});
  return true;
}

/**
 * Command. The slow things, once a second: babies grow, wool grows back, birds lay eggs. Looks at every creature once.
 *
 * @param {object} farm
 */
export function tick(farm) {
  const g = farm.g, t = now(farm), real = realRules(g);
  if (real) { liveBirds(farm); liveDeers(farm); tickFields(farm); }
  for (const m of g.mobs.list) {
    if (m.puppet || m.removed) continue;
    if (real && isBird(m)) continue; // the real rules run birds in flock.js (hunger, laying, hatching, growing up)
    if (m.baby) {
      if (t >= m.growAt) { m.baby = false; setSize(m, 1); g.sound(m.def.snd.idle, m.body.x, m.body.y + 0.5, m.body.z, {volume: VOICE_VOLUME}); }
      else setSize(m, BABY_SCALE + (1 - BABY_SCALE) * (1 - (m.growAt - t) / GROW_SECONDS));
      continue;
    }
    if (m.shorn && t >= m.woolAt) { m.shorn = false; showShorn(m, false); }
    const lay = m.variant.sex === "rooster" ? null : USES[m.kind]?.lay; // a rooster lays nothing
    if (!lay) continue;
    m.layAt ??= t + timeBetween(lay, Math.random());
    if (t >= m.layAt) {
      m.layAt = t + timeBetween(lay, Math.random());
      g.drop("egg", 1, m.body.x, m.body.y + 0.3, m.body.z);
      g.sound("farm_egg", m.body.x, m.body.y + 0.3, m.body.z);
    }
  }
}
