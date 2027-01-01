// The Frontier clock's words and date agree with its digits: the part of the day is read from the same time of day as the hour text (plain bands), and the date turns at 00:00.
// Run: cd apps/voxel && node tests/frontier_clock_words.mjs
import {skyLabel} from "../src/ui/labels.js";
import {hourText, displayDay, calendar, START_TIME, MIDNIGHT_TIME} from "../src/game/frontier/world/calendar.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const HOUR = 1 / 24, MINUTE = HOUR / 60;
const todOf = (h, m = 0) => ((((h - 6) % 24) + 24) % 24) / 24 + m * MINUTE; // the time of day of a clock face reading (06:00 is 0)
const read = (h, m) => `${skyLabel(todOf(h, m))}, ${hourText(todOf(h, m))}`;

// the readings the play-tester saw
check(read(10, 46) === "Morning, 10:46", `10:46 reads ${read(10, 46)} (not Noon)`);
check(!/Midnight/.test(read(22, 29)), `22:29 reads ${read(22, 29)} (not Midnight)`);
check(read(21, 34) === "Evening, 21:34", `21:34 reads ${read(21, 34)}`);
check(read(1, 4) === "Night, 01:04", `01:04 reads ${read(1, 4)} (just past the midnight hour)`);
check(read(0, 0) === "Midnight, 00:00" && read(23, 30) === "Midnight, 23:30", "the hour either side of 00:00 is Midnight");
check(read(12, 0) === "Noon, 12:00" && read(6, 0) === "Sunrise, 06:00", "noon is 12:00, sunrise 06:00");

// the word changes exactly where the digits say, all day (every minute: the digits of the minute and the word of its band never disagree)
const edges = {Sunrise: 6, Morning: 7, Noon: 11, Afternoon: 14, Sunset: 17.5, Dusk: 18.5, Evening: 19.5, Midnight: 23, Night: 25, "Before dawn": 28};
let bad = 0;
for (let minute = 0; minute < 24 * 60; minute++) {
  const hour = 6 + minute / 60, word = skyLabel(todOf(hour));
  const from = edges[word], reading = hour < from ? hour + 24 : hour, until = Object.values(edges).filter(e => e > from).sort((a, b) => a - b)[0] ?? 30;
  if (!(reading >= from - 1e-6 && reading < until + 1e-6)) bad++;
}
check(bad === 0, `all 1440 minutes read a word whose hours hold the minute (${bad} do not)`);

// the date turns at 00:00
check(MIDNIGHT_TIME === todOf(0), "MIDNIGHT_TIME is the time of day of 00:00");
check(displayDay(1200, START_TIME) === 1200, "at the world's start (08:24) the date is the sim's day");
check(displayDay(1200, todOf(23, 59)) === 1200 && displayDay(1200, todOf(0, 0)) === 1201, "the date turns at 00:00, not before");
check(displayDay(1200, todOf(7, 0)) === 1201, "07:00 the next morning: the date is the next day (the sim's day is still the first)");
check(displayDay(1201, todOf(8, 25)) === 1201, "when the sim's day turns (08:24) the date does not turn again");
check(calendar(displayDay(1200, todOf(1, 0)), 12).dayOfYear === calendar(1201, 12).dayOfYear, "so Spring day 1 reads Spring day 2 from 00:00");
console.log(failed ? `${failed} FAILED` : "all frontier clock words checks pass");
process.exit(failed ? 1 : 0);
