/**
 * The two people of the Tardis as creature kinds: the Doctor (`doctor`) and the Schoolteacher (`schoolteacher`). They are drawn by the character designer (people/designer.js) from the
 * fixed records of crewlook.js, so they have the same cloth, hair and skin textures as every other person. Entries for the enemy plug-in table (enemies/index.js spreads CREW_PEOPLE).
 *
 * Behaviour: at home they potter within a few blocks of the spot they were put on (`m.home`), turn to face the player who comes near, and now and then say something short. A right click
 * opens the talk (stories/talk.js trees `crew_doctor` ... `crew_teacher_follow`, crewtalk.js). "Come with me" makes them a friend of the player (crew.js followPlayer): they walk behind
 * like a pet, catch up when left behind, and "Stay here" sends them home again. Both are friendly and never attack.
 */
import {acquireLook} from "../people/designer.js";
import {teleportNear, isLoadedAt} from "../animals.js";
import {isPresent} from "../targeting.js";
import {doctorAppearance, teacherAppearance} from "./crewlook.js";
import {AMBIENT, lineOf} from "./crewtalk.js";

/** Blocks they potter from their home, seconds they rest between walks (least, extra), blocks at which they turn to the player. */
const HOME_RADIUS = 4, REST = [3, 6], NOTICE_RANGE = 5;
/** Following: they keep this many blocks from the player, walk faster beyond RUN_DISTANCE, and are brought to the player beyond TELEPORT_DISTANCE (as a pet is: animals.js). */
const FOLLOW_DISTANCE = 3, RUN_DISTANCE = 9, TELEPORT_DISTANCE = 40, RUN = 1.6;
/** A person that is far from the player and not moving for STUCK_SECONDS is stuck behind terrain: it is brought to the player. */
const STUCK_DISTANCE = 14, STUCK_SECONDS = 5, STUCK_SPEED = 0.5;
/** Seconds between two remarks while the player is near (least, extra), and how near. */
const REMARK_EVERY = [40, 50], REMARK_RANGE = 6;
/** The people are about as tall as a citizen (the 1.7 block human template). */
const PERSON_SIZE = [0.6, 1.8];

/**
 * Command. One step of a person who follows the player: walks to within FOLLOW_DISTANCE, runs when far, is brought to the player when very far or stuck. Mutates `m` (state, stuck).
 *
 * @param {object} a - the AI step of mobs.js think ({mobs, m, dt, ctx, dist, toP, walk, face})
 */
function follow(a) {
  const {mobs, m, dt, ctx, dist, toP, walk, face} = a, p = ctx.player;
  if (!isLoadedAt(mobs.world, m.body)) return;
  if (dist > TELEPORT_DISTANCE && isPresent(p) && teleportNear(mobs, m, p)) return;
  if (dist <= FOLLOW_DISTANCE) { m.state = "idle"; m.stuck = 0; face(toP); return; }
  m.state = "walk";
  walk(toP, m.def.speed * (dist > RUN_DISTANCE ? RUN : 1));
  m.stuck = dist > STUCK_DISTANCE && m.speedNow < STUCK_SPEED ? (m.stuck ?? 0) + dt : 0;
  if (m.stuck > STUCK_SECONDS && isPresent(p)) teleportNear(mobs, m, p);
}

/** Command. One step of a person at home: faces the player who is near and waits, else potters around the home spot. */
function pottering(a) {
  const {m, dist, toP, face, wanderHome, ctx} = a;
  if (dist < NOTICE_RANGE && isPresent(ctx.player)) { m.state = "greet"; face(toP); return; }
  if (m.state === "greet") m.state = "idle";
  wanderHome(HOME_RADIUS, REST);
}

/** Command. Says a short remark now and then while the player is near. @param {object} a - the AI step @param {string} who - "doctor" or "teacher" @param {string} speaker - the name shown */
function remark(a, who, speaker) {
  const {m, mobs, dist, ctx} = a;
  if (m.talkCooldown > 0 || dist > REMARK_RANGE || !isPresent(ctx.player)) return;
  m.talkCooldown = REMARK_EVERY[0] + Math.random() * REMARK_EVERY[1];
  m.remarks = (m.remarks ?? Math.floor(Math.random() * 1000)) + 1;
  mobs.hooks.say(`${speaker}: ${lineOf(AMBIENT[who], m.remarks)}`);
}

/**
 * Command. The player's right click: opens the talk (the tree of a person who follows has "Stay here", the other "Come with me"). A person who is down (hurt) only says so.
 *
 * @param {string} who - "doctor" or "teacher" @param {string} speaker - the name shown
 * @returns {(mobs: object, m: object, heldKey?: string) => boolean} the kind's `def.interact`
 */
const talkTo = (who, speaker) => (mobs, m) => {
  if (m.injured) { mobs.hooks.say(`${speaker} needs to rest`); return true; }
  const b = m.body;
  mobs.hooks.talk({who: `crew_${who}${m.friend ? "_follow" : ""}`, x: b.x, y: b.y, z: b.z, look: m.variant.look});
  return true;
};

/**
 * Pure function. A person entry for the enemy table.
 *
 * @param {object} o
 * @param {string} o.who - "doctor" or "teacher" (the keys of the dialogue trees)
 * @param {string} o.name - the kind's name in the UI (also the egg name)
 * @param {string} o.note - the Field Guide line (at most 12 words)
 * @param {() => object} o.look - the appearance record
 * @param {(m: object, c: object) => void} o.pose - extra pose over the walk
 * @returns {object} `{def, model, variant, ai, anim}`
 * @example Object.keys(person({who: "doctor", name: "Doctor", note: "x", look: doctorAppearance, pose() {}})) // ["def", "model", "variant", "ai", "anim"]
 */
function person({who, name, note, look, pose}) {
  return {
    def: {name, note, size: PERSON_SIZE, health: 40, speed: 2.1, cap: 4, danger: 0, hostile: false, designer: true, drops: [], snd: {idle: "bst_person_hurt", hurt: "bst_person_hurt", die: "bst_person_die"}, interact: talkTo(who, name)},
    model: v => acquireLook(v.appearance, {tool: true}), // the look is given back when the creature goes (mobs.js buildModel: def.designer)
    variant: () => { const a = look(); return {appearance: a, look: a.key}; },
    ai(a) {
      const {m} = a;
      m.bst ??= {};
      if (m.fleeTimer > 0) a.flee(); // a blow sends them off, as it would anyone
      else if (m.friend) follow(a);
      else pottering(a);
      remark(a, who, name);
      return false; // the generic steering of mobs.js moves the body
    },
    anim(m, c) {
      const {set, swing} = c, talking = m.state === "greet";
      set("legL", swing); set("legR", -swing); set("armL", -swing * 0.8); set("armR", swing * 0.3);
      set("head", 0, talking ? Math.sin(m.age * 1.6) * 0.18 : 0);
      pose(m, c);
    },
  };
}

export const CREW_PEOPLE = {
  doctor: person({who: "doctor", name: "Doctor", note: "An old traveller with a walking stick and a very big ship.", look: doctorAppearance, pose(m, {set}) { if (m.state === "greet") set("armL", -0.5 + Math.sin(m.age * 0.9) * 0.15, 0, -0.2); }}),
  schoolteacher: person({who: "teacher", name: "Schoolteacher", note: "A young teacher with a notebook who asks many questions.", look: teacherAppearance, pose() {}}),
};
