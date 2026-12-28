/**
 * The people of Downhold (loaded with the runtime, not in the main bundle): who works on each floor band, their names, tunics, daily
 * routines and what they say, the porters who walk the stair, and the notes people left. `residentsOf(site)` turns the spots the floor
 * plans mark (plan.js: beds, benches, machines) into residents in the data shape of vast/residents.js. All of it is a pure function of
 * the site, so the same person stands at the same machine every visit.
 */
import {hash3, rng} from "../../noise.js";
import {PITCH, FLOORS, floorTop, stairPoint} from "./shape.js";
import {BANDS, bandOf, groupPlan, groupStart} from "./plan.js";

/** Most people per work floor, and per home floor who stay home (the rest of a home floor's beds belong to the workers of other floors). */
const WORKERS_PER_FLOOR = 3, STAY_HOME = 2;
/** Porters on the stair: how many, the floors each one covers (a stretch of the stair), and how far apart their stretches start. */
const PORTERS = 7, PORTER_FLOORS = 10, PORTER_SPACING = 19;
/** A porter's day (time of day): walks down, stops at the bottom of the stretch, walks back up, rests at the top through the night. */
const DOWN = [0.02, 0.3], UP = [0.36, 0.64];
const SALT = 23112;

/** Shifts: rows [from, to, spot, act] of the time of day (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight). */
const DAY = [[0, 0.22, "work", "work"], [0.22, 0.28, "eat", "eat"], [0.28, 0.47, "work", "work"], [0.47, 0.55, "home", "rest"], [0.55, 0.6, "eat", "eat"], [0.6, 1, "home", "sleep"]];
const NIGHT = [[0, 0.3, "home", "sleep"], [0.3, 0.36, "eat", "eat"], [0.36, 0.7, "work", "work"], [0.7, 0.76, "eat", "eat"], [0.76, 1, "work", "work"]];
const HOMEBODY = [[0, 0.2, "work", "work"], [0.2, 0.3, "eat", "eat"], [0.3, 0.55, "work", "work"], [0.55, 0.62, "eat", "eat"], [0.62, 1, "home", "sleep"]];

/** What anybody says while eating, resting or asleep. */
const ANY_LINES = {
  eat: ["Bean stew again. I like bean stew.", "Sit if you want. The bench is long.", "Eat slow. Nobody down here is in a hurry."],
  rest: ["My feet have done their share today.", "Evening is the best hour. The stair goes quiet."],
  sleep: ["Mm. Not now. Morning.", "The lamps are low. Go to bed, stranger.", "Shh. The little ones just went down."],
};

/**
 * Jobs by band id: [job, tunic, work lines, night shift]. Tunics keep one colour per kind of work (the farm floors green, the works blue,
 * the engines rust), so a crowd on the stair reads at a glance.
 */
const JOBS = {
  hatch: [["gatekeeper", "#5d6670", ["Nobody goes up without a reason. Do you have one?", "That door outweighs the two of us. I oil the hinges."], true]],
  skylight: [["skylight keeper", "#c9b458", ["Stand in the light a moment. It came a long way.", "I wipe the glass every morning. Dust falls in from the top."]]],
  council: [["steward", "#7a2f2f", ["The bell rings twice for council. Not in a week.", "Every floor wants more lamps. There are only so many lamps."]],
    ["clerk", "#8a5a5a", ["Births, weddings, broken pumps. I write all of it down.", "If it is not in the ledger, it did not happen."]]],
  ledger: [["record keeper", "#8a5a5a", ["These shelves hold every name since the first day.", "Mind the dust. Some of these pages are older than the stair."]]],
  exchange: [["stall keeper", "#b0703a", ["Thread, nails, soap. Two coins for the soap.", "I will trade you a candle for a story from up top."]],
    ["cook", "#e0d6c0", ["Stew is on. It is mostly beans and hope.", "Do not touch the big pot. It bites."]]],
  greens: [["farmer", "#4f7a3a", ["The wheat likes the lamps on the left better. Nobody knows why.", "Mind the rows. I just turned that soil."]],
    ["seed keeper", "#3e6430", ["Every seed in the vault is counted twice a year.", "If the crops ever fail, we start again from that room."]],
    ["lamp tender", "#5e8a40", ["Twelve hours on, twelve off. Plants need their night too.", "When a lamp flickers, the cabbages sulk."], true]],
  school: [["teacher", "#3f5f8a", ["Today: how the air gets down to floor ninety. Sit up straight.", "Two hundred steps a day keep the legs strong."]],
    ["pupil", "#7f9fc8", ["Teacher says the sky is bigger than the whole stair. Ha.", "I counted the floors once. I lost count at sixty."]]],
  mending: [["nurse", "#e8e8e8", ["Sit. Let me see that knee. Stairs again?", "Most of what I mend is ankles. Mind the steps."]],
    ["healer", "#d0d8d8", ["We have bandages, tea and patience. Mostly patience.", "Rest here as long as you need."]]],
  water: [["pump keeper", "#3b6e8f", ["If this needle drops, half the floors go thirsty.", "Water seeps from the rock, through filters, into tanks."]],
    ["pipe fitter", "#2f5a78", ["Every pipe in this place has a name. That one is Grumble.", "A drip today is a flood next year."]]],
  bellows: [["fan tender", "#4a8080", ["Feel that draft? That is the whole city breathing.", "The fans never stop. If they stop, run up and shout."], true]],
  benches: [["smith", "#7a5230", ["Hinges, hooks, stair bolts. The stair alone keeps me busy.", "Hot iron. Stand back a step."]],
    ["carpenter", "#8f6a3a", ["Wood is dear down here. We use every scrap twice.", "That table? Mine. Built it from three old crates."]],
    ["glazier", "#9a8a6a", ["Glass for the lamps, glass for the tanks. Careful where you step.", "Clear glass is hard. Sand from the deep floors comes out grey."]]],
  engines: [["engineer", "#a0522d", ["Listen. Hear that hum? That is a happy engine.", "The cores run hot. Never touch the glass."]],
    ["stoker", "#8a4020", ["Keep the cores fed and the lamps stay lit.", "Somebody has to stand by the big wheel. Today it is me."], true]],
  root: [["archivist", "#6a5a7a", ["Few people walk all the way down. Welcome to the Root.", "The first folk wrote it all down. Read slowly."]]],
};
JOBS.lowgreens = JOBS.greens;
/** People of the home floors who stay at home by day. */
const HOME_JOBS = [["elder", "#8a8070", ["I have walked this stair up and down for seventy years.", "When I was small, the market was two floors higher."]],
  ["child", "#c87850", ["Race you to the next landing!", "I found a note under a bunk. A shopping list."]],
  ["tailor", "#6a7a5a", ["Patch it twice, then patch the patch.", "Wool is precious. So is thread. So are buttons."]],
  ["cook", "#e0d6c0", ["Supper is soup. Breakfast was soup. You see where this is going.", "Bring your own bowl next time."]]];
