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
import {poseOf, applyPose, contactsBetween, BODY_PIVOT_Y} from "../../occupations/poses.js";
import {ensureGear, boxGroup} from "../../occupations/gear.js";
import {hash01, legAt} from "./schedule.js";
import {calendar} from "./calendar.js";
import {JOB_GOOD} from "./goods.js";

/** Seconds one pass of each act lasts; the act repeats after it (the figure's pose is a function of time into the cycle). */
export const CYCLE = {hammer: 1.2, mine: 20, write: 4, cast: 8, bake: 6, plant: 5, hand: 4, tidy: 6.4, eat: 3.5, play_lute: 4, stir: 4, repair: 8,
  reap: 3.6, offer: 4, sow: 4.2, chop: 3.2, saw: 2.4, guard: 12, read: 20, rest: 30, talk: 6, idle: 12, sing: 80, sleep: 12, play: 3.2, bucket: 2.4};
/** Acts of the game's own poses (poses.js `poseOf`); the others are posed here. */
const GAME_ACTS = new Set(["mine", "plant", "hand", "tidy", "eat", "repair", "sing"]);
/** Game tools (gear.js TOOLS) each act shows, and the goods (GOODS keys) it may carry; props made here are in PROPS. */
const GAME_TOOLS = {repair: ["wrench"]};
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
  bighammer: [{size: [0.05, 0.7, 0.05], at: [0, -0.3, 0], hex: "#7a5a34"}, {size: [0.3, 0.2, 0.2], at: [0, -0.68, 0], hex: "#4a4e58"}],
  anvil: [{size: [0.3, 0.3, 0.3], at: [0, -0.15, 0], hex: "#3a3e46"}, {size: [0.7, 0.12, 0.26], at: [0, 0.06, 0], hex: "#5a5e68"}, {size: [0.3, 0.06, 0.1], at: [0.05, 0.14, 0], hex: "#ff8a2a"}],
  longrod: [{size: [0.05, 0.25, 0.05], at: [0, -0.05, 0], hex: "#6a4a2a"}, {size: [0.03, 1.7, 0.03], at: [0, -1.0, 0], hex: "#a8844a"}, {size: [0.012, 0.012, 1.5], at: [0, -1.85, 0.75], hex: "#e8e8e8"}, {size: [0.1, 0.1, 0.1], at: [0, -1.85, 1.5], hex: "#e83a2a"}],
  oven: [{size: [0.9, 0.7, 0.5], at: [0, 0, 0], hex: "#a8502a"}, {size: [0.5, 0.3, 0.06], at: [0, -0.05, -0.27], hex: "#ff8a2a"}, {size: [0.9, 0.08, 0.52], at: [0, 0.38, 0], hex: "#6a2a14"}],
  peel2: [{size: [0.04, 0.9, 0.04], at: [0, -0.45, 0], hex: "#8a6a3a"}, {size: [0.34, 0.5, 0.03], at: [0, -1.0, 0], hex: "#b89a62"}, {size: [0.12, 0.2, 0.1], at: [-0.08, -1.0, 0.05], hex: "#d8a050"}, {size: [0.12, 0.2, 0.1], at: [0.08, -1.0, 0.05], hex: "#c8903c"}],
  pot: [{size: [0.45, 0.35, 0.45], at: [0, -0.2, 0], hex: "#2a2a30"}, {size: [0.58, 0.3, 0.58], at: [0, 0.1, 0], hex: "#3a3a44"}, {size: [0.66, 0.06, 0.66], at: [0, 0.28, 0], hex: "#5a5a66"}, {size: [0.5, 0.03, 0.5], at: [0, 0.3, 0], hex: "#6ad060"}, {size: [0.1, 0.18, 0.1], at: [0, 0.45, 0], hex: "#f4f4f4"}, {size: [0.12, 0.2, 0.12], at: [0.1, 0.7, 0.05], hex: "#e8e8e8"}, {size: [0.14, 0.2, 0.14], at: [0, 0.95, 0], hex: "#dcdcdc"}, {size: [0.8, 0.12, 0.12], at: [0, -0.45, 0], hex: "#ff8a2a"}, {size: [0.12, 0.12, 0.8], at: [0, -0.45, 0], hex: "#c84a1a"}],
  lute: [{size: [0.38, 0.38, 0.1], at: [0, 0, 0], hex: "#b8782e"}, {size: [0.13, 0.13, 0.02], at: [0, 0, -0.06], hex: "#2a1808"}, {size: [0.65, 0.07, 0.07], at: [0.5, 0.1, 0], hex: "#6a4420"}, {size: [0.14, 0.16, 0.08], at: [0.88, 0.1, 0], hex: "#3a2210"}],
  bubble: [{size: [0.55, 0.34, 0.05], at: [0, 0, 0], hex: "#f6f6f6"}, {size: [0.08, 0.08, 0.06], at: [-0.15, 0, -0.01], hex: "#303030"}, {size: [0.08, 0.08, 0.06], at: [0, 0, -0.01], hex: "#303030"}, {size: [0.08, 0.08, 0.06], at: [0.15, 0, -0.01], hex: "#303030"}, {size: [0.1, 0.1, 0.05], at: [-0.1, -0.2, 0], hex: "#f6f6f6"}],
  desk: [{size: [0.8, 0.5, 0.45], at: [0, 0, 0], hex: "#7a5a34"}, {size: [0.7, 0.04, 0.42], at: [0, 0.27, 0], hex: "#ffffff"}, {size: [0.4, 0.02, 0.02], at: [0, 0.3, -0.1], hex: "#303040"}, {size: [0.4, 0.02, 0.02], at: [0, 0.3, 0.02], hex: "#303040"}, {size: [0.12, 0.14, 0.12], at: [0.32, 0.34, 0.14], hex: "#202030"}],
  quill: [{size: [0.025, 0.5, 0.025], at: [0, -0.25, 0], hex: "#f0f0f0"}, {size: [0.14, 0.4, 0.03], at: [0, 0.2, 0], hex: "#ffffff"}, {size: [0.05, 0.1, 0.05], at: [0, -0.52, 0], hex: "#202030"}],
  wheat: [...[-0.4, -0.15, 0.1, 0.35].flatMap(x => [-0.3, 0, 0.3].map(z => ({size: [0.08, 0.7, 0.08], at: [x, 0, z], hex: "#e0b83a"}))), ...[-0.4, -0.15, 0.1, 0.35].flatMap(x => [-0.3, 0, 0.3].map(z => ({size: [0.18, 0.2, 0.18], at: [x, 0.42, z], hex: "#f4d466"})))],
  paddle: [{size: [0.04, 1.0, 0.04], at: [0, -0.4, 0], hex: "#8a6a3a"}, {size: [0.16, 0.22, 0.03], at: [0, -0.95, 0], hex: "#a88a5a"}],
  pickaxe: [{size: [0.045, 0.9, 0.045], at: [0, -0.4, 0], hex: "#7a5a34"}, {size: [0.7, 0.08, 0.08], at: [0, -0.85, 0], hex: "#8a8f98"}, {size: [0.08, 0.14, 0.08], at: [0.38, -0.8, 0], hex: "#b8bcc4"}, {size: [0.08, 0.14, 0.08], at: [-0.38, -0.8, 0], hex: "#b8bcc4"}],
  log: [{size: [0.8, 0.28, 0.28], at: [0, 0, 0], hex: "#7a5028"}, {size: [0.04, 0.22, 0.22], at: [0.41, 0, 0], hex: "#d8b078"}, {size: [0.04, 0.22, 0.22], at: [-0.41, 0, 0], hex: "#d8b078"}],
  vat: [{size: [0.6, 0.34, 0.6], at: [0, 0, 0], hex: "#6a4a2a"}, {size: [0.5, 0.04, 0.5], at: [0, 0.18, 0], hex: "#efe6cf"}],
  tome: [{size: [0.4, 0.05, 0.3], at: [0, 0, 0], hex: "#a83a3a"}, {size: [0.36, 0.06, 0.26], at: [0, 0.01, 0], hex: "#f0ead8"}, {size: [0.03, 0.08, 0.3], at: [0, 0.01, 0], hex: "#7a2a2a"}],
  crate: [{size: [0.55, 0.22, 0.4], at: [0, 0, 0], hex: "#9a7040"}, {size: [0.45, 0.1, 0.3], at: [0, 0.12, 0], hex: "#d8b860"}],
};
/** Where a prop hangs when not in the right hand: the part and the offset from its origin [x, y, z] in blocks (body parts face -z; y is up). */
const MOUNT = {seedbag: {part: "body", at: [0.45, 0, 0.05]}, anvil: {part: "body", at: [0, -0.2, -0.7]}, oven: {part: "body", at: [0, 0.05, -0.85]}, pot: {part: "body", at: [0, -0.1, -0.7]}, lute: {part: "body", at: [-0.2, 0.25, -0.42]}, bubble: {part: "head", at: [0, 0.8, -0.15]}, desk: {part: "body", at: [0, -0.1, -0.6]}, wheat: {part: "body", at: [0, -0.7, -0.9]}, log: {part: "body", at: [0, 0.05, -0.55]}, vat: {part: "body", at: [0, 0.05, -0.6]}, tome: {part: "body", at: [0, 0.45, -0.4]}, crate: {part: "body", at: [0, 0.1, -0.5]}};
/** Which props (PROPS keys) each act made here shows. */
const PROPS_FOR = {reap: ["scythe", "wheat"], sow: ["seedbag"], chop: ["axe"], saw: ["saw", "log"], guard: ["spear"], bucket: ["bucket"], stir: ["paddle"], hammer: ["bighammer"], cast: ["longrod"], bake: ["peel2"], play_lute: ["lute"], write: ["quill"], mine: ["pickaxe"], read: ["tome"], offer: ["crate"]};
/** Game goods carried on the left hand (gear.js carries) by act. */
const GAME_CARRY = {eat: ["bread"], hand: ["bread"]};

