/**
 * Wild animals of the bestiary with their common names (owner msgs 193, 200): rabbit, fox, wolf, bear, boar, moose, frog, mouse, bee and
 * trout. Each has one habit you notice: the rabbit freezes, then bolts in zigzag hops; the fox stalks rabbits and pounces; wolves live in
 * packs, howl at night and growl with the head low before they lunge; the bear rears up and roars before it charges; the boar paws the
 * ground and snorts; the moose lowers its antlers and stamps; frogs croak at night and leap for the water; mice scurry and freeze; bees
 * hum from flower to flower (they never sting: no small fast fliers that hurt you); trout school in streams and ponds.
 *
 * The neutral big animals (wolf, bear, boar, moose) warn first and charge only when you come close or hit one; their least danger rating
 * keeps them out of the Safe home regions (bestiary/zones.js). `def.hues` gives a coat per biome (a white fox on the frost shelf).
 */
import {limb, deco, blk, stalk, tail, entry, grazer, guardian, swimmer, flier, go, steer, drive, say, hover, groundY, mates, heading, pair, eyes, legs4, trot, stride, hopTo} from "./kit.js";
import {move} from "./schema.js";
import {BIOME} from "../biomes.js";
import {friendCompanion} from "../animals.js";

/** Generic voices (bestiary/sounds.js). */
const SND_BIG = {hurt: "bst_hurt_big", die: "bst_die_big"}, SND_SMALL = {hurt: "bst_hurt_small", die: "bst_die_small"};
/** Player speed (blocks per second) under which a slow approach does not scare a hopper. */
const STILL = 1.2;
/** Size multiplier of a young one (cub, humbug piglet). */
const YOUNG_SCALE = 0.55;
/** Command. Scales a young animal's model (the enemies/index.js wrapper resets the scale each frame). */
const grow = (m, g) => { if (m.variant.young) g.scale.multiplyScalar(YOUNG_SCALE); };

/** Command. A hit on one of a group rouses the whole group (a wolf pack, a sow and her humbugs): each gets `provoked` seconds. */
function rouseGroup(mobs, m, seconds) {
  const g = m.group === undefined ? null : mobs.groups.get(m.group);
  for (const o of g?.mobs ?? []) if (o !== m && !o.removed && !o.friend) o.provoked = Math.max(o.provoked ?? 0, seconds);
}

/**
 * Command. A hopper (rabbit, frog): rests between hops, hops round its home; a fast approach within `shy` (or any approach within half
 * of it), a hit or a reaction row sends it off in quick zigzag hops away from what scared it. Within `freeze` it holds still first.
 *
 * @param {object} o - {shy, freeze?, roam, hop: speed, run: flee speed, up: hop height speed, gap: [min, extra] s between hops,
 *   fleeGap: s between flee hops, zig: flee weave (radians), flee: s it keeps running, call: idle sound period}
 */
function hopper(a, o) {
  const {m, ctx, dt} = a, b = m.body, from = m.fleeTimer > 0 && m.fleeFrom ? m.fleeFrom : null;
  const near = a.dist < o.shy && !ctx.player.dead && (ctx.playerSpeed > STILL || a.dist < o.shy / 2);
  if (near || m.provoked > 0 || from) m.bst.fleeT = o.flee;
  m.bst.fleeT = Math.max(0, (m.bst.fleeT ?? 0) - dt);
  const fleeing = m.bst.fleeT > 0;
  if (!fleeing && o.freeze && a.dist < o.freeze && !ctx.player.dead) { // it saw you: ears up, still
    m.state = "freeze"; a.face(a.toP); steer(a, m.dir, 0, {face: false});
    return drive(a, {jump: 0});
  }
  if (b.onGround && m.timer <= 0) {
    const away = from ?? ctx.player;
    m.dir = fleeing ? heading(b.x - away.x, b.z - away.z) + (Math.random() - 0.5) * o.zig
      : Math.hypot(b.x - m.home[0], b.z - m.home[1]) > o.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2;
    hopTo(m, m.dir, fleeing ? o.run : o.hop, o.up);
    go(m, fleeing ? "flee" : "hop", fleeing ? o.fleeGap : o.gap[0] + Math.random() * o.gap[1]);
  } else if (b.onGround) {
    steer(a, m.dir, 0, {face: false});
    if (!fleeing) m.state = "idle";
  }
  a.idleSound(o.call);
  return drive(a, {jump: 0});
}

