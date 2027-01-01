/**
 * What the Frontier's residents do with their hands. Each job, and each part of the day, has an activity: an animation of the figure with a
 * prop in hand (a scythe, an axe, a pick, a rod, a book) and, where the tool touches the work, a sound and a puff. The game's own gnome work
 * poses (occupations/poses.js) are used where they exist; the acts it lacks (reap, sow, chop, saw, guard, read, rest, talk) are made here.
 * Every pairing, timing and prop shape here is invented, not approved by owner.
 *
 * Glossary: act = the name of one animation (a poses.js act or one made here); cycle = seconds after which an act repeats; contact = the
 * moment a tool touches the work (sound and puff); prop = a tool or good drawn as a few boxes on a hand.
 */
import * as THREE from "three";
import {poseOf, applyPose, contactsBetween, sinkTo} from "../../occupations/poses.js";
import {sitOver} from "./evening.js";
import {levelAt} from "./lightread.js";
import {ensureGear, boxGroup, aimLine, TOOLS} from "../../occupations/gear.js";
import {hash01, legAt} from "./schedule.js";
import {calendar} from "./calendar.js";
import {JOB_GOOD} from "./goods.js";
import {showActOf, PLAYS_DOING} from "./performances.js";
import {WET_WORK_PACE} from "./shelter.js";
import {CatchFx} from "./catchfx.js";
import {KitchenBeds} from "./cookfx.js";
import {MealFx} from "./mealfx.js";
import {BITE_VOLUME} from "./meals/mealpose.js";
import {CAST_SECONDS} from "./workrounds.js";
import {fishLevelOf} from "./sites.js";
import {SCENE_POSES, SCENE_PROPS_FOR, SCENE_CYCLE, TORCH_PROP} from "./scenes/acts.js";
import {WORK_CYCLE, WORK_PROPS_FOR, WORK_POSES, WORK_TURN, WORK_CONTACTS, WORK_FX} from "./workacts.js";
import {HUNT_CYCLE, HUNT_PROPS, HUNT_MOUNT, HUNT_PROPS_FOR, HUNT_POSES, HUNT_DOING_ACT, HUNT_CARRY_ARMS, HUNT_TURN} from "./huntacts.js";
import {MEND_CYCLE, MEND_PROPS_FOR, MEND_CONTACTS, MEND_FX, MEND_POSES} from "./mendacts.js";

/** Seconds one pass of each act lasts; the act repeats after it (the figure's pose is a function of time into the cycle). */
/** The dance: steps per cycle, the stride of the legs (radians) and the hop (blocks) of each step (invented, not approved by owner). */
const DANCE_STEPS = 2, DANCE_STRIDE = 0.5, DANCE_HOP = 0.15;
/** How far the head is thrown back (radians, negative = up) to watch the shells; the same as the home world's fireworks crowd (finds/festive/fireworks.js LOOK_UP). */
const LOOK_UP = -0.8;
export const CYCLE = {hammer: 1.2, pound: 1.2, mine: 20, write: 4, cast: CAST_SECONDS, bake: 6, plant: 5, hand: 4, tidy: 6.4, eat: 3.5, play_lute: 4, stir: 4, repair: 8,
  reap: 3.6, offer: 4, sow: 4.2, chop: 3.2, saw: 2.4, guard: 12, read: 20, rest: 30, talk: 6, idle: 12, sing: 80, play_accordion: 80, sleep: 12, play: 3.2, bucket: 2.4, dig_bait: 5.5, dance: 3.2, watch_sky: 6};
Object.assign(CYCLE, WORK_CYCLE); // the work acts of workacts.js (woodcutters, miners)
/** Acts of the game's own poses (poses.js `poseOf`); the others are posed here. */
const GAME_ACTS = new Set(["mine", "plant", "hand", "tidy", "eat", "repair", "sing", "play_accordion", "cast"]);
/** Game tools (gear.js TOOLS) each act shows, and the goods (GOODS keys) it may carry; props made here are in PROPS. */
const GAME_TOOLS = {repair: ["wrench"], play_accordion: ["accordion"], cast: ["rod"]};
/** Blocks from the shoulder pivot to the hand's grip, as gear.js HAND (the tool hangs there on the right arm). */
const HAND = [0, -0.34, -0.02];

/**
 * Props made here: boxes {size: [w, h, d], at: [x, y, z], hex} in blocks, hanging from the right hand along its -y (like gear.js TOOLS).
 * A held scythe has a long handle and a blade that sweeps to one side; the spear stands above the hand.
 */