/** The act each job does at work, by season (`work`), and what it does at the market (`market`) when the job has a good to sell. */
const WORK = {
  farmer: {Spring: "sow", Summer: "reap", Autumn: "reap", Winter: "repair"}, woodcutter: "chop", sawyer: "saw", fisher: "cast", baker: "bake", smith: "hammer", miner: "mine",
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
  if (doing === "works" && act) return act;
  if (doing === "is asleep") return "sleep";
  if (doing === "is reading") return "read";
  if (doing === "is selling at the stall") return "offer";
  if (DOING_ACT[doing]) return DOING_ACT[doing];
  if (doing === "is at the market") return "idle"; // a shopper: no act (only a seller behind a counter offers goods)
  if (doing === "is out for the evening") return "play_lute"; // musicians play at the hall in the evening
  if (doing === "is at home for the evening") return hash01(person.id, 21) < 0.5 ? "eat" : "idle"; // supper on the doorstep
  if (doing === "is out and about" || doing === "works") return LOITER[Math.floor(hash01(person.id, 23) * LOITER.length)];
  return null;
}

/** The act of each doing that is not work: where a resident has a purpose (schedule.js whereIn, alarmPlace). */
const DOING_ACT = {"plays at the hall": "play_lute", "sits on a bench": "rest", "reads the bounty board": "read", "is at school": "read", "is playing": "play", "is eating at home": "eat", "sleeps outside": "sleep", "fights the fire": "bucket", "stands watch": "guard"};

