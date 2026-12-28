/**
 * Creatures of the Buddyballs, as enemy plug-in entries for enemies/index.js ({def, model, ai, anim, hurt}).
 *
 * - Training Dummy: a straw figure on a post for a Buddy to practise on. It never moves and never falls for good: a blow that would beat it
 *   knocks the straw loose in a puff and it stands full again; left alone for a few seconds it is whole again. It cannot be caught.
 * - Trainers and gym leaders (battle.js runs their battles): people who stand on their mat, turn to watch you, and send out Buddies. One kind
 *   per look (TRAINER_LOOKS): the meadow's ranger, and the trainers and leaders of the four gyms in their gym's colours. Blows do nothing to them.
 */
import {blk, limb, steer, drive, heading} from "../enemies/kit.js";

/** Training Dummy: health, and seconds without a blow before it is whole again. */
const DUMMY = {health: 40, mend: 3};
/** The wobble after a blow: radians at the start, how fast (radians of phase per second), and the hurt flash it eases out with (mobs.js FLASH_TIME). */
const SWAY = {angle: 0.25, hz: 18, flash: 0.22};
/** Straw specks when a blow would beat the dummy: colour (r, g, b), count, speed. */
const STRAW_PUFF = {rgb: [0.86, 0.74, 0.4], count: 24, speed: 2.4};

const dummy = {
  def: {name: "Training Dummy", size: [0.8, 1.9], health: DUMMY.health, speed: 0, hostile: false, weight: 0, dummy: true, blood: STRAW_PUFF.rgb,
    drops: [], snd: {idle: "buddy_hit", hurt: "buddy_hit", die: "buddy_hit"}},
  model: () => [
    blk("post", "root", [0.16, 1.9, 0.16], [0, 0.95, 0], "#6a4a2a"),
    blk("body", "root", [0.6, 0.75, 0.36], [0, 1.15, 0], "#d8b860"),
    blk("belt", "body", [0.64, 0.1, 0.4], [0, -0.22, 0], "#8a3a2a"),
    blk("target", "body", [0.3, 0.3, 0.04], [0, 0.08, -0.2], "#c84a3a"), blk("bull", "target", [0.12, 0.12, 0.02], [0, 0, -0.03], "#f2ead2"),
    blk("head", "body", [0.42, 0.4, 0.4], [0, 0.6, 0], "#e2c676"),
    blk("sack", "head", [0.46, 0.08, 0.44], [0, 0.16, 0], "#a8884a"),
    limb("armL", "body", [0.5, 0.14, 0.14], [-0.3, 0.26, 0], "#d8b860", {rot: [0, 0, Math.PI / 2]}),
    limb("armR", "body", [0.5, 0.14, 0.14], [0.3, 0.26, 0], "#d8b860", {rot: [0, 0, -Math.PI / 2]}),
  ],
  ai(a) {
    const {m, dt} = a;
    m.calm += dt;
    if (m.calm > DUMMY.mend) m.health = DUMMY.health;
    steer(a, m.dir, 0);
    return drive(a);
  },
  /** A blow: it wobbles; one that would beat it knocks the straw loose and it stands full again. */
  hurt(m, amount, fromX, fromZ, mobs) {
    m.calm = 0;
    if (amount < m.health) return amount;
    const b = m.body;
    mobs.hooks.particles.burst([b.x, b.y + b.h * 0.6, b.z], STRAW_PUFF.rgb, STRAW_PUFF.count, STRAW_PUFF.speed, 0.08, 0.8, 6);
    m.health = DUMMY.health;
    return 0;
  },
  /** It wobbles on its post while the hurt flash lasts. */
  anim(m, {set}) { set("body", 0, 0, Math.sin(m.age * SWAY.hz) * SWAY.angle * m.flash / SWAY.flash); },
};

/** Trainers: how far they watch you (blocks), how far from their mat they may stand before walking back, and their walking speed. */
const TRAINER = {watch: 14, mat: 0.6, speed: 1.6};
/**
 * Trainer looks: tunic, trim (belt, cuffs, cape), skin, hair, and a hat built from boxes [size, centre above the head's top, hex].
 * A leader (`leader: true`) wears a cape and stands a little taller.
 */
