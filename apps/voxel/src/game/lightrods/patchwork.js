/**
 * The Patchwork Golem: a friendly, clumsy figure sewn together from odd parts (a green-grey body, a grey arm and a brown arm, legs of two colours, a stitched
 * mouth, mismatched eyes, two bolts in its neck). It lies on the Patched Table of a laboratory (stormdefs.js) until a Lightning Rod nearby is struck (works.js),
 * then it stands up. It is harmless: it walks with its arms out in front, follows a player who comes near at a safe distance, potters about its home when nobody
 * is near, and says a few words now and then. It does not fight or hurt anyone. Hit it and it is a creature like any other: 30 health.
 *
 * Original design: a comic stitched-together figure, not any film's creature.
 */
import {part} from "../animals.js";

/** Colours of the mismatched parts. */
const BODY = "#8da373", HEAD = "#9bb58a", ARM_GREY = "#7d8ba0", ARM_BROWN = "#a38560", LEG_BLUE = "#566a85", LEG_BROWN = "#7b6350", PATCH = "#b8935c", PATCH_RED = "#b5574a", STITCH = "#2b2b2f", STEEL = "#9aa0aa", HAIR = "#4a3a2a", WHITE = "#f1f1e6", YELLOW = "#e8d65a", MOUTH = "#3a2a2a";
/** It keeps this many blocks from a player (it follows only when farther) and follows within FOLLOW_RANGE blocks; it walks at WALK_SHARE of its speed when close and at CATCH_SHARE when far. */
const KEEP = 3, FOLLOW_RANGE = 14, WALK_SHARE = 0.7, CATCH_SHARE = 1;
/** Seconds after waking that it stands still with its arms out (it has just stood up). */
const RISE = 3;
/** It pottered within this many blocks of home, resting this many seconds (least, most). */
const HOME_RADIUS = 6, REST = [2, 5];
/** Words: seconds between two lines (least, extra) while a player is within TALK_RANGE blocks. */
const LINES = ["Hnnng. Friend?", "Cold. Table cold.", "Big sky. Loud. Flash!", "Parts. All mine. Mostly.", "Hello. I am new.", "Do not touch the bolts."], TALK_EVERY = [30, 30], TALK_RANGE = 8;
/** Arms held out in front (radians, forward is negative x rotation) and the swing of the arms and legs with the walk. */
const ARMS_OUT = -1.25, ARM_SWING = 0.18, LEG_SWING = 0.55;

/**
 * Pure function. The golem's parts (y = 0 is the floor, the front is -z), parent first.
 *
 * @returns {object[]} part rows (animals.js `part`)
 * @example patchworkParts().map(p => p.name).includes("boltL") // true
 * @example patchworkParts().filter(p => p.name.startsWith("leg")).length // 2
 */
