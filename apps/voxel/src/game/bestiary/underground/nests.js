/**
 * The monsters of the nests (owner msg 293: "far more monsters, especially in the dark and in caves ... in local areas, not spread evenly"). Three kinds that live in
 * the nooks (deep/biomes/nooks.js) and in nests of the plain caves (enemies/caves.js `nestAt`):
 *
 *  - cave crawler: a flat, many-legged hunter in packs of two to four. It waits, shows its legs rising (the tell), and pounces once.
 *  - dusk stalker: a thin pale walker that fears light. It follows you through the dark, backs off the moment you or a lamp light the ground, and strikes after a tell.
 *  - bruntusk: a tusked brute that lives in a camp (a group round a home). It walks at you, raises its club for a moment, and swings. Slow, tough, hits hard.
 *
 * The AI is cheap: one distance, one light read every LIGHT_EVERY seconds, no pathfinding (steer and the kit's step-up).
 */
import {blk, deco, pair, limb, entry, guardian, go, warn, steer, drive, wander, heading, touching, hurtPlayer, say, mates, power} from "../kit.js";

/* ---------- numbers ---------- */

/** Cave crawler (bestiary/kit.js guardian, a pounce, after it has run up to range): `hunt` and `sight` are how fast and from how far it runs at you; the rest is the guardian's
 * numbers: wind-up range, strike range, tell (s), pounce, damage, knock, rest (s), roam round home, stroll speed. */
export const CRAWLER = {hunt: 3.4, sight: 12, warn: 3.6, strike: 3.8, warnTime: 0.7, pounce: {up: 5, speed: 7}, charge: {speed: 0, time: 0}, damage: 2, knock: 3, rest: 1.6, roam: 5, stroll: 1.6, warnSound: "foe_hiss", hitSound: "foe_lunge", tag: "cave_crawler"};
/** Dusk stalker: how far it sees (blocks), the light (0-15) at which it will not come near, how often it reads light (s), speeds, tell (s), reach, damage, knock, rest (s), how far it backs off. */
export const STALKER = {sight: 20, fear: 7, lightEvery: 0.5, stalk: 3.4, shy: 4.6, tell: 0.6, reach: 1.3, damage: 4, knock: 4, rest: 1.8, keep: 12, roam: 8, stroll: 1.2};
/** Bruntusk: sight (blocks), walk speed, tell (s), reach, damage, knock, rest (s), how far from its camp it chases before it turns back, roam round camp. */
export const BRUNT = {sight: 14, speed: 2.5, tell: 0.8, reach: 1.7, damage: 6, knock: 7, rest: 1.4, leash: 22, roam: 4, stroll: 1.1};

const CRAWLER_HEX = "#5a4a3a", CRAWLER_LEG = "#3c3026", CRAWLER_EYE = "#e8c060";
const STALKER_HEX = "#c8c4b8", STALKER_DARK = "#2a2826", STALKER_EYE = "#ffe9a0";
const BRUNT_HIDE = "#6a7a52", BRUNT_BELLY = "#80905f", BRUNT_TUSK = "#ece4cc", BRUNT_CLOTH = "#5a3a2a", BRUNT_CLUB = "#4a3420", BRUNT_EYE = "#ffb040";

/** Pure function. The light (0-15) at a point: the brighter of block light and sky light. @param {{getLight: Function}} world @example lightAtPoint({getLight: () => ({block: 3, sky: 0})}, 0, 0, 0) // 3 */
export const lightAtPoint = (world, x, y, z) => { const l = world.getLight(Math.floor(x), Math.floor(y), Math.floor(z)); return Math.max(l.block, l.sky); };

/** Pure function. Whether a body of light and distance makes a stalker keep away: the light at it or at the player is over its fear. @example stalkerShy({self: 2, player: 9}) // true @example stalkerShy({self: 2, player: 3}) // false */
export const stalkerShy = ({self, player}) => Math.max(self, player) >= STALKER.fear;

/* ---------- cave crawler ---------- */