export const PROPS = {
  scythe: [{size: [0.04, 1.1, 0.04], at: [0, -0.5, 0], hex: "#8a6a3a"}, {size: [0.07, 0.07, 0.07], at: [0.07, -0.35, 0], hex: "#6a4a2a"}, {size: [0.9, 0.06, 0.22], at: [0.45, -1.05, 0], hex: "#e4e8f0"}, {size: [0.14, 0.06, 0.22], at: [0.95, -1.12, 0], hex: "#e4e8f0"}, {size: [0.1, 0.06, 0.22], at: [1.05, -1.2, 0], hex: "#e4e8f0"}],
  axe: [{size: [0.045, 0.62, 0.045], at: [0, -0.28, 0], hex: "#7a5a34"}, {size: [0.22, 0.17, 0.06], at: [0.1, -0.58, 0], hex: "#9aa0a8"}, {size: [0.05, 0.17, 0.06], at: [0.22, -0.58, 0], hex: "#d0d4da"}],
  saw: [{size: [0.07, 0.12, 0.07], at: [0, -0.04, 0], hex: "#7a5a34"}, {size: [0.02, 0.7, 0.16], at: [0, -0.45, 0], hex: "#c8ccd4"}, {size: [0.03, 0.7, 0.03], at: [0, -0.45, 0.09], hex: "#6a6e78"}],
  spear: [{size: [0.04, 1.7, 0.04], at: [0, 0.45, 0], hex: "#7a5a34"}, {size: [0.07, 0.22, 0.04], at: [0, 1.38, 0], hex: "#d0d4da"}, {size: [0.16, 0.05, 0.04], at: [0, 1.25, 0], hex: "#b04a3a"}],
  seedbag: [{size: [0.3, 0.36, 0.2], at: [0, 0, 0], hex: "#c8a860"}, {size: [0.32, 0.06, 0.22], at: [0, 0.2, 0], hex: "#8a6a34"}, {size: [0.2, 0.05, 0.12], at: [0, 0.25, 0], hex: "#e8c84a"}],
  bucket: [{size: [0.22, 0.2, 0.22], at: [0, -0.12, 0], hex: "#5a7a9a"}, {size: [0.26, 0.03, 0.26], at: [0, -0.02, 0], hex: "#8a8f98"}],
  // The sledge hammer (road crews, builders, the smith): a long handle with a pale grip, a broad light steel head with dark end caps. Box 1 is the head (tests aim its lowest point at the work: its bottom stays at -0.78 as before).
  // It was a dark 0.3 by 0.2 block on a 0.05 handle that read as a loaf of bread at a few blocks. Sizes and colours invented, not approved by owner.
  bighammer: [{size: [0.07, 0.82, 0.07], at: [0, -0.37, 0], hex: "#8a5a2a"}, {size: [0.52, 0.26, 0.26], at: [0, -0.65, 0], hex: "#c8ccd4"}, {size: [0.07, 0.3, 0.3], at: [0.275, -0.65, 0], hex: "#3a3e48"}, {size: [0.07, 0.3, 0.3], at: [-0.275, -0.65, 0], hex: "#3a3e48"}, {size: [0.1, 0.22, 0.1], at: [0, -0.05, 0], hex: "#e0c088"}],
  anvil: [{size: [0.3, 0.3, 0.3], at: [0, -0.15, 0], hex: "#3a3e46"}, {size: [0.7, 0.12, 0.26], at: [0, 0.06, 0], hex: "#5a5e68"}, {size: [0.3, 0.06, 0.1], at: [0.05, 0.14, 0], hex: "#ff8a2a"}],
  oven: [{size: [0.9, 0.7, 0.5], at: [0, 0, 0], hex: "#a8502a"}, {size: [0.5, 0.3, 0.06], at: [0, -0.05, -0.27], hex: "#ff8a2a"}, {size: [0.9, 0.08, 0.52], at: [0, 0.38, 0], hex: "#6a2a14"}],
  peel2: [{size: [0.04, 0.9, 0.04], at: [0, -0.45, 0], hex: "#8a6a3a"}, {size: [0.34, 0.5, 0.03], at: [0, -1.0, 0], hex: "#b89a62"}, {size: [0.12, 0.2, 0.1], at: [-0.08, -1.0, 0.05], hex: "#d8a050"}, {size: [0.12, 0.2, 0.1], at: [0.08, -1.0, 0.05], hex: "#c8903c"}],
  pot: [{size: [0.45, 0.35, 0.45], at: [0, -0.2, 0], hex: "#2a2a30"}, {size: [0.58, 0.3, 0.58], at: [0, 0.1, 0], hex: "#3a3a44"}, {size: [0.66, 0.06, 0.66], at: [0, 0.28, 0], hex: "#5a5a66"}, {size: [0.5, 0.03, 0.5], at: [0, 0.3, 0], hex: "#6ad060"}, {size: [0.1, 0.18, 0.1], at: [0, 0.45, 0], hex: "#f4f4f4"}, {size: [0.12, 0.2, 0.12], at: [0.1, 0.7, 0.05], hex: "#e8e8e8"}, {size: [0.14, 0.2, 0.14], at: [0, 0.95, 0], hex: "#dcdcdc"}, {size: [0.8, 0.12, 0.12], at: [0, -0.45, 0], hex: "#ff8a2a"}, {size: [0.12, 0.12, 0.8], at: [0, -0.45, 0], hex: "#c84a1a"}],
  lute: [{size: [0.38, 0.38, 0.1], at: [0, 0, 0], hex: "#b8782e"}, {size: [0.13, 0.13, 0.02], at: [0, 0, -0.06], hex: "#2a1808"}, {size: [0.65, 0.07, 0.07], at: [0.5, 0.1, 0], hex: "#6a4420"}, {size: [0.14, 0.16, 0.08], at: [0.88, 0.1, 0], hex: "#3a2210"}],
  desk: [{size: [0.8, 0.5, 0.45], at: [0, 0, 0], hex: "#7a5a34"}, {size: [0.7, 0.04, 0.42], at: [0, 0.27, 0], hex: "#ffffff"}, {size: [0.4, 0.02, 0.02], at: [0, 0.3, -0.1], hex: "#303040"}, {size: [0.4, 0.02, 0.02], at: [0, 0.3, 0.02], hex: "#303040"}, {size: [0.12, 0.14, 0.12], at: [0.32, 0.34, 0.14], hex: "#202030"}],
  quill: [{size: [0.025, 0.5, 0.025], at: [0, -0.25, 0], hex: "#f0f0f0"}, {size: [0.14, 0.4, 0.03], at: [0, 0.2, 0], hex: "#ffffff"}, {size: [0.05, 0.1, 0.05], at: [0, -0.52, 0], hex: "#202030"}],
  wheat: [...[-0.4, -0.15, 0.1, 0.35].flatMap(x => [-0.3, 0, 0.3].map(z => ({size: [0.08, 0.7, 0.08], at: [x, 0, z], hex: "#e0b83a"}))), ...[-0.4, -0.15, 0.1, 0.35].flatMap(x => [-0.3, 0, 0.3].map(z => ({size: [0.18, 0.2, 0.18], at: [x, 0.42, z], hex: "#f4d466"})))],
  paddle: [{size: [0.04, 1.0, 0.04], at: [0, -0.4, 0], hex: "#8a6a3a"}, {size: [0.16, 0.22, 0.03], at: [0, -0.95, 0], hex: "#a88a5a"}],
  pickaxe: [{size: [0.045, 0.9, 0.045], at: [0, -0.4, 0], hex: "#7a5a34"}, {size: [0.7, 0.08, 0.08], at: [0, -0.85, 0], hex: "#8a8f98"}, {size: [0.08, 0.14, 0.08], at: [0.38, -0.8, 0], hex: "#b8bcc4"}, {size: [0.08, 0.14, 0.08], at: [-0.38, -0.8, 0], hex: "#b8bcc4"}],
  log: [{size: [0.8, 0.28, 0.28], at: [0, 0, 0], hex: "#7a5028"}, {size: [0.04, 0.22, 0.22], at: [0.41, 0, 0], hex: "#d8b078"}, {size: [0.04, 0.22, 0.22], at: [-0.41, 0, 0], hex: "#d8b078"}],
  vat: [{size: [0.6, 0.34, 0.6], at: [0, 0, 0], hex: "#6a4a2a"}, {size: [0.5, 0.04, 0.5], at: [0, 0.18, 0], hex: "#efe6cf"}],
  tome: [{size: [0.4, 0.05, 0.3], at: [0, 0, 0], hex: "#a83a3a"}, {size: [0.36, 0.06, 0.26], at: [0, 0.01, 0], hex: "#f0ead8"}, {size: [0.03, 0.08, 0.3], at: [0, 0.01, 0], hex: "#7a2a2a"}],
  trowel: [{size: [0.04, 0.3, 0.04], at: [0, -0.15, 0], hex: "#7a5a34"}, {size: [0.1, 0.14, 0.03], at: [0, -0.36, 0], hex: "#9aa0a8"}],
  worm: [{size: [0.05, 0.05, 0.16], at: [0, -0.34, 0], hex: "#d88a8a"}, {size: [0.04, 0.04, 0.06], at: [0, -0.34, 0.1], hex: "#c07070"}],
  wormbag: [{size: [0.2, 0.22, 0.16], at: [0, 0, 0], hex: "#8a7a5a"}, {size: [0.09, 0.05, 0.09], at: [0, 0.13, 0], hex: "#5a3a2a"}, {size: [0.2, 0.05, 0.16], at: [0, 0.09, 0], hex: "#a09068"}],
  fish_basket: [{size: [0.5, 0.05, 0.36], at: [0, -0.1, 0], hex: "#8a6a3a"}, {size: [0.5, 0.2, 0.035], at: [0, 0, 0.165], hex: "#b8945a"}, {size: [0.5, 0.2, 0.035], at: [0, 0, -0.165], hex: "#b8945a"}, {size: [0.035, 0.2, 0.36], at: [0.235, 0, 0], hex: "#a8844a"}, {size: [0.035, 0.2, 0.36], at: [-0.235, 0, 0], hex: "#a8844a"}, ...[-0.13, 0, 0.13].map(x => ({size: [0.3, 0.1, 0.1], at: [x, 0.07, 0.06 * Math.sign(x || 1)], hex: "#7fa0b8"}))],
  crate: [{size: [0.55, 0.22, 0.4], at: [0, 0, 0], hex: "#9a7040"}, {size: [0.45, 0.1, 0.3], at: [0, 0.12, 0], hex: "#d8b860"}],
};
/** Where a prop hangs when not in the right hand: the part and the offset from its origin [x, y, z] in blocks (body parts face -z; y is up). */
export const MOUNT = {torch: {part: "armL", at: HAND}, wormbag: {part: "body", at: [-0.42, -0.25, 0.05]}, fish_basket: {part: "body", at: [0, 0.05, -0.62]}, worm: {part: "armL", at: HAND}, seedbag: {part: "body", at: [0.45, 0, 0.05]}, anvil: {part: "body", at: [0, -0.2, -0.7]}, oven: {part: "body", at: [0, 0.05, -0.85]}, pot: {part: "body", at: [0, -0.1, -0.7]}, lute: {part: "body", at: [-0.2, 0.25, -0.42]}, desk: {part: "body", at: [0, -0.1, -0.6]}, wheat: {part: "body", at: [0, -0.7, -0.9]}, log: {part: "body", at: [0, 0.05, -0.55]}, vat: {part: "body", at: [0, 0.05, -0.6]}, tome: {part: "body", at: [0, 0.45, -0.4]}, crate: {part: "body", at: [0, 0.1, -0.5]}};
/** Which props (PROPS keys) each act made here shows. */
const PROPS_FOR = {reap: ["scythe", "wheat"], sow: ["seedbag"], chop: ["axe"], saw: ["saw", "log"], guard: ["spear"], bucket: ["bucket"], stir: ["paddle"], hammer: ["bighammer"], pound: ["bighammer"], cast: ["wormbag"], dig_bait: ["trowel", "wormbag", "worm"], bake: ["peel2"], play_lute: ["lute"], write: ["quill"], mine: ["pickaxe"], read: ["tome"], offer: ["crate"]};
Object.assign(PROPS_FOR, WORK_PROPS_FOR, SCENE_PROPS_FOR); Object.assign(PROPS, {torch: TORCH_PROP, accordion: TOOLS.accordion}); // the performer carries the accordion like the lute (gear.js draws it) Object.assign(CYCLE, SCENE_CYCLE);
/** Game goods carried on the left hand (gear.js carries) by act. */
const GAME_CARRY = {eat: ["bread"], hand: ["bread"]};

