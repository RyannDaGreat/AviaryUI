/**
 * The creatures of the Backrooms levels, as entries for the enemy plug-in table (enemies/index.js spreads `SPOOK_ENEMIES`). They are ordinary
 * creatures of mobs.js: spawned, moved by `drive`, hurt and removed like the rest, and kept out of the player's body by contact.js.
 * The director (spook.js) places them and writes the player's gaze into `m.gz` a few times a second; each AI reads that and obeys its own
 * rules. A creature without a director (m.spook unset, as in the contact test) just stands.
 *
 *   Faceless  a still figure in office clothes. Stands at the far end of halls. Frozen while seen, steps closer when you look away. Close
 *             and unseen, it tilts its head and creaks (the warning); keep your eyes on it and it is gone.
 *   Grin      two pale points and a grin in the dark. Light pushes it back: it stops at the edge of a lit cell and recoils from a lamp.
 *   Hound     pale and lean. Sprint and it runs at you; stand still and it freezes, then loses interest.
 *   Greeter   a party figure, far too cheerful. Harmless: it pops a confetti shot at your feet and leaves.
 *   Pipe Lurker  knocks in the ceiling pipes, and a pale hand comes down to the carpet. Harmless noise first, a rare touch later.
 *
 * Every attack follows a warning (a sound and a visible tell) and only happens when the director says `m.spook.canHurt`.
 */
import {blk, limb, go, warn, steer, drive, say, puff, hurtPlayer, touching, heading, frontSpot} from "../enemies/kit.js";
import {mob} from "../inspect/registry.js";
import {ZONE, DARK_MAX, LIT_MIN} from "./spook.js";

/* ---------- tuning (blocks, blocks per second, seconds) ---------- */

/** Faceless: walking speed when unseen, how long unseen before it moves, how long unseen before it is lost, the tell distance and length, the lunge (seconds and speed) after the tell, reach of the touch, and the damage. */
const FACELESS = {speed: 1.5, moveAfter: 0.8, lostAfter: 8, tellDist: 3.4, tellTime: 1.5, lunge: 0.6, lungeSpeed: 7, reach: 1.1, damage: 2, knock: 3, nearGone: 6, nearHold: 2, peekGone: 0.25, tag: "faceless", tellSound: "spk_faceless_creak", endSound: "spk_faceless_touch"};
/** Greeter: the same rules as the faceless, but it only pops. */
const GREETER = {speed: 1.7, moveAfter: 0.8, lostAfter: 8, tellDist: 3.4, tellTime: 1.4, lunge: 0, lungeSpeed: 0, reach: 0, damage: 0, knock: 0, nearGone: 6, nearHold: 2, peekGone: 0.25, tag: "greeter", tellSound: "spk_greeter_giggle", endSound: "spk_greeter_pop"};
/** Grin: creep speed in the dark, how far (blocks) ahead it looks for light, rush speed, the distance a rush may start from, the warning time, the damage, and how long it recoils. */
const GRIN = {creep: 2.0, lookAhead: 0.9, rush: 6.5, rushFrom: 7, warn: 1.4, damage: 3, knock: 4, recoil: 0.8, recoilSpeed: 4, lampReach: 5};
/** Hound: the player's speed (blocks/s) that counts as running and as standing still, the smoothing rate, how long running before it notices, prowl and charge speeds, the ring it keeps, charge range, tell time, bite, calm after a skid, and boredom. */
const HOUND = {run: 5.5, still: 0.35, smooth: 6, notice: 0.6, prowl: 2.0, charge: 8.4, ring: [9, 14], range: 30, tell: 0.9, reach: 1.3, damage: 2, knock: 4, calm: 8, bored: 14, away: 5, awaySpeed: 3.2, retreat: 5, skid: 1.2, side: 0.8, arc: 0.6, stopShort: 4.5, stopFor: 0.5, chargeMax: 4};
/** Pipe lurker: how long the knocking goes on before the hand comes down, the touch damage, and how long a hand hangs. */
const PIPE = {knocks: 3, knockGap: 0.7, reach: 1.6, damage: 1, hang: 1.2};