const cave_crawler = entry("cave_crawler", {
  def: {name: "Cave Crawler", note: "A flat hunter in packs. Its legs lift before it pounces.", size: [0.8, 0.45], health: 9, speed: CRAWLER.stroll, hostile: true, danger: 1, cap: 9,
    herd: [2, 4], weight: 0.3, blood: [0.35, 0.3, 0.2], drops: [["bone", 1, 1, 0.4], ["string", 1, 2, 0.5]], snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_squelch"}},
  model: () => [
    blk("body", "root", [0.55, 0.22, 0.75], [0, 0.26, 0], CRAWLER_HEX),
    deco("shell", "body", [0.45, 0.1, 0.6], [0, 0.14, 0.04], CRAWLER_LEG),
    blk("head", "body", [0.34, 0.2, 0.26], [0, 0, -0.46], CRAWLER_HEX),
    ...pair("eye", "head", [0.07, 0.07, 0.05], [0.09, 0.04, -0.14], CRAWLER_EYE, {glow: true}),
    ...pair("fang", "head", [0.05, 0.12, 0.05], [0.07, -0.12, -0.1], "#f0e8d0"),
    ...["F", "M", "B"].flatMap((n, i) => [-1, 1].map(s => limb(`leg${n}${s < 0 ? "L" : "R"}`, "root", [0.07, 0.3, 0.07], [s * 0.34, 0.22, (i - 1) * 0.26], CRAWLER_LEG))),
  ],
  /** Command. Runs at you from CRAWLER.sight until it is in wind-up range, then the guardian's tell and pounce. */
  ai(a) {
    const {m, dist, toP} = a;
    if ((m.state === "idle" || m.state === "walk") && dist < CRAWLER.sight && dist > CRAWLER.warn && !a.ctx.player.dead) { m.state = "walk"; steer(a, toP, CRAWLER.hunt); return drive(a, {}); }
    return guardian(a, CRAWLER);
  },
  /** Command. The legs swing in a scuttle, and rise high while it winds up the pounce. */
  anim(m, {set}) {
    const wind = m.state === "alert" ? -1.1 : 0, s = Math.sin(m.phase * 2.2) * Math.min(1, m.speedNow * 0.5);
    ["F", "M", "B"].forEach((n, i) => { const k = (i % 2 ? 1 : -1) * s * 0.8; set(`leg${n}L`, wind || k, 0, -0.5); set(`leg${n}R`, wind || -k, 0, 0.5); });
  },
});

/* ---------- dusk stalker ---------- */

/**
 * Command. One step of the stalker. States: "idle" and "walk" (wander), "stalk" (follow you through the dark), "shy" (back off from light), "tell", "strike", "rest".
 * It reads light twice a second, never every frame.
 */
function stalkerAi(a) {
  const {m, dt, toP} = a, b = m.body, T = STALKER, p = a.ctx.player, world = a.mobs.world;
  m.bst.lightT = (m.bst.lightT ?? 0) - dt;
  if (m.bst.lightT <= 0) { m.bst.lightT = T.lightEvery; m.bst.light = {self: lightAtPoint(world, b.x, b.y + 0.5, b.z), player: lightAtPoint(world, p.x, p.y + 1, p.z)}; }
  const shy = m.bst.light ? stalkerShy(m.bst.light) : false, seen = a.dist < T.sight && !p.dead;
  if (m.state === "tell") { a.face(toP); steer(a, toP, 0, {face: false}); if (m.timer <= 0) { go(m, "strike", 0.35); say(a, "foe_lunge"); m.bst.hit = false; } }
  else if (m.state === "strike") {
    steer(a, toP, T.stalk * 2.2);
    if (!m.bst.hit && touching(a, b.w / 2 + T.reach, 2)) { m.bst.hit = true; hurtPlayer(a, T.damage * power(m), T.knock, "dusk_stalker"); }
    if (m.timer <= 0) go(m, "rest", T.rest);
  } else if (m.state === "rest") { steer(a, toP + Math.PI, T.shy * 0.5); if (m.timer <= 0) go(m, "idle", 0.5); }
  else if (seen && shy) { // light: back off to its keep distance, face you, never strike
    m.state = "shy";
    steer(a, a.dist < T.keep ? toP + Math.PI : toP, a.dist < T.keep ? T.shy : 0);
  } else if (seen) {
    m.state = "stalk";
    steer(a, toP, T.stalk);
    if (touching(a, T.reach + 0.6, 2) && m.cooldown <= 0) { m.cooldown = T.rest; go(m, "tell", T.tell); warn(m, T.tell); say(a, "foe_hiss"); }
  } else { if (m.state === "shy" || m.state === "stalk") go(m, "idle", 1); wander(a, T.roam, T.stroll); }
  return drive(a, {});
}

const dusk_stalker = entry("dusk_stalker", {
  def: {name: "Dusk Stalker", note: "A pale walker that follows you in the dark and fears light.", size: [0.6, 1.9], health: 16, speed: STALKER.stroll, hostile: true, danger: 2, cap: 5,
    weight: 0.4, blood: [0.6, 0.6, 0.55], drops: [["bone", 1, 2, 0.6], ["hide", 1, 1, 0.3]], snd: {idle: "foe_hiss", hurt: "foe_hurt", die: "foe_roar"}},
  model: () => [
    blk("torso", "root", [0.34, 0.7, 0.2], [0, 1.15, 0], STALKER_HEX),
    deco("ribs", "torso", [0.38, 0.4, 0.22], [0, 0.05, 0], STALKER_DARK),
    blk("head", "torso", [0.26, 0.3, 0.26], [0, 0.55, -0.02], STALKER_HEX),
    ...pair("eye", "head", [0.07, 0.04, 0.04], [0.07, 0.03, -0.14], STALKER_EYE, {glow: true}),
    limb("armL", "torso", [0.1, 0.95, 0.1], [-0.24, 0.3, 0], STALKER_HEX), limb("armR", "torso", [0.1, 0.95, 0.1], [0.24, 0.3, 0], STALKER_HEX),
    limb("legL", "root", [0.12, 0.8, 0.12], [-0.1, 0.8, 0], STALKER_DARK), limb("legR", "root", [0.12, 0.8, 0.12], [0.1, 0.8, 0], STALKER_DARK),
  ],
  ai: stalkerAi,
  /** Command. Walks with long strides; the arms hang low while stalking and rise in the tell. */
  anim(m, {set}) {
    const s = Math.sin(m.phase * 1.3) * Math.min(0.9, m.speedNow * 0.3), up = m.state === "tell" ? -2.3 : m.state === "strike" ? -1.2 : 0.15;
    set("legL", s); set("legR", -s); set("armL", up === 0.15 ? -s * 0.5 : up); set("armR", up === 0.15 ? s * 0.5 : up);
    set("head", m.state === "shy" ? 0.35 : 0);
  },
});

/* ---------- bruntusk ---------- */

/** Command. One step of the brute: wanders round its camp; when it sees you it walks at you, raises the club (the tell), swings once, rests. Past its leash it turns back. */
function bruntAi(a) {
  const {m, toP} = a, b = m.body, T = BRUNT, p = a.ctx.player;
  const home = m.home ? Math.hypot(b.x - m.home[0], b.z - m.home[1]) : 0, seen = a.dist < T.sight && !p.dead && home < T.leash;
  if (m.state === "tell") { a.face(toP); steer(a, toP, 0, {face: false}); if (m.timer <= 0) { go(m, "swing", 0.3); m.bst.hit = false; say(a, "foe_roar"); } }
  else if (m.state === "swing") {
    steer(a, toP, 0, {face: false});
    if (!m.bst.hit && touching(a, b.w / 2 + T.reach, 2)) { m.bst.hit = true; hurtPlayer(a, T.damage * power(m), T.knock, "bruntusk"); }
    if (m.timer <= 0) go(m, "rest", T.rest);
  } else if (m.state === "rest") { steer(a, toP, 0); if (m.timer <= 0) go(m, "idle", 0.4); }
  else if (seen || m.provoked > 0) {
    m.state = "chase";
    steer(a, toP, T.speed);
    for (const o of mates(a)) if (!(o.provoked > 0)) o.provoked = 4; // the camp comes together
    if (touching(a, T.reach, 2) && m.cooldown <= 0) { m.cooldown = T.rest; go(m, "tell", T.tell); warn(m, T.tell); say(a, "foe_hiss"); }
  } else {
    if (m.state === "chase") go(m, "idle", 1);
    if (home > T.roam && m.home) { go(m, "walk", 1); m.dir = heading(m.home[0] - b.x, m.home[1] - b.z); steer(a, m.dir, T.stroll); }
    else wander(a, T.roam, T.stroll);
  }
  return drive(a, {});
}

const bruntusk = entry("bruntusk", {
  def: {name: "Bruntusk", note: "A tusked brute with a camp. Slow, tough, hits hard.", size: [0.95, 1.95], health: 38, speed: BRUNT.stroll, hostile: true, danger: 3, cap: 8,
    herd: [2, 4], weight: 1, leash: BRUNT.leash, blood: [0.4, 0.5, 0.25], drops: [["bone", 1, 2, 0.8], ["hide", 1, 2, 0.6], ["iron_lump", 1, 1, 0.12]], snd: {idle: "foe_hiss", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("belly", "root", [0.8, 0.55, 0.5], [0, 1.0, 0], BRUNT_BELLY),
    blk("chest", "belly", [1.0, 0.6, 0.58], [0, 0.55, 0], BRUNT_HIDE),
    deco("cloth", "belly", [0.84, 0.3, 0.54], [0, -0.28, 0], BRUNT_CLOTH),
    blk("head", "chest", [0.42, 0.4, 0.4], [0, 0.5, -0.08], BRUNT_HIDE),
    ...pair("eye", "head", [0.08, 0.05, 0.04], [0.1, 0.05, -0.21], BRUNT_EYE, {glow: true}),
    ...pair("tusk", "head", [0.06, 0.2, 0.06], [0.12, -0.17, -0.18], BRUNT_TUSK),
    limb("armL", "chest", [0.26, 0.85, 0.26], [-0.62, 0.22, 0], BRUNT_HIDE), limb("armR", "chest", [0.26, 0.85, 0.26], [0.62, 0.22, 0], BRUNT_HIDE),
    deco("club", "armR", [0.2, 0.8, 0.2], [0, -0.75, -0.1], BRUNT_CLUB),
    limb("legL", "root", [0.3, 0.75, 0.3], [-0.24, 0.75, 0], BRUNT_CLOTH), limb("legR", "root", [0.3, 0.75, 0.3], [0.24, 0.75, 0], BRUNT_CLOTH),
  ],
  ai: bruntAi,
  /** Command. A slow rolling walk; the right arm (and its club) goes up in the tell and down in the swing. */
  anim(m, {set}) {
    const s = Math.sin(m.phase * 1.1) * Math.min(0.7, m.speedNow * 0.3), arm = m.state === "tell" ? -2.5 : m.state === "swing" ? 0.9 : s * 0.6;
    set("legL", s); set("legR", -s); set("armL", -s * 0.6); set("armR", arm);
  },
});

export const NEST_KINDS = {cave_crawler, dusk_stalker, bruntusk};
