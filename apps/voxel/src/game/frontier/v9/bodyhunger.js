// Frontier v9 body rule for hunger (econ9; switch ID.v9.bodyHunger; spec 7.25 of theory9, main's ruling (a); not approved by the owner). Hunger does not kill: it drains a food pool F, a person with too little F stops working and goes home,
// at F = 0 he sits at health 1 (flag hp1) and dies only of the damage a body takes at that health (places and hours x damage rates), and the flag clears when F is back above the body's regeneration level.
// Constants marked INVENTED are theory9's, until body7 measures them (row DR1). The meals a person eats are the far's own (eat() in sim.js): a fully fed day restores exactly the day's drain, a missed share s of the day's meals costs s x the drain.
import {ID} from "./data.js";
import {START_SATURATION} from "../../saturation.js";

export const FOOD_MAX = 25; // the body's food pool: hunger 0-20 plus saturation 0-5 (body7)
export const FULL_TO_EMPTY_DAYS = 5.36; // game days a full pool takes to empty at hunger rate 1, all activity at the idle rate (body7)
export const WORK_STOP = 3; // the body stops working and goes home at hunger <= 3 (body7: sprint blocked; 4.59 days from full at rate 1)
export const REGEN_FOOD = 18; // health comes back fast from hunger >= 18 (body7)
export const HOURS_DAY = 24, WORK_HOURS = 8; // hours in a game day; hours of a full work window (ID.paths.workHoursPerDay)
export const LAMBDA_HOME = 0.001, LAMBDA_OUT = 0.01; // INVENTED (theory9, row DR1): damage events per hour at home and outdoors by day
/** Measurement counters over this process's worlds (bookkeeping only; nothing in the sim reads them). Command target: the sim hooks mutate it. */
export const bodyStats = {adultDays: 0, lostDays: 0, hp1Days: 0, deathsHp1: 0, hp1Run: 0};

/**
 * Pure function (kernel14; main's ruling, not approved by the owner). The far's hunger (n.hunger, 0 fed .. 1 starving: the far reads it for needs, plans, the hunger pull of job choice, household pushes, pay and effort) of a person whose BODY eats: the body's hunger bar is the pool's first
 * FOOD_MAX - START_SATURATION points (20; the rest is saturation, which is no hunger), so hunger = 1 - bar / 20. Why linear: the far's own n.hunger is an average of the share of meals missed (0 none .. 1 all), and the bar drains in proportion to the meals missed (nextFood).
 * @param {number} food the pool 0..FOOD_MAX (the body's bar: hunger plus saturation)
 * @returns {number} 0..1
 * @example hungerOfFood(25) // 0 (full bar and saturation)
 * @example hungerOfFood(20) // 0 (bar 20 of 20)
 * @example hungerOfFood(5) // 0.75
 * @example hungerOfFood(0) // 1 (empty bar)
 */
export const hungerOfFood = food => 1 - Math.min(FOOD_MAX - START_SATURATION, food) / (FOOD_MAX - START_SATURATION);

/**
 * Pure function. Points of the food pool a person drains in one sim day at hunger rate k: k x FOOD_MAX / FULL_TO_EMPTY_DAYS.
 * @example drainOf(1) // 4.664
 * @example drainOf(3) // 13.99
 */
export const drainOf = k => k * FOOD_MAX / FULL_TO_EMPTY_DAYS;

/**
 * Pure function. The share of a day's work window a body works when the day starts with food pool F at drain D per day: clip((F - WORK_STOP) / D, 0, 1).
 * @example workShareOf(25, 4.664) // 1
 * @example workShareOf(5, 4.664) // 0.4288 (2 points above the stop level, the day drains 4.66)
 * @example workShareOf(3, 4.664) // 0
 */
export const workShareOf = (F, D) => Math.min(1, Math.max(0, (F - WORK_STOP) / D));

/**
 * Pure function. The food pool after a day: F - missed x D, clipped to 0..FOOD_MAX (missed = the share of the day's meals not eaten; a fed day restores exactly the drain).
 * @example nextFood(25, 0, 4.664) // 25
 * @example nextFood(10, 0.5, 4.664) // 7.668
 * @example nextFood(2, 1, 4.664) // 0
 */
export const nextFood = (F, missed, D) => Math.min(FOOD_MAX, Math.max(0, F - missed * D));

/**
 * Pure function. The chance a person at health 1 dies today of the damage a body takes: 1 - exp(-(LAMBDA_HOME x hours at home + LAMBDA_OUT x hours outdoors)); the hours outdoors are the work window he still works (w x WORK_HOURS).
 * @example deathChance(0) // 0.0237 (all day at home)
 * @example deathChance(1) // 0.0915 (a full work window outdoors)
 */
export const deathChance = w => 1 - Math.exp(-(LAMBDA_HOME * (HOURS_DAY - w * WORK_HOURS) + LAMBDA_OUT * w * WORK_HOURS));

/**
 * Query (reads switch hungerRate). The hunger rate k the body rule uses: the hungerRate switch, 1 without it.
 * @example kOf() // 1 (hungerRate off), 3 (hungerRate=3)
 */
export const kOf = () => ID.v9.hungerRate > 0 ? ID.v9.hungerRate : 1;

/**
 * Query. A person's food pool at the start of today (FOOD_MAX for one who has never been counted).
 * @example foodOf({}) // 25
 */
export const foodOf = n => n.food ?? FOOD_MAX;

/**
 * Query (switch bodyHunger). A person's work share today by the body rule: workShareOf their food pool at the day's start (1 with the switch off).
 * @example bodyWork({food: 10}) // 1 with the switch off; 1 at k=1 with the switch on (10 - 3 = 7 > 4.66)
 */
export const bodyWork = n => ID.v9.bodyHunger ? workShareOf(foodOf(n), drainOf(kOf())) : 1;

/**
 * Pure function. Meals a person asks for today by the body rule: their normal day `base`, plus what restores the pool to FOOD_MAX at the drain D (a body eats until it is full): base x (1 + (FOOD_MAX - F) / D). Without the switch (off), base.
 * @example mealsAsked(1, 25, 4.664, true) // 1 (a full pool asks for a normal day)
 * @example mealsAsked(1, 0, 4.664, true) // 6.36 (an empty pool: a day and the 25 points back, 5.36 more days of meals)
 * @example mealsAsked(1, 0, 4.664, false) // 1
 */
export const mealsAsked = (base, F, D, on) => on ? base * (1 + (FOOD_MAX - F) / D) : base;

/**
 * Pure function. The food pool after a day in which `eaten` meals were eaten of a normal day of `base` meals: F - D + eaten / base x D, clipped to 0..FOOD_MAX (a normal day only offsets the drain; more than a day refills the pool).
 * @example foodAfter(25, 1, 1, 4.664) // 25
 * @example foodAfter(0, 6.36, 1, 4.664) // 25 (an empty pool refilled by 6.36 days of meals)
 * @example foodAfter(10, 0.5, 1, 4.664) // 7.668
 */
export const foodAfter = (F, eaten, base, D) => Math.min(FOOD_MAX, Math.max(0, F - D + eaten / base * D));