export const TRAINER_LOOKS = {
  meadow: {name: "Ranger", tunic: "#4f7a3a", trim: "#7a5230", skin: "#e8b890", hair: "#5a3a22", hat: [[[0.6, 0.06, 0.6], 0.03, "#8a6a3a"], [[0.36, 0.16, 0.36], 0.12, "#8a6a3a"]]},
  dino: {name: "Dino Ranger", tunic: "#8a7a4a", trim: "#3a5a2a", skin: "#d8a47a", hair: "#4a3020", hat: [[[0.64, 0.06, 0.64], 0.03, "#6a5a32"], [[0.38, 0.18, 0.38], 0.13, "#6a5a32"], [[0.4, 0.04, 0.4], 0.06, "#d8c890"]]},
  glass: {name: "Gardener", tunic: "#2f8a5a", trim: "#c8a248", skin: "#e0a880", hair: "#3a2a1a", hat: [[[0.72, 0.05, 0.72], 0.025, "#e8d890"], [[0.38, 0.14, 0.38], 0.1, "#e8d890"], [[0.4, 0.04, 0.4], 0.05, "#2f8a5a"]]},
  glass_leader: {name: "Glasshouse Leader", leader: true, tunic: "#1f6a46", trim: "#e0c060", skin: "#c88a66", hair: "#f2f2e8", hat: [[[0.46, 0.08, 0.46], 0.04, "#e0c060"], [[0.12, 0.2, 0.12], 0.18, "#5ae09a"]]},
  frost: {name: "Skater", tunic: "#3a6ab8", trim: "#f2f6ff", skin: "#f0c8a8", hair: "#c8d8f0", hat: [[[0.42, 0.18, 0.42], 0.09, "#f2f6ff"], [[0.14, 0.14, 0.14], 0.25, "#8ab8f0"]]},
  frost_leader: {name: "Frost Rink Leader", leader: true, tunic: "#1a2a5a", trim: "#bfe6ff", skin: "#e8c0a0", hair: "#ffffff", hat: [[[0.46, 0.06, 0.46], 0.03, "#bfe6ff"], [[0.08, 0.22, 0.08], 0.17, "#e8f6ff"], [[0.3, 0.06, 0.08], 0.12, "#bfe6ff"]]},
  forge: {name: "Smith", tunic: "#3a2a24", trim: "#d86a1a", skin: "#c8865a", hair: "#2a1a12", hat: [[[0.44, 0.12, 0.44], 0.06, "#5a3a22"], [[0.36, 0.08, 0.06], -0.12, "#f0a030"]]},
  forge_leader: {name: "Forge Leader", leader: true, tunic: "#1a1414", trim: "#ff7a1a", skin: "#a86a48", hair: "#c83a1a", hat: [[[0.5, 0.14, 0.5], 0.07, "#2a2222"], [[0.52, 0.04, 0.52], 0.02, "#ff7a1a"]]},
  lantern: {name: "Lamplighter", tunic: "#3a2060", trim: "#e8c050", skin: "#e0b088", hair: "#1a1420", hat: [[[0.44, 0.2, 0.44], 0.1, "#2a1848"], [[0.3, 0.2, 0.3], 0.3, "#2a1848"], [[0.16, 0.16, 0.16], 0.48, "#2a1848"]]},
  lantern_leader: {name: "Lantern Leader", leader: true, tunic: "#1c1030", trim: "#ffd060", skin: "#d8a07a", hair: "#e8e0ff", hat: [[[0.46, 0.24, 0.46], 0.12, "#120a20"], [[0.3, 0.3, 0.3], 0.38, "#120a20"], [[0.1, 0.1, 0.1], 0.6, "#ffd060", true]]},
};