/** Gaze of a creature with no director: looked at, so it stands still. */
const NO_GAZE = {zone: ZONE.stare, los: true, nx: 0, ny: 0, dist: 0, light: 0, pLit: false, lamp: 0, t: 0};

/* ---------- shared steps ---------- */

/** Command. The creature leaves the world without a trace (a gone creature is the scare). Returns true so an AI can `return vanish(...)`. */
function vanish(a, why) {
  a.m.spook.gone = why;
  a.mobs.remove(a.m);
  return true;
}

/** Command. Stands still: brakes and keeps the body on the floor. */
const stand = a => { steer(a, 0, 0, {face: false}); return drive(a); };

/** Pure function. Whether the player is seeing a creature: on screen with nothing in between. @example watched({zone: "edge", los: true}) // true; watched({zone: "edge", los: false}) // false; watched({zone: "out", los: true}) // false */
const watched = g => g.los && g.zone !== ZONE.out;

/**
 * Command. The step of the still figures (faceless, greeter). Seen: frozen (and gone if you walk up to it and hold its gaze, or look straight at a peeker).
 * Unseen: after `moveAfter` seconds it walks toward you without moving its legs; unseen too long it is lost; unseen and close it tells (the warning),
 * and at the end of the tell lunges and touches you if it may hurt, else is simply gone. Seen during the tell or the lunge: gone.
 *
 * @param {object} a - the AI argument of mobs.js `think` @param {object} T - FACELESS or GREETER
 * @returns {true}
 */
function statue(a, T) {
  const {m, dt, dist, toP} = a, S = m.spook;
  if (!S || m.model.group.visible === false) return stand(a);
  if (S.struck) return vanish(a, "struck");
  const g = m.gz ?? NO_GAZE, seen = watched(g);
  S.out = seen ? 0 : (S.out ?? 0) + dt; S.eyed = seen ? (S.eyed ?? 0) + dt : 0;
  a.face(toP);
  if (m.state === "tell") {
    stand(a);
    if (seen) return vanish(a, "watched");
    if (m.timer > 0) return true;
    if (S.canHurt && T.damage) { go(m, "lunge", T.lunge); return true; } // the touch: a short rush at you, which a look stops
    say(a, T.endSound);
    if (!T.damage) puff(a, [1, 0.35, 0.55], 24, 3, 0.1, 1.2, 1.2, 0.5);
    return vanish(a, "touched");
  }
  if (m.state === "lunge") {
    if (seen) return vanish(a, "watched");
    steer(a, toP, T.lungeSpeed, {face: false});
    if (touching(a, T.reach)) { hurtPlayer(a, T.damage, T.knock, T.tag); S.hurt = true; say(a, T.endSound); return vanish(a, "touched"); }
    if (m.timer <= 0) return vanish(a, "missed");
    return drive(a);
  }
  if (seen) {
    if (dist < T.nearGone && S.eyed > T.nearHold) return vanish(a, "stared");
    if (S.mode === "peek" && g.zone === ZONE.stare && S.eyed > T.peekGone) return vanish(a, "looked");
    return stand(a);
  }
  if (S.out > T.lostAfter) return vanish(a, "lost");
  if (S.out <= T.moveAfter) return stand(a);
  if (dist < T.tellDist) { go(m, "tell", T.tellTime); warn(m, T.tellTime); say(a, T.tellSound); return stand(a); }
  steer(a, toP, T.speed, {face: false});
  return drive(a);
}

/** Command. Hurts the player when allowed, and tells the director. */
function bite(a, damage, knock, tag, sound) {
  if (!a.m.spook.canHurt) return;
  hurtPlayer(a, damage, knock, tag); say(a, sound); a.m.spook.hurt = true;
}

/* ---------- faceless ---------- */

