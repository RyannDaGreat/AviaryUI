/**
 * The crew of the Hesper as residents (vast/residents.js has the data contract): names, jobs, tunics by section, routines by shift, lines,
 * and three walkers on rounds. Pure: made from the shared model's room spots and the site's position, so the same person stands at the
 * same console every visit.
 */
import {SAUCER, HULL_DECKS, ENGINE, HANGAR} from "./layout.js";

/** Tunic colours by section: command (plum), operations (amber), science (sage). */
export const TUNICS = {command: "#6e4a8e", operations: "#c8842c", science: "#5e8c5a"};
/** Routines by shift (time of day: 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight; a row may wrap past 1). */
const SHIFTS = {
  day: [[0.0, 0.2, "work", "work"], [0.2, 0.27, "eat", "eat"], [0.27, 0.48, "work", "work"], [0.48, 0.56, "eat", "eat"], [0.56, 0.64, "rest", "rest"], [0.64, 1.0, "home", "sleep"]],
  night: [[0.5, 0.95, "work", "work"], [0.95, 1.02, "eat", "eat"], [0.02, 0.4, "home", "sleep"], [0.4, 0.5, "rest", "rest"]],
};
/** Walkers: laps of their round per day. A day is 720 s (game.js DAY_SECONDS); a lap count near length / 1.4 per 720 s walks at an easy pace. */
const LAPS = {ring: 21, outer: 4, keel: 12};

/** Lines by section and act; every member also has their own line. Plain, short, about the work. */
const LINES = {
  command: {work: ["Course holds. The land below drifts by at a walking pace.", "We keep station over the survey line until the maps agree.", "If that panel light goes amber, tell me. It never has."],
    eat: ["Same soup every day. That is the point of soup.", "Eat while you can. Survey days run long."],
    sleep: ["Mm. Off watch. Ask the night crew.", "Let me sleep. The ship knows the way."],
    rest: ["Been down to the Lantern? Stand on the glass floor."]},
  operations: {work: ["The drive is happy. Listen: that hum is a happy hum.", "Every plate on this ship has a number. I touched most.", "Hands off the core rail. It is warm for a reason."],
    eat: ["Second helping. Engineering burns it off.", "Cook says the bread is from the station garden. I believe him."],
    sleep: ["Wake me if the hum changes pitch. Only then.", "Night. Mind the ladder on your way out."],
    rest: ["Best seat on the ship: the deck two hangar window. Tell nobody."]},
  science: {work: ["Every pass we map a strip of land four hundred cells wide.", "The ground below has more rivers than the old charts say.", "We sample the air at three heights. Rain at all three."],
    eat: ["I eat at my desk. The mess is for finishers.", "Pass the salt. And the chart, if you are near it."],
    sleep: ["Dreaming in contour lines again.", "Shh. Tomorrow we cross the big river."],
    rest: ["From the Lantern you can count the villages. I got to eleven."]},
};