/* ---------- rabbit ---------- */
const RABBIT = {b: "#9a7a5a", g: "#8a8a86", w: "#f2f0ea", t: "#c8a878"};
const RABBIT_HOP = {shy: 8, freeze: 11, roam: 8, hop: 1.8, run: 5.2, up: 4.6, gap: [0.6, 1.6], fleeGap: 0.22, zig: 1.1, flee: 3, call: 40};
const rabbit = entry("rabbit", {
  def: {name: "Rabbit", note: "Freezes when it sees you, then bolts in zigzag hops.", habitat: [[BIOME.FLATS, "land", 3], [BIOME.BLOOM, "land", 3], [BIOME.GLADE, "land", 2], [BIOME.DUNES, "land", 1], [BIOME.FROST, "land", 2], [BIOME.TAIGA, "land", 1], [BIOME.WEALD, "land", 1]],
    hues: {[BIOME.FROST]: "w", [BIOME.DUNES]: "t", [BIOME.TAIGA]: "g"}, herd: [2, 4], size: [0.3, 0.4], health: 3, speed: 2, cap: 12, blood: [0.8, 0.3, 0.3],
    drops: [["hide", 1, 1, 0.5], ["chop", 1, 1, 0.6]], snd: {idle: "bst_rabbit_thump", ...SND_SMALL}, skin: {coat: "fur", parts: {tailR: {coat: "fur", amount: 1.4}}},
    buddy: {element: "beast", rarity: 1, catch: 0.75, size: "tiny", moves: [move("thump", "Thump", "stone", 2, "melee"), move("bound", "Bound", "beast", 0, "buff")]}},
  variant: hue => ({hue: hue ?? (Math.random() < 0.7 ? "b" : "g")}),
  model: ({hue}) => {
    const c = RABBIT[hue] ?? RABBIT.b;
    return [
      limb("legBL", "root", [0.08, 0.12, 0.2], [-0.08, 0.12, 0.1], c), limb("legBR", "root", [0.08, 0.12, 0.2], [0.08, 0.12, 0.1], c),
      limb("legFL", "root", [0.05, 0.12, 0.05], [-0.06, 0.12, -0.1], c), limb("legFR", "root", [0.05, 0.12, 0.05], [0.06, 0.12, -0.1], c),
      blk("body", "root", [0.22, 0.2, 0.32], [0, 0.2, 0], c), deco("tailR", "body", [0.08, 0.08, 0.06], [0, 0.05, 0.18], "#f6f4ee"),
      blk("head", "body", [0.16, 0.16, 0.16], [0, 0.1, -0.2], c), deco("noseR", "head", [0.04, 0.03, 0.02], [0, 0, -0.085], "#d89090"),
      stalk("earL", "head", [0.05, 0.2, 0.03], [-0.04, 0.08, 0.03], c), stalk("earR", "head", [0.05, 0.2, 0.03], [0.04, 0.08, 0.03], c),
      ...eyes("head", 0.082, 0.03, -0.03, 0.035),
    ];
  },
  ai: a => hopper(a, RABBIT_HOP),
  anim(m, {set}) {
    const air = !m.body.onGround, up = m.state === "freeze";
    set("legBL", air ? -0.8 : 0); set("legBR", air ? -0.8 : 0); set("legFL", air ? 0.7 : 0); set("legFR", air ? 0.7 : 0);
    set("earL", up ? 0 : 0.5, 0, up ? -0.05 : -0.15); set("earR", up ? 0 : 0.5, 0, up ? 0.05 : 0.15); // ears straight up while it watches
    set("head", 0, 0, up ? 0 : Math.sin(m.age * 9 + m.id) * 0.03); // the nose twitch
  },
});

/* ---------- fox ---------- */
const FOX = {r: "#d8682a", w: "#f0eeea"}, FOX_BELLY = "#f2e8dc", FOX_DARK = "#3a2a20";
/** Fox: hunts prey within `scent` blocks (looked for every `look` s), stalks crouched at `stalk` to `leap` blocks, pounces (`up`, `speed`);
 *  keeps `shy` blocks from you. */