const SUIT = "#3b3d45", SUIT_DARK = "#2c2d33", SHIRT = "#d6d2c4", SKIN = "#cfc7b9", HAIR = "#2a2622", TIE = "#6a2c2c", SHOE = "#16161a";
const faceless = {
  def: {name: "Faceless", size: [0.6, 1.9], health: 30, speed: FACELESS.speed, hostile: true, dark: true, cap: 1, blood: [0.8, 0.8, 0.8], drops: [],
    note: "A thin faceless figure in office clothes. Each time, it is closer.",
    snd: {idle: "spk_static", hurt: "spk_faceless_creak", die: "spk_faceless_creak"}},
  model: () => [
    limb("legL", "root", [0.2, 0.92, 0.22], [-0.13, 0.94, 0], SUIT_DARK), blk("shoeL", "legL", [0.22, 0.1, 0.32], [0, -0.9, -0.04], SHOE),
    limb("legR", "root", [0.2, 0.92, 0.22], [0.13, 0.94, 0], SUIT_DARK), blk("shoeR", "legR", [0.22, 0.1, 0.32], [0, -0.9, -0.04], SHOE),
    blk("body", "root", [0.5, 0.62, 0.28], [0, 1.25, 0], SUIT), blk("shirt", "body", [0.18, 0.52, 0.03], [0, 0.03, -0.155], SHIRT), blk("tie", "body", [0.06, 0.42, 0.03], [0, -0.02, -0.17], TIE),
    limb("armL", "body", [0.14, 0.72, 0.16], [-0.33, 0.27, 0], SUIT), blk("handL", "armL", [0.12, 0.16, 0.14], [0, -0.78, 0], SKIN),
    limb("armR", "body", [0.14, 0.72, 0.16], [0.33, 0.27, 0], SUIT), blk("handR", "armR", [0.12, 0.16, 0.14], [0, -0.78, 0], SKIN),
    blk("neck", "body", [0.1, 0.1, 0.1], [0, 0.36, 0], SKIN),
    blk("head", "body", [0.3, 0.38, 0.3], [0, 0.6, 0], SKIN), blk("hair", "head", [0.32, 0.1, 0.32], [0, 0.17, 0.01], HAIR), blk("sideL", "head", [0.02, 0.18, 0.26], [-0.15, 0.07, 0.01], HAIR), blk("sideR", "head", [0.02, 0.18, 0.26], [0.15, 0.07, 0.01], HAIR),
  ],
  ai: a => statue(a, FACELESS),
  hurt: m => { if (m.spook) m.spook.struck = true; return 0; },
  anim(m, {set}) { // no legs: it glides. The tell: the head tips far to one side and the hands lift
    const tell = m.state === "tell";
    set("head", 0, 0, tell ? 0.55 + Math.sin(m.age * 2) * 0.04 : 0);
    set("armL", tell ? -0.5 : 0.04, 0, 0.05); set("armR", tell ? -0.5 : 0.04, 0, -0.05);
  },
};

/* ---------- greeter ---------- */

