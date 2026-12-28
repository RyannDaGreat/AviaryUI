/**
 * Two more monsters of the dark (owner msg 293, batch 2): the two kinds of the first list that were not built yet.
 *
 *  - delver worm: lives under the floor of a nest and cannot be seen. Come near and a trail of dust runs at you through the ground (the tell). It rises,
 *    bites twice while it is up, then sinks and is gone again. A buried worm takes only a share of a blow.
 *  - gloam slug: a pale slug that eats light. Within SLUG.seek blocks of a torch, lantern or lamp it creeps up and eats it (the cell becomes air), then it
 *    rests, fat and glowing. Weak bite, slow. Put a light out of its reach, or kill it: a dead slug gives back one torch in three.
 *
 * Cheap AI: one distance per frame, and the slug reads blocks only every SLUG.scan seconds (spread over `scanSlots` frames' worth of creatures).
 */
import {blk, deco, pair, limb, entry, go, warn, say, steer, drive, wander, heading, touching, hurtPlayer, power, puff} from "../kit.js";
import {progress, bump} from "../../enemies/kit.js";
import {blocks} from "../../blocks.js";
import {cellNear} from "./vein.js";

/* ---------- numbers ---------- */

const DIRT = [0.42, 0.34, 0.24];
/**
 * Delver worm. Distances in blocks, times in seconds. `sight`: how far it feels you through the floor; `dy`: how far above or below it can be; `trail`: speed of the buried run;
 * `dust`: seconds between puffs of the trail; `strike`: how near it must be to rise; `rise`: the tell; `up`: how long it stays up; `speed`: its speed while up; `reach`: bite reach;
 * `rest`: seconds between bites; `sink`: time to go down; `buried`: the share of a blow it takes while buried.
 */
export const WORM = {sight: 13, dy: 3.5, trail: 2.4, dust: 0.35, strike: 2.6, rise: 0.75, up: 2.8, speed: 2.6, reach: 1.4, damage: 5, knock: 5, rest: 1.2, sink: 0.6, buried: 0.25, giveUp: 14};
/**
 * Gloam slug. `seek`: how far it smells a light; `rows`: the heights (relative to its feet) it looks at; `reach`: how near it must be to eat; `eat`: seconds it stays eating; `fed`: seconds it glows after;
 * `scan`: seconds between looks; `scanSlots`: creatures' looks are spread over this many steps of `scan`; `giveUp`: seconds it tries a light it cannot reach; `ignore`: seconds it leaves that light alone;
 * `speed`: its walk to a light; `stroll`; `sight`: how far it follows you (it does not hunt, it only bites what stands next to it); `tell`, `reach` and `damage`: its bite.
 */
export const SLUG = {seek: 8, rows: [-1, 3], reach: 1.3, eat: 1.2, fed: 20, scan: 0.7, scanSlots: 5, giveUp: 9, ignore: 12, speed: 1.1, stroll: 0.6, roam: 5, tell: 0.5, bite: 1.2, damage: 3, knock: 2, rest: 1.6};

const WORM_SKIN = "#8a7a5a", WORM_RING = "#6a5a40", WORM_MAW = "#b8584a", WORM_TOOTH = "#f0e6c8", WORM_MOUND = "#4a3a28", WORM_EYE = "#ffe070";
const SLUG_SKIN = "#cfd6c4", SLUG_BACK = "#9aa88e", SLUG_BELLY = "#e6ead8", SLUG_EYE = "#1c1c20", SLUG_GLOW = "#fff2b0";

/** Item keys (and their wall variants) that a slug eats: light a player puts down. Natural glow (plants, crystals, lava) is left alone. */
const LIGHT_FOOD = /^(torch|frost_torch|lantern|hang_lantern|flare|lumen|moonlamp|emberlamp|salt_lamp|glow_stick)(_|$)/;

/** Pure function. Whether a block key is a light a gloam slug eats. @example eatsLight("torch") // true @example eatsLight("torch_north") // true @example eatsLight("glowcap") // false */
export const eatsLight = key => LIGHT_FOOD.test(key ?? "");

