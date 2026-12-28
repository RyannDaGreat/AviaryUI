/**
 * The Cinder Bat (Ember Spires, deep/biomes/ember_spires.js): a bat of black leather with a glowing ember belly that roosts on the platforms of the Spire City and circles over the lava round it.
 * Same rules as the crag's ashwing, bent to a cavern: it keeps its own height (the height it was born at, plus a little), not a height over the ground. It circles round its home, and when you
 * are in front of it and within `spot` it screeches for `tell` seconds with its feet dropped (the warning), then dives along a straight line to where you stood. It cannot turn, so step aside.
 * One hit a dive, then it climbs back and rests. It never dives from behind you (owner: no fast fliers you cannot see).
 */
import {limb, deco, blk, entry, go, steer, drive, say, hover, warn, touching, hurtPlayer, power, heading, pair, tail, offView} from "../kit.js";

/** Its numbers: height over its roost (blocks) it circles at and how much it bobs, the ring it circles on (blocks) and its speed, the distance it spots you from, the tell (s), the dive speed (blocks a second), its time, the damage and knock, the rest (s), the view cone (radians). */
export const BAT = {height: 7, bob: 1.5, ring: 14, circle: 3.5, spot: 26, tell: 1, dive: 12, time: 2.2, damage: 4, knock: 5, rest: 4, view: 0.8};
const LEATHER = "#2a2024", LEATHER_LIGHT = "#4a3238", EMBER = "#ff7a2a";
const FLY = {gravity: 0, jump: 0};

const cinder_bat = entry("cinder_bat", {
  def: {name: "Cinder Bat", note: "Circles over lava. It screeches, then dives in a line: step aside.", size: [0.8, 0.5], health: 16, speed: 3.5, cap: 6, danger: 3, hostile: true,
    fly: true, leash: 40, fireproof: true, blood: [0.6, 0.25, 0.1], drops: [["coal", 1, 2, 0.8], ["slag_chunk", 1, 1, 0.4]], snd: {idle: "ug_cinderbat_flutter", hurt: "bst_hurt_small", die: "bst_die_big"}},
  model: () => [
    blk("body", "root", [0.3, 0.26, 0.5], [0, 0.3, 0], LEATHER), deco("belly", "body", [0.22, 0.06, 0.36], [0, -0.14, 0], EMBER, {glow: true}),
    blk("head", "body", [0.22, 0.2, 0.22], [0, 0.04, -0.34], LEATHER), ...pair("ear", "head", [0.05, 0.12, 0.04], [0.07, 0.14, 0.02], LEATHER_LIGHT), ...pair("eye", "head", [0.04, 0.04, 0.03], [0.06, 0.02, -0.12], EMBER, {glow: true}),
    limb("wingL", "body", [0.04, 1.0, 0.5], [-0.16, 0.08, -0.04], LEATHER_LIGHT, {rot: [0, 0, -1.57]}), limb("wingR", "body", [0.04, 1.0, 0.5], [0.16, 0.08, -0.04], LEATHER_LIGHT, {rot: [0, 0, 1.57]}),
    limb("legs", "body", [0.16, 0.2, 0.06], [0, -0.12, 0.12], LEATHER, {rot: [1.4, 0, 0]}), tail("tail", "body", [0.05, 0.05, 0.4], [0, 0, 0.3], LEATHER),
  ],
  ai(a) {
    const {m, ctx, toP} = a, b = m.body, p = ctx.player;
    m.bst.base ??= b.y; // the height of its roost: it keeps it, a cavern has no ground to measure from
    const high = h => hover(a, m.bst.base + h, {gain: 1.2, max: 4});
    if (m.state === "screech") {
      steer(a, toP, 0.5, {fly: true}); a.face(toP); hover(a, b.y, {gain: 2, max: 1});
      if (m.timer <= 0) { go(m, "dive", BAT.time); m.bst.target = [p.x, p.y + 0.8, p.z]; m.bst.landed = false; say(a, "ug_cinderbat_flutter"); }
      return drive(a, FLY);
    }
    if (m.state === "dive") {
      const [tx, ty, tz] = m.bst.target, d = Math.hypot(tx - b.x, ty - b.y, tz - b.z) || 1;
      b.vx = (tx - b.x) / d * BAT.dive; b.vy = (ty - b.y) / d * BAT.dive; b.vz = (tz - b.z) / d * BAT.dive;
      m.dir = heading(tx - b.x, tz - b.z); a.face(m.dir);
      if (!m.bst.landed && touching(a, 1.2, 1.5)) { m.bst.landed = true; hurtPlayer(a, BAT.damage * power(m), BAT.knock, "cinder_bat"); }
      if (m.timer <= 0 || d < 0.8 || b.hitWall || b.onGround) go(m, "climb", BAT.rest);
      return drive(a, FLY);
    }
    if (m.state === "climb") { steer(a, m.dir, 3, {fly: true}); high(BAT.height); if (m.timer <= 0) go(m, "walk", 1); return drive(a, FLY); }
    m.bst.orbit = (m.bst.orbit ?? Math.random() * 6.28) + a.dt * BAT.circle / BAT.ring;
    const cx = m.home[0] + Math.cos(m.bst.orbit) * BAT.ring, cz = m.home[1] + Math.sin(m.bst.orbit) * BAT.ring;
    steer(a, heading(cx - b.x, cz - b.z), BAT.circle, {fly: true});
    high(BAT.height + Math.sin(m.age * 0.8 + m.id) * BAT.bob);
    if (!p.dead && Math.hypot(p.x - b.x, p.z - b.z) < BAT.spot && b.y > p.y + 1.5 && offView(p, b) < BAT.view) { go(m, "screech", BAT.tell); warn(m, BAT.tell); say(a, "ug_cinderbat_screech"); }
    a.idleSound(14);
    return drive(a, FLY);
  },
  anim(m, {set}) {
    const dive = m.state === "dive", flap = dive ? 0 : Math.sin(m.age * 9 + m.id) * 0.7;
    set("wingL", 0, 0, dive ? -0.4 : -1.57 - flap); set("wingR", 0, 0, dive ? 0.4 : 1.57 + flap);
    set("legs", m.state === "screech" || dive ? 0 : 1.4);
    set("tail", Math.sin(m.age * 3) * 0.15, Math.sin(m.age * 2) * 0.2);
  },
});

export const CINDERBAT_KINDS = {cinder_bat};