/** Pure function. A blank pose (every limb at rest, nothing shown). @example restPose().show // [] */
const restPose = () => poseOf(null, 0, 0);
/** Pure function. A short bump (bell of height 1 at `at`, about `width` wide). @example bump(1, 1, 0.3) // 1 */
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
    case "hammer": { // raises a heavy hammer over the head, brings it down on the anvil, the other hand holds the work
      const k = (t % CYCLE.hammer) / CYCLE.hammer, up = smooth(0, 0.5, k) * (1 - smooth(0.5, 0.62, k));
      p.body[0] = 0.2 + 0.2 * smooth(0.5, 0.62, k) * (1 - smooth(0.7, 1, k)); p.head[0] = 0.35;
      p.armR = [1.1 + 1.7 * up, 0, 0.15]; p.armL = [1.0, 0, -0.3]; p.show = ["bighammer"]; p.legL[0] = 0.2; p.legR[0] = -0.2;
      break;
    }
    case "cast": { // stands with a long rod: a whip back and forward to throw the line, then holds it out, the tip bobbing
      const k = (t % CYCLE.cast) / CYCLE.cast, whip = smooth(0, 0.12, k) * (1 - smooth(0.12, 0.22, k));
      p.body[0] = -0.05 - 0.1 * whip; p.head[0] = 0.1; p.armR = [1.7 + 0.8 * whip + 0.05 * Math.sin(t * 2.3), 0, 0.1]; p.armL = [1.2 + 0.7 * whip, 0, -0.2];
      p.show = ["longrod"]; p.legL[0] = 0.1; p.legR[0] = -0.1;
      break;
    }
    case "bake": { // slides a board of loaves into a glowing oven and draws it out again
      const k = (t % CYCLE.bake) / CYCLE.bake, reach = smooth(0.2, 0.45, k) * (1 - smooth(0.55, 0.8, k));
      p.body[0] = 0.12 + 0.2 * reach; p.head[0] = 0.2; p.armR = [1.45 + 0.1 * reach, 0, 0.15]; p.armL = [1.3, 0, -0.2]; p.show = ["peel2"]; p.tilt.peel2 = 0.1 * reach; p.legL[0] = 0.2 * reach; p.legR[0] = -0.1;
      break;
    }
    case "stir": { // both hands turn a long paddle in a pot, round and round
      const a = (t / CYCLE.stir) * Math.PI * 2;
      p.body[0] = 0.3; p.head[0] = 0.4; p.armR = [1.2 + 0.1 * Math.sin(a), 0.25 * Math.cos(a), 0.15 + 0.2 * Math.cos(a)]; p.armL = [1.1, 0.2 * Math.cos(a), -0.15]; p.show = ["paddle"];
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
    case "bucket": { // leans to pass a bucket along the line to the fire
      const a = t / CYCLE.bucket * Math.PI * 2, swing = Math.sin(a);
      p.body[0] = 0.25 + 0.15 * swing; p.armR = [1.1 + 0.6 * swing, 0, 0.15]; p.armL = [1.1 + 0.6 * swing, 0, -0.15]; p.show = ["bucket"]; p.legL[0] = 0.2; p.legR[0] = -0.2;
      break;
    }
    case "rest": { // sits low on the ground, hands in the lap, head bowed
      p.drop = 0.38; p.legL[0] = 1.35; p.legR[0] = 1.35; p.body[0] = 0.12; p.head[0] = 0.3 + 0.05 * Math.sin(t * 0.7); p.armL = [0.9, 0, -0.1]; p.armR = [0.9, 0, 0.1];
      break;
    }
    case "talk": { // hands gesture while speaking, the other nods and keeps still
      const s = Math.sin(t * 3.1);
      p.show = speaking ? ["bubble"] : []; p.head[0] = speaking ? 0.05 : 0.12 + 0.12 * Math.max(0, Math.sin(t * 2.1)); p.head[1] = speaking ? 0.2 * Math.sin(t * 1.3) : 0;
      p.armR = [speaking ? 0.9 + 0.5 * s : 0.25, 0, speaking ? 0.35 + 0.2 * Math.cos(t * 2.3) : 0.1]; p.armL = [speaking ? 0.7 + 0.4 * Math.cos(t * 2.7) : 0.2, 0, speaking ? -0.3 : -0.1];
      break;
    }
    default: p.head[1] = 0.5 * Math.sin((t / CYCLE.idle) * Math.PI * 2) * smooth(0, 2, t % CYCLE.idle); // idle: stands, looks about now and then
  }
  return p;
}