/** The act each job does at work, by season (`work`), and what it does at the market (`market`) when the job has a good to sell. */
const WORK = {
  farmer: {Spring: "sow", Summer: "reap", Autumn: "reap", Winter: "repair"}, woodcutter: "chop", sawyer: "saw", baker: "bake", smith: "hammer", miner: "mine",
  quarrier: "mine", builder: "hammer", scribe: "write", papermaker: "stir", pyrotechnist: "stir", trader: "hand", guard: "guard", musician: "play_lute",
};
/** What a resident without a workplace, or on a break, does: acts picked by a hash of the person so a crowd is not one pose. */
const LOITER = ["idle"];

/**
 * Pure function. The act of a resident now.
 *
 * @param {{id: number, job: string}} person @param {string} leg - schedule leg name @param {string} doing - schedule.js whereIn `doing` ("works", "is at the market", ...) @param {string} season
 * @returns {string|null} an act name (CYCLE key), or null when the resident walks or is indoors
 * @example actOf({id: 1, job: "woodcutter"}, "work", "works", "Spring") // "chop"
 * @example actOf({id: 1, job: "farmer"}, "work", "works", "Summer") // "reap"
 * @example actOf({id: 1, job: "farmer"}, "work", "works", "Spring") // "sow"
 * @example actOf({id: 2, job: "baker"}, "market", "is at the market", "Spring") // "hand"
 */
export function actOf(person, leg, doing, season) {
  const work = WORK[person.job], act = typeof work === "object" ? work[season] : work;
  if (doing.startsWith("works") && act) return act; // "works" and "works on in the rain"
  if (doing === "is asleep") return "sleep";
  if (doing === "is reading") return "read";
  if (doing === "is selling at the stall") return "offer";
  if (DOING_ACT[doing]) return DOING_ACT[doing];
  if (doing === "is at the market") return "idle"; // a shopper: no act (only a seller behind a counter offers goods)
  if (doing === "is eating at home") return null; // breakfast and lunch at the table of the house: the figure and the dish follow the meal plan (mealfx.js)
  if (doing === "is at home for the evening") return "idle"; // supper is at the table now (meals/)
  if (doing === "is out and about" || doing === "works") return LOITER[Math.floor(hash01(person.id, 23) * LOITER.length)];
  return null;
}

/** The act of each doing that is not work: where a resident has a purpose (schedule.js whereIn, alarmPlace). */
const DOING_ACT = {"is without a table": "idle", "eats on the go": "eat", "has nothing to eat": "idle", "is having a picnic with workmates": "idle", "is resting after the picnic": "idle", "plays at the hall": "idle", "is visiting family": "idle", "is at the festival": "idle", "is at a wedding": "idle", "is visiting a friend": "idle", "sits at their door": "rest", "is at home": "idle", "reads the bounty board": "read", "is at school": "read", "chases the other children": "play", "plays ball with the other children": "play", "is hiding": "rest", "splashes at the pond": "play", "helps with the chores at home": "tidy", "is at lessons in the library": "read", "is carried": "sleep", "stands at the funeral": "idle", "is playing": "play", "is eating at home": "eat", "sleeps outside": "sleep", "fights the fire": "bucket", "stands watch": "guard"};