/** Query. The nearest light a gloam slug eats within SLUG.seek blocks of a body, or null. */
const lightNear = (world, b) => cellNear(world, b.x, b.y, b.z, SLUG.seek, SLUG.rows, id => id > 0 && eatsLight(blocks[id]?.key));

/* ---------- delver worm ---------- */

const hidden = m => m.state === "idle" || m.state === "trail" || m.state === "sink";

/**
 * Command. One step of the worm. States: "idle" (buried, still), "trail" (buried, running at you in a line of dust), "rise" (the tell), "bite" (up), "sink".
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 */
function wormAi(a) {
  const {m, dt, dist, toP} = a, b = m.body, T = WORM, p = a.ctx.player;
  const near = dist < T.sight && Math.abs(p.y - b.y) < T.dy && !p.dead;
  if (m.state === "idle" || m.state === "walk") {
    m.state = "idle"; steer(a, 0, 0, {face: false});
    if (near || m.provoked > 0) go(m, "trail", 1e9);
  } else if (m.state === "trail") {
    if (!near && !(m.provoked > 0)) { go(m, "idle", 0); return drive(a, {jump: 0}); }
    steer(a, toP, T.trail);
    m.bst.dustT = (m.bst.dustT ?? 0) - dt;
    if (m.bst.dustT <= 0) { m.bst.dustT = T.dust; puff(a, DIRT, 5, 1.2, 0.1, 0.6, 4, 0.05); }
    if (touching(a, b.w / 2 + T.strike, 2)) { go(m, "rise", T.rise); warn(m, T.rise); say(a, "foe_squelch"); }
  } else if (m.state === "rise") {
    steer(a, 0, 0, {face: false}); a.face(toP);
    if (m.timer <= 0) { go(m, "bite", T.up); b.vy = 4; b.onGround = false; puff(a, DIRT, 14, 2.5, 0.12, 0.7, 6, 0.1); say(a, "foe_roar", 0.6); }
  } else if (m.state === "bite") {
    steer(a, toP, T.speed);
    if (touching(a, b.w / 2 + T.reach, 2) && m.cooldown <= 0) { m.cooldown = T.rest; hurtPlayer(a, T.damage * power(m), T.knock, "delver_worm"); m.bst.snap = 0.3; say(a, "foe_lunge"); }
    if (m.timer <= 0 || dist > T.giveUp) go(m, "sink", T.sink);
  } else if (m.state === "sink") {
    steer(a, 0, 0, {face: false});
    if (m.timer <= 0) { go(m, "idle", 0); puff(a, DIRT, 8, 1.5, 0.1, 0.5, 5, 0.1); }
  }
  m.bst.snap = Math.max(0, (m.bst.snap ?? 0) - dt);
  return drive(a, {jump: 0});
}