const FOX_HUNT = {scent: 12, look: 0.6, stalk: 0.9, leap: 3, up: 5, speed: 6, shy: 7, run: 5, bite: 1.1};
const PREY = new Set(["rabbit", "chicken", "mouse"]);
/** Query (a grid test). Whether a creature is fox prey. Kept a module constant: the grid takes the test without making a closure per call. */
const isPrey = o => PREY.has(o.kind) && !o.removed && !o.friend;
const fox = entry("fox", {
  def: {name: "Fox", note: "Stalks rabbits low to the ground, then pounces. Shy of you.", habitat: [[BIOME.WOODS, "land", 2], [BIOME.TAIGA, "land", 2], [BIOME.WEALD, "land", 1], [BIOME.FROST, "land", 1], [BIOME.FLATS, "land", 1]],
    hues: {[BIOME.FROST]: "w"}, herd: [1, 2], size: [0.4, 0.5], health: 8, speed: 3, cap: 4, blood: [0.8, 0.3, 0.3],
    drops: [["hide", 1, 1, 0.8]], snd: {idle: "bst_fox_yip", ...SND_SMALL}, skin: {coat: "fur", parts: {tail: {coat: "fur", amount: 1.4}}},
    buddy: {element: "fire", rarity: 2, catch: 0.5, size: "small", moves: [move("pounce", "Pounce", "beast", 4, "melee"), move("trick", "Fox Trick", "shadow", 0, "buff")]}},
  variant: hue => ({hue: hue ?? "r"}),
  model: ({hue}) => {
    const c = FOX[hue] ?? FOX.r, legs = hue === "w" ? "#c8c4be" : FOX_DARK;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.08, 0.26, 0.08], [sx * 0.08, 0.26, sz * 0.2], legs)),
      blk("body", "root", [0.26, 0.24, 0.6], [0, 0.38, 0], c), deco("bellyF", "body", [0.2, 0.04, 0.5], [0, -0.12, 0], FOX_BELLY),
      blk("head", "body", [0.24, 0.2, 0.2], [0, 0.06, -0.38], c),
      deco("snoutF", "head", [0.12, 0.1, 0.14], [0, -0.04, -0.16], c), deco("cheeks", "head", [0.25, 0.08, 0.1], [0, -0.07, -0.06], FOX_BELLY),
      deco("noseF", "head", [0.05, 0.04, 0.03], [0, -0.01, -0.235], "#1a1412"),
      stalk("earL", "head", [0.07, 0.12, 0.03], [-0.07, 0.1, 0.02], c), stalk("earR", "head", [0.07, 0.12, 0.03], [0.07, 0.1, 0.02], c),
      ...eyes("head", 0.085, 0.03, -0.1, 0.035), // on the front face (the head is 0.2 deep)
      tail("tail", "body", [0.14, 0.14, 0.42], [0, 0.06, 0.28], c, {rot: [0.5, 0, 0]}), deco("tip", "tail", [0.15, 0.15, 0.1], [0, 0, 0.38], "#f6f4ee"),
    ];
  },
  ai(a) {
    const {m, mobs, dt} = a, b = m.body, H = FOX_HUNT;
    if (a.dist < H.shy && !a.ctx.player.dead || m.fleeTimer > 0) { m.bst.prey = null; return grazer(a, {shy: H.shy, roam: 10, stroll: 1.2, run: H.run, rest: [1, 2], zigzag: 0.5}); }
    if (m.state === "pounce") {
      const prey = m.bst.prey;
      if (prey && !prey.removed && !m.bst.bit && Math.hypot(prey.body.x - b.x, prey.body.z - b.z) < H.bite) { m.bst.bit = true; mobs.hurt(prey, prey.def.health * 2, b.x, b.z); say(a, "bst_fox_yip"); }
      if (b.onGround && m.timer < 0.4) { go(m, "idle", 1.5); m.bst.prey = null; }
      return drive(a, {jump: 0});
    }
    if ((m.bst.lookT = (m.bst.lookT ?? 0) - dt) <= 0) { m.bst.lookT = H.look; m.bst.prey = mobs.grid.nearest(b.x, b.z, H.scent, isPrey, m); }
    const prey = m.bst.prey;
    if (prey && !prey.removed) {
      const to = heading(prey.body.x - b.x, prey.body.z - b.z), d = Math.hypot(prey.body.x - b.x, prey.body.z - b.z);
      if (d < H.leap && b.onGround) { // the pounce: up and onto it
        hopTo(m, to, H.speed, H.up); m.bst.bit = false; go(m, "pounce", 1);
        return drive(a, {jump: 0});
      }
      m.state = "stalk"; steer(a, to, H.stalk);
      return drive(a);
    }
    return grazer(a, {shy: H.shy, roam: 12, stroll: 1.2, run: H.run, rest: [2, 3], call: 30});
  },
  anim(m, {P, set}) {
    const low = m.state === "stalk", air = m.state === "pounce" && !m.body.onGround;
    trot(set, air ? 0 : stride(m, 1.4, 0.5, 0.8) * (low ? 0.5 : 1));
    if (air) { set("legFL", -1.1); set("legFR", -1.1); set("legBL", 0.9); set("legBR", 0.9); }
    P.body.position.y = low ? 0.28 : 0.38; // crouched low while it stalks
    set("head", low ? -0.15 : 0); set("earL", low ? -0.2 : 0); set("earR", low ? -0.2 : 0);
    set("tail", low ? 0.1 : 0.5, Math.sin(m.age * 2 + m.id) * 0.2);
  },
});