/** Sounds at each contact of the acts made here (existing sound names, sfx/samples): [time in cycle (fraction), sound name, volume]. */
export const CONTACTS = {
  chop: [[0.64, "dig_wood", 0.7]], hammer: [[0.6, "hammer_tap", 0.6]], cast: [[0.1, "whoosh", 0.4], [0.25, "splash", 0.3]], bake: [[0.4, "oven_roar", 0.3]], stir: [[0.5, "cup_set_down", 0.12]], write: [[0.5, "page_flip", 0.2]], play_lute: [], saw: [[0.25, "saw_cut", 0.4], [0.75, "saw_cut", 0.4]], reap: [[0.5, "dig_grass", 0.5]], sow: [[0.32, "dig_dirt", 0.2]], offer: [[0.5, "coin_clink", 0.5]],
};
/** Sounds of the game's own acts' contacts by fx name (poses.js `contacts`), as occupations/runtime.js CONTACT_FX. */
const FX_SOUND = {spark: ["hammer_tap", 0.6], chip: ["dig_stone", 0.5], oven: ["oven_roar", 0.4], splash: ["splash", 0.4], coin: ["coin_clink", 0.5], soil: ["crate_thump", 0.25], leaf: ["leaf_rustle", 0.5], tap: ["cup_set_down", 0.3], bite: ["eat_soft", 0.5], page: ["page_flip", 0.5]};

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
  reap: [[0.5, [0.85, 0.78, 0.3], 10, 2, 0.08, 0.6, 5]], sow: [[0.5, [0.96, 0.85, 0.3], 12, 3, 0.05, 0.7, 6]], hammer: [[0.6, [1, 0.7, 0.2], 10, 3, 0.05, 0.4, 6]],
};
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

