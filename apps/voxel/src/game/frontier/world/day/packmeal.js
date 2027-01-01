/**
 * A near body eats the meal it carries (kernel6, bar MK1c of theory6: a near body that is hungry and has a meal in its pack eats it before the next sim step). The body's own bar says "hungry" (day/hunger.js canEat: the whole item fits in
 * the bar, the player's rule); the eating is the actor layer's own eat act (actor.eatJob), wrapped in withPlace "eaten", so the pack desk sends ONE pack_down to the sink "eaten" and the sim credits the person's meals (v9/packs.js, sim.js takeNearAte):
 * the sim's own meal for that person does not feed them twice. Only food that is a sim good (bread, fish: goods.js GOOD_ITEM) is eaten here: an item the sim was never told about would leave the books unmatched.
 * Behind the v9 switch packs (the caller asks only when rt.packsOn). Invented, not approved by the owner: the act lasts 0.4 s by the actor layer (the player's own eat is instant in code: interact.js eat; only its hand animation takes 1 s); one meal per act.
 */
import {items, ITEM} from "../../../items.js";
import {withPlace} from "../../../actor/carry.js";
import {ActorRefusal} from "../../../actor/actor.js";
import {GOOD_ITEM} from "../goods.js";
import {canEat, eat} from "./hunger.js";

const REFUSED_ONCE = new Set(); // refusal messages already reported (a refusal is reported once, not every tick)

/** The item keys of the sim goods a body can eat out of its pack (items of kind food: bread, raw fish; wheat is no food). */
export const MEAL_KEYS = Object.values(GOOD_ITEM).filter(key => items[ITEM[key]]?.kind === "food");

/**
 * Query. The units of each meal a body may eat from its pack: the pack desk's told count (the goods the sim knows the pack holds), never a stall's goods in it (a keeper's stall pack holds the stall's bread: the sim has it in the stall crate, not in the pack, so eating it would leave the books unmatched; market11, not approved by the owner).
 * @param {{told: Function}} packs - the pack desk @param {{inv: {count: Function}}} actor @returns {(key: string) => number}
 * @example toldMeals(rt.packs, actor)("bread") // 2 when the pack holds 5 bread of which 3 are the stall's
 */
export const toldMeals = (packs, actor) => key => Math.min(actor.inv.count(key), packs.told(actor.inv, Object.keys(GOOD_ITEM).find(good => GOOD_ITEM[good] === key)));

/**
 * Query. The key of the first meal in the pack that the bar has room for, or null.
 * @param {{inv: {count: Function}}} actor @param {{hunger: number, saturation: number}} bar @param {(key: string) => number} [held] - units of a meal the body may eat (default: all it carries; toldMeals: only what the sim was told it carries)
 * @returns {string|null}
 * @example mealFor(actor, {hunger: 8, saturation: 0}) // "bread" when the pack holds bread
 * @example mealFor(actor, {hunger: 20, saturation: 5}) // null (not hungry: the whole item does not fit)
 */
export const mealFor = (actor, bar, held = key => actor.inv.count(key)) => MEAL_KEYS.find(key => held(key) > 0 && canEat(bar, items[ITEM[key]].hunger)) ?? null;

/**
 * Command. If the body is hungry and idle (no act under way) and its pack holds a meal, it begins the actor's own eat act (it takes the act's own seconds: actor.timeOf("eat")); when the act lands the item leaves the pack at place "eaten" and the bar fills. Call it every tick with the tick's dt. Mutates the actor's pack (and so the sim's pack via the desk) and returns the bar after the meal.
 * @param {import("../../../actor/actor.js").Actor} actor @param {{hunger: number, saturation: number}} bar @param {number} dt - seconds since the last call
 * @returns {{hunger: number, saturation: number}} the new bar (the same object when nothing was eaten)
 * @example bar = eatFromPack(actor, bar, 0.1) // called each tick: after 0.4 s a hungry shopper with 6 breads in the pack has 5 and a fuller bar
 */
export function eatFromPack(actor, bar, dt, held) {
  const settle = b => { if (!actor.mealPoints) return b; const points = actor.mealPoints; actor.mealPoints = 0; return eat(b, points); }; // the meal's points reach the bar when the act lands, whoever advanced the act (this call or an errand's update)
  bar = settle(bar);
  if (actor.job?.verb === "eat") { actor.update(dt); return settle(bar); }
  const key = actor.job ? null : mealFor(actor, bar, held);
  if (!key) return bar;
  actor.hunger = bar.hunger; // the day's bar is the body's hunger; the act's own refusal ("not hungry") reads this number
  actor.hold(key);
  const job = actor.eatJob(), land = job.finish, points = items[ITEM[key]].hunger;
  job.finish = () => { // the item leaves the pack when the act lands, at place "eaten". The held stack may have moved or been drained while the act ran (a stall's putStacks or close touches the same pack: Glenrock 24 days, kernel13 trace): the body re-holds the meal by key, and when the pack no longer holds a meal the sim was told about the act ends as a NAMED refusal (reported once, nothing eaten, the bar unchanged) and the day re-plans from it
    try { actor.hold(key); if ((held ?? (k => actor.inv.count(k)))(key) <= 0) throw new ActorRefusal(`has no ${key} it may eat any more`); } catch (refusal) {
      if (!(refusal instanceof ActorRefusal)) throw refusal;
      if (!REFUSED_ONCE.has(refusal.message)) { REFUSED_ONCE.add(refusal.message); console.warn("packmeal: an eat act ended with a refusal:", refusal.message); }
      return {refused: refusal.message};
    }
    const result = withPlace([actor.inv], "eaten", land); actor.mealPoints = points; return result;
  };
  actor.begin(job);
  return bar;
}