/** Pure function. A blank pose (every limb at rest, nothing shown). @example restPose().show // [] */
const restPose = () => poseOf(null, 0, 0);
/** Pure function. A short bump (bell of height 1 at `at`, about `width` wide). @example bump(1, 1, 0.3) // 1 */
/**
 * Hammer arm angles (rad, rx of armR; forward-positive): base = hanging forward, high = raised overhead, anvil = the angle at which the head lies on the top of an anvil block (its top is 1 block above the floor,
 * the head centre 1.1 in front of the smith), inward = how far the right arm is brought across (rz) so the head is over the anvil's middle and not over the wall beside it. Solved with the head probe
 * (agents/.scratchpad/vizqa1/solve.cjs) on the smith at the town plan's anvil. Invented, not approved by owner. HAMMER_HIT = the fraction of the stroke at which the head lands (CONTACTS.hammer).
 */
const HAMMER_ARM = {high: 2.8, anvil: 2.3, inward: 0.4}, HAMMER_HIT = 0.6, HAMMER_LIFT_START = 0.15; // the hammer rests on the anvil from the blow until the lift starts again, so it never swings through the anvil
/** Stir arm angles (rad; armR rx and rz): the paddle head hangs inside the pot (a cauldron block, rim 1 block above the floor, floor of the pot 0.3 up) about 0.5 below the rim, over the pot's middle. Solved with solve.cjs. Invented, not approved by owner. */
const STIR_ARM = {x: 1.7, z: -0.25};
/** Sideways angle (rad, rz of armR) that brings the pounding hammer head over the smith's own middle line, 0.9 blocks in front of the feet and level with the ground (solved with solve.cjs). Invented, not approved by owner. */
const POUND_INWARD = -0.28, POUND_GROUND = 1.23; // POUND_GROUND = the arm angle (rx) at which the head is level with the ground; the hammer stays there from the blow, so it never sinks into the road
const bump = (t, at, width) => Math.exp(-((t - at) ** 2) / (width * width));
/** Pure function. Smooth step 0..1 from a to b. @example smooth(0, 2, 1) // 0.5 */
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Pure function. The pose of an act `t` seconds into its cycle, as poses.js poses: {body, head, armL, armR, legL, legR, drop, show, tilt}
 * ([rx, ry, rz]; forward-positive; the gnome faces -z).
 *
 * @param {string} act - a CYCLE key @param {number} t - seconds into the cycle (0 to CYCLE[act]) @param {{speaking?: boolean}} [o] - for "talk": whether this one is the speaker
 * @returns {{body: number[], head: number[], armL: number[], armR: number[], legL: number[], legR: number[], drop: number, show: string[], tilt: Object<string, number>}}
 * @example poseOf2("chop", 0.2).show // ["axe"]
 * @example poseOf2("chop", 0.3).armR[0] > poseOf2("chop", 0.8).armR[0] // true (the axe is up before it falls)
 * @example poseOf2("reap", 1).show // ["scythe"]
 * @example poseOf2("rest", 5).drop > 0 // true (sits low)
 */
