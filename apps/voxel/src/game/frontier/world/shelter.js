/**
 * How the Frontier's residents answer the weather: a small rule on top of the daily schedule (schedule.js), not a mind. When it rains (or snows hard) those who are outdoors with nothing that
 * holds them there go in under a roof (their own house, the tavern or hall, the library), those whose work is outdoors carry on, wet and slower, and when it stops they walk back out to where the
 * day has them. The rule reads the weather as a clock function (the game's weather model, one sample per look) so it is the same at any speed and after a jump in time.
 * The full "imagine the outcomes and choose" brain is the sim's job (v8); this file is only the stand-in, and agents/.scratchpad/alive1/interface.txt says what the sim's choice will need.
 *
 * Glossary: wet = rain or snow strong enough to send people in (RAIN_SEEK, SNOW_SEEK); episode = one stretch of wet weather at a town, with short dry gaps bridged; free = a doing that has no reason to stay
 * outdoors; indoor route = the lane cell, the door and the cell inside, ending hidden (the figure walks in and is gone).
 * Every threshold, share and duration here is invented, not approved by owner.
 */
import {hash01} from "./hash.js";

/** Rain level (the weather model's `rain`, 0..1) from which people seek cover: the model's own "light rain" line (weather/model.js KIND_AT.rain). Snow level from which they do: a blizzard's (KIND_AT.blizzardSnow); lighter snow is played in. */
export const RAIN_SEEK = 0.3, SNOW_SEEK = 0.6;
/** Days between looks at the weather (the model changes over minutes, a look is cheap), how far back an episode is followed (people have all arrived long before: a walk takes under a tenth of a day), the dry gap that does not end one, and how long after it ends the walk back is still tracked. */
export const LOOK_STEP = 0.02, LOOKBACK = 0.5, DRY_GAP = 0.04, RETURN_TAIL = 0.1;
/** Share of grown adults (not children or the old, who always go in) who go in when it rains: the rest stay out under hoods. */
const ADULT_IN_SHARE = 0.7;
/** Of those who go in, the shares who pick the tavern or hall (adults, when the town has one) and the library (when it has one); the rest go home. */
const TAVERN_SHARE = 0.4, LIBRARY_SHARE = 0.25;
/** The shelter rule's own ages, not the sim's (the sim's are WORK_AGE 16 to 70 and ELDER_AGE 55; invented, not approved by the owner): under SHELTER_KID_AGE a child, from SHELTER_OLD_AGE old (both always go in). */
const SHELTER_KID_AGE = 14, SHELTER_OLD_AGE = 60;
/** Jobs whose work is outdoors: they carry on in the rain (wet, slower). The others work under a roof already. */
export const OUTDOOR_JOBS = new Set(["farmer", "fisher", "woodcutter", "quarrier", "miner", "builder", "guard"]);
/** Doings that are outdoors with no reason to stay there (so rain sends them in): a game, a chore, a stroll, the market, a bench, the doorstep. */
const FREE = /^(is playing|chases|plays ball|is hiding|splashes|helps with the chores|watches the|is out and about|is at the market|sits on a bench|sits at their door|is at home|is visiting|reads the bounty board|is eating at home|is at home for the evening|is heading home|was called home|waits for a free place)/;
/** How much slower wet outdoor work goes (share of the dry speed). */
export const WET_WORK_PACE = 0.7;

/**
 * Pure function. Whether a weather sample sends people in, and which kind it is.
 * @param {{rain: number, snow: number}} fields - weather model fields at the town @returns {"rain"|"snow"|null}
 * @example wetKind({rain: 0.5, snow: 0}) // "rain"
 * @example wetKind({rain: 0.1, snow: 0.3}) // null (a drizzle, a flurry: carry on)
 * @example wetKind({rain: 0, snow: 0.8}) // "snow"
 */
export const wetKind = f => (f.rain >= RAIN_SEEK ? "rain" : f.snow >= SNOW_SEEK ? "snow" : null);