const greeter = {
  def: {name: "Greeter", size: [0.7, 1.7], health: 30, speed: GREETER.speed, hostile: false, cap: 1, blood: [1, 0.4, 0.6], drops: [],
    note: "A painted-smile party figure, far too happy to see you.",
    snd: {idle: "spk_greeter_giggle", hurt: "spk_greeter_pop", die: "spk_greeter_pop"}},
  model: () => [
    limb("legL", "root", [0.2, 0.8, 0.22], [-0.14, 0.82, 0], "#e6409a"), blk("shoeL", "legL", [0.24, 0.1, 0.34], [0, -0.78, -0.05], "#f2d23a"),
    limb("legR", "root", [0.2, 0.8, 0.22], [0.14, 0.82, 0], "#3aa0e6"), blk("shoeR", "legR", [0.24, 0.1, 0.34], [0, -0.78, -0.05], "#f2d23a"),
    blk("body", "root", [0.54, 0.6, 0.3], [0, 1.12, 0], "#f2c42e"), blk("dot1", "body", [0.1, 0.1, 0.03], [-0.12, 0.1, -0.16], "#e6409a"), blk("dot2", "body", [0.1, 0.1, 0.03], [0.1, -0.08, -0.16], "#3aa0e6"), blk("dot3", "body", [0.1, 0.1, 0.03], [0.12, 0.17, -0.16], "#46c46a"),
    limb("armL", "body", [0.15, 0.62, 0.16], [-0.36, 0.26, 0], "#f2c42e"), blk("handL", "armL", [0.16, 0.16, 0.16], [0, -0.68, 0], "#fbfaf2"),
    limb("armR", "body", [0.15, 0.62, 0.16], [0.36, 0.26, 0], "#f2c42e"), blk("handR", "armR", [0.16, 0.16, 0.16], [0, -0.68, 0], "#fbfaf2"),
    blk("head", "body", [0.44, 0.4, 0.4], [0, 0.55, 0], "#f6e6cc"),
    blk("eyeL", "head", [0.09, 0.1, 0.03], [-0.1, 0.06, -0.205], "#ffffff"), blk("pupL", "eyeL", [0.04, 0.04, 0.02], [0, 0, -0.015], "#111111"),
    blk("eyeR", "head", [0.09, 0.1, 0.03], [0.1, 0.06, -0.205], "#ffffff"), blk("pupR", "eyeR", [0.04, 0.04, 0.02], [0, 0, -0.015], "#111111"),
    blk("cheekL", "head", [0.08, 0.06, 0.03], [-0.16, -0.05, -0.205], "#ee6a7a"), blk("cheekR", "head", [0.08, 0.06, 0.03], [0.16, -0.05, -0.205], "#ee6a7a"),
    blk("mouth", "head", [0.3, 0.1, 0.03], [0, -0.1, -0.205], "#8a1a2a"), blk("teeth", "mouth", [0.26, 0.04, 0.02], [0, 0.02, -0.012], "#fbfaf2"),
    blk("hat1", "head", [0.34, 0.12, 0.34], [0, 0.26, 0], "#e6409a"), blk("hat2", "hat1", [0.22, 0.12, 0.22], [0, 0.12, 0], "#f2d23a"), blk("hat3", "hat2", [0.1, 0.12, 0.1], [0, 0.12, 0], "#3aa0e6"),
    blk("string", "armR", [0.02, 0.9, 0.02], [0.05, -0.9, -0.05], "#dddddd"),
    blk("balloon", "string", [0.34, 0.4, 0.34], [0, 0.65, 0], "#e63a3a"), blk("shine", "balloon", [0.07, 0.1, 0.03], [-0.08, 0.08, -0.17], "#ffd0d0"),
  ],
  ai: a => statue(a, GREETER),
  hurt: m => { if (m.spook) m.spook.struck = true; return 0; },
  anim(m, {set, g}) { // waves while it is looked at, hops while it walks
    const seen = m.gz && watched(m.gz), tell = m.state === "tell";
    set("armL", 0.1, 0, 0.1); set("armR", seen || tell ? -2.7 + Math.sin(m.age * 7) * 0.45 : 0.1, 0, -0.1);
    set("head", 0, 0, tell ? Math.sin(m.age * 9) * 0.18 : 0);
    if (m.speedNow > 0.2) g.position.y += Math.abs(Math.sin(m.age * 8)) * 0.12;
  },
};

/* ---------- grin ---------- */