export function poseOf2(act, t, {speaking = false} = {}) {
  if (GAME_ACTS.has(act)) { const g = poseOf(act, t, CYCLE[act], {carry: GAME_CARRY[act]?.[0] ?? null}); g.show = [...g.show.filter(n => n !== "pick" && n !== "book"), ...(PROPS_FOR[act] ?? [])]; return g; }
  const p = restPose();
  if (WORK_POSES[act]) return WORK_POSES[act](t, p);
  if (SCENE_POSES[act]) return SCENE_POSES[act](t, p); // the acted scenes (scenes/acts.js)
  switch (act) {
    case "reap": { // a wide sweep of the scythe: wind back to the right, cut across to the left
      const k = (t % CYCLE.reap) / CYCLE.reap, cut = smooth(0.2, 0.55, k) * (1 - smooth(0.7, 1, k));
      p.body[0] = 0.42; p.body[1] = 0.7 - 1.4 * cut; p.head[0] = 0.3;
      p.armR = [1.25, 0, 0.1]; p.armL = [1.05, 0, -0.35]; p.show = ["scythe"]; p.tilt.scythe = 0.5;
      p.legL[0] = 0.25; p.legR[0] = -0.2;
      break;
    }
    case "sow": { // scatters seed from a bag at the hip: the hand dips to the bag, then sweeps wide across the front with a step
      const k = (t % CYCLE.sow) / CYCLE.sow, throwing = smooth(0.35, 0.5, k) * (1 - smooth(0.5, 0.65, k)), dip = bump(k, 0.1, 0.1);
      p.body[0] = 0.25; p.body[1] = 0.5 - 1.1 * smooth(0.3, 0.55, k) * (1 - smooth(0.7, 1, k)); p.head[0] = 0.25;
      p.armR = [1.2 + 0.5 * throwing - 0.9 * dip, 0, 0.6 + 0.4 * throwing]; p.armL = [0.4, 0, -0.3]; p.show = ["seedbag"]; p.legL[0] = 0.3 * throwing; p.legR[0] = -0.2 * throwing;
      break;
    }
    case "hammer": { // raises a heavy hammer over the head, brings it down on the anvil top and rests it there for the blow, the other hand holds the work
      const k = (t % CYCLE.hammer) / CYCLE.hammer, raise = smooth(HAMMER_LIFT_START, 0.5, k), fall = smooth(0.5, HAMMER_HIT, k), back = smooth(0.7, 1, k), {high, anvil, inward} = HAMMER_ARM;
      p.body[0] = 0.2 + 0.2 * smooth(0.5, 0.62, k) * (1 - back); p.head[0] = 0.35;
      p.armR = [anvil + (high - anvil) * raise * (1 - fall), 0, -inward];
      p.armL = [1.0, 0, -0.3]; p.show = ["bighammer"]; p.legL[0] = 0.2; p.legR[0] = -0.2;
      break;
    }
    case "pound": { // the road crew: the hammer is raised and brought down on the ground in front of the feet (the road's front), the head over the middle of the stroke's target
      const k = (t % CYCLE.pound) / CYCLE.pound, up = smooth(0, 0.5, k) * (1 - smooth(0.5, HAMMER_HIT, k));
      p.body[0] = 0.2 + 0.2 * smooth(0.5, 0.62, k) * (1 - smooth(0.7, 1, k)); p.head[0] = 0.35;
      p.armR = [POUND_GROUND + (HAMMER_ARM.high - POUND_GROUND) * up, 0, POUND_INWARD]; p.armL = [1.0, 0, -0.3]; p.show = ["bighammer"]; p.legL[0] = 0.2; p.legR[0] = -0.2;
      break;
    }
    case "dig_bait": { // crouches at the bait patch, stabs a trowel into the earth three times, then lifts a worm to the bag at the hip
      const k = (t % CYCLE.dig_bait) / CYCLE.dig_bait, stab = k < 0.6 ? Math.abs(Math.sin(k / 0.6 * Math.PI * 3)) : 0, lift = k < 0.6 ? 1 - stab : 0, /* the arm is LOW at a stab peak (the trowel is in the earth at the sound) and raised between stabs */ bag = bump(k, 0.8, 0.07), worm = k > 0.6 && k < 0.85;
      p.body[0] = 0.55; p.head[0] = 0.4; p.drop = 0.22; p.legL[0] = 0.9; p.legR[0] = 0.6;
      p.armR = [1.1 + 0.9 * lift - 0.5 * bag, 0, 0.1]; p.armL = [0.7 + 0.5 * (worm ? 1 : 0) + 0.5 * bag, 0, -0.3 - 0.4 * bag]; p.show = worm ? ["trowel", "worm"] : ["trowel"];
      break;
    }
    case "bake": { // slides a board of loaves into a glowing oven and draws it out again
      const k = (t % CYCLE.bake) / CYCLE.bake, reach = smooth(0.2, 0.45, k) * (1 - smooth(0.55, 0.8, k));
      p.body[0] = 0.12 + 0.2 * reach; p.head[0] = 0.2; p.armR = [1.45 + 0.1 * reach, 0, 0.15]; p.armL = [1.3, 0, -0.2]; p.show = ["peel2"]; p.tilt.peel2 = 0.1 * reach; p.legL[0] = 0.2 * reach; p.legR[0] = -0.1;
      break;
    }
    case "stir": { // both hands turn a long paddle in a pot, round and round
      const a = (t / CYCLE.stir) * Math.PI * 2;
      p.body[0] = 0.3; p.head[0] = 0.4; p.armR = [STIR_ARM.x + 0.1 * Math.sin(a), 0.1 * Math.cos(a), STIR_ARM.z + 0.1 * Math.cos(a)]; p.armL = [STIR_ARM.x - 0.2, 0.1 * Math.cos(a), -0.1]; p.show = ["paddle"]; // the head circles inside the pot of the station in front
      break;
    }
    case "play_lute": { // a lute across the chest: the right hand strums, the left slides on the neck, the head nods with the beat
      const a = (t / CYCLE.play_lute) * Math.PI * 8;
      p.body[0] = 0.02; p.head[0] = 0.1 + 0.08 * Math.sin(a); p.head[1] = 0.15 * Math.sin(a / 4);
      p.armR = [1.1 + 0.35 * Math.sin(a), 0, 0.25]; p.armL = [1.35, 0.1, -0.45 + 0.1 * Math.sin(a / 2)]; p.show = ["lute"]; p.legR[0] = 0.12 * Math.max(0, Math.sin(a));
      break;
    }
    case "write": { // bent over a desk, the quill hand makes small strokes, the other holds the page
      const a = (t / CYCLE.write) * Math.PI * 10;
      p.body[0] = 0.3; p.head[0] = 0.5; p.armR = [1.3 + 0.07 * Math.sin(a), 0.1 * Math.sin(a * 0.5), 0.15]; p.armL = [1.1, 0, -0.35]; p.show = ["quill"];
      break;
    }
    case "chop": { // both hands raise the axe overhead, bring it down hard, rest an instant
      const k = (t % CYCLE.chop) / CYCLE.chop, up = smooth(0, 0.55, k) * (1 - smooth(0.55, 0.68, k)), after = smooth(0.7, 1, k);
      p.body[0] = 0.12 + 0.35 * smooth(0.55, 0.68, k) * (1 - after) - 0.12 * up; p.head[0] = 0.2;
      p.armR = [0.9 + 2.0 * up - 0.3 * after, 0, 0.1]; p.armL = [0.8 + 1.9 * up - 0.3 * after, 0, -0.15]; p.show = ["axe"]; p.tilt.axe = 0.1;
      p.legL[0] = 0.2; p.legR[0] = -0.2;
      break;
    }
    case "saw": { // pushes and pulls a saw back and forth, bent over the log
      const s = Math.sin((t / CYCLE.saw) * Math.PI * 2);
      p.body[0] = 0.55; p.head[0] = 0.35; p.armR = [1.3 + 0.45 * s, 0, 0.05]; p.armL = [0.5 + 0.1 * s, 0, -0.2]; p.legL[0] = 0.25; p.legR[0] = -0.25; p.show = ["saw", "log"]; p.tilt.log = 0;
      break;
    }
    case "guard": { // stands upright with a spear, turns the head slowly side to side
      p.armR = [0.15, 0, 0.12]; p.armL = [0.1, 0, -0.1]; p.head[1] = 0.6 * Math.sin((t / CYCLE.guard) * Math.PI * 2); p.show = ["spear"]; p.legL[0] = 0.04; p.legR[0] = -0.04;
      break;
    }
    case "read": { // a book held up in front of the face, the head bowed, a page turned now and then
      const turn = bump(t % 7, 6, 0.3);
      p.body[0] = 0.05; p.head[0] = 0.4; p.armL = [1.35, 0, -0.1 - 0.1 * turn]; p.armR = [1.0 + 0.5 * turn, 0, 0.35]; p.show = ["tome"]; p.tilt.tome = -0.5;
      break;
    }
    case "offer": { // holds out a crate of the good at waist height, a small bow, a nod to the buyer
      const k = (t % CYCLE.offer) / CYCLE.offer, bow = bump(k, 0.5, 0.15);
      p.body[0] = 0.08 + 0.15 * bow; p.head[0] = 0.15 + 0.2 * bow; p.armL = [0.95, 0, -0.2]; p.armR = [0.95, 0, 0.2]; p.show = ["crate"];
      break;
    }
    case "sleep": { // lies on the back, hands on the chest, the chest rising and falling
      p.body[0] = -1.5 + 0.02 * Math.sin(t * 0.6); p.drop = 0.3; p.head[0] = 0.05; p.legL[0] = 1.5; p.legR[0] = 1.5; p.armL = [0.3, 0, -0.1]; p.armR = [0.3, 0, 0.1];
      break;
    }
    case "play": { // a child hops about, arms up
      const hop = Math.abs(Math.sin(t / CYCLE.play * Math.PI * 2 * 2));
      p.drop = -0.2 * hop; p.armL = [2.4 - hop, 0, -0.5]; p.armR = [2.4 - hop, 0, 0.5]; p.legL[0] = -0.5 * hop; p.legR[0] = 0.5 * hop; p.head[0] = -0.1;
      break;
    }
    case "dance": { // arms thrown up in turn, feet stepping, a little hop on each step, the head swaying (the step is two beats of the cycle)
      const a = t / CYCLE.dance * Math.PI * 2 * DANCE_STEPS, s = Math.sin(a), hop = Math.abs(s);
      p.drop = -DANCE_HOP * hop; p.armL = [2.2 + 0.5 * s, 0, -0.6]; p.armR = [2.2 - 0.5 * s, 0, 0.6]; p.legL[0] = DANCE_STRIDE * s; p.legR[0] = -DANCE_STRIDE * s; p.head[1] = 0.3 * s;
      break;
    }
    case "watch_sky": { // head thrown back to look up at the shells, the body leaning back a little, one hand coming up now and then to point
      const a = t / CYCLE.watch_sky * Math.PI * 2, point = smooth(0.2, 0.3, t / CYCLE.watch_sky) * (1 - smooth(0.5, 0.6, t / CYCLE.watch_sky));
      p.head[0] = LOOK_UP + 0.1 * Math.sin(a); p.body[0] = -0.08; p.armL = [0.1, 0, -0.1]; p.armR = [0.1 + 2.3 * point, 0, 0.15 + 0.2 * point];
      break;
    }
    case "bucket": { // leans to pass a bucket along the line to the fire
      const a = t / CYCLE.bucket * Math.PI * 2, swing = Math.sin(a);
      p.body[0] = 0.25 + 0.15 * swing; p.armR = [1.1 + 0.6 * swing, 0, 0.15]; p.armL = [1.1 + 0.6 * swing, 0, -0.15]; p.show = ["bucket"]; p.legL[0] = 0.2; p.legR[0] = -0.2;
      break;
    }
    case "rest": { // sits low on the ground, hands in the lap, head bowed
      p.drop = 0.38; p.legL[0] = 1.35; p.legR[0] = 1.35; p.body[0] = 0.12; p.head[0] = 0.3 + 0.05 * Math.sin(t * 0.7); p.armL = [0.9, 0, -0.1]; p.armR = [0.9, 0, 0.1];
      break;
    }
    case "talk": { // hands gesture while speaking, the other nods and keeps still (the words are the DOM bubble of chat.js: a white 3D box over the head read as an egg)
      const s = Math.sin(t * 3.1);
      p.head[0] = speaking ? 0.05 : 0.12 + 0.12 * Math.max(0, Math.sin(t * 2.1)); p.head[1] = speaking ? 0.2 * Math.sin(t * 1.3) : 0;
      p.armR = [speaking ? 0.9 + 0.5 * s : 0.25, 0, speaking ? 0.35 + 0.2 * Math.cos(t * 2.3) : 0.1]; p.armL = [speaking ? 0.7 + 0.4 * Math.cos(t * 2.7) : 0.2, 0, speaking ? -0.3 : -0.1];
      break;
    }
    default: p.head[1] = 0.5 * Math.sin((t / CYCLE.idle) * Math.PI * 2) * smooth(0, 2, t % CYCLE.idle); // idle: stands, looks about now and then
  }
  return p;
}