const PORTER = ["porter", "#b08850", ["Coming through! Keep to the rail side, please.", "Ten floors down, ten floors up. Every day.", "Flour going down, broken pots coming up."]];

/** First names and family names (made up for Downhold). */
const FIRST = ["Ama", "Bryn", "Cass", "Dov", "Edda", "Fen", "Gil", "Hale", "Ines", "Jory", "Kit", "Lio", "Mave", "Nell", "Odo", "Pim", "Quill", "Rhea",
  "Tam", "Ulla", "Vesk", "Wren", "Yara", "Zeb", "Orla", "Bram", "Tilde", "Corin", "Ebba", "Fitch", "Ansel", "Brisk", "Dagny", "Elm", "Hob", "Ivo"];
const FAMILY = ["Ashdown", "Brack", "Cobb", "Dunmore", "Fallow", "Gage", "Hearth", "Kettle", "Lantry", "Marlow", "Pell", "Quarry", "Rook", "Tanner",
  "Underhill", "Vane", "Wick", "Yew", "Coldwell", "Rivet"];

/** The notes people left (silo_note blocks): each note shows one of these, picked by its position. */
export const NOTES = [
  "Milk tokens: 3. Thread: 1 spool. Do NOT forget the lamp oil this time.",
  "To whoever took my good spoon: I know it was you, Pim.",
  "Floor 61 wash room is out of soap again. Bring your own until the Exchange restocks.",
  "Fan 3 on the Bellows rattles at night. Not broken. Just old. Like me.",
  "Dear Wren, my legs are tired of stairs. Meet me halfway. Floor 70?",
  "Lost: one grey mitten, left hand. Last seen near the canteen.",
  "Reminder: the stair is for walking. No sliding on the rails. That means you.",
  "Seed count this spring: wheat good, cabbage good, sunflowers very bad. Too little light.",
  "The skylight was blue today. Really blue. Go up and look if you get the chance.",
  "Choir practice on the landing of floor 40, after supper. Bring your loudest voice.",
  "Whoever fixed the drip in our flat: thank you. We sleep again.",
  "Bring back the ledger you borrowed. The record keeper is starting to sigh.",
];
/** The notes in the Root, read in order of where they lie (archive, first pump, vault, wall of names). */
export const ROOT_NOTES = [
  "We dug this hole to wait out the bad years. Keep the lamps lit, keep the seeds dry, and keep each other.",
  "This pump lifted the first water. It still turns, if you are patient with it.",
  "What we could not carry back up, we left here. Take what you need. Leave the rest for the next one down.",
  "These are the names of the ones who dug. Say one out loud before you climb back up.",
];

/** Pure function. A name from a uint32. @example nameOf(0) // "Ama Ashdown" */
export const nameOf = h => `${FIRST[h % FIRST.length]} ${FAMILY[Math.floor(h / FIRST.length) % FAMILY.length]}`;