export function patchworkParts() {
  return [
    part("legL", "root", [0.3, 0.95, 0.32], [-0.2, 0.95, 0], [0, -0.475, 0], LEG_BLUE),
    part("legR", "root", [0.3, 0.95, 0.32], [0.2, 0.95, 0], [0, -0.475, 0], LEG_BROWN),
    part("kneePatch", "legL", [0.2, 0.2, 0.02], [0, -0.5, -0.17], [0, 0, 0], PATCH),
    part("body", "root", [0.74, 0.85, 0.42], [0, 1.0, 0], [0, 0.425, 0], BODY),
    part("patchA", "body", [0.28, 0.26, 0.02], [0.12, 0.45, -0.22], [0, 0, 0], PATCH),
    part("patchB", "body", [0.22, 0.3, 0.02], [-0.18, 0.25, -0.22], [0, 0, 0], PATCH_RED),
    part("seam", "body", [0.7, 0.04, 0.03], [0, 0.62, -0.215], [0, 0, 0], STITCH),
    part("seamDown", "body", [0.04, 0.5, 0.03], [0, 0.35, -0.215], [0, 0, 0], STITCH),
    part("head", "body", [0.52, 0.52, 0.48], [0, 0.85, 0], [0, 0.26, 0], HEAD),
    part("hair", "head", [0.5, 0.1, 0.3], [0, 0.52, 0.05], [0, 0.05, 0], HAIR),
    part("eyeL", "head", [0.14, 0.14, 0.03], [-0.13, 0.32, -0.245], [0, 0, 0], WHITE),
    part("eyeR", "head", [0.08, 0.08, 0.03], [0.14, 0.31, -0.245], [0, 0, 0], YELLOW),
    part("brow", "head", [0.4, 0.05, 0.03], [0, 0.42, -0.245], [0, 0, 0], STITCH),
    part("mouth", "head", [0.3, 0.05, 0.03], [0, 0.12, -0.245], [0, 0, 0], MOUTH),
    part("boltL", "head", [0.16, 0.1, 0.1], [-0.32, 0.02, 0], [0, 0, 0], STEEL),
    part("boltR", "head", [0.16, 0.1, 0.1], [0.32, 0.02, 0], [0, 0, 0], STEEL),
    part("armL", "body", [0.22, 0.85, 0.24], [-0.48, 0.72, 0], [0, -0.4, 0], ARM_GREY),
    part("armR", "body", [0.22, 0.85, 0.24], [0.48, 0.72, 0], [0, -0.4, 0], ARM_BROWN),
    part("cuffR", "armR", [0.26, 0.1, 0.28], [0, -0.75, 0], [0, 0, 0], PATCH_RED),
  ];
}

/** Command. The golem says a line now and then (shown as "Golem: line") when a player is near. */
function speak(mobs, m) {
  m.lines = (m.lines ?? Math.floor(Math.random() * LINES.length)) + 1;
  mobs.hooks.say(`Golem: ${LINES[m.lines % LINES.length]}`);
}

/** Command. The golem's pose: arms out in front, swinging a little with the walk; legs swing; the head tilts when it is looking at something. */
function pose(m, {set, swing}) {
  const rising = m.age < RISE;
  set("armL", rising ? ARMS_OUT * 0.5 : ARMS_OUT + swing * ARM_SWING); set("armR", rising ? ARMS_OUT * 0.5 : ARMS_OUT - swing * ARM_SWING);
  set("legL", swing * LEG_SWING); set("legR", -swing * LEG_SWING);
  set("head", 0, 0, Math.sin(m.age * 0.9) * 0.08);
}

export const PATCHWORK_ENTRY = {
  def: {name: "Patchwork Golem", note: "Sewn from odd parts. Clumsy and friendly.", size: [0.8, 2.0], health: 30, speed: 2, cap: 4, danger: 0, hostile: false, blood: [0.55, 0.65, 0.45],
    drops: [["iron_lump", 0, 1, 0.3], ["gnome_coin", 0, 2, 0.4]], snd: {idle: "mob_gnome_idle", hurt: "mob_gnome_hurt", die: "mob_gnome_die"}},
  model: () => patchworkParts(),
  variant: () => ({}),
  ai(a) {
    const {mobs, m, dist, toP, walk, face, wanderHome, ctx} = a, p = ctx.player;
    if (m.fleeTimer > 0) { a.flee(); return false; }
    if (m.age < RISE) { m.state = "idle"; return false; } // it has just stood up
    if (!p.dead && dist < FOLLOW_RANGE) {
      if (dist > KEEP) { m.state = "walk"; walk(toP, m.def.speed * (dist > FOLLOW_RANGE / 2 ? CATCH_SHARE : WALK_SHARE)); } else { m.state = "idle"; face(toP); }
      if (m.talkCooldown <= 0 && dist < TALK_RANGE) { m.talkCooldown = TALK_EVERY[0] + Math.random() * TALK_EVERY[1]; speak(mobs, m); }
    } else wanderHome(HOME_RADIUS, REST);
    return false; // the generic steering of mobs.js moves the body
  },
  anim: pose,
};