/* ---------- wolf ---------- */
/** The wolf's eyes on its head: [x, y, z, size]. z puts the middle of the box on the face (-0.15) so half of its depth stands out. */
export const WOLF_EYE = [0.1, 0.06, -0.15, 0.045];
const WOLF = {g: "#7a7a7e", d: "#4a4a50", w: "#dcdcd8"}, WOLF_COLLAR = "#d8402a";
const WOLF_FIGHT = {warn: 5, strike: 5, warnTime: 2.4, circle: {speed: 2.6, radius: 4}, charge: {speed: 7, time: 1}, pounce: {up: 5.5, speed: 8}, damage: 3, knock: 5, rest: 2, roam: 14, stroll: 1.3, restIdle: [2, 4], warnSound: "bst_wolf_growl", hitSound: "bst_wolf_snap"};
/** Seconds a hit wolf rouses its pack for. */
const PACK_ROUSE = 8;
/** The growl hint (how to calm a wolf) shows once per session: set when it has been shown. */
let growlHintShown = false;
/** The hint line of a growling wolf. */
const GROWL_HINT = "The wolf growls. Hold a bone or meat to calm it.";
/** Pure function. Whether a time of day (0..1) is night, the window mobs.js uses. @example nightTime(0.7) // true */
const nightTime = t => t > 0.5 && t < 0.98;
const wolf = entry("wolf", {
  def: {name: "Wolf", neutral: true, note: "Pack hunter. Feed it meat or a bone to tame it.", habitat: [[BIOME.TAIGA, "land", 3], [BIOME.NEEDLE, "land", 2], [BIOME.FROST, "land", 1]],
    hues: {[BIOME.FROST]: "w"}, herd: [3, 5], size: [0.5, 0.85], health: 14, speed: 3, cap: 6, danger: 2, blood: [0.8, 0.3, 0.3],
    tame: "a bone or meat", drops: [["hide", 1, 2, 1], ["bone", 1, 1, 0.5]], snd: {idle: "bst_wolf_huff", ...SND_BIG}, skin: {coat: "fur", parts: {ruff: {coat: "fur", amount: 1.5}}},
    buddy: {element: "shadow", rarity: 2, catch: 0.4, size: "medium", moves: [move("lunge", "Lunge", "beast", 5, "melee"), move("howl", "Howl", "shadow", 0, "area")]}},
  variant: hue => ({hue: hue ?? (Math.random() < 0.7 ? "g" : "d")}),
  model: ({hue}) => {
    const c = WOLF[hue] ?? WOLF.g, light = hue === "d" ? "#7a7a7e" : "#c8c8c4";
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.12, 0.42, 0.12], [sx * 0.1, 0.42, sz * 0.28], c)),
      blk("body", "root", [0.34, 0.34, 0.8], [0, 0.6, 0], c), deco("ruff", "body", [0.4, 0.4, 0.22], [0, 0.03, -0.32], light),
      blk("head", "body", [0.3, 0.28, 0.3], [0, 0.1, -0.5], c),
      deco("snoutW", "head", [0.16, 0.14, 0.2], [0, -0.05, -0.22], light), deco("noseW", "head", [0.07, 0.05, 0.03], [0, 0.0, -0.33], "#1a1818"),
      stalk("earL", "head", [0.08, 0.14, 0.04], [-0.09, 0.14, 0.04], c), stalk("earR", "head", [0.08, 0.14, 0.04], [0.09, 0.14, 0.04], c),
      ...eyes("head", WOLF_EYE[0], WOLF_EYE[1], WOLF_EYE[2], WOLF_EYE[3], "#e0b030"), // on the front face of the head (the head is 0.3 deep: its face is at z = -0.15); they sat inside the box and never showed
      tail("tail", "body", [0.12, 0.12, 0.5], [0, 0.1, 0.4], c, {rot: [0.7, 0, 0]}),
      blk("collar", "body", [0.44, 0.1, 0.1], [0, 0.04, -0.42], WOLF_COLLAR, {hidden: true}), // shown on a friend (anim)
    ];
  },
  /** Command. A friend is a companion (animals.js friendCompanion); a wolf you struck runs; a fed wolf stands calm; otherwise it guards. */
  ai(a) {
    const {m, dt} = a;
    if (m.friend) { friendCompanion(a); return false; } // the steering of mobs.js carries out its walk
    if (m.fleeTimer > 0) { a.flee(); return false; }
    if (m.soothed > 0) { m.soothed -= dt; m.provoked = 0; a.face(a.toP); steer(a, a.toP, 0, {face: false}); return drive(a); }
    if (nightTime(a.ctx.timeOfDay) && m.state !== "alert") a.idleSound(9); // more calls at night
    if (Math.random() < dt / 40 && nightTime(a.ctx.timeOfDay) && a.dist < 60) say(a, "bst_wolf_howl");
    const out = guardian(a, WOLF_FIGHT);
    if (m.state === "alert" && !growlHintShown) { growlHintShown = true; a.mobs.hooks.say(GROWL_HINT); }
    return out;
  },
  hurt(m, amount, fromX, fromZ, mobs) { if (!m.friend) rouseGroup(mobs, m, PACK_ROUSE); return amount; },
  anim(m, {P, set}) {
    const growl = m.state === "alert", air = m.state === "pounce" && !m.body.onGround, sit = m.sitting && m.friend;
    P.collar.visible = !!m.friend;
    trot(set, air ? 0 : stride(m, 1.1, 0.4, 0.8));
    if (air) { set("legFL", -1.2); set("legFR", -1.2); set("legBL", 1); set("legBR", 1); }
    P.body.position.y = growl ? 0.52 : 0.6;
    set("head", growl ? -0.35 : 0, growl ? 0 : Math.sin(m.age * 0.7 + m.id) * 0.2); // the tell: head low, ears flat, tail stiff
    set("earL", growl ? 0.8 : 0); set("earR", growl ? 0.8 : 0);
    set("tail", growl ? 0.05 : 0.7, growl ? 0 : Math.sin(m.age * (m.friend || m.soothed > 0 ? 16 : 2) + m.id) * (m.friend || m.soothed > 0 ? 0.6 : 0.2)); // a friend or a calmed wolf wags
    if (m.bark > 0) set("head", 0.45);
    if (m.state === "rest" || sit) { set("head", -0.6 + Math.sin(m.age * 0.5) * 0.05); P.body.position.y = 0.4; for (const n of ["legFL", "legFR", "legBL", "legBR"]) set(n, n.includes("F") ? -1.4 : 1.4); }
  },
});