/** Pure function. The x and y (blocks) of tooth i of n along a smile: a shallow curve that rises at both ends. @example tooth(0, 9) // {x: -0.2, y: 0.04}; tooth(4, 9) // {x: 0, y: 0} */
const tooth = (i, n) => { const u = i / (n - 1) * 2 - 1; return {x: u * 0.2, y: u * u * 0.04}; };
const TEETH = 9, FACE_GLOW = "#f3f1e4";
const grin = {
  def: {name: "Grin", size: [0.7, 2.2], health: 30, speed: GRIN.creep, hostile: true, dark: true, cap: 1, blood: [0.9, 0.9, 0.85], drops: [],
    note: "Two pale points and teeth in the dark. It stops at light.",
    snd: {idle: "spk_grin_hum", hurt: "spk_grin_hiss", die: "spk_grin_hiss"}},
  model: () => [
    blk("body", "root", [0.4, 1.2, 0.26], [0, 1.2, 0], "#040405"),
    limb("armL", "body", [0.1, 1.0, 0.1], [-0.28, 0.5, 0], "#040405"), limb("armR", "body", [0.1, 1.0, 0.1], [0.28, 0.5, 0], "#040405"),
    blk("head", "body", [0.5, 0.52, 0.4], [0, 0.88, 0], "#040405"),
    blk("eyeL", "head", [0.07, 0.12, 0.03], [-0.12, 0.06, -0.205], FACE_GLOW, {glow: true}), blk("eyeR", "head", [0.07, 0.12, 0.03], [0.12, 0.06, -0.205], FACE_GLOW, {glow: true}),
    blk("grin", "head", [0.02, 0.02, 0.02], [0, -0.1, -0.205], "#040405", {solid: "the anim widens it (scale)"}),
    ...Array.from({length: TEETH}, (_, i) => { const t = tooth(i, TEETH); return blk(`tooth${i}`, "grin", [0.034, 0.05, 0.03], [t.x, t.y, 0], FACE_GLOW, {glow: true}); }),
  ],
  ai: grinAi,
  hurt: m => { if (m.spook) m.spook.struck = true; return 0; },
  anim(m, {set, P}) { // the grin widens in the warning and the rush; it sways a little
    if (P.grin) { const wide = m.state === "warn" || m.state === "rush" ? 1.35 + Math.sin(m.age * 14) * 0.08 : 1; P.grin.scale.set(wide, wide, 1); }
    set("armL", 0.05 + Math.sin(m.age * 0.9) * 0.04, 0, 0.04); set("armR", 0.05 - Math.sin(m.age * 0.9) * 0.04, 0, -0.04);
  },
};

/**
 * Command. The grin's step. Light pushes it back: in a lit cell, or near a lamp, it recoils (backs off, hisses, is gone). Seen, it is frozen; a peeker
 * is gone when looked at straight. Unseen, it creeps toward you through dark cells only and stops at the edge of the light. When it may hurt, you are in
 * the dark and unseen close by, it warns (the grin widens, a rising whine), then rushes; light or a look at the wrong moment sends it back.
 * @param {object} a - the AI argument of mobs.js `think` @returns {true}
 */
function grinAi(a) {
  const {m, dt, dist, toP} = a, S = m.spook, b = m.body;
  if (!S || m.model.group.visible === false) return stand(a);
  if (S.struck) return vanish(a, "struck");
  const g = m.gz ?? NO_GAZE, seen = watched(g), lamp = g.lamp > 0 && dist < GRIN.lampReach + g.lamp * 0.5;
  S.eyed = seen ? (S.eyed ?? 0) + dt : 0;
  a.face(toP);
  if (m.state === "recoil") {
    steer(a, toP + Math.PI, GRIN.recoilSpeed, {face: false});
    if (m.timer <= 0) return vanish(a, "light");
    return drive(a);
  }
  if (g.light >= LIT_MIN || lamp || (m.state !== "idle" && g.pLit)) { go(m, "recoil", GRIN.recoil); say(a, "spk_grin_hiss"); return stand(a); }
  if (m.state === "warn") {
    stand(a);
    if (m.timer <= 0) go(m, "rush", 2.5);
    return true;
  }
  if (m.state === "rush") {
    steer(a, toP, GRIN.rush);
    if (touching(a, 1.2)) { bite(a, GRIN.damage, GRIN.knock, "grin", "spk_grin_bite"); return vanish(a, "bit"); }
    if (m.timer <= 0) return vanish(a, "missed");
    return drive(a);
  }
  if (seen) {
    if (S.mode === "peek" && g.zone === ZONE.stare && S.eyed > 0.25) return vanish(a, "looked");
    return stand(a);
  }
  if (S.canHurt && dist < GRIN.rushFrom && !g.pLit) { go(m, "warn", GRIN.warn); warn(m, GRIN.warn); say(a, "spk_grin_warn"); return stand(a); }
  const ahead = [b.x - Math.sin(toP) * GRIN.lookAhead, b.z - Math.cos(toP) * GRIN.lookAhead]; // one step toward the player
  const next = a.mobs.world.getLight(Math.floor(ahead[0]), Math.floor(b.y + 0.5), Math.floor(ahead[1])).block;
  if (next > DARK_MAX) return stand(a); // the edge of the light: it waits there
  steer(a, toP, GRIN.creep, {face: false});
  return drive(a);
}