/**
 * Pure function. The wet-weather episode a town is in at a clock time, followed backwards in LOOK_STEP looks, in the shape of an alarm (schedule.js alarmOf) so residents walk to cover and back
 * the way they do for a fire. Null when it has not been wet within the look-back, or ended more than RETURN_TAIL days ago.
 *
 * @param {(clock: number) => {rain: number, snow: number}} sample - the weather at the town at a clock (days)
 * @param {number} clock - game days now
 * @returns {{id: number, kind: string, since: number, at: null, weather: true, over: number|null, wetKind: string}|null} since = days since it began; over = days since it ended (null while it goes on)
 * @example episodeOf(c => ({rain: c > 1 && c < 1.3 ? 0.8 : 0, snow: 0}), 1.2).over // null (raining since 1.02)
 * @example episodeOf(c => ({rain: c > 1 && c < 1.3 ? 0.8 : 0, snow: 0}), 1.2).kind // "rain"
 * @example episodeOf(c => ({rain: 0, snow: 0}), 1.2) // null
 */
export function episodeOf(sample, clock) {
  let lastWet = null, first = null, kind = null;
  for (let t = clock; t >= clock - LOOKBACK; t -= LOOK_STEP) {
    const k = wetKind(sample(t));
    if (k) { lastWet ??= t; first = t; kind ??= k; }
    else if (lastWet !== null && first - t > DRY_GAP + LOOK_STEP) break; // a dry stretch longer than the gap ends the chain going back
  }
  if (lastWet === null) return null;
  const dry = clock - lastWet, over = dry <= DRY_GAP ? null : dry - DRY_GAP;
  if (over !== null && over > RETURN_TAIL) return null;
  return {id: Math.round(first * 1000), kind, since: clock - first, at: null, weather: true, over, wetKind: kind};
}

/**
 * Pure function. What a resident does in a wet episode, or null when it does not touch them: those outdoors with a choice go in (to their house, the tavern or the library); anyone at an
 * outdoor job, at a stall, at work, asleep or on watch carries on.
 *
 * @param {object} places - schedule.js placesOf result (needs homeIn, venueIn, readRoute, readTarget) @param {{id: number, age: number}} person
 * @param {{id: number, wetKind: string}} alarm - episodeOf result @param {string} doing - what the ordinary day has them doing when it starts
 * @returns {{spot: number[], hidden: boolean, doing: string, route?: number[][], target?: number[]}|null}
 * @example shelterPlace({homeIn: [[0, 0], [1, 0], [2, 0]]}, {id: 1, age: 9}, {id: 5, wetKind: "rain"}, "chases the other children").doing // "was called in: it is raining"
 * @example shelterPlace({homeIn: [[0, 0], [1, 0], [2, 0]]}, {id: 1, age: 30}, {id: 5, wetKind: "rain"}, "works") // null
 */
export function shelterPlace(places, person, alarm, doing) {
  if (!FREE.test(doing) || !places.homeIn) return null;
  const child = person.age < SHELTER_KID_AGE, old = person.age >= SHELTER_OLD_AGE, pick = hash01(person.id, alarm.id);
  if (!child && !old && pick >= ADULT_IN_SHARE) return null; // some adults stay out under a hood
  const why = alarm.wetKind === "snow" ? "heavy snow" : "rain", roll = hash01(person.id, alarm.id + 1);
  if (!child && places.venueIn && roll < TAVERN_SHARE) return {spot: places.venueIn.at(-1), hidden: true, doing: `is in the tavern out of the ${why}`, route: places.venueIn};
  if (places.readRoute && roll >= 1 - LIBRARY_SHARE) return {spot: places.readRoute.at(-1), hidden: false, doing: `is reading in the library out of the ${why}`, route: places.readRoute, target: places.readTarget};
  return {spot: places.homeIn.at(-1), hidden: true, doing: child ? `was called in: it is ${why === "rain" ? "raining" : "snowing hard"}` : `came inside: it is ${why === "rain" ? "raining" : "snowing hard"}`, route: places.homeIn};
}

/**
 * Pure function. The words for what an outdoor worker does while it is wet, or the doing unchanged.
 * @param {string} doing @param {string} job @param {string|null} wet - wetKind or null @returns {string}
 * @example wetDoing("works", "farmer", "rain") // "works on in the rain"
 * @example wetDoing("works", "smith", "rain") // "works"
 * @example wetDoing("stands watch", "guard", "snow") // "stands watch in the heavy snow"
 */
export function wetDoing(doing, job, wet) {
  if (!wet || !OUTDOOR_JOBS.has(job)) return doing;
  const weather = wet === "snow" ? "heavy snow" : "rain";
  return doing === "works" ? `works on in the ${weather}` : doing === "stands watch" ? `stands watch in the ${weather}` : doing;
}