/** The crew: [name, job, section, room type of their work, shift, own line]. Work spots are taken in order from the rooms of that type. */
const ROSTER = [
  ["Odile Marr", "Captain", "command", "bridge", "day", "She is a good ship. Be kind and she carries you anywhere."],
  ["Tavi Okonkwo", "First Officer", "command", "bridge", "day", "If the captain sleeps, the ship is mine. Mostly paperwork."],
  ["Pell Arkady", "Helm", "command", "bridge", "day", "I can turn her in her own length. Nobody asks."],
  ["Jun Seo-rin", "Course Plotter", "command", "bridge", "day", "Every line on my chart is a day of flying."],
  ["Mira Halvorsen", "Watch Officer", "command", "bridge", "day", "The side panels show every deck. All green."],
  ["Bram Ostrander", "Signals", "command", "bridge", "day", "The station below calls twice a day: all well."],
  ["Iker Vos", "Night Helm", "command", "bridge", "night", "Nights are quiet up here. You can hear the drive breathe."],
  ["Sabeth Lunn", "Night Watch", "command", "bridge", "night", "Night land is dark with little lights, like fireflies on a pond."],
  ["Nell Quist", "Beam Operator", "command", "beam", "day", "Step on the pad and hold still. Down and up, one step."],
  ["Ruth Kessane", "Chief Engineer", "operations", "engineering", "day", "That core ran nine years without a hiccup. Knock on hull."],
  ["Dov Amari", "Drive Technician", "operations", "engineering", "day", "I tune the drive by ear. The gauges just agree with me."],
  ["Lio Brandt", "Drive Technician", "operations", "engineering", "day", "Up on the gallery you can feel the core warm your face."],
  ["Hana Pirelli", "Power Technician", "operations", "engineering", "day", "Every light on this ship is fed from that column. Every one."],
  ["Teodor Wynn", "Plate Fitter", "operations", "engineering", "day", "Hull plates, deck plates, plates for dinner. I fit them all."],
  ["Esme Ndiaye", "Night Engineer", "operations", "engineering", "night", "Night shift in engineering: one cup of tea, one core, one me."],
  ["Kasimir Holt", "Night Engineer", "operations", "engineering", "night", "If you cannot sleep, the hum helps. Sit on the gallery."],
  ["Ayla Mendes", "Hangar Chief", "operations", "hangar", "day", "The shuttle is fuelled and polished. Nobody has ordered it out."],
  ["Rafe Calder", "Shuttle Pilot", "operations", "shuttle", "day", "Want to sit in the pilot seat? Go on. Touch nothing."],
  ["Gus Pemberton", "Cook", "operations", "mess", "day", "Soup at noon, stew at sunset. Ask me about the bread."],
  ["Lotte Brann", "Mess Hand", "operations", "mess", "day", "Wipe the table, set the table, wipe the table again."],
  ["Kit Marlowe", "Stores Keeper", "operations", "stores", "day", "Two hundred shelves and I know what is on every one."],
  ["Ines Varga", "Science Officer", "science", "bridge", "day", "We map the land, and look at it properly while we do."],
  ["Oren Feld", "Surveyor", "science", "survey", "day", "The map table shows today's strip. Tomorrow, the next."],
  ["Priya Lal", "Surveyor", "science", "survey", "day", "I name the hills we chart. Small ones get the best names."],
  ["Tomasz Wilk", "Soil Chemist", "science", "lab", "day", "Every soil sample tells me where water went. Ask me about clay."],
  ["Yusra Haddad", "Lab Technician", "science", "lab", "day", "Gloves on, gloves off, gloves on. That is the job."],
  ["Abel Sorensen", "Doctor", "science", "sick", "day", "Mostly bumped heads from the ladders. Duck at the hatches."],
  ["Wren Talbot", "Workshop Hand", "science", "workshop", "day", "If it breaks, it comes to me. Mine do not break."],
];

/** The walkers: [name, job, section, round, own line]. */
const WALKERS = [
  ["Corin Hale", "Deck Watch", "command", "ring", "Round the ladder well I go. Every door says hello."],
  ["Fen Ober", "Deck Walker", "operations", "keel", "Bow to stern and back. I count rivets so you need not."],
  ["Mae Ellery", "Science Runner", "science", "outer", "Samples from lab to survey room. The long way, for the steps."],
];

/**
 * Pure function. A point along a closed path (or a there-and-back line) at a share 0..1 of one lap, with the walking yaw (0 looks -z).
 *
 * @param {number[][]} pts - [x, y, z] corners
 * @param {number} s - share of the lap
 * @returns {number[]} [x, y, z, yaw]
 * @example along([[0, 0, 0], [10, 0, 0]], 0.25) // [5, 0, 0, -1.5707963267948966]
 */