/* ---------- hound ---------- */

const HIDE = "#b9aa9c", HIDE_DARK = "#8f8174", BONE = "#e2d9c4";
const hound = {
  def: {name: "Pale Hound", size: [0.7, 0.9], health: 30, speed: HOUND.charge, hostile: true, dark: true, cap: 1, blood: [0.7, 0.6, 0.55], drops: [],
    note: "A pale hound. It chases runners and freezes if you stand still.",
    snd: {idle: "spk_hound_pant", hurt: "spk_hound_whine", die: "spk_hound_whine"}},
  model: () => [
    ...[["legFL", -1, -1], ["legFR", 1, -1], ["legBL", -1, 1], ["legBR", 1, 1]].map(([n, sx, sz]) => limb(n, "root", [0.1, 0.62, 0.1], [sx * 0.18, 0.64, sz * 0.36], HIDE_DARK)),
    blk("body", "root", [0.4, 0.38, 0.86], [0, 0.78, 0.04], HIDE), blk("chest", "body", [0.42, 0.42, 0.3], [0, -0.02, -0.28], HIDE), blk("spine", "body", [0.08, 0.06, 0.8], [0, 0.22, 0], HIDE_DARK),
    blk("rib1", "body", [0.42, 0.03, 0.04], [0, 0.04, -0.06], HIDE_DARK), blk("rib2", "body", [0.42, 0.03, 0.04], [0, 0.04, 0.1], HIDE_DARK),
    blk("tail", "body", [0.05, 0.05, 0.5], [0, 0.12, 0.64], HIDE_DARK),
    blk("head", "body", [0.24, 0.24, 0.34], [0, 0.14, -0.6], HIDE), blk("jaw", "head", [0.2, 0.06, 0.3], [0, -0.14, -0.07], HIDE_DARK), blk("fangs", "jaw", [0.16, 0.05, 0.02], [0, 0.04, -0.15], BONE),
    blk("eyeL", "head", [0.05, 0.05, 0.02], [-0.08, 0.05, -0.18], "#ebe6cc"), blk("eyeR", "head", [0.05, 0.05, 0.02], [0.08, 0.05, -0.18], "#ebe6cc"),
  ],
  ai: houndAi,
  hurt: m => { if (m.spook) m.spook.struck = true; return 0; },
  anim(m, {set, swing, g}) {
    set("legFL", swing); set("legBR", swing); set("legFR", -swing); set("legBL", -swing);
    const tell = m.state === "tell", low = m.state === "prowl" || m.state === "skid" || m.state === "idle";
    set("head", tell ? -0.35 : low ? 0.4 : 0.1);
    if (tell) g.rotation.z = Math.sin(m.age * 40) * 0.05;
    g.rotation.x = m.state === "charge" ? -0.06 : 0;
  },
};