/** Sounds at each contact of the acts made here (existing sound names, sfx/samples): [time in cycle (fraction), sound name, volume]. */
export const CONTACTS = {
  chop: [[0.64, "dig_wood", 0.7]], hammer: [[0.6, "hammer_tap", 0.6]], pound: [[0.6, "hammer_tap", 0.6]], dig_bait: [[0.1, "dig_dirt", 0.25], [0.3, "dig_dirt", 0.25], [0.5, "dig_dirt", 0.25]], bake: [[0.4, "oven_roar", 0.3]], stir: [[0.5, "cup_set_down", 0.12]], write: [[0.5, "page_flip", 0.2]], play_lute: [], saw: [[0.25, "saw_cut", 0.4], [0.75, "saw_cut", 0.4]], reap: [[0.5, "dig_grass", 0.5]], sow: [[0.32, "dig_dirt", 0.2]], offer: [[0.5, "coin_clink", 0.5]],
};
Object.assign(CONTACTS, WORK_CONTACTS);
/** Sounds of the game's own acts' contacts by fx name (poses.js `contacts`), as occupations/runtime.js CONTACT_FX. */
const FX_SOUND = {spark: ["hammer_tap", 0.6], chip: ["dig_stone", 0.5], oven: ["oven_roar", 0.4], splash: ["splash", 0.4], coin: ["coin_clink", 0.5], soil: ["crate_thump", 0.25], leaf: ["leaf_rustle", 0.5], tap: ["cup_set_down", 0.3], bite: ["eat_soft", BITE_VOLUME], page: ["page_flip", 0.5]};

/**
 * Pure function. The rows of a contact list (each starting with a cycle fraction) that fall between two moments of a cycle, the cycle wrapping.
 * @param {Array<number[]>} list @param {number} cycle @param {number} t0 @param {number} t1 - later than t0 by less than one cycle
 * @returns {Array<number[]>}
 * @example dueBetween([[0.5, "a"], [0.9, "b"]], 10, 4, 6) // [[0.5, "a"]]
 */
export const dueBetween = (list, cycle, t0, t1) => list.filter(([frac]) => { const at = frac * cycle; return (t0 < at && at <= t1) || (t1 > cycle && t0 < at + cycle && at + cycle <= t1); });

