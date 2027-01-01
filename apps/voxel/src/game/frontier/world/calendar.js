/**
 * Frontier calendar and clock helpers: sim days to a year, a season and a time of day. One Frontier day is one game day (DAY_SECONDS),
 * so the sun the player sees and the sim's day are the same. Plain data, no DOM. Every name and number is invented, not approved by owner.
 */
/** Seasons in order; a year has one stretch of SEASON_DAYS days for each (v3/data.js: 4 seasons of 3 days). */
export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
/** Time of day at which a new world starts: the first morning. The game's day runs 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight (ui/labels.js). */
export const START_TIME = 0.1;
/** Time of day sleeping wakes at (just after sunrise, ui/App.svelte TIMES). */
const DAWN = 0.01;
/** Speeds the panel offers (times real time); 1 is the default. The owner asked for 2 and 5 between 1 and 10 (finer steps); 100 and 1000 stay. */
export const SPEEDS = [1, 2, 5, 10, 100, 1000];

/**
 * Pure function. Calendar of a sim day number.
 *
 * @param {number} day - whole sim days since the first camp (day 0)
 * @param {number} daysPerYear - days in a year (12 in v3)
 * @returns {{year: number, dayOfYear: number, season: string}} year counts from 0; dayOfYear from 1
 * @example calendar(1205, 12) // {year: 100, dayOfYear: 6, season: "Summer"}
 * @example calendar(0, 12) // {year: 0, dayOfYear: 1, season: "Spring"}
 */
export function calendar(day, daysPerYear) {
  const d = Math.floor(day), year = Math.floor(d / daysPerYear), inYear = d - year * daysPerYear;
  return {year, dayOfYear: inYear + 1, season: SEASONS[Math.floor(inYear / (daysPerYear / SEASONS.length))]};
}

/**
 * Pure function. Time of day (0..1) for a fractional sim day clock that started at START_TIME.
 *
 * @param {number} days - sim days as a fraction since the world opened
 * @returns {number}
 * @example timeOfDay(0) // 0.1
 * @example timeOfDay(0.95) // 0.05 (the next morning)
 */
export const timeOfDay = days => (((START_TIME + days) % 1) + 1) % 1;

/** Time of day of the clock face's 00:00 (hourText: 0 is 06:00, so midnight is three quarters of the way round). The date on the clock turns here. */
export const MIDNIGHT_TIME = 0.75;

/**
 * Pure function. The day number the clock shows. The sim's day is the clock's whole day: it turns when the clock is a whole number, at time of day START_TIME (08:24), and it stays until the clock
 * is whole again. The date must turn at 00:00 like the digits do, so from midnight to the sim's turn (00:00 to 08:24) the date is already the next day.
 *
 * @param {number} day - the sim's day (snapshot day) @param {number} tod - time of day, 0..1
 * @returns {number}
 * @example displayDay(1200, 0.5) // 1200 (18:00 of the sim's first day)
 * @example displayDay(1200, 0.8) // 1201 (01:12: after midnight, the date has turned though the sim's day has not)
 * @example displayDay(1200, 0.05) // 1201 (07:12 the next morning: still the sim's day 1200)
 * @example displayDay(1201, 0.1) // 1201 (08:24: the sim's day turns, the date already shows it)
 */
export const displayDay = (day, tod) => day + (tod >= MIDNIGHT_TIME || tod < START_TIME ? 1 : 0);

/**
 * Pure function. The clock after sleeping: the same day count moved on to the next dawn (time of day DAWN).
 *
 * @param {number} days - fractional days since the world opened
 * @returns {number}
 * @example nextDawn(0) // 0.91 (0.1 is past dawn, so the next dawn is 0.91 of a day on)
 */
export function nextDawn(days) {
  const tod = timeOfDay(days);
  return days + (tod < DAWN ? DAWN - tod : 1 + DAWN - tod);
}

