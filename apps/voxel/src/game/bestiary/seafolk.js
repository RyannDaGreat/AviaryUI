/**
 * Sea folk of the bestiary: seven kinds that each live in some seas only (`seas` in the definition: look keys of waters/seas.js; bestiary/spawner.js `inSea`).
 * Each has one habit you can notice. On the surface: flying fish (lagoon, open) leap out of the water in a school, glide and splash down; the seal (grey, milk) ducks
 * under, pops its head up and follows you at a distance; the sea otter (kelp) floats on its back and dives now and then; narwhals (milk, grey) swim in slow pods and
 * raise their tusks together. In the depth: the stingray (lagoon) lies flat on the sand and darts off when you come close; the anglerfish (deep) brightens its lure,
 * then snaps once; the whiskerfish (tea) feeds on the bottom and hides in a silt cloud when you come near.
 */
import {clamp, lerp} from "../noise.js";
import {limb, deco, blk, stalk, part, entry, swimmer, go, steer, drive, say, hover, warn, touching, hurtPlayer, power, wet, puff, pair, glowLevel, mates} from "./kit.js";
import {move} from "./schema.js";
import {BIOME} from "../biomes.js";
import {playerWet} from "./sea.js";

const SND_BIG = {hurt: "bst_hurt_big", die: "bst_die_big"}, SND_SMALL = {hurt: "bst_hurt_small", die: "bst_die_small"};
/** What a stranded swimmer does (kit `swimmer` falls and flops toward water when the cell is not water). */
const STRANDED = {speed: 0, roam: 0, depth: [0, 0], turn: 1};
/** A depth range deeper than any water the kit scans (WATER_SCAN): a swimmer that asks for it goes to the floor. */
const TO_FLOOR = [99, 99];
/** Blocks scanned up or down through water: the bound kit.js `swimmer` uses. */
const WATER_SCAN = 40;
/** Seconds a creature keeps the water surface height it measured. */
const SURFACE_KEEP = 0.5;
/** Spray of a splash (rgb 0..1) and the cloud sand and silt make. */
const SPRAY = [0.92, 0.96, 1], SAND = [0.82, 0.74, 0.55], SILT = [0.42, 0.33, 0.24];

/* ---------- helpers ---------- */

/**
 * Pure function. A linear ramp: 0 at the start, 1 once `over` seconds have passed.
 * @example ramp(0.25, 0.5) // 0.5
 * @example ramp(2, 0.5) // 1
 */
export const ramp = (t, over) => clamp(t / over, 0, 1);

/**
 * Pure function. How far (blocks) a leap carries: it flies up and down for 2 * up / gravity seconds at a steady forward speed.
 * @example glideRange(4, 8, 6) // 6
 * @example glideRange(5, 8, 5.6) // 7
 */
export const glideRange = (up, gravity, forward) => forward * 2 * up / gravity;

/**
 * Pure function. The signed speed of a creature that keeps its distance: toward you when farther than `keep` + 1, still in the middle, backing away under `shy`.
 * @example followSpeed(12, {keep: 7, shy: 3.5, speed: 2, retreat: 0.5}) // 2
 * @example followSpeed(7, {keep: 7, shy: 3.5, speed: 2, retreat: 0.5}) // 0
 * @example followSpeed(2, {keep: 7, shy: 3.5, speed: 2, retreat: 0.5}) // -0.5
 */
export const followSpeed = (dist, o) => dist > o.keep + 1 ? o.speed : dist < o.shy ? -o.retreat : 0;

/**
 * Pure function. The brightness of a lure `age` seconds into its tell: dim at first, full once the tell is over.
 * @example lureGlow(0, 1, 0.5, 2) // 0.5
 * @example lureGlow(0.5, 1, 0.5, 2) // 1.25
 * @example lureGlow(3, 1, 0.5, 2) // 2
 */
export const lureGlow = (age, tell, dim, bright) => lerp(dim, bright, ramp(age, tell));

/**
 * Pure function. How far a raise is lifted (0 down, 1 fully up): it eases in and out over `ease` seconds of a raise that lasts `total` seconds and has `left` to run.
 * @example raiseTilt(3.2, 3.2, 0.6) // 0
 * @example raiseTilt(2.6, 3.2, 0.6) // 1
 * @example raiseTilt(0.3, 3.2, 0.6) // 0.5
 */
export const raiseTilt = (left, total, ease) => Math.min(ramp(total - left, ease), ramp(left, ease));

/** Command. Sets a body's horizontal velocity to `speed` along a heading at once (a dart or a lunge starts fast; steering alone speeds up slowly). */
function burst(b, dir, speed) { b.vx = -Math.sin(dir) * speed; b.vz = -Math.cos(dir) * speed; }

/** Query. The y of the water surface over a point (the top of the highest water cell above it). */
function surfaceY(world, x, y, z) {
  let top = Math.floor(y), n = 0;
  while (n < WATER_SCAN && wet(world, x, top + 1, z)) { top++; n++; }
  return top + 1;
}
/** Query. The y of the floor under a point in water (the top of the block under the lowest water cell). */
function floorY(world, x, y, z) {
  let low = Math.floor(y), n = 0;
  while (n < WATER_SCAN && wet(world, x, low - 1, z)) { low--; n++; }
  return low;
}
/** Query (cached for SURFACE_KEEP seconds per creature). The water surface height over the creature. */
function surfaceNow(a) {
  const {m, mobs} = a, b = m.body;
  if (!(m.bst.surfAt > mobs.time - SURFACE_KEEP)) { m.bst.surfAt = mobs.time; m.bst.surf = surfaceY(mobs.world, b.x, b.y + b.h / 2, b.z); }
  return m.bst.surf;
}
/** Query. The floor height under the creature. */
const floorNow = a => { const b = a.m.body; return floorY(a.mobs.world, b.x, b.y + b.h / 2, b.z); };
/** Query. Whether the cell `reach` blocks ahead of the creature along a heading is water (the way is open for a swimmer). */
const waterAhead = (a, dir, reach) => { const b = a.m.body; return wet(a.mobs.world, b.x - Math.sin(dir) * reach, b.y + b.h / 2, b.z - Math.cos(dir) * reach); };
/** Near-pure function (reads the random generator). A random number in [lo, lo + extra]. @example between([2, 0]) // 2 */
export const between = ([lo, extra]) => lo + Math.random() * extra;

