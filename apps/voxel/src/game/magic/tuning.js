/**
 * The numbers of the magic system (magic/). Data only. Each value says why it is what it is; none is a cap on how many spells you may know,
 * how many motes you may light or how often you may cast (only Mana and the spell's own wait limit casting).
 */

/** Mana of a new player. A starter spell costs 4 to 8, so a full bar is about fifteen small spells: enough to feel, not enough to spam all day. */
export const MAX_MANA = 100;
/** Mana back per second once the rest delay is over, and the seconds after a cast before it starts (spamming spends faster than it refills, resting is quick). */
export const REGEN_PER_SECOND = 4;
export const REGEN_DELAY = 1.5;
/** Casts of one spell that raise its mastery to 1, 2 and 3. Mastery 1: reach +25 percent. Mastery 2: cost -15 percent. Mastery 3: cost -30 percent and a stronger effect. */
export const MASTERY_CASTS = [10, 40, 120];
export const MASTERY_REACH = [1, 1.25, 1.25, 1.25];
export const MASTERY_COST = [1, 1, 0.85, 0.7];
/** Overcasting (sneak and cast with too little Mana, small spells only): Mana drops to 0 and you are slowed for this many seconds by this speed change (it never hurts). */
export const DIZZY_SECONDS = 5;
export const DIZZY_SPEED = -0.25;
/** Highest tier you may overcast: bigger spells simply fizzle. */
export const OVERCAST_TIER = 2;
/** A Mana Potion fills this share of the bar; one Glow Dust used by hand with a wand or staff held gives this much Mana. */
export const POTION_SHARE = 0.5;
export const DUST_MANA = 25;
/** Colour (rgb 0..1) of the grey puff of a fizzle. */
export const PUFF_COLOR = [0.6, 0.6, 0.65];

/** Light: seconds the mote lasts (5 minutes, 10 at mastery 3: long enough for a cave trip, short enough that old motes do not pile up), the lamp radius it throws, and its colour. */
export const LIGHT_MOTE = {life: 300, lifeMastered: 600, radius: 11, color: [0.7, 0.95, 1]};
/** Firebolt: damage to hostile creatures (design question 2: only hostile creatures, no spreading fire) and the rain (0..1) at which the flame is put out (the campfire value of weather/gameplay.js DOUSE_RAIN). */
export const FIREBOLT = {damage: 3, douseRain: 0.3, color: [1, 0.55, 0.15]};
/** Grow: half the width in blocks of the cube around the aim point whose plants grow one stage (one more at mastery 3). */
export const GROW = {radius: 3, radiusMastered: 4};
/** Feather Fall: seconds without fall damage. */
export const FEATHER = {seconds: 20};