/* ---------- bear ---------- */
const BEAR = {b: "#6a4428", k: "#2a2422"}, BEAR_MUZZLE = "#a88a6a";
const BEAR_FIGHT = {warn: 7, strike: 6, warnTime: 1.6, charge: {speed: 6.5, time: 1.3}, damage: 6, knock: 9, rest: 2.6, roam: 12, stroll: 1, restIdle: [3, 5], warnSound: "bst_bear_roar", hitSound: "bst_bear_roar"};
/** Seconds a hit cub rouses its mother for. */
const CUB_ROUSE = 10;
const bear = entry("bear", {
  def: {name: "Bear", neutral: true, note: "Rears up and roars before it charges. Leave a cub alone.", habitat: [[BIOME.TAIGA, "land", 2], [BIOME.WOODS, "land", 1], [BIOME.NEEDLE, "land", 1]],
    hues: {[BIOME.WOODS]: "k"}, herd: [1, 2], size: [1.0, 1.3], health: 34, speed: 2.2, cap: 3, danger: 2, step: 1.05, blood: [0.75, 0.2, 0.2],
    drops: [["hide", 2, 3, 1], ["chop", 2, 3, 1]], snd: {idle: "bst_bear_huff", ...SND_BIG}, skin: {coat: "fur", amount: 1.2},
    buddy: {element: "stone", rarity: 3, catch: 0.3, size: "large", moves: [move("maul", "Maul", "beast", 7, "melee"), move("roar", "Roar", "beast", 0, "area")]}},
  variant: hue => {
    const h = hue ?? "b", young = h.length === 1 && Math.random() < 0.3;
    return {hue: young ? `${h}y` : h, young: young || h.endsWith("y")};
  },
  model: ({hue}) => {
    const c = BEAR[hue[0]] ?? BEAR.b;
    return [
      ...legs4((n, sx, sz) => limb(n, "root", [0.26, 0.5, 0.26], [sx * 0.25, 0.5, sz * 0.42], c)),
      blk("body", "root", [0.8, 0.72, 1.3], [0, 0.85, 0], c), deco("hump", "body", [0.6, 0.2, 0.4], [0, 0.42, -0.3], c),
      blk("head", "body", [0.46, 0.42, 0.42], [0, 0.2, -0.78], c),
      deco("muzzleB", "head", [0.24, 0.2, 0.18], [0, -0.08, -0.28], BEAR_MUZZLE), deco("noseB", "head", [0.1, 0.07, 0.04], [0, -0.01, -0.38], "#141010"),
      ...pair("ear", "head", [0.12, 0.12, 0.06], [0.18, 0.24, 0.04], c), ...eyes("head", 0.13, 0.06, -0.2, 0.045),
      deco("tailB", "body", [0.14, 0.14, 0.1], [0, 0.2, 0.68], c),
    ];
  },
  ai(a) {
    if (a.m.variant.young) return grazer(a, {shy: 6, roam: 6, stroll: 1.2, run: 4, rest: [2, 3]});
    return guardian(a, BEAR_FIGHT);
  },
  hurt(m, amount, fromX, fromZ, mobs) { if (m.variant.young) rouseGroup(mobs, m, CUB_ROUSE); return amount; },
  anim(m, {g, set}) {
    const rear = m.state === "alert" && !m.variant.young;
    trot(set, rear ? 0 : stride(m, 0.8, 0.35, 0.7));
    if (rear) { // the tell: up on its hind legs, forelegs out, head up
      g.rotation.x = 1.0; g.position.y += 0.45;
      set("legBL", -1.0); set("legBR", -1.0); set("legFL", -0.6 + Math.sin(m.age * 6) * 0.15); set("legFR", -0.6 - Math.sin(m.age * 6) * 0.15);
      set("head", -0.6);
    } else set("head", Math.sin(m.age * 0.6 + m.id) * 0.08, Math.sin(m.age * 0.4 + m.id) * 0.3);
    grow(m, g);
  },
});

/* ---------- boar ---------- */
const BOAR = "#5a4030", BOAR_DARK = "#3a2a20", TUSK = "#efe8d6", HUMBUG = "#8a6a48";
const BOAR_FIGHT = {warn: 6, strike: 8, warnTime: 1.4, charge: {speed: 8, time: 1.3}, damage: 4, knock: 7, rest: 2.4, roam: 10, stroll: 1.2, warnSound: "bst_boar_snort", hitSound: "bst_boar_squeal"};
const boar = entry("boar", {
  def: {name: "Wild Boar", neutral: true, note: "Paws the ground and snorts, then charges in a straight line.", habitat: [[BIOME.WOODS, "land", 2], [BIOME.WEALD, "land", 2], [BIOME.GLADE, "land", 1]],
    herd: [2, 4], size: [0.6, 0.8], health: 16, speed: 2.4, cap: 6, danger: 1, blood: [0.75, 0.2, 0.2],
    drops: [["chop", 1, 3, 1], ["hide", 1, 1, 0.7]], snd: {idle: "bst_boar_grunt", ...SND_BIG}, skin: {coat: "fur", amount: 1.3, parts: {ridge: {coat: "fur", amount: 1.8}}},
    buddy: {element: "stone", rarity: 2, catch: 0.45, size: "small", moves: [move("tusk", "Tusk Charge", "beast", 5, "melee"), move("bristle", "Bristle", "stone", 0, "buff")]}},
  variant: hue => {
    const h = hue ?? (Math.random() < 0.35 ? "y" : "a");
    return {hue: h, young: h === "y"};
  },
  model: ({young}) => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.13, 0.32, 0.13], [sx * 0.15, 0.32, sz * 0.3], BOAR_DARK)),
    blk("body", "root", [0.5, 0.5, 0.9], [0, 0.6, 0], young ? HUMBUG : BOAR),
    ...(young ? [-0.3, -0.1, 0.1, 0.3].map((x, i) => deco(`stripe${i}`, "body", [0.04, 0.52, 0.92], [x * 0.8, 0.0, 0], "#d8b888")) : [deco("ridge", "body", [0.1, 0.12, 0.8], [0, 0.29, 0], BOAR_DARK)]),
    blk("head", "body", [0.36, 0.34, 0.36], [0, -0.02, -0.58], young ? HUMBUG : BOAR),
    deco("snoutB", "head", [0.2, 0.16, 0.08], [0, -0.08, -0.22], "#8a6a5a"), ...pair("nostril", "head", [0.04, 0.04, 0.02], [0.05, -0.08, -0.265], "#2a1a14"),
    ...(young ? [] : pair("tusk", "head", [0.04, 0.1, 0.04], [0.1, -0.05, -0.2], TUSK)),
    ...pair("ear", "head", [0.08, 0.12, 0.05], [0.13, 0.2, 0.02], BOAR_DARK), ...eyes("head", 0.11, 0.05, -0.18, 0.04), // on the front face (the head is 0.36 deep)
    limb("tail", "body", [0.04, 0.22, 0.04], [0, 0.18, 0.46], BOAR_DARK, {rot: [-0.3, 0, 0]}),
  ],
  ai(a) {
    if (a.m.variant.young) return grazer(a, {shy: 6, roam: 5, stroll: 1.2, run: 4.2, rest: [1, 2], zigzag: 0.6});
    return guardian(a, BOAR_FIGHT);
  },
  hurt(m, amount, fromX, fromZ, mobs) { rouseGroup(mobs, m, PACK_ROUSE); return amount; },
  anim(m, {g, set}) {
    const paw = m.state === "alert";
    trot(set, stride(m, 1.2, 0.45, 0.8));
    if (paw) { set("legFR", -0.6 + Math.max(0, Math.sin(m.age * 9)) * 0.9); set("legFL", 0); set("legBL", 0); set("legBR", 0); } // the tell: a forefoot scrapes the ground
    set("head", paw ? -0.3 : m.state === "graze" ? -0.35 + Math.sin(m.age * 5 + m.id) * 0.08 : 0);
    set("tail", -0.3, 0, Math.sin(m.age * (paw ? 14 : 3)) * 0.4);
    grow(m, g);
  },
});