/**
 * Command. The hound's step. It shadows you in front of you at a ring, never circling behind. Running (sprint) for a moment makes it tell (a bark, the body
 * shaking) and then charge; standing still freezes it, and later it trots off. A charge ends in a skid when you stop; it bites only if it may hurt and you
 * are still running when it arrives, then it leaves. Charges before the late stage stop short: the warning without the bite.
 * @param {object} a - the AI argument of mobs.js `think` @returns {true}
 */
function houndAi(a) {
  const {m, dt, dist, toP} = a, S = m.spook, b = m.body, p = a.ctx.player, H = HOUND;
  if (!S || m.model.group.visible === false) return stand(a);
  if (S.struck) return vanish(a, "struck");
  const g = m.gz ?? NO_GAZE, v = a.ctx.playerSpeed ?? 0; // blocks per second; the creature step sets it before this runs
  S.v = (S.v ?? v) + (v - (S.v ?? v)) * Math.min(1, dt * H.smooth);
  const running = S.v > H.run, still = S.v < H.still;
  S.runFor = running ? (S.runFor ?? 0) + dt : 0; S.stillFor = still ? (S.stillFor ?? 0) + dt : 0; S.calm = Math.max(0, (S.calm ?? 0) - dt); S.ring ??= Math.min(H.ring[1], Math.max(H.ring[0], dist));
  if (m.state === "idle" || m.state === "walk") go(m, "prowl", 0);
  a.face(toP);
  if (m.state === "away" || m.state === "retreat") {
    steer(a, toP + Math.PI, m.state === "away" ? H.awaySpeed : H.charge * 0.6, {face: false});
    if (m.timer <= 0) return vanish(a, m.state);
    return drive(a);
  }
  if (m.state === "tell") {
    stand(a);
    if (!running && S.v < H.run * 0.8) { go(m, "prowl", 0); return true; } // you stopped in time
    if (m.timer <= 0) { go(m, "charge", H.chargeMax); S.still = 0; }
    return true;
  }
  if (m.state === "charge") {
    S.still = still ? (S.still ?? 0) + dt : 0;
    const stopShort = !S.canHurt && dist < H.stopShort;
    if (S.still > H.stopFor || stopShort) { go(m, "skid", H.skid); S.calm = H.calm; say(a, "spk_hound_growl"); return stand(a); }
    if (touching(a, H.reach)) {
      if (S.canHurt && !still) { bite(a, H.damage, H.knock, "hound", "spk_hound_bite"); go(m, "retreat", H.retreat); return stand(a); }
      go(m, "skid", H.skid); S.calm = H.calm; return stand(a);
    }
    if (m.timer <= 0) { go(m, "prowl", 0); return stand(a); }
    steer(a, toP, H.charge);
    return drive(a);
  }
  if (m.state === "skid") {
    stand(a);
    if (m.timer <= 0) go(m, "prowl", 0);
    return true;
  }
  if (running && S.runFor > H.notice && dist < H.range && S.calm <= 0) { go(m, "tell", H.tell); warn(m, H.tell); say(a, "spk_hound_bark"); return stand(a); }
  if (still) {
    if (S.stillFor > H.bored) { go(m, "away", H.away); return stand(a); }
    return stand(a);
  }
  const bearing = heading(b.x - p.x, b.z - p.z), spot = frontSpot(p, bearing, S.ring, H.arc, (m.id % 2 ? 1 : -1) * H.side);
  const toSpot = heading(spot.x - b.x, spot.z - b.z), far = Math.hypot(spot.x - b.x, spot.z - b.z);
  steer(a, toSpot, far > 1 ? H.prowl : 0, {face: false});
  return drive(a);
}

/* ---------- pipe lurker ---------- */