/** Pure function. The model parts of a trainer look (see TRAINER_LOOKS). @example trainerModel(TRAINER_LOOKS.meadow).some(p => p.name === "hat0") // true */
export function trainerModel(look) {
  const k = look.leader ? 1.12 : 1;
  const parts = [
    limb("legL", "root", [0.18, 0.75 * k, 0.2], [-0.11, 0.75 * k, 0], "#2a2a32"), limb("legR", "root", [0.18, 0.75 * k, 0.2], [0.11, 0.75 * k, 0], "#2a2a32"),
    blk("body", "root", [0.48, 0.62 * k, 0.28], [0, 0.75 * k + 0.31 * k, 0], look.tunic),
    blk("belt", "body", [0.5, 0.08, 0.3], [0, -0.22 * k, 0], look.trim),
    blk("ballA", "belt", [0.1, 0.1, 0.1], [-0.16, 0, -0.17], "#c84a3a"), blk("ballB", "belt", [0.1, 0.1, 0.1], [0.16, 0, -0.17], "#c84a3a"),
    limb("armL", "body", [0.14, 0.6 * k, 0.16], [-0.32, 0.28 * k, 0], look.tunic), limb("armR", "body", [0.14, 0.6 * k, 0.16], [0.32, 0.28 * k, 0], look.tunic),
    blk("cuffL", "armL", [0.16, 0.08, 0.18], [0, -0.5 * k, 0], look.trim), blk("cuffR", "armR", [0.16, 0.08, 0.18], [0, -0.5 * k, 0], look.trim),
    blk("head", "body", [0.4, 0.4, 0.38], [0, 0.31 * k + 0.2, 0], look.skin),
    blk("hair", "head", [0.42, 0.14, 0.4], [0, 0.15, 0.02], look.hair),
    blk("eyeL", "head", [0.06, 0.06, 0.03], [-0.09, 0.02, -0.195], "#1e1a18"), blk("eyeR", "head", [0.06, 0.06, 0.03], [0.09, 0.02, -0.195], "#1e1a18"),
    ...look.hat.map(([size, up, hex, glow], i) => blk(`hat${i}`, "head", size, [0, 0.2 + up, 0], hex, glow ? {glow: true} : {})),
  ];
  if (look.leader) parts.push(limb("cape", "body", [0.5, 0.9 * k, 0.05], [0, 0.3 * k, 0.17], look.trim));
  return parts;
}

/** Pure function. The plug-in entry of a trainer look. @example trainerEntry(TRAINER_LOOKS.frost).def.name // "Skater" */
export function trainerEntry(look) {
  return {
    def: {name: look.name, size: [0.6, look.leader ? 2 : 1.8], health: 20, speed: TRAINER.speed, hostile: false, weight: 0, trainer: true,
      drops: [], snd: {idle: "mob_gnome_idle", hurt: "mob_gnome_hurt", die: "mob_gnome_hurt"}},
    model: () => trainerModel(look),
    ai(a) {
      const {m} = a, b = m.body, home = m.mat ?? m.home, away = Math.hypot(b.x - home[0], b.z - home[1]);
      const watch = m.watching ?? (a.dist < TRAINER.watch ? a.ctx.player : null);
      if (away > TRAINER.mat) { m.state = "walk"; steer(a, heading(home[0] - b.x, home[1] - b.z), TRAINER.speed); }
      else { m.state = "idle"; steer(a, m.dir, 0); if (watch) a.face(heading(watch.x - b.x, watch.z - b.z)); }
      return drive(a);
    },
    /** Blows do nothing to a trainer (a Buddy battle is fought by Buddies). */
    hurt: () => 0,
    anim(m, {set}) {
      const swing = m.state === "walk" ? Math.sin(m.age * 8) * 0.6 : 0, cheer = m.cheer > 0 ? -2.6 : 0;
      set("legL", swing); set("legR", -swing); set("armL", -swing * 0.7); set("armR", cheer || swing * 0.7);
    },
  };
}

/** The entries, by kind key (enemies/index.js merges them into ENEMIES). */
export const BUDDY_CREATURES = {buddy_dummy: dummy, ...Object.fromEntries(Object.entries(TRAINER_LOOKS).map(([key, look]) => [`buddy_trainer_${key}`, trainerEntry(look)]))};