/* ---------- moose ---------- */
const MOOSE = "#4a3426", MOOSE_LEG = "#8a7a68", ANTLER = "#d8c8a0";
const MOOSE_FIGHT = {warn: 6, strike: 7, warnTime: 1.6, charge: {speed: 7, time: 1.5}, damage: 6, knock: 10, rest: 3, roam: 12, stroll: 1, warnSound: "bst_moose_bellow", hitSound: "bst_moose_grunt"};
const moose = entry("moose", {
  def: {name: "Moose", neutral: true, note: "Wades in bogs. Lowers its antlers and stamps before a charge.", habitat: [[BIOME.TAIGA, "land", 2], [BIOME.BOG, "land", 2], [BIOME.BOG, "shallow", 1]],
    herd: [1, 2], size: [1.0, 2.2], health: 36, speed: 2, cap: 4, danger: 1, step: 1.05, blood: [0.75, 0.2, 0.2],
    drops: [["chop", 2, 4, 1], ["hide", 2, 3, 1], ["bone", 1, 2, 0.5]], snd: {idle: "bst_moose_grunt", ...SND_BIG}, skin: {coat: "hide", parts: {"antler*|palm*|tine*": {coat: "horn"}}},
    buddy: {element: "grass", rarity: 3, catch: 0.35, size: "large", moves: [move("antler", "Antler Ram", "beast", 6, "melee"), move("stamp", "Stamp", "stone", 3, "area")]}},
  variant: hue => {
    const h = hue ?? (Math.random() < 0.5 ? "m" : "f");
    return {hue: h, antlers: h === "m"};
  },
  model: ({antlers}) => [
    ...legs4((n, sx, sz) => limb(n, "root", [0.16, 1.0, 0.16], [sx * 0.22, 1.0, sz * 0.48], MOOSE_LEG)),
    blk("body", "root", [0.7, 0.78, 1.4], [0, 1.32, 0], MOOSE), deco("humpM", "body", [0.5, 0.2, 0.5], [0, 0.44, -0.36], MOOSE),
    stalk("neck", "body", [0.3, 0.42, 0.34], [0, 0.18, -0.6], MOOSE, {rot: [-0.7, 0, 0]}),
    blk("head", "neck", [0.32, 0.34, 0.62], [0, 0.42, -0.14], MOOSE, {rot: [0.7, 0, 0]}),
    deco("noseM", "head", [0.3, 0.26, 0.16], [0, -0.06, -0.36], "#3a281c"), deco("dewlap", "head", [0.08, 0.24, 0.1], [0, -0.28, 0.06], MOOSE),
    ...pair("ear", "head", [0.16, 0.08, 0.06], [0.22, 0.12, 0.18], MOOSE), ...eyes("head", 0.165, 0.06, -0.04, 0.045),
    ...(antlers ? [...pair("palm", "head", [0.5, 0.06, 0.32], [0.38, 0.3, 0.14], ANTLER, {rot: [0, 0, 0.25]}), ...pair("tine", "head", [0.06, 0.16, 0.06], [0.58, 0.42, 0.04], ANTLER)] : []),
    deco("tailM", "body", [0.12, 0.16, 0.08], [0, 0.22, 0.72], MOOSE),
  ],
  ai: a => guardian(a, MOOSE_FIGHT),
  anim(m, {set}) {
    const low = m.state === "alert";
    trot(set, stride(m, 0.7, 0.3, 0.6));
    if (low) { set("legFL", Math.max(0, Math.sin(m.age * 8)) * -0.5); set("legFR", Math.max(0, Math.sin(m.age * 8 + Math.PI)) * -0.5); } // stamping
    set("neck", low ? -0.2 : m.state === "graze" ? 0.5 : -0.7); set("head", low ? 0.1 : 0.7); // antlers lowered at you: the tell
  },
});