/* ---------- stingray (lagoon) ---------- */
const RAY_TOP = "#8a7a56", RAY_SPOT = "#3f9ab8", RAY_BELLY = "#ece4d0", RAY_TAIL = "#5a4e38";
/**
 * Stingray: it darts off when you come within `notice` blocks (`dart` blocks per second for `darting` s, kicking up sand; `look` is how far ahead it checks for water), cannot be
 * startled again for `cool` s, then glides (`glide` blocks per second for [least, extra] s) and lies flat [least, extra] s at a time, `gap` blocks over the sand.
 */
const RAY = {notice: 4.5, dart: 5.5, darting: 1.1, look: 3, cool: 2.5, glide: 0.5, glideFor: [2, 2], rest: [6, 8], roam: 8, turn: 5, gap: 0.03};
const stingray = entry("stingray", {
  def: {name: "Stingray", note: "Lies flat on lagoon sand. Darts away if you come close.", habitat: [[BIOME.BAY, "shallow", 3]], seas: ["lagoon"], herd: [1, 2], size: [1.0, 0.25], health: 14, speed: 2, cap: 6, water: true, swim: true, blood: [0.6, 0.3, 0.3],
    drops: [["chop", 1, 2, 0.8], ["bone", 1, 1, 0.3]], snd: {idle: "bst_manta_splash", ...SND_SMALL}, skin: {coat: "skin"},
    buddy: {element: "water", rarity: 2, catch: 0.45, size: "small", moves: [move("barb_flick", "Barb Flick", "poison", 3, "melee"), move("sand_kick", "Sand Kick", "stone", 1, "area")]}},
  model: () => [
    blk("body", "root", [0.5, 0.14, 0.7], [0, 0.1, 0], RAY_TOP),
    deco("belly", "body", [0.44, 0.04, 0.62], [0, -0.07, 0.02], RAY_BELLY), deco("snout", "body", [0.3, 0.1, 0.2], [0, 0, -0.42], RAY_TOP), deco("hump", "body", [0.28, 0.07, 0.3], [0, 0.09, -0.08], RAY_TOP),
    ...pair("eyeR", "body", [0.07, 0.06, 0.07], [0.1, 0.12, -0.3], "#10141a"), ...pair("vent", "body", [0.05, 0.02, 0.07], [0.07, 0.11, -0.16], RAY_TAIL),
    ...[[-0.13, 0.15], [0.12, 0.22], [-0.05, 0.27], [0.16, 0.08]].map(([x, z], i) => deco(`spot${i}`, "body", [0.09, 0.015, 0.09], [x, 0.075, z], RAY_SPOT)),
    part("wingL", "body", [0.46, 0.06, 0.64], [-0.25, 0, 0.02], [-0.23, 0, 0], RAY_TOP), part("wingR", "body", [0.46, 0.06, 0.64], [0.25, 0, 0.02], [0.23, 0, 0], RAY_TOP),
    deco("wingBellyL", "wingL", [0.4, 0.03, 0.58], [-0.23, -0.04, 0], RAY_BELLY), deco("wingBellyR", "wingR", [0.4, 0.03, 0.58], [0.23, -0.04, 0], RAY_BELLY),
    part("tail", "body", [0.06, 0.05, 0.95], [0, 0, 0.34], [0, 0, 0.47], RAY_TAIL), deco("barb", "tail", [0.04, 0.03, 0.2], [0, 0.035, 0.2], "#2c2418"),
  ],
  ai(a) {
    const {m, dt} = a, b = m.body;
    if (!a.water) return swimmer(a, STRANDED);
    m.bst.coolT = Math.max(0, (m.bst.coolT ?? 0) - dt);
    m.bst.glideT ??= between(RAY.glideFor);
    if (m.state === "dart") {
      steer(a, m.dir, RAY.dart, {fly: true}); hover(a, floorNow(a) + RAY.gap, {gain: 4, max: 3});
      if (m.timer <= 0) { go(m, "walk", 0); m.bst.coolT = RAY.cool; m.bst.glideT = between(RAY.glideFor); }
      return drive(a, {gravity: 0, jump: 0, drag: 0.3});
    }
    if (a.dist < RAY.notice && !a.ctx.player.dead && m.bst.coolT <= 0) { // it bolts away from you, to whichever side has water
      const away = a.toP + Math.PI;
      m.dir = [away, away + 0.8, away - 0.8].find(d => waterAhead(a, d, RAY.look)) ?? away;
      burst(b, m.dir, RAY.dart); go(m, "dart", RAY.darting); say(a, "bst_manta_splash", 0.5); puff(a, SAND, 12, 1.3, 0.14, 0.8, -0.2, 0.2);
      return drive(a, {gravity: 0, jump: 0});
    }
    if (m.state === "rest") {
      steer(a, m.dir, 0, {fly: true, face: false}); hover(a, floorNow(a) + RAY.gap, {gain: 3, max: 2});
      if (m.timer <= 0) { go(m, "walk", 0); m.bst.glideT = between(RAY.glideFor); }
      return drive(a, {gravity: 0, jump: 0, drag: 3});
    }
    m.bst.glideT -= dt;
    if (m.bst.glideT <= 0) { go(m, "rest", between(RAY.rest)); return drive(a, {gravity: 0, jump: 0, drag: 3}); }
    return swimmer(a, {speed: RAY.glide, roam: RAY.roam, depth: TO_FLOOR, turn: RAY.turn, floorGap: RAY.gap});
  },
  anim(m, {set}) {
    const dart = m.state === "dart", rest = m.state === "rest";
    const flap = Math.sin(m.age * (dart ? 14 : rest ? 1.6 : 4) + m.id) * (dart ? 0.5 : rest ? 0.08 : 0.28);
    set("wingL", 0, 0, -flap); set("wingR", 0, 0, flap);
    set("tail", 0, Math.sin(m.age * 2.2 + m.id) * 0.25);
  },
});