/** Puffs at the contacts (particles.burst): [cycle fraction, rgb 0..1, count, speed, size, life seconds, gravity]; sawdust, chips, cut grass, seed, sparks. */
export const FX = {
  chop: [[0.64, [0.75, 0.55, 0.32], 8, 2.5, 0.09, 0.5, 6]], saw: [[0.25, [0.88, 0.74, 0.5], 6, 1.2, 0.06, 0.5, 4], [0.75, [0.88, 0.74, 0.5], 6, 1.2, 0.06, 0.5, 4]],
  dig_bait: [[0.1, [0.42, 0.3, 0.18], 6, 1.1, 0.06, 0.5, 7], [0.3, [0.42, 0.3, 0.18], 6, 1.1, 0.06, 0.5, 7], [0.5, [0.42, 0.3, 0.18], 6, 1.1, 0.06, 0.5, 7]],
  reap: [[0.5, [0.85, 0.78, 0.3], 10, 2, 0.08, 0.6, 5]], sow: [[0.5, [0.96, 0.85, 0.3], 12, 3, 0.05, 0.7, 6]], hammer: [[0.6, [1, 0.7, 0.2], 10, 3, 0.05, 0.4, 6]], pound: [[0.6, [1, 0.7, 0.2], 10, 3, 0.05, 0.4, 6]],
};
Object.assign(FX, WORK_FX);
Object.assign(CYCLE, MEND_CYCLE); Object.assign(PROPS_FOR, MEND_PROPS_FOR); Object.assign(CONTACTS, MEND_CONTACTS); Object.assign(FX, MEND_FX); Object.assign(WORK_POSES, MEND_POSES); // the builders block by block work (mendacts.js, crew.js)
Object.assign(CYCLE, HUNT_CYCLE); Object.assign(PROPS, HUNT_PROPS); Object.assign(MOUNT, HUNT_MOUNT); Object.assign(PROPS_FOR, HUNT_PROPS_FOR); Object.assign(WORK_POSES, HUNT_POSES); Object.assign(DOING_ACT, HUNT_DOING_ACT); Object.assign(WORK_TURN, HUNT_TURN); // the hunter's bow (huntacts.js)
/** Blocks ahead of a figure, and above its feet, where its work puffs appear (about the hand's reach). */
const FX_REACH = 0.9, FX_HEIGHT = 0.5;

/**
 * Pure function. The sounds due between two moments of an act (seconds into its cycle, the cycle wrapping).
 *
 * @param {string} act @param {number} t0 @param {number} t1 - later than t0 by less than one cycle
 * @returns {Array<[string, number]>} [sound name, volume]
 * @example soundsBetween("chop", 0.5, 2.5) // [["dig_wood", 0.7]]
 * @example soundsBetween("chop", 2.5, 3.3) // [] (the next blow lands at 2.05 of the next cycle)
 */
export function soundsBetween(act, t0, t1) {
  const cycle = CYCLE[act], out = [];
  if (CONTACTS[act]) for (const [, name, vol] of dueBetween(CONTACTS[act], cycle, t0, t1)) out.push([name, vol]);
  else if (GAME_ACTS.has(act)) for (const fx of contactsBetween(act, CYCLE[act], t0, t1)) if (FX_SOUND[fx]) out.push(FX_SOUND[fx]);
  return out;
}

/** Command (allocates meshes once). Hangs one prop of PROPS on a gnome model, hidden, if it is not there yet. @param {{parts: object, gear?: object}} model @param {string} name - a PROPS key */
export function dressProp(model, name) {
  if (model.parts[`g_${name}`]) return;
  const material = model.gear ??= new THREE.MeshBasicMaterial({vertexColors: true}), node = boxGroup(PROPS[name], material), mount = MOUNT[name] ?? {part: "armR", at: HAND};
  node.position.set(...mount.at); node.visible = false; model.parts[mount.part].add(node); model.parts[`g_${name}`] = node;
}

/**
 * Command (allocates meshes for parts the model lacks). Hangs the props an act needs on a gnome model, once. Returns every prop name hung.
 * @param {{parts: Object<string, object>, group: object, gear?: object}} model - mobs.js gnome model @param {string} act
 * @returns {string[]} gear names (without `g_`) the model has now
 */
export function dressFor(model, act) {
  const tools = GAME_TOOLS[act] ?? [], carries = GAME_CARRY[act] ?? [];
  if (tools.length || carries.length) ensureGear(model, tools, carries);
  for (const name of PROPS_FOR[act] ?? []) dressProp(model, name);
  return Object.keys(model.parts).filter(k => k.startsWith("g_")).map(k => k.slice(2));
}

/** Brightness of the props (0..1): they are drawn unlit, so they must not glow at night. */
const PROP_LIGHT = 0.85;
/** Least world light (0..1) the catch and basket are drawn with, so they are never black (as occupations/runtime.js lightAt). */
const MIN_LIGHT = 0.12;
/** Blocks from the player beyond which figures are not posed and make no sound at work (nobody can see them); as occupations/runtime.js ANIM_RANGE. */
const ANIM_RANGE = 40;

/** Radians the arms are held forward and in to carry a basket against the belly (poses.js angles: forward-positive). */
const CARRY_ARMS = {armL: [1.15, 0, -0.3], armR: [1.15, 0, 0.3]};

