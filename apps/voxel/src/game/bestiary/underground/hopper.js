/**
 * The Cinder Hopper (deep/biomes/cinder_shoals.js): a fireproof salamander the colour of cooling cinder that lives on the dunes of the Cinder Shoals and gets about in hops, not steps.
 * It hops about its home in short random arcs. A player who comes within SIGHT blocks gets a crouch first (the tell, it faces them and its seams glow brighter), then one long leap
 * at where they stood. The leap bites once (fire damage, tag "burn": heat gear cuts it) and the hopper lands, rests and hops off. Side step the crouch and it flies past.
 */
import {blk, deco, tail, pair, eyes, legs4, limb, entry, go, warn, say, drive, steer, hurtPlayer, touching, power, heading, hopTo, glowLevel} from "../kit.js";
import {move} from "../schema.js";

/**
 * The hopper's numbers. Distances in blocks, times in seconds, speeds in blocks per second. `sight`: it notices a player from this far. `crouch`: the tell. `leap`/`leapUp`: the leap's
 * speed along the ground and up. `hop`/`hopUp`: a roaming hop. `rest`: [least, spread] seconds between roaming hops. `roam`: how far from home. `reach`/`reachUp`: the bite's reach
 * (across, vertical). `cooldown`: seconds after a leap before it notices again. `damage` half hearts (fire), `knock`.
 */
const HOPPER = {sight: 11, crouch: 0.7, leap: 8.5, leapUp: 7, hop: 2.6, hopUp: 5.5, rest: [0.8, 1.6], roam: 16, reach: 1.1, reachUp: 1.6, cooldown: 3, damage: 4, knock: 4};
/** Glow of the seams: resting, and the most the crouch adds. */
const SEAM_REST = 0.5, SEAM_TELL = 1;
const BODY = "#2b2423", BACK = "#3b302d", BELLY = "#5a4540", SEAM = "#ff7a22", EYE = "#ffd36a";

/**
 * Command. One AI step of the hopper. States: "rest" (sits still, then hops), "hop" (in the air), "crouch" (the tell), "leap" (in the air at the player, bites once).
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function hopperAi(a) {
  const {m, dt, ctx} = a, b = m.body, S = m.bst, p = ctx.player;
  S.cool = Math.max(0, (S.cool ?? 0) - dt);
  const flying = m.state === "hop" || m.state === "leap";
  if (flying) {
    if (m.state === "leap" && !S.hit && touching(a, HOPPER.reach, HOPPER.reachUp)) { S.hit = true; hurtPlayer(a, HOPPER.damage * power(m), HOPPER.knock, "burn"); }
    S.air = S.air || !b.onGround;
    if (S.air && b.onGround) { if (m.state === "leap") S.cool = HOPPER.cooldown; go(m, "rest", HOPPER.rest[0] + Math.random() * HOPPER.rest[1]); S.air = false; say(a, "ug_hopper_land"); }
    return drive(a, {jump: 0});
  }
  if (m.state === "crouch") {
    a.face(a.toP); steer(a, 0, 0, {face: false});
    if (m.timer <= 0) {
      if (p.dead) go(m, "rest", 1);
      else { go(m, "leap", 3); S.hit = false; S.air = false; hopTo(m, a.toP, HOPPER.leap, HOPPER.leapUp); say(a, "ug_hopper_chirp"); }
    }
    return drive(a, {jump: 0});
  }
  steer(a, m.dir ?? 0, 0, {face: false}); // resting: grip the ground
  if (b.onGround && m.timer <= 0) {
    if (a.dist < HOPPER.sight && S.cool <= 0 && !p.dead) { go(m, "crouch", HOPPER.crouch); warn(m, HOPPER.crouch); }
    else {
      const far = Math.hypot(b.x - m.home[0], b.z - m.home[1]) > HOPPER.roam;
      go(m, "hop", 3); S.air = false; S.hit = false;
      hopTo(m, far ? heading(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2, HOPPER.hop, HOPPER.hopUp);
    }
  }
  return drive(a, {jump: 0});
}

const cinder_hopper = entry("cinder_hopper", {
  def: {name: "Cinder Hopper", note: "A black salamander. It crouches, then leaps: step aside.", size: [0.7, 0.5], health: 12, speed: 2, hostile: true, danger: 2, cap: 6,
    fireproof: true, lit: true, blood: [1, 0.5, 0.15], weight: 0.15, drops: [["glow_dust", 1, 2, 0.7]], snd: {idle: "ug_hopper_chirp", hurt: "bst_hurt_small", die: "bst_die_small"},
    buddy: {element: "fire", rarity: 2, catch: 0.5, size: "small", moves: [move("cinder_leap", "Cinder Leap", "fire", 4, "melee"), move("ash_flick", "Ash Flick", "stone", 2, "melee")]}},
  model: () => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.14, 0.3, 0.14], [sx * 0.24, 0.3, sz * 0.26], BELLY)),
    blk("body", "root", [0.5, 0.26, 0.8], [0, 0.38, 0], BODY),
    deco("back", "body", [0.34, 0.08, 0.6], [0, 0.15, 0], BACK),
    blk("seams", "body", [0.52, 0.04, 0.3], [0, 0.04, 0], SEAM, {glow: true, deco: true}),
    blk("head", "body", [0.36, 0.24, 0.34], [0, 0.04, -0.54], BODY),
    deco("snout", "head", [0.26, 0.12, 0.18], [0, -0.04, -0.24], BACK), ...eyes("head", 0.13, 0.1, -0.15, 0.07, EYE),
    tail("tail", "body", [0.18, 0.16, 0.7], [0, 0, 0.4], BACK), deco("tailseam", "tail", [0.2, 0.04, 0.4], [0, 0.06, 0.18], SEAM, {glow: true}),
    ...pair("spike", "body", [0.06, 0.1, 0.12], [0.18, 0.16, 0.1], SEAM, {glow: true}),
  ],
  ai: hopperAi,
  anim(m, {set}) {
    const crouch = m.state === "crouch", air = m.state === "hop" || m.state === "leap";
    set("body", crouch ? 0.25 : air ? -0.3 : 0);
    ["legFL", "legFR"].forEach(n => set(n, air ? -0.8 : crouch ? 0.5 : 0));
    ["legBL", "legBR"].forEach(n => set(n, air ? 0.9 : crouch ? -0.5 : 0));
    set("tail", 0, Math.sin(m.age * 3 + m.id) * 0.2);
    glowLevel(m, SEAM_REST + (m.tell > 0 ? SEAM_TELL * (1 - m.tell / m.tellMax) : 0)); // the seams brighten through the crouch
  },
});

export const HOPPER_KINDS = {cinder_hopper};