const delver_worm = entry("delver_worm", {
  def: {name: "Delver Worm", note: "Hides under the floor. Dust runs at you, then it bites.", size: [0.9, 1.5], health: 20, speed: WORM.trail, hostile: true, danger: 2, cap: 4,
    herd: [1, 2], weight: 0.8, blood: DIRT, drops: [["grub_oil", 1, 2, 0.8], ["clay", 1, 3, 0.4], ["bone", 1, 1, 0.3]], snd: {idle: "foe_squelch", hurt: "foe_squelch", die: "foe_squelch"}},
  model: () => [
    blk("mound", "root", [1.2, 0.2, 1.2], [0, 0.1, 0], WORM_MOUND),
    blk("seg0", "root", [0.8, 0.5, 0.8], [0, 0.35, 0], WORM_SKIN),
    deco("ring0", "seg0", [0.86, 0.08, 0.86], [0, 0.1, 0], WORM_RING),
    blk("seg1", "seg0", [0.72, 0.5, 0.72], [0, 0.5, 0], WORM_SKIN),
    deco("ring1", "seg1", [0.78, 0.08, 0.78], [0, 0.1, 0], WORM_RING),
    blk("head", "seg1", [0.66, 0.4, 0.66], [0, 0.45, 0], WORM_SKIN),
    deco("maw", "head", [0.5, 0.06, 0.5], [0, 0.2, 0], WORM_MAW),
    limb("jawL", "head", [0.1, 0.24, 0.5], [-0.3, 0.2, 0], WORM_RING), limb("jawR", "head", [0.1, 0.24, 0.5], [0.3, 0.2, 0], WORM_RING),
    ...pair("tooth", "head", [0.06, 0.14, 0.06], [0.2, 0.2, -0.2], WORM_TOOTH), ...pair("toothB", "head", [0.06, 0.14, 0.06], [0.2, 0.2, 0.2], WORM_TOOTH),
    ...pair("eye", "head", [0.08, 0.08, 0.05], [0.18, 0.04, -0.34], WORM_EYE, {glow: true}),
  ],
  ai: wormAi,
  /** A buried worm takes only WORM.buried of a blow (the floor over it). */
  hurt: (m, amount) => hidden(m) ? amount * WORM.buried : amount,
  /** Command. Hidden: only the mound shows. Rising: the mound swells and shakes. Up: the head sways and the jaws open as it bites. */
  anim(m, {set, P, g}) {
    const down = hidden(m);
    if (P.seg0) P.seg0.visible = !down; // every other part hangs on it
    if (P.mound) {
      P.mound.visible = m.state !== "bite";
      P.mound.position.x = m.state === "rise" ? Math.sin(m.age * 50) * 0.06 : 0;
      P.mound.scale.y = m.state === "rise" ? 1 + bump(progress(m.timer, WORM.rise)) * 0.8 : 1;
    }
    const open = m.bst.snap > 0 ? 0.7 : Math.sin(m.age * 5) * 0.12;
    set("jawL", 0, 0, open); set("jawR", 0, 0, -open);
    set("head", Math.sin(m.age * 3 + m.id) * 0.15);
    g.rotation.x = 0;
  },
});

/* ---------- gloam slug ---------- */

/**
 * Command. Eats the light at a cell: the cell becomes air, a hush of sound, and the slug rests for SLUG.eat seconds and then glows for SLUG.fed.
 *
 * @param {object} a - an AI step @param {{x: number, y: number, z: number}} cell - the light
 */
function eatLight(a, cell) {
  const {m, mobs} = a, b = m.body, S = m.bst;
  mobs.world.setBlock(cell.x, cell.y, cell.z, 0);
  say(a, "foe_squelch", 0.7);
  S.light = null; S.eatT = SLUG.eat; S.fedT = SLUG.fed; go(m, "eat", SLUG.eat);
  m.dir = heading(cell.x + 0.5 - b.x, cell.z + 0.5 - b.z);
}

