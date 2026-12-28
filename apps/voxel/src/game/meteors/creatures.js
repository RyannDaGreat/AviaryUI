/**
 * The Moon Man, as an enemy plug-in entry for enemies/index.js ({def, model, ai, anim}). A little curious visitor in a round glass helmet and a silver-blue suit, with a glowing
 * bulb on a stalk. It never hurts anyone. It wanders over crater fields and asteroid chunks, hops in a light-footed way, walks up to look at you (and waves when you stand
 * still), and runs off when hit. The harmless kind no longer visits craters: the crater guards (guards.js) wear its body and are hostile. The Moon's visitors use this kit (space/aliens.js); the Field Guide line is in descriptions.js.
 */
import {blk, limb, inRange, say, go, steer, drive, wander, hopTo} from "../enemies/kit.js";

/** Walking and running speed, how far it sees you, the distance it stops at to look, the roam radius round its home, seconds of a flight after a hit, and the little hop (up speed, seconds between hops). */
const MAN = {walk: 1.1, run: 4.2, sight: 14, look: 3.2, radius: 26, flee: 5, hop: 3.4, hopEvery: [2.5, 4]};

const SUIT = "#9db4cc", SUIT_DARK = "#6c819a", GLASS = "#cfeaff", BULB = "#9fffe0", EYE = "#1a2030", MITT = "#e8eef4";

/**
 * Pure function. The Moon Man's body as model parts (enemies/kit.js parts), in other suit colours for the crater guards (meteors/guards.js).
 * @param {{suit?: string, dark?: string, belt?: string}} [look] - suit, shaded suit and belt colours
 * @returns {object[]} 15 parts: legs, body, pack, belt, arms with mittens, glass helmet with a face, and the glowing bulb on a stalk
 * @example moonParts().length // 15
 */
export const moonParts = ({suit = SUIT, dark = SUIT_DARK, belt = "#e8742a"} = {}) => [
  limb("legL", "root", [0.16, 0.42, 0.18], [-0.12, 0.44, 0], dark), limb("legR", "root", [0.16, 0.42, 0.18], [0.12, 0.44, 0], dark),
  blk("body", "root", [0.46, 0.46, 0.34], [0, 0.68, 0], suit), blk("pack", "body", [0.3, 0.3, 0.14], [0, 0.02, 0.24], dark), blk("belt", "body", [0.48, 0.07, 0.36], [0, -0.1, 0], belt),
  limb("armL", "body", [0.12, 0.38, 0.14], [-0.3, 0.16, 0], suit), blk("mittL", "armL", [0.14, 0.12, 0.16], [0, -0.4, 0], MITT),
  limb("armR", "body", [0.12, 0.38, 0.14], [0.3, 0.16, 0], suit), blk("mittR", "armR", [0.14, 0.12, 0.16], [0, -0.4, 0], MITT),
  blk("head", "body", [0.5, 0.46, 0.46], [0, 0.46, 0], GLASS, {glow: true}), blk("face", "head", [0.36, 0.3, 0.04], [0, -0.02, -0.21], "#4a5a78"),
  blk("eyeL", "face", [0.1, 0.14, 0.02], [-0.09, 0, -0.03], EYE), blk("eyeR", "face", [0.1, 0.14, 0.02], [0.09, 0, -0.03], EYE),
  blk("stalk", "head", [0.04, 0.2, 0.04], [0, 0.32, 0], dark), blk("bulb", "stalk", [0.12, 0.12, 0.12], [0, 0.14, 0], BULB, {glow: true}),
  ];

const moonman = {
  def: {name: "Moon Man", size: [0.55, 1.15], health: 10, speed: MAN.walk, hostile: false, cap: 8, blood: [0.7, 0.9, 1], light: 5,
    drops: [["glow_dust", 0, 2, 0.6], ["mt_ore", 0, 1, 0.3]], snd: {idle: "mob_waddler_squeak", hurt: "mob_waddler_hurt", die: "mob_waddler_hurt"}},
  model: () => moonParts(),
  ai(a) {
    const {m, toP, dist} = a, T = MAN, b = m.body;
    m.home ??= [b.x, b.z];
    m.hopTimer = (m.hopTimer ?? T.hopEvery[0]) - a.dt;
    if (m.age < (m.fleeUntil ?? 0)) { // hit: run from the player in a straight line, hopping
      steer(a, toP + Math.PI, T.run);
    } else if (inRange(a, T.sight)) { // curious: walk up, stop a few blocks away, look, wave
      if (dist > T.look) { if (m.state !== "approach") go(m, "approach", 0); steer(a, toP, T.walk); }
      else { if (m.state !== "look") { go(m, "look", 0); say(a, "mob_waddler_squeak", 0.6); } steer(a, toP, 0); a.face(toP); }
    } else {
      if (m.state === "approach" || m.state === "look") go(m, "idle", 1);
      wander(a, T.radius, T.walk, [2, 4]);
    }
    if (m.hopTimer <= 0 && b.onGround && (m.state === "walk" || m.state === "approach")) { hopTo(m, m.dir ?? 0, Math.hypot(b.vx, b.vz), T.hop); m.hopTimer = T.hopEvery[0] + Math.random() * (T.hopEvery[1] - T.hopEvery[0]); }
    return drive(a, {gravity: 14, step: 1.1}); // light feet: less gravity than the home world, and a step that climbs a crater lip
  },
  anim(m, {set, swing}) {
    const look = m.state === "look";
    set("legL", swing * 0.7); set("legR", -swing * 0.7);
    set("armR", look ? 2.7 + Math.sin(m.age * 6) * 0.35 : -swing * 0.5); set("armL", look ? 0.2 : swing * 0.5);
    set("head", look ? Math.sin(m.age * 2.2) * 0.12 : 0, look ? Math.sin(m.age * 1.4) * 0.35 : 0);
    set("bulb", 0, m.age * 2);
  },
  hurt(m, amount) { m.fleeUntil = m.age + MAN.flee; return amount; },
};

/** The Moon Man's entry in the enemy table (enemies/index.js spreads it). */
export const METEOR_ENEMIES = {moonman};
/** Seconds a hit Moon Man runs, for the tests. */
export const MOON_MAN_FLEE_S = MAN.flee;