/* ---------- frog ---------- */
const FROG = {g: "#5a9a3a", b: "#8a6a3a"}, FROG_BELLY = "#d8e0a0";
const FROG_DAY = {shy: 4, roam: 5, hop: 1.4, run: 2.6, up: 4.2, gap: [1.5, 3], fleeGap: 0.5, zig: 0.5, flee: 2, call: 30};
const FROG_NIGHT = {...FROG_DAY, call: 5}; // the evening chorus
const frog = entry("frog", {
  def: {name: "Frog", note: "Croaks at dusk and leaps for the water when you come near.", habitat: [[BIOME.BOG, "land", 3], [BIOME.BOG, "shallow", 2], [BIOME.SINKHOLE, "land", 2], [BIOME.GLADE, "shallow", 1], [BIOME.OASIS, "shallow", 1], [BIOME.WOODS, "shallow", 1]],
    herd: [2, 5], size: [0.3, 0.25], health: 2, speed: 2, cap: 12, blood: [0.4, 0.7, 0.3],
    drops: [["jelly", 1, 1, 0.4]], snd: {idle: "bst_frog_croak", ...SND_SMALL}, skin: {coat: "skin", parts: {body: {marks: [{spots: -0.07, chance: 0.18, size: 1, faces: ["top"]}]}}},
    buddy: {element: "water", rarity: 1, catch: 0.75, size: "tiny", moves: [move("tongue", "Tongue Snap", "beast", 2, "melee"), move("leap", "Leap", "water", 0, "buff")]}},
  variant: hue => ({hue: hue ?? (Math.random() < 0.75 ? "g" : "b")}),
  model: ({hue}) => {
    const c = FROG[hue] ?? FROG.g;
    return [
      limb("legBL", "root", [0.08, 0.06, 0.2], [-0.12, 0.06, 0.08], c), limb("legBR", "root", [0.08, 0.06, 0.2], [0.12, 0.06, 0.08], c),
      blk("body", "root", [0.28, 0.16, 0.32], [0, 0.12, 0], c), deco("bellyFr", "body", [0.22, 0.03, 0.26], [0, -0.08, 0], FROG_BELLY),
      blk("throat", "body", [0.16, 0.06, 0.1], [0, -0.07, -0.12], FROG_BELLY, {solid: "the anim swells it when it croaks (P.throat.scale)"}),
      ...pair("bulge", "body", [0.09, 0.08, 0.09], [0.09, 0.1, -0.1], c), ...eyes("body", 0.12, 0.11, -0.12, 0.045),
      ...pair("foot", "body", [0.05, 0.08, 0.05], [0.12, -0.06, -0.12], c),
    ];
  },
  ai: a => hopper(a, nightTime(a.ctx.timeOfDay) ? FROG_NIGHT : FROG_DAY),
  anim(m, {P, set}) {
    const air = !m.body.onGround;
    set("legBL", air ? -1 : 0); set("legBR", air ? -1 : 0);
    const croak = Math.max(0, Math.sin(m.age * 4 + m.id)); P.throat.scale.set(1 + croak * 0.5, 1 + croak * 1.2, 1 + croak * 0.4); // the throat swells
  },
});

/* ---------- mouse ---------- */
const MOUSE = {g: "#8a8078", t: "#c0a078"};
const mouse = entry("mouse", {
  def: {name: "Mouse", note: "Scurries along the ground, freezes, scurries again.", habitat: [[BIOME.FLATS, "land", 2], [BIOME.BLOOM, "land", 1], [BIOME.DUNES, "land", 2], [BIOME.MESA, "land", 1], [BIOME.WOODS, "land", 1]],
    hues: {[BIOME.DUNES]: "t", [BIOME.MESA]: "t"}, herd: [1, 3], size: [0.2, 0.15], health: 1, speed: 2.6, cap: 8, blood: [0.8, 0.3, 0.3],
    drops: [["hide", 1, 1, 0.15]], snd: {idle: "bst_mouse_squeak", ...SND_SMALL}, skin: {coat: "fur", parts: {"ear*": {coat: "skin"}, tail: {coat: "skin"}}},
    buddy: {element: "electric", rarity: 1, catch: 0.8, size: "tiny", moves: [move("nibble", "Nibble", "beast", 1, "melee"), move("dash", "Dash", "electric", 0, "buff")]}},
  variant: hue => ({hue: hue ?? "g"}),
  model: ({hue}) => {
    const c = MOUSE[hue] ?? MOUSE.g;
    return [
      blk("body", "root", [0.14, 0.12, 0.22], [0, 0.07, 0], c),
      blk("head", "body", [0.1, 0.1, 0.12], [0, 0.02, -0.15], c), deco("noseMo", "head", [0.03, 0.03, 0.02], [0, -0.01, -0.07], "#d89090"),
      ...pair("ear", "head", [0.07, 0.07, 0.02], [0.04, 0.07, 0.02], "#d8a8a0"), ...eyes("head", 0.052, 0.015, -0.03, 0.025),
      tail("tail", "body", [0.02, 0.02, 0.3], [0, -0.02, 0.11], "#c8a0a0", {rot: [-0.2, 0, 0]}),
    ];
  },
  ai: a => grazer(a, {shy: 5, roam: 4, stroll: 1.8, run: 4.5, rest: [0.5, 1.5], zigzag: 0.8, call: 30}),
  anim(m, {g, set}) { set("tail", -0.2, Math.sin(m.age * 6 + m.id) * 0.4); g.position.y += m.speedNow > 0.5 ? Math.abs(Math.sin(m.phase * 3)) * 0.02 : 0; },
});