/**
 * Command. One step of the slug. States: "idle" and "walk" (a slow wander), "seek" (creeps to a light it smells), "eat", "tell" and "bite" (only at what stands beside it), "rest".
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 */
function slugAi(a) {
  const {m, dt, mobs, toP} = a, b = m.body, S = m.bst, T = SLUG, p = a.ctx.player;
  S.eatT = Math.max(0, (S.eatT ?? 0) - dt);
  S.fedT = Math.max(0, (S.fedT ?? 0) - dt);
  S.ignoreT = Math.max(0, (S.ignoreT ?? 0) - dt);
  if (S.eatT > 0) { steer(a, m.dir, 0, {face: false}); return drive(a, {jump: 0}); }
  if (m.state === "eat") go(m, "idle", 0.5);
  if (m.state === "tell") {
    a.face(toP); steer(a, toP, 0, {face: false});
    if (m.timer <= 0) { go(m, "bite", 0.3); S.hit = false; say(a, "foe_hiss"); }
    return drive(a, {jump: 0});
  }
  if (m.state === "bite") {
    steer(a, toP, 0, {face: false});
    if (!S.hit && touching(a, b.w / 2 + T.bite, 1.5)) { S.hit = true; hurtPlayer(a, T.damage * power(m), T.knock, "gloam_slug"); }
    if (m.timer <= 0) go(m, "rest", T.rest);
    return drive(a, {jump: 0});
  }
  if (m.state === "rest") { steer(a, 0, 0); if (m.timer <= 0) go(m, "idle", 0.5); return drive(a, {jump: 0}); }
  if (touching(a, b.w / 2 + T.bite, 1.5) && m.cooldown <= 0 && !p.dead) { m.cooldown = T.rest; go(m, "tell", T.tell); warn(m, T.tell); return drive(a, {jump: 0}); }
  if (S.ignoreT <= 0) {
    S.scanT = (S.scanT ?? (m.id % T.scanSlots) * T.scan / T.scanSlots) - dt;
    if (S.scanT <= 0) { S.scanT = T.scan; S.light = lightNear(mobs.world, b); S.seekT = 0; }
    const cell = S.light;
    if (cell && !eatsLight(blocks[mobs.world.getBlock(cell.x, cell.y, cell.z)]?.key)) S.light = null; // gone, or eaten by another
    else if (cell) {
      if (Math.hypot(cell.x + 0.5 - b.x, cell.z + 0.5 - b.z) <= T.reach) { eatLight(a, cell); return drive(a, {jump: 0}); }
      S.seekT += dt;
      if (S.seekT > T.giveUp) { S.light = null; S.ignoreT = T.ignore; } // it cannot get there
      else { m.state = "seek"; m.dir = heading(cell.x + 0.5 - b.x, cell.z + 0.5 - b.z); steer(a, m.dir, T.speed); return drive(a); }
    }
  }
  if (m.state === "seek") go(m, "idle", 0.5);
  wander(a, T.roam, T.stroll);
  return drive(a, {});
}

const gloam_slug = entry("gloam_slug", {
  def: {name: "Gloam Slug", note: "A pale slug that eats torches and lamps.", size: [0.7, 0.45], health: 12, speed: SLUG.stroll, hostile: true, danger: 1, cap: 5,
    herd: [1, 2], weight: 0.4, blood: [0.8, 0.85, 0.6], drops: [["glow_dust", 1, 3, 0.8]], snd: {idle: "foe_squelch", hurt: "foe_squelch", die: "foe_squelch"}},
  model: () => [
    blk("body", "root", [0.5, 0.3, 0.9], [0, 0.2, 0.05], SLUG_SKIN),
    deco("back", "body", [0.4, 0.14, 0.76], [0, 0.18, 0.02], SLUG_BACK),
    deco("belly", "body", [0.46, 0.06, 0.84], [0, -0.14, 0], SLUG_BELLY),
    blk("glow", "body", [0.22, 0.1, 0.3], [0, 0.26, 0.1], SLUG_GLOW, {glow: true}),
    blk("head", "body", [0.36, 0.24, 0.3], [0, 0.04, -0.52], SLUG_SKIN),
    ...pair("stalk", "head", [0.04, 0.2, 0.04], [0.1, 0.2, -0.04], SLUG_BACK),
    ...pair("eye", "head", [0.07, 0.07, 0.07], [0.1, 0.32, -0.04], SLUG_EYE),
    limb("mouth", "head", [0.18, 0.05, 0.05], [0, -0.1, -0.16], SLUG_BACK),
  ],
  ai: slugAi,
  /** Command. A slow ripple of the back while it creeps; the head dips while it eats; the back glows while it is fed. */
  anim(m, {set, P}) {
    const fed = m.bst.fedT > 0;
    if (P.glow) P.glow.visible = fed;
    set("head", m.state === "eat" ? 0.5 + Math.sin(m.age * 16) * 0.15 : Math.sin(m.phase * 1.5) * 0.05);
    set("mouth", m.state === "tell" || m.state === "bite" ? -0.6 : 0);
  },
});

export const BURROW_KINDS = {delver_worm, gloam_slug};