const PIPE_GREY = "#6c7076", PIPE_PALE = "#c9c2b2";
/** Height of the pipe end over the carpet and length of the arm (blocks): the ceiling here is three blocks over the carpet. */
const PIPE_TOP = 2.85, PIPE_ARM = 2.4;
const pipe = {
  def: {name: "Pipe Lurker", size: [0.6, 0.9], health: 30, speed: 0, hostile: true, dark: true, cap: 1, blood: [0.8, 0.8, 0.75], drops: [],
    note: "Something in the pipes. It knocks, then a long pale hand drops.",
    snd: {idle: "spk_pipe_knock", hurt: "spk_pipe_scrape", die: "spk_pipe_scrape"}},
  model: () => [
    // the sleeve is a pipe end at the ceiling (about 2.85 over the carpet); the arm hangs from it to just over the carpet
    blk("sleeve", "root", [0.34, 0.2, 0.34], [0, PIPE_TOP, 0], PIPE_GREY),
    limb("arm", "root", [0.1, PIPE_ARM, 0.1], [0, PIPE_TOP - 0.05, 0], PIPE_PALE), blk("hand", "arm", [0.16, 0.14, 0.1], [0, -PIPE_ARM - 0.05, 0], PIPE_PALE),
    blk("f1", "hand", [0.025, 0.2, 0.03], [-0.06, -0.15, 0], PIPE_PALE), blk("f2", "hand", [0.025, 0.24, 0.03], [-0.02, -0.17, 0], PIPE_PALE), blk("f3", "hand", [0.025, 0.24, 0.03], [0.02, -0.17, 0], PIPE_PALE), blk("f4", "hand", [0.025, 0.2, 0.03], [0.06, -0.15, 0], PIPE_PALE),
  ],
  ai(a) {
    const {m, dt, dist, toP} = a, S = m.spook;
    if (!S || m.model.group.visible === false) return stand(a);
    if (S.struck) return vanish(a, "struck");
    const g = m.gz ?? NO_GAZE, seen = watched(g);
    a.face(toP);
    if (m.state === "idle") go(m, "knock", PIPE.knocks * PIPE.knockGap);
    if (m.state === "knock") {
      const n = Math.floor((PIPE.knocks * PIPE.knockGap - m.timer) / PIPE.knockGap);
      if (n > (S.knocked ?? -1)) { S.knocked = n; say(a, "spk_pipe_knock"); }
      if (m.timer <= 0) { go(m, "hang", PIPE.hang); warn(m, PIPE.hang); }
    } else if (m.state === "hang") {
      if (m.timer <= 0) {
        if (S.canHurt && dist < PIPE.reach) { bite(a, PIPE.damage, 1, "pipe", "spk_pipe_scrape"); return vanish(a, "touched"); }
        return vanish(a, "withdrew");
      }
      if (seen && g.zone === ZONE.stare && S.eyed > 0.5) return vanish(a, "looked");
    }
    S.eyed = seen && g.zone === ZONE.stare ? (S.eyed ?? 0) + dt : 0;
    return stand(a);
  },
  hurt: m => { if (m.spook) m.spook.struck = true; return 0; },
  anim(m, {set, P}) { if (P.arm) P.arm.scale.y = m.state === "hang" ? 1 : m.state === "knock" ? 0.15 : 0.3; set("arm", Math.sin(m.age * 3) * 0.03); },
};

export const SPOOK_ENEMIES = {spk_faceless: faceless, spk_greeter: greeter, spk_grin: grin, spk_hound: hound, spk_pipe: pipe};

/* ---------- inspect lines (right click with an empty hand) ---------- */

mob("spk_faceless", ["A person in a good suit, from the front. There is no front. It does not seem to mind.", "Its collar is pressed and its shoes are clean. Nothing else about it is."]);
mob("spk_greeter", ["A greeter. It is delighted to see you. It was delighted before you came, and it will be after.", "The smile is painted on very carefully and slightly too high."]);
mob("spk_grin", ["Two points of light and a row of teeth. When you hold the light close, it is not there."]);
mob("spk_hound", ["It breathes through its teeth. It watches the way you move, and nothing else."]);
mob("spk_pipe", ["A pale hand, very long, resting on the carpet. The pipe above it is warm."]);