/**
 * Pure function. The marks of one floor: the spots its plan marks, as world feet cells [x, y, z] by kind.
 *
 * @param {object} site @param {number} n - floor
 * @returns {{home: number[][], eat: number[][], work: number[][]}}
 */
export function floorMarks(site, n) {
  const a = groupStart(n), g = bandOf(a).group, p = groupPlan(site, a, false), y0 = floorTop(site.t0, a + g - 1), lo = (a + g - 1 - n) * PITCH;
  const out = {home: [], eat: [], work: []};
  for (const m of p.marks) if (m.r >= lo && m.r < lo + PITCH) out[m.kind].push([site.x + m.dx, y0 + m.r, site.z + m.dz]);
  return out;
}

/** Pure function. The nearest home floor to floor n (home bands: Highrow, Midrow, Lowrow). @example nearestHome(30) // 21 */
export function nearestHome(n) {
  for (let d = 0; d < FLOORS; d++) for (const m of [n - d, n + d]) if (m >= 0 && m < FLOORS && bandOf(m).home) return m;
  throw new Error("silo: no home floor");
}

/**
 * Pure function. A porter's path: walks down PORTER_FLOORS floors from `top` in the morning, back up in the afternoon, waits at the top.
 *
 * @param {object} site @param {number} top - first floor of the stretch
 * @returns {(t: number) => number[]} time of day -> [x, y, z, yaw] (feet)
 */
function porterPath(site, top) {
  const turns = PORTER_FLOORS * 2 * Math.PI, at = (phi, dir) => { const s = stairPoint(site.t0, top, phi, dir); return [site.x + s.dx, s.y, site.z + s.dz, s.yaw]; };
  return t => {
    if (t >= DOWN[0] && t < DOWN[1]) return at((t - DOWN[0]) / (DOWN[1] - DOWN[0]) * turns, 1);
    if (t >= DOWN[1] && t < UP[0]) return at(turns, 1);
    if (t >= UP[0] && t < UP[1]) return at((1 - (t - UP[0]) / (UP[1] - UP[0])) * turns, -1);
    return at(0, -1);
  };
}

/**
 * Pure function. A resident (vast/residents.js data shape).
 */
function person(site, key, [job, tunic, work, night], spots, routine, h) {
  return {id: `silo:${site.x},${site.z}:${key}`, name: nameOf(h), job, tunic, spots, routine: routine ?? (night ? NIGHT : DAY), lines: {...ANY_LINES, work}};
}

/**
 * Pure function. Every resident of a site: up to WORKERS_PER_FLOOR on each work floor (sleeping on the nearest home floor), STAY_HOME on
 * each home floor, and the porters of the stair. Each resident also gets `floors`: the floors of its spots (for the runtime's nearness test).
 *
 * @param {object} site - a SILO site
 * @returns {object[]}
 */
export function residentsOf(site) {
  const marks = new Map(), marksOf = n => { if (!marks.has(n)) marks.set(n, floorMarks(site, n)); return marks.get(n); };
  const out = [];
  for (let n = 0; n < FLOORS; n++) {
    const band = bandOf(n), m = marksOf(n), rnd = rng(hash3(site.seed, n, SALT, 1));
    if (band.home) {
      for (let i = 0; i < Math.min(STAY_HOME, m.home.length); i++) {
        const home = m.home[Math.floor(rnd() * m.home.length)], h = hash3(site.seed, n, i, SALT);
        out.push(person(site, `${n}:h${i}`, HOME_JOBS[h % HOME_JOBS.length], {home, work: m.eat[i % m.eat.length] ?? home, eat: m.eat[(i + 1) % m.eat.length] ?? home}, HOMEBODY, h));
      }
      continue;
    }
    const jobs = JOBS[band.id], beds = marksOf(nearestHome(n)), work = m.work.slice();
    for (let i = 0; i < WORKERS_PER_FLOOR && work.length; i++) {
      const spot = work.splice(Math.floor(rnd() * work.length), 1)[0], h = hash3(site.seed, n, i + 100, SALT);
      const home = beds.home[(n * 3 + i) % beds.home.length], eat = beds.eat[(n + i) % beds.eat.length] ?? home;
      out.push(person(site, `${n}:w${i}`, jobs[i % jobs.length], {home, work: spot, eat}, null, h));
    }
  }
  for (let k = 0; k < PORTERS; k++) {
    const top = 2 + k * PORTER_SPACING, r = person(site, `p${k}`, [PORTER[0], PORTER[1], PORTER[2]], {}, [], hash3(site.seed, k, SALT, 2));
    r.path = porterPath(site, top); r.spots.home = r.path(0); r.lines.rest = ["My knees know every step by name."];
    out.push(r);
  }
  return out;
}

/** Pure function. Whether every band has jobs or is a home band (checked by the test). @example bandsStaffed() // true */
export const bandsStaffed = () => BANDS.every(b => b.home || JOBS[b.id]?.length);