/* ---------- bee ---------- */
const BEE = "#f0c030", BEE_DARK = "#2a2420";
/** Bees: float `height` over the ground near their flowers; a hit sends the swarm up and away for `flee` s, humming loud (they never sting). */
const BEE_FLY = {height: [0.6, 0.8], roam: 5, speed: 1.1, turn: 1.4}, BEE_FLEE = {flee: 4, up: 4, speed: 2};
const bee = entry("bee", {
  def: {name: "Bee", note: "Hums from flower to flower. Never stings; a swat sends it away.", habitat: [[BIOME.BLOOM, "land", 3], [BIOME.DELL, "land", 2], [BIOME.CRATER, "land", 2], [BIOME.FLATS, "land", 1]],
    when: "day", herd: [2, 4], size: [0.22, 0.2], health: 1, speed: 1.1, cap: 10, fly: true, blood: [0.9, 0.8, 0.3],
    drops: [], snd: {idle: "bst_bee_buzz", ...SND_SMALL}, skin: {coat: "fur", parts: {"wing*": {coat: "smooth"}, "stripe*": {coat: "fur"}}},
    buddy: {element: "grass", rarity: 1, catch: 0.7, size: "tiny", moves: [move("pollen", "Pollen Puff", "grass", 2, "shot"), move("hum", "Hum", "air", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.14, 0.14, 0.2], [0, 0.08, 0], BEE),
    deco("stripe1", "body", [0.15, 0.15, 0.03], [0, 0, 0.02], BEE_DARK), deco("stripe2", "body", [0.15, 0.15, 0.03], [0, 0, 0.07], BEE_DARK),
    deco("faceBee", "body", [0.12, 0.1, 0.02], [0, 0, -0.105], BEE_DARK), deco("sting", "body", [0.02, 0.02, 0.04], [0, -0.02, 0.12], BEE_DARK),
    limb("wingL", "body", [0.02, 0.12, 0.08], [-0.05, 0.07, 0], "#e8f0f8", {rot: [0, 0, -1.2]}), limb("wingR", "body", [0.02, 0.12, 0.08], [0.05, 0.07, 0], "#e8f0f8", {rot: [0, 0, 1.2]}),
  ],
  ai(a) {
    const {m} = a;
    if (m.provoked > 0 && m.state !== "flee") { go(m, "flee", BEE_FLEE.flee); m.dir = a.toP + Math.PI; say(a, "bst_bee_angry"); for (const o of mates(a)) { go(o, "flee", BEE_FLEE.flee); o.dir = m.dir; } }
    if (m.state === "flee") {
      steer(a, m.dir, BEE_FLEE.speed, {fly: true}); hover(a, groundY(a) + BEE_FLEE.up, {gain: 1, max: 2});
      if (m.timer <= 0) { go(m, "walk", 1); m.provoked = 0; } // then it drifts back to its flowers
      return drive(a, {gravity: 0, jump: 0});
    }
    a.idleSound(8);
    return flier(a, BEE_FLY);
  },
  anim(m, {g, set}) {
    const flap = Math.sin(m.age * 60) * 0.5;
    set("wingL", 0, 0, -1.2 - flap); set("wingR", 0, 0, 1.2 + flap);
    g.position.y += Math.sin(m.age * 4 + m.id) * 0.06;
  },
});

/* ---------- trout ---------- */
const TROUT = "#7a8a6a", TROUT_BAND = "#d88a8a";
const trout = entry("trout", {
  def: {name: "Trout", note: "Schools in streams and ponds and leaps for flies.", habitat: [[BIOME.FLATS, "water", 2], [BIOME.WOODS, "water", 2], [BIOME.TAIGA, "water", 2], [BIOME.GLADE, "water", 2], [BIOME.WEALD, "water", 2], [BIOME.NEEDLE, "water", 1], [BIOME.DELL, "water", 1]],
    herd: [3, 5], size: [0.3, 0.2], health: 2, speed: 1.3, cap: 12, swim: true, blood: [0.8, 0.3, 0.3],
    drops: [["chop", 1, 1, 0.6]], snd: {idle: "bst_fish_splash", ...SND_SMALL}, skin: {coat: "scale", parts: {body: {marks: [{spots: -0.1, chance: 0.12, size: 1, faces: ["top", "left", "right"]}]}}},
    buddy: {element: "water", rarity: 1, catch: 0.7, size: "tiny", moves: [move("splash", "Splash", "water", 2, "area"), move("current", "Ride the Current", "water", 0, "buff")]}},
  model: () => [
    blk("body", "root", [0.12, 0.16, 0.4], [0, 0.1, 0], TROUT), deco("band", "body", [0.13, 0.04, 0.36], [0, 0, 0], TROUT_BAND),
    deco("belly", "body", [0.1, 0.03, 0.32], [0, -0.07, 0], "#e8e0c8"), deco("dorsal", "body", [0.02, 0.06, 0.08], [0, 0.1, -0.02], TROUT),
    ...eyes("body", 0.062, 0.03, -0.14, 0.025),
    tail("tail", "body", [0.02, 0.14, 0.12], [0, 0, 0.2], TROUT),
  ],
  ai(a) {
    const {m, mobs} = a, b = m.body;
    if (m.state === "leap") { if (a.water && b.vy < 0) go(m, "walk", 1); return drive(a, {jump: 0}); }
    if (a.water && Math.random() < a.dt / 30 && a.dist < 30 && !mobs.world.getBlock(Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z))) { // at the top: leaps for a fly
      b.vy = 5; go(m, "leap", 2); say(a, "bst_fish_splash", 0.5);
      return drive(a, {jump: 0});
    }
    return swimmer(a, {speed: 1.3, roam: 8, depth: [0.4, 2], turn: 2.5});
  },
  anim(m, {g, set}) { set("tail", 0, Math.sin(m.age * 10 + m.id) * 0.5); if (m.state === "leap") g.rotation.x = Math.max(-1, Math.min(1, m.body.vy * 0.2)); },
});

export const WILD_KINDS = {rabbit, fox, wolf, bear, boar, moose, frog, mouse, bee, trout};