/* ---------- flying fish (lagoon, open) ---------- */
const FF_BACK = "#2f6a96", FF_BELLY = "#dde6ea", FF_FIN = "#9cc4d8";
/**
 * Flying fish: at the surface a fish may leap (`chance` per second; a school mate that has just left makes it follow within `window` s; you within `scare` blocks make it bolt away).
 * A leap goes `up` blocks per second up and `forward` along, under `gravity` (so it carries `glideRange` blocks); it needs water at the landing spot and rests [least, extra] s
 * after it. `near` is how far under the surface its back may be to count as at the surface.
 */
const FLY = {chance: 0.12, window: 0.7, scare: 6, up: 5, forward: 5.6, gravity: 8, air: 3, rest: [4, 4], near: 0.5, roam: 16, speed: 2.2, turn: 3, depth: [0.1, 0.4]};
const FLY_RANGE = glideRange(FLY.up, FLY.gravity, FLY.forward);
const flyingfish = entry("flyingfish", {
  def: {name: "Flying Fish", note: "Schools at the surface, then leaps and glides on its fins.", habitat: [[BIOME.BAY, "water", 3]], seas: ["lagoon", "open"], deep: 2, herd: [4, 7], size: [0.3, 0.2], health: 3, speed: 2.2, cap: 14, water: true, swim: true, blood: [0.6, 0.3, 0.3],
    drops: [["chop", 1, 1, 0.4]], snd: {idle: "bst_manta_splash", ...SND_SMALL}, skin: {coat: "scale"},
    buddy: {element: "water", rarity: 1, catch: 0.65, size: "tiny", moves: [move("glide", "Glide", "air", 2, "melee"), move("spray", "Spray", "water", 1, "area")]}},
  model: () => [
    blk("body", "root", [0.14, 0.16, 0.5], [0, 0.12, 0], FF_BACK),
    deco("belly", "body", [0.12, 0.07, 0.46], [0, -0.06, 0], FF_BELLY), deco("head", "body", [0.12, 0.14, 0.14], [0, 0, -0.3], FF_BACK), deco("dorsal", "body", [0.02, 0.06, 0.12], [0, 0.1, 0.05], FF_BACK),
    ...pair("eyeF", "body", [0.03, 0.04, 0.04], [0.065, 0.02, -0.3], "#101418"),
    part("finL", "body", [0.32, 0.015, 0.16], [-0.07, 0.05, -0.08], [-0.16, 0, 0], FF_FIN), part("finR", "body", [0.32, 0.015, 0.16], [0.07, 0.05, -0.08], [0.16, 0, 0], FF_FIN),
    part("hindL", "body", [0.2, 0.012, 0.1], [-0.07, 0.03, 0.12], [-0.1, 0, 0], FF_FIN), part("hindR", "body", [0.2, 0.012, 0.1], [0.07, 0.03, 0.12], [0.1, 0, 0], FF_FIN),
    part("tail", "body", [0.03, 0.22, 0.14], [0, 0, 0.25], [0, -0.03, 0.07], FF_FIN),
  ],
  ai(a) {
    const {m, dt, ctx} = a, b = m.body, w = a.mobs.world;
    m.bst.restT = Math.max(0, (m.bst.restT ?? 0) - dt);
    if (m.state === "glide") { // in the air under its own light gravity, until it is back in the water
      if (b.vy < 0 && a.water) { go(m, "walk", 0); m.bst.restT = between(FLY.rest); b.vy *= 0.2; say(a, "bst_manta_splash", 0.5); puff(a, SPRAY, 8, 1.6, 0.1, 0.6, -2, 0.1); return drive(a, {gravity: 0, jump: 0}); }
      if (m.timer <= 0) go(m, "walk", 0);
      return drive(a, {gravity: FLY.gravity, jump: 0});
    }
    if (!a.water) return swimmer(a, STRANDED);
    const surf = surfaceNow(a);
    if (m.bst.restT <= 0 && surf - (b.y + b.h) < FLY.near) {
      const leader = mates(a).find(o => o.state === "glide" && o.timer > FLY.air - FLY.window), scared = a.dist < FLY.scare && !ctx.player.dead;
      if (leader || scared || Math.random() < FLY.chance * dt) {
        const want = leader ? leader.dir : scared ? a.toP + Math.PI : m.dir;
        const dir = [want, want + Math.PI].find(d => wet(w, b.x - Math.sin(d) * FLY_RANGE, surf - 0.5, b.z - Math.cos(d) * FLY_RANGE)); // it needs water to land in
        if (dir === undefined) m.bst.restT = 1;
        else {
          m.dir = dir; b.vy = FLY.up; burst(b, dir, FLY.forward);
          go(m, "glide", FLY.air); a.face(dir); say(a, "bst_manta_splash", 0.4); puff(a, SPRAY, 6, 1.4, 0.08, 0.5, -2, 0.1);
          return drive(a, {gravity: FLY.gravity, jump: 0});
        }
      }
    }
    return swimmer(a, {speed: FLY.speed, roam: FLY.roam, depth: FLY.depth, turn: FLY.turn, surface: true});
  },
  anim(m, {set, g}) {
    const air = m.state === "glide", fold = 1.3, spread = 0.1;
    set("tail", 0, Math.sin(m.age * (air ? 30 : 12) + m.id) * 0.5);
    const out = air ? spread + Math.sin(m.age * 40) * 0.06 : fold; // wings out and trembling in the air, folded along the sides in the water
    set("finL", 0, 0, out); set("finR", 0, 0, -out); set("hindL", 0, 0, out); set("hindR", 0, 0, -out);
    g.rotation.x = clamp(m.body.vy * 0.15, -0.5, 0.5);
  },
});

/* ---------- seal (grey, milk) ---------- */
const SEAL_COAT = "#7c8890", SEAL_DARK = "#4c585f", SEAL_BELLY = "#c9d1d4";
/**
 * Seal: with you within `notice` blocks it swims over (`speed`) and holds at `keep` blocks, backs off under `shy`; every [least, extra] s it ducks `duck` s under (`depth` blocks)
 * toward you and pops its head up for `peek` s. It floats with its head `cruise` blocks under the surface and `peekLevel` when it peeks; `look` is how far ahead it checks for water.
 */