export function along(pts, s) {
  const legs = pts.map((p, i) => [p, pts[(i + 1) % pts.length]]), lens = legs.map(([a, b]) => Math.hypot(b[0] - a[0], b[2] - a[2]));
  let d = (((s % 1) + 1) % 1) * lens.reduce((a, b) => a + b, 0);
  for (let i = 0; i < legs.length; i++) {
    if (d > lens[i] && i < legs.length - 1) { d -= lens[i]; continue; }
    const [a, b] = legs[i], t = lens[i] ? d / lens[i] : 0, dx = b[0] - a[0], dz = b[2] - a[2];
    return [a[0] + dx * t, a[1], a[2] + dz * t, Math.atan2(-dx, -dz)];
  }
  throw new Error("along: empty path");
}

/**
 * Pure function. The rounds of the walkers in model cells (feet height): a square round the saucer's ladder well on the main deck, a big
 * square on the lowest saucer deck, and the lower corridor of the secondary hull from engineering to the hangar and back.
 *
 * @example ROUNDS.ring.length // 4
 */
export const ROUNDS = (() => {
  const cv = SAUCER.cv, d2 = SAUCER.decks[1].f + 1, d3 = SAUCER.decks[0].f + 1, s3 = HULL_DECKS[0].f + 1, ring = 6, outer = 30;
  return {
    ring: [[-ring, d2, cv - ring], [ring, d2, cv - ring], [ring, d2, cv + ring], [-ring, d2, cv + ring]],
    outer: [[-outer, d3, cv - outer], [outer, d3, cv - outer], [outer, d3, cv + outer], [-outer, d3, cv + outer]],
    keel: [[0, s3, ENGINE.v1 + 1], [0, s3, HANGAR.v0 - 1]],
  };
})();

/**
 * Pure function. The crew of a site as residents (world cells).
 *
 * @param {{x: number, z: number, keel: number}} site
 * @param {object[]} rooms - the model's rooms (model.js)
 * @returns {object[]} residents (vast/residents.js)
 */
export function crewOf(site, rooms) {
  const world = ([u, h, v]) => [site.x + u, site.keel + h, site.z + v];
  const pool = (types, name) => rooms.filter(r => types.includes(r.type)).flatMap(r => r.spots?.[name] ?? []);
  const take = (list, i, what) => { if (!list.length) throw new Error(`ship crew: no ${what} spots`); return world(list[i % list.length]); };
  // the captain (first on the roster) sleeps in her own cabin
  const homes = [...pool(["captain"], "home"), ...pool(["cabin", "bunks"], "home")], eats = pool(["mess"], "eat"), rests = pool(["lounge", "lantern"], "rest");
  const worked = new Map(), out = [];
  ROSTER.forEach(([name, job, section, room, shift, own], i) => {
    const spots = pool([room], room === "bridge" && i === 0 ? "captain" : "work"), n = worked.get(room) ?? 0;
    if (!(room === "bridge" && i === 0)) worked.set(room, n + 1);
    const lines = LINES[section];
    out.push({id: `hesper:${i}`, name, job, tunic: TUNICS[section], routine: SHIFTS[shift],
      spots: {work: take(spots, room === "bridge" && i === 0 ? 0 : n, `${room} work`), home: take(homes, i, "home"), eat: take(eats, i, "eat"), rest: take(rests, i, "rest")},
      lines: {...lines, any: [own]}});
  });
  WALKERS.forEach(([name, job, section, round, own], i) => {
    const pts = ROUNDS[round].map(world), home = pts[0];
    out.push({id: `hesper:w${i}`, name, job, tunic: TUNICS[section], routine: [], spots: {home}, lines: {rest: LINES[section].work, any: [own]}, // a walker's act is "rest" (no routine)
      path: t => { const [x, y, z, yaw] = along(pts, t * LAPS[round]); return [x + 0.5, y, z + 0.5, yaw]; }}); // the middle of the corridor cell
  });
  return out;
}