/**
 * Pure function. The next speed on the ladder 0 (paused), then SPEEDS, one step slower or faster; the ends stay where they are.
 * Any speed of 0 or more is allowed (the clock runs at whatever rate it is given; only the buttons step through the ladder): from a speed between two rungs, faster goes to the rung above it and slower to the rung below it.
 *
 * @param {number} speed - the current speed (any number of 0 or more)
 * @param {-1|1} direction - -1 slower, 1 faster
 * @returns {number}
 * @example stepSpeed(10, 1) // 100
 * @example stepSpeed(2, 1) // 5
 * @example stepSpeed(1, -1) // 0 (paused)
 * @example stepSpeed(1000, 1) // 1000 (the top of the ladder)
 * @example stepSpeed(4, 1) // 5 (between rungs: the next one up)
 * @example stepSpeed(4, -1) // 2 (the next one down)
 * @example stepSpeed(5000, 1) // 5000 (above the top: nothing faster)
 */
export function stepSpeed(speed, direction) {
  if (!(speed >= 0)) throw new Error(`frontier: speed ${speed} is not a rate of 0 or more (a negative rate would run the clock backwards)`); // a hard reason: time cannot run backwards
  const ladder = [0, ...SPEEDS];
  if (direction > 0) return ladder.find(s => s > speed) ?? speed;
  return ladder.findLast(s => s < speed) ?? speed;
}

/**
 * Pure function. The date and the speed as the clock shows them.
 *
 * @param {{year: number, dayOfYear: number, season: string}} cal - calendar() of the sim day
 * @param {number} speed - 0 paused, else times real time
 * @returns {{date: string, speed: string}}
 * @example dateText({year: 100, dayOfYear: 6, season: "Summer"}, 10) // {date: "Year 100, Summer day 6", speed: "x10"}
 * @example dateText({year: 0, dayOfYear: 1, season: "Spring"}, 0) // {date: "Year 0, Spring day 1", speed: "paused"}
 */
export const dateText = (cal, speed) => ({date: `Year ${cal.year}, ${cal.season} day ${cal.dayOfYear}`, speed: speed === 0 ? "paused" : `x${speed}`});

/** The game's day starts at sunrise, which the clock face calls this hour (the sun is at noon a quarter of the day later, 12:00); hours in a day, minutes in an hour. */
const SUNRISE_HOUR = 6, HOURS_PER_DAY = 24, MINUTES_PER_HOUR = 60;

/**
 * Pure function. The clock face (24 hours) of a time of day.
 *
 * @param {number} t - time of day, 0..1 (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight)
 * @returns {string} "HH:MM"
 * @example hourText(0) // "06:00"
 * @example hourText(0.25) // "12:00"
 * @example hourText(0.8) // "01:12"
 */
export function hourText(t) {
  const minutes = Math.floor(((t * HOURS_PER_DAY + SUNRISE_HOUR) % HOURS_PER_DAY) * MINUTES_PER_HOUR + 1e-6), pad = n => String(n).padStart(2, "0");
  return `${pad(Math.floor(minutes / MINUTES_PER_HOUR))}:${pad(minutes % MINUTES_PER_HOUR)}`;
}

/** Seconds in a minute and in an hour, for durationText. */
const MINUTE = 60, HOUR = 3600;

/**
 * Pure function. A length of time in plain words, rounded to whole seconds: hours and minutes, minutes and seconds, or seconds.
 *
 * @param {number} seconds
 * @returns {string}
 * @example durationText(8640) // "2 h 24 min"
 * @example durationText(86.4) // "1 min 26 s"
 * @example durationText(1.44) // "1 s"
 */
export function durationText(seconds) {
  const total = Math.round(seconds), h = Math.floor(total / HOUR), m = Math.floor((total % HOUR) / MINUTE), s = total % MINUTE;
  if (h > 0) return `${h} h ${m} min`;
  return m > 0 ? `${m} min ${s} s` : `${s} s`;
}

/**
 * Pure function. How long one sim year takes to pass at a speed, in plain words, from the real clock constants.
 *
 * @param {number} speed - 0 paused, else times real time
 * @param {number} daysPerYear - sim days in a year (the snapshot's daysPerYear)
 * @param {number} daySeconds - real seconds one sim day takes at x1 (the game's day length)
 * @returns {string}
 * @example yearText(1, 12, 720) // "a year takes 2 h 24 min"
 * @example yearText(100, 12, 720) // "a year takes 1 min 26 s"
 * @example yearText(0, 12, 720) // "time stands still"
 */
export const yearText = (speed, daysPerYear, daySeconds) => (speed === 0 ? "time stands still" : `a year takes ${durationText(daysPerYear * daySeconds / speed)}`);