export class Activities {
  /** @param {object} rt - the FrontierRuntime (g, timeOfDay, state) */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.now = 0; this.fx = new CatchFx(rt.g); this.beds = new KitchenBeds(rt.g); this.meals = new MealFx(rt.g); }

  /** Command. Advances the activity clock once per frame. @param {number} dt */
  tick(dt) { this.now += dt; this.meals.next(); }

  /** Command. Removes what the activities drew in the world (leaving the world). */
  dispose() { this.fx.dispose(); this.meals.dispose(); }

  /** Query. World light 0..1 at a point, as the occupations draw their goods (so props are dark at night and in shade). */
  lightAt(x, y, z) {
    const l = this.g.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z));
    return Math.min(1, Math.max(MIN_LIGHT, Math.max(l.sky * (this.g.mobs.skyScale ?? 1), l.block) / 15));
  }

  /** Query. World light 0..1 at a point as a villager SEES by it (a witness, a hunter): the draw floor MIN_LIGHT is not applied (a cell in the dark is dark), and null when no job has lit the section yet (unknown, lightread.js). */
  seeLightAt(x, y, z) {
    const level = levelAt(this.g.world, this.g.mobs.skyScale ?? 1, Math.floor(x), Math.floor(y), Math.floor(z));
    return level === null ? null : Math.min(1, level / 15);
  }

  /**
   * Command. Poses a figure for an act at a time into its cycle: limbs, props shown, body sunk for sitting. The one place a pose reaches a model.
   * @param {{model: {parts: object, group: object, gear?: object}}} mob @param {string} act @param {number} t @param {{speaking?: boolean}} [o]
   */
  pose(mob, act, t, o) {
    const model = mob.model, P = model.parts, set = (name, rx, ry = 0, rz = 0) => { if (P[name]) P[name].rotation.set(rx, ry, rz); };
    mob.dressed ??= new Set();
    if (!mob.dressed.has(act)) { dressFor(model, act); mob.dressed.add(act); }
    model.gear?.color.setScalar(PROP_LIGHT);
    applyPose(P, poseOf2(act, t, o), Object.keys(P).filter(k => k.startsWith("g_")).map(k => k.slice(2)), set, this.now);
    for (const k of Object.keys(P)) if (k.startsWith("g_")) P[k].rotation.y = WORK_TURN[act]?.[k.slice(2)] ?? 0; // a prop turned in its hand (the axe's edge to the front)
    if (act === "cast" && P.g_string?.visible) aimLine(P, mob.body.y - this.shoreOf(mob.frontier?.town)); // the bobber floats on the lake, the angler's feet are this far above it
    mob.posedAct = act;
  }

  /** Query. The height of the shore the town's anglers stand on (the town's ground height, or its natural lake's own level on the varied land). @param {number} townId @returns {number} */
  shoreOf(townId) { return fishLevelOf(this.rt.ground.lakes.find(l => l.town === townId)); }

  /**
   * Command. One figure on a plan of the rig for one frame (after the walk animation): poses it (rigstage.js), then, for each event of the plan that fell between the last frame and now (a blow lands, a hand
   * opens), plays the event step's recorded sound and tells the work view. The sound is on the frame of the event.
   * @param {{person: {id: number}, mob: object}} e @param {{plan: object, t: number, act: string}} rig
   */
  playRig(e, rig) {
    const m = e.mob;
    if (e.bd?.interrupt) { this.rt.rig.halt(e, rig); e.actT = null; this.fx.hide(e.person.id); return; } // the ladder or the ground the act works at is gone (bodies.js): the act stops, the hands put down what they held, no sound, no work counted
    const {events} = this.rt.rig.apply(e, rig);
    e.actT = null; this.fx.hide(e.person.id);
    this.rt.work?.seen(e, rig.act);
    if (rig.sit) sitOver(m, rig.sit.k); // the evening's bench: the seated figure over the stance (evening.js)
    for (const ev of events) {
      const sound = ev.step.sound;
      if (sound && (ev.type === "hit" || ev.type === "open")) this.g.sound(sound[0], m.body.x, m.body.y + 1, m.body.z, {volume: sound[1]});
      this.rt.work?.rigEvent(e, ev, m);
    }
  }

  /** Command. Takes a figure out of its pose: upright, props away (after an act ends, before the walk animation takes over). */
  unpose(mob) {
    if (mob.posedAct === "rig") this.rt.rig.release(mob);
    const P = mob.model.parts;
    P.body.rotation.set(0, 0, 0); sinkTo(P, 0);
    for (const k of Object.keys(P)) if (k.startsWith("g_")) P[k].visible = false;
    mob.posedAct = null;
  }

  /** Command. Has a figure hold a basket of its catch against the belly (walking or standing): arms forward, the prop shown. The legs are left to the walk animation. @param {object} mob @param {{prop: string}} carry */
  holdCarry(mob, carry) {
    const model = mob.model, P = model.parts;
    if (mob.posedAct && mob.posedAct !== "carry") this.unpose(mob);
    mob.dressed ??= new Set();
    if (!mob.dressed.has(carry.prop)) { dressProp(model, carry.prop); mob.dressed.add(carry.prop); }
    model.gear?.color.setScalar(PROP_LIGHT);
    for (const [limb, [rx, ry, rz]] of Object.entries(HUNT_CARRY_ARMS[carry.prop] ?? CARRY_ARMS)) P[limb].rotation.set(rx, ry, rz); // the bow in one hand, a basket in both
    P[`g_${carry.prop}`].visible = true;
    mob.posedAct = "carry";
  }

  /**
   * Command. One figure of the Avatars for one frame, after the walk animation: its act (job, part of the day, or a talk) and the sounds at the contacts. A worker on a round (rounds.js)
   * brings the act and the seconds into it (`w.act`, `w.actT`) and what they carry (`w.carry`); the others get their act from the leg of the day (actOf).
   * @param {object} e - Avatars entry (person, mob, chat) @param {{moving: boolean, doing: string, act?: string|null, actT?: number, carry?: {prop: string, count: number}|null, laps?: number}} w - its place now @param {number} dt
   */
  apply(e, w, dt) {
    const m = e.mob, p = this.g.player.body, key = e.person.id;
    const tod = this.rt.timeOfDay(), snap = this.rt.state.snap;
    const act = e.chat ? "talk" : w.meal ? w.act ?? null : w.act ?? (w.moving ? null : w.doing === PLAYS_DOING ? showActOf(e.show) ?? "idle" : actOf(e.person, legAt(tod).name, w.doing, calendar(snap.day, snap.daysPerYear).season)); // a performer plays only while the sim's show of their song plays (performances.js)
    if (Math.hypot(m.body.x - p.x, m.body.z - p.z) > ANIM_RANGE) { if (m.posedAct) this.unpose(m); e.actT = null; this.fx.hide(key); return; }
    if (w.frame && !e.chat && this.meals.show(e, w, this.lightAt(m.body.x, m.body.y, m.body.z), mob => this.unpose(mob))) { e.actT = null; this.fx.hide(key); return; } // a meal at the table of the house: the figure and the dish follow the plan (mealfx.js)
    if (w.rig && !e.chat) { this.playRig(e, w.rig); return; } // a plan on the rig (rigstage.js): the limbs, the things in hand and the sounds all follow the plan
    if ((!act || act === "idle") && w.carry?.prop && !e.chat) { this.holdCarry(m, w.carry); e.actT = null; this.fx.hide(key); return; } // a figure standing about with something in the hands (the performer with the instrument before the song) holds it
    if (!act) { if (m.posedAct) this.unpose(m); e.actT = null; this.fx.hide(key); return; }
    if (m.posedAct && m.posedAct !== act) this.unpose(m);
    const cycle = CYCLE[act], t = w.act ? w.actT % cycle : (this.now * (e.wet ? WET_WORK_PACE : 1) + hash01(e.person.id, 31) * cycle) % cycle, prev = e.actT ?? t; // wet outdoor workers swing slower
    e.actT = t;
    this.pose(m, act, t, {speaking: e.chat?.speaking});
    this.rt.work?.seen(e, act); // woodcutters and miners at the work (workview.js)
    if (act === "cast") this.fx.cast(key, {x: m.body.x, y: m.body.y, z: m.body.z, yaw: m.yaw}, t, cycle, w.laps ?? 0, m.body.y - this.shoreOf(e.town.id), this.lightAt(m.body.x, m.body.y, m.body.z));
    else this.fx.hide(key);
    this.beds.cue(key, act, this.now, m.body);
    const to = t < prev ? t + cycle : t;
    const sounds = soundsBetween(act, prev, to);
    for (const [name, volume] of sounds) this.g.sound(name, m.body.x, m.body.y + 1, m.body.z, {volume});
    for (const [, rgb, n, speed, size, life, gravity] of dueBetween(FX[act] ?? [], cycle, prev, to)) this.g.particles.burst([m.body.x - Math.sin(m.yaw) * FX_REACH, m.body.y + FX_HEIGHT, m.body.z - Math.cos(m.yaw) * FX_REACH], rgb, n, speed, size, life, gravity);
  }
}