/**
 * Command (allocates meshes for parts the model lacks). Hangs the props an act needs on a gnome model, once. Returns every prop name hung.
 * @param {{parts: Object<string, object>, group: object, gear?: object}} model - mobs.js gnome model @param {string} act
 * @returns {string[]} gear names (without `g_`) the model has now
 */
export function dressFor(model, act) {
  const tools = GAME_TOOLS[act] ?? [], carries = GAME_CARRY[act] ?? [];
  if (tools.length || carries.length) ensureGear(model, tools, carries);
  for (const name of Object.keys(PROPS)) {
    if (!(PROPS_FOR[act] ?? []).includes(name) || model.parts[`g_${name}`]) continue;
    const material = model.gear ??= new THREE.MeshBasicMaterial({vertexColors: true}), node = boxGroup(PROPS[name], material), mount = MOUNT[name] ?? {part: "armR", at: HAND};
    node.position.set(...mount.at); node.visible = false; model.parts[mount.part].add(node); model.parts[`g_${name}`] = node;
  }
  return Object.keys(model.parts).filter(k => k.startsWith("g_")).map(k => k.slice(2));
}

/** Brightness of the props (0..1): they are drawn unlit, so they must not glow at night. */
const PROP_LIGHT = 0.85;
/** Blocks from the player beyond which figures are not posed and make no sound at work (nobody can see them); as occupations/runtime.js ANIM_RANGE. */
const ANIM_RANGE = 40;

export class Activities {
  /** @param {object} rt - the FrontierRuntime (g, timeOfDay, state) */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.now = 0; }

  /** Command. Advances the activity clock once per frame. @param {number} dt */
  tick(dt) { this.now += dt; }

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
    mob.posedAct = act;
  }

  /** Command. Takes a figure out of its pose: upright, props away (after an act ends, before the walk animation takes over). */
  unpose(mob) {
    const P = mob.model.parts;
    P.body.rotation.set(0, 0, 0); P.body.position.y = BODY_PIVOT_Y;
    for (const k of Object.keys(P)) if (k.startsWith("g_")) P[k].visible = false;
    mob.posedAct = null;
  }

  /**
   * Command. One figure of the Avatars for one frame, after the walk animation: its act (job, part of the day, or a talk) and the sounds at the contacts.
   * @param {object} e - Avatars entry (person, mob, chat) @param {{moving: boolean, doing: string}} w - its place now @param {number} dt
   */
  apply(e, w, dt) {
    const m = e.mob, p = this.g.player.body;
    const tod = this.rt.timeOfDay(), snap = this.rt.state.snap;
    const act = e.chat ? "talk" : w.moving ? null : actOf(e.person, legAt(tod).name, w.doing, calendar(snap.day, snap.daysPerYear).season);
    if (!act || Math.hypot(m.body.x - p.x, m.body.z - p.z) > ANIM_RANGE) { if (m.posedAct) this.unpose(m); e.actT = null; return; }
    if (m.posedAct && m.posedAct !== act) this.unpose(m);
    const cycle = CYCLE[act], t = (this.now + hash01(e.person.id, 31) * cycle) % cycle, prev = e.actT ?? t;
    e.actT = t;
    this.pose(m, act, t, {speaking: e.chat?.speaking});
    const to = t < prev ? t + cycle : t;
    for (const [name, volume] of soundsBetween(act, prev, to)) this.g.sound(name, m.body.x, m.body.y + 1, m.body.z, {volume});
    for (const [, rgb, n, speed, size, life, gravity] of dueBetween(FX[act] ?? [], cycle, prev, to)) this.g.particles.burst([m.body.x - Math.sin(m.yaw) * FX_REACH, m.body.y + FX_HEIGHT, m.body.z - Math.cos(m.yaw) * FX_REACH], rgb, n, speed, size, life, gravity);
  }
}