const SEAL = {notice: 28, keep: 7, shy: 3.5, speed: 2, retreat: 0.8, cruise: 0.62, peekLevel: 0.15, duck: 1.8, depth: 2.2, peek: 3.5, peekEvery: [6, 8], swim: 1.2, roam: 30, look: 3};
const seal = entry("seal", {
  def: {name: "Seal", note: "Curious. Pops its head up and follows you at a distance.", habitat: [[BIOME.BAY, "water", 2]], seas: ["grey", "milk"], deep: 3, herd: [1, 3], size: [0.9, 0.6], health: 22, speed: 2, cap: 6, water: true, swim: true, blood: [0.6, 0.2, 0.25],
    drops: [["chop", 1, 3, 0.9], ["hide", 1, 2, 0.7]], snd: {idle: "bst_turtle_huff", ...SND_SMALL}, skin: {coat: "fur"},
    buddy: {element: "ice", rarity: 2, catch: 0.4, size: "medium", moves: [move("flipper_slap", "Flipper Slap", "water", 3, "melee"), move("frost_bark", "Frost Bark", "ice", 2, "shot")]}},
  model: () => [
    blk("body", "root", [0.55, 0.5, 1.0], [0, 0.3, 0], SEAL_COAT),
    deco("belly", "body", [0.45, 0.2, 0.9], [0, -0.17, 0], SEAL_BELLY),
    ...[[-0.12, 0.1], [0.14, -0.15], [0, 0.3]].map(([x, z], i) => deco(`mark${i}`, "body", [0.14, 0.02, 0.12], [x, 0.26, z], SEAL_DARK)),
    blk("head", "body", [0.34, 0.32, 0.34], [0, 0.28, -0.58], SEAL_COAT),
    deco("muzzle", "head", [0.2, 0.14, 0.14], [0, -0.07, -0.22], SEAL_BELLY), deco("nose", "head", [0.08, 0.05, 0.04], [0, -0.01, -0.3], "#1a1a1c"),
    ...pair("eyeS", "head", [0.06, 0.08, 0.04], [0.11, 0.06, -0.17], "#0c0e10"), ...pair("whisker", "head", [0.18, 0.01, 0.01], [0.14, -0.07, -0.25], "#e8e8e0"),
    limb("flipL", "body", [0.1, 0.38, 0.2], [-0.3, -0.02, -0.25], SEAL_DARK, {rot: [0, 0, -1.2]}), limb("flipR", "body", [0.1, 0.38, 0.2], [0.3, -0.02, -0.25], SEAL_DARK, {rot: [0, 0, 1.2]}),
    ...pair("hind", "body", [0.18, 0.05, 0.3], [0.1, -0.06, 0.6], SEAL_DARK),
  ],
  ai(a) {
    const {m, dt, ctx} = a;
    if (!a.water) return swimmer(a, STRANDED);
    const curious = a.dist < SEAL.notice && !ctx.player.dead, surf = surfaceNow(a);
    if (m.state === "duck") { // under the water, swimming toward you to come up near
      if (waterAhead(a, a.toP, SEAL.look)) steer(a, a.toP, a.dist > SEAL.keep ? SEAL.swim : 0, {fly: true}); else steer(a, 0, 0, {face: false});
      hover(a, Math.max(floorNow(a) + 0.1, surf - SEAL.depth), {gain: 1.5, max: 2});
      if (m.timer <= 0) { go(m, "peek", SEAL.peek); say(a, "bst_turtle_huff"); puff(a, SPRAY, 6, 1.2, 0.08, 0.5, -1, 1); }
      return drive(a, {gravity: 0, jump: 0, drag: 0.8});
    }
    if (m.state === "peek") { // head up, watching you
      steer(a, a.toP, 0, {fly: true, face: false}); a.face(a.toP); hover(a, surf - SEAL.peekLevel, {gain: 3, max: 3});
      if (m.timer <= 0 || !curious) { go(m, "walk", 0); m.bst.peekT = between(SEAL.peekEvery); }
      return drive(a, {gravity: 0, jump: 0, drag: 2});
    }
    if (!curious) return swimmer(a, {speed: SEAL.swim, roam: SEAL.roam, depth: [SEAL.cruise, SEAL.cruise], turn: 6, surface: true});
    m.bst.peekT = (m.bst.peekT ?? between(SEAL.peekEvery)) - dt;
    if (m.bst.peekT <= 0 && a.dist > SEAL.shy) { go(m, "duck", SEAL.duck); return drive(a, {gravity: 0, jump: 0}); }
    const s = followSpeed(a.dist, SEAL), dir = s < 0 ? a.toP + Math.PI : a.toP;
    steer(a, dir, waterAhead(a, dir, SEAL.look) ? Math.abs(s) : 0, {fly: true, face: false}); a.face(a.toP);
    hover(a, surf - SEAL.cruise + Math.sin(m.age * 1.5 + m.id) * 0.05, {gain: 2, max: 1.5});
    a.idleSound(16);
    return drive(a, {gravity: 0, jump: 0, drag: 0.8});
  },
  anim(m, {set}) {
    const peek = m.state === "peek", swim = Math.sin(m.age * 2.2 + m.id) * clamp(m.speedNow, 0, 1);
    set("head", peek ? 0.45 : Math.sin(m.age * 0.8 + m.id) * 0.08, peek ? Math.sin(m.age * 0.9) * 0.4 : 0);
    set("flipL", swim * 0.5, 0, -1.2 - swim * 0.3); set("flipR", -swim * 0.5, 0, 1.2 + swim * 0.3);
  },
});

/* ---------- sea otter (kelp) ---------- */
const OTTER_COAT = "#6a4a30", OTTER_DARK = "#4a3220", OTTER_FACE = "#dcc8a2", OTTER_SHELL = "#b8a078";
/**
 * Sea otter: it floats on its back `level` blocks under the surface, drifting at `drift` blocks per second, and knocks a shell on its chest (a click) every [least, extra] s;
 * every [least, extra] s it dives `dive` s down to `depth` blocks, and it dives when you come within `shy` blocks. `roll` is the seconds it takes to turn over.
 */
const OTTER = {level: 0.28, drift: 0.2, roam: 6, every: [12, 12], dive: 3.2, depth: 3, swim: 0.9, shy: 3.5, crack: [6, 6], cracking: 0.8, roll: 0.45, look: 3};
const otter = entry("otter", {
  def: {name: "Sea Otter", note: "Floats on its back in the kelp. Dives now and then.", habitat: [[BIOME.BAY, "water", 2], [BIOME.BAY, "shallow", 1]], seas: ["kelp"], herd: [2, 4], size: [0.7, 0.4], health: 12, speed: 1.2, cap: 8, water: true, swim: true, blood: [0.6, 0.3, 0.3],
    drops: [["hide", 1, 1, 0.7], ["chop", 1, 1, 0.5]], snd: {idle: "bst_crab_click", ...SND_SMALL}, skin: {coat: "fur"},
    buddy: {element: "water", rarity: 2, catch: 0.45, size: "small", moves: [move("shell_smash", "Shell Smash", "stone", 3, "melee"), move("float", "Float", "water", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.38, 0.3, 0.8], [0, 0.3, 0], OTTER_COAT),
    deco("belly", "body", [0.3, 0.06, 0.6], [0, -0.14, -0.05], OTTER_FACE), deco("shell", "body", [0.13, 0.08, 0.12], [0, -0.18, -0.12], OTTER_SHELL),
    blk("head", "body", [0.28, 0.24, 0.28], [0, 0.02, -0.5], OTTER_COAT),
    deco("face", "head", [0.22, 0.12, 0.1], [0, -0.04, -0.15], OTTER_FACE), deco("nose", "head", [0.07, 0.05, 0.03], [0, 0, -0.2], "#141010"),
    ...pair("eyeO", "head", [0.05, 0.06, 0.04], [0.09, 0.05, -0.14], "#0c0c0c"), ...pair("earO", "head", [0.05, 0.06, 0.04], [0.12, 0.13, 0.02], OTTER_COAT),
    limb("armL", "body", [0.07, 0.22, 0.07], [-0.17, -0.02, -0.25], OTTER_DARK), limb("armR", "body", [0.07, 0.22, 0.07], [0.17, -0.02, -0.25], OTTER_DARK),
    ...pair("hindO", "body", [0.1, 0.05, 0.22], [0.12, -0.05, 0.42], OTTER_DARK),
    part("tail", "body", [0.12, 0.08, 0.55], [0, -0.02, 0.4], [0, 0, 0.27], OTTER_DARK),
  ],
  ai(a) {
    const {m, dt} = a, b = m.body;
    if (!a.water) return swimmer(a, STRANDED);
    const surf = surfaceNow(a);
    if (m.state === "duck") {
      steer(a, m.dir, waterAhead(a, m.dir, OTTER.look) ? OTTER.swim : 0, {fly: true});
      hover(a, Math.max(floorNow(a) + 0.15, surf - OTTER.depth), {gain: 1.5, max: 2});
      if (m.timer <= 0) { go(m, "walk", 0); m.bst.turnedAt = m.age; m.bst.diveT = between(OTTER.every); puff(a, SPRAY, 8, 1.4, 0.08, 0.5, -1.5, 0.4); say(a, "bst_crab_click", 0.5); }
      return drive(a, {gravity: 0, jump: 0, drag: 0.8});
    }
    m.bst.diveT = (m.bst.diveT ?? between(OTTER.every)) - dt;
    m.bst.crackT = (m.bst.crackT ?? between(OTTER.crack)) - dt;
    m.bst.cracking = Math.max(0, (m.bst.cracking ?? 0) - dt);
    if (m.bst.crackT <= 0) { m.bst.crackT = between(OTTER.crack); m.bst.cracking = OTTER.cracking; say(a, "bst_crab_click", 0.6); }
    const scared = a.dist < OTTER.shy && !a.ctx.player.dead;
    if (m.bst.diveT <= 0 || scared) {
      go(m, "duck", OTTER.dive); m.bst.turnedAt = m.age; m.dir = scared ? a.toP + Math.PI : Math.random() * Math.PI * 2;
      puff(a, SPRAY, 8, 1.4, 0.08, 0.5, -1.5, 0.4);
      return drive(a, {gravity: 0, jump: 0});
    }
    return swimmer(a, {speed: OTTER.drift, roam: OTTER.roam, depth: [OTTER.level, OTTER.level], turn: 7, surface: true});
  },
  anim(m, {set}) {
    const over = ramp(m.age - (m.bst.turnedAt ?? -OTTER.roll), OTTER.roll), back = m.state === "duck" ? 1 - over : over; // 1 = on its back
    set("body", Math.sin(m.age * 0.9 + m.id) * 0.06, 0, Math.PI * back);
    set("head", 0.5 * back, 0, -Math.PI * back);
    const crack = m.bst.cracking > 0 ? Math.sin(m.age * 28) * 0.35 : 0;
    set("armL", -0.5 * back + crack, 0, 0.3 * back); set("armR", -0.5 * back - crack, 0, -0.3 * back);
    set("tail", Math.sin(m.age * (m.state === "duck" ? 6 : 1.2) + m.id) * 0.3);
  },
});

/* ---------- anglerfish (deep) ---------- */
const ANGLER_BODY = "#2e2836", ANGLER_DARK = "#1c1822", ANGLER_BELLY = "#6a5a78", TOOTH = "#f2f0e0", LURE = "#9dffe8";
/**
 * Anglerfish: you in the water within `notice` blocks (and `vertical` blocks up or down) make it hold still facing you while the lure brightens from `dim` to `bright` over `tell` s
 * (the tell); if you are within `reach` blocks after that it snaps once (`snap` s, `lunge` blocks per second, `damage` and `knock` on a touch within `hit` blocks), and if you are not it
 * waits `patience` more seconds and gives up. After a snap it rests `rest` s with the lure dim.
 */
const ANGLER = {notice: 7, vertical: 6, reach: 3, tell: 1.1, patience: 4, snap: 0.35, lunge: 7, damage: 4, knock: 3, hit: 1.5, rest: 6, dim: 0.5, bright: 2.2, cruise: 0.6, roam: 14, depth: [4, 12]};
const anglerfish = entry("anglerfish", {
  def: {name: "Anglerfish", note: "Deep-sea lurker. Its lure glows brighter just before it snaps.", habitat: [[BIOME.BAY, "water", 2]], seas: ["deep"], deep: 10, danger: 2, herd: [1, 1], size: [0.9, 0.8], health: 20, speed: 1.4, cap: 2, water: true, swim: true, blood: [0.4, 0.2, 0.5],
    drops: [["chop", 2, 3, 1], ["glow_dust", 1, 2, 0.8], ["bone", 1, 1, 0.4]], snd: {idle: "bst_jelly_hum", ...SND_BIG}, skin: {coat: "skin"},
    buddy: {element: "water", rarity: 4, catch: 0.2, size: "medium", moves: [move("snap", "Snap", "beast", 5, "melee"), move("lure_flash", "Lure Flash", "light", 2, "area")]}},
  model: () => [
    blk("body", "root", [0.7, 0.7, 0.85], [0, 0.4, 0], ANGLER_BODY),
    deco("belly", "body", [0.55, 0.2, 0.7], [0, -0.28, 0.02], ANGLER_BELLY), deco("hump", "body", [0.5, 0.2, 0.5], [0, 0.4, 0.1], ANGLER_BODY),
    ...[[-0.2, 0.2], [0.22, -0.05], [0, 0.35]].map(([x, z], i) => deco(`mottle${i}`, "body", [0.16, 0.03, 0.16], [x, 0.36, z], ANGLER_DARK)),
    blk("head", "body", [0.62, 0.5, 0.4], [0, 0, -0.55], ANGLER_BODY),
    ...[-0.2, -0.07, 0.07, 0.2].map((x, i) => deco(`upper${i}`, "head", [0.04, 0.13, 0.04], [x, -0.3, -0.18], TOOTH)),
    ...pair("eyeA", "head", [0.1, 0.12, 0.1], [0.3, 0.12, -0.12], "#e8d060"),
    part("jaw", "body", [0.56, 0.14, 0.55], [0, -0.2, -0.3], [0, 0, -0.27], ANGLER_BELLY),
    ...[-0.2, -0.07, 0.07, 0.2].map((x, i) => deco(`lower${i}`, "jaw", [0.04, 0.14, 0.04], [x, 0.1, -0.5], TOOTH)),
    stalk("rod", "head", [0.05, 0.75, 0.05], [0, 0.22, -0.1], ANGLER_DARK, {rot: [-0.8, 0, 0]}),
    deco("lure", "rod", [0.2, 0.2, 0.2], [0, 0.8, 0], LURE, {glow: true}), deco("lureTip", "lure", [0.1, 0.1, 0.1], [0, 0.12, 0], "#ffffff", {glow: true}),
    limb("finL", "body", [0.05, 0.3, 0.2], [-0.36, -0.05, -0.05], ANGLER_DARK, {rot: [0, 0, -0.9]}), limb("finR", "body", [0.05, 0.3, 0.2], [0.36, -0.05, -0.05], ANGLER_DARK, {rot: [0, 0, 0.9]}),
    blk("tail", "body", [0.3, 0.4, 0.55], [0, 0.05, 0.6], ANGLER_BODY), deco("tailFin", "tail", [0.06, 0.55, 0.3], [0, 0, 0.38], ANGLER_DARK),
  ],
  ai(a) {
    const {m, dt, ctx, toP} = a, b = m.body, p = ctx.player;
    if (!a.water) return swimmer(a, STRANDED);
    m.bst.restT = Math.max(0, (m.bst.restT ?? 0) - dt);
    const near = !p.dead && playerWet(a) && a.dist < ANGLER.notice && Math.abs(p.y - b.y) < ANGLER.vertical;
    if (m.state === "lure") { // holds still, lure brightening: the tell
      m.bst.lureAge += dt; m.bst.glow = lureGlow(m.bst.lureAge, ANGLER.tell, ANGLER.dim, ANGLER.bright);
      steer(a, toP, 0, {fly: true, face: false}); a.face(toP); hover(a, m.bst.holdY, {gain: 1, max: 1});
      if (m.bst.lureAge >= ANGLER.tell && near && a.dist < ANGLER.reach) { go(m, "snap", ANGLER.snap); m.dir = toP; burst(b, toP, ANGLER.lunge); m.bst.landed = false; m.bst.snapY = p.y + 0.6; say(a, "bst_shark_bite"); }
      else if (!near || m.timer <= 0) { go(m, "walk", 0); m.bst.restT = ANGLER.rest; m.bst.glow = ANGLER.dim; }
      return drive(a, {gravity: 0, jump: 0, drag: 2});
    }
    if (m.state === "snap") {
      steer(a, m.dir, ANGLER.lunge, {fly: true}); hover(a, m.bst.snapY, {gain: 3, max: 3});
      if (!m.bst.landed && touching(a, ANGLER.hit, 1.6)) { m.bst.landed = true; hurtPlayer(a, ANGLER.damage * power(m), ANGLER.knock, "anglerfish"); }
      if (m.timer <= 0) { go(m, "walk", 0); m.bst.restT = ANGLER.rest; m.dir = toP + Math.PI; m.bst.glow = ANGLER.dim; }
      return drive(a, {gravity: 0, jump: 0, drag: 0.3});
    }
    if (near && m.bst.restT <= 0) { go(m, "lure", ANGLER.tell + ANGLER.patience); warn(m, ANGLER.tell); m.bst.lureAge = 0; m.bst.holdY = b.y; say(a, "bst_jelly_hum"); return drive(a, {gravity: 0, jump: 0, drag: 2}); }
    m.bst.glow = ANGLER.dim;
    a.idleSound(20);
    return swimmer(a, {speed: ANGLER.cruise, roam: ANGLER.roam, depth: ANGLER.depth, turn: 6});
  },
  anim(m, {set}) {
    const lure = m.state === "lure", snap = m.state === "snap";
    glowLevel(m, (m.bst.glow ?? ANGLER.dim) * (1 + Math.sin(m.age * 2 + m.id) * 0.08));
    set("rod", lure ? -1.25 : -0.8 + Math.sin(m.age * 0.8 + m.id) * 0.12, 0, Math.sin(m.age * 1.3 + m.id) * 0.12);
    set("jaw", snap ? -0.7 : lure ? -0.15 : -0.05);
    const beat = Math.sin(m.age * (snap ? 12 : 3) + m.id);
    set("tail", 0, beat * 0.3); set("finL", 0, 0, -0.9 + beat * 0.15); set("finR", 0, 0, 0.9 - beat * 0.15);
  },
});

/* ---------- narwhal (milk, grey) ---------- */
const NAR = "#9aa4aa", NAR_BELLY = "#e6e8e4", NAR_DARK = "#5e6a72", TUSK = "#ece4cc", TUSK_RING = "#c4b998";
/**
 * Narwhal: a pod swims slowly with its back at the surface (`speed`); every [least, extra] s one raises its head and tusk out of the water for `raise` s (and a pod mate joins at
 * `join` per second), tipping its nose up `tilt` radians over `ease` s, with its head `level` blocks under the surface.
 */
const NARWHAL = {speed: 1.1, roam: 40, turn: 9, every: [16, 14], raise: 3.2, join: 0.6, tilt: 0.6, ease: 0.6, level: 0.55};
const narwhal = entry("narwhal", {
  def: {name: "Narwhal", note: "Slow pods at the surface. The long tusk is a tooth.", habitat: [[BIOME.BAY, "water", 2]], seas: ["milk", "grey"], deep: 4, herd: [3, 5], size: [1.1, 0.9], health: 50, speed: 1.1, cap: 6, water: true, swim: true, blood: [0.6, 0.2, 0.25],
    drops: [["chop", 3, 5, 1], ["bone", 2, 3, 1]], snd: {idle: "bst_dolphin_click", ...SND_BIG}, skin: {coat: "skin", parts: {belly: {coat: "smooth"}}},
    buddy: {element: "ice", rarity: 3, catch: 0.25, size: "large", moves: [move("tusk_thrust", "Tusk Thrust", "ice", 5, "melee"), move("pod_song", "Pod Song", "water", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.9, 0.8, 1.9], [0, 0.5, 0], NAR),
    deco("belly", "body", [0.7, 0.25, 1.7], [0, -0.32, 0], NAR_BELLY),
    ...[[-0.2, 0.5], [0.25, 0.1], [-0.15, -0.4], [0.2, -0.6], [0, 0.85]].map(([x, z], i) => deco(`mark${i}`, "body", [0.22, 0.03, 0.2], [x, 0.4, z], NAR_DARK)),
    blk("head", "body", [0.8, 0.7, 0.8], [0, 0.02, -1.3], NAR), deco("brow", "head", [0.6, 0.2, 0.5], [0, 0.4, -0.1], NAR), deco("mouth", "head", [0.5, 0.04, 0.3], [0, -0.2, -0.4], NAR_DARK),
    ...pair("eyeN", "head", [0.05, 0.1, 0.1], [0.41, 0.05, -0.25], "#10141a"),
    part("tusk", "head", [0.07, 0.07, 2.1], [-0.12, 0, -0.4], [0, 0, -1.05], TUSK),
    ...[0, 1, 2, 3, 4].map(i => deco(`ring${i}`, "tusk", [0.1, 0.1, 0.1], [0, 0, -0.3 - i * 0.4], TUSK_RING)),
    limb("finL", "body", [0.06, 0.5, 0.3], [-0.46, -0.25, -0.5], NAR_DARK, {rot: [0, 0, -1]}), limb("finR", "body", [0.06, 0.5, 0.3], [0.46, -0.25, -0.5], NAR_DARK, {rot: [0, 0, 1]}),
    blk("tail1", "body", [0.6, 0.55, 1.0], [0, 0.05, 1.4], NAR), blk("tail2", "tail1", [0.4, 0.35, 0.9], [0, 0, 0.85], NAR_DARK), deco("flukes", "tail2", [1.3, 0.1, 0.45], [0, 0, 0.7], NAR_DARK),
  ],
  ai(a) {
    const {m, dt} = a;
    if (!a.water) return swimmer(a, STRANDED);
    if (m.state === "raise") {
      steer(a, m.dir, NARWHAL.speed * 0.3, {fly: true}); hover(a, surfaceNow(a) - NARWHAL.level, {gain: 1.5, max: 1});
      if (m.timer <= 0) { go(m, "walk", 0); m.bst.raiseT = between(NARWHAL.every); }
      return drive(a, {gravity: 0, jump: 0, drag: 0.8});
    }
    m.bst.raiseT = (m.bst.raiseT ?? between(NARWHAL.every)) - dt;
    if (m.bst.raiseT <= 0 || (mates(a).some(o => o.state === "raise") && Math.random() < NARWHAL.join * dt)) {
      go(m, "raise", NARWHAL.raise); puff(a, SPRAY, 8, 1.6, 0.1, 0.8, 0.5, 1); say(a, "bst_dolphin_click");
      return drive(a, {gravity: 0, jump: 0});
    }
    a.idleSound(18);
    return swimmer(a, {speed: NARWHAL.speed, roam: NARWHAL.roam, depth: [0.4, 1.2], turn: NARWHAL.turn, surface: true});
  },
  anim(m, {set, g}) {
    const beat = Math.sin(m.age * 1.4 + m.id);
    set("tail1", beat * 0.16); set("tail2", beat * 0.3);
    set("finL", 0, 0, -1 + Math.sin(m.age * 0.9) * 0.12); set("finR", 0, 0, 1 - Math.sin(m.age * 0.9) * 0.12);
    if (m.state === "raise") g.rotation.x = NARWHAL.tilt * raiseTilt(m.timer, NARWHAL.raise, NARWHAL.ease); // nose up: the tusk comes out of the water
  },
});

/* ---------- whiskerfish (tea) ---------- */
const WF = "#4a3626", WF_DARK = "#2e2218", WF_BELLY = "#b8a47c";
/**
 * Whiskerfish: it feeds on the bottom (a `feeding` s nod that kicks up silt, every [least, extra] s) at `speed` blocks per second; you within `hide` blocks make it kick up a cloud of silt
 * and lie still for `hideFor` s (and as long as you stay close). It lies `gap` blocks over the floor.
 */
const WHISKER = {hide: 6, hideFor: 5, feed: [4, 5], feeding: 1.1, speed: 0.7, roam: 10, turn: 5, gap: 0.05};
const whiskerfish = entry("whiskerfish", {
  def: {name: "Whiskerfish", note: "Blackwater catfish. Feeds on the bottom and hides in silt.", habitat: [[BIOME.BAY, "shallow", 3], [BIOME.BAY, "water", 1]], seas: ["tea"], herd: [1, 3], size: [0.6, 0.3], health: 8, speed: 1, cap: 8, water: true, swim: true, blood: [0.4, 0.3, 0.25],
    drops: [["chop", 1, 2, 0.9]], snd: {idle: "bst_squid_bubble", ...SND_SMALL}, skin: {coat: "skin"},
    buddy: {element: "water", rarity: 2, catch: 0.5, size: "small", moves: [move("whisker_lash", "Whisker Lash", "water", 2, "melee"), move("silt_cloud", "Silt Cloud", "shadow", 0, "area")]}},
  model: () => [
    blk("body", "root", [0.28, 0.22, 0.7], [0, 0.16, 0], WF),
    deco("belly", "body", [0.22, 0.06, 0.6], [0, -0.1, 0], WF_BELLY), deco("dorsal", "body", [0.03, 0.1, 0.2], [0, 0.14, -0.05], WF_DARK),
    blk("head", "body", [0.34, 0.14, 0.28], [0, -0.02, -0.45], WF), deco("mouth", "head", [0.28, 0.04, 0.1], [0, -0.04, -0.14], WF_DARK),
    ...pair("eyeW", "head", [0.04, 0.04, 0.04], [0.1, 0.06, -0.08], "#0c0c0c"),
    part("barbL1", "head", [0.025, 0.025, 0.38], [-0.14, -0.03, -0.14], [0, 0, -0.19], WF_DARK), part("barbR1", "head", [0.025, 0.025, 0.38], [0.14, -0.03, -0.14], [0, 0, -0.19], WF_DARK),
    part("barbL2", "head", [0.025, 0.025, 0.2], [-0.07, -0.06, -0.12], [0, 0, -0.1], WF_DARK), part("barbR2", "head", [0.025, 0.025, 0.2], [0.07, -0.06, -0.12], [0, 0, -0.1], WF_DARK),
    limb("finL", "body", [0.04, 0.18, 0.12], [-0.15, -0.05, -0.2], WF_DARK, {rot: [0, 0, -1]}), limb("finR", "body", [0.04, 0.18, 0.12], [0.15, -0.05, -0.2], WF_DARK, {rot: [0, 0, 1]}),
    blk("tail", "body", [0.16, 0.18, 0.5], [0, 0, 0.55], WF), deco("tailFin", "tail", [0.03, 0.24, 0.18], [0, 0, 0.3], WF_DARK),
  ],
  ai(a) {
    const {m, dt} = a;
    if (!a.water) return swimmer(a, STRANDED);
    const spook = a.dist < WHISKER.hide && !a.ctx.player.dead;
    if (m.state === "hide") { // lying still in the silt for as long as you are near
      steer(a, m.dir, 0, {fly: true, face: false}); hover(a, floorNow(a) + WHISKER.gap, {gain: 3, max: 2});
      if (spook) m.timer = Math.max(m.timer, 1);
      if (m.timer <= 0) { go(m, "walk", 0); m.bst.feedT = between(WHISKER.feed); }
      return drive(a, {gravity: 0, jump: 0, drag: 4});
    }
    if (spook) { go(m, "hide", WHISKER.hideFor); say(a, "bst_squid_bubble", 0.6); puff(a, SILT, 16, 1.2, 0.16, 1, -0.2, 0.2); return drive(a, {gravity: 0, jump: 0, drag: 4}); }
    if (m.state === "graze") { // nosing the bottom
      steer(a, m.dir, WHISKER.speed * 0.2, {fly: true}); hover(a, floorNow(a) + WHISKER.gap, {gain: 3, max: 2});
      if (m.timer <= 0) go(m, "walk", 0);
      return drive(a, {gravity: 0, jump: 0, drag: 2});
    }
    m.bst.feedT = (m.bst.feedT ?? between(WHISKER.feed)) - dt;
    if (m.bst.feedT <= 0) { go(m, "graze", WHISKER.feeding); m.bst.feedT = between(WHISKER.feed); puff(a, SILT, 5, 0.8, 0.1, 0.8, -0.3, 0.1); return drive(a, {gravity: 0, jump: 0, drag: 2}); }
    a.idleSound(22);
    return swimmer(a, {speed: WHISKER.speed, roam: WHISKER.roam, depth: TO_FLOOR, turn: WHISKER.turn, floorGap: WHISKER.gap});
  },
  anim(m, {set}) {
    const hide = m.state === "hide", graze = m.state === "graze";
    const sweep = Math.sin(m.age * (graze ? 9 : 2.5) + m.id) * (hide ? 0.05 : 0.35);
    set("head", graze ? -0.45 : 0); set("tail", 0, Math.sin(m.age * 4 + m.id) * clamp(m.speedNow, 0.1, 1) * 0.3);
    const tuck = hide ? 0.9 : 0; // the whiskers lie back along the body
    set("barbL1", 0, -sweep - tuck, 0); set("barbR1", 0, sweep + tuck, 0); set("barbL2", 0, sweep - tuck, 0); set("barbR2", 0, -sweep + tuck, 0);
  },
});

/** The kinds of this file, for bestiary/index.js. */
export const SEAFOLK_KINDS = {stingray, flyingfish, seal, otter, anglerfish, narwhal, whiskerfish};
